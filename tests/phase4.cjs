const assert = require('node:assert/strict')
const { seed } = require('./fixtures.cjs')
const { command, project } = require('../backend/domain.cjs')
const Finance = require('../finance.js')
const Schedule = require('../schedule.js')

const leap = { date: '2028-02-28', time: '23:55' }
assert.deepEqual(Schedule.series(leap, 3), ['2028-02-28', '2028-02-29', '2028-03-01'])
assert.deepEqual(Schedule.series(leap, 2, 7), ['2028-02-28', '2028-03-06'])
assert.deepEqual(Schedule.series(leap, 32), [])
assert.deepEqual(Schedule.series(leap, 2, 0), [])
const row = (price, paid, cash = 0) => ({ price, paid, cash, extra: 0, discount: 0 })
assert.deepEqual(Finance.repricing([row(30000, 50000), row(60000, 15000)]), {
  paid: [30000, 35000],
  credit: 0,
  cashConflict: false,
})
assert.deepEqual(Finance.repricing([row(30000, 50000), row(60000, 55000, 3000)]), {
  paid: [30000, 57000],
  credit: 18000,
  cashConflict: false,
})
assert.equal(Finance.repricing([row(30000, 0, 31000)]).cashConflict, true)

const s = seed(),
  person = { id: 111, name: 'A', phone: '09900000000' }
const office = (a, p) => command(s, 'office', 1, a, p)
const reserve = (seat) =>
  command(s, 'passenger', person, 'book', {
    trip: 902,
    owner: person.name,
    phone: person.phone,
    parcels: 0,
    riders: [{ name: 'M', phone: person.phone, pickup: 'A', drop: 'B', seat }],
    total: 50000,
  })
const id = reserve('B1')
office('accept', { ref: id })
const b = s.bookings.find((b) => b.id === id)
const trip = s.trips.find((d) => d.id === 902)
b.riders[0].paid = 20000
function move(seat, more = {}) {
  const item = structuredClone(b)
  item.riders[0].seat = seat
  return { item, quote: Schedule.quote(trip, [seat]), ...more }
}
reserve('C1')
assert.throws(() => office('saveBooking', move('C1')), /no longer available/)
assert.throws(() => office('saveBooking', move('A1', { quote: 'old' })))
office('saveBooking', move('A1', { total: 65000 }))
assert.equal(b.changes[0].delta, 15000)
assert.equal(b.riders[0].paid, 20000)
assert.equal(b.riders[0].price, 65000)
assert.ok(reserve('B1'))
office('publish', { trips: [{ ...trip, time: '07:15' }] })
assert.equal(b.changes[1].before.time, '07:00')
assert.equal(b.changes[1].after.time, '07:15')
assert.equal(b.changes[1].delta, 0)
assert.ok(
  project(s, 'passenger', person)
    .bookings.find((x) => x.id === id)
    .changes.every((c) => !('staff' in c)),
)
b.riders[0].paid = 65000
assert.throws(() => office('saveBooking', move('C2', { credit: 14000 })), /fare difference/)
office('saveBooking', move('C2', { credit: 15000 }))
assert.equal(b.fareCredit.paid, 15000)
assert.throws(() => office('saveBooking', move('A1')), /outstanding fare refund/)
office('saveRefund', { ref: id + '-DIFF', amount: 5000, reference: 'CHANGE-1001' })
assert.equal(Finance.remaining(b.fareCredit), 10000)
assert.throws(
  () => office('saveRefund', { ref: id + '-DIFF', amount: 10000, reference: 'CHANGE-1001' }),
  /already recorded/,
)
office('saveRefund', { ref: id + '-DIFF', amount: 10000, reference: 'CHANGE-1002' })
office('saveBooking', move('A1'))
assert.equal(b.riders[0].paid, 50000)
assert.equal(Finance.remaining(b.fareCredit), 0)
console.log('Phase 4 series, repricing, seat locks, history, rescheduling and staged refunds passed.')
