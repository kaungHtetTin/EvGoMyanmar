const Business = require('../business.js')
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 422 })
}
function label(value, max, required = false) {
  check(
    typeof value === 'string' &&
      value.length <= max &&
      !/[<>\u0000-\u001f]/.test(value) &&
      (!required || value.trim()),
    'Check business name, address and service area labels.',
  )
  return value.trim()
}
function number(v, min, max) {
  check(Number.isSafeInteger(v) && v >= min && v <= max, 'Check prices, parcel limits and duration.')
  return v
}
function pricing(row, optional = false) {
  const field = (k, min, max) => (optional && row[k] === null ? null : number(row[k], min, max))
  return {
    seat: field('seat', 1, 1e9),
    parcel: field('parcel', 0, 1e8),
    limit: field('limit', 0, 20),
    duration: field('duration', 1, 10080),
  }
}
function normalize(data, state) {
  check(
    data &&
      Array.isArray(data.cities) &&
      data.cities.length <= 250 &&
      Array.isArray(data.routes) &&
      data.routes.length <= 2000,
    'Check city and route lists.',
  )
  const names = new Set(),
    keys = new Set()
  const cities = data.cities.map((c) => {
    check(c && typeof c.active === 'boolean', 'Invalid city.')
    const name = label(c.name, 60, true).normalize('NFC')
    check(
      /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .()_-]*$/u.test(name),
      'Use letters, numbers, spaces or hyphens in city names.',
    )
    check(!keys.has(name.toLowerCase()), 'Duplicate city.')
    names.add(name)
    keys.add(name.toLowerCase())
    const { lat, lng, radius } = c
    check(
      Number.isFinite(radius) &&
        radius >= 0 &&
        radius <= 500 &&
        ((!radius && lat === null && lng === null) ||
          (Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180)),
      'Enter a valid map center for the service radius.',
    )
    return {
      name,
      active: c.active,
      lat,
      lng,
      radius,
      pickup: label(c.pickup, 160),
      drop: label(c.drop, 160),
    }
  })
  keys.clear()
  const routes = data.routes.map((r) => {
    check(
      r && typeof r.active === 'boolean' && names.has(r.from) && names.has(r.to) && r.from !== r.to,
      'Choose two different configured cities.',
    )
    const key = JSON.stringify([r.from, r.to])
    check(!keys.has(key), 'Duplicate route.')
    keys.add(key)
    return { from: r.from, to: r.to, active: r.active, ...pricing(r, true) }
  })
  for (const t of state.trips) {
    if (['Pending', 'Scheduled', 'Active'].includes(t.status))
      check(keys.has(JSON.stringify([t.from, t.to])), 'This route is still in use. Pause it instead.')
  }
  return {
    brand: label(data.brand, 48, true),
    address: label(data.address, 160),
    cities,
    routes,
    ...pricing(data),
  }
}
function areas(config, trip, rider) {
  for (const [city, point, kind] of [
    [trip.from, rider.pickupPin ?? rider.pin, 'Pickup'],
    [trip.to, rider.dropPin ?? rider.end, 'Drop-off'],
  ]) {
    check(
      Business.inside(
        config.cities.find((c) => c.name === city),
        point,
      ),
      kind + ' pin is outside the service area for ' + city + '. Contact the office.',
    )
  }
}
module.exports = { normalize, areas }
