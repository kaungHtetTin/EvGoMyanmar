const assert = require('node:assert/strict')
const { guest, view, publish, prune } = require('../backend/tracking.cjs').create()
const { provisionLinks, project } = require('../backend/domain.cjs')
const trip = { id: 1, status: 'Active', driver: 8, gps: true, gpsSession: 'session', car: 1 }
const booking = { id: 5, status: 'Confirmed', trip: 1, riders: [{ seat: 'B1' }, { seat: 'B2' }] }
const db = {
  trips: [trip],
  bookings: [booking],
  cars: [{ id: 1, plate: 'A', model: 'M' }],
  roles: [
    { id: 1, access: ['map', 'book'] },
    { id: 2, access: ['book'] },
  ],
  staff: [
    { id: 1, active: true, role: 1 },
    { id: 2, active: true, role: 2 },
  ],
}
assert.ok(provisionLinks(db))
const { B1, B2 } = booking.trackingLinks
assert.notEqual(B1, B2)
assert.equal(provisionLinks(db), false)
assert.equal(project(db, 'office', 2).bookings[0].trackingLinks, undefined)
assert.equal(project(db, 'office', 1).bookings[0].trackingLinks.B1, B1)
const fix = { trip: 1, driver: 8, sequence: 1, lat: 16, lng: 96, accuracy: 5, age: 0 }
const now = Date.now
let tick = now()
try {
  Date.now = () => tick
  const office = () => view(db, new URLSearchParams('role=office&user=1&trip=1'))
  assert.throws(() => publish(db, fix, 'wrong'))
  assert.throws(() => publish(db, { ...fix, lat: 91 }, 'session'))
  assert.throws(() => publish(db, { ...fix, age: 31000 }, 'session'))
  publish(db, fix, 'session')
  assert.throws(() => publish(db, fix, 'session'))
  assert.equal(guest(db, B1).location.lat, 16)
  booking.riders[0].state = 'dropped'
  assert.deepEqual(guest(db, B1), { stage: 6 })
  assert.equal(guest(db, B2).location.lat, 16)
  tick += 32000
  assert.equal(office().age, 32000)
  tick += 59000
  assert.deepEqual(guest(db, B2).location, { state: 'waiting' })
  publish(db, { ...fix, sequence: 2 }, 'session')
  publish(db, { trip: 1, driver: 8, revoked: true }, 'session')
  assert.deepEqual(office(), { state: 'off' })
  assert.throws(() => publish(db, { ...fix, sequence: 3 }, 'session'))
  trip.gpsSession = 'new'
  prune(db)
  publish(db, fix, 'new')
  assert.equal(office().lat, 16)
  trip.status = 'Cancelled'
  prune(db)
  assert.deepEqual(guest(db, B2), { stage: 6 })
  assert.throws(() => publish(db, fix, 'new'))
  console.log('Passed stale fixes, revocation, role access, per-rider expiry, rotation and cancellation.')
} finally {
  Date.now = now
}
