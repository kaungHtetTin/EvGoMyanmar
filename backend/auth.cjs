const { randomBytes, scrypt, createHash, timingSafeEqual } = require('node:crypto')
const derive = require('node:util').promisify(scrypt)
const Contact = require('../contact.js')
const { command } = require('./domain.cjs')
const { areas, permissionKeys } = require('./seed.cjs')
const digest = (v) => createHash('sha256').update(v).digest()
const hours = 12
const kinds = ['passenger', 'driver', 'office']
const columns =
  'id,kind,subject_id AS subject,display_name AS name,phone,email,emergency,enabled,must_change AS temporary'
function fail(status, message) {
  throw Object.assign(Error(message), { status })
}
function requireAccess(v) {
  if (!v) fail(403, 'This account does not have permission.')
}
function check(v, msg) {
  if (!v) fail(422, msg)
}
function phone(v) {
  if (!v) return null
  const n = Contact.canonical(String(v))
  check(/^\+?\d{7,15}$/.test(n), 'Enter a valid phone number.')
  return n
}
function email(v) {
  if (!v) return null
  const s = String(v).trim().toLowerCase()
  check(s.length <= 190 && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(s), 'Enter a valid email.')
  return s
}
function name(v) {
  check(typeof v === 'string' && v.trim() && v.length <= 100 && !/[<>]/.test(v), 'Enter a valid name.')
  return v.trim()
}
let busy = 0
async function hash(password, salt = randomBytes(16).toString('hex')) {
  check(
    typeof password === 'string' && password.length >= 10 && password.length <= 128,
    'Use 10–128 characters for your password.',
  )
  if (busy >= 3) fail(429, 'Please wait and try again.')
  busy++
  try {
    const key = await derive(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 })
    return salt + '.' + key.toString('hex')
  } finally {
    busy--
  }
}
async function matches(password, stored) {
  const value = stored || '0'.repeat(32) + '.' + '0'.repeat(64)
  const computed = await hash(password, value.split('.')[0])
  return timingSafeEqual(Buffer.from(computed), Buffer.from(value)) && !!stored
}
function publicUser(u) {
  return {
    id: u.id,
    kind: u.kind,
    subject: u.subject,
    name: u.name,
    phone: u.phone || '',
    email: u.email || '',
    emergency: u.emergency || '',
    temporary: !!u.temporary,
    enabled: !!u.enabled,
  }
}
function access(state, u) {
  if (!u?.enabled) return false
  if (u.kind === 'office')
    return state.staff.some((x) => x.id === u.subject && x.active && state.roles.some((r) => r.id === x.role))
  if (u.kind === 'driver')
    return state.drivers.some(
      (x) => x.id === u.subject && !['Suspended', 'Banned', 'Archived'].includes(x.status),
    )
  return !require('./passengers.cjs').statusFor(state, 'R' + u.id, u.phone)
}
function roleOf(state, u) {
  if (u.kind !== 'office') return null
  const actor = state.staff.find((x) => x.id === u.subject && x.active)
  return state.roles.find((x) => x.id === actor?.role)
}
async function add(c, kind, subject, data, encoded, temporary = false) {
  const tel = phone(data.phone),
    mail = email(data.email)
  check(tel || mail, 'Enter a phone number or email.')
  const [result] = await c.execute(
    'INSERT INTO evgo_accounts(kind,subject_id,display_name,phone,email,password_hash,must_change) VALUES(?,?,?,?,?,?,?)',
    [kind, subject, name(data.name), tel, mail, encoded, temporary],
  )
  if (temporary) await deadline(c, result.insertId)
  return result.insertId
}
function cookie(req, kind) {
  const prefix = 'evgo_' + kind + '='
  return (req.headers.cookie || '')
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(prefix))
    ?.slice(prefix.length)
}
function setCookie(res, kind, token) {
  res.setHeader(
    'Set-Cookie',
    'evgo_' +
      kind +
      '=' +
      token +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
      (token ? hours * 3600 : 0) +
      (process.env.NODE_ENV === 'production' ||
      (process.env.EVGO_PRIVATE_PREVIEW === '1' && process.env.NODE_ENV !== 'test')
        ? '; Secure'
        : ''),
  )
}
async function deadline(c, id) {
  await c.execute('REPLACE INTO evgo_temporary_access(account_id,expires_ms) VALUES(?,?)', [
    id,
    Date.now() + 86400000,
  ])
}
async function resetTemporary(c, id, encoded) {
  await c.execute('UPDATE evgo_accounts SET password_hash=?,must_change=1 WHERE id=?', [encoded, id])
  await deadline(c, id)
  await revoke(c, id)
}
async function issue(c, id, temporary = false) {
  let expires = Date.now() + hours * 3600000
  if (temporary) {
    const [[row]] = await c.execute(
      'SELECT expires_ms FROM evgo_temporary_access WHERE account_id=? FOR UPDATE',
      [id],
    )
    if (!row || row.expires_ms <= Date.now()) fail(401, 'Temporary password expired. Contact the office.')
    expires = Math.min(expires, row.expires_ms)
  }
  const token = randomBytes(32).toString('hex')
  await c.execute('INSERT INTO evgo_sessions (digest,account_id,expires_ms) VALUES(?,?,?)', [
    digest(token),
    id,
    expires,
  ])
  return token
}
async function revoke(c, id) {
  await c.execute('DELETE FROM evgo_sessions WHERE account_id=?', [id])
}
async function start(store) {
  const { pool } = store
  // One grace period for accounts activated before expiration was introduced.
  await pool.execute(
    'INSERT IGNORE INTO evgo_temporary_access(account_id,expires_ms) SELECT id,? FROM evgo_accounts WHERE must_change=1',
    [Date.now() + 86400000],
  )
  const [[owner]] = await pool.query("SELECT id FROM evgo_accounts WHERE kind='office' AND subject_id=1")
  if (!owner) {
    const env = process.env
    if (!env.EVGO_ADMIN_PASSWORD || !env.EVGO_ADMIN_EMAIL)
      throw Error('First start requires EVGO_ADMIN_EMAIL and EVGO_ADMIN_PASSWORD.')
    const encoded = await hash(env.EVGO_ADMIN_PASSWORD)
    const { revision } = await store.current()
    try {
      await store.change(
        revision,
        (state) => {
          const s = state.staff.find((x) => x.id === 1)
          Object.assign(s, {
            email: email(env.EVGO_ADMIN_EMAIL),
            phone: phone(env.EVGO_ADMIN_PHONE) || '',
            name: name(env.EVGO_ADMIN_NAME || s.name),
          })
          state.roles.find((x) => x.id === 1).access = [...new Set([...areas, ...permissionKeys])]
        },
        async (c, state) => {
          await add(
            c,
            'office',
            1,
            state.staff.find((x) => x.id === 1),
            encoded,
          )
        },
      )
    } catch (e) {
      const [[existing]] = await pool.query(
        "SELECT id FROM evgo_accounts WHERE kind='office' AND subject_id=1",
      )
      if (!existing) throw e
    }
  }
  async function limit(key, max) {
    const bucket = digest(key),
      now = Date.now()
    await pool.execute(
      'INSERT INTO evgo_auth_limits(bucket,attempts,until_ms) VALUES(?,1,?) ON DUPLICATE KEY UPDATE attempts=IF(until_ms<=?,1,attempts+1), until_ms=IF(until_ms<=?,?,until_ms)',
      [bucket, now + 900000, now, now, now + 900000],
    )
    const [[r]] = await pool.execute('SELECT attempts FROM evgo_auth_limits WHERE bucket=?', [bucket])
    if (r.attempts > max) fail(429, 'Too many attempts. Try again in 15 minutes.')
    return bucket
  }
  async function identify(req, kind, allowTemp = false) {
    requireAccess(kinds.includes(kind))
    const token = cookie(req, kind)
    if (!token) fail(401, 'Sign in to continue.')
    const [[u]] = await pool.execute(
      'SELECT ' +
        columns +
        ', (SELECT revision FROM evgo_meta WHERE id=1) AS dbRevision,COALESCE((SELECT version FROM evgo_inboxes WHERE account_id=evgo_accounts.id),0) AS inboxVersion FROM evgo_accounts WHERE kind=? AND enabled=1 AND id=(SELECT account_id FROM evgo_sessions WHERE digest=? AND expires_ms>?)',
      [kind, digest(token), Date.now()],
    )
    const snapshot = u?.dbRevision ? await store.current(u.dbRevision) : null
    if (!snapshot || !access(snapshot.state, u)) fail(401, 'Sign in to continue.')
    if (req.headers['x-evgo-account'] && String(u.id) !== req.headers['x-evgo-account'])
      fail(401, 'Account changed.')
    if (u.temporary && !allowTemp) fail(401, 'Change your temporary password.')
    return Object.defineProperty(
      { ...publicUser(u), session: digest(token), inboxVersion: u.inboxVersion },
      'snapshot',
      { value: snapshot },
    )
  }
  async function recheck(c, u) {
    const [[ok]] = await c.execute(
      'SELECT account_id FROM evgo_sessions WHERE digest=? AND account_id=? AND expires_ms>? FOR UPDATE',
      [u.session, u.id, Date.now()],
    )
    if (!ok) fail(401, 'Sign in again.')
  }
  async function route(req, res, url, p) {
    const action = url.pathname.slice('/api/auth/'.length)
    const kind = url.searchParams.get('role')
    requireAccess(kinds.includes(kind))
    if (action === 'passengers') {
      requireAccess(kind === 'office' && ['GET', 'POST'].includes(req.method))
      const u = await identify(req, kind)
      return require('./passengers.cjs').route(
        store,
        { recheck, limit },
        u,
        url.searchParams,
        req.method === 'GET' ? null : p,
      )
    }
    if (req.method === 'GET') {
      if (action === 'terms') {
        const { state } = await store.current()
        return { rules: state.rules, refunds: state.refunds, support: state.support }
      }
      const u = await identify(req, kind, true)
      if (action === 'me') return publicUser(u)
      requireAccess(!u.temporary && action === 'users' && kind === 'office')
      const { state, revision } = await store.current()
      requireAccess(roleOf(state, u)?.id === 1)
      const [list] = await pool.query('SELECT ' + columns + ' FROM evgo_accounts ORDER BY id DESC')
      const archived = new Set(state.drivers.filter((x) => x.status === 'Archived').map((x) => x.id))
      const missing = (k, arr) =>
        arr
          .filter((x) => !list.some((a) => a.kind === k && a.subject === x.id))
          .map((x) => ({
            kind: k,
            subject: x.id,
            name: x.name,
            phone: x.phone || '',
            email: x.email || '',
          }))
      return {
        revision,
        users: list
          .filter(
            (x) =>
              (x.kind !== 'driver' || !archived.has(x.subject)) &&
              (x.kind !== 'passenger' || !state.passengerData?.archived['R' + x.id]),
          )
          .map(publicUser),
        pending: [
          ...missing('office', state.staff),
          ...missing(
            'driver',
            state.drivers.filter((d) => !archived.has(d.id)),
          ),
        ],
      }
    }
    if (action === 'logout') {
      await pool.execute('DELETE FROM evgo_sessions WHERE digest=?', [digest(cookie(req, kind) || '')])
      setCookie(res, kind, '')
      return { ok: true }
    }
    if (action === 'login' || action === 'signup') {
      const originLimit = await limit(action + '|' + req.socket.remoteAddress, action === 'signup' ? 35 : 150)
      await pool.query('DELETE FROM evgo_sessions WHERE expires_ms<UNIX_TIMESTAMP()*1000 LIMIT 100')
      await pool.query('DELETE FROM evgo_auth_limits WHERE until_ms<UNIX_TIMESTAMP()*1000 LIMIT 100')
      if (action === 'login') {
        const col = String(p.login).includes('@') ? 'email' : 'phone',
          value = col === 'email' ? email(p.login) : phone(p.login)
        check(value, 'Enter a phone number or email.')
        const bucket = await limit(kind + '|' + value, 10)
        const [[u]] = await pool.execute(
          'SELECT ' + columns + ',password_hash FROM evgo_accounts WHERE kind=? AND ' + col + '=?',
          [kind, value],
        )
        if (!(await matches(p.password, u?.password_hash)) || !access((await store.current()).state, u))
          fail(401, 'Check your login and password or contact the office.')
        const token = await store.transact(async (c) => {
          const [[fresh]] = await c.execute(
            'SELECT id FROM evgo_accounts WHERE id=? AND password_hash=? AND enabled=1 FOR UPDATE',
            [u.id, u.password_hash],
          )
          requireAccess(fresh)
          await c.execute('DELETE FROM evgo_auth_limits WHERE bucket=?', [bucket])
          await c.execute('UPDATE evgo_auth_limits SET attempts=GREATEST(attempts,1)-1 WHERE bucket=?', [
            originLimit,
          ])
          return issue(c, u.id, u.temporary)
        })
        setCookie(res, kind, token)
        return publicUser(u)
      }
      requireAccess(kind !== 'office')
      check(p.agree === true, 'Accept the terms to continue.')
      const data = { name: name(p.name), email: email(p.email), phone: phone(p.phone) }
      check(data.phone || (kind === 'passenger' && data.email), 'Enter a phone number.')
      const encoded = await hash(p.password)
      let token
      await store.change(
        (await store.current()).revision,
        (s) => {
          if (data.phone) requireAccess(!Contact.restriction(s.blocked, data.phone))
          if (kind === 'driver') return command(s, 'driver', 0, 'register', data)
          if (data.phone && s.passengerData) delete s.passengerData.guests[data.phone]
          s.logs.unshift({ at: new Date().toISOString(), user: data.name, text: 'Passenger registered' })
        },
        async (c, s, subject, old) => {
          const id = await add(c, kind, subject || null, data, encoded)
          if (kind === 'driver') await require('./notifications.cjs').record(c, old, s, 'register')
          token = await issue(c, id)
        },
      )
      setCookie(res, kind, token)
      return { ok: true }
    }
    const u = await identify(req, kind, true)
    if (action === 'password' || action === 'profile') {
      requireAccess(action === 'password' || (!u.temporary && kind !== 'office'))
      await limit('change|' + u.id, 15)
      const [[record]] = await pool.execute('SELECT password_hash FROM evgo_accounts WHERE id=?', [u.id])
      check(await matches(p.current, record.password_hash), 'Current password is incorrect.')
      let token
      if (action === 'password') {
        check(p.current !== p.password, 'Choose a different password.')
        const encoded = await hash(p.password)
        await store.transact(async (c) => {
          await recheck(c, u)
          await c.execute('UPDATE evgo_accounts SET password_hash=?,must_change=0 WHERE id=?', [
            encoded,
            u.id,
          ])
          await c.execute('DELETE FROM evgo_temporary_access WHERE account_id=?', [u.id])
          await revoke(c, u.id)
          token = await issue(c, u.id)
        })
      } else {
        const data = { name: name(p.name), phone: phone(p.phone), email: email(p.email) }
        check(data.phone || (kind === 'passenger' && data.email), 'Enter a phone number.')
        const emergency = String(p.emergency || '').slice(0, 40)
        await store.change(
          (await store.current()).revision,
          (s) => {
            if (data.phone) requireAccess(!Contact.restriction(s.blocked, data.phone))
            if (kind === 'passenger' && (data.phone || '') !== u.phone) {
              require('./passengers.cjs').move(s, 'R' + u.id, u.phone, data.phone)
              if (data.phone && s.passengerData) delete s.passengerData.guests[data.phone]
            }
            if (kind === 'driver') {
              check(
                !s.drivers.some((d) => d.id !== u.subject && phone(d.phone) === data.phone),
                'Phone already used.',
              )
              Object.assign(
                s.drivers.find((d) => d.id === u.subject),
                { name: data.name, phone: data.phone },
              )
            }
          },
          async (c) => {
            await recheck(c, u)
            await c.execute(
              'UPDATE evgo_accounts SET display_name=?,phone=?,email=?,emergency=? WHERE id=?',
              [data.name, data.phone, data.email, emergency, u.id],
            )
            await revoke(c, u.id)
            token = await issue(c, u.id)
          },
        )
      }
      setCookie(res, kind, token)
      return { ok: true }
    }
    requireAccess(kind === 'office' && !u.temporary && roleOf((await store.current()).state, u)?.id === 1)
    requireAccess(['activate', 'reset', 'toggle'].includes(action))
    if (action === 'activate')
      requireAccess(['driver', 'office'].includes(p.kind) && Number.isSafeInteger(p.subject))
    if (action === 'reset') {
      check(
        Number.isSafeInteger(p.id) && ['in-person', 'callback'].includes(p.verification),
        'Confirm identity in person or by a verified callback.',
      )
    }
    const encoded = action === 'toggle' ? null : await hash(p.password)
    await store.change(
      p.revision,
      (s) => {
        requireAccess(roleOf(s, u)?.id === 1)
        s.logs.unshift({
          user: u.name,
          at: new Date().toISOString(),
          text:
            'Account ' +
            action +
            ' · ' +
            (action === 'activate' ? p.kind + ' ' + p.subject : p.id) +
            (action === 'reset' ? ' · ' + p.verification : ''),
        })
      },
      async (c, s, result, old) => {
        await recheck(c, u)
        if (action === 'activate') {
          requireAccess(['driver', 'office'].includes(p.kind))
          const target = (p.kind === 'driver' ? s.drivers : s.staff).find((x) => x.id === p.subject)
          check(target && target.status !== 'Archived', 'Record unavailable.')
          const data = { ...target, email: email(p.email), phone: phone(p.phone) }
          if (p.kind === 'driver')
            check(data.phone === phone(target.phone), 'Use the registered driver phone.')
          else Object.assign(target, { phone: data.phone || '', email: data.email || '' })
          await add(c, p.kind, p.subject, data, encoded, true)
        } else {
          const [[target]] = await c.execute(
            'SELECT id,kind,phone,subject_id FROM evgo_accounts WHERE id=? FOR UPDATE',
            [p.id],
          )
          requireAccess(
            target && target.id !== u.id && !(target.kind === 'office' && target.subject_id === 1),
          )
          if (target.kind === 'passenger')
            check(
              !require('./passengers.cjs').statusFor(s, 'R' + target.id, target.phone),
              'Manage restricted accounts in Passengers.',
            )
          if (target.kind === 'driver')
            check(
              s.drivers.some((d) => d.id === target.subject_id && d.status !== 'Archived'),
              'Restore the driver first.',
            )
          if (action === 'reset') await resetTemporary(c, p.id, encoded)
          else {
            check(typeof p.enabled === 'boolean', 'Choose status.')
            await c.execute('UPDATE evgo_accounts SET enabled=? WHERE id=?', [p.enabled, p.id])
          }
          if (target.kind === 'driver' && action === 'toggle') {
            await require('./eligibility.cjs').sync(c, s)
            await require('./notifications.cjs').record(c, old, s, 'eligibility')
          } else if (target.kind === 'driver') {
            for (const d of s.trips.filter((t) => t.driver === target.subject_id && t.status === 'Active')) {
              d.gps = false
              d.gpsSession = null
            }
          }
          if (action === 'toggle') await revoke(c, p.id)
        }
      },
    )
    return { ok: true }
  }
  return { identify, route, recheck, limit }
}
module.exports = {
  add,
  hash,
  resetTemporary,
  publicUser,
  start,
  requireAccess,
  phone,
  email,
  roleOf,
  access,
  revoke,
  check,
  name,
}
