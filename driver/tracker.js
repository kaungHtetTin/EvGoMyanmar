// Start only from the driver's explicit consent action or a same-tab reload of that session.
const Tracker = (() => {
  const key = 'evgo.gps.session'
  let owner = null,
    permission = null,
    watch = null,
    pulse = null,
    delayed = null,
    flight = null
  let state = { state: 'off' },
    received = 0,
    latest = null,
    lastSend = 0,
    generation = 0,
    lastSignal = 0
  function remember(v) {
    try {
      if (v) sessionStorage.setItem(key, JSON.stringify(v))
      else sessionStorage.removeItem(key)
    } catch {}
  }
  function restore() {
    try {
      return JSON.parse(sessionStorage.getItem(key))
    } catch {
      return null
    }
  }
  function display() {
    if (!document.querySelector('.driverGPS')) return
    const age = state.state === 'live' ? state.age + Date.now() - received : 0
    Geo.update({ ...state, age })
    const control = document.querySelector('[data-act="gps"]')
    if (control) control.textContent = owner ? t('Pause GPS', 'GPS ပိတ်ရန်') : t('Share GPS', 'GPS မျှဝေရန်')
    const help = document.querySelector('[data-gps-help]')
    if (help) {
      const retry = ['unavailable', 'denied', 'timeout', 'offline', 'insecure'].includes(state.state)
      help.hidden = !retry
      if (retry) help.textContent = t('Retry GPS', 'GPS ပြန်စမ်းရန်')
    }
  }
  function status(v) {
    state = v
    received = Date.now()
    display()
  }
  function stop(reason = 'off', forget = true) {
    generation++
    if (watch !== null) navigator.geolocation?.clearWatch(watch)
    if (permission) permission.onchange = null
    permission = null
    clearInterval(pulse)
    clearTimeout(delayed)
    flight?.abort()
    owner = watch = flight = pulse = delayed = latest = null
    lastSend = lastSignal = 0
    if (forget) remember(null)
    status({ state: reason })
  }
  async function flush() {
    delayed = null
    if (!owner || flight || !latest) return
    const point = latest
    latest = null
    const age = Math.max(0, Date.now() - point.timestamp)
    if (age > 30000) return
    const request = (flight = new AbortController())
    const timeout = setTimeout(() => request.abort(), 9000)
    lastSend = Date.now()
    owner.sequence = Math.max(lastSend, owner.sequence + 1)
    remember(owner)
    try {
      const r = await fetch('/api/location', {
        method: 'POST',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json', 'X-EVGO-Session': owner.session },
        body: JSON.stringify({
          trip: owner.trip,
          driver: owner.driver,
          sequence: owner.sequence,
          lat: point.coords.latitude,
          lng: point.coords.longitude,
          accuracy: point.coords.accuracy,
          age,
        }),
      })
      if (flight !== request) return
      if (r.status === 403) return stop('resume')
      if (!r.ok) throw Error('Location upload failed')
      status({
        state: 'live',
        lat: point.coords.latitude,
        lng: point.coords.longitude,
        accuracy: point.coords.accuracy,
        age: Math.max(0, Date.now() - point.timestamp),
      })
    } catch {
      if (flight === request) status({ state: 'offline' })
    } finally {
      clearTimeout(timeout)
      if (flight === request) {
        flight = null
        if (latest) queue()
      }
    }
  }
  function queue() {
    if (!flight && !delayed) delayed = setTimeout(flush, Math.max(0, lastSend + 3000 - Date.now()))
  }
  function revoke() {
    if (!owner) return
    const { session, driver, trip } = owner
    fetch('/api/location', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-EVGO-Session': session },
      body: JSON.stringify({ driver, trip, revoked: true }),
    }).catch(() => {})
  }
  function start(session) {
    stop()
    if (!window.isSecureContext) return status({ state: 'insecure' })
    if (!navigator.geolocation) return status({ state: 'unavailable' })
    owner = session
    remember(owner)
    const run = generation
    status({ state: 'waiting' })
    function fix(p) {
      if (generation !== run || Date.now() - p.timestamp > 30000) return
      lastSignal = Date.now()
      latest = p
      queue()
    }
    function fail(e) {
      if (generation !== run) return
      if (e.code === 1) {
        revoke()
        stop('denied')
        return
      }
      if (Date.now() - lastSignal > 15000) status({ state: e.code === 3 ? 'timeout' : 'unavailable' })
    }
    // A permission change may happen before the next geolocation callback.
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((result) => {
        if (run !== generation) return
        permission = result
        result.onchange = () => {
          if (result.state !== 'granted') fail({ code: 1 })
        }
      })
      .catch(() => {})
    const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    try {
      watch = navigator.geolocation.watchPosition(fix, fail, options)
      // A stationary phone may receive no watch callbacks. Ask for a new measurement, never replay an old one.
      pulse = setInterval(() => {
        if (Date.now() - lastSignal >= 14000) navigator.geolocation.getCurrentPosition(fix, fail, options)
      }, 16000)
    } catch {
      stop('unavailable')
    }
  }
  function sync() {
    const d = S.auth && S.verified && ongoing()
    const saved = owner || restore()
    if (!d || !d.gps || (saved && (+live.user !== saved.driver || saved.trip !== d.id))) {
      stop(d?.gps ? 'resume' : 'off')
      return
    }
    if (saved && !owner) start(saved)
    else if (!saved && state.state === 'off') status({ state: 'resume' })
    display()
  }
  function claim(d, result) {
    if (result?.session && active(d) && S.auth)
      start({ trip: d.id, driver: +live.user, session: result.session, sequence: 0 })
  }
  function toggle(force = false) {
    const d = D,
      enabled = force || !owner
    if (!enabled) revoke()
    stop(enabled ? 'waiting' : 'off')
    live.send('gps', { trip: d.id, enabled }, (res) => {
      if (enabled) claim(d, res)
    })
  }
  window.addEventListener('pagehide', () => stop('off', false))
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) live.refresh().then(sync)
  })
  return { sync, claim, stop, revoke, toggle, display, sharing: () => !!owner }
})()
