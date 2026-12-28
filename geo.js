// Shared viewer. GPS updates only move the marker, preserving map zoom and pan.
const Geo = (() => {
  let root,
    map,
    marker,
    circle,
    fix,
    poll,
    timer,
    controller,
    fit = true,
    down = false,
    received = 0
  const t = (en, my) => (document.documentElement.lang === 'my' ? my : en)
  const label = (key) =>
    ({
      waiting: t('Waiting for GPS', 'GPS တည်နေရာ စောင့်နေသည်'),
      off: t('Location sharing paused', 'တည်နေရာ မျှဝေမှု ပိတ်ထားသည်'),
      ended: t('Tracking ended', 'တည်နေရာမျှဝေမှု ပြီးဆုံးပါပြီ'),
      offline: t('Reconnecting…', 'ပြန်လည်ချိတ်ဆက်နေသည်'),
      stale: t('Last known location', 'နောက်ဆုံးရရှိသည့် တည်နေရာ'),
      live: t('Live GPS', 'လက်ရှိတည်နေရာ'),
      denied: t(
        'Allow location in your browser settings, then retry.',
        'Browser ထဲတွင် တည်နေရာခွင့်ပြုပြီး ထပ်စမ်းပါ။',
      ),
      insecure: t('Open this page over HTTPS to enable GPS.', 'GPS သုံးရန် HTTPS ဖြင့် ဖွင့်ပါ။'),
      unavailable: t('GPS unavailable. Check device location.', 'ဖုန်း၏ GPS ကို စစ်ပါ။'),
      timeout: t('No GPS signal yet. Retrying…', 'GPS မရသေးပါ။ ထပ်မံချိတ်ဆက်နေသည်။'),
      resume: t('Start sharing on this device', 'ဤစက်မှ တည်နေရာမျှဝေရန်'),
    })[key] || key
  const el = (s) => root?.querySelector(s)
  function panel() {
    return (
      '<section class="geo" aria-label="Driver GPS"><div class="geo-canvas" hidden></div><div class="geo-empty"><span class="geo-symbol"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/></svg></span><b></b></div>' +
      '<button class="geo-follow" type="button" hidden>' +
      t('Recenter', 'အလယ်သို့') +
      '</button><div class="geo-foot"><div><strong role="status"></strong><small></small></div><a hidden rel="noopener noreferrer" target="_blank">' +
      t('Open map ↗', 'မြေပုံဖွင့်ရန် ↗') +
      '</a></div></section>'
    )
  }
  function destroyMap() {
    map?.remove()
    map = marker = circle = null
    if (root) {
      el('.geo-canvas').hidden = true
      el('.geo-empty').hidden = false
      el('.geo-follow').hidden = true
    }
  }
  function close() {
    controller?.abort()
    clearInterval(poll)
    clearInterval(timer)
    destroyMap()
    root = null
    fix = null
    fit = true
    down = false
  }
  function center() {
    if (!map || !fix?.state || fix.state !== 'live') return
    fit = true
    map.panTo([fix.lat, fix.lng], { animate: false })
    el('.geo-follow').hidden = true
  }
  function plot() {
    const p = [fix.lat, fix.lng],
      node = el('.geo-canvas')
    if (!map) {
      node.hidden = false
      el('.geo-empty').hidden = true
      map = L.map(node, { attributionControl: true, zoomControl: true, scrollWheelZoom: false }).setView(
        p,
        16,
      )
      map.attributionControl.setPrefix(false)
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        referrerPolicy: 'strict-origin',
      })
      let loaded = false
      tiles.on('tileerror', () => {
        if (!loaded) node.classList.add('tile-error')
      })
      tiles.on('tileload', () => {
        loaded = true
        node.classList.remove('tile-error')
      })
      tiles.addTo(map)
      map.on('dragstart', () => {
        fit = false
        el('.geo-follow').hidden = false
      })
      circle = L.circle(p, {
        radius: Math.max(fix.accuracy, 1),
        color: '#02845c',
        weight: 1,
        opacity: 0.45,
        fillOpacity: 0.1,
      }).addTo(map)
      marker = L.marker(p, {
        title: t('Driver', 'ယာဉ်မောင်း'),
        icon: L.divIcon({
          className: 'gps-car',
          iconSize: [38, 38],
          html: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m4 10 2-6h12l2 6M3 17v3m18-3v3M4 10h16a2 2 0 0 1 2 2v5H2v-5a2 2 0 0 1 2-2ZM6 14h1m10 0h1"/></svg>',
        }),
      }).addTo(map)
    } else {
      marker.setLatLng(p)
      circle.setLatLng(p).setRadius(Math.max(1, fix.accuracy))
      if (fit) center()
    }
  }
  function draw() {
    if (!root) return
    const age = fix?.state === 'live' ? Date.now() - received + fix.age : 0
    if (age >= 90000) {
      fix = { state: 'waiting' }
      destroyMap()
    }
    const has = fix?.state === 'live'
    const status = down ? 'offline' : has && age >= 30000 ? 'stale' : fix?.state || 'waiting'
    root.dataset.status = status
    const title = label(status)
    if (el('strong').textContent !== title) el('strong').textContent = title
    el('.geo-empty b').textContent = title
    const a = el('.geo-foot a')
    a.hidden = !has
    if (!has) {
      a.removeAttribute('href')
      el('small').textContent = ''
      el('.geo-foot').hidden = true
      return
    }
    el('.geo-foot').hidden = false
    a.href =
      'https://www.openstreetmap.org/?mlat=' +
      fix.lat +
      '&mlon=' +
      fix.lng +
      '#map=17/' +
      fix.lat +
      '/' +
      fix.lng
    const ageText = t(Math.floor(age / 1000) + 's ago', Math.floor(age / 1000) + ' စက္ကန့်အကြာ')
    el('small').textContent =
      ageText +
      ' · ±' +
      Math.ceil(fix.accuracy) +
      ' m · ' +
      fix.lat.toFixed(5) +
      ', ' +
      fix.lng.toFixed(5)
  }
  function update(data) {
    if (!root) return
    down = data.state === 'offline'
    if (down && fix?.state === 'live') return draw()
    fix = data
    received = Date.now()
    if (data.state === 'live') plot()
    else if (map) destroyMap()
    draw()
  }
  async function read(query) {
    if (controller || document.hidden) return
    const request = (controller = new AbortController())
    const abort = setTimeout(() => request.abort(), 8500)
    try {
      const response = await fetch('/api/location?' + new URLSearchParams(query), {
        signal: request.signal,
        cache: 'no-store',
      })
      const data = response.ok
        ? await response.json()
        : { state: [403, 410].includes(response.status) ? 'ended' : 'offline' }
      if (controller === request) update(data)
    } catch {
      if (controller === request) update({ state: 'offline' })
    } finally {
      clearTimeout(abort)
      if (controller === request) controller = null
    }
  }
  function mount(query) {
    close()
    controller = null
    root = document.querySelector('.geo')
    if (!root) return
    el('.geo-follow').onclick = center
    draw()
    timer = setInterval(draw, 1000)
    if (query) {
      read(query)
      poll = setInterval(() => read(query), 3000)
    }
  }
  return { panel, mount, update, close, label }
})()
