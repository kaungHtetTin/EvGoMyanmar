// Per-worker, bounded metrics. No request bodies, identifiers, paths or cookies.
const { performance } = require('node:perf_hooks')
const counts = { requests: 0, errors: 0, slow: 0, busy: 0, conflicts: 0, limited: 0, queued: 0 }
const durations = []
let lastError = null
const errors = []
let storage = null
const budget = Number(process.env.EVGO_DB_BUDGET_MB)
const threshold = Number.isFinite(budget) && budget > 0 ? budget : 3072
const recent = () => errors.filter((t) => Date.now() - t < 300000).length
function healthy() {
  return recent() < 3 && (!storage || storage.dbMB < threshold * 0.95)
}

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
      errors.push(Date.now())
      if (errors.length > 32) errors.shift()
      lastError = new Date().toISOString()
    }
    if (ms > 2000) counts.slow++
    if (status >= 500 || ms > 2000)
      console.error(
        JSON.stringify({ event: status >= 500 ? 'EVGO_API_5XX' : 'evgo.api', status, ms, at: Date.now() }),
      )
  })
}
function monitor(store) {
  const { pool } = store
  pool.on('enqueue', () => counts.queued++)
  let pending,
    last = 0,
    latency = 0
  async function ready() {
    if (Date.now() - last < 2000) return
    if (!pending) {
      const start = performance.now()
      pending = pool
        .query({ sql: 'SELECT revision FROM evgo_meta WHERE id=1', timeout: 3000 })
        .then(([[row]]) => {
          if (!row?.revision) throw Error('Database unavailable')
          latency = Math.round(performance.now() - start)
          last = Date.now()
        })
        .finally(() => {
          pending = null
        })
    }
    let timer
    try {
      await Promise.race([
        pending,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('Database timeout')), 4000)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
  }
  async function space() {
    if (storage && Date.now() - storage.time < 60000) return storage
    const [[db]] = await pool.query({
      sql: 'SELECT COALESCE(SUM(data_length+index_length),0) AS bytes FROM information_schema.tables WHERE table_schema=DATABASE()',
      timeout: 3000,
    })
    const [[media]] = await pool.query({
      sql: 'SELECT COUNT(*) AS files, COALESCE(SUM(byte_count),0) AS bytes FROM evgo_files WHERE byte_count>0',
      timeout: 3000,
    })
    storage = {
      time: Date.now(),
      dbMB: Math.ceil(Number(db.bytes) / 1048576),
      limitMB: threshold,
      files: media.files,
      filesMB: Math.ceil(Number(media.bytes) / 1048576),
    }
    return storage
  }
  async function report() {
    await ready()
    const sorted = [...durations].sort((a, b) => a - b)
    const usage = await space()
    const review = await require('./retention.cjs').review(pool)
    return {
      ...counts,
      lastError,
      dbMs: latency,
      ...usage,
      recentErrors: recent(),
      ok: healthy(),
      sync: require('./sync.cjs').stats,
      reads: store.stats,
      poolLimit: Number(process.env.DB_POOL_SIZE || 3),
      review,
      rssMB: Math.ceil(process.memoryUsage().rss / 1048576),
      cpuSeconds: Math.round(Object.values(process.cpuUsage()).reduce((a, b) => a + b, 0) / 1e6),
      uptime: Math.floor(process.uptime()),
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1] || 0,
    }
  }
  return {
    ready,
    report,
    healthy: async () => {
      await space()
      return healthy()
    },
  }
}
module.exports = { monitor, observe }
