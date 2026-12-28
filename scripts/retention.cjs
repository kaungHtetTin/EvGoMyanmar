const { open } = require('../backend/mysql.cjs')
const { review, redact } = require('../backend/retention.cjs')
async function main() {
  const [action,id,ticket,confirm] = process.argv.slice(2)
  const store = await open({...process.env, EVGO_SEED:''})
  try {
    if (action==='review') return console.table(await review(store.pool,true))
    if (action!=='redact' || !/^[a-f0-9-]{36}$/.test(id||'') ||
        !/^[A-Z0-9-]{4,40}$/.test(ticket||'') || confirm!=='--approved-no-hold')
      throw Error('Expected file ID, review ticket and approval')
    await redact(store,id,ticket)
    console.log('Image removed. Review status and audit preserved.')
  } finally { await store.close() }
}
main().catch(()=>{ console.error('Retention action refused. Check approval, status and database.');process.exitCode=1 })
