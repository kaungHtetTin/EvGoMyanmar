const sum = (arr, fn) => arr.reduce((n, x) => n + fn(x), 0)
const Finance = require('../finance.js')
const { day } = require('../schedule.js')
const areas = [
  'overview',
  'trips',
  'bookings',
  'map',
  'drivers',
  'cars',
  'people',
  'payments',
  'settlements',
  'reports',
  'support',
  'staff',
  'settings',
  'activity',
]
const permissionKeys = [
  'driver',
  'car',
  'trip',
  'approve',
  'book',
  'pay',
  'cash',
  'refund',
  'settle',
  'reopen',
  'payout',
  'user',
  'manageSupport',
  'export',
  'manageSettings',
  'manageStaff',
  'expense',
  'driverArchive',
  'carArchive',
  'passengerArchive',
  'passengerLogin',
]
const layoutFor = (rows) =>
  rows.flatMap((n, i) => Array.from({ length: n }, (_, j) => String.fromCharCode(65 + i) + (j + 1)))
const fare = (r) => r.price + r.extra - r.discount
const living = (b) => b.riders.filter((r) => !r.canceled)
const remain = (r) => fare(r) - r.paid - r.cash
const charged = (b) => b.riders.filter(Finance.billable)
const due = (b) => sum(charged(b), remain)
const total = (b) => sum(charged(b), fare)
function seed() {
  return {
    my: false,
    drivers: [],
    cars: [],
    trips: [],
    bookings: [],
    slips: [],
    batches: [],
    payouts: [],
    methods: [],
    issues: [],
    logs: [],
    promos: [],
    announcements: [],
    blocked: {},
    actor: 1,
    rate: 10,
    min: 0,
    max: 0,
    read: 0,
    support: '',
    emergency: '',
    rules: 'Contact the office to cancel a seat or change a trip.',
    refunds: 'Driver cancellation receives a full refund. Other cases are reviewed manually.',
    staff: [{ id: 1, name: 'Super Admin', email: '', role: 1, active: true }],
    roles: [
      { id: 1, name: 'Super Admin', access: [...areas, ...permissionKeys] },
      {
        id: 2,
        name: 'Booking staff',
        access: ['overview', 'bookings', 'trips', 'map', 'book', 'people', 'support'],
      },
      {
        id: 3,
        name: 'Accountant',
        access: [
          'overview',
          'payments',
          'settlements',
          'reports',
          'pay',
          'cash',
          'refund',
          'settle',
          'payout',
          'export',
        ],
      },
    ],
  }
}
const access = {
  driver: 'approve updateDriver newDriver addDriver editDriver suspend ban rejectDriver reupload',
  driverArchive: 'archiveDriver restoreDriver',
  car: 'car saveCar assignCar',
  carArchive: 'archiveCar restoreCar',
  trip: 'newTrip duplicate editTrip reassign cancelTrip cancelTripYes activate complete closeTrip',
  approve: 'rejectTrip',
  book: 'newBook editBook saveBooking accept rejectBook cancelSeat cancelYes',
  pay: 'send record transfer verify rejectSlip retrySlip',
  cash: 'cash saveCash',
  refund: 'refund saveRefund noShowFee reconcileNoShow',
  expense: 'saveExpenseCategory postExpense voidExpense',
  settle: 'settle settleYes closeDay',
  reopen: 'reopen reopenYes',
  payout: 'payout payOutYes rejectPayout payOutPaid',
  manageSupport: 'ackSOS resolve announce post',
  manageSettings:
    'saveBusiness method saveMethod removeMethod saveRate savePolicies promo addPromo togglePromo',
  manageStaff: 'staff saveStaff',
  export: 'export print',
}

module.exports = {
  seed,
  areas,
  permissionKeys,
  access,
  day,
  layoutFor,
  remain,
  living,
  total,
  due,
}
