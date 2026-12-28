const { areas, permissionKeys, day } = require('../backend/seed.cjs')
const personNames = [
  'Min Thu',
  'Su Hlaing',
  'Ko Htet',
  'Hnin Ei',
  'May Oo',
  'Zaw Win',
  'Aye Mon',
  'Thiri Lwin',
  'Myo Min',
  'Thu Ya',
  'Wai Lin',
  'Ma Hsu',
]
const driverNames = [
  'Ko Aung',
  'Kyaw Min',
  'Nay Lin',
  'Htet Wai',
  'Aung Myo',
  'Zin Ko',
  'Ye Yint',
  'Thant Zin',
  'Min Khant',
  'Ko Zaw',
  'Nyan Lin',
  'Aung Thu',
]
const models = ['BYD M6', 'Denza D9', 'BYD e6', 'MG EP']
const routes = [
  ['Yangon', 'Mandalay'],
  ['Mandalay', 'Yangon'],
  ['Yangon', 'Bagan'],
  ['Bagan', 'Yangon'],
  ['Yangon', 'Naypyitaw'],
  ['Naypyitaw', 'Mandalay'],
]
const defLayout = ['A1', 'B1', 'B2', 'C1', 'C2', 'C3']
const dataSeat = (j, seat, price, from, to) => ({
  seat,
  name: personNames[j % 12],
  phone: '09000000' + String((j % 12) + 100),
  price,
  extra: 0,
  discount: 0,
  pickup: 24 + (j % 12) + ' Lake Rd, ' + from,
  drop: 68 + (j % 12) + ' Central Rd, ' + to,
  pin: [24 + (j % 6) * 9, 36 + (j % 3) * 18],
  end: [75 - (j % 6) * 8, 27 + (j % 3) * 22],
  paid: 0,
  cash: 0,
  canceled: false,
  refund: 0,
})
const fare = (r) => r.price + r.extra - r.discount
function seed() {
  const drivers = driverNames.map((name, i) => ({
    name,
    id: i + 1,
    status: i < 9 ? 'Approved' : 'Pending',
    phone: '099000000' + (10 + i),
    car: i < 9 ? i + 1 : 0,
    rate: i === 1 ? 8 : null,
    licence: 'D-024' + (50 + i),
    nrc: '12/••••••/' + (124000 + i),
    rating: (4.9 - (i % 4) / 10).toFixed(1),
  }))
  const cars = drivers.map(({ id }, i) => ({
    id,
    plate: ['YGN', 'MDY', 'NPT'][i % 3] + ' ' + ((i % 8) + 1) + 'K-' + (3821 + 61 * i),
    model: models[i % 4],
    color: ['Pearl white', 'Black', 'Silver'][i % 3],
    rows: [1, 2, 3],
    active: true,
  }))
  const trips = [],
    bookings = [],
    slips = [],
    batches = []
  function add(offset, i, status, count, scale = 1) {
    const d = drivers[i % 9],
      [from, to] = routes[i % 6]
    const tr = {
      id: 800 + trips.length,
      from,
      to,
      date: day(offset),
      time: ['07:00', '08:30', '10:00', '11:30', '13:00', '15:00', '17:00', '19:00', '20:00'][i % 9],
      driver: d.id,
      car: d.car,
      status,
      prices: Object.fromEntries(
        defLayout.map((id) => [id, Math.round((id === 'A1' ? 65000 : 50000) * scale)]),
      ),
      rows: [1, 2, 3],
      rate: d.rate ?? 10,
      source: i % 2 ? 'Office' : 'Driver',
      batch: 0,
    }
    trips.push(tr)
    for (let j = 0; j < count; j++) {
      const id = 1500 + bookings.length,
        seat = defLayout[j],
        r = dataSeat((i * 5 + j) % 12, seat, tr.prices[seat], from, to)
      if (j === 0) r.extra = 5000
      const b = {
        id,
        trip: tr.id,
        owner: r.name,
        phone: r.phone,
        riders: [r],
        status: status === 'Scheduled' && j === 0 ? 'Pending' : 'Confirmed',
        source: j % 2 ? 'Office' : 'Passenger',
        date: day(offset < 0 ? offset : 0),
      }
      if (status === 'Completed' || j === 1) {
        r.paid = i % 4 === 2 ? 0 : j % 2 ? fare(r) : 20000
        if (status === 'Completed') r.cash = fare(r) - r.paid
      }
      if (status === 'Completed' && j === 0) b.rating = 4 + (i % 2)
      bookings.push(b)
      if (j === 2 && ['Scheduled', 'Active'].includes(status))
        slips.push({
          id: 300 + slips.length,
          booking: id,
          amount: 20000,
          method: 'KBZPay',
          status: 'Pending',
          date: day(),
        })
    }
    return tr
  }
  for (let k = 30; k > 0; k--) {
    const count = [4, 3, 4, 2, 3, 2, 2][k % 7]
    for (let j = 0; j < count; j++) {
      const tr = add(
        -k,
        (j + k) % 9,
        'Completed',
        2 + ((j + k) % 5),
        [1.15, 1, 1.25, 0.8, 1.35, 0.95, 1][k % 7],
      )
      if (k >= 4) {
        let batch = batches.find((x) => x.driver === tr.driver && x.date === day(-Math.floor(k / 4) * 4))
        if (!batch) {
          batch = {
            id: 80 + batches.length,
            driver: tr.driver,
            date: day(-Math.floor(k / 4) * 4),
            ids: [],
            staff: 'Su Myat',
          }
          batches.push(batch)
        }
        tr.batch = batch.id
        batch.ids.push(tr.id)
      }
    }
  }
  for (let j = 1; j < 4; j++) add(0, j, 'Completed', 3 + (j % 3))
  for (let j = 4; j < 8; j++) add(0, j, 'Scheduled', 0)
  for (let j = 1; j < 4; j++) {
    const tr = add(2, j, 'Scheduled', 0)
    tr.source = 'Driver'
  }
  for (let j = 1; j < 6; j++) {
    const trip = add(1, j + 6, 'Scheduled', 0)
    // The Bagan departure uses the same driver as the 07:00 Yangon trip.
    if (trip.driver === 1) trip.time = '16:00'
  }
  add(1, 0, 'Scheduled', 0)
  bookings.filter((b) => trips.find((t) => t.id === b.trip).driver === 1).at(-1).phone = '09900000000'
  const staff = [
    { id: 1, name: 'Su Myat', role: 1, active: true, email: 'su@example.com' },
    { id: 2, name: 'Han Lin', role: 2, active: true, email: 'han@example.com' },
    { id: 3, name: 'May Zin', role: 3, active: true, email: 'may@example.com' },
  ]
  return {
    my: false,
    drivers,
    cars,
    trips,
    bookings,
    slips,
    batches,
    staff,
    actor: 1,
    rate: 10,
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
    methods: ['KBZPay', 'WavePay', 'AYA Pay', 'CB Pay'].map((name, i) => ({
      id: i + 1,
      name,
      account: 'EV GO Office',
      phone: '0900000030' + i,
      active: true,
    })),
    logs: [{ at: new Date().toLocaleString('en-GB'), user: 'Su Myat', text: 'Office demo initialized' }],
    payouts: [],
    issues: [],
    blocked: {},
    rules: 'Contact the office to cancel a seat or change a trip.',
    refunds: 'Driver cancellation receives a full refund. Other cases are reviewed manually.',
    support: '09 000 000 221',
    emergency: '09 000 000 222',
    promos: [{ id: 1, name: 'EVGO', amount: 5000, active: true }],
    announcements: [],
    min: 0,
    max: 0,
    read: 0,
  }
}
module.exports = { seed }
