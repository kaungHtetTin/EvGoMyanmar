// An optional delivery channel. The durable inbox works even when outbound HTTPS is unavailable.
const { createHash } = require('node:crypto')
const webpush = require('web-push')
const { check } = require('./auth.cjs')
const hash = (endpoint) => createHash('sha256').update(endpoint).digest()
function validate(sub) {
  let url
  try {
    url = new URL(sub?.endpoint)
  } catch {}
  const ok =
    url &&
    url.protocol === 'https:' &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.hash &&
    url.href === sub.endpoint &&
    url.href.length <= 2048 &&
    ([
      'fcm.googleapis.com',
      'updates.push.services.mozilla.com',
      'push.apple.com',
      'web.push.apple.com',
    ].includes(url.hostname) ||
      /^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname))
  check(ok, 'Unsupported push service.')
  check(
    typeof sub.keys?.p256dh === 'string' &&
      /^[A-Za-z0-9_-]{87}$/.test(sub.keys.p256dh) &&
      typeof sub.keys.auth === 'string' &&
      /^[A-Za-z0-9_-]{22}$/.test(sub.keys.auth),
    'Invalid push subscription.',
  )
  return { endpoint: url.href, keys: { auth: sub.keys.auth, p256dh: sub.keys.p256dh } }
}
function create(store, env = process.env, sender = webpush.sendNotification.bind(webpush)) {
  const { EVGO_PUSH_PUBLIC: publicKey, EVGO_PUSH_PRIVATE: privateKey, EVGO_PUSH_CONTACT: contact } = env
  const enabled = !!(publicKey && privateKey && contact)
  if (enabled) webpush.setVapidDetails(contact, publicKey, privateKey)
  let running = false,
    next = 0,
    queued = false
  async function route(auth, u, body) {
    check(enabled, 'Push is not configured.')
    await auth.limit('push|' + u.id, 60)
    const subscription = validate(body.subscription)
    return store.transact(async (c) => {
      await auth.recheck(c, u)
      const digest = hash(subscription.endpoint)
      if (body.action === 'subscribe') {
        await c.execute('DELETE FROM evgo_push WHERE session_digest=?', [u.session])
        await c.execute(
          'INSERT INTO evgo_push(endpoint_hash,session_digest,account_id,subscription) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE session_digest=?,account_id=?,subscription=?,pending_ms=NULL,attempts=0,next_ms=0',
          [
            digest,
            u.session,
            u.id,
            JSON.stringify(subscription),
            u.session,
            u.id,
            JSON.stringify(subscription),
          ],
        )
      } else if (body.action === 'unsubscribe')
        await c.execute('DELETE FROM evgo_push WHERE session_digest=? AND endpoint_hash=?', [
          u.session,
          digest,
        ])
      else check(body.action === 'status', 'Invalid push action.')
      const [[active]] = await c.execute(
        'SELECT 1 FROM evgo_push WHERE session_digest=? AND endpoint_hash=?',
        [u.session, digest],
      )
      return { active: !!active }
    })
  }
  async function deliver(row) {
    const now = Date.now(),
      key = [row.endpoint_hash, row.session_digest, row.pending_ms]
    const where = ' WHERE endpoint_hash=? AND session_digest=? AND pending_ms=?'
    const [lease] = await store.pool.execute(
      'UPDATE evgo_push SET next_ms=?' + where + ' AND next_ms<=?',
      [now + 30000, ...key, now],
    )
    if (!lease.affectedRows) return
    try {
      // Never put customer, location or financial details on a lock screen.
      await sender(validate(JSON.parse(row.subscription)), JSON.stringify({ role: row.kind }), {
        TTL: 300,
        timeout: 5500,
        urgency: 'high',
      })
    } catch (e) {
      if ([404, 410].includes(e.statusCode))
        return store.pool.execute('DELETE FROM evgo_push' + where, key)
      if (row.attempts < 3 && now - row.pending_ms < 300000) {
        return store.pool.execute('UPDATE evgo_push SET attempts=attempts+1,next_ms=?' + where, [
          now + 15000 * 2 ** row.attempts,
          ...key,
        ])
      }
    }
    await store.pool.execute('UPDATE evgo_push SET pending_ms=NULL' + where, key)
  }
  // Bound concurrency and recover abandoned leases on subsequent traffic. No daemon or cron.
  async function drain(force = false) {
    if (!enabled) return
    if (running) {
      queued = queued || force
      return
    }
    if (!force && Date.now() < next) return
    running = true
    next = Date.now() + 15000
    try {
      const now = Date.now()
      const [rows] = await store.pool.execute(
        'SELECT p.*,a.kind FROM evgo_push p JOIN evgo_sessions s ON s.digest=p.session_digest AND s.account_id=p.account_id JOIN evgo_accounts a ON a.id=p.account_id WHERE s.expires_ms>? AND a.enabled=1 AND p.pending_ms IS NOT NULL AND p.next_ms<=? ORDER BY p.pending_ms LIMIT 24',
        [now, now],
      )
      for (let i = 0; i < rows.length; i += 3) await Promise.all(rows.slice(i, i + 3).map(deliver))
      if (rows.length === 24) queued = true
    } catch {
      console.warn('Push delivery deferred.')
    } finally {
      running = false
      if (queued) {
        queued = false
        setTimeout(() => drain(true), 200).unref()
      }
    }
  }
  return { route, drain, publicKey: enabled ? publicKey : null }
}
module.exports = { create, validate }
