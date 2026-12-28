const assert = require('node:assert/strict')
const { day } = require('../schedule.js')
const { report, close, validDate } = require('../backend/accounting.cjs')
const { split } = require('../finance.js')
const today = day(),
  yesterday = day(-1),
  staff = { id: 1, name: 'Office' }
const check = (ok, msg) => assert.ok(ok, msg)
const row = {
  price: 50000,
  discount: 3000,
  extra: 8000,
  parcelCount: 2,
  cash: 8000,
  paid: 40000,
  seat: 'B1',
  cashDriver: 2,
}
assert.deepEqual(split([row]), { seat: 47000, parcel: 1000, extra: 0 })
assert.deepEqual(split([{ ...row, parcelCount: null }]), { seat: 47000, parcel: 0, extra: 1000 })
assert.equal(validDate('2023-02-29'), false)
assert.equal(validDate(day(1)), false)
const s = {
  trips: [{ id: 1, driver: 3, date: day(2) }],
  drivers: [],
  bookings: [{ id: 4, trip: 1, status: 'Confirmed', riders: [row] }],
  slips: [
    {
      booking: 4,
      id: 1,
      method: 'Bank',
      account: '001',
      status: 'Verified',
      receivedDate: yesterday,
      verifiedAt: new Date().toISOString(),
      amount: 40000,
    },
    { booking: 4, status: 'Pending', amount: 1000 },
  ],
  logs: [
    {
      action: 'lock',
      subject: 2,
      at: yesterday + 'T17:29:59Z',
      details: { before: 0, after: 10000, seat: 'B1', booking: 4, trip: 1 },
    },
    {
      action: 'saveCash',
      collector: 2,
      at: yesterday + 'T17:30:00Z',
      details: { before: 10000, after: 8000, seat: 'B1', booking: 4, trip: 1 },
    },
  ],
  payouts: [{ status: 'Approved', amount: 4000 }],
  batches: [],
}
const ledger = report(s)
assert.equal(ledger.dues[0].due, 7000)
assert.deepEqual(
  ledger.entries.map((x) => [x.date, x.office, x.driverCash]),
  [
    [today, 0, -2000],
    [yesterday, 40000, 0],
    [yesterday, 0, 10000],
  ],
)
const previous = { date: yesterday, opening: 1000, count: 2, counted: 41000, expected: 41000 }
close(s, previous, staff, check)
assert.throws(() => close(s, previous, staff, check))
const p = { date: today, count: 1, expected: 41000, counted: 40000 }
assert.throws(() => close(s, p, staff, check))
assert.equal(close(s, { ...p, note: 'Recount' }, staff, check).variance, -1000)
s.batches.push({ id: 1, date: today, amount: -2000, driver: 2 })
assert.throws(() => close(s, { ...p, note: 'Stale' }, staff, check))
const last = close(
  s,
  { date: today, count: 2, expected: 43000, counted: 43000, note: 'Late transfer' },
  staff,
  check,
)
assert.equal(last.revision, 2)
assert.equal(last.opening, 41000)
assert.equal(last.cash, -2000)
assert.equal(s.closings.length, 3)
assert.throws(() => close(s, previous, staff, check))
console.log(
  'Passed MMK allocation, posting dates, Myanmar midnight, cash deltas, opening carry, variance controls and late settlement.',
)
