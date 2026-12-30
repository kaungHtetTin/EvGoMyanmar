// The timetable always uses Myanmar local time, including on devices in other zones.
const Schedule = (() => {
  const offset = 390 * 60000
  const defaults = 480
  // One passenger next to the driver, up to four in each subsequent row.
  const maxRows = 5
  const rowLimit = (row) => (row === 0 ? 1 : 4)
  const maxSeats = rowLimit(0) + (maxRows - 1) * rowLimit(1)
  const duration = (trip) => (trip.durationMinutes === undefined ? defaults : trip.durationMinutes)
  const local = (ms) => new Date(ms + offset).toISOString().slice(0, 16).replace('T', ' ')
  const day = (days = 0, now = Date.now()) => local(now + days * 86400000).slice(0, 10)
  function start(trip) {
    const { date, time } = trip || {}
    if (
      typeof date !== 'string' ||
      typeof time !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    )
      return NaN
    const ms = Date.parse(date + 'T' + time + ':00+06:30')
    return Number.isFinite(ms) && local(ms) === date + ' ' + time ? ms : NaN
  }
  function end(trip) {
    const minutes = duration(trip)
    return Number.isInteger(minutes) && minutes > 0 && minutes <= 10080 ? start(trip) + minutes * 60000 : NaN
  }
  function arrival(trip) {
    const ms = end(trip)
    if (!Number.isFinite(ms)) return '—'
    const at = local(ms)
    return at.startsWith(trip.date) ? at.slice(11) : at
  }
  const future = (trip, now = Date.now()) => start(trip) > now && Number.isFinite(end(trip))
  const open = (trip, now = Date.now()) => trip?.status === 'Scheduled' && future(trip, now)
  const occupied = (trip) => ['Pending', 'Scheduled', 'Active'].includes(trip.status)
  // Half-open intervals let a driver depart at the exact previous arrival minute.
  function conflict(trips, candidate) {
    const from = start(candidate),
      until = end(candidate)
    return trips.find(
      (t) =>
        t.id !== candidate.id &&
        occupied(t) &&
        (candidate.driver === t.driver || candidate.car === t.car) &&
        start(t) < until &&
        from < end(t),
    )
  }
  // Only the selected fares are part of a quote. Sales on other seats cannot invalidate it.
  function quote(t, seats) {
    return JSON.stringify([
      t.id,
      t.from,
      t.to,
      t.date,
      t.time,
      duration(t),
      t.driver?.id ?? t.driver,
      t.vehicleId ?? t.car,
      seats.map((id) => [id, t.prices[id]]),
    ])
  }
  function suggest(trips, draft, now) {
    for (let i = 1; i <= 31; i++) {
      const date = day(i, now)
      if (!conflict(trips, { ...draft, date })) return date
    }
    return day(1, now)
  }
  // The selected departure is always first. Optional repeats use a fixed interval in days.
  function series(d, count, step = 1) {
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 31 ||
      !Number.isInteger(step) ||
      step < 1 ||
      step > 31 ||
      !Number.isFinite(start(d))
    )
      return []
    return Array.from({ length: count }, (_, i) => day(i * step, start(d)))
  }
  return {
    maxRows, rowLimit, maxSeats,
    series, defaults, day, suggest, duration, start, end, arrival, future, open, conflict, quote,
  }
})()
if (typeof module !== 'undefined') module.exports = Schedule
