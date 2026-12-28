const Finance = require('../finance.js')
const returnedByDriver = (r) =>
  (r.refunds || []).reduce((n, x) => n + (x.payer === 'Driver' ? x.amount : 0), 0)

// A cancelled fare isn't revenue. A replacement also never collected the original driver's cash.
// Keep one receivable per collector/trip, backed by receipts, refunds and immutable paid batches.
function recoveries(s, driver) {
  const trips = new Map(s.trips.map((d) => [d.id, d]))
  const pending = new Set((s.slips || []).filter((x) => x.status === 'Pending').map((x) => x.booking))
  const settled = new Map()
  for (const batch of s.batches || [])
    for (const id of batch.recoveryTrips || []) settled.set(batch.driver + '-' + id, batch.id)
  const rows = new Map()
  for (const b of s.bookings) {
    const d = trips.get(b.trip)
    for (const r of b.riders) {
      if (!r.cash) continue
      const collector = r.cashDriver ?? d.driver
      if ((driver != null && collector !== driver) || (!r.canceled && !r.noShow && collector === d.driver))
        continue
      const key = collector + '-' + d.id
      const row = rows.get(key) || {
        trip: d.id,
        driver: collector,
        cash: 0,
        returned: 0,
        due: 0,
        waiting: false,
        batch: settled.get(key) || 0,
      }
      row.cash += r.cash
      row.returned += returnedByDriver(r)
      row.due = row.cash - row.returned
      row.waiting ||=
        !['Cancelled', 'Completed'].includes(d.status) ||
        pending.has(b.id) ||
        ((r.canceled || r.noShow) && Finance.remaining(r) > 0)
      rows.set(key, row)
    }
  }
  return [...rows.values()]
}
module.exports = { recoveries, returnedByDriver }
