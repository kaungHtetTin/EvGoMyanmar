// The store supplies a single latest measurement for each read or locked update.
function create(tripId, encoded) {
  const fixes = new Map()
  if (encoded) fixes.set(tripId, JSON.parse(encoded))
  const TTL = 90000
  const enabled = (d) => d?.status === 'Active' && d.gps && d.gpsSession
  function deny(status = 403, message = 'Tracking unavailable') {
    throw Object.assign(new Error(message), { status })
  }
  function prune(state) {
    for (const [id, fix] of fixes) {
      const trip = state?.trips.find((d) => d.id === id)
      if (Date.now() - fix.time >= TTL || (state && (!enabled(trip) || trip.gpsSession !== fix.session)))
        fixes.delete(id)
    }
  }

  function publish(state, p, session) {
    const trip = state.trips.find((d) => d.id === p.trip)
    if (!enabled(trip) || trip.driver !== p.driver || session !== trip.gpsSession) deny()
    const time = Date.now()
    // Revocation removes the last coordinates even when a previous request is still in flight.
    const prev = fixes.get(trip.id)
    if (prev?.session === session && prev.revoked) deny()
    if (p.revoked === true) {
      fixes.set(trip.id, { session, revoked: true, time })
      return { ok: true }
    }
    const { lat, lng, accuracy, age, sequence } = p
    if (
      ![lat, lng, accuracy, age].every(Number.isFinite) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      accuracy < 0 ||
      age < 0 ||
      age > 30000 ||
      !Number.isSafeInteger(sequence) ||
      sequence <= 0
    )
      deny(422, 'Invalid GPS fix')
    if (prev?.session === session && prev.sequence >= sequence) deny(409, 'Outdated GPS fix')
    fixes.set(trip.id, { session, lat, lng, accuracy, time: time - age, sequence })
    return { ok: true }
  }
  function snapshot(trip) {
    if (!enabled(trip)) return { state: 'off' }
    const fix = fixes.get(trip.id)
    if (!fix || fix.session !== trip.gpsSession) return { state: 'waiting' }
    if (fix.revoked) return { state: 'off' }
    const { lat, lng, accuracy, time } = fix,
      age = Math.max(0, Date.now() - time)
    if (age >= TTL) {
      fixes.delete(trip.id)
      return { state: 'waiting' }
    }
    return { state: 'live', lat, lng, accuracy, age }
  }
  const usable = (r) => !r.canceled && !['absent', 'dropped'].includes(r.state)
  function view(state, query) {
    const role = query.get('role'),
      user = query.get('user')
    const trip = state.trips.find((d) => d.id === Number(query.get('trip')))
    if (!trip || trip.status !== 'Active') deny(410)
    if (role === 'office') {
      const actor = state.staff.find((x) => x.id === Number(user) && x.active)
      const permissions = state.roles.find((x) => x.id === actor?.role)?.access
      if (!permissions?.includes('map')) deny()
    } else if (role === 'passenger') {
      const b = state.bookings.find((x) => x.id === Number(query.get('booking')) && x.trip === trip.id)
      if (
        !b ||
        b.status !== 'Confirmed' ||
        !b.riders.some(usable) ||
        !b.accountId ||
        b.accountId !== Number(user)
      )
        deny()
    } else deny()
    return snapshot(trip)
  }
  // A link grants access to one rider's portion of one trip. Never return the manifest.
  function guest(state, token) {
    if (typeof token !== 'string' || token.length !== 36) deny(404)
    const booking = state.bookings.find(
      (b) => b.status === 'Confirmed' && Object.values(b.trackingLinks || {}).includes(token),
    )
    if (!booking) deny(404)
    const rider = booking.riders.find((r) => booking.trackingLinks[r.seat] === token)
    const trip = state.trips.find((d) => d.id === booking.trip)
    if (!trip || !rider || !usable(rider) || !['Scheduled', 'Active'].includes(trip.status))
      return { stage: 6 }
    const car = state.cars.find((x) => x.id === trip.car)
    const stage =
      trip.status === 'Scheduled'
        ? 1
        : trip.phase === 'road'
          ? 5
          : rider.state === 'boarded'
            ? 4
            : rider.state === 'arrived'
              ? 3
              : 2
    return {
      stage,
      from: trip.from,
      to: trip.to,
      date: trip.date,
      time: trip.time,
      plate: car.plate,
      model: car.model,
      location: stage > 1 ? snapshot(trip) : null,
    }
  }
  return { prune, publish, view, guest, latest: (id) => fixes.get(id) }
}
module.exports = { create }
