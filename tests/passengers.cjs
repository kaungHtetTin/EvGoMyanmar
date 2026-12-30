const assert = require('node:assert/strict')
const { directory, move } = require('../backend/passengers.cjs')
const { seed } = require('../backend/seed.cjs')
const Contact = require('../contact.js')
const s = seed()
const tel = '09765432100'
const rider = '09234567891'
const accounts = [
  { id: 1, name: 'Buyer', phone: tel },
  { id: 2, name: 'Email', email: 'no-trip@example.test' },
]
s.trips.push({ id: 9, status: 'Completed' })
function seat(phone, number, extra) {
  return {
    name: 'Guest',
    phone,
    seat: number,
    price: 50000,
    extra: 0,
    discount: 0,
    paid: 20000,
    cash: 30000,
    ...extra,
  }
}
s.bookings.push({
  id: 1,
  trip: 9,
  accountId: 1,
  owner: 'Buyer',
  phone: '+959765432100',
  status: 'Confirmed',
  riders: [
    seat('၀၉၇၆၅၄၃၂၁၀၀', 'B1'),
    seat('+95 9 234 567 891', 'B2'),
    seat(rider, 'B3', { canceled: true, cash: 0, refundTarget: 20000, refund: 15000 }),
    seat(tel, 'B4', { cash: 0, state: 'absent', noShow: true, refundTarget: 10000, refund: 10000 }),
  ],
  fareCredit: { paid: 7000, cash: 0, refund: 7000, canceled: true },
})
s.bookings.push({
  id: 2,
  trip: 9,
  owner: 'Buyer',
  phone: tel,
  status: 'Confirmed',
  riders: [seat(tel, 'C1', { cash: 0 })],
})
let { persons } = directory(s, accounts)
assert.equal(persons.size, 3)
const buyer = persons.get('R1'),
  other = persons.get('G' + rider)
assert.equal(buyer.spent, 135000)
assert.equal(buyer.balance, 30000)
assert.equal(buyer.trips, 1)
assert.equal(buyer.history.size, 2)
assert.equal(other.spent, 0)
assert.equal(other.balance, 0)
assert.equal(other.trips, 1)
assert.equal(other.history.size, 1)
assert.equal(other.open, true)
assert.equal(persons.get('R2').trips, 0)
move(s, 'R1', tel, '09700000001')
accounts[0].phone = '09700000001'
accounts.push({ id: 3, name: 'New owner', phone: tel })
persons = directory(s, accounts).persons
assert.equal(persons.get('R1').spent, 135000)
assert.equal(persons.get('R3').spent, 0)
assert.equal(Contact.restriction({ [tel]: 'Banned' }, '+95 9 765 432 100'), 'Banned')
assert.equal(Contact.restriction({ '+959765432100': 'Suspended' }, '၀၉၇၆၅၄၃၂၁၀၀'), 'Suspended')
console.log(
  'Passenger identity, multiple seats, completed trips, credits, no-show fees, refunds and reassigned phones passed.',
)
