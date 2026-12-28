// Money changes hands on a posting day, independently of a trip's departure day.
const Schedule = require('../schedule.js')
const Finance = require('../finance.js')
const { remaining } = Finance
const { day } = Schedule
const local = (stamp) => (stamp && Number.isFinite(Date.parse(stamp)) ? day(0, Date.parse(stamp)) : '')
function validDate(date) {
  return (
    typeof date === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(date) &&
    date >= '2000-01-01' &&
    date <= day() &&
    local(date + 'T00:00:00Z') === date
  )
}

function journal(s) {
  const entries = [],
    trips = new Map(s.trips.map((x) => [x.id, x])),
    bookings = new Map(s.bookings.map((x) => [x.id, x]))
  function add(date, type, ref, office, driverCash, driver, account = '', trip = 0) {
    entries.push({ date, type, ref, office, driverCash, driver, account, trip })
  }
  for (const x of s.expenses || []) {
    const ref = 'EXP-' + String(x.id).padStart(6, '0')
    add(x.date, 'Expense', ref, -x.amount, 0, null, x.account)
    if (x.void) add(x.void.date, 'Expense reversal', ref, x.amount, 0, null, x.account)
  }
  for (const x of s.slips)
    if (x.status === 'Verified') {
      const trip = bookings.get(x.booking)?.trip
      add(
        x.receivedDate || local(x.verifiedAt) || x.date,
        'Transfer',
        'BK-' + x.booking + ' / #' + x.id,
        x.amount,
        0,
        trips.get(trip)?.driver,
        [x.method, x.account].filter(Boolean).join(' · '),
        trip,
      )
    }
  // Cash corrections are signed deltas. Never repost the whole corrected seat amount.
  const cash = new Map()
  for (const l of s.logs) {
    if (!['lock', 'saveCash'].includes(l.action) || !l.details) continue
    const x = l.details,
      key = x.booking + '-' + x.seat,
      delta = x.after - x.before
    if (!Number.isSafeInteger(delta) || !delta) continue
    const rider = bookings.get(x.booking)?.riders.find((r) => r.seat === x.seat)
    const driver =
      l.collector ??
      (l.action === 'lock' ? l.subject : null) ??
      rider?.cashDriver ??
      trips.get(x.trip)?.driver
    add(local(l.at), l.action === 'lock' ? 'Cash' : 'Correction', 'BK-' + key, 0, delta, driver, '', x.trip)
    cash.set(key, (cash.get(key) || 0) + delta)
  }
  const dues = [],
    refunds = []
  let legacy = 0
  for (const b of s.bookings) {
    const d = trips.get(b.trip)
    for (const r of b.fareCredit ? [...b.riders, b.fareCredit] : b.riders) {
      const key = b.id + '-' + r.seat,
        ref = 'BK-' + key,
        driver = r.cashDriver ?? d?.driver
      const diff = r.cash - (cash.get(key) || 0)
      if (diff) {
        if (!cash.has(key) && local(r.recorded))
          add(local(r.recorded), 'Cash', ref, 0, diff, driver, '', b.trip)
        else legacy++
      }
      let returned = 0
      for (const x of r.refunds || []) {
        const own = x.payer === 'Driver'
        returned += x.amount
        add(
          local(x.at),
          'Refund',
          ref,
          own ? 0 : -x.amount,
          own ? -x.amount : 0,
          own ? x.driver : d?.driver,
          x.payer || 'Office',
          b.trip,
        )
      }
      if ((r.refund || 0) !== returned) legacy++
      if ((r.canceled || r.noShow) && remaining(r) > 0)
        refunds.push({ ref, driver: d?.driver, trip: b.trip, due: remaining(r) })
      const due = r.price + r.extra - r.discount - r.paid - r.cash
      if (b.status === 'Confirmed' && !r.canceled && r.state !== 'absent' && due > 0)
        dues.push({ ref, driver: d.driver, trip: b.trip, due })
    }
  }
  for (const p of s.payouts)
    if (p.status === 'Paid') add(local(p.paidAt) || p.date, 'Cash-out', 'P-' + p.id, -p.amount, 0, p.driver)
  // Reopening retains the original transfer. A later batch posts only the signed difference.
  for (const b of s.batches) {
    if (!Number.isSafeInteger(b.amount)) {
      legacy++
      continue
    }
    add(b.date, 'Settlement', 'STL-' + b.id, -b.amount, 0, b.driver, b.reopened ? 'Reopened' : '')
  }
  return { entries: entries.sort((a, b) => b.date.localeCompare(a.date)), dues, refunds, legacy }
}
function report(s, wallet) {
  const { closings = [], opening = 0 } = s
  return {
    ...journal(s),
    closings,
    opening,
    // Office policy deductions post once, on the decision date.
    cancellationFees: s.logs.flatMap((l) =>
      l.details?.noShowFee && local(l.at)
        ? [{ date: local(l.at), amount: l.details.noShowFee }]
        : (l.details?.cancelled || [])
            .filter((x) => x.paid > x.refundTarget && local(l.at))
            .map((x) => ({ date: local(l.at), amount: x.paid - x.refundTarget })),
    ),
    balances: s.drivers.map((d) => ({ driver: d.id, ...wallet(s, d.id) })),
  }
}
function close(s, p, staff, check) {
  const last = s.closings?.at(-1)
  check(validDate(p.date) && (!last || p.date >= last.date), 'Close dates in order, through today only.')
  check(Number.isSafeInteger(p.counted) && p.counted >= 0 && p.counted <= 1e15, 'Check the counted balance.')
  if (!last) {
    check(
      Number.isSafeInteger(p.opening) && p.opening >= 0 && p.opening <= 1e15,
      'Enter the opening amount before the first entry.',
    )
    s.opening = p.opening
  }
  const { entries } = journal(s)
  const totals = (date) => {
    let opening = s.opening,
      received = 0,
      paid = 0,
      cash = 0,
      count = 0
    for (const x of entries) {
      if (x.date < date) opening += x.office
      if (x.date !== date) continue
      count++
      received += Math.max(0, x.office)
      paid += Math.max(0, -x.office)
      cash += x.driverCash
    }
    return { opening, received, paid, cash, count, expected: opening + received - paid }
  }
  if (last && p.date > last.date)
    check(totals(last.date).count === last.count, 'Review and re-close the last day first.')
  const item = totals(p.date)
  check(
    Number.isSafeInteger(item.expected) && item.expected === p.expected && p.count === item.count,
    'Review the updated day totals.',
  )
  const variance = p.counted - item.expected,
    revision = last?.date === p.date ? last.revision + 1 : 1
  const note = typeof p.note === 'string' ? p.note.trim() : ''
  check(
    note.length <= 300 && (!(variance || revision > 1) || note),
    'Explain the difference or revised count.',
  )
  if (revision > 1)
    check(last.count !== item.count || last.counted !== p.counted, 'Already closed with this count.')
  const snapshot = {
    ...item,
    date: p.date,
    revision,
    counted: p.counted,
    variance,
    note,
    staff: staff.name,
    staffId: staff.id,
    at: new Date().toISOString(),
  }
  ;(s.closings ??= []).push(snapshot)
  return snapshot
}
module.exports = { report, close, validDate }
