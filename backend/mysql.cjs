const mysql = require('mysql2/promise')
const fs = require('node:fs')
const path = require('node:path')
const { seed, provisionLinks } = require('./domain.cjs')
const tracking = require('./tracking.cjs')

// Table and column identifiers are fixed in code. All data is parameterized.
const tables = {
  drivers: ['car_id', 'status'],
  cars: [],
  trips: ['driver_id', 'car_id', 'status', 'departure', 'batch_id'],
  bookings: ['trip_id', 'status', 'contact'],
  slips: ['booking_id', 'amount', 'status'],
  batches: ['driver_id'],
  staff: [],
  roles: [],
  methods: [],
  logs: [],
  payouts: [],
  expenses: [],
  issues: [],
  promos: [],
  announcements: [],
}
const keys = Object.keys(tables)
const newestFirst = (k) => k === 'logs' || k === 'announcements'
const rows = (s, k) => new Map((s?.[k] || []).map((r, i) => [newestFirst(k) ? s[k].length - i : r.id, r]))
const settings = (s) =>
  JSON.stringify(Object.fromEntries(Object.entries(s).filter(([key]) => !keys.includes(key))))
const extra = {
  drivers: (r) => [r.car || null, r.status],
  trips: (r) => [r.driver, r.car, r.status, r.date, r.batch || null],
  bookings: (r) => [r.trip, r.status, r.phone],
  slips: (r) => [r.booking, r.amount, r.status],
  batches: (r) => [r.driver],
}
function serialize(k, r) {
  if (k !== 'bookings') return JSON.stringify(r)
  const { riders, trackingLinks, ...rest } = r
  return JSON.stringify(rest)
}
function conflict() {
  throw Object.assign(Error('Data changed. Check the latest details and try again.'), { status: 409 })
}
function number(v, fallback, max) {
  const n = Number(v || fallback)
  if (!Number.isInteger(n) || n < 1 || n > max) throw Error('Invalid database port or pool size')
  return n
}
function poolFor(env) {
  if (!env.DB_NAME || !env.DB_USER || (!env.DB_PASSWORD && !env.DB_SOCKET))
    throw Error('Set DB_NAME, DB_USER and DB_PASSWORD in the hosting environment.')
  const size = number(env.DB_POOL_SIZE, 3, 10)
  return mysql.createPool({
    host: env.DB_HOST || '127.0.0.1',
    port: number(env.DB_PORT, 3306, 65535),
    socketPath: env.DB_SOCKET || undefined,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    charset: 'utf8mb4',
    connectionLimit: size,
    maxIdle: Math.max(0, size - 1),
    idleTimeout: 30000,
    waitForConnections: true,
    queueLimit: 32,
    connectTimeout: 6000,
    enableKeepAlive: true,
    maxPreparedStatements: 64,
  })
}
async function transaction(pool, fn) {
  const c = await pool.getConnection()
  try {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    await c.beginTransaction()
    const result = await fn(c)
    await c.commit()
    return result
  } catch (e) {
    try {
      await c.rollback()
    } catch {
      c.destroy()
    }
    throw e
  } finally {
    c.release()
  }
}
async function insert(c, table, columns, records, upsert = false) {
  if (!records.length) return
  const row = '(' + columns.map(() => '?').join(',') + ')'
  const update = upsert
    ? ' ON DUPLICATE KEY UPDATE ' +
      columns
        .slice(1)
        .map((k) => k + '=VALUES(' + k + ')')
        .join(',')
    : ''
  for (let i = 0; i < records.length; i += 64) {
    const chunk = records.slice(i, i + 64)
    await c.execute(
      'INSERT INTO evgo_' +
        table +
        ' (' +
        columns.join(',') +
        ') VALUES ' +
        chunk.map(() => row).join(',') +
        update,
      chunk.flat(),
    )
  }
}
async function remove(c, table, column, ids) {
  for (let i = 0; i < ids.length; i += 128) {
    const chunk = ids.slice(i, i + 128)
    await c.execute(
      'DELETE FROM evgo_' + table + ' WHERE ' + column + ' IN (' + chunk.map(() => '?').join(',') + ')',
      chunk,
    )
  }
}
async function save(c, prev, state, revision) {
  if (state.slips.some((x) => x.image && x.image !== '/api/proofs/' + x.id))
    throw Object.assign(Error('Use encrypted file storage.'), { status: 422 })
  const changes = {}
  for (const k of keys) {
    const before = rows(prev, k),
      after = rows(state, k)
    if (after.size !== state[k].length) throw Object.assign(Error('Duplicate record'), { status: 422 })
    const changed = [...after].filter(([id, r]) => JSON.stringify(before.get(id)) !== JSON.stringify(r))
    changes[k] = { changed, removed: [...before.keys()].filter((id) => !after.has(id)) }
    if (k === 'logs' && (changes[k].removed.length || changed.some(([id]) => before.has(id))))
      throw Object.assign(Error('Activity history cannot be modified.'), { status: 422 })
  }
  // Release a moved/cancelled seat in this transaction before assigning its replacement.
  await remove(
    c,
    'riders',
    'booking_id',
    changes.bookings.changed.map(([id]) => id),
  )
  for (const k of [...keys].reverse()) await remove(c, k, 'id', changes[k].removed)
  for (const k of keys) {
    const values = changes[k].changed.map(([id, r]) => [id, ...(extra[k]?.(r) || []), serialize(k, r)])
    await insert(c, k, ['id', ...tables[k], 'details'], values, k !== 'logs')
  }
  const seats = changes.bookings.changed.flatMap(([id, b]) =>
    b.riders.map((r, i) => [
      id,
      i,
      b.trip,
      r.canceled || b.status === 'Cancelled' ? null : r.seat,
      b.trackingLinks?.[r.seat] || null,
      r.paid || 0,
      r.cash || 0,
      JSON.stringify(r),
    ]),
  )
  await insert(
    c,
    'riders',
    ['booking_id', 'ordinal', 'trip_id', 'active_seat', 'link_token', 'paid', 'cash', 'details'],
    seats,
  )
  if (prev) {
    const touched = {}
    for (const [key, { changed, removed }] of Object.entries(changes)) {
      if (changed.length || removed.length) touched[key] = [...changed.map(([id]) => id), ...removed]
    }
    const data = JSON.stringify(touched)
    await c.execute('INSERT INTO evgo_changes(revision,touched) VALUES(?,?)', [
      revision,
      data.length > 65536 ? 'null' : data,
    ])
    if (revision % 16 === 0) await c.execute('DELETE FROM evgo_changes WHERE revision<=?', [revision - 128])
  }
  const oldTrips = rows(prev, 'trips')
  const clear = changes.trips.changed.filter(
    ([id, d]) => !d.gps || d.status !== 'Active' || oldTrips.get(id)?.gpsSession !== d.gpsSession,
  )
  await remove(
    c,
    'locations',
    'trip_id',
    clear.map(([id]) => id),
  )
}
async function load(c, meta) {
  const state = JSON.parse(meta.settings)
  for (const k of keys) {
    const [list] = await c.query(
      'SELECT details FROM evgo_' + k + ' ORDER BY id ' + (newestFirst(k) ? 'DESC' : 'ASC'),
    )
    state[k] = list.map((x) => JSON.parse(x.details))
  }
  const bookings = rows(state, 'bookings')
  for (const b of state.bookings) b.riders = []
  const [riders] = await c.query(
    'SELECT booking_id,link_token,details FROM evgo_riders ORDER BY booking_id,ordinal',
  )
  for (const row of riders) {
    const b = bookings.get(row.booking_id),
      r = JSON.parse(row.details)
    b.riders.push(r)
    if (row.link_token) (b.trackingLinks ??= {})[r.seat] = row.link_token
  }
  return { revision: meta.revision, state }
}
async function open(env = process.env, imported = null) {
  if (env.EVGO_SEED === 'demo' && env.NODE_ENV !== 'test')
    throw Error('Demo fixtures require NODE_ENV=test. Use EVGO_SEED=clean.')
  const pool = poolFor(env)
  const stats = { snapshots: 0, incremental: 0, reloaded: 0 }
  // Replay only a contiguous revision range inside the same repeatable-read
  // transaction as meta. Missing entries (including older binaries) force a reload.
  async function read(c, meta) {
    const base = cache,
      gap = meta.revision - (base?.revision || 0)
    if (base && gap > 0 && gap <= 128) {
      const [records] = await c.execute(
        'SELECT touched FROM evgo_changes WHERE revision>? AND revision<=? ORDER BY revision',
        [base.revision, meta.revision],
      )
      if (records.length === gap) {
        const ids = new Map()
        let count = 0
        for (const row of records) {
          const change = JSON.parse(row.touched)
          if (!change) {
            count = Infinity
            break
          }
          for (const [k, values] of Object.entries(change)) {
            if (!keys.includes(k) || !Array.isArray(values) || !values.every(Number.isSafeInteger)) {
              count = Infinity
              break
            }
            if (!ids.has(k)) ids.set(k, new Set())
            for (const id of values) ids.get(k).add(id)
            count += values.length
          }
        }
        if (count <= 512) {
          const state = JSON.parse(meta.settings)
          for (const k of keys) {
            if (!ids.has(k)) {
              state[k] = base.state[k]
              continue
            }
            const list = [...ids.get(k)]
            const map = rows(base.state, k)
            for (const id of list) map.delete(id)
            const [changed] = await c.query('SELECT id,details FROM evgo_' + k + ' WHERE id IN (?)', [list])
            for (const { id, details } of changed) map.set(id, JSON.parse(details))
            if (k === 'bookings') {
              for (const r of changed) map.get(r.id).riders = []
              const [seats] = await c.query(
                'SELECT booking_id,link_token,details FROM evgo_riders WHERE booking_id IN (?) ORDER BY booking_id,ordinal',
                [list],
              )
              for (const row of seats) {
                const b = map.get(row.booking_id),
                  r = JSON.parse(row.details)
                b.riders.push(r)
                if (row.link_token) (b.trackingLinks ??= {})[r.seat] = row.link_token
              }
            }
            state[k] = Array.from(map.keys())
              .sort(newestFirst(k) ? (x, y) => y - x : (x, y) => x - y)
              .map((id) => map.get(id))
          }
          stats.incremental++
          stats.reloaded += count
          return { revision: meta.revision, state }
        }
      }
    }
    stats.snapshots++
    return load(c, meta)
  }
  let cache,
    pending,
    lastCleanup = 0
  const remember = (item) => {
    if (!cache || cache.revision <= item.revision) cache = item
    return item
  }
  try {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    for (const sql of schema.split(';')) if (sql.trim()) await pool.query(sql)
    const [fileIndex] = await pool.query("SHOW INDEX FROM evgo_files WHERE Key_name='evgo_file_page'")
    if (!fileIndex.length)
      try {
        await pool.query('CREATE INDEX evgo_file_page ON evgo_files(created_ms,file_id)')
      } catch (e) {
        if (e.code !== 'ER_DUP_KEYNAME') throw e
      }
    const [indices] = await pool.query("SHOW INDEX FROM evgo_bookings WHERE Key_name='evgo_status_page'")
    if (!indices.length)
      try {
        await pool.query('CREATE INDEX evgo_status_page ON evgo_bookings(status,id)')
      } catch (e) {
        if (e.code !== 'ER_DUP_KEYNAME') throw e
      }
    await transaction(pool, async (c) => {
      // The primary key serializes concurrent first starts without replacing existing data.
      await c.query(
        "INSERT INTO evgo_meta(id,schema_version,revision,settings) VALUES(1,1,0,'{}') ON DUPLICATE KEY UPDATE id=1",
      )
      const [[meta]] = await c.query('SELECT * FROM evgo_meta WHERE id=1 FOR UPDATE')
      if (meta.schema_version !== 1) throw Error('Unsupported EV GO schema version.')
      if (meta.revision) {
        if (imported) throw Error('Import refused. The destination is already initialized.')
        return
      }
      if (!imported && !['clean', 'demo'].includes(env.EVGO_SEED))
        throw Error('Empty database. Set EVGO_SEED=clean, or import an existing workspace.')
      const state =
        imported?.state || (env.EVGO_SEED === 'demo' ? require('../tests/fixtures.cjs').seed() : seed())
      state.expenses ??= []
      provisionLinks(state)
      if (imported) await imported.prepare(c, state)
      await save(c, null, state)
      await c.execute('UPDATE evgo_meta SET revision=?,settings=? WHERE id=1', [
        imported?.revision || 1,
        settings(state),
      ])
    })
  } catch (e) {
    await pool.end()
    throw e
  }
  async function revision() {
    const [[r]] = await pool.query('SELECT revision FROM evgo_meta WHERE id=1')
    return r.revision
  }
  // Reuse an immutable workspace for a single revision only. SQL remains authoritative across restarts/workers.
  async function current(min) {
    const requested = min ?? (await revision())
    while (!cache || cache.revision < requested) {
      if (!pending)
        pending = transaction(pool, async (c) => {
          const [[meta]] = await c.query('SELECT revision,settings FROM evgo_meta WHERE id=1')
          return remember(await read(c, meta))
        }).finally(() => {
          pending = null
        })
      await pending
    }
    return cache
  }
  async function change(expected, apply, sync, options = {}) {
    const { reserve, request, timed } = options
    const locked = reserve || request || timed
    const snapshot = locked ? null : await current()
    const item = await transaction(pool, async (c) => {
      let before = snapshot
      if (locked) {
        // Take the same row lock used by all writers before reading seat or schedule state.
        // The wait is managed by InnoDB across Node workers. No retry loop or process mutex.
        const [[meta]] = await c.query('SELECT revision,settings FROM evgo_meta WHERE id=1 FOR UPDATE')
        before = cache?.revision === meta.revision ? cache : await read(c, meta)
      }
      if (request) {
        const [[receipt]] = await c.execute(
          'SELECT payload_hash,result_id FROM evgo_command_receipts WHERE account_id=? AND request_id=?',
          [request.account, request.id],
        )
        if (receipt) {
          await request.authorize(c, before.state)
          if (!receipt.payload_hash.equals(request.hash))
            throw Object.assign(Error('Request ID already used for different details.'), { status: 409 })
          return { ...before, result: receipt.result_id ?? undefined }
        }
      }
      if (
        !Number.isSafeInteger(expected) ||
        expected < 1 ||
        expected > before.revision ||
        (!reserve && before.revision !== expected)
      )
        conflict()
      const state = structuredClone(before.state)
      const result = apply(state, before.revision)
      const [changed] = await c.execute(
        'UPDATE evgo_meta SET revision=revision+1,settings=? WHERE id=1 AND revision=?',
        [settings(state), before.revision],
      )
      if (!changed.affectedRows) conflict()
      if (sync) await sync(c, state, result, before.state, before.revision + 1)
      await save(c, before.state, state, before.revision + 1)
      if (request)
        await c.execute(
          'INSERT INTO evgo_command_receipts(account_id,request_id,payload_hash,result_id,created_ms) VALUES(?,?,?,?,?)',
          [request.account, request.id, request.hash, result ?? null, Date.now()],
        )
      return { state, revision: before.revision + 1, result }
    })
    remember({ state: item.state, revision: item.revision })
    return item
  }
  async function publish(p, session) {
    if (!Number.isSafeInteger(p?.trip) || typeof session !== 'string')
      throw Object.assign(Error('Tracking unavailable'), { status: 403 })
    return transaction(pool, async (c) => {
      const [[trip]] = await c.execute('SELECT details FROM evgo_trips WHERE id=? FOR UPDATE', [p.trip])
      const [[old]] = await c.execute('SELECT fix FROM evgo_locations WHERE trip_id=? FOR UPDATE', [p.trip])
      const t = tracking.create(p.trip, old?.fix)
      const result = t.publish({ trips: trip ? [JSON.parse(trip.details)] : [] }, p, session)
      const fix = t.latest(p.trip)
      await insert(
        c,
        'locations',
        ['trip_id', 'measured_ms', 'fix'],
        [[p.trip, fix.time, JSON.stringify(fix)]],
        true,
      )
      return result
    })
  }
  async function view(query, token) {
    const guest = !query
    if (guest && (typeof token !== 'string' || token.length !== 36))
      throw Object.assign(Error('Tracking unavailable'), { status: 404 })
    const trip = guest ? null : Number(query.get('trip'))
    if (!guest && !Number.isSafeInteger(trip))
      throw Object.assign(Error('Tracking unavailable'), { status: 404 })
    const lookup = guest ? '(SELECT trip_id FROM evgo_riders WHERE link_token=?)' : '?'
    const [[row]] = await pool.execute(
      'SELECT m.revision,l.trip_id,l.fix FROM evgo_meta m LEFT JOIN evgo_locations l ON l.trip_id=' +
        lookup +
        ' WHERE m.id=1',
      [guest ? token : trip],
    )
    const { state } = await current(row.revision)
    const t = tracking.create(row.trip_id, row.fix)
    return guest ? t.guest(state, token) : t.view(state, query)
  }
  // No cron/worker required. Readers independently reject any measurement aged 90 seconds.
  function cleanup() {
    if (Date.now() - lastCleanup < 30000) return
    lastCleanup = Date.now()
    pool
      .execute('DELETE FROM evgo_locations WHERE measured_ms < ? LIMIT 200', [lastCleanup - 90000])
      .catch(() => console.error('GPS cleanup deferred'))
  }
  return {
    pool,
    stats,
    transact: (fn) => transaction(pool, fn),
    revision,
    current,
    change,
    publish,
    view,
    cleanup,
    close: () => pool.end(),
  }
}
module.exports = { open }
