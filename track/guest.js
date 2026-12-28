// Read-only link viewer. No application account, local profile or passenger manifest.
const $ = (id) => document.getElementById(id)
const token = location.hash.slice(1)
const live = { revision: 0 }
let guest = {},
  my = false,
  timer,
  fetching = false,
  lastUpdate = 0,
  ended = false
const t = (en, mm) => (my ? mm : en)
function render(force = false) {
  const s = guest.stage
  document.documentElement.lang = my ? 'my' : 'en'
  $('lang').textContent = t('မြန်မာ', 'EN')
  $('eyebrow').textContent = t('LIVE TRACKING', 'ကားတည်နေရာ')
  $('title').textContent =
    t(
      [
        'Link unavailable',
        'Waiting for pickup',
        'Driver is on the way',
        'Driver has arrived',
        'On board',
        'Trip in progress',
        'Tracking ended',
      ],
      [
        'လင့်ခ် အသုံးပြု၍မရပါ',
        'ကားစထွက်ရန် စောင့်နေသည်',
        'ကားလာနေပါပြီ',
        'ကားရောက်ပါပြီ',
        'ကားပေါ်ရောက်ပြီ',
        'ခရီးစတင်ပါပြီ',
        'တည်နေရာမျှဝေမှု ပြီးဆုံးပါပြီ',
      ],
    )[s] || t('Connecting…', 'ချိတ်ဆက်နေသည်')
  const show = s >= 1 && s <= 5
  $('details').hidden = !show
  $('route').textContent = show ? guest.from + ' → ' + guest.to : ''
  $('when').textContent = show ? [guest.date, guest.time, guest.model, guest.plate].join(' · ') : ''
  $('note').textContent = show
    ? t(
        'Keep this link private. Tracking ends at your drop-off.',
        'ဤလင့်ခ်ကို သီးသန့်သိမ်းပါ။ သင်ဆင်းသည့်အခါ တည်နေရာမျှဝေမှု ပြီးဆုံးပါမည်။',
      )
    : ''
  if (s >= 2 && s <= 5) {
    if (force || !$('map').childElementCount) {
      $('map').innerHTML = Geo.panel()
      Geo.mount()
    }
    const loc = guest.location
    Geo.update(
      loc.state === 'live' ? { ...loc, age: Math.max(0, Date.now() - lastUpdate) + loc.age } : loc,
    )
  } else {
    Geo.close()
    $('map').replaceChildren()
  }
}
async function refresh() {
  if (fetching || ended) return
  fetching = true
  try {
    const reply = await fetch('/api/track', {
      cache: 'no-store',
      headers: { 'X-EVGO-Link': token },
      signal: AbortSignal.timeout(9000),
    })
    if (!reply.ok && ![403, 404, 410].includes(reply.status)) throw Error('Offline')
    guest = reply.ok ? await reply.json() : { stage: 0 }
    lastUpdate = Date.now()
    live.revision++
    render()
    if ([0, 6].includes(guest.stage)) {
      ended = true
      clearInterval(timer)
    }
  } catch {
    Geo.update({ state: 'offline' })
    $('title').textContent = t('Reconnecting…', 'ပြန်လည်ချိတ်ဆက်နေသည်')
  } finally {
    fetching = false
  }
}
$('lang').onclick = () => {
  my = !my
  render(true)
  refresh()
}
window.addEventListener('hashchange', () => location.reload())
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh()
})
timer = setInterval(() => {
  if (!document.hidden) refresh()
}, 3000)
refresh()
