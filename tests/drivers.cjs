const assert = require('node:assert/strict')
const { seed, command } = require('../backend/domain.cjs')
const state = seed()
const run = (action, payload) => command(state, 'office', 1, action, payload)
const profile = { name: 'Example', phone: '09988223344', licence: 'L-1', nrc: 'Test' }
const ref = run('addDriver', { profile })
const driver = state.drivers[0]
const archive = () => run('archiveDriver', { ref, reason: 'Removed by Office' })
for (const status of ['Active', 'Scheduled', 'Pending', 'Completed']) {
  state.trips = [{ id: 2, status, rate: 10, driver: ref }]
  assert.throws(archive, status === 'Completed' ? /Settle trips/ : /Resolve pending/)
}
state.trips[0].batch = 5
for (const status of ['Pending', 'Approved', 'Paid']) {
  state.payouts = [{ status, driver: ref, amount: 5000 }]
  assert.throws(archive, /Settle trips/)
}
state.payouts[0].batch = 5
state.bookings = [
  { id: 1, trip: 2, status: 'Cancelled', riders: [{ seat: 'B1', canceled: true, cash: 5000 }] },
]
assert.throws(archive, /Settle trips/)
state.batches = [{ id: 5, driver: ref, recoveryTrips: [2] }]
const history = () => JSON.stringify([state.bookings, state.trips, state.payouts, state.batches])
const before = history()
archive()
assert.equal(driver.status, 'Archived')
assert.throws(() => run('approve', { ref }), /archive status/)
assert.throws(() => run('updateDriver', { ref, car: 0 }), /archive status/)
run('restoreDriver', { ref })
assert.equal(driver.status, 'Pending')
assert.equal(driver.id, ref)
assert.equal(history(), before)
console.log('Driver archive protects open trips, payouts, recoveries and settled history.')
