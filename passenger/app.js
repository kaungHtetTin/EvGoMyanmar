const $ = (s) => document.querySelector(s),
  dlg = $('dialog'),
  app = $('#app')
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const fmt = (n) => n.toLocaleString('en-US'),
  money = (n) => fmt(n) + ' MMK'
const t = (en, my) => (S.my ? my : en)
const business = () => live.model?.business || Business.defaults()
const carList = []
const day = (offset = 0) => Schedule.day(offset, live.now())
const date = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', month: 'short', day: 'numeric' })
const blank = () => ({
  ...Business.pair(business()),
  date: day(1),
  count: 1,
  car: 0,
  seats: [],
  riders: {},
  promo: 0,
  parcels: 0,
})
const rider = () => ({
  name: '',
  phone: '',
  pickup: '',
  drop: '',
  note: '',
  pickupPin: null,
  dropPin: null,
})
const key = 'evgo.connected.passenger'
localStorage.removeItem(key)
let S = {
  my: localStorage.getItem('evgo.lang') === 'my',
  auth: true,
  user: { name: '', phone: '', email: '', photo: '', emergency: '' },
  d: blank(),
  trips: [],
  requests: [],
}
let D = S.d,
  B = {},
  view = 'home',
  idx = 0,
  tab = 0,
  period = 0,
  stars = 0,
  method = 0,
  amount = 0,
  proof = '',
  timer,
  edit = null
function save() {
  localStorage.setItem('evgo.lang', S.my ? 'my' : 'en')
}
function ic(k, size = 19, fill = 'none') {
  return (
    '<svg aria-hidden="true" class="icon" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="' +
    fill +
    '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    (icons[k] || '') +
    '</svg>'
  )
}
function btn(action, label, cl = 'btn full', hint = '', disabled = false) {
  return (
    '<button type="button" data-act="' +
    action +
    '" class="' +
    cl +
    '" ' +
    (hint ? 'aria-label="' + hint + '" title="' + hint + '"' : '') +
    (disabled ? ' disabled' : '') +
    '>' +
    label +
    '</button>'
  )
}
const ib = (a, k, l, cl = '') => btn(a, ic(k), 'iconbtn ' + cl, l)
const link = (a, l) => btn(a, l, 'link')
const card = (s, cl = '') => '<section class="card stack ' + cl + '">' + s + '</section>'
const row = (a, b, cl = '') => '<div class="between ' + cl + '">' + a + b + '</div>'
const line = (a, b) => '<div class="line"><span class="muted">' + a + '</span><b>' + b + '</b></div>'
const tag = (v, cl = '') => '<span class="tag ' + cl + '">' + v + '</span>'
const rule = '<div class="rule"></div>'
const feature = (icon, title, sub) =>
  '<div class="feature"><span class="tile">' +
  ic(icon, 20) +
  '</span><div><b>' +
  title +
  '</b>' +
  (sub ? '<small>' + sub + '</small>' : '') +
  '</div></div>'
const entry = (a, k, l) =>
  btn(a, '<span class="row">' + ic(k) + l + '</span>' + ic('chevron-right', 16), 'entry')
const route = (d) => '<div class="route">' + esc(d.from) + ic('arrow-right', 17) + esc(d.to) + '</div>'
const sub = (d) => date(d.date) + ' &nbsp; · &nbsp; ' + carList[d.car].time
const plate = (d) => '<span class="plate">' + carList[d.car].plate + '</span>'
const price = (d, id) => d.prices?.[id] ?? carList[d.car].prices[id]
const parcelRates = (d) => Business.prices(business(), d)
const total = (d) =>
  d.seats.reduce((n, id) => n + price(d, id), 0) + (d.extra ?? d.parcels * parcelRates(d).parcel) - d.promo
const balance = (d) => total(d) - d.paid - d.cash
const payment = (d) =>
  d.seats.length && d.seats.every((id) => d.riders[id]?.state === 'absent')
    ? t('No-show', 'မလာပါ')
    : balance(d) <= 0
      ? t('Paid', 'ချေပြီး')
      : d.paid + d.cash
        ? t('Partially paid', 'တစ်စိတ်တစ်ပိုင်းချေပြီး')
        : t('Unpaid', 'မချေရသေး')
const status = (d) =>
  d.stage < 0
    ? t('Rejected', 'ငြင်းပယ်ပြီး')
    : d.stage === 0
      ? t('Pending', 'စောင့်ဆိုင်းဆဲ')
      : d.stage === 6
        ? t('Completed', 'ပြီးဆုံး')
        : d.stage > 3
          ? t('On trip', 'ခရီးစဉ်တွင်')
          : t('Confirmed', 'အတည်ပြုပြီး')
const badge = (d) => tag(status(d), d.stage < 0 ? 'neutral' : !d.stage ? 'wait' : '')
const field = (name, label, value = '', attr = '') =>
  '<label>' +
  label +
  '<input id="' +
  name +
  '" name="' +
  name +
  '" value="' +
  esc(value) +
  '" maxlength="110" ' +
  attr +
  '></label>'
const page = (title, back, body, right = '', step = 0) =>
  '<main class="page"><div class="pagehead">' +
  ib(back, 'arrow-left', t('Back', 'နောက်သို့')) +
  '<h1>' +
  title +
  '</h1><div>' +
  right +
  '</div></div><div class="stack">' +
  (step
    ? '<div class="steps">' +
      [1, 2, 3, 4].map((i) => '<i class="' + (step >= i ? 'done' : '') + '"></i>').join('') +
      '</div>'
    : '') +
  body +
  '</div></main>'
const sticky = (body) => '<div class="sticky">' + body + '</div>'

const seg = (a, items, n) =>
  '<div class="segments">' +
  items.map((v, i) => btn(a + ':' + i, v, n === i ? 'chosen' : '')).join('') +
  '</div>'
const region = (title, action, body) =>
  '<div>' + row('<h2>' + title + '</h2>', action, 'sectionName') + body + '</div>'
function toast(s) {
  clearTimeout(timer)
  $('#toast').textContent = s
  timer = setTimeout(() => ($('#toast').textContent = ''), 2900)
}
function popup(title, s) {
  dlg.innerHTML =
    '<div class="dialogbody stack">' +
    row('<h2>' + title + '</h2>', ib('close', 'x', t('Close', 'ပိတ်ရန်'))) +
    s +
    '</div>'
  dlg.showModal()
}
function nav(mobile = false) {
  const list = [
    ['home', 'house', t('Home', 'ပင်မ')],
    ['trips', 'ticket', t('My trips', 'ခရီးစဉ်')],
    ['support', 'headphones', t('Support', 'အကူအညီ')],
    ['profile', 'user-round', t('Profile', 'အကောင့်')],
  ]
  const active = [
    'ticket',
    'pay',
    'receipt',
    'track',
    'reviewTrip',
    'pending',
    'booking',
    'share',
    'editTrip',
  ].includes(view)
    ? 'trips'
    : ['results', 'seats', 'riders', 'review'].includes(view)
      ? 'home'
      : view
  return (
    '<nav class="' +
    (mobile ? 'mobileNav' : '') +
    '">' +
    list
      .slice(0, mobile ? 4 : 3)
      .map(([a, k, l]) => btn(a, ic(k, mobile ? 21 : 18) + l, active === a ? 'active' : ''))
      .join('') +
    '</nav>'
  )
}
function header() {
  const tools =
    btn('lang', ic('globe', 16) + (S.my ? 'မြန်မာ' : 'EN'), 'lang', 'English / မြန်မာ') +
    (!S.auth
      ? ''
      : btn('alerts', ic('bell', 20) + Inbox.badge(), 'iconbtn', t('Notifications', 'အသိပေးချက်')) +
        btn(
          'profile',
          S.user.photo
            ? '<img src="' + S.user.photo + '" alt="">'
            : esc(S.user.name.slice(0, 1).toUpperCase()),
          'user desktop',
          t('Profile', 'အကောင့်'),
        ))
  return (
    '<header class="bar"><div class="shell between">' +
    btn('home', live.logo(), '') +
    (!S.auth ? '' : nav()) +
    '<div class="row">' +
    tools +
    '</div></div></header>'
  )
}
function tripCard(d) {
  let active = d.stage >= 2 && d.stage < 6
  return btn(
    'open:' + d.id,
    row(route(d), badge(d)) +
      '<small class="small">' +
      sub(d) +
      '</small><div class="tags">' +
      tag(ic('armchair', 14) + d.seats.join(', '), 'neutral') +
      tag(carList[d.car].name, 'neutral') +
      '</div><div class="dash"></div>' +
      row(
        '<span class="row small">' + ic('car-front', 17) + carList[d.car].plate + '</span>',
        '<span class="row green">' +
          (active ? ic('navigation', 15) + t('Track ride', 'ကားကြည့်ရန်') : t('View details', 'အသေးစိတ်')) +
          ic('chevron-right', 15) +
          '</span>',
      ),
    'card full ticket',
  )
}
function home() {
  const next = S.trips.find((d) => d.stage >= 0 && d.stage < 6)
  const pick = (a, i, l, v) =>
    btn(a, ic(i, 21) + '<div><small>' + l + '</small><b>' + v + '</b></div>', 'pick')
  const places = [...new Set(Business.active(business()).map((r) => r.to))].slice(0, 6)
  const dest = places
    .map((v) =>
      btn(
        'popular:' + v,
        '<img src="assets/' +
          Business.picture(v) +
          '.png" alt="">' +
          ic('arrow-up-right', 25) +
          '<b>' +
          v +
          '</b>',
        'photo',
      ),
    )
    .join('')
  return (
    '<main class="shell"><section class="hero"><div><p>' +
    t('Hello, ', 'မင်္ဂလာပါ၊ ') +
    esc(S.user.name.split(' ')[0].slice(0, 16)) +
    '</p><h1>' +
    t('Where to?', 'ဘယ်သွားမလဲ') +
    '</h1></div></section><section class="search card"><div class="cityPair">' +
    pick('from', 'circle-dot', t('From', 'ထွက်ခွာရာ'), D.from || '—') +
    ib('swap', 'arrow-down-up', 'Swap cities', 'flip') +
    pick('to', 'map-pin', t('To', 'သွားမည့်နေရာ'), D.to || '—') +
    '</div><div class="pair">' +
    pick('date', 'calendar-days', t('Departure', 'ထွက်မည့်ရက်'), date(D.date)) +
    pick('count', 'users', t('Passengers', 'ခရီးသည်'), D.count + t(D.count === 1 ? ' seat' : ' seats', ' ခုံ')) +
    '</div>' +
    (D.from
      ? btn('search', ic('search') + t('Search trips', 'ခရီးစဉ်ရှာရန်'))
      : '<p>' + t('No routes open. Contact the office.', 'လမ်းကြောင်းမရှိသေးပါ။ ရုံးကို ဆက်သွယ်ပါ။') + '</p>') +
    '</section><div class="homeGrid">' +
    region(
      next ? t('Upcoming trip', 'လာမည့်ခရီးစဉ်') : t('Recent trip', 'နောက်ဆုံးခရီးစဉ်'),
      link('trips', t('View all', 'အားလုံးကြည့်ရန်') + ic('chevron-right', 15)),
      S.trips.length ? tripCard(next || S.trips[0]) : card(t('No bookings yet', 'လက်မှတ်မရှိသေးပါ')),
    ) +
    region(t('Destinations', 'ခရီးဆုံးမြို့များ'), '', '<div class="photoGrid">' + dest + '</div>') +
    '</div>' +
    '</main>'
  )
}
const availableTrip = (c) => Schedule.open(c, live.now()) && c.bookable !== false
const occupied = (d, i) => new Set(carList[i]?.locked || [])
function results() {
  const rides = carList
    .filter(Boolean)
    .filter((c) => availableTrip(c) && c.from === D.from && c.to === D.to && c.date === D.date)
    .sort((a, b) => a.time.localeCompare(b.time) || b.id - a.id)
    .map((c) => {
      const i = c.id
      if ((period === 1 && c.time >= '12:00') || (period === 2 && c.time < '12:00')) return ''
      const openFares = Object.keys(c.prices)
        .filter((id) => !c.locked.includes(id))
        .map((id) => c.prices[id])
      const left = openFares.length
      return card(
        row(
          '<div class="row">' + ic('clock-3') + '<h2>' + c.time + '</h2></div>',
          tag(left + t(' left', ' ခုံကျန်'), left < D.count ? 'wait' : ''),
        ) +
          '<small>' +
          t('Arrival', 'ရောက်ချိန်') +
          ' · ' +
          Schedule.arrival(c) +
          ' MMT</small>' +
          row(
            feature('car-front', c.name + ' · ' + c.color, c.plate + ' · ' + tripCode(c.id)),
            '<b class="row"><span class="star">' +
              ic('star', 15, 'currentColor') +
              '</span>' +
              c.rating +
              '</b>',
          ) +
          rule +
          row(
            '<div><small>' +
              t('Starting fare', 'တစ်ခုံလျှင်') +
              '</small><h3>' +
              (left ? money(Math.min(...openFares)) : t('Sold out', 'ခုံပြည့်')) +
              '</h3></div>',
            btn(
              'ride:' + i,
              left < D.count
                ? t('Not enough seats', 'ခုံမလုံလောက်ပါ')
                : t('Select seats', 'ခုံရွေးရန်') + ic('arrow-right', 16),
              'btn',
              '',
              left < D.count,
            ),
          ),
        'result',
      )
    })
    .join('')
  return page(
    t('Available trips', 'ရနိုင်သောခရီးစဉ်များ'),
    'home',
    card(
      row(
        '<div>' +
          route(D) +
          '<small>' +
          date(D.date) +
          ' · ' +
          D.count +
          t(D.count === 1 ? ' passenger' : ' passengers', ' ဦး') +
          '</small></div>',
        ib('home', 'pencil', 'Edit search'),
      ),
    ) +
      seg('period', [t('All', 'အားလုံး'), t('Morning', 'မနက်'), t('Afternoon', 'နေ့လယ်')], period) +
      (rides ||
        card(
          '<b>' +
            t('No matching trips', 'ကိုက်ညီသော ခရီးစဉ် မရှိပါ') +
            '</b>' +
            t('Try another date or choose a published departure.', 'အခြားရက် ရွေးပါ။') +
            '<a class="btn secondary" href="/connect/">Available departures ↗</a>',
        )),
    '',
    1,
  )
}
function seats() {
  const taken = occupied(D, D.car)
  function chair(id) {
    const locked = taken.has(id),
      sel = D.seats.includes(id)
    return (
      '<div class="chair">' +
      btn(
        'seat:' + id,
        locked ? ic('lock-keyhole', 15) : id,
        'seat ' + (locked ? 'taken' : sel ? 'selected' : ''),
        id,
        locked,
      ).replace('<button', '<button aria-pressed="' + sel + '"') +
      fmt(price(D, id)) +
      '</div>'
    )
  }
  const legend =
    '<div class="legend center">' +
    [t('Available', 'လွတ်'), t('Selected', 'ရွေးထား'), t('Booked', 'ရောင်းပြီး')]
      .map((v, i) => '<span class="row"><i class="' + ['', 'selected', 'taken'][i] + '"></i>' + v + '</span>')
      .join('') +
    '</div>'
  const cabin =
    '<div class="cabin"><div class="wind"></div><div class="seatrow"><div class="chair"><svg width="40" height="47" viewBox="0 0 40 40" fill="none" stroke="#798695" stroke-width="3"><circle cx="20" cy="20" r="16"/><path d="M5 16Q20 11 35 16M5 17Q18 19 18 36M35 17Q22 19 22 36"/><circle cx="20" cy="20" r="2"/></svg>' +
    t('Driver', 'ယာဉ်မောင်း') +
    '</div>' +
    chair('A1') +
    '</div>' +
    seatRows(carList[D.car].vehicle.rows, chair) +
    '</div>'
  return page(
    t('Select seats', 'ထိုင်ခုံရွေးပါ'),
    edit ? 'booking' : 'results',
    card(
      row(route(D), plate(D)) +
        '<div class="small">' +
        sub(D) +
        ' · ' +
        carList[D.car].name +
        ' · ' +
        tripCode(D.car) +
        '</div>' +
        row(
          t('Passengers', 'ခရီးသည်'),
          link('count', D.count + ' ' + t('seat(s)', 'ခုံ') + ' ' + ic('pencil', 14)),
        ),
    ) +
      legend +
      cabin +
      '<div class="center small">' +
      ic('info', 15) +
      t('Prices in MMK · Select ', 'ကျပ်ငွေ · ') +
      D.count +
      t(D.count === 1 ? ' seat' : ' seats', ' ခုံ ရွေးပါ') +
      '</div>' +
      sticky(
        row(
          '<div><small>' +
            t('Selected', 'ရွေးထား') +
            ' · ' +
            (D.seats.join(', ') || '—') +
            '</small><h3>' +
            money(total(D)) +
            '</h3></div>',
          btn('riders', t('Continue', 'ဆက်ရန်') + ic('arrow-right', 17), 'btn', '', D.seats.length !== D.count),
        ),
      ),
    '',
    2,
  )
}
const current = () => D.riders[D.seats[idx]]
const valid = (r) =>
  !!r &&
  r.name.trim() &&
  r.phone.replace(/\D/g, '').length >= 7 &&
  /^[+0-9 ()-]+$/.test(r.phone) &&
  r.pickup.trim() &&
  r.drop.trim()
function riders() {
  let r = current()
  const input = (k, l, attr = '') => field(k, l, r[k], 'data-bind="rider" ' + attr)
  const address = (k, title, city) =>
    '<div>' +
    input(k, title + ' · ' + city, 'required') +
    '<small>' +
    esc(Business.area(business(), city, k)) +
    '</small>' +
    link(
      'pin:' + k,
      ic('map-pin', 16) +
        (r[k + 'Pin'] ? t('Pin saved · Edit', 'တည်နေရာ ပြင်ရန်') : t('Set map pin', 'မြေပုံပေါ် မှတ်ရန်')),
    ) +
    '</div>'
  return page(
    t('Passenger details', 'ခရီးသည်အချက်အလက်'),
    'seats',
    '<div class="segment">' +
      D.seats
        .map((id, i) =>
          btn(
            'rider:' + i,
            id + (valid(D.riders[id]) ? ic('check', 14) : ''),
            idx === i ? 'on' : valid(D.riders[id]) ? 'ready' : '',
          ),
        )
        .join('') +
      '</div>' +
      card(
        row('<h3>' + t('Seat ', 'ထိုင်ခုံ ') + D.seats[idx] + '</h3>', '') +
          input('name', t('Passenger name', 'ခရီးသည်အမည်'), 'required') +
          input('phone', t('Phone number', 'ဖုန်းနံပါတ်'), 'required type="tel"') +
          link('mine', ic('user-round', 16) + t('Use my profile', 'ကိုယ်ပိုင်အချက်အလက်သုံးရန်')),
      ) +
      card(
        (idx
          ? link('copyplaces', ic('copy', 16) + t('Copy first passenger’s stops', 'ပထမလူ၏လိပ်စာများ ကူးရန်'))
          : '') +
          address('pickup', t('Pickup address', 'လာကြိုရန်'), D.from) +
          address('drop', t('Drop-off address', 'ဆင်းရန်'), D.to) +
          input('note', t('Note (optional)', 'မှတ်ချက် (ရှိပါက)')),
      ) +
      sticky(
        btn(
          'nextRider',
          (idx === D.seats.length - 1
            ? t('Review booking', 'စာရင်းပြန်စစ်ရန်')
            : t('Next passenger', 'နောက်ခရီးသည်')) + ic('arrow-right', 17),
        ),
      ),
    '',
    3,
  )
}
function riderList(d) {
  return d.seats
    .map((id) => {
      const r = d.riders[id]
      return (
        '<div class="rows">' +
        row('<b>' + esc(r.name) + ' · ' + id + '</b>', '<span class="small">' + esc(r.phone) + '</span>') +
        '<div class="stack timeline small"><div>' +
        esc(r.pickup) +
        (r.pickupPin ? ' ' + ic('map-pin', 14) : '') +
        '</div><div>' +
        esc(r.drop) +
        (r.dropPin ? ' ' + ic('map-pin', 14) : '') +
        '</div></div>' +
        (r.note ? '<small>' + esc(r.note) + '</small>' : '') +
        '</div>'
      )
    })
    .join(rule)
}
function fares(d, detail = false) {
  return (
    '<div class="rows">' +
    d.seats
      .map((id) =>
        line(
          t('Seat ', 'ထိုင်ခုံ ') + id,
          d.riders?.[id]?.state === 'absent' ? t('No-show · 0', 'မလာပါ · 0') : fmt(price(d, id)),
        ),
      )
      .join('') +
    (d.extra || d.parcels
      ? line(t('Parcel fee', 'ပါဆယ်ခ'), fmt(d.extra ?? d.parcels * parcelRates(d).parcel))
      : '') +
    (d.promo
      ? line(esc(d.promoCode || 'Promo') + ' · ' + t('Discount', 'လျှော့စျေး'), '− ' + fmt(d.promo))
      : '') +
    rule +
    line(t('Total fare', 'စုစုပေါင်း'), money(total(d))) +
    (detail
      ? line(t('Office received', 'ရုံးလက်ခံငွေ'), fmt(d.paid)) +
        (d.transfers || [])
          .map(([bank, n]) => line('<small>' + esc(bank) + ' ✓</small>', '<small>' + fmt(n) + '</small>'))
          .join('') +
        line(t('Driver cash', 'ယာဉ်မောင်းလက်ခံငွေ'), fmt(d.cash)) +
        line(t('Remaining', 'ကျန်ငွေ'), money(balance(d)))
      : '') +
    '</div>'
  )
}
const stepper = (a, n, min, max) =>
  '<div class="stepper">' +
  btn(a + ':-1', ic('minus', 16), 'iconbtn', 'Decrease', n <= min) +
  '<b>' +
  n +
  '</b>' +
  btn(a + ':1', ic('plus', 16), 'iconbtn', 'Increase', n >= max) +
  '</div>'
function review() {
  return page(
    t('Review booking', 'စာရင်းပြန်စစ်ရန်'),
    'riders',
    card(
      row(route(D), ib('seats', 'pencil', 'Edit seats')) +
        '<div class="small">' +
        sub(D) +
        ' · ' +
        carList[D.car].name +
        '</div>' +
        rule +
        riderList(D),
    ) +
      (!edit
        ? card(
            row(
              '<div><b>' +
                t('Parcels', 'ပါဆယ်') +
                '</b><small>' +
                money(parcelRates(D).parcel) +
                ' ' +
                t('each', 'တစ်ထုပ်') +
                '</small></div>',
              parcelRates(D).limit
                ? stepper('parcel', D.parcels, 0, parcelRates(D).limit)
                : t('Unavailable', 'လက်မခံပါ'),
            ) +
              rule +
              entry(
                'promo',
                'ticket-percent',
                D.promo ? esc(D.promoCode) + ' · −' + money(D.promo) : t('Add promo code', 'လျှော့စျေးကုဒ်'),
              ),
          )
        : '') +
      card('<h3>' + t('Fare breakdown', 'စျေးနှုန်းအသေးစိတ်') + '</h3>' + fares(D)) +
      '<p class="small">' +
      t(
        'No advance payment required. The office reviews your request. Contact the office to cancel.',
        'ကြိုချေရန် မလိုပါ။ ရုံးမှ အတည်ပြုပါမည်။ ပယ်ဖျက်ရန် ရုံးကို ဆက်သွယ်ပါ။',
      ) +
      '</p>' +
      link('rules', t('Rules & cancellation policy', 'စည်းမျဉ်းနှင့် ပယ်ဖျက်မှုမူဝါဒ')) +
      sticky(
        btn(
          'submit',
          edit
            ? t('Save changes', 'ပြင်ဆင်ချက် သိမ်းရန်')
            : t(D.count === 1 ? 'Book seat' : 'Book seats', 'လက်မှတ်မှာရန်') + ' · ' + money(total(D)),
        ),
      ),
    '',
    4,
  )
}
function holdNotice() {
  return B.onHold
    ? card(
        '<b>' +
          t('Trip on hold', 'ခရီးစဉ် ခေတ္တရပ်ထားသည်') +
          '</b><br>' +
          t('Your seats and payments are saved. Contact Office.', 'ခုံနှင့်ပေးပြီးငွေများ ထိန်းထားပါသည်။ ရုံးကို ဆက်သွယ်ပါ။') +
          link('contact', t('Contact office', 'ရုံးကိုဆက်သွယ်ရန်')),
      )
    : ''
}
function pending() {
  return page(
    t('Booking request', 'လက်မှတ်တောင်းဆိုမှု'),
    'trips',
    card(
      '<div class="success waiting">' +
        ic('clock-3', 30) +
        '</div><div class="centertext"><h2>' +
        t('Waiting for office approval', 'ရုံးအတည်ပြုရန် စောင့်နေပါသည်') +
        '</h2><small>BK-' +
        B.id +
        '</small></div>' +
        rule +
        route(B) +
        '<small>' +
        sub(B) +
        ' · ' +
        B.seats.join(', ') +
        '</small>' +
        line(t('Trip', 'ခရီးစဉ်'), tripCode(B.trip)) +
        line(t('Payment', 'ငွေပေးချေမှု'), payment(B)) +
        line(t('Total', 'စုစုပေါင်း'), money(total(B))),
    ) +
      '<div class="pale">' +
      t(
        'Your seats are on hold. Office approval is independent of payment.',
        'ထိုင်ခုံ သီးသန့်ထားပြီးပါပြီ။ ငွေမချေရသေးလည်း ရုံးမှ အတည်ပြုနိုင်ပါသည်။',
      ) +
      '</div>' +
      holdNotice() +
      (B.notice ? '<small class="warn">' + esc(B.notice) + '</small>' : '') +
      (B.proof
        ? proofControls()
        : !B.onHold && balance(B)
          ? btn('pay', t('Pay in advance', 'ကြိုတင်ငွေချေရန်'), 'btn secondary full')
          : '') +
      receiptButton() +
      link('contact', t('Contact office', 'ရုံးသို့ ဆက်သွယ်ရန်')),
  )
}
const stageNames = () =>
  t(
    [
      'Awaiting approval',
      'Booking confirmed',
      'Driver is on the way',
      'Driver has arrived',
      'On board',
      'Trip in progress',
      'Trip completed',
    ],
    ['စောင့်ဆိုင်းဆဲ', 'လက်မှတ်အတည်ပြုပြီး', 'ကားလာနေပါပြီ', 'ကားရောက်ပါပြီ', 'ကားပေါ်ရောက်ပြီ', 'ခရီးစတင်ပါပြီ', 'ခရီးပြီးဆုံးပါပြီ'],
  )
function driver(d) {
  return (
    row(
      '<div class="row g12"><span class="seatBadge">' +
        esc(carList[d.car].driver.name.slice(0, 1)) +
        '</span><div><h3>' +
        esc(carList[d.car].driver.name) +
        '</h3><small><span class="star">' +
        ic('star', 14, 'currentColor') +
        '</span> ' +
        carList[d.car].rating +
        ' · ' +
        esc(carList[d.car].driver.phone) +
        '</small></div></div>',
      telephone(carList[d.car].driver.phone, t('Call driver', 'ယာဉ်မောင်းခေါ်ရန်'), 'iconbtn'),
    ) +
    rule +
    row('<div><b>' + carList[d.car].name + '</b><small>' + carList[d.car].color + '</small></div>', plate(d))
  )
}
function booking() {
  const live = B.stage >= 2 && B.stage < 6,
    done = B.stage === 6,
    cancel = B.stage < 0
  return page(
    t('Booking details', 'လက်မှတ်အသေးစိတ်'),
    'trips',
    card(
      row(tag('BK-' + B.id + ' · ' + tripCode(B.trip), 'neutral'), badge(B)) +
        route(B) +
        '<div class="small">' +
        sub(B) +
        ' · ' +
        B.seats.join(', ') +
        '</div>' +
        (B.onHold
          ? holdNotice()
          : cancel
            ? '<h3>' +
              t('Booking cancelled', 'လက်မှတ်ပယ်ဖျက်ပြီး') +
              '</h3>' +
              btn('home', t('Search again', 'ပြန်ရှာရန်'))
            : done
              ? btn(
                  'reviewTrip',
                  B.stars ? t('View review', 'သုံးသပ်ချက်ကြည့်ရန်') : t('Rate your trip', 'အဆင့်သတ်မှတ်ရန်'),
                )
              : live
                ? btn('track', ic('navigation') + t('Track ride', 'ကားတည်နေရာကြည့်ရန်'))
                : '<div class="pale">' +
                  (balance(B)
                    ? B.cashPlan
                      ? t('Cash on board selected.', 'ယာဉ်မောင်းထံ ငွေသားဖြင့်ချေမည်။')
                      : t(
                          'Booking confirmed. Pay any amount now or pay the driver in cash.',
                          'လက်မှတ်အတည်ပြုပြီး။ စိတ်ကြိုက် ကြိုချေနိုင်သလို ယာဉ်မောင်းဆီတွင် ငွေသားချေနိုင်သည်။',
                        )
                    : t('Booking confirmed and paid in full.', 'အတည်ပြုပြီး ငွေအပြည့်ချေပြီးပါပြီ။')) +
                  '</div>') +
        (B.ticketNo && !B.onHold
          ? btn('ticket', ic('ticket') + t('View ticket', 'လက်မှတ်ကြည့်ရန်'), 'btn secondary full')
          : ''),
    ) +
      receiptButton() +
      (cancel && B.proof ? proofControls() : '') +
      (cancel && B.notice ? card(esc(B.notice)) : '') +
      (B.refundRows || [])
        .map((r) =>
          card(
            row(
              '<h3>' + t('Refund', 'ငွေပြန်အမ်းမှု') + ' · ' + esc(r.seat) + '</h3>',
              esc(r.cancelSource || ''),
            ) +
              line(t('Received', 'လက်ခံငွေ'), money(r.paid + r.cash)) +
              (r.noShowFee ? line(t('No-show deduction', 'ပျက်ကွက်ခ ဖြတ်ငွေ'), money(r.noShowFee)) : '') +
              line(t('Refund due', 'ပြန်အမ်းရန်'), money(r.refundTarget ?? r.paid + r.cash)) +
              line(t('Refunded', 'အမ်းပြီး'), money(r.refund || 0)) +
              line(
                t('Remaining refund', 'အမ်းရန်ကျန်'),
                money((r.refundTarget ?? r.paid + r.cash) - (r.refund || 0)),
              ),
          ),
        )
        .join('') +
      (live && !B.onHold ? mapView(B) : '') +
      (!cancel
        ? card(
            (B.notice ? '<small class="warn">' + esc(B.notice) + '</small>' : '') +
              row('<h3>' + t('Payment', 'ငွေပေးချေမှု') + '</h3>', tag(payment(B), balance(B) ? 'wait' : '')) +
              fares(B, true) +
              (B.needsReview
                ? telephone(B.support, t('Contact Office for payment review', 'ငွေစာရင်းစစ်ရန် ရုံးကိုဆက်သွယ်ပါ'))
                : '') +
              (B.proof
                ? proofControls()
                : !B.onHold && balance(B) && !B.needsReview
                  ? btn('pay', t('Make payment', 'ငွေချေရန်'))
                  : ''),
          )
        : '') +
      (!cancel && !B.onHold
        ? card(
            driver(B) +
              (done ? '' : link('share', ic('share-2', 16) + t('Share tracking link', 'တည်နေရာ မျှဝေရန်'))),
          )
        : '') +
      changeSummary(B) +
      (B.fareCredit
        ? card(
            line(t('Fare refund due', 'ကွာခြားငွေပြန်အမ်းရန်'), money(B.fareCredit.paid - B.fareCredit.refund)) +
              line(t('Refunded', 'အမ်းပြီး'), money(B.fareCredit.refund)),
          )
        : '') +
      card(row('<h3>' + t('Passengers', 'ခရီးသည်များ') + '</h3>', '') + riderList(B)) +
      (Business.route(business(), B)
        ? btn('bookAgain', t('Book again', 'လက်မှတ်ထပ်မှာရန်'), 'btn secondary')
        : '') +
      card(
        (!cancel && !done ? entry('sos', 'siren', t('Emergency SOS', 'အရေးပေါ် SOS')) : '') +
          entry('contact', 'headphones', t('Contact office', 'ရုံးကိုဆက်သွယ်ရန်')) +
          (done || cancel ? '' : entry('cancel', 'circle-x', t('Request cancellation', 'ပယ်ဖျက်ရန် ဆက်သွယ်မည်'))),
        'list',
      ),
  )
}
function proofControls() {
  return (
    '<div class="pale">' + t('Transfer under review', 'ရုံးမှ စစ်ဆေးနေသည်') + ' · ' + money(B.proof) + '</div>'
  )
}
let methods = ['Cash']
function pay() {
  if (B.stage === 6 && methods.length === 1)
    return page(
      t('Payment', 'ငွေပေးချေမှု'),
      'booking',
      card(
        t('Contact Office to pay the balance.', 'ကျန်ငွေပေးရန် ရုံးကို ဆက်သွယ်ပါ။') +
          telephone(live.model.support, t('Call office', 'ရုံးကို ဆက်သွယ်ရန်')),
      ),
    )
  if (!methods[method]) method = 0
  if (B.stage === 6 && !method) method = 1
  const cash = method === 0,
    bank = live.model.methods[method - 1]
  return page(
    t('Payment', 'ငွေပေးချေမှု'),
    B.stage ? 'booking' : 'pending',
    card(
      row('<h3>' + t('Remaining', 'ကျန်ငွေ') + '</h3>', '<h2>' + money(balance(B)) + '</h2>') +
        (B.stage === 6
          ? t('After-trip transfer', 'ခရီးပြီး ငွေလွှဲရန်')
          : seg('method', [t('Cash on board', 'ကားပေါ်တွင် ချေမည်'), t('Transfer', 'ငွေလွှဲမည်')], cash ? 0 : 1)),
    ) +
      (cash
        ? card(
            feature(
              'banknote',
              t('Pay the driver', 'ယာဉ်မောင်းထံ ငွေချေပါ'),
              t('The driver will record your cash on board.', 'ကားပေါ်တွင် ယာဉ်မောင်းက ငွေလက်ခံပါမည်။'),
            ),
          ) + btn('cashPlan', t('Continue with cash', 'ငွေသားဖြင့် ဆက်ရန်'))
        : card(
            '<h3>' +
              t('Office accounts', 'ရုံးငွေလက်ခံအကောင့်များ') +
              '</h3><div class="segment">' +
              methods
                .slice(1)
                .map((v, i) => btn('bank:' + (i + 1), esc(v), method === i + 1 ? 'on' : ''))
                .join('') +
              '</div>' +
              feature('landmark', esc(bank.account) + ' · ' + esc(bank.name), esc(bank.phone)) +
              (bank.qr ? '<img class="qrProof" alt="Payment QR" src="' + esc(bank.qr) + '">' : '') +
              field(
                'amount',
                (B.stage === 6 ? t('Payment amount', 'ပေးငွေ') : t('Advance amount', 'ကြိုချေငွေ')) + ' (MMK)',
                amount,
                'inputmode="numeric" type="number" min="1" max="' + balance(B) + '"',
              ) +
              row(
                '<small id="due">' +
                  t('Remaining balance', 'ကျန်ငွေ') +
                  ' · ' +
                  money(balance(B) - amount) +
                  '</small>',
                link('allpay', t('Pay full amount', 'အပြည့်ချေမည်')),
              ) +
              rule +
              '<label>' +
              t('Transfer screenshot', 'ငွေလွှဲပြေစာ') +
              '<input type="file" accept="image/jpeg,image/png,image/webp" id="proof"></label>' +
              (proof ? '<img class="qrProof" alt="Slip preview" src="' + proof + '">' : '') +
              '<small>JPG, PNG, WebP · 3 MB</small>' +
              btn('sendProof', t('Submit for verification', 'စစ်ဆေးရန် တင်မည်')),
          )),
  )
}
function receiptButton() {
  return B.receiptNo
    ? btn('receipt', ic('receipt') + t('View receipt', 'ပြေစာကြည့်ရန်'), 'btn full secondary')
    : ''
}
function paper(receipt = false) {
  const b = live.model.bookings.find((x) => x.id === B.id),
    d = carList[B.trip]
  if (!b || !(receipt ? b.receiptNo : b.ticketNo)) return B.stage === 0 ? pending() : booking()
  return page(
    receipt ? t('E-receipt', 'ပြေစာ') : t('Digital ticket', 'လက်မှတ်'),
    B.stage === 0 ? 'pending' : 'booking',
    travelDocument(b, d, d.vehicle, d.driver, live.model.slips, receipt) +
      '<div class="noPrint stack">' +
      btn('print', ic('printer') + t('Print / Save PDF', 'PDF သိမ်းရန်')) +
      (B.stage > 0 && B.stage < 6
        ? btn('share', ic('share-2') + t('Share tracking link', 'တည်နေရာ မျှဝေရန်'), 'btn full secondary')
        : '') +
      '</div>',
  )
}
function share() {
  return page(
    t('Share tracking', 'တည်နေရာ မျှဝေရန်'),
    'booking',
    card(
      '<p>' +
        t(
          'Choose a rider to share a guest map. No passenger details are included.',
          'ခရီးသည်တစ်ဦးချင်းစီအတွက် လင့်ခ် မျှဝေနိုင်သည်။',
        ) +
        '</p>' +
        B.seats
          .map((id) =>
            row(
              '<div><b>' +
                id +
                ' · ' +
                esc(B.riders[id].name) +
                '</b><small>' +
                esc(B.riders[id].phone) +
                '</small></div>',
              B.links[id] && !['absent', 'dropped'].includes(B.riders[id].state)
                ? btn('guest:' + id, ic('share-2', 16) + t('Share', 'မျှဝေမည်'), 'btn secondary')
                : tag(t('Ended', 'ပြီးဆုံး'), 'neutral'),
            ),
          )
          .join(rule),
    ) +
      '<p class="small">' +
      t(
        'Anyone with this link can follow the driver until this rider is dropped off. Share privately.',
        'လင့်ခ်ရသူတိုင်း ဤခရီးသည်ဆင်းချိန်အထိ ကားတည်နေရာ ကြည့်နိုင်သဖြင့် သီးသန့်သာ မျှဝေပါ။',
      ) +
      '</p>',
  )
}
function mapView(d) {
  return d.seats.some((id) => !['absent', 'dropped'].includes(d.riders[id].state))
    ? Geo.panel()
    : card(t('Tracking ended', 'တည်နေရာမျှဝေမှု ပြီးဆုံးပါပြီ'))
}
function track() {
  const d = B
  if (!B.seats.includes(trackSeat)) trackSeat = B.seats[0]
  const state = d.riders?.[trackSeat]?.state
  const step = d.stage >= 2 && d.stage < 5 ? { arrived: 3, boarded: 4 }[state] || 2 : d.stage
  if (step < 2 || step > 5)
    return (
      '<main class="page" style="padding-top:30px">' +
      card(
        '<h2>' +
          t(
            step === 1 ? 'Waiting for pickup' : 'Tracking ended',
            step === 1 ? 'ကားစထွက်ရန် စောင့်နေသည်' : 'ခြေရာခံမှု ပြီးဆုံးပါပြီ',
          ) +
          '</h2>',
      ) +
      '</main>'
    )
  const msg =
    state === 'dropped' ? t('Dropped off', 'ဆင်းပြီး') : state === 'absent' ? 'No show' : stageNames()[step]
  if (!B.seats.includes(trackSeat)) trackSeat = B.seats[0]
  const person = d.riders?.[trackSeat]
  const selector =
    B.seats.length > 1
      ? '<div class="segment">' +
        B.seats
          .map((id) =>
            btn('trackSeat:' + id, id + ' · ' + esc(B.riders[id].name), trackSeat === id ? 'on' : ''),
          )
          .join('') +
        '</div>'
      : ''
  const stop =
    feature(
      'map-pin',
      esc(step < 4 ? person.pickup : person.drop),
      t(step < 4 ? 'Pickup' : 'Drop-off', step < 4 ? 'လာကြိုရန်' : 'ဆင်းရန်'),
    ) + rule
  const body =
    selector +
    mapView(d) +
    card(
      stop +
        row('<div><h2>' + msg + '</h2><small>' + sub(d) + '</small></div>', tag(tripCode(d.trip))) +
        rule +
        driver(d),
    ) +
    (card(
      row('<b>' + t('Balance', 'ကျန်ငွေ') + '</b>', '<b>' + money(balance(d)) + '</b>') +
        (d.proof ? proofControls() : '') +
        link('booking', t('Booking details', 'လက်မှတ်အသေးစိတ်')),
    ) +
      row(
        link('share', ic('share-2', 16) + t('Share ride', 'မျှဝေရန်')),
        btn('sos', ic('siren', 18) + 'SOS', 'warn link'),
      ))
  return page(t('Live tracking', 'ကားတည်နေရာ'), 'booking', body, ib('share', 'share-2', 'Share'))
}
function reviewTrip() {
  return page(
    t('Trip completed', 'ခရီးပြီးဆုံးပါပြီ'),
    'booking',
    card(
      '<div class="success">' +
        ic('check', 30) +
        '</div><div class="centertext"><h2>' +
        t('How was your ride?', 'ခရီးစဉ် အဆင်ပြေပါသလား') +
        '</h2><small>' +
        B.from +
        ' → ' +
        B.to +
        ' · ' +
        date(B.date) +
        '</small></div><div class="center" id="stars">' +
        starButtons() +
        '</div><label>' +
        t('Your review (optional)', 'သုံးသပ်ချက် (ရှိပါက)') +
        '<textarea id="comment" maxlength="500">' +
        esc(B.comment) +
        '</textarea></label>' +
        btn('rate', t('Save rating', 'အဆင့်သိမ်းမည်')),
    ) +
      receiptButton() +
      link('trips', t('My trips', 'ခရီးစဉ်များ')),
  )
}
const starButtons = () =>
  [1, 2, 3, 4, 5]
    .map((i) =>
      btn('star:' + i, ic('star', 29, stars >= i ? 'currentColor' : 'none'), 'starBtn', i + ' stars'),
    )
    .join('')
function trips() {
  const arr = S.trips.filter((d) =>
    tab === 0 ? d.stage >= 0 && d.stage < 6 : tab === 1 ? d.stage === 6 : d.stage < 0,
  )
  return page(
    t('My trips', 'ခရီးစဉ်များ'),
    'home',
    seg('tab', t(['Upcoming', 'Completed', 'Cancelled'], ['လာမည့်', 'ပြီးဆုံး', 'ပယ်ဖျက်']), tab) +
      ((tab===1?Directory.page('history',arr,x=>x.map(tripCard).join('')):arr.map(tripCard).join('')) ||
        card(
          '<p class="centertext muted">' +
            t('No trips here yet', 'ခရီးစဉ် မရှိသေးပါ') +
            '</p>' +
            btn('home', t('Find a ride', 'ခရီးစဉ်ရှာရန်')),
        )),
  )
}
function rules() {
  popup(
    t('Travel policies', 'ခရီးစဉ်စည်းမျဉ်းများ'),
    '<p>' +
      t(
        'Provide each rider’s name, phone and pickup details. Be ready at the agreed pickup time.',
        'ခရီးသည်တိုင်း၏ အမည်၊ ဖုန်းနှင့် လာကြိုရန်နေရာကို ဖြည့်ပြီး သတ်မှတ်ချိန်၌ အသင့်စောင့်ပါ။',
      ) +
      '</p><p>' +
      esc(live.model.rules) +
      '</p><h3>' +
      t('Cancellation & refunds', 'ပယ်ဖျက်ခြင်းနှင့် ငွေပြန်အမ်းခြင်း') +
      '</h3><p>' +
      esc(live.model.refunds) +
      '</p>' +
      btn('close', t('Got it', 'နားလည်ပါပြီ')),
  )
}
function profile() {
  return page(
    t('Profile', 'အကောင့်'),
    'home',
    card(
      row(
        '<div class="row g12"><div class="user center">' +
          (S.user.photo ? '<img src="' + S.user.photo + '" alt="">' : esc(S.user.name[0])) +
          '</div><div><h3>' +
          esc(S.user.name) +
          '</h3><small>' +
          esc(S.user.phone || S.user.email) +
          '</small></div></div>',
        ib('edit', 'pencil', 'Edit profile'),
      ),
    ) +
      FileUI.button(t('Photo & payment screenshots', 'ဓာတ်ပုံနှင့် ငွေလွှဲပြေစာများ')) +
      card(
        entry('password', 'lock', t('Change password', 'စကားဝှက်ပြောင်းရန်')) +
          entry('edit', 'user-round', t('Personal & emergency details', 'ကိုယ်ရေးနှင့် အရေးပေါ်အချက်အလက်')) +
          entry('lang', 'globe', t('Language · English', 'ဘာသာစကား · မြန်မာ')) +
          entry('alerts', 'bell', t('Notifications', 'အသိပေးချက်')) +
          entry('rules', 'file-text', t('Rules & cancellation policy', 'ခရီးစဉ်စည်းမျဉ်းများ')) +
          entry('support', 'headphones', t('Support', 'အကူအညီ')),
        'list',
      ) +
      btn('logout', t('Log out', 'ထွက်ရန်'), 'btn secondary full'),
  )
}
function editProfile() {
  let u = S.user
  return page(
    t('Edit profile', 'အကောင့်ပြင်ဆင်ရန်'),
    'profile',
    card(
      FileUI.button(t('Profile photo', 'အကောင့်ဓာတ်ပုံ')) +
        field('name', t('Full name', 'အမည်'), u.name) +
        field('phone', t('Phone', 'ဖုန်း'), u.phone, 'type="tel"') +
        field('email', t('Email', 'အီးမေးလ်'), u.email, 'type="email"') +
        field('emergency', t('Emergency contact', 'အရေးပေါ်ဖုန်း'), u.emergency, 'type="tel"') +
        field(
          'current',
          t('Current password', 'လက်ရှိစကားဝှက်'),
          '',
          'type="password" autocomplete="current-password"',
        ) +
        btn('saveProfile', t('Save profile', 'သိမ်းရန်')),
    ),
  )
}
function support() {
  return page(
    t('Support', 'အကူအညီ'),
    'home',
    card(
      feature(
        'headphones',
        esc(business().brand),
        esc([live.model.support, business().address].filter(Boolean).join(' · ')),
      ) + telephone(live.model.support, t('Call office', 'ရုံးသို့ ဖုန်းဆက်ရန်')),
    ) +
      Safety.history(true) +
      card(
        entry('issue', 'life-buoy', t('Submit a support ticket', 'အကူအညီတောင်းရန်')) +
          entry('rules', 'file-text', t('Rules & cancellations', 'စည်းမျဉ်းနှင့် ပယ်ဖျက်ခြင်း')) +
          entry('sos', 'siren', t('Emergency SOS', 'အရေးပေါ် SOS')),
        'list',
      ) +
      (S.requests.length
        ? card(
            '<h3>' +
              t('Requests', 'တောင်းဆိုချက်များ') +
              '</h3>' +
              S.requests.map((r) => '<p class="wrap">' + esc(r) + '</p>').join(rule),
          )
        : ''),
  )
}
function openNotification(n) {
  if (n.topic === 'emergency') return go('support')
  const item = S.trips.find((x) => x.id === n.details.booking)
  if (!item) return go('trips')
  return openTrip(item)
}
const views = {
  home,
  results,
  seats,
  riders,
  review,
  pending,
  booking,
  pay,
  share,
  track,
  trips,
  profile,
  edit: editProfile,

  support,
  reviewTrip,
  ticket: () => paper(),
  receipt: () => paper(true),
}
function render() {
  if (['seats', 'review'].includes(view) && D.promoCode) {
    const discount = live.model.promos.find((x) => x.name === D.promoCode)
    D.promo = Math.min(total(D) + D.promo, discount?.amount || 0)
    if (!discount) D.promoCode = ''
  }
  Geo.close()
  document.documentElement.lang = S.my ? 'my' : 'en'
  document.body.className = view === 'home' ? 'heroMode' : ''
  app.innerHTML =
    live.bar() +
    header() +
    (view === 'support' ? '' : Safety.history()) +
    views[view]() +
    (['home', 'trips', 'support', 'profile'].includes(view) ? nav(true) : '')
  if (document.querySelector('.geo')) Geo.mount({ role: 'passenger', trip: B.trip, booking: B.id })
  save()
}
function go(next, replace = false) {
  dlg.close()
  if (!S.auth && !['login', 'signup', 'guest'].includes(next)) next = 'login'
  if (['home', 'trips', 'profile', 'support'].includes(next)) {
    edit = null
    D = S.d
  }
  if (next === 'reviewTrip') stars = B.stars || 0
  if (next === 'pay') {
    amount = balance(B)
    method = 0
    proof = ''
  }
  if (next === 'booking' && edit) {
    D = S.d
    edit = null
  }
  if (next === 'home' && D.date < day()) D.date = day(1)
  if (['seats', 'review', 'riders'].includes(next) && !availableTrip(carList[D.car])) next = 'results'
  if (next === 'seats')
    D.seats = D.seats.filter((id) => carList[D.car].prices[id] && !occupied(D, D.car).has(id))
  view = next
  const state = { view, id: B.id, editing: !!edit }
  history[replace ? 'replaceState' : 'pushState'](state, '')
  render()
  window.scrollTo(0, 0)
}
let tempCount, shareLink, trackSeat
const value = (id) => $('#' + id)?.value.trim() || ''
function showCount() {
  popup(
    t('Passengers', 'ခရီးသည်'),
    row(
      t('Number of seats', 'ထိုင်ခုံအရေအတွက်'),
      stepper(
        'qty',
        tempCount,
        1,
        view === 'seats'
          ? Object.keys(carList[D.car].prices).length - occupied(D, D.car).size
          : Math.max(6, ...carList.filter(Boolean).map((c) => Object.keys(c.prices).length)),
      ),
    ) + btn('setCount', t('Apply', 'အတည်ပြုမည်')),
  )
}
function warn(text) {
  if (dlg.open) {
    let m = $('#error')
    if (!m) {
      m = document.createElement('p')
      m.id = 'error'
      m.className = 'warn'
      $('.dialogbody').append(m)
    }
    m.textContent = text
  } else toast(text)
}
// Office approval and payment verification advance independently.
function commit() {
  if (!availableTrip(carList[D.car])) {
    D.keepRiders = true
    return go('results', true)
  }
  if (
    !D.seats.length ||
    D.seats.length !== D.count ||
    D.seats.some((id) => !valid(D.riders[id]) || occupied(D, D.car).has(id))
  )
    return go('seats')
  D.riders = Object.fromEntries(D.seats.map((id) => [id, D.riders[id]]))
  if (!S.user.phone) return toast('Add your phone number under Profile.')
  return live.send(
    'book',
    {
      trip: D.car,
      quote: Schedule.quote(carList[D.car], D.seats),
      riders: D.seats.map((seat) => ({ ...D.riders[seat], seat })),
      parcels: D.parcels,
      unitFee: parcelRates(D).parcel,
      promo: D.promoCode,
      total: total(D),
      owner: S.user.name,
      phone: S.user.phone,
    },
    (id) => {
      B = S.trips.find((x) => x.id === id)
      S.d = D = { ...blank(), from: B.from, to: B.to, date: B.date }
      tab = 0
      go('pending', true)
    },
  )
}
function openTrip(d) {
  B = d
  go(!B.stage ? 'pending' : !B.onHold && B.stage >= 2 && B.stage < 6 ? 'track' : 'booking')
}
function act(a, b, el) {
  if(['dirPrev','dirNext','dirRetry'].includes(a))return Directory.change(a)
  if (a === 'alerts') return Inbox.show()
  const n = Number(b)
  switch (a) {
    case 'close':
      return dlg.close()
    case 'lang':
      S.my = !S.my
      break
    case 'from':
    case 'to':
      return popup(
        a === 'from' ? t('Leaving from', 'ထွက်ခွာရာ') : t('Going to', 'သွားမည့်နေရာ'),
        Business.options(business(), a === 'to' ? D.from : null)
          .map((v) => entry(a + 'City:' + v, v === D[a] ? 'check' : 'map-pin', v))
          .join(''),
      )
    case 'fromCity':
    case 'toCity':
      Object.assign(D, a === 'fromCity' ? Business.pair(business(), b, D.to) : { to: b })
      break
    case 'swap':
      if (!Business.route(business(), { from: D.to, to: D.from }))
        return toast(t('Reverse route unavailable', 'အပြန်လမ်းကြောင်း မရှိပါ'))
      ;[D.from, D.to] = [D.to, D.from]
      break
    case 'date':
      return popup(
        t('Departure date', 'ထွက်မည့်ရက်'),
        field('day', t('Date', 'ရက်စွဲ'), D.date, 'type="date" min="' + day() + '" required') +
          '<div class="actions">' +
          btn('dateQuick:0', t('Today', 'ယနေ့'), 'btn secondary') +
          btn('dateQuick:1', t('Tomorrow', 'မနက်ဖြန်'), 'btn secondary') +
          '</div>' +
          btn('setDate', t('Apply', 'အတည်ပြုမည်')),
      )
    case 'setDate':
      if (!$('#day').reportValidity()) return
      D.date = value('day')
      break
    case 'dateQuick':
      D.date = day(n)
      break
    case 'count':
      tempCount = D.count
      return showCount()
    case 'qty':
      tempCount += n
      return showCount()
    case 'setCount':
      D.count = tempCount
      if (view === 'seats') {
        D.seats = D.seats.slice(0, tempCount)
        D.promo = 0
        D.promoCode = ''
      }
      break
    case 'bookAgain': {
      if (!Business.route(business(), B)) return toast(t('Route unavailable', 'လမ်းကြောင်းမရှိပါ'))
      const next = carList
        .filter(
          (c) =>
            c &&
            availableTrip(c) &&
            c.from === B.from &&
            c.to === B.to &&
            Object.keys(c.prices).filter((k) => c.prices[k] && !c.locked.includes(k)).length >=
              B.seats.length,
        )
        .sort((a, b) => Schedule.start(a) - Schedule.start(b))[0]
      const riders = Object.fromEntries(
        B.seats.map((id, i) => {
          const { name, phone, pickup, drop, pickupPin, dropPin } = B.riders[id]
          return ['copy' + i, { ...rider(), name, phone, pickup, drop, pickupPin, dropPin }]
        }),
      )
      D = S.d = {
        ...blank(),
        from: B.from,
        to: B.to,
        count: B.seats.length,
        date: next?.date || day(1),
        riders,
        keepRiders: true,
        repeatRoute: { from: B.from, to: B.to },
      }
      return go('home')
    }
    case 'popular':
      D.from = Business.active(business()).find((r) => r.to === b)?.from
      D.to = b
    case 'search':
      if (!Business.route(business(), D)) return toast(t('Choose an open route', 'လမ်းကြောင်း ရွေးပါ'))
      period = 0
      D.seats = []
      if (D.keepRiders && D.repeatRoute && (D.from !== D.repeatRoute.from || D.to !== D.repeatRoute.to))
        for (const r of Object.values(D.riders)) {
          r.pickup = r.drop = ''
          r.pickupPin = r.dropPin = null
        }
      if (!D.keepRiders) D.riders = {}
      delete D.repeatRoute
      D.keepRiders = false
      D.promoCode = ''
      D.promo = D.parcels = 0
      return go('results')
    case 'period':
      period = n
      break
    case 'ride':
      if (!availableTrip(carList[n])) return go('results', true)
      if (D.car !== n) D.seats = []
      D.car = n
      return go('seats')
    case 'seat':
      if (D.seats.includes(b)) D.seats = D.seats.filter((id) => id !== b)
      else if (D.count === 1) D.seats = [b]
      else if (D.seats.length < D.count) D.seats.push(b)
      else return toast(t('Deselect a seat first.', 'တစ်ခုံ အရင်ဖြုတ်ပါ။'))
      break
    case 'riders':
      idx = 0
      {
        const removed = Object.entries(D.riders)
          .filter(([id]) => !D.seats.includes(id))
          .map(([, r]) => r)
        D.riders = Object.fromEntries(D.seats.map((id) => [id, D.riders[id] || removed.shift() || rider()]))
      }
      D.seats.forEach((id) => (D.riders[id] ||= rider()))
      return go('riders')
    case 'mine':
      Object.assign(current(), { name: S.user.name, phone: S.user.phone })
      break
    case 'copyplaces':
      for (const key of ['pickup', 'drop', 'pickupPin', 'dropPin']) current()[key] = D.riders[D.seats[0]][key]
      break
    case 'pin':
      return choosePin(b === 'pickup' ? D.from : D.to, current()[b + 'Pin'], (p) => {
        current()[b + 'Pin'] = p
        render()
      })
    case 'rider':
      idx = n
      window.scrollTo(0, 0)
      break
    case 'nextRider': {
      let invalid = D.seats.findIndex((id) => !valid(D.riders[id]))
      if (!valid(current()) || (idx === D.count - 1 && invalid >= 0)) {
        if (valid(current())) idx = invalid
        render()
        const id = ['name', 'phone', 'pickup', 'drop'].find(
          (k) =>
            !current()[k].trim() ||
            (k === 'phone' &&
              (current().phone.replace(/\D/g, '').length < 7 || !/^[+0-9 ()-]+$/.test(current().phone))),
        )
        $('#' + id).focus()
        return toast(t('Enter a name, valid phone and both addresses.', 'အမည်၊ ဖုန်းနှင့် လိပ်စာနှစ်ခု ပြည့်စုံစွာ ဖြည့်ပါ။'))
      }
      if (idx === D.count - 1) return go('review')
      idx++
      window.scrollTo(0, 0)
      break
    }
    case 'parcel':
      D.parcels = Math.max(0, Math.min(D.parcels + n, parcelRates(D).limit))
      if (D.promoCode)
        D.promo = Math.min(
          total(D) + D.promo,
          live.model.promos.find((x) => x.name === D.promoCode)?.amount || 0,
        )
      break
    case 'promo':
      return popup(
        t('Promo code', 'လျှော့စျေးကုဒ်'),
        field('code', t('Promo code', 'လျှော့စျေးကုဒ်'), D.promoCode || '') +
          btn('applyCode', t('Apply', 'အသုံးပြုမည်')) +
          (D.promo ? link('removeCode', t('Remove', 'ဖယ်ရန်')) : ''),
      )
    case 'applyCode':
      const promo = live.model.promos.find((p) => p.name === value('code').toUpperCase())
      if (!promo) return warn(t('Invalid code', 'ကုဒ်မှားနေပါသည်'))
      D.promoCode = promo.name
      D.promo = Math.min(total(D) + D.promo, promo.amount)
      break
    case 'removeCode':
      D.promoCode = ''
      D.promo = 0
      break
    case 'submit':
      return commit()
    case 'open':
      return openTrip(S.trips.find((d) => d.id === n))
    case 'tab':
      tab = n
      break
    case 'method':
    case 'bank':
      if (n && !live.model.methods.length) return toast('No transfer accounts available.')
      method = n
      break
    case 'allpay':
      amount = balance(B)
      break
    case 'cashPlan':
      return live.send('cashPlan', { booking: B.id }, () => go(B.stage ? 'booking' : 'pending'))
    case 'sendProof':
      if (!Number.isInteger(amount) || amount <= 0 || amount > balance(B))
        return toast(t('Enter an amount up to ', 'ပမာဏ ထည့်ပါ · ') + money(balance(B)))
      if (!proof) return toast(t('Attach a slip first.', 'ငွေလွှဲပြေစာထည့်ပါ။'))
      return live.send(
        'transfer',
        { booking: B.id, provider: live.model.methods[method - 1]?.id, amount, proof },
        () => {
          proof = ''
          go(B.stage ? 'booking' : 'pending', true)
        },
      )
    case 'trackSeat':
      trackSeat = b
      break
    case 'print':
      return printDocument()
    case 'star':
      stars = n
      $('#stars').innerHTML = starButtons()
      return
    case 'rate':
      if (!stars) return toast(t('Choose a star rating', 'ကြယ်အရေအတွက်ရွေးပါ'))
      return live.send('rate', { booking: B.id, stars, comment: value('comment') }, () => {
        tab = 1
        go('trips')
      })
    case 'guest':
      if (!B.links[b]) return
      shareLink = trackingLink(B.links[b])
      return popup(
        t('Share tracking', 'တည်နေရာ မျှဝေရန်'),
        '<b>' +
          esc(B.riders[b].name) +
          ' · ' +
          b +
          '</b><input readonly id="url" value="' +
          esc(shareLink) +
          '">' +
          (navigator.share ? btn('sendTracking', ic('share-2') + t('Share link', 'လင့်ခ် မျှဝေရန်')) : '') +
          btn('copylink', ic('copy') + t('Copy link', 'လင့်ခ်ကူးရန်')) +
          '<a class="btn secondary" href="' +
          esc(shareLink) +
          '" target="_blank" rel="noopener">' +
          t('Open guest map', 'ဧည့်သည်အဖြစ် ကြည့်ရန်') +
          '</a>',
      )
    case 'sendTracking':
      return shareTracking(shareLink)
    case 'copylink':
      return (
        navigator.clipboard
          ?.writeText(shareLink)
          .then(() => {
            dlg.close()
            toast(t('Link copied', 'ကူးပြီးပါပြီ'))
          })
          .catch(() => $('#url').select()) || $('#url').select()
      )
    case 'rules':
      return rules()
    case 'contact':
      return contactBox()
    case 'cancel':
      return popup(
        t('Contact the office', 'ရုံးကို ဆက်သွယ်ရန်'),
        '<p>' +
          t(
            'Only the office can cancel seats. Select which seats to include in your request.',
            'ပယ်ဖျက်လိုသော ခုံများရွေးပြီး ရုံးသို့ တောင်းဆိုပါ။',
          ) +
          '</p>' +
          B.seats
            .map(
              (id) =>
                '<label class="row"><input type="checkbox" name="cancel" value="' +
                id +
                '" checked>' +
                id +
                ' · ' +
                esc(B.riders[id].name) +
                '</label>',
            )
            .join('') +
          btn('cancelRequest', t('Request cancellation', 'ပယ်ဖျက်ခွင့် တောင်းရန်')) +
          telephone(live.model.support, t('Call office', 'ရုံးကို ဖုန်းဆက်ရန်')),
      )
    case 'cancelRequest': {
      const ids = Array.from(dlg.querySelectorAll(':checked'), (i) => i.value)
      if (!ids.length) return warn(t('Choose at least one seat', 'ထိုင်ခုံရွေးပါ'))
      return live.send(
        'issue',
        { name: S.user.name, text: 'BK-' + B.id + ' · ' + ids.join(', '), kind: 'Cancellation' },
        () => go('support'),
      )
    }
    case 'issue':
      return popup(
        t('Support ticket', 'အကူအညီ'),
        '<label>' +
          t('Describe your issue', 'အကြောင်းအရာ') +
          '<textarea maxlength="500" id="issue"></textarea></label>' +
          btn('newIssue', t('Submit request', 'တောင်းဆိုမည်')),
      )
    case 'newIssue':
      if (!value('issue')) return warn(t('Enter a message', 'စာဖြည့်ပါ'))
      return live.send('issue', { name: S.user.name, text: value('issue') }, () => go('support'))
    case 'locateSOS':
      return Safety.locate()
    case 'sendSOS':
      return Safety.send()
    case 'sos':
      return Safety.open({
        booking: ['booking', 'track'].includes(view)
          ? B.id
          : S.trips.find((x) => x.stage >= 2 && x.stage < 6)?.id,
      })
    case 'saveProfile':
      return live.authenticate('profile', {
        name: value('name'),
        phone: value('phone'),
        email: value('email'),
        emergency: value('emergency'),
        current: $('#current').value,
      })
    case 'password':
      return live.account('password')
    case 'logout':
      sessionStorage.removeItem('evgo.avatar.' + live.me.id)
      return live.authenticate('logout')
    default:
      if (views[a]) return go(a)
  }
  dlg.close()
  render()
}
document.addEventListener('click', (e) => {
  if (e.target === dlg) return dlg.close()
  const el = e.target.closest('[data-act]')
  if (el) {
    let [a, b] = el.dataset.act.split(':')
    act(a, b, el)
  }
})
document.addEventListener('input', ({ target: o }) => {
  if (o.dataset.bind === 'rider') current()[o.name] = o.value
  if (o.id === 'amount') {
    amount = Number(o.value)
    $('#due').textContent = t('Remaining balance', 'ကျန်ငွေ') + ' · ' + money(Math.max(0, balance(B) - amount))
  }
})
document.addEventListener('change', ({ target: o }) => {
  if (o.id !== 'proof') return
  proof = ''
  document.querySelector('.qrProof[alt="Slip preview"]')?.remove()
  if (!o.files[0]) return
  const f = o.files[0]
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 3000000) {
    o.value = ''
    return toast('JPG, PNG, WebP · 3 MB max')
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (!o.isConnected || o.files[0] !== f) return
    proof = reader.result
    render()
  }
  reader.readAsDataURL(f)
})
window.addEventListener('popstate', (e) => {
  const s = e.state || {}
  B = S.trips.find((d) => d.id === s.id) || S.trips[0] || {}
  let target = s.view || 'home'
  if (!S.auth) target = 'login'
  else if (['signup', 'login', 'guest'].includes(target)) target = 'home'
  else if (
    !B.id &&
    ['pending', 'pay', 'booking', 'share', 'ticket', 'receipt', 'track', 'reviewTrip'].includes(target)
  )
    target = 'trips'
  else if (s.editing && !edit) target = 'booking'
  else if (
    ['review', 'riders', 'seats'].includes(target) &&
    (!availableTrip(carList[D.car]) || !D.seats.length || !current())
  )
    target = 'results'
  else if (
    ['pending', 'pay', 'booking', 'share', 'ticket', 'receipt', 'track', 'reviewTrip'].includes(target)
  )
    target = B.stage === 0 ? 'pending' : 'booking'
  if (target === 'booking' && edit) {
    edit = null
    D = S.d
  }
  view = target
  render()
})

function addCar(c) {
  carList[c.id] = {
    ...c,
    name: esc(c.vehicle.model),
    color: esc(c.vehicle.color),
    plate: esc(c.vehicle.plate),
    rating: esc(c.driver.rating || '—'),
    locked: [...c.taken, ...Object.keys(c.prices).filter((k) => !c.prices[k])],
  }
}
function adapt(b, c, slips) {
  const rows = b.riders.filter((r) => !r.canceled)
  const seats = rows.length ? rows : b.riders
  const sum = (key) => seats.filter((r) => r.state !== 'absent').reduce((n, r) => n + (r[key] || 0), 0)
  const last = slips.at(-1)
  const stage =
    b.status === 'Cancelled'
      ? -1
      : b.status === 'Pending'
        ? 0
        : c.status === 'Completed'
          ? 6
          : c.status !== 'Active'
            ? 1
            : c.phase !== 'pickup'
              ? 5
              : rows.every((r) => ['boarded', 'absent'].includes(r.state))
                ? 4
                : rows.some((r) => r.state === 'arrived')
                  ? 3
                  : 2
  return {
    support: live.model.support,
    onHold: c.onHold && stage >= 0,
    needsReview: b.needsReview,
    ticketNo: b.ticketNo,
    receiptNo: b.receiptNo,
    changes: b.changes,
    fareCredit: b.fareCredit,
    refundRows: b.riders.filter((r) => (r.canceled || r.noShow) && r.paid + r.cash > 0),
    id: b.id,
    links: b.trackingLinks || {},
    trip: c.id,
    driverId: c.driver.id,
    from: c.from,
    to: c.to,
    date: c.date,
    car: c.id,

    stage,
    seats: seats.map((r) => r.seat),
    count: seats.length,
    riders: Object.fromEntries(seats.map((r) => [r.seat, { ...r, pickupPin: r.pin, dropPin: r.end }])),
    prices: Object.fromEntries(seats.map((r) => [r.seat, r.state === 'absent' ? 0 : r.price])),
    extra: sum('extra'),
    promo: sum('discount'),
    promoCode: b.promo,
    paid: sum('paid'),
    cash: sum('cash'),
    stars: b.rating || 0,
    comment: b.comment,
    cashPlan: b.cashPlan,
    proof: slips.filter((s) => s.status === 'Pending').reduce((n, s) => n + s.amount, 0),
    transfers: b.riders.some((r) => r.canceled || r.noShow)
      ? []
      : slips.filter((s) => s.status === 'Verified').map((s) => [s.method, s.amount]),
    notice: ['Rejected', 'Re-upload'].includes(last?.status)
      ? last.cancelReview || stage < 0
        ? t('Transfer not received · Contact Office', 'ငွေလွှဲမဝင်ပါ · ရုံးသို့ဆက်သွယ်ပါ')
        : 'Transfer ' + last.status + ' · Please submit a new slip.'
      : '',
  }
}
function receivePassenger(m, initial, local) {
  S.user = {
    ...live.me,
    photo: FileUI.find('passengerPhoto', live.me.id)?.url || '',
  }
  if (initial || view === 'home' || view === 'results')
    Object.assign(D, Business.pair(m.business, D.from, D.to))
  const previous = carList[D.car]
  carList.length = 0
  m.trips.forEach(addCar)
  for (const trip of m.trips) carList[trip.id].parcelRates = Business.prices(m.business, trip)
  methods = ['Cash', ...m.methods.map((x) => x.name)]
  S.requests = m.issues.filter((x) => x.kind !== 'SOS').map((x) => x.kind + ' · ' + x.text + ' · ' + x.status)
  S.trips = m.bookings.map((b) =>
    adapt(
      b,
      carList[b.trip],
      m.slips.filter((x) => x.booking === b.id),
    ),
  )
  const old = B
  B = S.trips.find((b) => b.id === old.id) || S.trips[0] || {}
  if (initial) {
    D.date = day(1)
    const trip = carList[+params.get('trip')],
      booking = S.trips.find((b) => b.id === +params.get('booking'))
    if (booking) return openTrip(booking)
    if (availableTrip(trip)) {
      Object.assign(D, { from: trip.from, to: trip.to, date: trip.date, car: trip.id })
      return go('seats', true)
    }
    return go('home', true)
  }
  if (old.id && !S.trips.some((x) => x.id === old.id)) return go('home', true)
  if (
    (B.onHold && ['pay', 'track', 'share', 'ticket'].includes(view)) ||
    (view === 'pending' && B.stage) ||
    (view === 'track' && (B.stage < 2 || B.stage === 6)) ||
    (B.stage < 0 && ['pay', 'ticket', 'share'].includes(view))
  )
    return go(B.stage ? 'booking' : 'pending', true)
  if (['seats', 'review', 'riders'].includes(view)) {
    const next = carList[D.car]
    if (!availableTrip(next) || next.from !== D.from || next.to !== D.to || next.date !== D.date) {
      D.keepRiders = true
      go('results', true)
      return toast(t('Departure changed. Select another trip.', 'ခရီးစဉ်ပြောင်းထားပါသည်။ ခရီးစဉ်ပြန်ရွေးပါ။'))
    }
    if (!local && D.seats.some((id) => occupied(D, D.car).has(id) || !next.prices[id])) {
      go('seats', true)
      return toast(
        t(
          'Seat taken. Choose another seat. Rider details saved.',
          'ခုံမလွတ်တော့ပါ။ ခရီးသည်အချက်အလက် သိမ်းထားပါသည်။ ခုံပြန်ရွေးပါ။',
        ),
      )
    }
    if (
      D.parcels &&
      previous &&
      (previous.parcelRates?.parcel !== next.parcelRates.parcel || D.parcels > next.parcelRates.limit)
    ) {
      D.parcels = Math.min(D.parcels, next.parcelRates.limit)
      go('seats', true)
      return toast(t('Parcel pricing changed. Review the new total.', 'ပါဆယ်ခ ပြောင်းထားပါသည်။ ပြန်စစ်ပါ။'))
    }
    const discount = D.promoCode ? m.promos.find((p) => p.name === D.promoCode)?.amount : 0
    const promo = Math.min(total(D) + D.promo, discount || 0)
    if (
      previous &&
      (Schedule.quote(previous, D.seats) !== Schedule.quote(next, D.seats) || D.promo !== promo)
    ) {
      D.promo = promo
      if (!discount) D.promoCode = ''
      go('seats', true)
      return toast(
        t('Trip or price changed. Review your seats.', 'အချိန် သို့မဟုတ် စျေးပြောင်းထားပါသည်။ ခုံများကို ပြန်စစ်ပါ။'),
      )
    }
  }
  if (view === 'pay' && (B.proof || !balance(B))) return go(B.stage ? 'booking' : 'pending', true)
  if (!local && ['riders', 'pay', 'reviewTrip', 'login', 'signup', 'edit'].includes(view)) return
  render()
}
if (params.has('watch'))
  app.textContent = 'This old tracking link expired. Request a new link from the office.'
else live.start('', receivePassenger, () => dlg.open || (view === 'pay' && method !== 0 && !!proof))
