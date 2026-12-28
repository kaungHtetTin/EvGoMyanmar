// One Node.js app and one MySQL database.
process.env.TZ = 'Asia/Yangon'
const authService = require('./backend/auth.cjs')
const files = require('./backend/files.cjs')
const policy = require('./backend/policy.cjs')
const { createServer } = require('node:http')
const fs = require('node:fs'),
  path = require('node:path')

const { open } = require('./backend/mysql.cjs')
const notifications = require('./backend/notifications.cjs')
const operations = require('./backend/operations.cjs')
let store, auth, push, health
const publicTracking = process.env.EVGO_PUBLIC_TRACKING === '1'
async function bodyOf(req, max = 16500000) {
  if (
    req.method !== 'POST' ||
    req.headers['content-type'] !== 'application/json' ||
    !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])
  )
    fail(403, 'Use the EV GO app.')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > max) fail(413, 'Request too large.')
    chunks.push(chunk)
  }
  const value = JSON.parse(Buffer.concat(chunks))
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Invalid request.')
  return value
}
const types = {
  '.zip': 'application/zip',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain',
}
function fail(status, message) {
  throw Object.assign(Error(message), { status })
}
function json(res, value) {
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(value))
}
async function serve(req, res) {
  const url = new URL(req.url, 'http://localhost'),
    route = url.pathname
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin')
  res.setHeader(
    'Permissions-Policy',
    /^\/(driver|passenger)\//.test(route) ? 'geolocation=(self)' : 'geolocation=()',
  )
  if (process.env.NODE_ENV === 'production') res.setHeader('X-Frame-Options', 'SAMEORIGIN')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org; font-src 'self' data:; base-uri 'none'; object-src 'none'; frame-ancestors 'self'; form-action 'self'")
  if (process.env.NODE_ENV === 'production')
    res.setHeader('Strict-Transport-Security', 'max-age=2592000')
  if (route === '/healthz' && req.method === 'GET') {
    await health.ready()
    return json(res, { ok: true })
  }
  if (route === '/api/operations' && req.method === 'GET') {
    const user = await auth.identify(req, 'office')
    authService.requireAccess(authService.roleOf((await store.current()).state, user)?.id === 1)
    return json(res, await health.report())
  }
  if (route === '/api/state' || route === '/api/auth/signup')
    res.on('finish', () => push.drain(req.method === 'POST' && res.statusCode === 200))
  if (route.startsWith('/api/auth/')) {
    const input = req.method === 'GET' ? {} : await bodyOf(req, 8192)
    return json(res, await auth.route(req, res, url, input))
  }
  if (route.startsWith('/api/')) store.cleanup()
  if (route === '/' && req.method === 'GET') {
    res.writeHead(302, { Location: '/connect/' })
    return res.end()
  }
  const image = /^\/api\/proofs\/(\d{1,10})$/.exec(route)
  const media = /^\/api\/files\/([a-f0-9-]{36})$/.exec(route)
  if ((image || media) && req.method === 'GET') {
    const u = await auth.identify(req, image ? 'office' : url.searchParams.get('role'))
    if (image)
      authService.requireAccess(
        authService.roleOf((await store.current()).state, u).access.includes('payments'),
      )
    const content = await files.read(store, u, media?.[1], image && Number(image[1]))
    res.setHeader('Content-Type', 'image/webp')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Disposition', 'inline; filename="evgo.webp"')
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
    return res.end(content)
  }
  res.setHeader(
    'Content-Security-Policy',
    "script-src 'self'; object-src 'none'; base-uri 'none'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'",
  )
  if (route === '/api/track' && req.method === 'GET') {
    if (!publicTracking) {
      const role = ['passenger', 'office'].find((k) => req.headers.cookie?.includes('evgo_' + k + '='))
      if (!role) fail(401, 'Tracking requires sign-in.')
      await auth.identify(req, role)
    }
    return json(res, await store.view(null, req.headers['x-evgo-link']))
  }
  if (route === '/api/location') {
    if (req.method === 'GET') {
      const u = await auth.identify(req, url.searchParams.get('role'))
      url.searchParams.set('user', u.subject || u.id)
      return json(res, await store.view(url.searchParams))
    }
    const u = await auth.identify(req, 'driver')
    const fix = await bodyOf(req, 1500)
    authService.requireAccess(u.subject === fix.driver)
    return json(res, await store.publish(fix, req.headers['x-evgo-session']))
  }
  if (route === '/api/notifications' || route === '/api/push') {
    const u = await auth.identify(req, url.searchParams.get('role'))
    if (route === '/api/push') return json(res, await push.route(auth, u, await bodyOf(req, 4096)))
    if (req.method === 'GET') {
      const before = url.searchParams.has('before') ? Number(url.searchParams.get('before')) : undefined
      return json(res, await notifications.page(store, auth, u, { before }))
    }
    const input = await bodyOf(req, 1024)
    authService.check(input.read !== undefined || input.through !== undefined, 'Select a notification.')
    return json(
      res,
      await notifications.page(store, auth, u, { read: input.read, through: input.through }),
    )
  }
  if (route === '/api/state') {
    const u = await auth.identify(req, url.searchParams.get('role'))
    const snapshot =
      req.method === 'GET' ? await store.current() : await policy.apply(store, auth, u, await bodyOf(req))
    const { revision, state, result } = snapshot
    if (req.method === 'GET' && Number(url.searchParams.get('since')) === revision) {
      if (url.searchParams.has('inbox') && Number(url.searchParams.get('inbox')) !== u.inboxVersion)
        return json(res, { inboxOnly: true, inbox: await notifications.page(store, auth, u) })
      res.writeHead(204)
      return res.end()
    }
    const model = policy.model(state, u)
    model.files = await files.list(store, state, u)
    const inbox = await notifications.page(store, auth, u)
    return json(res, {
      revision,
      serverTime: Date.now(),
      model,
      result,
      me: authService.publicUser(u),
      inbox,
      pushKey: push.publicKey,
    })
  }
  if (!['GET', 'HEAD'].includes(req.method)) fail(405, 'Invalid method.')
  if (/^\/(driver|passenger|office|auth|connect)$/.test(route)) {
    res.writeHead(302, { Location: route + '/' + url.search })
    return res.end()
  }
  const file = route.endsWith('/') ? route + 'index.html' : route
  const ext = path.extname(file)
  if (
    [
      '/connect/hub.js',
      '/EVGO-toolkit.zip',
      '/index.html',
      '/studio.js',
      '/studio.css',
      '/tokens.json',
    ].includes(decodeURIComponent(file)) ||
    decodeURIComponent(file).endsWith('/driver.png')
  )
    fail(404, 'Not found.')
  if (
    !/^\/(?:driver|passenger|office|auth|connect|track|assets)\//.test(file) &&
    ![
      '/geo.js',
      '/geo.css',
      '/files.js',
      '/files.css',
      '/notifications.js',
      '/notifications.css',
      '/push-worker.js',
      '/schedule.js',
      '/business.js',
      '/live.js',
      '/service.js',
      '/service.css',
      '/contact.js',
      '/finance.js',
      '/live.css',
      '/icons.js',
      '/system.css',
    ].includes(file)
  )
    fail(404, 'Not found.')
  if (
    !types[ext] ||
    !/^\/(?:(?:driver|passenger|office|auth|connect|track)\/)?(?:assets\/(?:leaflet\/(?:images\/)?)?)?[\w .-]+$/.test(
      decodeURIComponent(file),
    )
  )
    fail(404, 'Not found.')
  const full = path.join(__dirname, decodeURIComponent(file))
  if (!fs.existsSync(full)) fail(404, 'Not found.')
  res.setHeader('Content-Type', types[ext])
  if (file.includes('/assets/')) res.setHeader('Cache-Control', 'private, max-age=86400')
  fs.createReadStream(full)
    .on('error', () => res.destroy())
    .pipe(res)
}
async function start() {
  store = await open()
  health = operations.monitor(store)
  try {
    await files.initialize(store, process.env.EVGO_FILE_KEY)
    auth = await authService.start(store)
    await require('./backend/eligibility.cjs').initialize(store)
    push = require('./backend/push.cjs').create(store)
  } catch (e) {
    await store.close()
    throw e
  }
  const server = createServer((req, res) => {
    operations.observe(req, res)
    serve(req, res).catch((e) => {
      if (e.code === 'ER_DUP_ENTRY')
        e = { status: 409, message: 'That phone, email or record is already in use.' }
      if (!e.status) console.error(e.code || e.name)
      if (res.headersSent) return res.destroy()
      res.statusCode = e.status || (e instanceof SyntaxError ? 400 : 503)
      json(res, { error: e.status ? e.message : 'Check your request and try again.' })
    })
  })
  server.requestTimeout = 90000
  server.headersTimeout = 15000
  server.listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0', () =>
    console.log('EV GO ready'),
  )
  const stop = () => {
    server.close(() => store.close())
    setTimeout(() => server.closeAllConnections(), 2500).unref()
  }
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
}
start().catch((e) => {
  console.error('EV GO startup failed', e.code || e.message)
  process.exitCode = 1
})
