// Generate private, language-neutral events from committed domain changes.
// Called on the same connection as the command, before its transaction commits.
const { isDeepStrictEqual: equal } = require('node:util')
const byId = (rows) => new Map(rows.map((row) => [row.id, row]))
const officeAccess = (s, subject) => {
  const staff = s.staff.find((x) => x.id === subject && x.active)
  return s.roles.find((x) => x.id === staff?.role)?.access || []
}
const screenFor = {
  booking: 'bookings',
  payment: 'payments',
  trip: 'trips',
  driver: 'drivers',
  settlement: 'settlements',
  announcement: 'support',
  emergency: 'support',
}
function changes(old, s, action, file) {
  const out = []
  function add(topic, code, details, driver, passenger, staff = true) {
    out.push({ topic, code, details, driver, passenger, screen: staff ? screenFor[topic] : null })
  }
  if (['sos', 'ackSOS', 'resolve'].includes(action)) {
    const previous = byId(old.issues)
    for (const v of s.issues) {
      if (v.kind === 'SOS' && previous.get(v.id)?.status !== v.status)
        add('emergency', 'sos' + v.status, { issue: v.id }, v.driverId, v.accountId)
    }
  }
  if (action === 'post') {
    const msg = s.announcements?.[0]
    if (
      !msg ||
      !['Drivers', 'Passengers', 'All'].includes(msg.to) ||
      typeof msg.text !== 'string' ||
      !msg.text.trim() ||
      msg.text.length > 500
    )
      throw Object.assign(Error('Choose an audience and enter up to 500 characters.'), { status: 422 })
    out.push({
      topic: 'announcement',
      code: 'announcement',
      details: { text: msg.text.trim() },
      audience: msg.to,
      screen: 'support',
    })
  }
  if (file && ['licence', 'nrc', 'nrcBack', 'driverPhoto'].includes(file.category)) {
    add('driver', 'document' + file.status, { driver: file.owner, document: file.category }, file.owner)
  }
  if (
    [
      'register',
      'addDriver',
      'editDriver',
      'archiveDriver',
      'restoreDriver',
      'approve',
      'rejectDriver',
      'suspend',
      'ban',
      'reupload',
      'updateDriver',
      'assignCar',
      'archiveCar',
    ].includes(action)
  ) {
    const before = byId(old.drivers)
    for (const d of s.drivers) {
      const prev = before.get(d.id)
      if (action === 'editDriver' && !equal(prev, d) && prev.status === d.status)
        add('driver', 'driverUpdated', { driver: d.id }, d.id)
      if (!prev || prev.status !== d.status) add('driver', 'driver' + d.status, { driver: d.id }, d.id)
      if (prev && prev.car !== d.car)
        add('driver', d.car ? 'vehicleAssigned' : 'vehicleRemoved', { driver: d.id }, d.id)
    }
  }
  if (action === 'saveCar') {
    const id = s.logs[0].details.car
    const driver = s.drivers.find((d) => d.car === id)
    if (driver && !equal(old.cars.find((v) => v.id === id), s.cars.find((v) => v.id === id)))
      add('driver', 'vehicleUpdated', { driver: driver.id }, driver.id)
  }
  if (['reviewFile', 'uploadFile', 'eligibility'].includes(action)) {
    const { eligible } = require('./eligibility.cjs')
    const before = byId(old.drivers),
      after = byId(s.drivers)
    for (const d of s.trips) {
      const ok = eligible(after.get(d.driver))
      if (!['Active', 'Scheduled'].includes(d.status) || ok === eligible(before.get(d.driver))) continue
      const code = ok ? 'tripResumed' : 'tripHeld'
      add('trip', code, { trip: d.id }, d.driver)
      for (const b of s.bookings)
        if (b.trip === d.id && b.status !== 'Cancelled' && b.accountId)
          add('trip', code, { trip: d.id, booking: b.id }, null, b.accountId, false)
    }
  }
  const trips = byId(s.trips),
    previous = byId(old.trips)
  if (
    ['publish', 'reassign', 'submit', 'rejectTrip', 'cancelTripYes', 'goPick', 'start', 'finishYes'].includes(
      action,
    )
  ) {
    for (const d of s.trips) {
      const prev = previous.get(d.id)
      if (equal(prev, d)) continue
      const code =
        prev && prev.driver !== d.driver
          ? 'tripReassigned'
          : d.status === 'Active'
            ? d.phase === 'road'
              ? 'onRoad'
              : 'pickupStarted'
            : d.status === 'Scheduled'
              ? prev?.status === 'Pending'
                ? 'tripApproved'
                : prev
                  ? 'tripUpdated'
                  : 'tripScheduled'
              : 'trip' + d.status
      const details = { trip: d.id, from: d.from, to: d.to, date: d.date, time: d.time }
      if (prev && prev.driver !== d.driver)
        add('trip', 'unassigned', { trip: d.id }, prev.driver, null, false)
      add('trip', code, details, d.driver)
      // A cancelled trip already generates the per-booking cancellation below.
      for (const b of s.bookings)
        if (b.trip === d.id && b.status !== 'Cancelled' && b.accountId)
          add('trip', code, { ...details, booking: b.id }, null, b.accountId, false)
    }
  }
  if (
    [
      'book',
      'saveBooking',
      'accept',
      'cancelYes',
      'cancelTripYes',
      'rejectBook',
      'arrive',
      'board',
      'absentYes',
      'dropYes',
      'lock',
      'saveCash',
      'saveRefund',
      'noShowFee',
      'reconcileNoShow',
      'cashPlan',
    ].includes(action)
  ) {
    const before = byId(old.bookings)
    for (const b of s.bookings) {
      const prev = before.get(b.id)
      if (equal(prev, b)) continue
      const d = trips.get(b.trip)
      const details = { booking: b.id, trip: b.trip }
      const emit = (topic, code, extra = {}) =>
        add(topic, code, { ...details, ...extra }, d.driver, b.accountId)
      if (!prev) emit('booking', 'requested')
      else if (action === 'saveRefund' && b.fareCredit?.refund > (prev.fareCredit?.refund || 0))
        emit('payment', 'refund', {
          seat: 'DIFF',
          amount: b.fareCredit.refund - (prev.fareCredit?.refund || 0),
        })
      else if (action === 'saveBooking') {
        emit('booking', 'bookingUpdated')
        if (prev.trip !== b.trip && previous.get(prev.trip).driver !== d.driver)
          add(
            'booking',
            'moved',
            { trip: prev.trip, booking: b.id },
            previous.get(prev.trip).driver,
            null,
            false,
          )
      } else if (action === 'accept') emit('booking', 'confirmed')
      else if (action === 'cashPlan') emit('payment', 'cashPlan')
      else if (b.status === 'Cancelled' && prev.status !== 'Cancelled')
        emit(
          'booking',
          action === 'rejectBook' ? 'declined' : action === 'cancelTripYes' ? 'tripCancelled' : 'cancelled',
        )
      else
        for (const [i, r] of b.riders.entries()) {
          const oldRow = prev.riders[i],
            seat = r.seat
          if (r.canceled && !oldRow.canceled) emit('booking', 'seatCancelled', { seat })
          if (action === 'noShowFee' && r.noShowFee !== oldRow.noShowFee)
            emit('payment', 'noShowFee', { seat, amount: r.noShowFee })
          if (r.noShow && !oldRow.noShow && r.refundTarget)
            emit('payment', 'refundDue', { seat, amount: r.refundTarget })
          if (r.state !== oldRow.state) emit('trip', r.state, { seat })
          if (r.cash !== oldRow.cash)
            emit('payment', action === 'saveCash' ? 'cashCorrected' : 'cashReceived', {
              seat,
              amount: r.cash,
            })
          if (r.refund > (oldRow.refund || 0))
            emit('payment', 'refund', { seat, amount: r.refund - (oldRow.refund || 0) })
        }
    }
  }
  if (
    [
      'transfer',
      'send',
      'verify',
      'rejectSlip',
      'retrySlip',
      'cancelTripYes',
      'cancelYes',
      'rejectBook',
    ].includes(action)
  ) {
    const before = byId(old.slips),
      bookings = byId(s.bookings)
    for (const slip of s.slips) {
      const b = bookings.get(slip.booking)
      if (slip.cancelReview && !before.get(slip.id)?.cancelReview)
        add(
          'payment',
          'reviewCancelledPayment',
          { slip: slip.id, booking: b.id, trip: b.trip, amount: slip.amount },
          null,
          b.accountId,
        )
      if (before.get(slip.id)?.status === slip.status) continue
      if (slip.status === 'Verified' && slip.refundable)
        add(
          'payment',
          'refundDue',
          { slip: slip.id, booking: b.id, trip: b.trip, amount: slip.refundable },
          null,
          b.accountId,
        )
      add(
        'payment',
        'transfer' + slip.status,
        { slip: slip.id, amount: slip.amount, booking: b.id, trip: b.trip },
        trips.get(b.trip).driver,
        b.accountId,
      )
    }
  }
  if (['settleYes', 'reopenYes'].includes(action)) {
    const before = byId(old.batches)
    for (const b of s.batches)
      if (!equal(before.get(b.id), b))
        add(
          'settlement',
          b.reopened ? 'reopened' : 'settled',
          {
            batch: b.id,
            count: new Set([...b.ids, ...(b.recoveryTrips || [])]).size,
            trip: b.ids[0] ?? b.recoveryTrips?.[0],
            amount: b.amount ?? b.totals.reduce((n, x) => n + x.net, 0),
          },
          b.driver,
        )
  }
  if (['request', 'payOutYes', 'payOutPaid', 'rejectPayout'].includes(action)) {
    const before = byId(old.payouts)
    for (const p of s.payouts)
      if (before.get(p.id)?.status !== p.status)
        add('settlement', 'payout' + p.status, { payout: p.id, amount: p.amount }, p.driver)
  }
  return out
}
async function bump(c, ids) {
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200)
    await c.query('INSERT INTO evgo_inboxes(account_id) VALUES ? ON DUPLICATE KEY UPDATE version=version+1', [
      chunk.map((id) => [id]),
    ])
  }
}
async function record(c, old, s, action, file) {
  const events = changes(old, s, action, file)
  if (!events.length) return
  const affected = new Set()
  // When Office changes the verified buyer, remove access to prior notices for that booking.
  if (action === 'saveBooking') {
    const before = byId(old.bookings)
    for (const b of s.bookings) {
      const owner = before.get(b.id)?.accountId
      if (owner && owner !== b.accountId) {
        await c.execute('DELETE FROM evgo_notifications WHERE account_id=? AND booking_id=?', [owner, b.id])
        affected.add(owner)
      }
    }
  }
  const selected = [...new Set(events.map((e) => e.passenger).filter(Boolean))]
  const drivers = [...new Set(events.map((e) => e.driver).filter(Boolean))]
  const [users] = await c.query(
    "SELECT id,kind,subject_id AS subject FROM evgo_accounts WHERE enabled=1 AND (kind='office' OR (kind='driver' AND subject_id IN (?)) OR id IN (?) OR ?=1)",
    [drivers.length ? drivers : [0], selected.length ? selected : [0], Number(action === 'post')],
  )
  const now = Date.now(),
    rows = [],
    wake = new Set()
  const archived = new Set(s.drivers.filter((d) => d.status === 'Archived').map((d) => d.id))
  for (const user of users) {
    if (user.kind === 'driver' && archived.has(user.subject)) continue
    const permissions = user.kind === 'office' ? officeAccess(s, user.subject) : []
    if (user.kind === 'driver' && ['publish', 'reassign', 'saveBooking'].includes(action)) {
      for (const e of events) {
        if (e.driver !== user.subject || !['unassigned', 'moved'].includes(e.code)) continue
        if (e.code === 'unassigned')
          await c.execute('DELETE FROM evgo_notifications WHERE account_id=? AND trip_id=?', [
            user.id,
            e.details.trip,
          ])
        else
          await c.execute('DELETE FROM evgo_notifications WHERE account_id=? AND booking_id=?', [
            user.id,
            e.details.booking,
          ])
      }
    }
    for (const e of events) {
      const recipient =
        user.kind === 'office'
          ? permissions.includes(e.screen)
          : e.audience
            ? e.audience === 'All' || e.audience === (user.kind === 'driver' ? 'Drivers' : 'Passengers')
            : user.kind === 'driver'
              ? user.subject === e.driver
              : user.id === e.passenger
      if (!recipient) continue
      rows.push([
        user.id,
        user.kind === 'office' ? e.screen : '',
        e.topic,
        e.code,
        e.details.trip || null,
        e.details.booking || null,
        JSON.stringify(e.details),
        now,
      ])
      affected.add(user.id)
      wake.add(user.id)
    }
  }
  for (let i = 0; i < rows.length; i += 150)
    await c.query(
      'INSERT INTO evgo_notifications(account_id,screen,topic,event_code,trip_id,booking_id,details,created_ms) VALUES ?',
      [rows.slice(i, i + 150)],
    )
  await bump(c, [...affected])
  if (wake.size)
    await c.query('UPDATE evgo_push SET pending_ms=?,next_ms=0,attempts=0 WHERE account_id IN (?)', [
      now,
      [...wake],
    ])
}
const pageSize = 30
async function page(store, auth, u, { before, read, through } = {}) {
  const write = read !== undefined || through !== undefined
  for (const val of [before, read, through])
    if (val !== undefined && (!Number.isSafeInteger(val) || val <= 0))
      throw Object.assign(Error('Invalid notification.'), { status: 422 })
  const { state } = await store.current()
  const screens = u.kind === 'office' ? officeAccess(state, u.subject) : ['']
  const scope = 'account_id=? AND screen IN (?)',
    args = [u.id, screens.length ? screens : ['!']]
  return store.transact(async (c) => {
    if (write) {
      await auth.recheck(c, u)
      const [change] = await c.query(
        'UPDATE evgo_notifications SET read_ms=? WHERE ' +
          scope +
          ' AND read_ms IS NULL AND id' +
          (read ? '=' : '<=') +
          '?',
        [Date.now(), ...args, read || through],
      )
      if (change.affectedRows) await bump(c, [u.id])
    }
    const [[version]] = await c.execute('SELECT version FROM evgo_inboxes WHERE account_id=?', [u.id])
    const [[totals]] = await c.query(
      'SELECT COUNT(*) AS unread FROM evgo_notifications WHERE ' + scope + ' AND read_ms IS NULL',
      args,
    )
    const [rows] = await c.query(
      'SELECT id,topic,event_code AS code,details,created_ms AS created,read_ms AS seen FROM evgo_notifications WHERE ' +
        scope +
        (before ? ' AND id<?' : '') +
        ' ORDER BY id DESC LIMIT ' +
        (pageSize + 1),
      before ? [...args, before] : args,
    )
    return {
      version: version?.version || 0,
      unread: totals.unread,
      more: rows.length > pageSize,
      items: rows.slice(0, pageSize).map((r) => ({ ...r, details: JSON.parse(r.details) })),
    }
  })
}
module.exports = { record, page, changes }
