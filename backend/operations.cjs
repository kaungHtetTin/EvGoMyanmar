// Per-worker, bounded metrics. No request bodies, identifiers, paths or cookies.
const { performance } = require('node:perf_hooks')
const counts = { requests: 0, errors: 0, slow: 0, busy: 0, conflicts: 0, limited: 0, queued: 0 }
const durations = []
let lastError = null
function observe(req, res) {
  if (!req.url.startsWith('/api/')) return
  counts.busy++
  const start = performance.now()
  res.once('close', () => {
    const ms = Math.round(performance.now() - start)
    counts.busy--
    counts.requests++
    durations[(counts.requests - 1) % 512] = ms
    const status = res.writableFinished ? res.statusCode : 499
    if (status === 409) counts.conflicts++
    if (status === 429) counts.limited++
    if (status >= 500) {
      counts.errors++
      lastError = new Date().toISOString()
    }
    if (ms > 2000) counts.slow++
    if (status >= 500 || ms > 2000)
      console.error(JSON.stringify({ event: 'evgo.api', status, ms, at: Date.now() }))
  })
}
function monitor(store) {
  const {pool} = store
  pool.on('enqueue', () => counts.queued++)
  let pending, last = 0, latency = 0
  async function ready() {
    if (Date.now() - last < 2000) return
    if (!pending) {
      const start = performance.now()
      pending = pool.query({sql:'SELECT revision FROM evgo_meta WHERE id=1',timeout:3000})
        .then(([[row]]) => {
          if (!row?.revision) throw Error('Database unavailable')
          latency = Math.round(performance.now() - start)
          last = Date.now()
        }).finally(() => { pending = null })
    }
    let timer
    try {
      await Promise.race([pending, new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Database timeout')), 4000)
      })])
    } finally { clearTimeout(timer) }
  }
  async function report() {
    await ready()
    const sorted = [...durations].sort((a,b) => a-b)
    const [[db]] = await pool.query(`SELECT COALESCE(SUM(data_length+index_length),0) AS bytes
      FROM information_schema.tables WHERE table_schema=DATABASE() AND LEFT(table_name,5)='evgo_'`)
    const review = await require('./retention.cjs').review(pool)
    return {
      ...counts, lastError, dbMs:latency, dbMB:Math.ceil(Number(db.bytes)/1048576),
      poolLimit:Number(process.env.DB_POOL_SIZE || 3), review,
      rssMB: Math.ceil(process.memoryUsage().rss/1048576),
      cpuSeconds: Math.round(Object.values(process.cpuUsage()).reduce((a,b)=>a+b,0)/1e6),
      uptime: Math.floor(process.uptime()), p95: sorted[Math.ceil(sorted.length*.95)-1] || 0,
    }
  }
  return { ready, report }
}
module.exports = { monitor, observe }
