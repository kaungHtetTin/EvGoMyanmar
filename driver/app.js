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
let allSeats = ['A1', 'B1', 'B2', 'C1', 'C2', 'C3']
const day = (offset = 0) => Schedule.day(offset, live.now())
const date = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', month: 'short', day: 'numeric' })
function save() {
  localStorage.setItem('evgo.driver.language', S.my ? 'my' : 'en')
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

// All data stays on this device. Stage changes are persisted after every action.
let vehicle = '',
  plate = ''
const empty = () => ({
  ...Business.pair(business()),
  date: day(1),
  time: '10:30',
  durationMinutes: Schedule.defaults,
  rate: 10,
  prices: {},
  closed: [],
  stage: 'pending',
  riders: [],
  repeat: 1,
})
const fare = (r) => r.price + r.extra - (r.discount || 0)
const left = (r) => (Finance.billable(r) ? fare(r) - r.paid - r.cash : 0)
const sum = (arr, fn) => arr.reduce((n, x) => n + fn(x), 0)
// Only actual receipts enter the settlement. Retain the commission rate on each trip.
function accounts(d) {
  const { office, cash, otherCash } = Finance.collections(d.riders, d.driver)
  const revenue = office + cash,
    fee = Math.round((revenue * d.rate) / 100)
  const outstanding = sum(
    d.riders.filter((r) => r.state !== 'absent'),
    left,
  )
  return { office, cash, otherCash, revenue, fee, outstanding, earned: revenue - fee, net: office - fee }
}
let S = {
  trips: [],
  requests: [],
  my: localStorage.getItem('evgo.driver.language') === 'my',
  auth: true,
  verified: true,
  photo: '',
  name: '',
  phone: '',
}
let D = { id: 0, riders: [] },
  view = 'home',
  draft,
  who = 0,
  timer,
  tripTab = 0,
  finTab = 0,
  range = 1,
  amount = 0,
  previous = 'trips',
  basePrice = 0,
  cashReturn = 'run'
const validStages = ['pending', 'ready', 'pickup', 'road', 'done', 'declined']
const stage = (d) =>
  t(
    ['Pending review', 'Scheduled', 'Picking up', 'On trip', 'Completed', 'Declined'],
    ['ရုံးစစ်ဆေးဆဲ', 'ထွက်ရန်ရှိ', 'ကြိုနေဆဲ', 'ခရီးစဉ်တွင်', 'ပြီးဆုံး', 'ငြင်းပယ်'],
  )[validStages.indexOf(d.stage)]
const active = (d) => ['pickup', 'road'].includes(d.stage)
const ongoing = () => S.trips.find(active)
const openSeats = (d) => Object.keys(d.prices).filter((id) => !d.closed.includes(id))
const time = (d) =>
  new Date('2000-01-01T' + d.time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
const when = (d) =>
  (d.date === day() ? t('Today', 'ယနေ့') : d.date === day(1) ? t('Tomorrow', 'မနက်ဖြန်') : date(d.date)) +
  ' · ' +
  time(d)
const caption = (d) => '<div class="small">' + when(d) + '</div>'
const section = (title, action = '') => row('<h3>' + title + '</h3>', action)
const yes = (action, en, my, k = 'arrow-right') => btn(action, t(en, my) + ic(k, 17))
const badge = (d) => tag(stage(d), d.stage === 'pending' || d.stage === 'declined' ? 'wait' : '')
const upcoming = () =>
  S.trips
    .filter((d) => d.stage === 'ready' && (d.riders.length || d.pending || Schedule.future(d, live.now())))
    .sort((a, b) => Schedule.start(a) - Schedule.start(b))
const completed = () => S.trips.filter((d) => d.stage === 'done')
const info = (d) =>
  card(
    row(route(d), badge(d)) +
      caption(d) +
      tag(tripCode(d.id), 'neutral') +
      rule +
      row(
        feature('car-front', vehicle, plate),
        '<b>' + d.riders.length + ' / ' + openSeats(d).length + ' ' + t('seats', 'ခုံ') + '</b>',
      ),
  )
const passenger = (i) => D.riders[i]
const mini = (a, v) => btn(a, v + ic('chevron-right', 15), 'link')
const portrait = () =>
  !S.photo
    ? '<span class="seatBadge">' + esc(S.name.slice(0, 1)) + '</span>'
    : '<img class="roundPhoto" alt="" src="' + S.photo + '">'
const profileName = () => esc(S.name.slice(0, 27))
const signedIn = () => S.auth && S.verified
function nav(mobile) {
  const links = [
    ['home', 'house', t('Overview', 'ပင်မ')],
    ['trips', 'route', t('My trips', 'ခရီးစဉ်')],
    ['earn', 'wallet', t('Earnings', 'ဝင်ငွေ')],
    ['profile', 'user-round', t('Profile', 'အကောင့်')],
  ]
  const current = ['earn', 'statement', 'batch', 'payout'].includes(view)
    ? 'earn'
    : ['profile', 'vehicle', 'support', 'edit'].includes(view)
      ? 'profile'
      : view === 'home'
        ? 'home'
        : 'trips'
  return (
    '<nav class="' +
    (mobile ? 'mobileNav' : '') +
    '">' +
    links
      .slice(0, mobile ? 4 : 3)
      .map(([a, k, v]) => btn(a, ic(k, mobile ? 21 : 18) + v, current === a ? 'active' : ''))
      .join('') +
    '</nav>'
  )
}
function header() {
  return (
    '<header class="bar"><div class="shell between">' +
    btn('home', live.logo() + '<span class="driverBadge">Driver</span>', 'row') +
    (signedIn() ? nav(false) : '') +
    '<div class="row">' +
    btn('lang', ic('globe', 16) + (S.my ? 'မြန်မာ' : 'EN'), 'lang', 'English / မြန်မာ') +
    (S.auth
      ? btn('alerts', ic('bell', 20) + Inbox.badge(), 'iconbtn', 'Notifications') +
        (signedIn() ? btn('profile', portrait(), 'desktop', 'Profile') : '')
      : '') +
    '</div></div></header>'
  )
}
const photoCity = (d) => Business.picture(d.to)
function tripRow(d, dest = 'open') {
  return btn(
    dest + ':' + d.id,
    '<img class="thumb" src="assets/' +
      photoCity(d) +
      '.png" alt=""><div class="grow">' +
      route(d) +
      caption(d) +
      tag(tripCode(d.id), 'neutral') +
      '</div>' +
      (dest === 'statement'
        ? '<b>' + fmt(accounts(d).earned) + '</b>'
        : d.stage === 'ready'
          ? '<span class="row small">' + ic('users', 15) + d.riders.length + '</span>'
          : badge(d)) +
      ic('chevron-right', 16),
    'tripRow full',
  )
}
const titleBar = (title, sub, act) =>
  row('<div><small>' + sub + '</small><h1>' + title + '</h1></div>', act, 'welcome')
const newButton = () => btn('new', ic('plus', 18) + t('New trip', 'ခရီးစဉ်အသစ်'), 'btn')
function heroCard(d) {
  const main = active(d)
    ? btn('open:' + d.id, ic('navigation') + t('Resume trip', 'ခရီးဆက်ရန်'), 'btn')
    : !d.riders.length
      ? btn('detail:' + d.id, t('Waiting for bookings', 'လက်မှတ်စောင့်နေသည်'), 'btn')
      : btn('begin:' + d.id, ic('navigation') + t('Start pickup', 'စတင်ကြိုရန်'), 'btn')
  return (
    '<article class="driveHero">' +
    row(
      '<span class="heroTag"><i></i>' +
        t(active(d) ? 'Active trip' : 'Next trip', active(d) ? 'လက်ရှိခရီးစဉ်' : 'လာမည့်ခရီးစဉ်') +
        '</span>',
      '<span class="idLabel">' + tripCode(d.id) + '</span>',
    ) +
    route(d) +
    '<div class="row dateRow">' +
    ic('calendar-days', 17) +
    when(d) +
    '</div><div class="wraprow facts"><span>' +
    ic('car-front', 17) +
    vehicle +
    ' · ' +
    plate +
    '</span><span>' +
    ic('users', 16) +
    d.riders.length +
    '/' +
    openSeats(d).length +
    ' ' +
    t('seats', 'ခုံ') +
    '</span></div><div class="row">' +
    main +
    btn('detail:' + d.id, t('Trip details', 'အသေးစိတ်') + ic('chevron-right', 17), 'btn frost') +
    '</div></article>'
  )
}
const netLabel = (n) =>
  n > 0
    ? t('Office pays you', 'ရုံးမှ ရရန်')
    : n < 0
      ? t('You pay office', 'ရုံးသို့ ပေးရန်')
      : t('Balanced', 'ရှင်းရန်မရှိ')
const earnings = (arr) => sum(arr, (d) => accounts(d).earned)
function weekly() {
  const rows = Array.from({ length: 7 }, (_, i) => {
    let date = day(i - 6)
    return [
      new Date(date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' }),
      earnings(completed().filter((d) => d.finished === date)),
    ]
  })
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return card(
    section(t('Earnings', 'ဝင်ငွေ'), mini('earn', t('View all', 'အားလုံး'))) +
      '<div><small>' +
      t('Last 7 days', 'နောက်ဆုံး ၇ ရက်') +
      '</small><div class="big">' +
      fmt(sum(rows, (r) => r[1])) +
      ' <span>MMK</span></div></div>' +
      '<div class="chart">' +
      rows
        .map(([l, v], i) =>
          btn(
            'chart:' + i,
            '<i style="height:' + Math.max(3, (v * 70) / max) + 'px"></i><small>' + l + '</small>',
            'barCol ' + (!v ? 'zero' : ''),
            l + ' · ' + money(v),
          ),
        )
        .join('') +
      '</div>' +
      rule +
      row(
        '<span class="row small">' + ic('wallet', 16) + t('Unsettled balance', 'ရှင်းရန်ကျန်') + '</span>',
        '<b class="green">' + money(S.wallet.net) + '</b>',
      ),
    'week',
  )
}
function home() {
  const departures = upcoming()
  const d = ongoing() || departures.find((x) => x.riders.length) || departures[0]
  const list = departures.filter((x) => x !== d).slice(0, 3)
  const focus = d
    ? heroCard(d) +
      card(
        section(
          t('Passenger list', 'ခရီးသည်စာရင်း') + ' <span class="count">' + d.riders.length + '</span>',
          mini('manifest:' + d.id, t('View all', 'အားလုံး')),
        ) +
          '<div class="rowsCompact">' +
          d.riders.map((r, i) => passRow(r, i, d, true)).join('') +
          '</div>',
        'manifest',
      )
    : card(
        feature(
          'calendar-days',
          t('No scheduled trips', 'ထွက်မည့်ခရီးစဉ်မရှိပါ'),
          t('Create a trip for office review.', 'ခရီးစဉ်အသစ်တင်ပါ။'),
        ) + newButton(),
      )
  return (
    '<main class="shell">' +
    titleBar(
      t('Hello, ', 'မင်္ဂလာပါ၊ ') + profileName(),
      new Date(live.now()).toLocaleDateString('en-GB', {
        timeZone: 'Asia/Yangon',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
      newButton(),
    ) +
    '<div class="dashGrid"><div class="stack">' +
    focus +
    '</div><aside class="stack">' +
    weekly() +
    card(
      section(t('Upcoming trips', 'လာမည့်ခရီးစဉ်များ'), mini('trips', t('My trips', 'ခရီးစဉ်များ'))) +
        '<div class="rowsCompact">' +
        (list.map((x) => tripRow(x)).join('') || '<small>' + t('No more trips', 'ခရီးစဉ်မရှိပါ') + '</small>') +
        '</div>',
    ) +
    '</aside></div>' +
    '</main>'
  )
}
function trips() {
  const list =
    tripTab === 0
      ? [...S.trips.filter(active), ...upcoming()]
      : tripTab === 1
        ? S.trips.filter((d) => ['pending', 'declined'].includes(d.stage))
        : completed()
  return page(
    t('My trips', 'ခရီးစဉ်များ'),
    'home',
    seg('tripTab', t(['Upcoming', 'Requests', 'History'], ['ထွက်ရန်', 'တင်ထားသည်', 'မှတ်တမ်း']), tripTab) +
      card(
        '<div class="rowsCompact">' +
          ((tripTab===2?Directory.page('history',list,x=>x.map(d=>tripRow(d)).join('')):list.map((d) => tripRow(d)).join('')) ||
            '<small>' + t('No trips in this list', 'ခရီးစဉ်မရှိပါ') + '</small>') +
          '</div>',
      ) +
      newButton(),
    ib('new', 'plus', 'New trip'),
  )
}
const select = (id, label, values, v) =>
  '<label>' +
  label +
  '<select id="' +
  id +
  '">' +
  values
    .map(([k, l]) => '<option value="' + k + '" ' + (v == k ? 'selected' : '') + '>' + l + '</option>')
    .join('') +
  '</select></label>'
const cityOptions = (from) => Business.options(business(), from).map((c) => [c, c])
function setRoute(from, to) {
  Object.assign(draft, Business.pair(business(), from, to))
  const prices = Business.prices(business(), draft)
  draft.durationMinutes = prices.duration
  basePrice = prices.seat
  draft.prices = Object.fromEntries(allSeats.map((id) => [id, basePrice]))
}
function arrivalLabel() {
  const overlap = Schedule.conflict(S.trips, {
    ...draft,
    driver: live.me.subject,
    car: live.model.driver.car,
  })
  return (
    t('Estimated arrival', 'ခန့်မှန်းရောက်ချိန်') +
    ' · ' +
    Schedule.arrival(draft) +
    ' MMT' +
    (overlap ? t(' · Overlaps ', ' · အချိန်ထပ်နေသည် ') + tripCode(overlap.id) : '')
  )
}
function create() {
  return page(
    t('New trip', 'ခရီးစဉ်အသစ်'),
    'trips',
    card(row(feature('car-front', vehicle, plate), tag(t('Assigned', 'ချိတ်ထားပြီး')))) +
      card(
        section(t('Route', 'ခရီးလမ်းကြောင်း'), ib('swap', 'arrow-down-up', 'Swap cities')) +
          select('from', t('From', 'စတင်ရာ'), cityOptions(), draft.from) +
          select('to', t('To', 'သွားမည့်နေရာ'), cityOptions(draft.from), draft.to) +
          '<small>' +
          esc(
            [
              Business.area(business(), draft.from, 'pickup'),
              Business.area(business(), draft.to, 'drop'),
              t('Parcel', 'ပါဆယ်') +
                ' · ' +
                (Business.prices(business(), draft).limit
                  ? fmt(Business.prices(business(), draft).parcel) + ' MMK'
                  : '—'),
            ]
              .filter(Boolean)
              .join(' / '),
          ) +
          '</small>' +
          '<div class="split">' +
          field('date', t('Departure date', 'ထွက်မည့်ရက်'), draft.date, 'type="date" min="' + day() + '"') +
          field('time', t('Time · MMT', 'ထွက်ချိန် · MMT'), draft.time, 'type="time"') +
          '</div>' +
          field(
            'durationMinutes',
            t('Trip duration · minutes', 'ခရီးကြာချိန် · မိနစ်'),
            draft.durationMinutes,
            'type="number" min="1" max="10080"',
          ) +
          '<small id="arrival">' +
          arrivalLabel() +
          '</small>' +
          recurrence(draft.repeat, draft.interval),
      ) +
      sticky(yes('prices', 'Set seats & prices', 'ထိုင်ခုံနှင့် စျေးသတ်မှတ်ရန်')),
  )
}
function seat(id) {
  const closed = draft.closed.includes(id)
  return (
    '<div class="chair">' +
    btn('chair:' + id, closed ? ic('lock-keyhole', 16) : id, 'seat ' + (closed ? 'taken' : 'selected'), id) +
    (closed ? id + ' · ' + t('Off', 'ပိတ်') : fmt(draft.prices[id])) +
    '</div>'
  )
}
function prices() {
  const cabin =
    '<div class="cabin"><div class="wind"></div><div class="seatrow"><div class="chair">' +
    ic('circle-user-round', 38) +
    t('Driver', 'ယာဉ်မောင်း') +
    '</div>' +
    seat('A1') +
    '</div>' +
    seatRows(live.model.vehicle.rows, seat) +
    '</div>'
  return page(
    t('Seats & prices', 'ထိုင်ခုံနှင့် စျေးနှုန်း'),
    'create',
    card(
      row(route(draft), '<b>' + openSeats(draft).length + ' / ' + allSeats.length + '</b>') +
        caption(draft) +
        rule +
        '<div class="row alignEnd">' +
        field('base', t('All seats · MMK', 'ခုံအားလုံး · ကျပ်'), basePrice, 'type="number" min="1"') +
        btn('setAll', t('Apply all', 'အားလုံးသုံးရန်'), 'btn secondary') +
        '</div>',
    ) +
      '<p class="small centertext">' +
      t('Tap any seat to change its price or availability.', 'စျေးပြင်ရန်၊ ဖွင့်ပိတ်ရန် ထိုင်ခုံနှိပ်ပါ။') +
      '</p>' +
      cabin +
      sticky(yes('review', 'Review trip', 'ပြန်စစ်ရန်')),
  )
}
function priceList(d) {
  return (
    '<div class="rows">' +
    Object.keys(d.prices)
      .map((id) =>
        line(t('Seat ', 'ထိုင်ခုံ ') + id, d.closed.includes(id) ? t('Closed', 'ပိတ်ထားသည်') : money(d.prices[id])),
      )
      .join('') +
    '</div>'
  )
}
function review() {
  return page(
    t('Review trip', 'ခရီးစဉ် ပြန်စစ်ပါ'),
    'prices',
    card(
      route(draft) +
        caption(draft) +
        line(t('Vehicle', 'ကား'), vehicle + ' · ' + plate) +
        line(t('Departures', 'ခရီးစဉ်အရေအတွက်'), draft.repeat) +
        (draft.repeat > 1
          ? line(
              t('Last departure', 'နောက်ဆုံးခရီးစဉ်'),
              Schedule.series(draft, draft.repeat, draft.interval).at(-1) || '—',
            )
          : '') +
        line(t('Arrival · MMT', 'ရောက်ချိန် · MMT'), Schedule.arrival(draft)),
    ) +
      card(priceList(draft)) +
      '<p class="pale">' +
      t(
        'The office reviews your route and prices before passengers can book.',
        'ခရီးစဉ်နှင့် စျေးနှုန်းကို ရုံးမှ အတည်ပြုပြီးမှ ခရီးသည်များ လက်မှတ်ဝယ်နိုင်ပါမည်။',
      ) +
      '</p>' +
      sticky(yes('submit', 'Submit for approval', 'ရုံးသို့ တင်ရန်', 'send')),
  )
}
function pending() {
  return page(
    t('Trip request', 'တင်ထားသောခရီးစဉ်'),
    'trips',
    info(D) +
      card(priceList(D)) +
      (D.stage === 'pending'
        ? '<p class="pale">' +
          t('Waiting for the office to approve TR-', 'ရုံးမှ အတည်ပြုရန် စောင့်နေသည် · TR-') +
          D.id +
          '</p>'
        : btn('duplicate', t('Revise and resubmit', 'ပြင်ပြီး ပြန်တင်ရန်'))),
  )
}
const riderStatus = (r) =>
  ({
    waiting: t('Waiting', 'စောင့်နေသည်'),
    arrived: t('Arrived', 'ရောက်ပြီ'),
    boarded: t('On board', 'တက်ပြီး'),
    absent: t('No show', 'မလာပါ'),
    dropped: t('Dropped off', 'ဆင်းပြီး'),
  })[r.state]
function payTag(r) {
  if (r.state === 'absent') return tag(riderStatus(r), 'neutral')
  return left(r)
    ? tag(r.paid + r.cash ? t('Part paid', 'တစ်စိတ်တစ်ပိုင်း') : t('Unpaid', 'မချေရသေး'), 'wait')
    : tag(t('Paid', 'ချေပြီး'))
}
function passRow(r, i, d, compact = false) {
  const place = d.stage === 'road' || d.stage === 'done' ? r.drop : r.pickup
  return (
    '<div class="row passRow">' +
    btn(
      'person:' + d.id + '-' + i,
      '<span class="seatBadge">' +
        r.id +
        '</span><div class="grow"><b>' +
        r.name +
        '</b><small>' +
        esc(place) +
        '</small></div>' +
        (d.stage === 'ready' ? payTag(r) : tag(riderStatus(r), r.state === 'waiting' ? 'neutral' : '')),
      'grow row',
    ) +
    (compact
      ? telephone(r.phone, t('Call passenger', 'ခရီးသည်ကိုခေါ်ရန်'), 'iconbtn')
      : ib('person:' + d.id + '-' + i, 'chevron-right', 'Details ' + r.name)) +
    '</div>'
  )
}
const ridersCard = (d) =>
  card(
    section(t('Passengers', 'ခရီးသည်များ'), tag(d.riders.length + ' ' + t('confirmed', 'ဦး အတည်ပြုပြီး'))) +
      '<div class="rowsCompact">' +
      d.riders.map((r, i) => passRow(r, i, d)).join('') +
      '</div>',
  )
function detail() {
  const d = D
  return page(
    t('Trip details', 'ခရီးစဉ်အသေးစိတ်'),
    previous,
    info(d) +
      (d.pending
        ? '<div class="pale">' +
          d.pending +
          ' · ' +
          t('Waiting for office approval', 'ရုံးအတည်ပြုရန် ကျန်သည်') +
          '</div>'
        : '') +
      (active(d)
        ? yes('run', 'Resume trip', 'ခရီးဆက်ရန်')
        : d.stage === 'ready'
          ? !d.riders.length
            ? '<div class="pale">' + t('Waiting for confirmed passengers', 'ခရီးသည်အတည်ပြုရန် ကျန်သည်') + '</div>'
            : yes('begin:' + d.id, 'Start pickup', 'စတင်ကြိုရန်', 'navigation')
          : yes('statement:' + d.id, 'View statement', 'ငွေရှင်းတမ်းကြည့်ရန်', 'wallet')) +
      entry('sheetOpen:' + d.id, 'printer', t('Manifest · pickups & drop-offs', 'ခရီးသည် ကြိုပို့စာရင်း')) +
      ridersCard(d) +
      card(section(t('Trip payments', 'လက်ခံရငွေ'), link('collection', t('Details', 'အသေးစိတ်'))) + tripMoney(d)) +
      card(
        entry('duplicate', 'copy', t('Duplicate trip', 'ခရီးစဉ်ပုံစံကူးမည်')) +
          entry('vehicle', 'car-front', t('Assigned vehicle', 'သတ်မှတ်ထားသောကား')) +
          entry('sos', 'siren', 'SOS') +
          entry('office', 'headphones', t('Contact office', 'ရုံးသို့ဆက်သွယ်ရန်')),
        'list',
      ),
  )
}
function tripMoney(d) {
  const m = accounts(d)
  return (
    line(t('Office received', 'ရုံးလက်ခံငွေ'), money(m.office - m.otherCash)) +
    (m.otherCash ? line(t('Previous driver cash', 'ယခင်ယာဉ်မောင်းငွေသား'), money(m.otherCash)) : '') +
    line(t('Cash collected', 'လက်ခံပြီး ငွေသား'), money(m.cash)) +
    line(t('Passenger balance', 'ခရီးသည် ပေးရန်ကျန်'), money(m.outstanding)) +
    (d.riders.some((r) => r.noShow && Finance.remaining(r) > 0)
      ? line(
          t('No-show refunds · Office', 'ပျက်ကွက်ငွေ ရုံးမှအမ်းရန်'),
          money(
            sum(
              d.riders.filter((r) => r.noShow),
              Finance.remaining,
            ),
          ),
        )
      : '')
  )
}
function mapCard() {
  if (!active(D)) return ''
  return (
    '<div class="driverGPS">' +
    Geo.panel() +
    '</div>' +
    '<div class="gps-note">' +
    t(
      'Keep this page open and your screen awake for live GPS.',
      'GPS မျှဝေရန် ဤစာမျက်နှာကို ဖွင့်ထားပြီး မျက်နှာပြင်ကို မပိတ်ပါနှင့်။',
    ) +
    ' <button class="link" hidden data-gps-help data-act="retryGps"></button></div>'
  )
}
const cashAction = (r, i) =>
  r.hold
    ? '<small>' + t('Transfer under office review', 'ငွေလွှဲစစ်ဆေးဆဲ') + '</small>'
    : r.locked
      ? btn('cash:' + i, ic('lock-keyhole', 16) + t('Cash receipt', 'ငွေပြေစာ'), 'btn full secondary')
      : left(r) && r.state !== 'absent'
        ? btn('cash:' + i, ic('banknote') + t('Collect cash', 'ငွေလက်ခံရန်') + ' · ' + fmt(left(r)))
        : ''
const waiting = (r) => ['waiting', 'arrived'].includes(r.state)
// Stop selection is independent of the passenger list order.
function run() {
  const road = D.stage === 'road'
  const r = passenger(who)
  const todo = D.riders.filter((v) => (road ? v.state === 'boarded' : waiting(v))).length
  const seen = D.riders.filter((v) => v.state === 'boarded').length
  const action = road ? t('Drop-offs', 'လိုက်ပို့ရန်') : t('Pickups', 'လိုက်ကြိုရန်')
  const choices =
    '<div class="segment">' +
    D.riders
      .map((v, i) =>
        btn(
          'stop:' + i,
          v.id +
            (v.state === 'absent'
              ? ic('x', 13)
              : (road ? v.state === 'dropped' : v.state === 'boarded')
                ? ic('check', 14)
                : ''),
          who === i ? 'on' : '',
        ),
      )
      .join('') +
    '</div>'
  let next = r.state === 'boarded' ? cashAction(r, who) : ''
  let primary = ''
  if (!road && waiting(r)) {
    primary =
      r.state === 'waiting'
        ? yes('arrive', 'Arrived', 'ရောက်ရှိပြီ', 'map-pin')
        : yes('board', 'Picked up', 'ကားပေါ်တက်ပြီး', 'check')
    next = link('absent', t('Mark no show', 'မလာကြောင်း မှတ်မည်'))
  }
  if (road && r.state === 'boarded') {
    primary = btn(
      'drop',
      ic('map-pin-check') + t('Confirm drop-off', 'ဆင်းပြီးကြောင်း အတည်ပြုရန်'),
      'btn full dark',
    )
    next = cashAction(r, who)
  }
  const stop = card(
    row(
      '<div class="row"><span class="seatBadge">' +
        r.id +
        '</span><div><h3>' +
        r.name +
        '</h3><small>' +
        r.phone +
        '</small></div></div>',
      telephone(r.phone, t('Call passenger', 'ခရီးသည်ကိုခေါ်ရန်'), 'iconbtn'),
    ) +
      feature(
        'map-pin',
        road ? r.drop : r.pickup,
        road ? t('Drop-off point', 'ဆင်းမည့်နေရာ') : t('Pickup point', 'လာကြိုရန်နေရာ'),
      ) +
      mapLink(road ? r.end : r.pin, t('Open map', 'မြေပုံဖွင့်ရန်')) +
      line('Ticket', esc(r.ticketNo)) +
      row(
        tag(riderStatus(r), 'neutral'),
        link('person:' + D.id + '-' + who, t('Passenger details', 'ခရီးသည်အသေးစိတ်')),
      ) +
      line(t('Remaining', 'ပေးရန်ကျန်'), money(left(r))) +
      next,
    'compactRun',
  )
  const end = todo
    ? btn('next', t('Next stop', 'နောက်တစ်နေရာ') + ic('arrow-right', 17), 'btn secondary full')
    : !road && seen
      ? yes('start', 'Start trip', 'ခရီးစတင်မည်', 'navigation')
      : yes('finish', 'Complete trip', 'ခရီးစဉ်ပြီးဆုံးမည်', 'flag')
  return page(
    action,
    'detail:' + D.id,
    row(route(D), tag(D.riders.length - todo + ' / ' + D.riders.length)) +
      mapCard() +
      choices +
      stop +
      row(
        link(
          'gps',
          ic('radio', 16) +
            t(D.gps ? 'Sharing location' : 'Location off', D.gps ? 'တည်နေရာမျှဝေနေသည်' : 'တည်နေရာပိတ်ထားသည်'),
        ),
        link('collection', ic('wallet', 16) + t('Cash list', 'ငွေစာရင်း')),
      ) +
      sticky(
        primary
          ? '<div class="runActions">' +
              primary +
              (todo > 1 ? ib('next', 'skip-forward', t('Next stop', 'နောက်တစ်နေရာ')) : '') +
              '</div>'
          : end,
      ),
    btn('sos', 'SOS', 'link warn'),
  )
}
function person() {
  const r = passenger(who)
  return page(
    t('Passenger', 'ခရီးသည်'),
    active(D) ? 'run' : 'detail:' + D.id,
    card(
      row(
        feature('user-round', r.id + ' · ' + r.name, r.phone),
        telephone(r.phone, t('Call passenger', 'ခရီးသည်ကိုခေါ်ရန်'), 'iconbtn'),
      ) +
        rule +
        line(t('Booking', 'လက်မှတ်'), 'BK-' + r.booking) +
        line(t('Ticket code', 'လက်မှတ်ကုဒ်'), esc(r.ticketNo)) +
        (r.receiptNo ? line(t('Receipt', 'ပြေစာ'), esc(r.receiptNo)) : '') +
        (r.note ? line(t('Note', 'မှတ်ချက်'), esc(r.note)) : '') +
        feature('circle-dot', r.pickup, t('Pickup', 'ကြိုရန်')) +
        mapLink(r.pin, t('Pickup map', 'လာကြိုရန် မြေပုံ')) +
        feature('map-pin', r.drop, t('Drop-off', 'ဆင်းရန်')) +
        mapLink(r.end, t('Drop-off map', 'ဆင်းရန် မြေပုံ')) +
        mapCard(),
    ) +
      card(
        row('<h3>' + t('Payment', 'ငွေပေးချေမှု') + '</h3>', payTag(r)) +
          riderMoney(r) +
          (active(D) && r.state === 'boarded' ? cashAction(r, who) : ''),
      ) +
      (active(D)
        ? yes('run', 'Go to map', 'မြေပုံကြည့်ရန်')
        : D.stage === 'ready'
          ? yes('begin:' + D.id, 'Start pickup', 'စတင်ကြိုရန်')
          : btn('rate', t('Passenger ratings', 'ခရီးသည် အဆင့်သတ်မှတ်ရန်'))),
  )
}
function riderMoney(r) {
  if (r.state === 'absent')
    return (
      line(t('No-show · balance', 'မလာပါ · ကျန်ငွေ'), money(0)) +
      (r.noShow && r.paid + r.cash
        ? line(t('Refund remaining', 'အမ်းရန်ကျန်'), money(Finance.remaining(r)))
        : '')
    )
  return (
    line(t('Seat fare', 'ထိုင်ခုံခ'), fmt(r.price)) +
    line(t('Parcel fee', 'ပါဆယ်ခ') + (r.parcelCount ? ' × ' + r.parcelCount : ''), fmt(r.extra)) +
    (r.discount ? line(t('Discount', 'လျှော့စျေး'), '−' + fmt(r.discount)) : '') +
    line(t('Total fare', 'စုစုပေါင်း'), money(fare(r))) +
    rule +
    line(t('Office received', 'ရုံးလက်ခံငွေ'), fmt(r.paid)) +
    line(t('Driver received', 'ယာဉ်မောင်းလက်ခံငွေ'), fmt(r.cash)) +
    line(t('Balance', 'ကျန်ငွေ'), money(left(r)))
  )
}
function collection() {
  return page(
    t('Cash collection', 'ငွေလက်ခံစာရင်း'),
    active(D) ? 'run' : 'detail:' + D.id,
    card(route(D) + tripMoney(D)) +
      D.riders
        .map((r, i) =>
          card(
            row('<b>' + r.id + ' · ' + r.name + '</b>', payTag(r)) +
              line(t('Balance', 'ပေးရန်ကျန်'), money(left(r))) +
              (r.locked || (r.state === 'boarded' && active(D))
                ? cashAction(r, i)
                : link('person:' + D.id + '-' + i, t('View details', 'အသေးစိတ်'))),
          ),
        )
        .join(''),
  )
}
function cash() {
  const r = passenger(who)
  return page(
    t('Cash collection', 'ငွေလက်ခံရန်'),
    cashReturn,
    card(row(feature('user-round', r.id + ' · ' + r.name, r.phone), payTag(r)) + rule + riderMoney(r)) +
      (r.locked
        ? card(
            feature('lock-keyhole', money(r.cash) + ' · ' + t('Recorded', 'မှတ်တမ်းတင်ပြီး'), stamp(r.recorded)) +
              line(t('Receipt', 'ပြေစာ'), esc(r.receiptNo)) +
              '<p class="pale">' +
              t(
                'This record is locked. Only office staff can correct it.',
                'အတည်ပြုပြီး မှတ်တမ်းကို ရုံးကသာ ပြင်ပေးနိုင်သည်။',
              ) +
              '</p>' +
              btn('office', t('Contact office', 'ရုံးဆက်သွယ်ရန်'), 'btn secondary full') +
              yes(cashReturn, 'Continue', 'ဆက်ရန်'),
          )
        : card(
            field(
              'amount',
              t('Cash received', 'လက်ခံရရှိငွေ') + ' (MMK)',
              left(r),
              'type="number" inputmode="numeric" min="1" max="' + left(r) + '"',
            ) +
              '<small>' +
              t(
                'Enter the actual amount. Only the office can correct confirmed cash.',
                'အမှန်ရရှိသော ပမာဏထည့်ပါ။ အတည်ပြုပြီးလျှင် ရုံးမှသာ ပြင်နိုင်သည်။',
              ) +
              '</small>' +
              btn('reviewCash', t('Confirm cash received', 'လက်ခံရရှိကြောင်း အတည်ပြုရန်')),
          )),
  )
}
function rate() {
  return page(
    t('Trip completed', 'ခရီးပြီးဆုံးပါပြီ'),
    'trips',
    card(
      '<div class="success">' +
        ic('check', 26) +
        '</div><h2 class="centertext">' +
        t('Trip completed', 'ခရီးပြီးဆုံးပါပြီ') +
        '</h2>' +
        route(D) +
        caption(D) +
        line(t('Net earnings', 'အသားတင်ဝင်ငွေ'), money(accounts(D).earned)),
    ) +
      D.riders
        .filter((r) => r.state === 'dropped')
        .map((r) =>
          card(
            row(
              '<b>' + r.id + ' · ' + r.name + '</b>',
              '<small>' + t('Rate passenger', 'အဆင့်သတ်မှတ်ရန်') + '</small>',
            ) +
              '<div class="center">' +
              [1, 2, 3, 4, 5]
                .map((n) =>
                  btn(
                    'star:' + r.id + '-' + n,
                    ic('star', 25, r.stars >= n ? 'currentColor' : 'none'),
                    'starBtn',
                    r.name + ' ' + n,
                  ),
                )
                .join('') +
              '</div>',
          ),
        )
        .join('') +
      sticky(yes('statement:' + D.id, 'View settlement', 'ငွေရှင်းတမ်းကြည့်ရန်', 'wallet')),
  )
}
const settlementLabel = (d) =>
  d.batch ? tag(t('Settled', 'ရှင်းပြီး')) : tag(t('Unsettled', 'ရှင်းရန်ကျန်'), 'wait')
let earnStart, earnEnd
function ranges() {
  if (range === 4) return completed().filter((d) => d.date >= earnStart && d.date <= earnEnd)
  return completed().filter(
    (d) =>
      [d.finished === day(), d.finished >= day(-6), d.finished.startsWith(day().slice(0, 7)), true][range],
  )
}
function statementRow(d) {
  const net = accounts(d).net - (d.settledNet || 0)
  return btn(
    'statement:' + d.id,
    '<div class="grow">' +
      route(d) +
      '<small>' +
      date(d.finished) +
      ' · #' +
      d.id +
      '</small><small>' +
      netLabel(net) +
      '</small></div><div class="end"><b>' +
      money(Math.abs(net)) +
      '</b><br>' +
      settlementLabel(d) +
      '</div>' +
      ic('chevron-right', 16),
    'tripRow full',
  )
}
function cashHistory() {
  return (live.model.recoveries || [])
    .map((x) =>
      card(
        row(
          tripCode(x.trip),
          x.batch
            ? 'STL-' + String(x.batch).padStart(4, '0')
            : x.waiting
              ? t('Under review', 'စစ်ဆေးဆဲ')
              : x.due
                ? t('Unsettled', 'ရှင်းရန်ကျန်')
                : t('Returned', 'ပြန်အမ်းပြီး'),
        ) +
          line(t('Collected', 'လက်ခံငွေ'), money(x.cash)) +
          line(t('Returned by you', 'ကိုယ်တိုင်ပြန်အမ်းငွေ'), money(x.returned)) +
          line(t('Due to office', 'ရုံးသို့ပေးရန်'), money(x.batch ? 0 : x.due)),
      ),
    )
    .join('')
}
function earn() {
  const list = ranges(),
    net = S.wallet.net
  const split = Finance.split(list.flatMap((d) => d.riders))
  const ledgers = (range === 4 ? list : completed()).filter((d) => (finTab ? d.batch : !d.batch))
  return page(
    t('Earnings', 'ဝင်ငွေ'),
    'home',
    seg(
      'range',
      t(['Today', '7 days', 'Month', 'All', 'Dates'], ['ယနေ့', '၇ ရက်', 'ယခုလ', 'အားလုံး', 'ရက်ရွေး']),
      range,
    ) +
      (range === 4
        ? '<div class="split">' +
          field('earnStart', t('Departure from', 'စထွက်ရက်မှ'), earnStart, 'type="date"') +
          field('earnEnd', t('Through', 'အထိ'), earnEnd, 'type="date"') +
          '</div>'
        : '') +
      card(
        '<div><small>' +
          t('Net earnings', 'အသားတင်ဝင်ငွေ') +
          ' · ' +
          list.length +
          t(' trips', ' ကြိမ်') +
          '</small><h1>' +
          money(earnings(list)) +
          '</h1></div>' +
          rule +
          line(t('Total received', 'စုစုပေါင်းရငွေ'), money(sum(list, (d) => accounts(d).revenue))) +
          line(t('Seats', 'ထိုင်ခုံ'), money(split.seat)) +
          line(t('Parcels', 'ပါဆယ်'), money(split.parcel)) +
          (split.extra ? line(t('Other extras', 'အပိုကြေး'), money(split.extra)) : '') +
          line(t('Commission', 'ကော်မရှင်'), money(sum(list, (d) => accounts(d).fee))) +
          line(
            t('Office received', 'ရုံးလက်ခံငွေ'),
            money(sum(list, (d) => accounts(d).office - accounts(d).otherCash)),
          ) +
          (list.some((d) => accounts(d).otherCash)
            ? line(
                t('Previous driver cash', 'ယခင်ယာဉ်မောင်းငွေသား'),
                money(sum(list, (d) => accounts(d).otherCash)),
              )
            : '') +
          line(t('Cash collected', 'ငွေသားလက်ခံ'), money(sum(list, (d) => accounts(d).cash))) +
          line(t('Outstanding', 'ကျန်ငွေ'), money(sum(list, (d) => accounts(d).outstanding))),
      ) +
      card(
        row(
          '<div><small>' +
            netLabel(net) +
            ' · ' +
            t('All unsettled', 'မရှင်းရသေးသမျှ') +
            '</small><h2>' +
            money(Math.abs(net)) +
            '</h2></div>',
          ib('payout', 'arrow-up-right', 'Payout requests'),
        ) + link('payout', t('Cash-out requests', 'ငွေထုတ်တောင်းဆိုမှုများ')),
      ) +
      '<h3>' +
      t('Settlement history', 'ငွေရှင်းတမ်းများ') +
      '</h3>' +
      cashHistory() +
      seg('finTab', t(['Unsettled', 'Settled'], ['ရှင်းရန်ကျန်', 'ရှင်းပြီး']), finTab) +
      card(
        '<div class="rowsCompact">' +
          (ledgers.map(statementRow).join('') ||
            '<small>' + t('No statements', 'ငွေရှင်းတမ်းမရှိသေးပါ') + '</small>') +
          '</div>',
      ) +
      '<small>' +
      t('Only the office can settle or reopen a statement.', 'ငွေရှင်းခြင်း၊ ပြန်ဖွင့်ခြင်းကို ရုံးမှသာ ဆောင်ရွက်နိုင်သည်။') +
      '</small>',
  )
}
function statement() {
  const a = accounts(D)
  return page(
    t('Trip statement', 'ခရီးစဉ် ငွေရှင်းတမ်း'),
    'earn',
    card(
      row(route(D), settlementLabel(D)) +
        caption(D) +
        rule +
        line(t('Total received', 'စုစုပေါင်းရငွေ'), money(a.revenue)) +
        line(t('Commission', 'ကော်မရှင်') + ' · ' + D.rate + '%', money(a.fee)) +
        line(t('Net earnings', 'အသားတင်ဝင်ငွေ'), money(a.earned)) +
        rule +
        tripMoney(D),
    ) +
      card(
        '<div><small>' +
          netLabel(a.net - (D.settledNet || 0)) +
          '</small><h1>' +
          money(Math.abs(a.net - (D.settledNet || 0))) +
          '</h1></div><div class="small">' +
          t(
            'After cash and prior settlements. See the statement for cash-out deductions.',
            'လက်ခံငွေသားနှင့် ရှင်းပြီးငွေ နုတ်ထားသည်။ ကြိုထုတ်ငွေအတွက် ငွေရှင်းတမ်းကြည့်ပါ။',
          ) +
          '</div>' +
          (D.batch
            ? entry('batch', 'receipt', D.batch)
            : '<div class="pale">' + t('Awaiting office settlement', 'ရုံးငွေရှင်းရန် စောင့်နေသည်') + '</div>'),
      ) +
      card(
        entry('collection', 'banknote', t('Passenger payments', 'ခရီးသည်ငွေစာရင်း')) +
          entry('detail:' + D.id, 'route', t('Trip details', 'ခရီးစဉ်အသေးစိတ်')) +
          entry('rate', 'star', t('Passenger ratings', 'အဆင့်သတ်မှတ်မှု')) +
          entry('earn', 'wallet', t('All settlements', 'ငွေရှင်းတမ်းအားလုံး')),
        'list',
      ),
  )
}
function batch() {
  const list = completed().filter((d) => d.batch === D.batch),
    info = S.batches.find((x) => x.id === Number(D.batch.slice(4))),
    net = info?.amount ?? sum(list, (d) => accounts(d).net)
  return page(
    D.batch,
    'statement:' + D.id,
    card(
      row(settlementLabel(D), '<small>' + date(info?.date || list[0].finished) + '</small>') +
        (info?.recoveryAmount ? line(t('Cash due to office', 'ရုံးသို့ပေးရန်'), money(info.recoveryAmount)) : '') +
        (info?.prior ? line(t('Previously settled', 'အရင်ရှင်းပြီးငွေ'), money(info.prior)) : '') +
        (info?.paid
          ? line(t('Cash-out', 'ကြိုထုတ်ငွေ') + ' #' + info.advanceIds.join(', #'), money(info.paid))
          : '') +
        line(netLabel(net), money(Math.abs(net))) +
        line(t('Confirmed by', 'အတည်ပြုသူ'), esc(business().brand)),
    ) + card(list.map(statementRow).join('')),
  )
}
function payout() {
  const { available, pending, approved, paid } = S.wallet
  return page(
    t('Cash out', 'ငွေထုတ်ရန်'),
    'earn',
    card(
      line(t('Pending', 'စောင့်ဆိုင်းဆဲ'), money(pending)) +
        line(t('Approved · reserved', 'ခွင့်ပြုပြီး · ထုတ်ရန်ကျန်'), money(approved)) +
        line(t('Paid · awaiting settlement', 'ထုတ်ပြီး · ရှင်းရန်ကျန်'), money(paid)) +
        line(t('Available to request', 'တောင်းဆိုနိုင်ငွေ'), money(available)) +
        (available
          ? field(
              'amt',
              t('Amount', 'ပမာဏ') + ' (MMK)',
              available,
              'type="number" min="1" max="' + available + '"',
            ) + btn('request', t('Request payout', 'ငွေထုတ်ရန် တောင်းဆိုမည်'))
          : '') +
        '<small>' +
        t('The office handles payouts and settlement.', 'ရုံးမှ ငွေထုတ်ပေးပြီး ငွေရှင်းမည်။') +
        '</small>',
    ) +
      S.requests
        .map((r) =>
          card(
            row('<b>' + money(r.amount) + '</b>', tag(r.status, r.status === 'Pending' ? 'wait' : '')) +
              date(r.date) +
              ' · #' +
              r.id +
              (r.reference ? ' · ' + esc(r.reference) : '') +
              (r.batch ? ' · STL-' + String(r.batch).padStart(4, '0') : ''),
          ),
        )
        .join(''),
  )
}
function profile() {
  return page(
    t('Profile', 'အကောင့်'),
    'home',
    card(
      row(
        '<div class="row g12">' +
          portrait() +
          '<div><h3>' +
          profileName() +
          '</h3><small>' +
          esc(S.phone) +
          '</small></div></div>',
        ib('edit', 'pencil', 'Edit profile'),
      ) +
        row(
          tag(t('Office verified', 'ရုံးအတည်ပြုပြီး')),
          '<b class="row star">' +
            ic('star', 16, 'currentColor') +
            esc(live.model.driver.rating || '—') +
            '</b>',
        ),
    ) +
      card(
        entry('vehicle', 'car-front', t('Assigned vehicle', 'ရုံးသတ်မှတ်ကား')) +
          entry('docs', 'file-check', t('Driving licence & NRC', 'ယာဉ်မောင်းလိုင်စင်နှင့် မှတ်ပုံတင်')) +
          entry('lang', 'globe', t('Language · English', 'ဘာသာစကား · မြန်မာ')) +
          entry('alerts', 'bell', t('Notifications', 'အသိပေးချက်များ')) +
          entry('support', 'headphones', t('Help & safety', 'အကူအညီနှင့် ဘေးကင်းရေး')) +
          entry('rules', 'file-text', t('Rules & regulations', 'စည်းမျဉ်းများ')),
        'list',
      ) +
      btn('logout', t('Log out', 'အကောင့်ထွက်ရန်'), 'btn secondary full') +
      '<a class="btn full secondary" href="/auth/?role=driver&mode=password">' +
      t('Change password', 'စကားဝှက်ပြောင်းရန်') +
      '</a>',
  )
}
function vehicleView() {
  return page(
    t('Assigned vehicle', 'သတ်မှတ်ကား'),
    'profile',
    (FileUI.find('vehicle', live.model.driver.car)?.url
      ? '<img class="carPhoto" alt="Vehicle" src="' +
        esc(FileUI.find('vehicle', live.model.driver.car).url) +
        '">'
      : '') +
      FileUI.button(t('Vehicle photo', 'ကားဓာတ်ပုံ'), 'vehicle:' + live.model.driver.car) +
      card(
        section(vehicle, tag(t('Active', 'အသုံးပြုဆဲ'))) +
          line(t('Plate', 'ကားနံပါတ်'), plate) +
          line(t('Color', 'အရောင်'), esc(live.model.vehicle.color)) +
          line(t('Seats', 'ခုံအရေအတွက်'), allSeats.length + ' · ' + live.model.vehicle.rows.join(' + ')) +
          line(t('Driver', 'ယာဉ်မောင်း'), profileName()),
      ) +
      '<p class="pale">' +
      t(
        'Vehicle assignment and seat layout are managed by the office.',
        'ကားချိတ်ဆက်ခြင်းနှင့် ထိုင်ခုံပုံစံကို ရုံးကသာ သတ်မှတ်သည်။',
      ) +
      '</p>' +
      btn('office', t('Contact office', 'ရုံးကိုဆက်သွယ်ရန်')),
  )
}
function openNotification(n) {
  if (n.topic === 'emergency') return go('support')
  const { trip, document } = n.details
  if (document || n.code === 'driverRe-upload') return FileUI.show()
  if (!S.verified) return go('verify')
  if (n.topic === 'driver') return go(['vehicleAssigned', 'vehicleUpdated'].includes(n.code) ? 'vehicle' : 'profile')
  const ride = S.trips.find((x) => x.id === trip)
  if (!ride) return go(n.topic === 'settlement' ? 'earn' : 'trips')
  return ride.stage === 'done' ? act('statement', ride.id) : openTrip(ride)
}
function profileFields(reg) {
  return (
    field('name', t('Full name', 'အမည်'), reg ? '' : S.name) +
    field('phone', t('Phone number', 'ဖုန်း'), reg ? '' : S.phone, 'type="tel"') +
    field('email', 'Email', live.me.email, 'type="email"') +
    field(
      'current',
      t('Current password', 'လက်ရှိစကားဝှက်'),
      '',
      'type="password" autocomplete="current-password"',
    ) +
    FileUI.button(t('Profile photo', 'အကောင့်ဓာတ်ပုံ'))
  )
}
function verify() {
  const held = live.model.driver.documentHold
  const approved = live.model.driver.status === 'Approved'
  const verified = ['licence', 'nrc'].every((k) => FileUI.find(k, live.user)?.status === 'Verified')
  return (
    '<main class="page stack"><div class="authLogo"><h2>' +
    (held
      ? t('Trips on hold', 'ခရီးစဉ်များ ခေတ္တရပ်ထားသည်')
      : approved
        ? t('Waiting for vehicle', 'ကားချိတ်ပေးရန် စောင့်ဆိုင်းဆဲ')
        : t('Verification pending', 'ရုံးအတည်ပြုရန် စောင့်ဆိုင်းဆဲ')) +
    '</h2></div>' +
    card(
      feature(
        'file-check',
        profileName(),
        t('Only verified drivers can submit trips.', 'အတည်ပြုပြီးမှ ခရီးစဉ်တင်နိုင်သည်။'),
      ),
    ) +
    card(
      held
        ? t(
            'Check your licence and NRC. Office must verify them before you can drive.',
            'လိုင်စင်နှင့် မှတ်ပုံတင်ကို ရုံးမှ ပြန်စစ်ပြီးမှ ခရီးဆက်နိုင်ပါမည်။',
          )
        : esc(live.model.driver.status) +
            ' · ' +
            (approved
              ? t('Contact Office to assign an active vehicle.', 'ကားချိတ်ပေးရန် ရုံးကိုဆက်သွယ်ပါ။')
              : verified
                ? t('Ask Office to approve your account.', 'အကောင့်အတည်ပြုရန် ရုံးကို ဆက်သွယ်ပါ။')
                : t(
                    'Submit your licence and NRC front for Office review.',
                    'ရုံးမှစစ်ဆေးရန် လိုင်စင်နှင့် မှတ်ပုံတင်အရှေ့ဘက် တင်ပေးပါ။',
                  )),
    ) +
    telephone(live.model.support, t('Call office', 'ရုံးသို့ ဖုန်းဆက်ရန်')) +
    link('sos', 'Emergency SOS') +
    cashHistory() +
    FileUI.button(t('Upload licence, NRC & photo', 'လိုင်စင်၊ မှတ်ပုံတင်နှင့် ဓာတ်ပုံတင်ရန်')) +
    link('logout', t('Log out', 'ထွက်ရန်')) +
    '</main>'
  )
}
const screens = {
  home,
  trips,
  create,
  prices,
  review,
  pending,
  detail,
  person,
  run,
  collection,
  cash,
  rate,
  earn,
  statement,
  batch,
  payout,
  profile,
  verify,

  vehicle: vehicleView,
  edit: () =>
    page(
      t('Edit profile', 'အကောင့်ပြင်ရန်'),
      'profile',
      card(profileFields(false) + btn('saveProfile', t('Save', 'သိမ်းရန်'))),
    ),
  support: () =>
    page(
      t('Help & safety', 'အကူအညီ'),
      'profile',
      card(
        feature(
          'phone',
          esc(business().brand),
          esc([live.model.support, business().address].filter(Boolean).join(' · ')),
        ) +
          Safety.history(true) +
          telephone(live.model.support, t('Call office', 'ရုံးကို ဖုန်းဆက်ရန်')) +
          entry('sos', 'siren', t('Emergency SOS', 'အရေးပေါ် SOS')) +
          entry('rules', 'file-text', t('Rules & regulations', 'စည်းမျဉ်းများ')),
      ),
    ),
}
function render() {
  Geo.close()
  if (!S.auth && !['login', 'signup'].includes(view)) view = 'login'
  if (S.auth && !S.verified) view = 'verify'
  document.documentElement.lang = S.my ? 'my' : 'en'
  app.innerHTML =
    live.bar() +
    header() +
    (view === 'support' ? '' : Safety.history()) +
    screens[view]() +
    (['home', 'trips', 'earn', 'profile'].includes(view) ? nav(true) : '')
  if (view === 'create') seriesEnd()
  Geo.mount()
  Tracker.sync()
  save()
}
function go(v, replace = false) {
  dlg.close()
  clearTimeout(timer)
  $('#toast').textContent = ''
  view = v
  render()
  history[replace ? 'replaceState' : 'pushState']({ view, id: D.id, who, previous, cashReturn }, '')
  window.scrollTo(0, 0)
}
function openTrip(d) {
  D = d
  who = 0
  return go(active(d) ? 'run' : ['declined', 'pending'].includes(d.stage) ? 'pending' : 'detail')
}
const value = (id) => $('#' + id)?.value.trim() || ''
const validAmount = (n) => Number.isSafeInteger(n) && n > 0 && n <= 999999999
function error(txt) {
  if (!dlg.open) return toast(txt)
  if (!$('#err')) $('.dialogbody').insertAdjacentHTML('beforeend', '<small class="warn" id="err"></small>')
  $('#err').textContent = txt
}
const ask = (title, body, action, label) =>
  popup(title, body + btn(action, label) + link('close', t('Back', 'နောက်သို့')))
function chooseNext() {
  const match = (v) => (D.stage === 'pickup' ? waiting(v) : v.state === 'boarded')
  let n = D.riders.findIndex((r, i) => i > who && match(r))
  if (n < 0) n = D.riders.findIndex(match)
  if (n >= 0) who = n
}
function act(a, b) {
  if(['dirPrev','dirNext','dirRetry'].includes(a))return Directory.change(a)
  const n = Number(b),
    r = passenger(who)
  switch (a) {
    case 'lang':
      S.my = !S.my
      break
    case 'close':
      return dlg.close()
    case 'new':
    case 'duplicate':
      if (!Business.active(business()).length)
        return toast(t('No routes open. Contact the office.', 'လမ်းကြောင်းမရှိပါ။ ရုံးကို ဆက်သွယ်ပါ။'))
      draft = empty()
      draft.car = live.model.driver.car
      setRoute(draft.from, draft.to)
      draft.date = Schedule.suggest(
        S.trips,
        { ...draft, driver: live.me.subject, car: live.model.driver.car },
        live.now(),
      )
      if (a === 'duplicate' && Business.route(business(), D))
        Object.assign(draft, {
          date: day(1),
          from: D.from,
          to: D.to,
          time: D.time,
          durationMinutes: Schedule.duration(D),
          prices: Object.fromEntries(allSeats.map((id) => [id, D.prices[id] || basePrice])),
          closed: allSeats.filter((id) => !D.prices[id] || D.closed.includes(id)),
        })
      if (a === 'duplicate')
        draft.date = Schedule.suggest(
          S.trips,
          { ...draft, driver: live.me.subject, car: live.model.driver.car },
          live.now(),
        )
      basePrice = draft.prices.B1 || Business.prices(business(), draft).seat
      return go('create')
    case 'swap':
      if (!Business.route(business(), { from: draft.to, to: draft.from }))
        return toast(t('Reverse route unavailable', 'အပြန်လမ်းကြောင်း မရှိပါ'))
      setRoute(draft.to, draft.from)
      break
    case 'prices':
      if (!Business.route(business(), draft) || !Schedule.future(draft, live.now()))
        return toast(
          t('Check route, future departure and duration.', 'လမ်းကြောင်း၊ မထွက်ရသေးသည့်အချိန်နှင့် ခရီးကြာချိန်ကို စစ်ပါ။'),
        )
      return go('prices')
    case 'setAll':
      if (!validAmount(+value('base'))) return toast(t('Enter a positive whole amount', 'ကျသင့်ငွေ ထည့်ပါ'))
      basePrice = +value('base')
      allSeats.forEach((id) => (draft.prices[id] = basePrice))
      toast(t('All seat prices updated', 'စျေးနှုန်းများပြင်ပြီး'))
      break
    case 'chair':
      return popup(
        t('Seat ', 'ထိုင်ခုံ ') + b,
        field('price', t('Fare · MMK', 'စျေးနှုန်း · ကျပ်'), draft.prices[b], 'type="number" min="1"') +
          '<label class="row"><input id="available" type="checkbox" ' +
          (draft.closed.includes(b) ? '' : 'checked') +
          '>' +
          t('Open for booking', 'ရောင်းရန်ဖွင့်မည်') +
          '</label>' +
          btn('saveSeat:' + b, t('Save seat', 'သိမ်းရန်')),
      )
    case 'saveSeat':
      if (!validAmount(+value('price'))) return error(t('Enter a valid amount', 'စျေးနှုန်းထည့်ပါ'))
      draft.prices[b] = +value('price')
      draft.closed = draft.closed.filter((id) => id !== b)
      if (!$('#available').checked) draft.closed.push(b)
      break
    case 'review':
      if (!openSeats(draft).length) return toast(t('Open at least one seat.', 'အနည်းဆုံး တစ်ခုံဖွင့်ပါ။'))
      return go('review')
    case 'submit':
      if (!Schedule.future(draft, live.now())) return toast(t('Review departure time.', 'ထွက်ချိန်ပြန်စစ်ပါ။'))
      return live.send('submit', draft, (id) => {
        D = S.trips.find((x) => x.id === id)
        draft = null
        who = 0
        tripTab = 1
        go('pending', true)
      })
    case 'open':
      previous = view === 'home' ? 'home' : 'trips'
      return openTrip(S.trips.find((d) => d.id === n))
    case 'sheetOpen':
    case 'sheetMode':
    case 'sheetPrint':
      return TripSheet.handle(a, b)
    case 'manifest':
    case 'detail':
      if (['trips', 'home'].includes(view)) previous = view
      if (n !== D.id) who = 0
      D = S.trips.find((d) => d.id === n)
      return go('detail')
    case 'begin': {
      const d = S.trips.find((d) => d.id === n)
      if (ongoing())
        return popup(
          t('Trip in progress', 'လက်ရှိခရီးစဉ်ရှိသည်'),
          t('Complete your active trip first.', 'လက်ရှိခရီးစဉ်ကို အရင်ပြီးဆုံးပါ။') +
            btn('open:' + ongoing().id, t('Resume trip', 'ခရီးဆက်မည်')),
        )
      if (d.stage !== 'ready') return
      return ask(
        t('Start pickup?', 'စတင်ကြိုမလား'),
        route(d) +
          '<p>' +
          t(
            'Allow location to share your live GPS with the office, confirmed passengers and anyone with their tracking link. You can pause at any time. Sharing stops at trip completion.',
            'GPS ခွင့်ပြုပါက ရုံး၊ ခရီးသည်နှင့် လင့်ခ်ရရှိသူများက လက်ရှိတည်နေရာကို ကြည့်နိုင်ပါမည်။ ခေတ္တပိတ်နိုင်ပြီး ခရီးပြီးလျှင် အလိုအလျောက် ရပ်ပါမည်။',
          ) +
          '</p>',
        'goPick:' + n,
        t('Start & share location', 'စတင်မျှဝေမည်'),
      )
    }
    case 'goPick':
      return live.send(a, { trip: n }, (result) => {
        D = S.trips.find((x) => x.id === n)
        who = 0
        Tracker.claim(D, result)
        go('run', true)
      })
    case 'stop':
      who = n
      break
    case 'next':
      chooseNext()
      return go('run', true)
    case 'person': {
      const [id, i] = b.split('-').map(Number),
        d = S.trips.find((v) => v.id === id)
      if (view === 'home') previous = 'home'
      D = d
      who = i
      return go('person')
    }
    case 'gps':
      return Tracker.toggle()
    case 'retryGps':
      return Tracker.toggle(true)
    case 'arrive':
    case 'board':
      return rideAction(a)
    case 'absent':
      return ask(
        t('Mark no show?', 'မလာကြောင်း မှတ်မလား'),
        r.id +
          ' · ' +
          r.name +
          '<br>' +
          t(
            'The fare is removed. Office transfers cover other riders first. Excess goes to Office for review.',
            'ခုံခ မတောင်းပါ။ ကြိုလွှဲငွေကို အခြားလိုက်ပါသူအတွက် သုံးပြီး ပိုငွေကို ရုံးက စစ်ပါမည်။',
          ),
        'absentYes',
        t('Mark no show', 'မလာကြောင်းမှတ်မည်'),
      )
    case 'absentYes':
    case 'start':
      return rideAction(a)
    case 'drop':
      if (left(r))
        return ask(
          t('Balance outstanding', 'ကျန်ငွေရှိသည်'),
          money(left(r)) + ' · ' + t('This amount will stay outstanding.', 'ပေးရန်ကျန်အဖြစ် မှတ်မည်။'),
          'dropYes',
          t('Drop off anyway', 'ဆင်းပြီးကြောင်း မှတ်မည်'),
        )
    case 'dropYes':
      return rideAction('dropYes')
    case 'finish':
      if (D.riders.some((v) => !['dropped', 'absent'].includes(v.state))) return
      return ask(
        t('Complete trip?', 'ခရီးစဉ်ပြီးပြီလား'),
        tripMoney(D) + '<small>' + t('Location sharing will stop.', 'တည်နေရာမျှဝေမှု ရပ်ပါမည်။') + '</small>',
        'finishYes',
        t('Complete trip', 'ခရီးစဉ်ပြီးဆုံးမည်'),
      )
    case 'finishYes':
      return rideAction(a, () => {
        finTab = 0
        tripTab = 2
        go('rate', true)
      })
    case 'cash':
      cashReturn = view
      who = n
      return go('cash')
    case 'reviewCash':
      amount = +value('amount')
      if (!validAmount(amount) || amount > left(r))
        return toast(t('Enter an amount between 1 and ', 'ပမာဏ ၁ မှ ') + money(left(r)))
      return ask(
        t('Confirm cash?', 'အတည်ပြုမလား'),
        '<h1>' +
          money(amount) +
          '</h1>' +
          line(r.name, r.id) +
          line(t('Balance after', 'လက်ခံပြီး ကျန်ငွေ'), money(left(r) - amount)) +
          '<small>' +
          t('This action locks the record.', 'အတည်ပြုပြီးနောက် ပြင်မရပါ။') +
          '</small>',
        'lock',
        t('Confirm & lock', 'အတည်ပြုမည်'),
      )
    case 'lock':
      return rideAction('lock', () => go('cash', true))
    case 'star': {
      const [seat, v] = b.split('-')
      return live.send(a, { trip: D.id, seat, value: +v })
    }
    case 'statement':
      D = S.trips.find((d) => d.id === n)
      who = 0
      finTab = +!!D.batch
      return go('statement')
    case 'chart': {
      const list = completed().filter((d) => d.finished === day(n - 6))
      return popup(
        date(day(n - 6)),
        '<h2>' +
          money(earnings(list)) +
          '</h2>' +
          (list.map(statementRow).join('') || t('No completed trips', 'ခရီးစဉ်မရှိပါ')),
      )
    }
    case 'tripTab':
      tripTab = n
      break
    case 'range':
      earnStart ??= day(-29)
      earnEnd ??= day()
      range = n
      break
    case 'finTab':
      finTab = n
      break
    case 'request': {
      const amt = +value('amt')
      if (!validAmount(amt) || amt > S.wallet.available) return toast(t('Check the amount', 'ပမာဏ ပြန်စစ်ပါ'))
      return live.send('request', { amount: amt }, () => go('payout', true))
    }
    case 'alerts':
      return Inbox.show()
    case 'office':
      return contactBox()
    case 'docs':
      return FileUI.show()
    case 'rules':
      return popup(
        t('Driver rules', 'ယာဉ်မောင်းစည်းကမ်း'),
        '<p>' +
          t(
            'Only operate the assigned car. The office approves trips, fares and bookings. Use passenger details only for the trip. Record the actual cash received and contact the office about corrections.',
            'ရုံးသတ်မှတ်ကားသာ အသုံးပြုပါ။ ခရီးစဉ်၊ စျေးနှုန်းနှင့် လက်မှတ်များကို ရုံးက အတည်ပြုသည်။ ခရီးသည်အချက်အလက်ကို ခရီးစဉ်အတွက်သာ သုံးပါ။ အမှန်ရငွေကို မှတ်ပြီး ပြင်ရန် ရုံးကို ဆက်သွယ်ပါ။',
          ) +
          '</p>' +
          btn('close', t('Got it', 'နားလည်ပါပြီ')),
      )
    case 'locateSOS':
      return Safety.locate()
    case 'sendSOS':
      return Safety.send()
    case 'sos':
      return Safety.open({ trip: ongoing()?.id })
    case 'logout':
      if (Tracker.sharing()) {
        Tracker.revoke()
        Tracker.stop()
      }
      sessionStorage.removeItem('evgo.avatar.' + live.me.id)
      return live.authenticate('logout')
    case 'saveProfile':
      return live.authenticate('profile', {
        name: value('name'),
        phone: value('phone'),
        email: value('email'),
        current: $('#current').value,
      })
    default:
      if (screens[a]) return go(a)
  }
  dlg.close()
  render()
}
document.addEventListener('click', (e) => {
  if (e.target === dlg) return dlg.close()
  const el = e.target.closest('[data-act]')
  if (el) act(...el.dataset.act.split(':'))
})
document.addEventListener('change', ({ target: o }) => {
  if (!['earnStart', 'earnEnd'].includes(o.id)) return
  if (o.value && o.id === 'earnStart') {
    earnStart = o.value
    if (earnStart > earnEnd) earnEnd = earnStart
  }
  if (o.value && o.id === 'earnEnd') {
    earnEnd = o.value
    if (earnEnd < earnStart) earnStart = earnEnd
  }
  render()
})
document.addEventListener('input', ({ target: o }) => {
  if (
    view === 'create' &&
    ['from', 'to', 'time', 'date', 'repeat', 'interval', 'durationMinutes'].includes(o.id)
  ) {
    if (o.id === 'from' || o.id === 'to') {
      setRoute(o.id === 'from' ? o.value : draft.from, o.id === 'to' ? o.value : draft.to)
      return render()
    }
    draft[o.id] = ['repeat', 'interval', 'durationMinutes'].includes(o.id) ? Number(o.value) : o.value
    if ($('#arrival')) $('#arrival').textContent = arrivalLabel()
  }
})
window.addEventListener('popstate', (e) => {
  dlg.close()
  const s = e.state || {},
    d = S.trips.find((x) => x.id === s.id)
  if (!d || !signedIn()) return go('home', true)
  D = d
  who = D.riders[s.who] ? s.who : 0
  previous = s.previous || 'trips'
  cashReturn = s.cashReturn || 'run'
  view = s.view
  if (
    ['login', 'signup', 'verify'].includes(view) ||
    (['create', 'prices', 'review'].includes(view) && !draft)
  )
    view = 'home'
  if (
    (view === 'pending' && !['pending', 'declined'].includes(D.stage)) ||
    (view === 'run' && !active(D)) ||
    (view === 'cash' && !active(D))
  )
    view = 'detail'
  render()
})

function rideAction(a, done) {
  const r = passenger(who)
  return live.send(
    a,
    { trip: D.id, seat: r?.id, booking: r?.booking, amount },
    done ||
      (() => {
        if (['absentYes', 'dropYes', 'start'].includes(a)) chooseNext()
        go('run', true)
      }),
  )
}
function receiveDriver(m, initial, local) {
  const previous = D
  const car = m.vehicle
  S.photo = FileUI.find('driverPhoto', live.user)?.url || ''
  S.name = m.driver.name
  S.phone = m.driver.phone
  S.verified =
    m.driver.status === 'Approved' && !m.driver.documentHold && !m.driver.accountDisabled && !!car.active
  vehicle = esc(car.model)
  plate = esc(car.plate)
  allSeats = (car.rows || []).flatMap((count, i) =>
    Array.from({ length: count }, (_, j) => String.fromCharCode(65 + i) + (j + 1)),
  )
  S.wallet = m.wallet
  S.batches = m.batches
  S.requests = m.payouts.map((x) => ({ ...x, date: x.date || day() }))
  S.trips = m.trips.map((x) => ({
    ...x,
    stage: {
      Pending: 'pending',
      Rejected: 'declined',
      Cancelled: 'declined',
      Scheduled: 'ready',
      Active: x.phase || 'road',
      Completed: 'done',
    }[x.status],
    finished: x.finished || x.date,
    batch: x.batch ? 'STL-' + String(x.batch).padStart(4, '0') : '',
    closed: Object.keys(x.prices).filter((k) => !x.prices[k]),
    riders: x.riders.map((r) => ({
      ...r,
      id: r.seat,
      state:
        r.state || (x.status === 'Completed' ? 'dropped' : x.status === 'Active' ? 'boarded' : 'waiting'),
      locked: r.locked || !!r.cash,
      recorded: r.recorded,
      name: esc(r.name),
      phone: esc(r.phone),
      pickup: esc(r.pickup),
      drop: esc(r.drop),
    })),
  }))
  const wanted = initial ? +params.get('trip') : previous.id
  const match = S.trips.find((d) => d.id === wanted)
  D = match || ongoing() || S.trips[0] || { id: 0, riders: [] }
  if (!D.riders[who]) who = 0
  if (draft && ['create', 'prices', 'review'].includes(view) &&
      (draft.car !== m.driver.car || !car.active ||
       allSeats.length !== Object.keys(draft.prices).length || allSeats.some((id) => !(id in draft.prices)))) {
    draft = null
    toast(t('Vehicle or seats changed. Start a new trip.', 'ကား သို့မဟုတ် ထိုင်ခုံပြောင်းသွားပါသည်။ ခရီးစဉ်အသစ် ပြန်စပါ။'))
    return go('home', true)
  }
  if (initial) {
    if (match && S.verified) return match.stage === 'done' ? go('statement', true) : openTrip(match)
    return go('home', true)
  }
  if (!local) {
    if (view === 'batch' && !D.batch) view = 'statement'
    if (!ongoing()) Tracker.stop()
    if (view === 'verify' && S.verified) view = 'home'
    if (previous.id && !match) view = 'home'
    if (view === 'pending' && D.stage === 'ready') {
      view = 'detail'
      tripTab = 0
    }
    if (['detail', 'run', 'person', 'cash', 'collection'].includes(view) && D.stage === 'declined')
      view = 'pending'
    if (['run', 'person', 'cash'].includes(view) && !D.riders[who]) view = 'detail'
    if (['create', 'prices', 'review', 'edit', 'signup', 'login'].includes(view) && S.verified) return
  }
  render()
}
live.start('', receiveDriver, () => dlg.open || document.activeElement.matches('input,select,textarea'))
