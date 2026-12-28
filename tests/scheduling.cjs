const assert = require('node:assert/strict')
const T = require('../schedule.js')
const { seed } = require('./fixtures.cjs')
const { command, project } = require('../backend/domain.cjs')
const clock = Date.now
let now = Date.parse('2028-02-28T17:29:59Z')
Date.now = () => now
try {
  assert.equal(T.day(), '2028-02-28')
  const window = {
    id: 1,
    date: '2028-02-28',
    time: '23:30',
    durationMinutes: 90,
    driver: 7,
    car: 8,
    status: 'Scheduled',
  }
  assert.equal(T.arrival(window), '2028-02-29 01:00')
  for (const time of ['25:10', '00:60', '9:02', '00:00:01', ''])
    assert.ok(Number.isNaN(T.start({ ...window, time })))
  for (const date of ['2027-02-29', '2028-02-30', '2028-13-01', '2028-00-31', '2028-01-1'])
    assert.ok(Number.isNaN(T.start({ ...window, date })))
  for (const durationMinutes of [0, -1, 0.5, null, 10081, '60'])
    assert.ok(Number.isNaN(T.end({ ...window, durationMinutes })))
  const next = { ...window, id: 2, date: '2028-02-29', time: '00:59' }
  assert.equal(T.conflict([window], { ...next, driver: 1 }), window)
  assert.equal(T.conflict([window], { ...next, car: 1 }), window)
  assert.equal(T.conflict([window], { ...next, driver: 1, car: 1 }), undefined)
  assert.equal(T.conflict([window], { ...next, time: '01:00' }), undefined)
  assert.equal(T.conflict([window], window), undefined)
  for (const status of ['Pending', 'Scheduled', 'Active'])
    assert.ok(T.conflict([{ ...window, status }], next))
  for (const status of ['Completed', 'Cancelled', 'Rejected'])
    assert.equal(T.conflict([{ ...window, status }], next), undefined)
  const s = seed(),
    office = (a, p) => command(s, 'office', 1, a, p)
  const passenger = { id: 111, name: 'A', phone: '09900000000' }
  const trip = 902,
    t = s.trips.find((d) => d.id === trip)
  assert.equal(T.conflict(s.trips, t), undefined)
  const rider = { seat: 'B1', name: 'A', phone: passenger.phone, pickup: 'A', drop: 'B' }
  const payload = { trip, owner: 'A', phone: passenger.phone, riders: [rider], parcels: 0, total: 50000 }
  const book = () => command(s, 'passenger', passenger, 'book', payload)
  t.time = '00:00'
  assert.ok(T.open(t))
  const id = book()
  assert.ok(
    project(s, 'passenger', passenger)
      .trips.find((x) => x.id === trip)
      .taken.includes('B1'),
  )
  now += 1000
  assert.equal(T.day(), '2028-02-29')
  assert.ok(!T.open(t))
  assert.throws(book, /no longer open/)
  assert.throws(() => office('accept', { ref: id }), /closed/)
  assert.throws(() => office('saveBooking', { item: { ...s.bookings.at(-1), id: 0 } }), /future/)
  assert.throws(() => office('publish', { trips: [t] }), /future/)
  assert.ok(!project(s, 'passenger', { id: 112 }).trips.some((x) => x.id === trip))
  assert.ok(project(s, 'passenger', passenger).trips.some((x) => x.id === trip))
  office('publish', { trips: [{ ...t, time: '00:01' }] })
  office('accept', { ref: id })
  assert.throws(
    () => office('publish', { trips: [{ ...t, prices: { ...t.prices, B1: 0 } }] }),
    /reserved/,
  )
  console.log(
    'Passed Myanmar midnight, leap dates, driver-only and car-only overlap, adjacent times, departure cutoff, history and reserved seats.',
  )
} finally {
  Date.now = clock
}
