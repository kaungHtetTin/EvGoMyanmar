// Directed routes. Published seat prices and booked extras are historical values.
const Business = (() => {
  function defaults() {
    const cities = [
      ['Yangon', 16.81, 96.16],
      ['Mandalay', 21.98, 96.09],
      ['Bagan', 21.17, 94.86],
      ['Naypyitaw', 19.75, 96.11],
    ].map(([name, lat, lng]) => ({ name, lat, lng, active: true, pickup: '', drop: '', radius: 0 }))
    return {
      brand: 'EV GO',
      address: '',
      seat: 50000,
      parcel: 5000,
      limit: 20,
      duration: 480,
      cities,
      routes: cities.flatMap((a) =>
        cities
          .filter((b) => b !== a)
          .map((b) => ({
            from: a.name,
            to: b.name,
            active: true,
            seat: null,
            parcel: null,
            duration: null,
            limit: null,
          })),
      ),
    }
  }
  function active(config) {
    const names = new Set(config.cities.filter((c) => c.active).map((c) => c.name))
    return config.routes.filter((r) => r.active && names.has(r.from) && names.has(r.to))
  }
  function route(config, trip) {
    return active(config).find((r) => r.from === trip?.from && r.to === trip?.to)
  }
  function pair(config, from, to) {
    const routes = active(config)
    const r =
      routes.find((x) => x.from === from && x.to === to) || routes.find((x) => x.from === from) || routes[0]
    return { from: r?.from || '', to: r?.to || '' }
  }
  function prices(config, trip) {
    const r = route(config, trip)
    return {
      seat: r?.seat ?? config.seat,
      duration: r?.duration ?? config.duration,
      parcel: r?.parcel ?? config.parcel,
      limit: r?.limit ?? config.limit,
    }
  }
  function options(config, from) {
    return [
      ...new Set(
        active(config)
          .filter((r) => !from || r.from === from)
          .map((r) => (from ? r.to : r.from)),
      ),
    ]
  }
  function area(config, name, kind) {
    const c = config.cities.find((v) => v.name === name)
    return [c?.[kind], c?.radius ? c.radius + ' km' : ''].filter(Boolean).join(' · ')
  }
  function inside(c, point) {
    if (!point || !c?.radius) return true
    const rad = Math.PI / 180
    const h =
      Math.sin(((point.lat - c.lat) * rad) / 2) ** 2 +
      Math.cos(c.lat * rad) * Math.cos(point.lat * rad) * Math.sin(((point.lng - c.lng) * rad) / 2) ** 2
    return 12742 * Math.asin(Math.sqrt(Math.min(1, h))) <= c.radius
  }
  const picture = (name) => (['Yangon', 'Mandalay', 'Bagan'].includes(name) ? name : 'journey')
  return { defaults, active, route, pair, prices, options, area, inside, picture }
})()
if (typeof module !== 'undefined') module.exports = Business
