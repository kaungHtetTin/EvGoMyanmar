// Run once, off-host, using a read-only copy of the earlier private demo database.
process.env.TZ = 'Asia/Yangon'
const { DatabaseSync } = require('node:sqlite')
const { open } = require('../backend/mysql.cjs')
async function run() {
  if (!process.argv[2]) throw Error('Pass a path to the old SQLite file.')
  const source = new DatabaseSync(process.argv[2], { readOnly: true })
  let record
  try {
    record = source.prepare('SELECT revision,data FROM workspace WHERE id=1').get()
  } finally {
    source.close()
  }
  if (!record) throw Error('No workspace found.')
  const state = JSON.parse(record.data)
  for (const t of state.trips) {
    delete t.position
    t.gps = false
    t.gpsSession = null
  }
  // Newly issued links prevent previously distributed demo URLs from becoming public.
  for (const b of state.bookings) delete b.trackingLinks
  const store = await open(process.env, {
    state,
    revision: record.revision,
    prepare: require('../backend/files.cjs').prepareImport,
  })
  try {
    const loaded = await store.current()
    console.log(
      'Imported revision',
      loaded.revision,
      'trips',
      loaded.state.trips.length,
      'bookings',
      loaded.state.bookings.length,
    )
  } finally {
    await store.close()
  }
}
run().catch((e) => {
  console.error(e.code || e.message)
  process.exitCode = 1
})
