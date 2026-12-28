const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const webpush = require('web-push')
const { create } = require('../backend/push.cjs')
const keys = webpush.generateVAPIDKeys()
const env = {
  EVGO_PUSH_PUBLIC: keys.publicKey,
  EVGO_PUSH_PRIVATE: keys.privateKey,
  EVGO_PUSH_CONTACT: 'mailto:admin@example.test',
}
async function run() {
  const store = await require('../backend/mysql.cjs').open()
  try {
    const auth = await require('../backend/auth.cjs').start(store)
    const [[{ id }]] = await store.pool.query("SELECT id FROM evgo_accounts WHERE kind='office'")
    const u = { id, session: randomBytes(32) }
    await store.pool.execute('INSERT INTO evgo_sessions VALUES(?,?,?)', [
      u.session,
      id,
      Date.now() + 60000,
    ])
    let calls = 0,
      mode = 'success'
    const dest = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/example',
      keys: {
        p256dh: webpush.generateVAPIDKeys().publicKey,
        auth: randomBytes(16).toString('base64url'),
      },
    }
    const push = create(store, env, async (subscription, message, options) => {
      calls++
      assert.deepEqual(JSON.parse(message), { role: 'office' })
      const request = webpush.generateRequestDetails(subscription, message, options)
      assert(request.body.length > 0 && request.headers.Authorization.includes('vapid'))
      if (mode !== 'success') throw Object.assign(Error('Test failure'), { statusCode: mode })
    })
    const action = (action, subscription = dest) => push.route(auth, u, { action, subscription })
    const pending = async () => {
      const [[row]] = await store.pool.query('SELECT * FROM evgo_push')
      return row
    }
    await assert.rejects(action('subscribe', { ...dest, endpoint: 'https://example.test/test' }), {
      status: 422,
    })
    assert((await action('subscribe')).active)
    const notify = async () =>
      store.change(
        (await store.current()).revision,
        (s) => {
          s.announcements.unshift({ text: 'Only inside the app', to: 'All' })
        },
        (c, s, _, old) => require('../backend/notifications.cjs').record(c, old, s, 'post'),
      )
    await notify()
    await notify()
    assert((await pending()).pending_ms)
    await Promise.all([push.drain(true), push.drain(true)])
    assert.equal(calls, 1)
    assert.equal((await pending()).pending_ms, null)
    mode = 503
    await notify()
    await push.drain(true)
    assert.equal((await pending()).attempts, 1)
    mode = 410
    await notify()
    await push.drain(true)
    assert.equal(await pending(), undefined)
    await action('subscribe')
    assert(!(await action('unsubscribe')).active)
    await action('subscribe')
    await store.pool.execute('DELETE FROM evgo_sessions WHERE digest=?', [u.session])
    assert.equal(await pending(), undefined)
    console.log(
      'Passed opt-in, VAPID request generation, coalescing, retry, expiry, opt-out and session revocation.',
    )
  } finally {
    await store.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
