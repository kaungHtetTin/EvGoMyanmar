const assert = require('node:assert/strict')
const Finance = require('../finance.js')
const { seed } = require('./fixtures.cjs')
const { command, project } = require('../backend/domain.cjs')
const { model } = require('../backend/policy.cjs')
const summary = Finance.wallet(35100, [{ id: 1, amount: 30000, status: 'Approved' }])
assert.equal(summary.available, 5100)
assert.equal(Finance.settlement(summary, [{ net: 5100 }], false).blocked, false)
assert.equal(Finance.settlement(summary, [{ net: 5101 }], false).blocked, true)
const advance = Finance.wallet(50000, [
  { id: 2, amount: 30000, status: 'Paid' },
  { id: 3, amount: 9000, batch: 1, status: 'Paid' },
])
assert.equal(advance.available, 20000)
assert.equal(Finance.settlement(advance, [{ net: 25000 }], false).blocked, true)
assert.deepEqual(Finance.settlement(advance, [{ net: 30000 }], false).advanceIds, [2])
assert.equal(Finance.settlement(advance, [{ net: 25000 }], true).amount, -5000)
assert.equal(Finance.settlement(advance, [{ net: 35000, prior: 1000 }], true).amount, 4000)
assert.equal(Finance.remaining({ paid: 12000, cash: 0, refund: 5000, refundDone: true }), 7000)

const s = seed()
const office = (a, p) => command(s, 'office', 1, a, p)
const passenger = { id: 111, phone: '09900000000', name: 'A' }
const trip = 902,
  payload = {
    trip,
    owner: 'A',
    phone: passenger.phone,
    parcels: 0,
    total: 100000,
    riders: ['B1', 'B2'].map((seat) => ({
      seat,
      name: 'A',
      phone: passenger.phone,
      pickup: 'A',
      drop: 'B',
    })),
  }
const bid = command(s, 'passenger', passenger, 'book', payload)
office('accept', { ref: bid })
const msg = { trip, booking: bid, seat: 'B1', amount: 50000 }
const drive = (a) => command(s, 'driver', 1, a, msg)
drive('goPick')
drive('arrive')
drive('board')
drive('lock')
command(s, 'driver', 1, 'absentYes', { ...msg, seat: 'B2' })
drive('start')
drive('dropYes')
drive('finishYes')
const settle = (net) => office('settleYes', { ids: [trip], advanceIds: [], net })
const batch = settle(-5000)
office('reopenYes', { ref: batch, reason: 'Recheck cash' })
assert.equal(project(s, 'driver', 1).wallet.net, 0)
assert.throws(() => settle(-5000))
settle(0)
assert.equal(s.batches.at(-1).prior, -5000)
assert.equal(s.batches.at(-1).amount, 0)

const second = command(s, 'passenger', passenger, 'book', { ...payload, trip: 899 })
office('accept', { ref: second })
office('saveCash', { ref: second + '-B1', amount: 12000, reason: 'Counted' })
office('cancelYes', { ref: second + '-B1', source: 'Office', reason: 'Route closed' })
office('saveRefund', { ref: second + '-B1', amount: 5000, reference: 'REF-001' })
const book = s.bookings.at(-1)
const edit = structuredClone(book)
edit.riders[0].refund = 12000
edit.riders[0].refundTarget = 5000
edit.riders[0].refunds = []
edit.riders[1].paid = 10000
office('saveBooking', { item: edit })
assert.equal(book.riders[0].refund, 5000)
assert.equal(book.riders[0].refundTarget, 12000)
assert.equal(book.riders[0].refunds[0].reference, 'REF-001')
assert.equal(book.riders[1].paid, 0)
assert.equal(project(s, 'passenger', passenger).bookings[0].riders[0].refunds, undefined)
office('saveRefund', { ref: second + '-B1', amount: 7000, reference: 'REF-002' })
assert.equal(book.riders[0].refundDone, true)
console.log(
  'Passed partial reservations, advances, signed deltas, absent seats, legacy partial refunds, edit preservation and Office cancellation.',
)
