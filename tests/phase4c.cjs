const assert = require('node:assert/strict')
const { seed } = require('./fixtures.cjs')
const { balance, command, project } = require('../backend/domain.cjs')
const { due, total } = require('../backend/seed.cjs')
const { recoveries } = require('../backend/recovery.cjs')
const Finance = require('../finance.js')

function setup(seats = ['B1', 'B2']) {
  const s = seed(),
    trip = s.trips.find((x) => x.id === 902),
    person = { id: 111, name: 'Min', phone: '09900000000' }
  const office = (a, p) => command(s, 'office', 1, a, p)
  const id = command(s, 'passenger', person, 'book', {
    trip: 902,
    phone: person.phone,
    owner: person.name,
    parcels: 0,
    total: 50000 * seats.length,
    riders: seats.map((seat) => ({ seat, name: seat, phone: person.phone, pickup: 'A', drop: 'B' })),
  })
  const b = s.bookings.find((x) => x.id === id)
  office('accept', { ref: id })
  const drive = (a, seat, amount) => command(s, 'driver', 1, a, { trip: 902, booking: id, seat, amount })
  const send = (amount) => {
    office('send', { ref: id, slip: { provider: 1, amount } })
    return s.slips.at(-1)
  }
  const verify = (x) =>
    office('verify', {
      ref: x.id,
      amount: x.amount,
      matched: true,
      provider: 1,
      account: x.account,
      reference: 'PAY-' + x.id,
    })
  const settle = (net, recoveryTrips = []) =>
    office('settleYes', { ids: [902], advanceIds: [], net, recoveryTrips })
  function ride(seat, cash = 0) {
    drive('arrive', seat)
    drive('board', seat)
    if (cash) drive('lock', seat, cash)
    drive('start')
    drive('dropYes', seat)
    drive('finishYes')
  }
  return { s, trip, person, id, b, office, drive, send, verify, settle, ride }
}

// A booking-level transfer has the same effect in either seat order and at every payment stage.
for (const missing of ['B1', 'B2'])
  for (const when of ['prepaid', 'pending', 'active', 'late']) {
    const { b, trip, s, drive, send, verify, settle, ride } = setup()
    const other = missing === 'B1' ? 'B2' : 'B1'
    if (when === 'prepaid') verify(send(50000))
    const slip = when === 'pending' ? send(50000) : null
    drive('goPick')
    drive('absentYes', missing)
    if (slip) verify(slip)
    if (when === 'active') verify(send(50000))
    ride(other)
    if (when === 'late') {
      assert.throws(() => settle(0), /passenger balances/)
      verify(send(50000))
    }
    assert.deepEqual(
      b.riders.map((r) => r.paid),
      missing === 'B1' ? [0, 50000] : [50000, 0],
    )
    assert.equal(total(b), 50000)
    assert.equal(due(b), 0)
    assert.equal(balance(s, trip).remaining, 0)
    assert.equal(balance(s, trip).fee, 5000)
    assert.throws(() => send(1))
    settle(45000)
    assert.equal(s.batches.at(-1).amount, 45000)
    assert.throws(() => settle(45000))
  }

{
  const { s, drive, send, verify, id, office, b, ride, settle, person } = setup()
  const ref = id + '-B1',
    fee = (amount, reason) => office('noShowFee', { ref, amount, reason })
  const x = send(80000)
  drive('goPick')
  drive('absentYes', 'B1')
  assert.throws(() => send(1))
  verify(x)
  assert.equal(x.refundable, 30000)
  assert.deepEqual(
    b.riders.map((r) => r.paid),
    [30000, 50000],
  )
  assert.throws(() => fee(1000, 'too early'))
  assert.throws(() => office('saveCash', { ref, amount: 1, reason: 'Absent' }))
  ride('B2')
  assert.throws(() => settle(45000), /no-show/)
  assert.throws(() => fee(30001, 'large'))
  assert.throws(() => fee(5000, ''))
  fee(5000, 'Policy')
  assert.throws(() => fee(1, 'again'))
  office('saveRefund', { ref, amount: 10000, reference: 'RF-11' })
  assert.throws(() => office('saveRefund', { ref, amount: 10000, reference: 'RF-11' }), /already/)
  assert.throws(() => office('saveRefund', { ref, amount: 15001, reference: 'RF-22' }))
  assert.throws(() => settle(45000), /no-show/)
  office('saveRefund', { ref, amount: 15000, reference: 'RF-22' })
  assert.equal(Finance.remaining(b.riders[0]), 0)
  assert.equal(project(s, 'passenger', person).bookings[0].riders[0].refunds, undefined)
  settle(45000)
}

{
  // Full absence, two pending slips confirmed in reverse order and a failed transfer.
  const { b, id, office, s, drive, verify, send, settle } = setup()
  const a = send(40000),
    z = send(60000)
  drive('goPick')
  drive('absentYes', 'B2')
  drive('absentYes', 'B1')
  drive('finishYes')
  assert.equal(due(b), 0)
  verify(z)
  office('rejectSlip', { ref: a.id, reason: 'Unpaid' })
  assert.equal(Finance.split(b.riders).seat, 0)
  for (const row of b.riders)
    if (row.paid)
      office('saveRefund', { ref: id + '-' + row.seat, amount: row.paid, reference: 'RETURN-' + row.seat })
  settle(0)
  assert.equal(s.batches.at(-1).amount, 0)
}
{
  const { b, office, drive, verify, send, id, ride, settle } = setup(['B1', 'B2', 'C1'])
  const x = send(80000)
  office('cancelYes', { ref: id + '-B1', source: 'Passenger' })
  drive('goPick')
  drive('absentYes', 'B2')
  verify(x)
  assert.deepEqual(
    b.riders.map((x) => x.paid),
    [50000, 0, 30000],
  )
  assert.equal(b.riders[0].refundTarget, 50000)
  ride('C1', 20000)
  assert.equal(due(b), 0)
  settle(25000)
}
{
  const { s, b, id, drive, office, settle } = setup(['B1'])
  const ref = id + '-B1'
  office('saveCash', { ref, amount: 20000, reason: 'Earlier cash' })
  drive('goPick')
  drive('absentYes', 'B1')
  drive('finishYes')
  assert.ok(recoveries(s, 1).find((x) => x.trip === 902).waiting)
  office('saveRefund', { ref, amount: 12000, reference: 'DR-100', payer: 'Driver' })
  office('saveRefund', { ref, amount: 8000, reference: 'OF-100' })
  assert.equal(recoveries(s, 1).find((x) => x.trip === 902).due, 8000)
  assert.equal(b.riders[0].cash, 20000)
  settle(-8000, [902])
}
{
  // Unsettled historical payment requires explicit Office action, once.
  const { b, drive, office, id, ride, settle, send, verify } = setup()
  verify(send(50000))
  drive('goPick')
  b.riders[0].state = 'absent'
  ride('B2')
  assert.throws(() => settle(45000), /no-show/)
  office('reconcileNoShow', { ref: id })
  assert.equal(due(b), 0)
  assert.throws(() => office('reconcileNoShow', { ref: id }))
  settle(45000)
}
console.log(
  'Phase 4C passed both seat orders, payment timing, cancellations, excess, fees, refunds, legacy review and cash recovery.',
)

// Second proof verified first, first proof later rejected. Unverified money
// cannot consume a travelling rider's balance.
{
  const { b, drive, verify, send, office, ride, settle } = setup()
  const first = send(50000),
    second = send(50000)
  drive('goPick')
  drive('absentYes', 'B1')
  assert.deepEqual(Finance.proofParts(b, second), [{ seat: 'B2', amount: 50000 }])
  verify(second)
  office('rejectSlip', { ref: first.id, reason: 'Not received' })
  ride('B2')
  assert.equal(due(b), 0)
  assert.deepEqual(
    b.riders.map((r) => r.paid),
    [0, 50000],
  )
  settle(45000)
}
