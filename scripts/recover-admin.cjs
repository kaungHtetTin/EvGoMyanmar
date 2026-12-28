// Run only from the hosting account with the production DB configuration.
// A password is never accepted on the command line or printed to a log.
const { open } = require('../backend/mysql.cjs')
const { resetTemporary, hash } = require('../backend/auth.cjs')
async function run() {
  if (process.stdin.isTTY || process.argv[2] !== '--confirm-owner' || !process.env.DB_NAME)
    throw Error('Supply the temporary password via stdin and confirm the hosting owner.')
  const password = require('node:fs').readFileSync(0,'utf8').replace(/\r?\n$/, '')
  if (/[\r\n]/.test(password)) throw Error('Expected one password')
  const encoded = await hash(password)
  const db = await open({ ...process.env, EVGO_SEED: '' })
  try {
    const { revision } = await db.current()
    await db.change(revision, s => {
      if (!s.staff.some(u => u.id === 1 && u.active && u.role === 1)) throw Error('Owner unavailable')
      s.logs.unshift({ user:'Hosting owner', at:new Date().toISOString(), text:'Super Admin password recovery' })
    }, async c => {
      const [[owner]] = await c.query("SELECT id FROM evgo_accounts WHERE kind='office' AND subject_id=1 AND enabled=1 FOR UPDATE")
      if (!owner) throw Error('Owner unavailable')
      await resetTemporary(c, owner.id, encoded)
    })
    console.log('Owner sessions revoked. Change the temporary password within 24 hours.')
  } finally { await db.close() }
}
run().catch(e => { console.error('Recovery failed:', e.status ? e.message : e.code || 'Check owner, DB and stdin'); process.exitCode = 1 })
