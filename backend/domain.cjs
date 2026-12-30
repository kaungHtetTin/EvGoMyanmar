const { eligible } = require('./eligibility.cjs')
const { recoveries, returnedByDriver } = require('./recovery.cjs')
const Contact = require('../contact.js')
const documents = require('./documents.cjs')
const Schedule = require('../schedule.js')
const Accounting = require('./accounting.cjs')
const Business = require('../business.js')
const config = require('./business.cjs')
const business = (s) => s.business || Business.defaults()
const Finance = require('../finance.js')
const { seed, access, day, layoutFor, remain, living, total, due } = require('./seed.cjs')
const { randomUUID } = require('node:crypto')
const get = (list, id) => list.find((v) => v.id === Number(id))
const next = (list) => Math.max(0, ...list.map((v) => v.id)) + 1
const sum = (list, fn) => list.reduce((a, b) => a + fn(b), 0)
const phone = (v) => String(v || '').replace(/\D/g, '')
const own = (b, user) => !!user.id && b.accountId === user.id
const now = () => new Date().toLocaleString('en-GB')
const valid = (v, max = 1e10) => Number.isSafeInteger(v) && v >= 0 && v <= max
function check(ok, message = 'Please check your details and try again.') {
  if (!ok) throw Object.assign(Error(message), { status: 422 })
}
function text(v, len = 120) {
  check(typeof v === 'string' && v.trim() && v.length <= len)
  return v.trim()
}
const pin = (v) => {
  if (v == null || Array.isArray(v)) return null // Old percentage-based mock pins are not coordinates.
  const point = Contact.point(v)
  check(point, 'Invalid map location.')
  return point
}
const pending = (s, b) =>
  sum(
    s.slips.filter((x) => x.booking === b.id && x.status === 'Pending'),
    (x) => x.amount,
  )
// Freeze the original seat order before releasing any seat. Later reviews can arrive in any order.
function allocate(s, b, reflow = false) {
  // Frozen cancellations always keep their original share. A proof submitted before
  // pickup may exceed the revised fare. Only that excess goes to no-show refunds.
  const slots = living(b)
    .sort((x, y) => Number(x.state === 'absent') - Number(y.state === 'absent'))
    .map((r) => ({ seat: r.seat, left: remain(r) }))
  for (const x of s.slips.filter((x) => x.booking === b.id && x.status === 'Pending')) {
    if (x.allocations && !reflow) {
      for (const part of x.allocations) {
        const slot = slots.find((v) => v.seat === part.seat)
        if (slot) slot.left -= part.amount
      }
      continue
    }
    x.allocations = Finance.proofParts(b, x, slots)
    check(sum(x.allocations, (p) => p.amount) === x.amount, 'Check transfer allocations.')
  }
}
// Verified office payments are booking-level. Cash stays with its original collector.
// Keep the original proof and log subsequent movements instead of rewriting receipts.
function redistribute(s, b) {
  const moves = []
  for (const r of living(b).filter((x) => x.state === 'absent')) {
    r.noShow = true
    r.cancelSource = 'No-show'
    if (r.refund || r.noShowFee) continue
    for (const other of b.riders.filter(Finance.billable)) {
      if (!r.paid) break
      const amount = Math.min(r.paid, remain(other))
      if (amount > 0) {
        other.paid += amount
        r.paid -= amount
        moves.push({ from: r.seat, to: other.seat, amount })
      }
    }
    r.refundTarget = r.paid + r.cash
    r.refundDone = !r.refundTarget
  }
  allocate(s, b, true)
  return moves
}
const pendingActive = (s, b) =>
  sum(
    s.slips.filter((x) => x.booking === b.id && x.status === 'Pending'),
    (x) =>
      x.allocations
        ? sum(
            x.allocations.filter((part) => living(b).some((r) => r.seat === part.seat)),
            (part) => part.amount,
          )
        : x.amount,
  )
const bookings = (s, d) => s.bookings.filter((b) => b.trip === d.id && b.status !== 'Cancelled')
// Per-projection index only. A mutation must always see the current bookings.
function byTrip(s) {
  const groups = new Map()
  for (const b of s.bookings) {
    if (b.status === 'Cancelled') continue
    if (!groups.has(b.trip)) groups.set(b.trip, [])
    groups.get(b.trip).push(b)
  }
  return (d) => groups.get(d.id) || []
}
const manifest = (s, d, list = bookings(s, d)) =>
  list
    .filter((b) => b.status === 'Confirmed')
    .flatMap(living)
const taken = (s, d) =>
  bookings(s, d)
    .flatMap(living)
    .map((r) => r.seat)
function collision(s, d) {
  const other = Schedule.conflict(s.trips, d)
  if (!other) return
  const who = other.driver === d.driver ? (other.car === d.car ? 'Driver and vehicle' : 'Driver') : 'Vehicle'
  check(
    false,
    who +
      ' already assigned to TR-' +
      other.id +
      ' · ' +
      other.date +
      ' ' +
      other.time +
      ' – ' +
      Schedule.arrival(other) +
      ' MMT.',
  )
}
function bookable(s, d, existing = false) {
  return (
    Schedule.open(d) &&
    (existing || !!Business.route(business(s), d)) &&
    eligible(get(s.drivers, d.driver)) &&
    !Schedule.conflict(s.trips, d)
  )
}
function seatConflict(message) {
  throw Object.assign(Error(message), { status: 409 })
}
function checkQuote(d, rows, quote) {
  if (
    quote !== undefined &&
    quote !==
      Schedule.quote(
        d,
        rows.map((r) => r.seat),
      )
  )
    seatConflict('Trip or fare changed. Review the latest departure and seat prices.')
}
function requireSeat(s, d, rows, except) {
  const locked = new Set(
    bookings(s, d)
      .filter((b) => b.id !== except)
      .flatMap(living)
      .map((r) => r.seat),
  )
  for (const r of rows) {
    const seat = r?.seat
    check(typeof seat === 'string' && /^[A-Z][1-9]$/.test(seat), 'Select a valid seat.')
    if (!Object.hasOwn(d.prices, seat) || !d.prices[seat] || locked.has(seat))
      seatConflict('Seat ' + seat + ' is no longer available. Choose another seat.')
    locked.add(seat)
  }
}
function balance(s, d, list) {
  const rows = manifest(s, d, list),
    { office, cash, otherCash } = Finance.collections(rows, d.driver),
    gross = office + cash,
    fee = Math.round((gross * d.rate) / 100)
  return {
    office,
    otherCash,
    cash,
    gross,
    fee,
    net: office - fee,
    earned: gross - fee,
    prior: d.settledNet ?? 0,
    remaining: sum(
      rows.filter((r) => r.state !== 'absent'),
      remain,
    ),
  }
}
const openTrips = (s, driver) =>
  s.trips.filter((t) => t.driver === driver && t.status === 'Completed' && !t.batch)
function wallet(s, driver, indexed = byTrip(s)) {
  const outstanding = sum(openTrips(s, driver), (t) => balance(s, t, indexed(t)).net - (t.settledNet ?? 0))
  return Finance.wallet(
    outstanding,
    s.payouts.filter((p) => p.driver === driver),
    recoveries(s, driver),
  )
}
function log(s, user, msg, details) {
  s.logs.unshift({ user, text: msg, at: now(), details })
}
const canonical = (v) =>
  v
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[၀-၉]/g, (c) => String(c.charCodeAt(0) - 0x1040))
    .replace(/[^\p{Letter}\p{Number}]/gu, '')
function reference(p) {
  const value = text(p.reference || p.reason, 100)
  check(canonical(value).length >= 3, 'Enter a valid transaction reference.')
  return value
}
function destination(provider) {
  check(provider?.active, 'Choose an active receiving account.')
  return {
    provider: provider.id,
    method: text(provider.name, 64),
    receiver: text(provider.account),
    account: text(provider.phone, 64),
  }
}
function auditSlip(s, actor, slip) {
  const { id, booking, amount, method, provider, account, status, reference } = slip
  const trip = get(s.bookings, booking).trip
  log(
    s,
    actor,
    [
      'PAY-' + id,
      'BK-' + booking,
      'TR-' + trip,
      status,
      amount + ' MMK',
      method,
      account,
      reference,
      slip.reason,
      slip.refundable && 'Refund ' + slip.refundable + ' MMK',
    ]
      .filter(Boolean)
      .join(' · '),
    {
      slip: id,
      booking,
      trip,
      amount,
      method,
      provider,
      account,
      status,
      reference,
      reason: slip.reason,
      refundable: slip.refundable,
      allocations: slip.allocations,
    },
  )
}
function driverInfo(d) {
  return { id: d.id, name: d.name, phone: d.phone, rating: d.rating, status: d.status, car: d.car }
}
function vehicle(s, id) {
  const { model, color, plate, rows, active } = get(s.cars, id) || {}
  return { model, color, plate, rows, active }
}
function journey(s, d) {
  const { id, from, to, time, date, status, prices, phase, gps } = d
  return {
    id,
    from,
    to,
    time,
    date,
    status,
    durationMinutes: Schedule.duration(d),
    vehicleId: d.car,
    bookable: bookable(s, d),
    onHold: ['Active', 'Scheduled'].includes(status) && !eligible(get(s.drivers, d.driver)),
    prices,
    phase,
    gps,

    driver: driverInfo(get(s.drivers, d.driver)),
    vehicle: { ...vehicle(s, d.car), rows: d.rows },
    taken: taken(s, d),
  }
}
function bookingSummary(b, t) {
  return {
    trip: t.id,
    from: t.from,
    to: t.to,
    date: t.date,
    time: t.time,
    seats: living(b).map((r) => r.seat),
    total: total(b),
  }
}
function recordChange(original, item, from, to, staff, credit = 0) {
  const before = bookingSummary(original, from),
    after = bookingSummary(item, to)
  if (JSON.stringify(before) === JSON.stringify(after)) return
  const change = {
    before,
    after,
    delta: after.total - before.total,
    credit,
    at: new Date().toISOString(),
    staff: staff.name,
  }
  item.changes = [...(original.changes || []), change]
  return change
}
function issueLinks(b) {
  b.trackingLinks = Object.fromEntries(living(b).map((r) => [r.seat, randomUUID()]))
}
function handoff(s, d, nextDriver) {
  if (d.driver === nextDriver) return
  for (const b of bookings(s, d)) {
    for (const row of b.riders) if (row.cash) row.cashDriver ??= d.driver
    if (b.status === 'Confirmed') {
      b.confirmedAt = b.confirmedAt || new Date().toISOString()
      issueLinks(b)
    }
  }
  d.gps = false
  d.gpsSession = null
  d.assignmentId = randomUUID()
}
// Upgrade previously confirmed rides without ever reusing the old demo URLs.
function provisionLinks(s) {
  let changed = false
  for (const b of s.bookings) {
    if (
      b.status === 'Confirmed' &&
      !b.trackingLinks &&
      ['Scheduled', 'Active'].includes(get(s.trips, b.trip)?.status)
    ) {
      issueLinks(b)
      changed = true
    }
  }
  return changed
}
function openSOS(s, role, sender, p) {
  const passenger = role === 'passenger'
  const person = passenger ? sender : get(s.drivers, sender)
  check(person, 'Account unavailable.')
  let booking, trip
  if (passenger && p.booking != null) {
    booking = get(s.bookings, p.booking)
    check(booking && own(booking, person), 'Booking unavailable.')
    trip = get(s.trips, booking.trip)
  }
  if (!passenger && p.trip != null) {
    trip = get(s.trips, p.trip)
    check(trip && trip.driver === person.id, 'Trip unavailable.')
  }
  const identity = passenger ? { accountId: person.id } : { driverId: person.id }
  const existing = s.issues.find(
    (x) =>
      x.kind === 'SOS' &&
      x.status !== 'Resolved' &&
      (passenger ? x.accountId === person.id : x.driverId === person.id) &&
      x.trip === trip?.id &&
      x.booking === booking?.id,
  )
  if (existing) return existing.id
  const location = pin(p.location)
  const issue = {
    id: next(s.issues),
    kind: 'SOS',
    role,
    ...identity,
    name: person.name,
    account: person.phone || '',
    booking: booking?.id,
    trip: trip?.id,
    location,
    text: p.text ? text(p.text, 300) : '',
    status: 'Open',
    createdAt: new Date().toISOString(),
  }
  s.issues.push(issue)
  log(s, person.name, 'SOS #' + issue.id + ' · Open', {
    issue: issue.id,
    role,
    trip: trip?.id,
    booking: booking?.id,
  })
  return issue.id
}
function senderView({ note, location, account, ackBy, resolvedBy, ...issue }) {
  return issue
}
function publicCredit(credit) {
  if (!credit) return
  const { refunds, ...row } = credit
  return { ...row, refundPayments: refunds.map(({ amount, at }) => ({ amount, at })) }
}
function project(s, role, user) {
  const tripsById = new Map(s.trips.map((d) => [d.id, d]))
  const documentFor = (b) => documents(b, tripsById.get(b.trip))

  if (role === 'office') {
    const staff = get(s.staff, user)
    const permissions = staff?.active ? get(s.roles, staff.role)?.access : []
    const bookings = s.bookings.map(documentFor)
    s = { ...s, recoveries: recoveries(s) }
    delete s.passengerData
    if (permissions?.includes('map') && permissions.includes('book')) return { ...s, bookings }
    return { ...s, bookings: bookings.map(({ trackingLinks, ...b }) => b) }
  }
  if (role === 'passenger') {
    check(user?.id, 'Please sign in.')
    const mine = s.bookings.filter((b) => own(b, user))
    return {
      trips: s.trips
        .filter((d) => bookable(s, d) || mine.some((b) => b.trip === d.id))
        .map((d) => journey(s, d))
        .reverse(),
      bookings: mine
        .slice()
        .reverse()
        .map((b) => ({
          ...documentFor(b),
          needsReview: !tripsById.get(b.trip)?.batch && Finance.reviewNoShow(b),
          fareCredit: publicCredit(b.fareCredit),
          changes: b.changes?.map(({ staff, ...x }) => x),
          riders: b.riders.map(({ refunds, cancelReason, ...r }) => ({
            ...r,
            refundPayments: refunds?.map(({ amount, at }) => ({ amount, at })),
          })),
        })),
      slips: s.slips
        .filter((x) => mine.some((b) => b.id === x.booking))
        .map(({ image, reference, referenceKey, ...x }) => x),
      methods: s.methods.filter((m) => m.active),
      promos: s.promos.filter((m) => m.active),
      support: s.support,
      emergency: s.emergency,
      rules: s.rules,
      refunds: s.refunds,
      issues: s.issues.filter((x) => x.accountId === user.id).map(senderView),
    }
  }
  check(role === 'driver')
  const v = get(s.drivers, user)
  check(v, 'Driver record unavailable.')
  const indexed = byTrip(s)
  const trips = s.trips
    .filter((d) => d.driver === v.id)
    .reverse()
    .map((d) => ({
      ...d,
      vehicle: vehicle(s, d.car),
      riders:
        !eligible(v) && ['Active', 'Scheduled'].includes(d.status)
          ? []
          : indexed(d)
              .filter((b) => b.status === 'Confirmed')
              .flatMap((b) => {
                const { ticketNo, receiptNo } = documentFor(b)
                return living(b).map(({ refunds, ...r }) => ({
                  ...r,
                  booking: b.id,
                  ticketNo,
                  receiptNo,
                  hold: pending(s, b) > 0,
                }))
              }),
      pending: indexed(d).filter((b) => b.status === 'Pending').length,
    }))
  return {
    driver: { ...driverInfo(v), documentHold: v.documentHold, accountDisabled: v.accountDisabled },
    recoveries: recoveries(s, v.id),
    issues: s.issues.filter((x) => x.driverId === v.id).map(senderView),
    vehicle: vehicle(s, v.car),
    trips,
    wallet: wallet(s, v.id, indexed),
    batches: s.batches
      .filter((b) => b.driver === v.id)
      .map(({ id, amount, paid, prior, net, recoveryAmount, recoveryTrips, advanceIds, reopened, date }) => ({
        id,
        amount,
        paid,
        prior,
        net,
        advanceIds,
        recoveryAmount,
        recoveryTrips,
        reopened,
        date,
      })),
    payouts: s.payouts.filter((p) => p.driver === v.id).reverse(),
    support: s.support,
    emergency: s.emergency,
  }
}
function passenger(s, user, a, p) {
  const b = get(s.bookings, p.booking),
    d = get(s.trips, a === 'book' ? p.trip : b?.trip)
  if (a === 'sos') return openSOS(s, 'passenger', user, p)
  if (a === 'issue') {
    check(p.kind !== 'SOS', 'Use Emergency SOS.')
    const issue = {
      id: next(s.issues),
      name: text(p.name),
      kind: p.kind === 'Cancellation' ? p.kind : 'Support',
      createdAt: new Date().toISOString(),
      text: text(p.text, 550),
      status: 'Open',
      account: user.phone,
      accountId: user.id,
    }
    s.issues.push(issue)
    log(s, 'Passenger', issue.kind + ' · ' + issue.id)
    return
  }
  if (a === 'book') {
    check(bookable(s, d), 'This departure is no longer open.')
    check(
      Contact.canonical(p.phone) &&
        Contact.canonical(p.phone) === Contact.canonical(user.phone) &&
        !Contact.restriction(s.blocked, p.phone),
      'Contact the office about this account.',
    )
    check(
      Array.isArray(p.riders) &&
        p.riders.length > 0 &&
        p.riders.length <= Schedule.maxSeats &&
        valid(p.parcels, 20),
    )
    const rates = Business.prices(business(s), d)
    check(p.parcels <= rates.limit, 'Parcel limit changed. Review your booking.')
    if (p.parcels && p.unitFee !== undefined && p.unitFee !== rates.parcel)
      seatConflict('Parcel fee changed. Review your booking.')
    requireSeat(s, d, p.riders)
    checkQuote(d, p.riders, p.quote)
    const promo = p.promo ? s.promos.find((x) => x.active && x.name === p.promo) : null
    check(!p.promo || promo, 'Promo code is no longer available.')
    let discount = promo?.amount || 0
    const riders = p.riders.map((r, i) => {
      const seat = r.seat,
        price = d.prices[seat]
      check(valid(price) && price, 'Invalid seat price.')
      check(Contact.number(r.phone) && !Contact.restriction(s.blocked, r.phone), 'Check passenger phone.')
      config.areas(business(s), d, { pickupPin: r.pickupPin, dropPin: r.dropPin })
      const extra = i === 0 ? p.parcels * rates.parcel : 0,
        cut = Math.min(discount, price + extra)
      discount -= cut
      return {
        seat,
        name: text(r.name),
        phone: text(r.phone, 32),
        pickup: text(r.pickup, 500),
        drop: text(r.drop, 500),
        note: String(r.note || '').slice(0, 500),
        pin: pin(r.pickupPin),
        end: pin(r.dropPin),
        price,
        extra,
        parcelCount: i === 0 ? p.parcels : 0,
        discount: cut,
        paid: 0,
        cash: 0,
        refund: 0,
        canceled: false,
        state: 'waiting',
      }
    })
    const item = {
      id: next(s.bookings),
      shared: true,
      token: randomUUID(),
      trip: d.id,
      owner: text(p.owner),
      phone: text(p.phone, 32),
      riders,
      promo: p.promo || '',
      status: 'Pending',
      date: day(),
      source: 'Passenger',
      accountId: user.id,
    }
    if (total(item) !== p.total) seatConflict('Fare changed. Review the current price.')
    s.bookings.push(item)
    log(s, item.owner, 'Booking requested · BK-' + item.id + ' · TR-' + d.id)
    return item.id
  }
  check(b && own(b, user) && b.status !== 'Cancelled', 'Booking unavailable.')
  if (a === 'rate') {
    check(d.status === 'Completed' && valid(p.stars, 5) && p.stars)
    b.rating = p.stars
    const trips = new Set(
      s.trips.filter((v) => v.driver === d.driver && v.status === 'Completed').map((v) => v.id),
    )
    const reviews = s.bookings.filter((v) => trips.has(v.trip) && v.rating && v.status === 'Confirmed')
    get(s.drivers, d.driver).rating = (sum(reviews, (v) => v.rating) / reviews.length).toFixed(1)
    b.comment = String(p.comment || '').slice(0, 500)
  } else {
    check(
      !d.batch &&
        eligible(get(s.drivers, d.driver)) &&
        ['Scheduled', 'Active', 'Completed'].includes(d.status) &&
        !Finance.reviewNoShow(b) &&
        !pending(s, b) &&
        due(b) > 0,
      'Payment is pending or locked.',
    )
    if (a === 'cashPlan') {
      check(d.status !== 'Completed', 'Contact Office for a completed trip.')
      b.cashPlan = true
    } else {
      check(a === 'transfer' && valid(p.amount, due(b)) && p.amount > 0, 'Check your transfer amount.')
      const provider = get(s.methods, p.provider)
      check(provider?.active, 'Select an active payment method.')
      check(
        /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p.proof) && p.proof.length <= 4100000,
        'Attach a valid screenshot under 3 MB.',
      )
      b.cashPlan = false
      s.slips.push({
        id: next(s.slips),
        booking: b.id,
        amount: p.amount,
        ...destination(provider),

        date: day(),
        status: 'Pending',
      })
    }
  }
  if (a === 'transfer') return auditSlip(s, user.name, s.slips.at(-1))
  log(s, b.owner, a + ' · BK-' + b.id)
}
function driver(s, user, a, p) {
  if (a === 'sos') return openSOS(s, 'driver', user, p)
  if (a === 'register') {
    check(
      phone(p.phone).length >= 7 && !s.drivers.some((d) => phone(d.phone) === phone(p.phone)),
      'Enter a phone number that is not registered yet.',
    )
    const d = {
      id: next(s.drivers),
      name: text(p.name),
      phone: text(p.phone, 32),
      status: 'Pending',
      car: 0,
      rate: null,
      rating: '—',
      documentsRequired: true,
      licence: 'Pending review',
      nrc: 'Pending review',
    }
    s.drivers.push(d)
    log(s, d.name, 'New driver registration')
    return d.id
  }
  const v = get(s.drivers, user),
    car = get(s.cars, v?.car)
  check(eligible(v) && car?.active, 'Office approval and vehicle assignment required.')
  if (a === 'profile') {
    check(
      phone(p.phone).length >= 7 &&
        !s.drivers.some((x) => x.id !== v.id && phone(x.phone) === phone(p.phone)),
      'Check driver phone.',
    )
    v.name = text(p.name)
    v.phone = text(p.phone, 32)
    log(s, v.name, 'Driver details updated')
    return
  }
  if (a === 'submit') {
    if (p.car != null)
      check(p.car === car.id && Object.keys(p.prices || {}).length === layoutFor(car.rows).length,
        'Vehicle or seat layout changed. Start a new trip.')
    check(
      Business.route(business(s), p) &&
        p.from !== p.to &&
        Schedule.future(p) &&
        Array.isArray(p.closed) &&
        p.prices &&
        valid(p.repeat, 31) &&
        p.repeat,
      'Check the route, future Myanmar departure time and duration.',
    )
    const prices = {}
    for (const id of layoutFor(car.rows)) {
      const n = p.closed.includes(id) ? 0 : p.prices[id]
      check(valid(n) && (!n || (n >= s.min && (!s.max || n <= s.max))), 'Check office fare limits.')
      prices[id] = n
    }
    check(Object.values(prices).some(Boolean))
    const id = next(s.trips)
    const dates = Schedule.series(p, p.repeat, p.interval)
    check(dates.length, 'Check recurrence interval.')
    for (const [i, date] of dates.entries()) {
      const candidate = {
        id: id + i,
        durationMinutes: Schedule.duration(p),
        from: p.from,
        to: p.to,
        time: p.time,
        date,
        prices,
        rows: car.rows,
        driver: v.id,
        car: car.id,
        status: 'Pending',
        source: 'Driver',
        rate: v.rate ?? s.rate,
        batch: 0,
        shared: true,
      }
      check(Schedule.future(candidate), 'Invalid departure.')
      collision(s, candidate)
      s.trips.push(candidate)
    }
    log(s, v.name, 'Trip request · TR-' + id)
    return id
  }
  if (a === 'request') {
    const { available } = wallet(s, v.id)
    check(valid(p.amount, available) && p.amount > 0, 'Check your payout balance.')
    s.payouts.push({
      id: next(s.payouts),
      driver: v.id,
      amount: p.amount,
      date: day(),
      status: 'Pending',
    })
    const payout = s.payouts.at(-1)
    log(s, v.name, 'Cash-out #' + payout.id + ' · Pending · ' + p.amount + ' MMK', {
      payout: payout.id,
      amount: p.amount,
      driver: v.id,
    })
    return
  }
  const d = get(s.trips, p.trip)
  check(d?.driver === v.id, 'Trip is not assigned to this driver.')
  const rows = manifest(s, d),
    r = rows.find((x) => x.seat === p.seat),
    b = get(s.bookings, p.booking)
  if (a === 'star') {
    check(d.status === 'Completed' && r && valid(p.value, 5) && p.value)
    r.stars = p.value
    return
  }
  if (a === 'goPick') {
    check(d.status === 'Scheduled' && rows.length, 'The office must confirm a booking first.')
    collision(s, d)
    check(
      !bookings(s, d).some((x) => x.status === 'Pending'),
      'Ask the office to review pending bookings first.',
    )
    check(
      !s.trips.some((t) => (t.driver === v.id || t.car === d.car) && t.status === 'Active'),
      'Finish the active trip first.',
    )
    Object.assign(d, { status: 'Active', phase: 'pickup', gps: true, gpsSession: randomUUID() })
  } else {
    check(d.status === 'Active' && !d.batch, 'Trip is no longer active.')
    const state = r?.state || 'waiting'
    if (['arrive', 'board', 'absentYes', 'lock', 'dropYes'].includes(a))
      check(b && b.trip === d.id && b.riders.includes(r), 'Passenger list changed.')
    switch (a) {
      case 'gps':
        check(typeof p.enabled === 'boolean')
        d.gps = p.enabled
        d.gpsSession = d.gps ? randomUUID() : null
        break
      case 'arrive':
        check(d.phase === 'pickup' && state === 'waiting')
        r.state = 'arrived'
        break
      case 'board':
        check(d.phase === 'pickup' && state === 'arrived')
        r.state = 'boarded'
        break
      case 'absentYes':
        check(d.phase === 'pickup' && ['waiting', 'arrived'].includes(state))
        r.state = 'absent'
        const moves = redistribute(s, b)
        return log(
          s,
          v.name,
          'No-show · TR-' +
            d.id +
            ' · BK-' +
            b.id +
            ' · ' +
            r.seat +
            ' · moved ' +
            sum(moves, (x) => x.amount) +
            ' MMK · refund ' +
            r.refundTarget +
            ' MMK',
          { booking: b.id, trip: d.id, seat: r.seat, moves, refundTarget: r.refundTarget },
        )
      case 'lock':
        check(
          state === 'boarded' && !r.locked && !r.cash && valid(p.amount, remain(r)) && p.amount > 0,
          'Cash is locked or exceeds the balance.',
        )
        check(!pending(s, b), 'Office must review the transfer before cash collection.')
        Object.assign(r, {
          cash: p.amount,
          cashDriver: v.id,
          locked: true,
          recorded: new Date().toISOString(),
        })
        break
      case 'start':
        check(
          d.phase === 'pickup' &&
            rows.some((x) => x.state === 'boarded') &&
            rows.every((x) => ['boarded', 'absent'].includes(x.state)),
          'Finish all pickups first.',
        )
        d.phase = 'road'
        break
      case 'dropYes':
        check(d.phase === 'road' && state === 'boarded')
        r.state = 'dropped'
        break
      case 'finishYes':
        check(
          rows.every((x) => ['absent', 'dropped'].includes(x.state)),
          'Finish all stops first.',
        )
        Object.assign(d, {
          status: 'Completed',
          phase: 'done',
          finished: day(),
          gps: false,
          gpsSession: null,
        })
        break
      default:
        check(false)
    }
  }
  if (a === 'lock')
    return log(s, v.name, `Cash · TR-${d.id} · BK-${b.id} · ${r.seat} · 0 → ${r.cash} MMK`, {
      booking: b.id,
      seat: r.seat,
      trip: d.id,
      before: 0,
      after: r.cash,
    })
  log(
    s,
    v.name,
    a + ' · TR-' + d.id + (r ? ' · ' + r.seat : '') + (a === 'lock' ? ' · ' + p.amount + ' MMK' : ''),
  )
}
const adminFields = {
  saveRate: 'rate min max',
  savePolicies: 'rules refunds support emergency',
  saveMethod: 'methods',
  removeMethod: 'methods',
  addPromo: 'promos',
  togglePromo: 'promos',
  saveStaff: 'staff',
  saveRole: 'roles',
  deleteRole: 'roles',
}
function office(s, user, a, p) {
  const staff = get(s.staff, user),
    role = get(s.roles, staff?.role)
  const perm = Object.keys(access).find((k) => access[k].split(' ').includes(a))
  const allowed = (k) => staff?.active && role?.access.includes(k)
  check(staff?.active && (role?.id === 1 || allowed(perm) || a === 'publish'), 'Staff permission required.')
  const vehicles = require('./vehicles.cjs')
  if (vehicles.actions.includes(a)) return vehicles.apply(s, staff, a, p)
  const drivers = require('./drivers.cjs')
  if (drivers.actions.includes(a)) return drivers.apply(s, staff, a, p, wallet)
  const [id, seat] = String(p.ref).split('-'),
    b = get(s.bookings, id),
    d = get(s.trips, id),
    r = b?.riders.find((x) => x.seat === seat)
  const cancelled = []
  function cancel(b, seat) {
    const source = a === 'rejectBook' ? 'Office' : p.source || 'Office'
    check(
      ['Office', 'Driver', 'Passenger'].includes(source) &&
        (source !== 'Passenger' || (a === 'cancelYes' && seat)),
      'Select the cancellation source.',
    )
    const deduction = p.deduction ?? 0
    const reason = p.reason
      ? text(p.reason, 500)
      : a === 'rejectBook'
        ? 'Booking declined'
        : a === 'cancelTripYes'
          ? 'Trip cancelled'
          : 'Seat cancelled'
    const rows = living(b).filter((r) => !seat || seat === r.seat)
    check(rows.length, 'Seat already cancelled.')
    allocate(s, b)
    for (const x of s.slips) if (x.booking === b.id && x.status === 'Pending') x.cancelReview = true
    for (const r of rows) {
      if (r.cash) r.cashDriver ??= get(s.trips, b.trip).driver
      const paid = r.paid + r.cash
      check(
        valid(deduction, paid) &&
          (!deduction || (source === 'Passenger' && p.reason && allowed('refund') && allowed('payments'))),
        'Only refund staff can apply a documented passenger policy deduction.',
      )
      const refundTarget = paid - deduction
      Object.assign(r, {
        canceled: true,
        cancelSource: source,
        cancelReason: reason,
        refundTarget,
        refundDone: refundTarget === 0,
        refund: 0,
        refunds: [],
      })
      cancelled.push({
        booking: b.id,
        seat: r.seat,
        trip: b.trip,
        state: r.state,
        cash: r.cash,
        cashDriver: r.cashDriver,
        source,
        reason,
        paid,
        refundTarget,
      })
    }
    if (!living(b).length) b.status = 'Cancelled'
    if (b.trackingLinks) {
      for (const r of rows) delete b.trackingLinks[r.seat]
      if (!Object.keys(b.trackingLinks).length) delete b.trackingLinks
    }
  }
  function unlocked(b) {
    check(b && b.status !== 'Cancelled' && !get(s.trips, b.trip).batch, 'Record is locked.')
  }
  switch (a) {
    case 'ackSOS':
    case 'resolve': {
      const v = get(s.issues, p.ref)
      check(v && v.status !== 'Resolved', 'Already resolved or unavailable.')
      const stamp = new Date().toISOString()
      if (a === 'ackSOS') {
        check(v.kind === 'SOS' && v.status === 'Open', 'Already acknowledged or unavailable.')
        Object.assign(v, { status: 'Acknowledged', ackBy: staff.id, ackName: staff.name, ackAt: stamp })
      } else {
        check(v.kind !== 'SOS' || v.status === 'Acknowledged', 'Acknowledge this SOS first.')
        Object.assign(v, {
          status: 'Resolved',
          resolvedBy: staff.id,
          resolvedName: staff.name,
          resolvedAt: stamp,
          note: v.kind === 'SOS' || p.note ? text(p.note, 500) : '',
        })
      }
      return log(s, staff.name, v.kind + ' #' + v.id + ' · ' + v.status, {
        issue: v.id,
        status: v.status,
        staff: staff.id,
      })
    }
    case 'post': {
      const msg = p.changes?.announcements?.[0]
      check(['All', 'Drivers', 'Passengers'].includes(msg?.to), 'Choose an audience.')
      s.announcements.unshift({ to: msg.to, text: text(msg.text, 500) })
      break
    }
    case 'saveExpenseCategory':
    case 'postExpense':
    case 'voidExpense': {
      const entry = require('./expenses.cjs').change(s, a, p, staff, check)
      log(s, staff.name, entry.text, entry.details)
      return entry.details.expense
    }
    case 'closeDay': {
      const snapshot = Accounting.close(s, p, staff, check)
      return log(
        s,
        staff.name,
        'Daily close · ' + snapshot.date + ' · ' + snapshot.counted + ' MMK · Δ ' + snapshot.variance,
        snapshot,
      )
    }
    case 'saveBusiness': {
      s.business = config.normalize(p.business, s)
      return log(
        s,
        staff.name,
        'Business settings · ' +
          s.business.cities.length +
          ' cities · ' +
          s.business.routes.length +
          ' routes · ' +
          s.business.parcel +
          ' MMK/parcel',
      )
    }
    case 'resetYes':
      check(false, 'Reset is disabled.')
    case 'publish': {
      check(Array.isArray(p.trips) && p.trips.length > 0 && p.trips.length <= 31, 'Select 1–31 departures.')
      const first = next(s.trips),
        ids = new Set()
      let firstSaved
      for (const x of p.trips) {
        const old = get(s.trips, x.id),
          v = get(s.drivers, x.driver),
          car = get(s.cars, x.car)
        check(
          (!x.id || (Number.isSafeInteger(x.id) && x.id > 0)) && (!old || old.id < first),
          'Invalid trip selection.',
        )
        check(allowed(old?.status === 'Pending' ? 'approve' : 'trip'), 'Trip permission required.')
        check(
          !old || ['Pending', 'Scheduled'].includes(old.status),
          'Only scheduled departures can be edited.',
        )
        check(
          Business.route(business(s), x) && x.from !== x.to && Schedule.future(x),
          'Choose a valid future departure in Myanmar time and a duration of 1–10080 minutes.',
        )
        check(eligible(v) && v.car === car?.id && car?.active, 'Check vehicle assignment.')
        check(
          x.prices &&
            layoutFor(car.rows).length === Object.keys(x.prices).length &&
            layoutFor(car.rows).every((seat) => Object.hasOwn(x.prices, seat)) &&
            Object.values(x.prices).some(Boolean) &&
            Object.values(x.prices).every((n) => valid(n) && (!n || (n >= s.min && (!s.max || n <= s.max)))),
          'Check seats and fare limits.',
        )
        if (old && taken(s, old).length)
          check(old.from === x.from && old.to === x.to, 'Cannot change a booked route.')
        const saved = {
          id: old?.id || next(s.trips),
          shared: true,
          driver: v.id,
          car: car.id,
          durationMinutes: Schedule.duration(x),
          scheduleRevision: p.scheduleRevision,
          rows: car.rows,
          prices: x.prices,
          status: 'Scheduled',
          time: x.time,
          from: x.from,
          to: x.to,
          date: x.date,
          source: old?.source || 'Office',
          rate: old && old.driver === x.driver ? old.rate : (v.rate ?? s.rate),
          batch: 0,
        }
        check(!ids.has(saved.id), 'Select each trip once.')
        ids.add(saved.id)
        firstSaved ??= saved.id
        if (old)
          check(
            taken(s, old).every((seat) => saved.prices[seat] > 0),
            'Keep all reserved seats available.',
          )
        collision(s, saved)
        if (old && (old.date !== saved.date || old.time !== saved.time)) {
          for (const b of bookings(s, old)) recordChange(b, b, old, saved, staff)
        }
        if (old) handoff(s, old, saved.driver)
        if (old) Object.assign(old, saved)
        else s.trips.push(saved)
      }
      log(s, staff.name, 'Published · TR-' + [...ids].join(', TR-'))
      return firstSaved
    }
    case 'rejectTrip':
      check(d?.status === 'Pending')
      d.status = 'Rejected'
      break
    case 'reassign': {
      check(['Scheduled', 'Active'].includes(d?.status), 'Trip is no longer open.')
      const reason = text(p.reason, 500)
      const v = get(s.drivers, p.driver)
      const car = get(s.cars, v?.car)
      check(
        eligible(v) && car?.active && v.id !== d.driver,
        'Choose a different eligible driver and vehicle.',
      )
      const layout = layoutFor(car.rows)
      const prices = Object.fromEntries(layout.map((seat) => [seat, d.prices[seat] || 0]))
      check(
        Object.values(prices).some(Boolean) && taken(s, d).every((seat) => prices[seat] > 0),
        'Replacement vehicle must support all reserved seats.',
      )
      const replacement = {
        driver: v.id,
        car: car.id,
        rows: car.rows,
        prices,
        scheduleRevision: p.scheduleRevision,
        rate: v.rate ?? s.rate,
      }
      collision(s, { ...d, ...replacement })
      check(
        !s.trips.some(
          (t) => t.id !== d.id && t.status === 'Active' && (t.driver === v.id || t.car === car.id),
        ),
        'Replacement is on another active trip.',
      )
      const details = {
        trip: d.id,
        previousDriver: d.driver,
        previousCar: d.car,
        driver: v.id,
        car: car.id,
        phase: d.phase,
        reason,
        boarded: manifest(s, d)
          .filter((r) => r.state === 'boarded')
          .map((r) => r.seat),
      }
      handoff(s, d, v.id)
      Object.assign(d, replacement)
      return log(
        s,
        staff.name,
        'Reassigned TR-' + d.id + ' · #' + details.previousDriver + ' → #' + d.driver + ' · ' + reason,
        details,
      )
    }
    case 'cancelTripYes':
      check(['Scheduled', 'Active'].includes(d?.status))
      check(['Office', 'Driver'].includes(p.source || 'Office') && !p.deduction)
      if (d.status === 'Active') text(p.reason, 500)
      d.cancelSource = p.source || 'Office'
      d.cancelReason = p.reason ? text(p.reason, 500) : 'Trip cancelled'
      d.status = 'Cancelled'
      d.gps = false
      d.gpsSession = null
      bookings(s, d).forEach((x) => cancel(x))
      break
    case 'saveBooking': {
      const x = p.item,
        old = get(s.bookings, x.id),
        tr = get(s.trips, x.trip)
      check(!x.id || old, 'Booking no longer available.')
      check(Contact.number(x.phone) && !Contact.restriction(s.blocked, x.phone), 'Check buyer phone.')
      check(
        bookable(s, tr, old?.trip === tr?.id) &&
          Array.isArray(x.riders) &&
          x.riders.every((r) => r && typeof r === 'object') &&
          living(x).length &&
          x.riders.length <= Schedule.maxSeats,
        'Choose an open future departure.',
      )
      requireSeat(s, tr, living(x), old?.id)
      checkQuote(tr, living(x), p.quote)
      if (old) {
        unlocked(old)
        check(!pending(s, old), 'Review pending payments before editing.')
        check(
          old.trip === x.trip || !old.riders.some((r) => r.cash),
          'Keep cash records on the original trip.',
        )
        check(old.riders.length === x.riders.length, 'Cancel seats individually.')
        check(
          !old.riders.some((r) => r.canceled) || old.trip === x.trip,
          'Keep refund records on the original trip.',
        )
        check(get(s.trips, old.trip).status === 'Scheduled')
      }
      const rates = Business.prices(business(s), tr)
      const count = living(x).reduce((n, r) => n + (r.parcelCount ?? 0), 0)
      const previousCount = old ? living(old).reduce((n, r) => n + (r.parcelCount ?? 0), 0) : 0
      check(
        valid(count, old?.trip === tr.id ? Math.max(previousCount, rates.limit) : rates.limit),
        'Check the booking parcel limit.',
      )
      const rows = x.riders.map((r, i) => {
        const prev = old?.riders[i]
        check(
          !Contact.restriction(s.blocked, r.phone) &&
            valid(r.extra) && Contact.number(r.phone) && r.canceled === !!prev?.canceled,
        )
        if (prev?.canceled) return prev
        if (
          !prev ||
          old.trip !== tr.id ||
          JSON.stringify([prev.pin, prev.end]) !== JSON.stringify([r.pin, r.end])
        )
          config.areas(business(s), tr, { pin: r.pin, end: r.end })
        if (!rates.limit && r.extra)
          check(prev && prev.extra === r.extra && old.trip === tr.id, 'Parcel service is paused.')
        if (
          r.parcelCount != null &&
          (!prev || prev.extra !== r.extra || old.trip !== tr.id || prev.parcelCount !== r.parcelCount)
        ) {
          check(
            valid(r.parcelCount, rates.limit) && r.extra === rates.parcel * r.parcelCount,
            'Review parcel price and quantity.',
          )
        }
        return {
          seat: text(r.seat, 10),
          name: text(r.name),
          phone: text(r.phone, 32),
          extra: r.extra,
          parcelCount: r.parcelCount ?? null,
          pickup: text(r.pickup, 500),
          drop: text(r.drop, 500),
          pin: pin(r.pin),
          end: pin(r.end),
          note: String(r.note || '').slice(0, 500),
          canceled: false,
          price: prev && old.trip === tr.id && r.seat === prev.seat ? prev.price : tr.prices[r.seat],
          discount: 0,
          cash: prev?.cash || 0,
          cashDriver: prev?.cashDriver,
          paid: prev?.paid || 0,
          refund: prev?.refund || 0,
          locked: prev?.locked || false,
          recorded: prev?.recorded,
          state: 'waiting',
        }
      })
      check(new Set(rows.map((r) => r.seat)).size === rows.length, 'Each seat needs a distinct record.')
      const retained = old?.promo && old.promo.toUpperCase() === x.promo?.toUpperCase()
      const promo = s.promos.find((z) => z.active && z.name === x.promo?.toUpperCase())
      check(!x.promo || retained || promo, 'Promo code is no longer available.')
      let discount = retained ? living(old).reduce((n, r) => n + r.discount, 0) : promo?.amount || 0
      for (const r of rows.filter((r) => !r.canceled)) {
        r.discount = Math.min(discount, r.price + r.extra)
        discount -= r.discount
      }
      const active = rows.filter((r) => !r.canceled)
      const split = Finance.repricing(active)
      check(!split.cashConflict, 'A cash correction is required before this change.')
      if (split.credit)
        check(
          p.credit === split.credit && allowed('refund') && allowed('payments'),
          'Review the fare difference with refund staff.',
        )
      active.forEach((r, i) => {
        r.paid = split.paid[i]
      })
      const item = {
        id: old?.id || next(s.bookings),
        token: old?.token || randomUUID(),
        shared: true,
        trip: tr.id,
        date: old?.date || day(),
        status: old?.status || 'Pending',
        source: old?.source || 'Office',
        accountId: Contact.canonical(old?.phone) === Contact.canonical(x.phone) ? old?.accountId : null,
        owner: text(x.owner),
        phone: text(x.phone),
        riders: rows,
        promo: x.promo,
      }
      let change
      if (old) {
        change = recordChange(old, item, get(s.trips, old.trip), tr, staff, split.credit)
        if (change && old.fareCredit)
          check(
            !Finance.remaining(old.fareCredit),
            'Complete the outstanding fare refund before making another change.',
          )
        if (split.credit) {
          const value = (old.fareCredit?.paid || 0) + split.credit
          item.fareCredit = {
            seat: 'DIFF',
            name: item.owner,
            cancelSource: 'Fare difference',
            canceled: true,
            paid: value,
            cash: 0,
            refundTarget: value,
            refund: old.fareCredit?.refund || 0,
            refunds: old.fareCredit?.refunds || [],
            refundDone: false,
          }
        }
      }
      if (old?.status === 'Confirmed') issueLinks(item)
      if (old) Object.assign(old, item)
      else s.bookings.push(item)
      if (p.total !== undefined && total(item) !== p.total)
        seatConflict('Fare changed. Check seat prices and promo code.')
      log(
        s,
        staff.name,
        'Booking saved · BK-' +
          item.id +
          ' · TR-' +
          tr.id +
          (change
            ? ' · ' +
              change.before.seats.join(',') +
              ' → ' +
              change.after.seats.join(',') +
              ' · Δ ' +
              change.delta +
              ' MMK'
            : ''),
        change,
      )
      return item.id
    }
    case 'accept':
      check(
        b?.status === 'Pending' && bookable(s, get(s.trips, b.trip), true),
        'This booking is no longer pending or departure is closed.',
      )
      b.status = 'Confirmed'
      b.confirmedAt = new Date().toISOString()
      b.token ||= randomUUID()
      issueLinks(b)
      break
    case 'rejectBook':
    case 'cancelYes':
      unlocked(b)
      if (a === 'rejectBook') check(b.status === 'Pending' && !seat)
      check(get(s.trips, b.trip).status === 'Scheduled', 'Pickup has started.')
      cancel(b, seat)
      break
    case 'send': {
      unlocked(b)
      const provider = get(s.methods, p.slip.provider)
      check(
        provider?.active && eligible(get(s.drivers, get(s.trips, b.trip).driver)),
        'Check driver and receiving account.',
      )
      check(!Finance.reviewNoShow(b), 'Reconcile the no-show before receiving another payment.')
      check(valid(p.slip.amount, due(b) - pending(s, b)) && p.slip.amount > 0)
      s.slips.push({
        ...destination(provider),
        amount: p.slip.amount,
        id: next(s.slips),
        status: 'Pending',
        booking: b.id,
        date: day(),
      })
      return auditSlip(s, staff.name, s.slips.at(-1))
    }
    case 'verify':
    case 'rejectSlip':
    case 'retrySlip': {
      const slip = get(s.slips, id)
      check(slip?.status === 'Pending', 'Payment has already been reviewed.')
      const booking = get(s.bookings, slip.booking)
      check(booking && !get(s.trips, booking.trip).batch, 'Record is locked.')
      if (slip.cancelReview) {
        check(a !== 'retrySlip', 'Confirm bank receipt or reject with a reason.')
        if (a === 'rejectSlip') slip.reason = text(p.reason, 500)
      }
      if (a === 'verify') {
        check(!Finance.reviewNoShow(booking), 'Reconcile the no-show before verifying the transfer.')
        if (!slip.provider) {
          const matches = s.methods.filter((m) => m.active && m.name === slip.method)
          check(matches.length === 1, 'Ambiguous receiving account. Request a new upload.')
          Object.assign(slip, destination(matches[0]))
        }
        check(
          p.provider === slip.provider &&
            p.account === slip.account &&
            p.amount === slip.amount &&
            p.matched === true,
          'Confirm the provider, receiving account and amount against the bank statement.',
        )
        slip.verifiedAt = new Date().toISOString()
        slip.receivedDate = p.receivedDate ?? day()
        const closed = s.closings?.at(-1)?.date
        check(
          Accounting.validDate(slip.receivedDate) &&
            (!closed || slip.receivedDate > closed || slip.receivedDate === day()),
          'Choose an open payment date or post today.',
        )
        slip.reference = reference(p)
        slip.referenceKey = canonical(slip.method) + '|' + canonical(slip.reference)
        if (living(booking).some((r) => r.state === 'absent' && !r.noShow)) redistribute(s, booking)
        if (living(booking).some((r) => r.noShow)) {
          slip.allocations = Finance.proofParts(booking, slip)
          check(
            sum(slip.allocations, (p) => p.amount) === slip.amount,
            'Check the updated no-show allocation.',
          )
        } else allocate(s, booking)
        for (const part of slip.allocations) {
          const row = booking.riders.find((x) => x.seat === part.seat)
          check(row && valid(part.amount, remain(row)), 'Check the seat payment balance.')
          if (row.canceled || row.noShow) {
            row.refundTarget = Finance.target(row) + part.amount
            row.refundDone = false
            slip.refundable = (slip.refundable || 0) + part.amount
          }
          row.paid += part.amount
        }
      }
      slip.status = { verify: 'Verified', rejectSlip: 'Rejected', retrySlip: 'Re-upload' }[a]
      if (living(booking).some((r) => r.noShow)) allocate(s, booking, true)
      return auditSlip(s, staff.name, slip)
    }
    case 'saveCash': {
      unlocked(b)
      check(
        b.status === 'Confirmed' &&
          r &&
          Finance.billable(r) &&
          !Finance.reviewNoShow(b) &&
          valid(p.amount, remain(r) + r.cash) &&
          !pending(s, b),
        'Check seat balance and pending transfers.',
      )
      const reason = text(p.reason, 500),
        before = r.cash
      check(
        !s.batches.some((batch) => batch.driver === r.cashDriver && batch.recoveryTrips?.includes(b.trip)),
        'Cash already reconciled.',
      )
      r.cashDriver ??= get(s.trips, b.trip).driver
      r.cash = p.amount
      r.locked = true
      r.recorded = new Date().toISOString()
      const moves = living(b).some((r) => r.noShow) ? redistribute(s, b) : []
      return log(
        s,
        staff.name,
        `Cash · TR-${b.trip} · BK-${b.id} · ${seat} · ${before} → ${r.cash} MMK · ${reason}`,
        {
          trip: b.trip,
          booking: b.id,
          seat,
          before,
          after: r.cash,
          reason,
          ...(moves.length ? { moves } : {}),
        },
      )
    }
    case 'reconcileNoShow': {
      unlocked(b)
      check(b.status === 'Confirmed' && Finance.reviewNoShow(b), 'No legacy no-show to reconcile.')
      const moves = redistribute(s, b)
      return log(
        s,
        staff.name,
        'Reconciled no-show · BK-' + b.id + ' · ' + sum(moves, (x) => x.amount) + ' MMK moved',
        { booking: b.id, trip: b.trip, moves },
      )
    }
    case 'noShowFee': {
      unlocked(b)
      check(
        b.status === 'Confirmed' &&
          r?.noShow &&
          !r.canceled &&
          get(s.trips, b.trip).status === 'Completed' &&
          !pending(s, b) &&
          !r.refund &&
          !r.noShowFee &&
          valid(p.amount, Finance.remaining(r)) &&
          p.amount > 0,
        'Check the no-show deduction, trip and pending payments.',
      )
      const reason = text(p.reason, 500)
      r.noShowFee = p.amount
      r.refundTarget -= p.amount
      r.refundDone = !r.refundTarget
      return log(
        s,
        staff.name,
        'No-show fee · BK-' + b.id + ' · ' + seat + ' · ' + p.amount + ' MMK · ' + reason,
        { booking: b.id, trip: b.trip, seat, noShowFee: p.amount, refundTarget: r.refundTarget, reason },
      )
    }
    case 'saveRefund': {
      const r = seat === 'DIFF' ? b?.fareCredit : b?.riders.find((x) => x.seat === seat)
      check(
        (r?.canceled || (r?.noShow && get(s.trips, b.trip).status === 'Completed' && !pending(s, b))) &&
          valid(p.amount, Finance.remaining(r)) &&
          p.amount > 0,
        'Check the remaining refundable amount.',
      )
      const ref = reference(p),
        before = r.refund || 0
      check(
        !s.bookings.some((b) =>
          [...b.riders, b.fareCredit].some((r) =>
            r?.refunds?.some((x) => canonical(x.reference) === canonical(ref)),
          ),
        ),
        'Refund reference already recorded.',
      )
      r.refundTarget = Finance.target(r)
      r.refund = before + p.amount
      r.refundDone = r.refund === r.refundTarget
      const payer = p.payer ?? 'Office'
      check(
        payer === 'Office' || (payer === 'Driver' && returnedByDriver(r) + p.amount <= r.cash),
        'Driver refunds cannot exceed cash collected.',
      )
      const entry = {
        payer,
        driver: r.cashDriver ?? get(s.trips, b.trip).driver,
        amount: p.amount,
        reference: ref,
        staff: staff.id,
        at: new Date().toISOString(),
      }
      ;(r.refunds ??= []).push(entry)
      return log(
        s,
        staff.name,
        `Refund · ${payer} · TR-${b.trip} · BK-${b.id} · ${seat} · ${before} → ${r.refund} / ${r.refundTarget} MMK · ${ref}`,
        {
          ...entry,
          trip: b.trip,
          booking: b.id,
          seat,
          before,
          after: r.refund,
          target: r.refundTarget,
          remaining: Finance.remaining(r),
          source: r.cancelSource,
        },
      )
    }
    case 'rejectPayout':
    case 'payOutYes':
    case 'payOutPaid': {
      const x = get(s.payouts, id),
        before = x?.status
      check(
        x &&
          (a === 'rejectPayout'
            ? ['Pending', 'Approved'].includes(before)
            : before === (a === 'payOutYes' ? 'Pending' : 'Approved')),
        'Cash-out already processed or not approved.',
      )
      if (a !== 'rejectPayout')
        check(wallet(s, x.driver).free >= 0, 'Balance changed. Release excess requests first.')
      if (a === 'payOutPaid') {
        const ref = reference(p)
        check(
          !s.payouts.some((z) => z.reference && canonical(z.reference) === canonical(ref)),
          'Cash-out reference already used.',
        )
        Object.assign(x, { reference: ref, paidAt: new Date().toISOString(), paidBy: staff.id })
      }
      x.status = { rejectPayout: 'Rejected', payOutYes: 'Approved', payOutPaid: 'Paid' }[a]
      return log(
        s,
        staff.name,
        `Cash-out #${x.id} · Driver #${x.driver} · ${before} → ${x.status} · ${x.amount} MMK ${x.reference || ''}`,
        {
          driver: x.driver,
          payout: x.id,
          amount: x.amount,
          before,
          after: x.status,
          reference: x.reference,
        },
      )
    }
    case 'settleYes': {
      const ids = p.ids
      check(
        Array.isArray(ids) &&
          (ids.length || Number.isSafeInteger(p.driver)) &&
          ids.every(Number.isSafeInteger) &&
          new Set(ids).size === ids.length,
        'Choose each trip only once.',
      )
      const trips = ids.map((id) => get(s.trips, id)),
        driver = trips[0]?.driver ?? p.driver
      check(
        trips.every(
          (t) =>
            t?.status === 'Completed' &&
            !t.batch &&
            t.driver === driver &&
            s.bookings.filter((x) => x.trip === t.id).every((x) => x.status !== 'Pending' && !pending(s, x)),
        ),
        'Select completed trips for one driver and review outstanding transfers.',
      )
      check(
        trips.every((t) => !bookings(s, t).some(Finance.holdsSettlement)),
        'Resolve no-show refunds before settlement.',
      )
      const totals = trips.map((t) => balance(s, t))
      check(
        totals.every((x) => !x.remaining),
        'Resolve passenger balances before settlement.',
      )
      const plan = Finance.settlement(wallet(s, driver), totals, trips.length === openTrips(s, driver).length)
      check(ids.length || plan.recoveryAmount > 0, 'No outstanding cash to reconcile.')
      check(
        JSON.stringify(p.recoveryTrips ?? []) === JSON.stringify(plan.recoveryTrips),
        'Review outstanding driver cash before confirming.',
      )
      check(!plan.blocked, 'Resolve reserved requests or select enough trips to cover paid advances.')
      check(
        p.net === plan.amount && JSON.stringify(p.advanceIds) === JSON.stringify(plan.advanceIds),
        'Review the final amount and paid cash-outs before confirming.',
      )
      const batch = { ids, id: next(s.batches), driver, staff: staff.name, date: day(), totals, ...plan }
      for (const t of trips) t.batch = batch.id
      for (const id of plan.advanceIds) get(s.payouts, id).batch = batch.id
      s.batches.push(batch)
      log(
        s,
        staff.name,
        `STL-${batch.id} · Driver #${driver} · TR-${[...new Set([...ids, ...plan.recoveryTrips])].join(', TR-')} · Cash recovery ${plan.recoveryAmount} · Net ${plan.net} · Previous ${plan.prior} · Paid ${plan.paid} (#${plan.advanceIds.join(',')}) · Settled ${plan.amount} MMK`,
        { batch: batch.id, driver, ids, ...plan },
      )
      return batch.id
    }
    case 'reopenYes': {
      const batch = get(s.batches, id),
        reason = text(p.reason, 500)
      check(batch && !batch.reopened && batch.ids.length, 'Only completed trip settlements can be reopened.')
      batch.totals ??= batch.ids.map((tid) => balance(s, get(s.trips, tid)))
      for (const [i, tid] of batch.ids.entries()) {
        const t = get(s.trips, tid)
        check(t.batch === batch.id)
        t.settledNet = batch.totals[i].net
        t.batch = 0
      }
      batch.reopened = true
      batch.reopenReason = reason
      return log(s, staff.name, 'Reopened STL-' + batch.id + ' · ' + reason, {
        batch: batch.id,
        ids: batch.ids,
        driver: batch.driver,
        reason,
        amount: batch.amount ?? sum(batch.totals, (x) => x.net),
      })
    }
    default:
      check(Object.hasOwn(adminFields, a), 'Unsupported office operation.')
      if (a === 'savePolicies') {
        for (const k of ['support', 'emergency']) {
          const value = p.changes?.[k]
          check(
            typeof value === 'string' && (!value.trim() || Contact.number(value)),
            'Enter a valid phone number or leave blank.',
          )
          p.changes[k] = value.trim()
        }
      }
      if (a === 'saveRate') {
        const previousRate = s.rate,
          { rate, min, max } = p.changes
        s.rate = rate
        s.min = min
        s.max = max
        return log(
          s,
          staff.name,
          `Pricing · Commission ${previousRate}% → ${rate}% · Fares ${min} – ${max} MMK`,
          { before: previousRate, after: rate, min, max },
        )
      }
      if (['saveMethod', 'removeMethod'].includes(a)) {
        const methods = p.changes.methods
        check(
          Array.isArray(methods) &&
            methods.every(
              (m) =>
                Number.isSafeInteger(m.id) &&
                m.id > 0 &&
                typeof m.active === 'boolean' &&
                text(m.name, 64) &&
                canonical(m.name) &&
                text(m.account) &&
                text(m.phone, 64),
            ),
          'Check receiving accounts.',
        )
        const describe = (methods) =>
          methods.map(({ id, name, account, phone, active }) => ({ id, name, account, phone, active }))
        const before = describe(s.methods),
          after = describe(methods)
        s.methods = methods
        return log(
          s,
          staff.name,
          a + ' · ' + after.map((m) => m.name + ' ' + m.phone + (m.active ? '' : ' (off)')).join(', '),
          { before, after },
        )
      }
      for (const k of adminFields[a].split(' ')) {
        check(p.changes[k] !== undefined)
        s[k] = p.changes[k]
      }
  }
  if (cancelled.length || a === 'cancelTripYes')
    return log(
      s,
      staff.name,
      [
        a + ' #' + id,
        cancelled[0]?.source || d?.cancelSource,
        cancelled[0]?.reason || d?.cancelReason,
        ...cancelled.map((x) => 'BK-' + x.booking + ' ' + x.seat + ' · refund ' + x.refundTarget + ' MMK'),
      ].join(' · '),
      {
        cancelled,
        ...(a === 'cancelTripYes'
          ? { trip: d.id, driver: d.driver, car: d.car, phase: d.phase, reason: d.cancelReason }
          : {}),
      },
    )
  log(s, staff.name, String(p.message || a).slice(0, 600))
}
function validate(s) {
  const used = new Set()
  for (const b of s.bookings) {
    const d = get(s.trips, b.trip)
    for (const r of living(b)) {
      if (r.noShow)
        check(
          r.state === 'absent' &&
            valid(r.refundTarget, r.paid + r.cash) &&
            valid(r.refund || 0, r.refundTarget) &&
            r.refundTarget + (r.noShowFee || 0) === r.paid + r.cash,
          'Check the no-show refund balance.',
        )
      const key = d.id + ':' + r.seat
      check(!used.has(key) && d.prices[r.seat] > 0, 'Seat no longer available.')
      used.add(key)
      check(
        valid(r.price) &&
          valid(r.paid) &&
          valid(r.cash) &&
          valid(r.extra) &&
          valid(r.discount, r.price + r.extra) &&
          remain(r) >= 0,
        'Check the remaining balance.',
      )
    }
    // Only a proof already held at pickup may reserve a no-show amount for refund.
    const payable = sum(
      living(b).filter((r) => !r.noShow),
      remain,
    )
    const held = living(b).some((r) => r.noShow)
      ? sum(
          s.slips.filter((x) => x.booking === b.id && x.status === 'Pending'),
          (x) =>
            sum(
              (x.allocations || []).filter((p) => living(b).some((r) => r.seat === p.seat && r.noShow)),
              (p) => p.amount,
            ),
        )
      : 0
    check(pendingActive(s, b) <= payable + held, 'Please review outstanding transfers.')
  }
  check(s.roles.some((r) => r.id === 1) && s.staff.some((v) => v.id === 1 && v.active && v.role === 1))
  const rateOk = (n) => Number.isFinite(n) && n >= 0 && n <= 100
  check(
    valid(s.min) &&
      valid(s.max) &&
      (!s.max || s.min <= s.max) &&
      rateOk(s.rate) &&
      s.drivers.every((d) => d.rate == null || rateOk(d.rate)) &&
      s.trips.every((t) => rateOk(t.rate)),
    'Check fare and commission limits.',
  )
  const cars = s.drivers.map((v) => v.car).filter(Boolean)
  check(new Set(cars).size === cars.length, 'This car is already assigned.')
  for (const d of s.trips.filter((d) => ['Scheduled', 'Active'].includes(d.status))) {
    const v = get(s.drivers, d.driver)
    check(
      v?.status === 'Approved' && v.car === d.car && get(s.cars, d.car)?.active,
      'Reassign open departures before making this change.',
    )
  }
}
function command(s, role, user, a, p) {
  const fn = { office, passenger, driver }
  check(Object.hasOwn(fn, role))
  const result = fn[role](s, user, a, p)
  if (a === 'saveCar') {
    const plates = s.cars.map((v) => canonical(text(v.plate)))
    check(
      plates.every(Boolean) && new Set(plates).size === plates.length,
      'This plate number is already registered. Check active and archived vehicles.',
    )
    for (const v of s.cars) {
      check(
        Array.isArray(v.rows) &&
          v.rows.length > 0 &&
          v.rows.length <= Schedule.maxRows &&
          v.rows.every((n, i) => valid(n, Schedule.rowLimit(i)) && n > 0),
        'Check vehicle seat layout.',
      )
      check(
        !s.trips.some(
          (d) =>
            d.car === v.id &&
            ['Scheduled', 'Active', 'Pending'].includes(d.status) &&
            layoutFor(d.rows).some((seat) => !layoutFor(v.rows).includes(seat)),
        ),
        'Reassign open trips before removing seats from this vehicle.',
      )
    }
  }
  validate(s)
  return result
}
module.exports = { byTrip, publicCredit, wallet, project, command, seed, balance, provisionLinks }
