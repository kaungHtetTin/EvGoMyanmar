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
const allSeats = ['A1', 'B1', 'B2', 'C1', 'C2', 'C3']
const day = (offset = 0) => Schedule.day(offset, live.now())
const date = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', month: 'short', day: 'numeric' })
function save() {
  localStorage.setItem('evgo.office.preferences', JSON.stringify({ my: S.my }))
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
function btn(action, label, cl = 'btn', hint = '', disabled = false) {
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

const key = 'evgo.office.v1'
const clone = structuredClone,
  sum = (list, fn) => list.reduce((n, v) => n + fn(v), 0),
  find = (list, id) => list.find((d) => d.id == id)
const code = (prefix, id) => prefix + '-' + String(id).padStart(4, '0')
const areas = [
  'overview',
  'trips',
  'bookings',
  'map',
  'drivers',
  'cars',
  'people',
  'payments',
  'settlements',
  'reports',
  'support',
  'staff',
  'settings',
  'activity',
]
const policies = [
  'Manage drivers',
  'Manage vehicles',
  'Manage trips',
  'Approve trips',
  'Manage bookings',
  'Verify transfers',
  'Correct cash',
  'Refund payments',
  'Settle trips',
  'Reopen settlements',
  'Manage payouts',
  'Manage users',
  'Manage support',
  'Export reports',
  'Manage settings',
  'Manage staff',
  'Manage expenses',
  'Delete & restore drivers',
  'Delete & restore vehicles',
]
const permissionKeys = [
  'driver',
  'car',
  'trip',
  'approve',
  'book',
  'pay',
  'cash',
  'refund',
  'settle',
  'reopen',
  'payout',
  'user',
  'manageSupport',
  'export',
  'manageSettings',
  'manageStaff',
  'expense',
  'driverArchive',
  'carArchive',
]
const defLayout = ['A1', 'B1', 'B2', 'C1', 'C2', 'C3']
const layoutFor = (rows) =>
  rows.flatMap((n, i) => Array.from({ length: n }, (_, j) => String.fromCharCode(65 + i) + (j + 1)))
const names = () =>
  t(
    [
      'Overview',
      'Trips',
      'Bookings',
      'Live map',
      'Drivers',
      'Vehicles',
      'Passengers',
      'Payments',
      'Settlements',
      'Reports',
      'Support',
      'Staff & roles',
      'Settings',
      'Activity log',
    ],
    [
      'ခြုံငုံကြည့်ရန်',
      'ခရီးစဉ်များ',
      'လက်မှတ်များ',
      'တိုက်ရိုက်မြေပုံ',
      'ယာဉ်မောင်းများ',
      'ကားများ',
      'ခရီးသည်များ',
      'ငွေလက်ခံမှု',
      'ငွေရှင်းတမ်း',
      'အစီရင်ခံစာ',
      'အကူအညီ',
      'ဝန်ထမ်းနှင့် လုပ်ပိုင်ခွင့်',
      'ဆက်တင်',
      'လုပ်ဆောင်ချက်များ',
    ],
  )
const areaIcon = [
  'layout-dashboard',
  'route',
  'ticket',
  'map',
  'badge-check',
  'car-front',
  'users',
  'credit-card',
  'wallet',
  'chart-column',
  'headphones',
  'shield-check',
  'settings',
  'list-clock',
]
const dataSeat = (seat, price) => ({
  seat,
  price,
  name: '',
  phone: '',
  pickup: '',
  drop: '',
  pin: null,
  end: null,
  extra: 0,
  discount: 0,
  paid: 0,
  cash: 0,
  canceled: false,
  refund: 0,
})
const fare = (r) => r.price + r.extra - r.discount
const living = (b) => b.riders.filter((r) => !r.canceled)
const remain = (r) => fare(r) - r.paid - r.cash
const due = (b) => sum(b.riders.filter(Finance.billable), remain)
const total = (b) => sum(b.riders.filter(Finance.billable), fare)
let S
let view = 'overview',
  filter = '',
  query = '',
  limit = 20,
  period = 7,
  payTab = 0,
  settleTab = 0,
  driverFilter = 0,
  chosen = [],
  mapTrip = 0,
  tripDraft,
  bookDraft,
  seatIndex = 0,
  carRows,
  timer,
  files = {}
const drv = (id) => find(S.drivers, id),
  car = (id) => find(S.cars, id),
  trip = (id) => find(S.trips, id),
  book = (id) => find(S.bookings, id)
const actor = () => find(S.staff, S.actor),
  role = () => find(S.roles, actor().role)
const can = (k) => role().access.includes(k)
let bookingSource, tripBookings
function db(d) {
  if (bookingSource !== S.bookings) {
    bookingSource = S.bookings
    tripBookings = new Map()
    for (const b of bookingSource) {
      if (!tripBookings.has(b.trip)) tripBookings.set(b.trip, [])
      tripBookings.get(b.trip).push(b)
    }
  }
  return tripBookings.get(d.id) || []
}
const manifest = (d) => db(d).flatMap((b) => living(b))
const occupied = (d, except) =>
  db(d)
    .filter((b) => b.id !== except)
    .flatMap((b) => living(b).map((r) => r.seat))
const free = (d, except) =>
  Object.keys(d.prices).filter((id) => d.prices[id] && !occupied(d, except).includes(id))
const holdReason = (v) =>
  v?.accountDisabled
    ? t('Account disabled', 'အကောင့်ပိတ်ထားသည်')
    : v?.documentHold
      ? t('Documents under review', 'စာရွက်စာတမ်းစစ်ဆေးဆဲ')
      : ''
function bookable(d, existing = false) {
  return (
    Schedule.open(d, live.now()) &&
    (existing || !!Business.route(S.business, d)) &&
    !holdReason(drv(d.driver)) &&
    !Schedule.conflict(S.trips, d)
  )
}
function scheduleIssue(d) {
  if (['Scheduled', 'Active', 'Pending'].includes(d.status) && holdReason(drv(d.driver)))
    return t('On hold · ', 'ခေတ္တရပ် · ') + holdReason(drv(d.driver))
  if (!['Pending', 'Scheduled'].includes(d.status)) return ''
  if (!Business.route(S.business, d)) return t('Route paused', 'လမ်းကြောင်း ပိတ်ထားသည်')
  if (!Schedule.future(d, live.now())) return t('Departure closed', 'ထွက်ချိန်ကျော်ပြီ')
  const clash = Schedule.conflict(S.trips, d)
  return clash ? t('Overlap · ', 'အချိန်ထပ် · ') + code('TR', clash.id) : ''
}
const openTrips = () => S.trips.filter((d) => ['Scheduled', 'Active'].includes(d.status))
const counts = () => [
  S.drivers.filter((d) => d.status === 'Pending').length,
  S.trips.filter((d) => d.status === 'Pending').length,
  S.bookings.filter((b) => b.status === 'Pending').length,
  S.slips.filter((s) => s.status === 'Pending').length,
]
// Commission is fixed per trip. Only confirmed, uncanceled receipts enter settlements.
function account(d) {
  const rows = db(d)
    .filter((b) => b.status === 'Confirmed')
    .flatMap(living)
  const { office, cash, otherCash } = Finance.collections(rows, d.driver),
    gross = office + cash,
    fee = Math.round((gross * d.rate) / 100)
  return {
    gross,
    otherCash,
    fee,
    cash,
    office,
    net: office - fee,
    earned: gross - fee,
    prior: d.settledNet ?? 0,
    remaining: sum(
      rows.filter((r) => r.state !== 'absent'),
      remain,
    ),
  }
}
const value = (id) => $('#' + id)?.value.trim() || ''
const number = (id) => Number(value(id))
const valid = (n) => Number.isSafeInteger(n) && n >= 0 && n < 1e10
const idFor = (list) => Math.max(0, ...list.map((v) => v.id)) + 1
const title = (area) => names()[areas.indexOf(area)]
const path = (d) => `<span class="path">${esc(d.from)} ${ic('arrow-right', 15)} ${esc(d.to)}</span>`
const sub = (top, under) => `<div class="sub"><b>${top}</b><small>${under}</small></div>`
const av = (name, img) =>
  img
    ? `<img class="av" src="${img}" alt="">`
    : `<span class="av color${name.length % 4}">${esc(
        name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2),
      )}</span>`
const person = (d) =>
  `<div class="row">${av(d.name, (S.drivers.includes(d) && FileUI.find('driverPhoto', d.id)?.url) || '')}${sub(esc(d.name), d.id === 0 ? esc(d.phone) : telephone(d.phone))}</div>`
const statusMap = {
  Pending: 'စောင့်ဆိုင်းဆဲ',
  Approved: 'အတည်ပြုပြီး',
  Confirmed: 'အတည်ပြုပြီး',
  Scheduled: 'ထွက်ရန်ရှိ',
  Active: 'လက်ရှိ',
  Completed: 'ပြီးဆုံး',
  Cancelled: 'ပယ်ဖျက်ပြီး',
  Rejected: 'ငြင်းပြီး',
  Settled: 'ရှင်းပြီး',
  Unsettled: 'ရှင်းရန်ကျန်',
  Paid: 'ချေပြီး',
  Unpaid: 'မချေရသေး',
  Partial: 'တစ်စိတ်တစ်ပိုင်း',
  Verified: 'စစ်ပြီး',
  Suspended: 'ရပ်ထားသည်',
  Archived: 'ဖျက်ထားသည်',
  Disabled: 'ပိတ်ထားသည်',
  Banned: 'ပိတ်ထားသည်',
  'Re-upload': 'ပြန်တင်ရန်',
}
const badge = (s) =>
  tag(
    '<i></i>' + t(s, statusMap[s] || s),
    ['Pending', 'Unsettled', 'Partial', 'Re-upload', 'Open'].includes(s)
      ? 'wait'
      : ['Rejected', 'Cancelled', 'Banned', 'Archived', 'Suspended', 'Unpaid', 'Disabled', 'SOS'].includes(s)
        ? 'red'
        : ['Scheduled', 'Completed', 'Requested'].includes(s)
          ? 'blue'
          : '',
  )
const paid = (b) =>
  living(b).length && !b.riders.some(Finance.billable)
    ? t('No-show', 'မလာပါ')
    : due(b) === 0
      ? 'Paid'
      : due(b) < total(b)
        ? 'Partial'
        : 'Unpaid'
const action = (a, l, i = 'plus', c = 'btn') => btn(a, ic(i, 16) + l, c)
const secondary = (a, v) => btn(a, v, 'btn secondary')
const danger = (a, v) => btn(a, v, 'btn danger')
const more = (a, l = t('View all', 'အားလုံး')) => link(a, l + ic('chevron-right', 15))
const panel = (label, body, extra = '', cl = '') =>
  `<section class="card panel ${cl}">${row(`<h3>${label}</h3>`, extra, 'phead')}${body}</section>`
const fields = (...v) => `<div class="fields">${v.join('')}</div>`
const field = (id, l, v = '', props = '') =>
  `<label>${l}<input id="${id}" maxlength="110" value="${esc(v)}" ${props}></label>`
const num = (id, l, v) => field(id, l, v, 'type="number" inputmode="numeric" min="0"')
const select = (id, label, arr, v) =>
  `<label>${label}<select id="${id}">${arr.map(([k, name]) => `<option value="${esc(k)}" ${k == v ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`
const box = (id, label, checked) =>
  `<label class="row check"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}>${label}</label>`
const area = (id, l, v = '') => `<label>${l}<textarea id="${id}" maxlength="800">${esc(v)}</textarea></label>`
const actrow = (...items) => `<div class="actions">${items.join('')}</div>`
const info = (s) => `<div class="hint">${s}</div>`
const empty = (s = t('No matching records', 'စာရင်းမရှိပါ')) => `<div class="empty">${ic('inbox', 25)}${s}</div>`
function toast(s) {
  clearTimeout(timer)
  $('#toast').textContent = s
  timer = setTimeout(() => ($('#toast').textContent = ''), 2500)
}
function flash(msg) {
  if (dlg.open) {
    $('#error').textContent = msg
    $('#error').scrollIntoView({ block: 'nearest' })
  } else toast(msg)
}
function popup(l, content, footer = '', wide = false) {
  detailView = null
  dlg.className = wide ? 'wide' : ''
  dlg.innerHTML = `${row('<h2>' + l + '</h2>', ib('close', 'x', 'Close'), 'dhead')}<div class="dbody stack">${content}<div id="error" role="alert"></div></div>${footer ? `<div class="dfoot">${footer}</div>` : ''}`
  if (!dlg.open) dlg.showModal()
  dlg.scrollTop = 0
}
function record(msg) {
  officeMessage = msg
  save()
  live.status('Saving…')
}
function finish(msg) {
  record(msg)
  dlg.close()
  render()
}
function ask(l, msg, a, ok) {
  popup(
    l,
    `<p>${msg}</p>`,
    actrow(secondary('close', t('Back', 'နောက်သို့')), btn(a, ok || t('Confirm', 'အတည်ပြုရန်'))),
  )
}
function table(headers, rows, cls = '') {
  return rows.length
    ? `<div class="scroll"><table class="${cls}"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((cells) => `<tr>${cells.map((c, i) => `<td data-label="${esc(headers[i].includes('<') ? '' : headers[i])}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : empty()
}
const tabs = (k, labels, n) =>
  `<div class="tabs">${labels.map((v, i) => btn(k + ':' + i, v, i === n ? 'on' : '')).join('')}</div>`
const listHeader = (title, s, extra = '') =>
  row(`<div><h1>${title}</h1><small>${s}</small></div>`, extra, 'heading')
const pendingViews = ['drivers', 'trips', 'bookings', 'payments']
function sidebar() {
  const nums = counts()
  return `<aside><div class="brandbox">${live.logo()}<span>Office</span>${ib('menu', 'x', 'Close menu', 'mobile')}</div><div class="navScroll">${areas
    .map((k, i) => {
      if (!can(k)) return ''
      const labels = {
        0: t('Workspace', 'လုပ်ငန်း'),
        4: t('Management', 'စီမံခန့်ခွဲမှု'),
        7: t('Finance', 'ငွေစာရင်း'),
        10: t('Administration', 'စနစ်'),
      }
      const n = nums[pendingViews.indexOf(k)]
      return (
        (labels[i] ? `<h4>${labels[i]}</h4>` : '') +
        btn(
          'go:' + k,
          ic(areaIcon[i], 18) + title(k) + (n ? `<span class="num">${n}</span>` : ''),
          view === k ? 'nav on' : 'nav',
        )
      )
    })
    .join('')}</div></aside><button class="shade" aria-label="Close" data-act="menu"></button>`
}
function openNotification(n) {
  if (n.details.issue && can('support')) return act('issue', n.details.issue)
  const d = n.details
  if (d.document && can('drivers')) return FileUI.show('driver:' + d.driver)
  if (d.driver && can('drivers') && drv(d.driver)) return showDriver(drv(d.driver))
  if (d.batch && can('settlements') && find(S.batches, d.batch)) return act('batch', d.batch)
  if (d.payout && can('settlements')) return go('settlements')
  if (d.slip && can('payments') && find(S.slips, d.slip)) return slip(find(S.slips, d.slip))
  if (d.booking && can('bookings') && book(d.booking)) return showBook(book(d.booking))
  if (n.topic === 'payment' && can('payments')) return go('payments')
  if (d.trip && can('trips') && trip(d.trip)) return showTrip(trip(d.trip))
}
function header() {
  return `<header>${ib('menu', 'menu', 'Menu', 'mobile')}<div class="mobile">${live.logo()}</div>${btn('search', ic('search') + t('Search trips, passengers, drivers…', 'ခရီးစဉ်၊ ခရီးသည်၊ ယာဉ်မောင်းရှာရန်') + '<kbd>⌘ K</kbd>', 'search')}<div class="row tools">${ib('search', 'search', 'Search', 'mobile')}${btn('lang', ic('globe', 17) + (S.my ? 'မြန်မာ' : 'EN'), 'language')}${btn('notifications', ic('bell', 20) + Inbox.badge(), 'bell', 'Notifications')}${btn('account', av(actor().name) + sub(esc(actor().name), esc(role().name)) + ic('chevron-down', 15), 'me', 'Account')}</div></header>`
}

const series = (n) =>
  Array.from({ length: n }, (_, i) => {
    const v = day(i + 1 - n),
      tr = S.trips.filter((x) => x.date === v && ['Active', 'Completed'].includes(x.status)),
      a = tr.map(account)
    return {
      date: v,
      trips: tr.length,
      gross: sum(a, (r) => r.gross),
      fee: sum(a, (r) => r.fee),
      bookings: S.bookings.filter((b) => b.date === v && b.status !== 'Cancelled').length,
    }
  })
function plot(data, small = false) {
  const max = Math.max(1, ...data),
    step = Math.ceil(max / 400000) * 100000,
    top = small ? max : step * 4
  const height = small ? 32 : 184,
    width = small ? 89 : 660
  const points = data.map((n, i) => [
    (width * i) / (data.length - 1),
    height - (n / (top || 1)) * (small ? 0.96 : 1) * height,
  ])
  const path = points.reduce(
    (s, [x, y], i) =>
      i
        ? s +
          ` C${(points[i - 1][0] + x) / 2},${points[i - 1][1]} ${(points[i - 1][0] + x) / 2},${y} ${x},${y}`
        : `M0,${y}`,
    '',
  )
  return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" class="${small ? 'spark' : 'plot'}"><defs><linearGradient id="shade${small}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".21"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs><path d="${path} V${height} H0Z" fill="url(#shade${small})"/><path d="${path}" vector-effect="non-scaling-stroke" stroke="currentColor" fill="none" stroke-width="${small ? 1.7 : 2.6}"/></svg>`
}
function chart() {
  const arr = series(period),
    vals = arr.map((a) => a.gross),
    step = Math.max(1, Math.ceil(Math.max(...vals) / 400000)) * 100000
  return panel(
    `${t('Revenue overview', 'ရငွေပြဇယား')} <span class="amount">${fmt(sum(arr, (r) => r.gross))} <small>MMK</small></span>`,
    `<div class="chartbody"><div class="chart">${[4, 3, 2, 1, 0].map((n) => `<div class="gridline" style="top:${100 - n * 25}%"><span>${n ? fmt((step * n) / 1000) + 'k' : '0'}</span></div>`).join('')}${plot(vals)}${arr
      .map((a, i) => {
        const show = period === 7 || i === period - 1 || (i % Math.ceil(period / 6) === 0 && i < period - 3)
        return btn(
          'daily:' + a.date,
          `<i style="top:${100 - (a.gross / (step * 4)) * 100}%"></i>${show ? `<span>${date(a.date).slice(-6)}</span>` : ''}`,
          'point',
          a.date + ' · ' + money(a.gross),
        ).replace('<button', `<button style="left:${(100 * i) / (period - 1)}%;width:${90 / period}%"`)
      })
      .join('')}</div></div>`,
    select(
      'period',
      '',
      [7, 14, 30].map((n) => [n, t('Last ' + n + ' days', n + ' ရက်')]),
      period,
    ),
    'chartpanel',
  )
}
const imageCity = (d) => `<img class="thumb" alt="" src="assets/${Business.picture(d.to)}.png">`
function tripTable(list, brief = false) {
  return table(
    t(
      ['Trip', 'Driver', 'Departure', 'Seats', 'Status', ''],
      ['ခရီးစဉ်', 'ယာဉ်မောင်း', 'ထွက်ချိန်', 'ခုံ', 'အခြေအနေ', ''],
    ),
    list.map((d) => {
      const n = manifest(d).length,
        m = Object.values(d.prices).filter(Boolean).length
      return [
        btn('trip:' + d.id, imageCity(d) + sub(path(d), code('TR', d.id)), 'row item'),
        sub(esc(drv(d.driver).name), esc(car(d.car).plate)),
        sub(d.time, d.date === day() ? t('Today', 'ယနေ့') : date(d.date)),
        `<div class="capacity">${n} / ${m}<progress value="${n}" max="${m}"></progress></div>`,
        scheduleIssue(d) ? sub(badge(d.status), scheduleIssue(d)) : badge(d.status),
        brief
          ? ib('trip:' + d.id, 'chevron-right', 'Open trip')
          : link(
              'trip:' + d.id,
              t(d.status === 'Pending' ? 'Review' : 'Details', d.status === 'Pending' ? 'စစ်ရန်' : 'အသေးစိတ်'),
            ),
      ]
    }),
  )
}
const newBooking = () => (can('book') ? action('newBook', t('New booking', 'လက်မှတ်တင်ရန်'), 'plus') : '')
const newTrip = () =>
  can('trip') ? action('newTrip', t('New trip', 'ခရီးစဉ်တင်ရန်'), 'plus', 'btn secondary') : ''
function overview() {
  const nums = counts(),
    recent = series(7),
    today = recent.at(-1),
    active = S.trips.filter((d) => d.status === 'Active')
  const pending = t(
    ['Driver verification', 'Trip approvals', 'Booking requests', 'Payment verification'],
    ['ယာဉ်မောင်း စစ်ဆေးရန်', 'ခရီးစဉ် အတည်ပြုရန်', 'လက်မှတ် အတည်ပြုရန်', 'ငွေလွှဲ စစ်ဆေးရန်'],
  )
  const stats = [
    ['bookings', 'ticket', t('Bookings today', 'ယနေ့လက်မှတ်'), today.bookings, 'bookings'],
    ['trips', 'route', t('Active trips', 'လက်ရှိခရီးစဉ်'), active.length, 'trips'],
    ['reports', 'wallet', t('Revenue today', 'ယနေ့ရငွေ'), today.gross, 'gross'],
    ['settlements', 'chart-no-axes-combined', t('Commission', 'ကော်မရှင်'), today.fee, 'fee'],
  ]
  const cards = stats
    .map(([k, i, l, n, col], j) =>
      btn(
        'go:' + k,
        `<div class="row"><span class="tile color${j}">${ic(i, 18)}</span>${l}</div><div class="statNum">${fmt(n)}${j > 1 ? ' <small>MMK</small>' : ''}</div><div class="statFoot"><span>${j === 0 ? nums[2] + ' ' + t('pending', 'စောင့်နေ') : j === 1 ? S.trips.filter((x) => x.date === day() && x.status === 'Scheduled').length + ' ' + t('scheduled', 'ထွက်ရန်') : j === 2 ? t('Collected', 'လက်ခံပြီး') : t('Today', 'ယနေ့')}</span>${plot(
          recent.map((v) => v[col]),
          true,
        )}</div>`,
        'card stat ink' + j,
      ),
    )
    .join('')
  return (
    listHeader(
      t('Dashboard', 'ခြုံငုံကြည့်ရန်'),
      new Date().toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      actrow(newTrip(), newBooking()),
    ) +
    `<div class="stats">${cards}</div><div class="duo">${chart()}${panel(t('Needs attention', 'စစ်ဆေးရန်'), `<div class="queue">${pending.map((v, i) => btn('queue:' + i, `<span class="tile color${[1, 2, 0, 3][i]}">${ic(['user-round-check', 'route', 'ticket', 'credit-card'][i])}</span><b>${v}</b><span class="num">${nums[i]}</span>${ic('chevron-right', 16)}`, 'qitem')).join('')}</div>`, tag(sum(nums, (n) => n) + ' ' + t('pending', 'ခု'), 'wait'))}</div>` +
    panel(
      t('Today’s trips', 'ယနေ့ခရီးစဉ်များ'),
      tripTable(
        openTrips()
          .filter((x) => x.date === day())
          .slice(0, 6),
        true,
      ),
      more('go:trips'),
    )
  )
}
function filtered(list, fn) {
  const q = query.trim().toLowerCase()
  return list.filter(
    (v) => (!filter || v.status === filter) && (!q || String(fn(v)).toLowerCase().includes(q)),
  )
}
function directoryPage(description, actions, list, show, opts = [], addon = '') {
  const paged=['bookings','trips','activity'].includes(view)
  const size=view==='activity'?S.activityCount??list.length:list.length
  const count = paged&&(query||filter)?'':`<span class="num">${size}</span>`
  return (
    listHeader(
      title(view) + ' ' + count,
      description,
      `<div class="directoryTools">${directoryFilters(opts, addon)}${actions}</div>`,
    ) + `<section class="card panel directory">${paged?Directory.page(view,list,show,{q:query.trim(),status:filter,count:size}):directoryRows(list, show)}</section>`
  )
}
function directoryFilters(opts, addon) {
  return `<div class="filters">${addon}${opts.length ? select('filter', '', [['', t('All statuses', 'အားလုံး')], ...opts.map((v) => [v, t(v, statusMap[v] || v)])], filter) : ''}<input type="search" id="query" maxlength="96" aria-label="Filter" placeholder="${t('Filter…', 'ရှာရန်')}" value="${esc(query)}"></div>`
}
function directoryRows(list, show) {
  return (
    show(list.slice(0, limit)) +
    (list.length > limit
      ? `<div class="center pad">${secondary('more', t('Show more', 'ထပ်ကြည့်ရန်'))}</div>`
      : '')
  )
}
function directory(title, list, show, opts = [], addon = '') {
  return panel(
    `${title} <span class="num">${list.length}</span>`,
    directoryRows(list, show),
    directoryFilters(opts, addon),
  )
}
const driverOpts = () =>
  S.drivers
    .filter((d) => d.status === 'Approved' && !holdReason(d) && d.car && car(d.car).active)
    .map((d) => [d.id, d.name + ' · ' + car(d.car).plate])
const vehicleOpts = (d) =>
  S.cars
    .filter((v) => v.id === d.car || (v.active && !S.drivers.some((x) => x.car === v.id)))
    .map((v) => [v.id, v.plate + ' · ' + v.model + (v.active ? '' : t(' · Disabled', ' · ပိတ်ထားသည်'))])
function drivers() {
  return directoryPage(
    t('Verify drivers and assign vehicles', 'ယာဉ်မောင်းအတည်ပြုပြီး ကားချိတ်ရန်'),
    can('driver') ? action('newDriver', t('Add driver', 'ယာဉ်မောင်းထည့်ရန်')) : '',
    filtered(
      S.drivers.filter((d) => filter === 'Archived' || d.status !== 'Archived').reverse(),
      (d) => [d.id, d.name, d.phone, d.licence, d.nrc, car(d.car)?.plate],
    ),
    (list) =>
      table(
        t(['Driver', 'Vehicle', 'Commission', 'Status', ''], ['ယာဉ်မောင်း', 'ကား', 'ကော်မရှင်', 'အခြေအနေ', '']),
        list.map((d) => [
          person(d),
          d.car ? esc(car(d.car).plate) : '—',
          (d.rate ?? S.rate) + '%',
          d.status !== 'Archived' && holdReason(d) ? tag(holdReason(d), 'wait') : badge(d.status),
          more('driver:' + d.id, d.status === 'Pending' ? t('Review', 'စစ်ရန်') : t('Details', 'အသေးစိတ်')),
        ]),
      ),
    ['Pending', 'Approved', 'Re-upload', 'Rejected', 'Suspended', 'Banned', 'Archived'],
  )
}
const carArchiveAccess = () => can('cars') && can('car') && (role().id === 1 || can('carArchive'))
const vehicleStatus = (v) => (v.archive ? 'Archived' : v.active ? 'Active' : 'Disabled')
const assignedTo = (id) => S.drivers.find((d) => d.car === id)
function cars() {
  const assigned = new Map(S.drivers.filter((d) => d.car).map((d) => [d.car, d.name]))
  const list = S.cars
    .filter((v) => !v.archive || filter === 'Archived')
    .reverse()
    .map((v) => ({ ...v, status: vehicleStatus(v) }))
  return directoryPage(
    t('Seat layouts and driver assignments', 'ထိုင်ခုံပုံစံနှင့် ယာဉ်မောင်းချိတ်ဆက်မှု'),
    can('car') ? action('car:0', t('Add vehicle', 'ကားထည့်ရန်')) : '',
    filtered(list, (v) => [v.id, v.model, v.plate, v.color, assigned.get(v.id)]),
    (rows) =>
      table(
        t(
          ['Vehicle', 'Plate', 'Color', 'Seats', 'Driver', ''],
          ['ကား', 'နံပါတ်', 'အရောင်', 'ခုံ', 'ယာဉ်မောင်း', ''],
        ),
        rows.map((v) => [
          sub(esc(v.model), badge(v.status)),
          esc(v.plate),
          esc(v.color),
          layoutFor(v.rows).length,
          esc(assigned.get(v.id) || '—'),
          actrow(
            link('vehicle:' + v.id, t('Details', 'အသေးစိတ်')),
            can('car') && !v.archive ? link('car:' + v.id, t('Edit', 'ပြင်ရန်')) : '',
          ),
        ]),
      ),
    ['Active', 'Disabled', 'Archived'],
  )
}
function showVehicle(v) {
  if (!v || !can('cars')) return denied()
  const driver = assignedTo(v.id)
  const photo = FileUI.find('vehicle', v.id)
  const editable = can('car') && !v.archive
  const canAssign = editable && manageDriver() && (v.active || driver)
  const choices = S.drivers
    .filter((d) => d === driver || (v.active && !d.car && d.status === 'Approved' && !holdReason(d)))
    .map((d) => [d.id, d.name + ' · ' + d.phone])
  const seats = layoutFor(v.rows)
  const preview = v.rows
    .map((_, i) => {
      const letter = String.fromCharCode(65 + i)
      return row(
        '<b>' + letter + '</b>',
        '<div class="row">' +
          (i ? '' : ic('car-front')) +
          seats
            .filter((seat) => seat.startsWith(letter))
            .map((id) => tag(id))
            .join('') +
          '</div>',
      )
    })
    .join('')
  popup(
    t('Vehicle details', 'ကားအသေးစိတ်') + ' · #' + v.id,
    row(sub(esc(v.model), esc(v.plate) + ' · ' + esc(v.color)), badge(vehicleStatus(v))) +
      (photo?.url
        ? '<img class="vehiclePreview" alt="' + esc(v.plate) + '" src="' + esc(photo.url) + '">'
        : '') +
      (photo || editable ? FileUI.button(t('Vehicle photo', 'ကားဓာတ်ပုံ'), 'vehicle:' + v.id) : '') +
      card(row('<b>' + t('Seat layout', 'ထိုင်ခုံပုံစံ') + '</b>', tag(seats.length)) + preview) +
      (v.archive
        ? info(
            t('Archived', 'ဖျက်ထားသည်') +
              ' · ' +
              esc(v.archive.at.slice(0, 10)) +
              ' · ' +
              esc(v.archive.reason),
          )
        : line(
            t('Driver', 'ယာဉ်မောင်း'),
            driver
              ? can('drivers')
                ? link('driver:' + driver.id, esc(driver.name))
                : esc(driver.name)
              : t('Unassigned', 'မချိတ်ရသေးပါ'),
          )) +
      (canAssign && choices.length
        ? fields(
            select(
              'vehicleDriver',
              t('Assign driver', 'ယာဉ်မောင်းချိတ်ရန်'),
              [[0, t('Unassigned', 'မချိတ်ထားပါ')], ...choices],
              driver?.id || 0,
            ),
            actrow(secondary('assignCar:' + v.id, t('Save assignment', 'ချိတ်ဆက်မှုသိမ်းရန်'))),
          )
        : '') +
      (editable && carArchiveAccess() && (!driver || manageDriver())
        ? actrow(btn('deleteCar:' + v.id, t('Delete vehicle', 'ကားဖျက်ရန်'), 'link record-delete'))
        : ''),
    v.archive
      ? carArchiveAccess()
        ? btn('restoreCarConfirm:' + v.id, t('Restore vehicle', 'ကားပြန်ယူရန်'))
        : ''
      : editable
        ? btn('car:' + v.id, t('Edit vehicle & layout', 'ကားနှင့် ထိုင်ခုံပြင်ရန်'))
        : '',
  )
}
function confirmVehicle(v, restore) {
  if (!carArchiveAccess() || !v || !!v.archive !== restore) return denied()
  const driver = assignedTo(v.id)
  if (driver && !manageDriver()) return denied()
  popup(
    restore ? t('Restore vehicle?', 'ကားပြန်ယူမလား။') : t('Delete vehicle?', 'ကားဖျက်မလား။'),
    sub(esc(v.plate), esc(v.model)) +
      (restore
        ? info(
            t(
              'Restores the previous active or disabled status without assigning a driver.',
              'မူလ အသုံးပြုမှုအခြေအနေအတိုင်း ပြန်ယူမည်။ ယာဉ်မောင်း ပြန်ချိတ်ပေးရပါမည်။',
            ),
          )
        : (driver ? line(t('Driver to unassign', 'ချိတ်ဆက်မှုဖြုတ်မည့် ယာဉ်မောင်း'), esc(driver.name)) : '') +
          info(
            t(
              'The vehicle moves to Archived. Its plate, photo, seats and trip history are retained.',
              'ဖျက်ထားသည့်စာရင်းသို့ ပြောင်းပါမည်။ ကားနံပါတ်၊ ဓာတ်ပုံ၊ ထိုင်ခုံနှင့် ခရီးစဉ်မှတ်တမ်းများ ကျန်ပါမည်။',
            ),
          ) +
          area('vehicleReason', t('Reason · up to 250 characters', 'အကြောင်းရင်း · စာလုံး ၂၅၀ အထိ'))),
    actrow(
      secondary('vehicle:' + v.id, t('Cancel', 'မလုပ်တော့ပါ')),
      restore
        ? btn('restoreCar:' + v.id, t('Restore vehicle', 'ကားပြန်ယူရန်'))
        : danger('archiveCar:' + v.id, t('Delete vehicle', 'ကားဖျက်ရန်')),
    ),
  )
}
function submitVehicle(a, id) {
  const payload = { ref: id }
  if (!can('cars') || !can('car')) return denied()
  if (a === 'saveCar') {
    const model = value('model'),
      plate = value('plate'),
      color = value('color')
    if (!model || !plate || !color) return flash(t('Complete the vehicle details.', 'ကားအချက်အလက် စုံအောင်ဖြည့်ပါ။'))
    payload.vehicle = { model, plate, color, rows: carRows, active: $('#enabled').checked }
    if (files.carPhoto) payload.attachments = { vehicle: files.carPhoto }
  } else if (a === 'assignCar') {
    if (!manageDriver()) return denied()
    payload.driver = number('vehicleDriver')
    if (payload.driver === (assignedTo(id)?.id || 0)) return flash(managementError('No changes to save.'))
  } else {
    if (!carArchiveAccess()) return denied()
    if (a === 'archiveCar') {
      payload.reason = value('vehicleReason')
      if (!payload.reason || payload.reason.length > 250)
        return flash(t('Enter a reason up to 250 characters.', 'အကြောင်းရင်းကို စာလုံး ၂၅၀ အတွင်း ဖြည့်ပါ။'))
    }
  }
  const revision = live.revision
  live.send(
    a,
    payload,
    (saved) => {
      files = {}
      dlg.close()
      if (a === 'restoreCar' || (!id && view === 'cars')) go('cars')
      if (a === 'restoreCar' || a === 'assignCar') showVehicle(car(saved))
      toast(
        a === 'archiveCar'
          ? t('Vehicle moved to Archived', 'ကားကို ဖျက်ထားသည့်စာရင်းသို့ ရွှေ့ပြီးပါပြီ')
          : t('Vehicle saved', 'ကားအချက်အလက် သိမ်းပြီးပါပြီ'),
      )
    },
    (message) => {
      if (live.revision !== revision || !can('cars') || !can('car')) dlg.close()
      flash(managementError(message))
    },
  )
}
function trips() {
  if (Operations.show()) return Operations.board()
  const list=[...S.trips].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  return directoryPage(
    t('Publish trips and review driver submissions', 'ခရီးစဉ်တင်ရန်နှင့် စစ်ဆေးရန်'),
    actrow(Operations.toggle(), newTrip(), newBooking()),
    list,
    tripTable,
    ['Pending', 'Scheduled', 'Active', 'Completed', 'Cancelled', 'Rejected'],
  )
}
function bookingTable(list) {
  return table(
    t(
      ['Booking', 'Trip', 'Seats', 'Fare (MMK)', 'Booking', 'Payment', ''],
      ['လက်မှတ်', 'ခရီးစဉ်', 'ခုံများ', 'စျေးနှုန်း', 'အခြေအနေ', 'ငွေပေးချေမှု', ''],
    ),
    list.map((b) => {
      const d = trip(b.trip)
      return [
        sub(esc(b.owner), code('BK', b.id) + ' · ' + b.source),
        sub(path(d), date(d.date) + ' · ' + d.time),
        living(b)
          .map((r) => r.seat)
          .join(', ') || '—',
        fmt(total(b)),
        badge(b.status),
        b.status === 'Cancelled' ? '—' : badge(paid(b)),
        link('book:' + b.id, b.status === 'Pending' ? t('Review', 'စစ်ရန်') : t('Details', 'အသေးစိတ်')),
      ]
    }),
  )
}
function bookings() {
  return directoryPage(
    t('App and phone reservations', 'ဖုန်းနှင့် အက်ပ်မှ လက်မှတ်များ'),
    actrow(secondary('opsLookup', t('Phone history', 'ဖုန်းဖြင့်ရှာရန်')), newBooking()),
    [...S.bookings].reverse(),
    bookingTable,
    ['Pending', 'Confirmed', 'Cancelled'],
  )
}
function passengers() {
  const unique = new Map()
  for (const b of S.bookings) for (const r of b.riders) unique.set(r.phone, r)
  return [...unique.values()]
}
function people() {
  return directoryPage(
    t('Profiles and trip history', 'ခရီးသည်နှင့် မှတ်တမ်းများ'),
    '',
    filtered(passengers(), (r) => [r.name, r.phone]),
    (list) =>
      table(
        t(['Passenger', 'Trips', 'Status', ''], ['ခရီးသည်', 'ခရီးစဉ်', 'အခြေအနေ', '']),
        list.map((r) => [
          person(r),
          passengerHistory(r.phone).length,
          badge(S.blocked[r.phone] || 'Active'),
          more('passenger:' + r.phone, t('Profile', 'ကိုယ်ရေး')),
        ]),
      ),
  )
}
const passengerHistory = (phone) =>
  S.bookings.filter((b) => b.riders.some((r) => r.phone === phone)).reverse()
function locationPanel() {
  const active = openTrips().filter((d) => d.status === 'Active'),
    cur = active.find((d) => d.id === mapTrip) || active[0]
  if (!cur) return listHeader(title(view), '') + empty()
  mapTrip = cur.id
  return (
    listHeader(
      title(view),
      t('Select a trip to follow its driver', 'ကားတည်နေရာကြည့်ရန် ခရီးစဉ်ရွေးပါ'),
      tag(active.length + ' ' + t('active', 'စီး')),
    ) +
    '<div class="duo maps">' +
    Geo.panel() +
    card(
      select(
        'live',
        t('Active trip', 'ခရီးစဉ်'),
        active.map((d) => [d.id, car(d.car).plate + ' · ' + drv(d.driver).name]),
        cur.id,
      ) +
        path(cur) +
        tag(
          code('TR', cur.id) +
            ' · ' +
            (cur.phase === 'pickup' ? t('Picking up', 'ကြိုနေသည်') : t('On trip', 'ခရီးစဉ်တွင်')),
        ) +
        person(drv(cur.driver)) +
        link('trip:' + cur.id, t('Trip details', 'အသေးစိတ်')) +
        rule +
        manifest(cur)
          .map((r) => sub(r.seat + ' · ' + esc(r.name), esc(r.pickup) + ' → ' + esc(r.drop)))
          .join(''),
    ) +
    '</div>'
  )
}
function payments() {
  const pending = S.slips.filter((v) => v.status === 'Pending').reverse()
  const methods = S.methods.filter((m) => m.active)
  const cash = S.bookings
    .flatMap((b) => b.riders.filter((r) => r.cash > 0).map((r) => ({ ...r, b })))
    .reverse()
  const refunds = S.bookings
    .flatMap((b) =>
      (b.fareCredit ? [...b.riders, b.fareCredit] : b.riders)
        .filter((r) => (r.canceled || r.noShow) && r.paid + r.cash > 0)
        .map((r) => ({ ...r, b })),
    )
    .reverse()
  const summary = card(
    tabs(
      'payTab',
      t(['Transfers', 'Cash', 'Refunds', 'Methods'], ['ငွေလွှဲ', 'ငွေသား', 'ပြန်အမ်း', 'လက်ခံနည်း']),
      payTab,
    ),
    'flat',
  )
  const screens = [
    () =>
      directory(
        t('Office transfers', 'ငွေလွှဲစာရင်း'),
        filtered([...S.slips].reverse(), (s) => [
          s.id,
          s.booking,
          s.method,
          s.reference || '',
          book(s.booking).owner,
        ]),
        (list) =>
          table(
            t(
              ['Payment', 'Passenger', 'Method', 'Amount', 'Status', ''],
              ['ပြေစာ', 'ခရီးသည်', 'နည်းလမ်း', 'ပမာဏ', 'အခြေအနေ', ''],
            ),
            list.map((s) => [
              sub(code('PAY', s.id), s.date),
              sub(
                esc(book(s.booking).owner),
                code('BK', s.booking) +
                  (book(s.booking).status === 'Cancelled' ? ' · ' + t('Cancelled', 'ပယ်ဖျက်ပြီး') : ''),
              ),
              esc(s.method),
              money(s.amount),
              badge(s.status),
              more('slip:' + s.id, t('Review', 'စစ်ရန်')),
            ]),
          ),
        ['Pending', 'Verified', 'Rejected', 'Re-upload'],
      ),
    () =>
      directory(
        t('Driver cash', 'ယာဉ်မောင်း လက်ခံငွေ'),
        filtered(cash, (r) => [r.b.id, r.name, drv(r.cashDriver ?? trip(r.b.trip).driver).name]),
        (list) =>
          table(
            t(['Booking', 'Driver', 'Cash', 'Remaining', ''], ['လက်မှတ်', 'ယာဉ်မောင်း', 'ငွေသား', 'ကျန်ငွေ', '']),
            list.map((r) => [
              sub(esc(r.name), code('BK', r.b.id) + ' · ' + r.seat),
              esc(drv(r.cashDriver ?? trip(r.b.trip).driver).name),
              money(r.cash),
              r.canceled
                ? badge('Cancelled')
                : r.state === 'absent'
                  ? tag(t('No-show', 'မလာပါ'))
                  : money(remain(r)),
              !Finance.billable(r) ? '—' : link('cash:' + r.b.id + '-' + r.seat, t('View / correct', 'စစ်ရန်')),
            ]),
          ),
      ),
    () =>
      directory(
        t('Manual refunds', 'ပြန်အမ်းငွေ'),
        filtered(refunds, (r) => [r.name, r.b.id]),
        (list) =>
          table(
            t(
              ['Booking', 'Seat', 'Received', 'Refund due', 'Refunded', 'Remaining', ''],
              ['လက်မှတ်', 'ခုံ', 'လက်ခံငွေ', 'အမ်းရန်', 'အမ်းပြီး', 'ကျန်ငွေ', ''],
            ),
            list.map((r) => [
              sub(esc(r.name), code('BK', r.b.id)),
              r.noShow ? sub(r.seat, t('No-show', 'မလာပါ')) : r.seat,
              money(r.cash + r.paid),
              money(Finance.target(r)),
              money(r.refund || 0),
              money(Finance.remaining(r)),
              link(
                'refund:' + r.b.id + '-' + r.seat,
                Finance.remaining(r) ? t('Refund', 'ပြန်အမ်းမည်') : t('History', 'မှတ်တမ်း'),
              ),
            ]),
          ),
      ),
    () =>
      panel(
        t('Payment methods', 'လက်ခံနည်းများ'),
        table(
          t(['Provider', 'Account', 'Phone', 'Status', ''], ['နည်းလမ်း', 'အကောင့်', 'ဖုန်း', 'အခြေအနေ', '']),
          S.methods.map((m) => [
            esc(m.name),
            esc(m.account),
            esc(m.phone),
            badge(m.active ? 'Active' : 'Disabled'),
            link('method:' + m.id, t('Edit', 'ပြင်ရန်')),
          ]),
        ),
        action('method:0', t('Add method', 'ထည့်ရန်')),
      ),
  ]
  return (
    listHeader(
      title(view),
      `${pending.length} ${t('awaiting verification', 'စစ်ရန်ကျန်')} · ${methods.length} ${t('active methods', 'နည်းလမ်း')}`,
      action('record', t('Record payment', 'လက်ခံငွေထည့်ရန်')),
    ) +
    summary +
    screens[payTab]()
  )
}
const direction = (v) =>
  v > 0
    ? t('Office → Driver', 'ရုံး → ယာဉ်မောင်း')
    : v < 0
      ? t('Driver → Office', 'ယာဉ်မောင်း → ရုံး')
      : t('Balanced', 'ရှင်းရန်မရှိ')
const completed = () => S.trips.filter((d) => d.status === 'Completed')
const netOf = (arr) => sum(arr, (d) => account(d).net)
function planFor(selected) {
  const list = settlementRows()
  const wallet = Finance.wallet(
    sum(list, (d) => account(d).net - (d.settledNet ?? 0)),
    S.payouts.filter((x) => x.driver === driverFilter),
    S.recoveries.filter((x) => x.driver === driverFilter),
  )
  return { ...Finance.settlement(wallet, selected.map(account), selected.length === list.length), wallet }
}
function settlementDetails(plan) {
  return (
    (plan.recoveryAmount
      ? line(
          t('Cash due to office', 'ရုံးသို့ပေးရန်') +
            ' · ' +
            plan.recoveryTrips.map((id) => code('TR', id)).join(', '),
          money(plan.recoveryAmount),
        )
      : '') +
    (plan.prior ? line(t('Previously settled', 'အရင်ရှင်းပြီးငွေ'), money(plan.prior)) : '') +
    (plan.paid
      ? line(t('Cash-out paid', 'ထုတ်ပေးပြီးငွေ') + ' #' + plan.advanceIds.join(', #'), money(plan.paid))
      : '') +
    line(
      '<b>' + t('Final amount', 'အမှန်တကယ်ရှင်းငွေ') + ' · ' + direction(plan.amount) + '</b>',
      money(Math.abs(plan.amount)),
    )
  )
}
const breakdown = (arr, accounts = arr.map(account)) => {
  const total = sum(accounts, (x) => x.net)
  return (
    line(t('Office received', 'ရုံးလက်ခံငွေ'), money(sum(accounts, (x) => x.office - (x.otherCash || 0)))) +
    (accounts.some((x) => x.otherCash)
      ? line(t('Previous driver cash', 'ယခင်ယာဉ်မောင်းလက်ခံငွေ'), money(sum(accounts, (x) => x.otherCash || 0)))
      : '') +
    line(t('Driver cash', 'ငွေသား'), money(sum(accounts, (x) => x.cash))) +
    line(t('Gross revenue', 'စုစုပေါင်းရငွေ'), money(sum(accounts, (x) => x.gross))) +
    line(t('Commission', 'ကော်မရှင်'), money(sum(accounts, (x) => x.fee))) +
    line(t('Driver earnings', 'ယာဉ်မောင်းဝင်ငွေ'), money(sum(accounts, (x) => x.earned))) +
    line(t('Passenger balance', 'ခရီးသည်ကျန်ငွေ'), money(sum(accounts, (x) => x.remaining || 0))) +
    rule +
    line(t('Net before adjustments', 'မနုတ်မီ အသားတင်'), money(total))
  )
}
function settlementRows() {
  return completed()
    .filter((d) => !d.batch && d.driver === driverFilter)
    .reverse()
}
function settlements() {
  const available = completed().filter((d) => !d.batch)
  if (!driverFilter)
    driverFilter =
      S.recoveries.find((x) => x.due && !x.batch)?.driver || available.at(-1)?.driver || S.drivers[0]?.id || 1
  const list = settlementRows(),
    picks = list.filter((d) => chosen.includes(d.id)),
    plan = planFor(picks),
    net = plan.amount
  const options = S.drivers
    .filter(
      (d) =>
        d.status === 'Approved' ||
        S.recoveries.some((x) => x.driver === d.id) ||
        completed().some((v) => v.driver === d.id),
    )
    .map((d) => [d.id, d.name + ' · ' + available.filter((v) => v.driver === d.id).length])
  const cashRows = S.recoveries.filter((x) => x.driver === driverFilter)
  const cashTable = cashRows.length
    ? table(
        t(
          ['Trip', 'Collected', 'Returned by driver', 'Due to office', 'Status'],
          ['ခရီးစဉ်', 'ရငွေ', 'ယာဉ်မောင်းအမ်းငွေ', 'ရုံးသို့ပေးရန်', 'အခြေအနေ'],
        ),
        cashRows.map((x) => [
          code('TR', x.trip),
          money(x.cash),
          money(x.returned),
          money(x.batch ? 0 : x.due),
          x.batch
            ? link('batch:' + x.batch, code('STL', x.batch))
            : x.waiting
              ? badge('Pending')
              : x.due
                ? t('Included below', 'အောက်တွင်ပါဝင်သည်')
                : badge('Completed'),
        ]),
      )
    : ''
  const selectDriver = select('driverFilter', '', options, driverFilter)
  const body =
    settleTab === 0
      ? panel(
          t('Unsettled trips', 'ရှင်းရန်ကျန်'),
          info(
            t('Reserved', 'တောင်းဆိုထားငွေ') +
              ' · ' +
              money(plan.wallet.pending + plan.wallet.approved) +
              ' / ' +
              t('Paid advances', 'ကြိုထုတ်ပြီးငွေ') +
              ' · ' +
              money(plan.wallet.paid),
          ) +
            cashTable +
            table(
              [
                `<input type="checkbox" id="all" aria-label="Select all" ${list.length && list.length === picks.length ? 'checked' : ''}>`,
                ...t(
                  ['Trip', 'Revenue', 'Commission', 'Driver cash', 'Net to driver', ''],
                  ['ခရီးစဉ်', 'ရငွေ', 'ကော်မရှင်', 'ငွေသား', 'အသားတင်', ''],
                ),
              ],
              list.map((d) => {
                const a = account(d)
                return [
                  `<input type="checkbox" aria-label="Trip ${d.id}" data-trip="${d.id}" ${chosen.includes(d.id) ? 'checked' : ''}>`,
                  sub(path(d), date(d.date) + ' · #' + d.id) +
                    (db(d).some(Finance.holdsSettlement)
                      ? tag(t('No-show review', 'ပျက်ကွက်ငွေ စစ်ရန်'), 'wait')
                      : ''),
                  a.remaining ? sub(fmt(a.gross), t('Due ', 'ကျန်ငွေ ') + fmt(a.remaining)) : fmt(a.gross),
                  sub(fmt(a.fee), d.rate + '%'),
                  fmt(a.cash),
                  `<b class="${a.net - a.prior < 0 ? 'negative' : 'green'}">${fmt(a.net - a.prior)}</b>`,
                  link('trip:' + d.id, t('Details', 'အသေးစိတ်')),
                ]
              }),
              'checks',
            ) +
            row(
              sub(
                plan.blocked
                  ? t('Check cash-outs', 'ငွေထုတ်စာရင်းစစ်ပါ')
                  : direction(net) + ' · ' + money(Math.abs(net)),
                picks.length + t(picks.length === 1 ? ' trip selected' : ' trips selected', ' ခရီးရွေးထားသည်'),
              ),
              btn(
                'settle',
                t('Mark as settled', 'ရှင်းပြီးမှတ်ရန်'),
                'btn',
                '',
                (!picks.length && !plan.recoveryAmount) || !can('settle'),
              ),
              'pad settlementFoot',
            ),
          selectDriver,
        )
      : settleTab === 1
        ? directory(
            t('Settlement history', 'ငွေရှင်းမှတ်တမ်း'),
            filtered([...S.batches].reverse(), (s) => [s.id, drv(s.driver).name, s.date]),
            (list) =>
              table(
                t(
                  ['Statement', 'Driver', 'Trips', 'Net amount', 'Status', ''],
                  ['စာရင်း', 'ယာဉ်မောင်း', 'ခရီးစဉ်', 'ငွေ', 'အခြေအနေ', ''],
                ),
                list.map((s) => {
                  const n = s.amount ?? (s.totals ? sum(s.totals, (x) => x.net) : netOf(s.ids.map(trip)))
                  return [
                    sub(code('STL', s.id), s.date),
                    esc(drv(s.driver).name),
                    new Set([...s.ids, ...(s.recoveryTrips || [])]).size,
                    sub(money(Math.abs(n)), direction(n)),
                    badge(s.reopened ? 'Reopened' : 'Settled'),
                    more('batch:' + s.id, t('View', 'ကြည့်ရန်')),
                  ]
                }),
              ),
          )
        : panel(
            t('Payout requests', 'ငွေထုတ်ရန် တောင်းဆိုမှုများ'),
            table(
              t(['Driver', 'Amount', 'Status', ''], ['ယာဉ်မောင်း', 'ငွေ', 'အခြေအနေ', '']),
              S.payouts.map((p) => [
                person(drv(p.driver)),
                money(p.amount),
                badge(p.status),
                p.batch
                  ? link('batch:' + p.batch, code('STL', p.batch))
                  : link('payout:' + p.id, t('Review', 'စစ်ရန်')),
              ]),
            ),
          )
  return (
    listHeader(
      title(view),
      t('Driver earnings and payment reconciliation', 'ယာဉ်မောင်းနှင့် ငွေရှင်းတမ်း'),
      link('go:settings', ic('settings', 15) + t('Commission', 'ကော်မရှင်')),
    ) +
    card(
      tabs('settleTab', t(['Unsettled', 'Settled', 'Cash-out'], ['ရှင်းရန်ကျန်', 'ရှင်းပြီး', 'ငွေထုတ်ရန်']), settleTab),
      'flat',
    ) +
    body
  )
}
function reports() {
  return Reports.screen()
}
function settings() {
  const section = OfficeConfig.content()
  return (
    listHeader(title(view), t('Office preferences', 'ရုံးစီမံရန်')) +
    OfficeConfig.navigation() +
    (section ||
      `<div class="even"><div class="stack">${card(`<h3>${t('Commission & pricing', 'ကော်မရှင်နှင့်စျေးနှုန်း')}</h3>` + num('rate', t('Default commission (%)', 'မူလကော်မရှင် (%)'), S.rate) + info(t('Applies to new trips. Set an individual override in Drivers.', 'ခရီးအသစ်များအတွက်သာ။ ယာဉ်မောင်းအလိုက် သီးခြားသတ်မှတ်နိုင်သည်။')) + entry('go:drivers', 'users', t('Driver rates', 'ယာဉ်မောင်းအလိုက်')) + fields(num('min', t('Min fare (0 = off)', 'အနိမ့်ဆုံး (0 ပိတ်)'), S.min), num('max', t('Max fare (0 = off)', 'အမြင့်ဆုံး (0 ပိတ်)'), S.max)) + btn('saveRate', t('Save pricing', 'စျေးနှုန်းသိမ်းရန်')))}${card(entry('methods', 'credit-card', t('Payment methods', 'ငွေလက်ခံနည်းများ')) + entry('promo', 'ticket-percent', t('Promo codes', 'လျှော့စျေးကုဒ်များ')))}</div>${card(`<h3>${t('Policies & contacts', 'စည်းမျဉ်းနှင့်ဆက်သွယ်ရန်')}</h3>` + area('rules', t('Rules and cancellations', 'စည်းကမ်းနှင့် ပယ်ဖျက်ခြင်း'), S.rules) + area('refunds', t('Refund policy', 'ငွေပြန်အမ်းမူဝါဒ'), S.refunds) + fields(field('support', t('Support phone', 'အကူအညီဖုန်း'), S.support), field('emergency', t('Emergency phone', 'အရေးပေါ်ဖုန်း'), S.emergency)) + btn('savePolicies', t('Save changes', 'သိမ်းရန်')))}</div>`)
  )
}
function staff() {
  return (
    listHeader(
      title(view),
      t('Access and permissions', 'လုပ်ပိုင်ခွင့် စီမံရန်'),
      actrow(
        ...(role().id === 1
          ? [
              secondary('accounts', t('User accounts', 'အကောင့်များ')),
              secondary('role:0', t('New role', 'ရာထူးအသစ်')),
            ]
          : []),
        can('manageStaff') ? action('staff:0', t('Add staff', 'ဝန်ထမ်းအသစ်')) : '',
      ),
    ) +
    panel(
      t('Office staff', 'ဝန်ထမ်းများ'),
      table(
        t(['Name', 'Role', 'Status', ''], ['အမည်', 'ရာထူး', 'အခြေအနေ', '']),
        S.staff.map((s) => [
          sub(esc(s.name), esc(s.email)),
          esc(find(S.roles, s.role).name),
          badge(s.active ? 'Active' : 'Disabled'),
          s.id !== 1 && s.id !== S.actor && can('manageStaff')
            ? link('staff:' + s.id, t('Edit', 'ပြင်ရန်'))
            : '',
        ]),
      ),
    ) +
    panel(
      t('Role permissions', 'လုပ်ပိုင်ခွင့်များ'),
      table(
        t(['Role', 'Permissions', ''], ['ရာထူး', 'လုပ်ပိုင်ခွင့်', '']),
        S.roles.map((r) => [
          esc(r.name),
          r.access.length,
          role().id === 1 ? link('role:' + r.id, t('Permissions', 'ကြည့်ရန်')) : '',
        ]),
      ),
    )
  )
}
function activity() {
  return directoryPage(
    t('Account activity and financial changes', 'အကောင့်နှင့် ငွေစာရင်းမှတ်တမ်း'),
    '',
    S.logs,
    (list) =>
      table(
        t(['Date & time', 'Staff', 'Action'], ['နေ့နှင့်အချိန်', 'ဝန်ထမ်း', 'လုပ်ဆောင်ချက်']),
        list.map((l) => [
          esc(l.at),
          sub(esc(l.user), l.actorId ? esc(l.kind) + ' #' + l.actorId : ''),
          esc(l.text),
        ]),
      ),
  )
}
function support() {
  const priority = (v) => (v.kind === 'SOS' && v.status !== 'Resolved' ? (v.status === 'Open' ? 0 : 1) : 2)
  const reviews = S.bookings.filter((b) => b.rating).reverse()
  return (
    listHeader(
      title(view),
      t('Tickets, alerts and feedback', 'အကူအညီနှင့် အကြံပြုချက်'),
      action('announce', t('Announcement', 'ကြေညာချက်'), 'megaphone'),
    ) +
    panel(
      t('Support tickets', 'အကူအညီတောင်းဆိုမှု'),
      table(
        t(['Type', 'From', 'Issue', 'Status', ''], ['အမျိုးအစား', 'ပို့သူ', 'အကြောင်း', 'အခြေအနေ', '']),
        S.issues
          .slice()
          .sort((a, b) => priority(a) - priority(b) || b.id - a.id)
          .map((i) => [
            badge(i.kind) + ' #' + i.id,
            sub(esc(i.name), esc(i.role)),
            sub(esc(i.text), stamp(i.createdAt)),
            badge(i.status),
            more('issue:' + i.id, t('Review', 'စစ်ရန်')),
          ]),
      ),
    ) +
    panel(
      t('Recent ratings', 'သုံးသပ်ချက်များ'),
      table(
        t(['Passenger', 'Driver', 'Rating', ''], ['ခရီးသည်', 'ယာဉ်မောင်း', 'အဆင့်', '']),
        reviews
          .slice(0, 6)
          .map((b) => [
            esc(b.owner),
            esc(drv(trip(b.trip).driver).name),
            '★ ' + b.rating + ' / 5',
            link('book:' + b.id, code('BK', b.id)),
          ]),
      ),
    ) +
    panel(
      t('Announcements', 'ကြေညာချက်များ'),
      S.announcements.length
        ? table(
            ['Audience', 'Message'],
            S.announcements.map((a) => [a.to, esc(a.text)]),
          )
        : empty(),
    )
  )
}

const upload = (id, l) =>
  `<label>${l}<input type="file" id="${id}" accept="image/png,image/jpeg,image/webp"></label>`
const pic = (src) => (src ? `<img class="receipt" src="${esc(src)}" alt="Preview">` : '')
const manageDriver = () => can('drivers') && can('driver')
const archiveAccess = () => manageDriver() && (role().id === 1 || can('driverArchive'))
function driverForm(d) {
  files = {}
  const label = (key) => d?.[key] === 'Pending review' ? '' : d?.[key] || ''
  return popup(
    d ? t('Edit driver', 'ယာဉ်မောင်း အချက်အလက်ပြင်ရန်') : t('Add driver', 'ယာဉ်မောင်းထည့်ရန်'),
    fields(
      field('name', t('Name', 'အမည်'), d?.name),
      field('phone', t('Phone', 'ဖုန်း'), d?.phone, 'type="tel"'),
      field('lic', t('Licence', 'လိုင်စင်'), label('licence')),
      field('nrc', t('NRC', 'မှတ်ပုံတင်'), label('nrc')),
    ) +
      (d
        ? info(t(
            'Changing the phone signs the driver out. Changing licence or NRC details requires another document review.',
            'ဖုန်းပြောင်းပါက ယာဉ်မောင်း ပြန်ဝင်ရပါမည်။ လိုင်စင် သို့မဟုတ် မှတ်ပုံတင်နံပါတ် ပြောင်းပါက စာရွက်စာတမ်း ပြန်စစ်ရပါမည်။',
          ))
        : upload('licenceImg', t('Licence image', 'လိုင်စင်ဓာတ်ပုံ')) +
          upload('nrcImg', t('NRC image', 'မှတ်ပုံတင်ဓာတ်ပုံ')) +
          upload('nrcBack', t('NRC · Back', 'မှတ်ပုံတင် အနောက်')) +
          upload('photo', t('Profile photo', 'ဓာတ်ပုံ')) +
          info(t('Verify the licence and NRC before approval.', 'အတည်မပြုမီ လိုင်စင်နှင့် မှတ်ပုံတင်စစ်ပေးပါ။'))),
    actrow(
      secondary(d ? 'driver:' + d.id : 'close', t('Cancel', 'မလုပ်တော့ပါ')),
      d ? btn('saveDriver:' + d.id, t('Save changes', 'ပြင်ဆင်ချက်သိမ်းရန်'))
        : btn('addDriver', t('Create driver', 'သိမ်းရန်')),
    ),
  )
}
function driverConfirmation(d, restore) {
  return popup(
    restore ? t('Restore driver?', 'ယာဉ်မောင်းကို ပြန်ယူမလား။') : t('Delete driver?', 'ယာဉ်မောင်းကို ဖျက်မလား။'),
    person(d) + (restore
      ? info(t('Restores the profile without a vehicle. Review the status before assigning trips.',
          'ကားချိတ်ဆက်မှုမပါဘဲ ပြန်ယူပါမည်။ ခရီးစဉ်မပေးမီ အခြေအနေကို ပြန်စစ်ပါ။'))
      : info(t('This signs the driver out, blocks login and releases the vehicle. History is kept. Restore from the Archived filter.',
          'အကောင့်ဝင်ခွင့်ပိတ်ပြီး ကားချိတ်ဆက်မှု ဖြုတ်ပါမည်။ မှတ်တမ်းများ ကျန်ရှိပြီး ဖျက်ထားသည့်စာရင်းမှ ပြန်ယူနိုင်ပါသည်။')) +
        area('archiveReason', t('Reason · up to 250 characters', 'အကြောင်းရင်း · စာလုံး ၂၅၀ အထိ'))),
    actrow(
      secondary('driver:' + d.id, t('Cancel', 'မလုပ်တော့ပါ')),
      restore ? btn('restoreDriver:' + d.id, t('Restore driver', 'ပြန်ယူရန်'))
        : danger('archiveDriver:' + d.id, t('Delete driver', 'ဖျက်ရန်')),
    ),
  )
}
function managementError(message) {
  if (!S.my) return message
  return ({
    'Resolve pending, scheduled or active trips first.': 'စောင့်ဆိုင်းဆဲ၊ ထွက်ရန်ရှိ၊ လက်ရှိခရီးစဉ်များကို အရင်ရှင်းပါ။',
    'Settle trips, outstanding cash and payouts first.': 'ခရီးစဉ်ငွေရှင်းတမ်း၊ လက်ကျန်ငွေနှင့် ငွေထုတ်မှုများကို အရင်ရှင်းပါ။',
    'Phone already registered. Check active and archived drivers.': 'ဖုန်းနံပါတ် ရှိပြီးသားပါ။ လက်ရှိနှင့် ဖျက်ထားသည့်စာရင်းတွင် စစ်ပါ။',
    'Verify the licence and NRC in Files before approving this driver.': 'ဖိုင်များထဲမှ လိုင်စင်နှင့် မှတ်ပုံတင်ကို ဦးစွာစစ်ပေးပါ။',
    'Enable this account before approving the driver.': 'အတည်မပြုမီ အကောင့်ကို အရင်ဖွင့်ပါ။',
    'Enter a valid phone number.': 'ဖုန်းနံပါတ် မှန်ကန်စွာ ထည့်ပါ။',
    'Enter a valid name.': 'အမည် မှန်ကန်စွာ ထည့်ပါ။',
    'This plate number is already registered. Check active and archived vehicles.': 'ကားနံပါတ် ရှိပြီးသားပါ။ လက်ရှိနှင့် ဖျက်ထားသည့်စာရင်းတွင် စစ်ပါ။',
    'Settle completed trips before deleting this vehicle.': 'ကားမဖျက်မီ ပြီးဆုံးခရီးစဉ်များ၏ ငွေရှင်းတမ်းကို ရှင်းပါ။',
    'Reassign open trips before removing seats from this vehicle.': 'ထိုင်ခုံမဖယ်မီ လက်ရှိခရီးစဉ်များကို ကားပြောင်းပေးပါ။',
    'Choose an available, approved driver.': 'ကားမချိတ်ရသေးသည့် အတည်ပြုပြီးယာဉ်မောင်း ရွေးပါ။',
    'No changes to save.': 'ပြင်ထားသည့် အချက်အလက် မရှိပါ။',
  })[message] || message
}
function submitDriver(a, d) {
  const payload = { ref: d?.id }
  if (a === 'addDriver' || a === 'saveDriver') {
    const profile = { name: value('name'), phone: value('phone'), licence: value('lic'), nrc: value('nrc') }
    if (d) {
      for (const key of ['licence', 'nrc'])
        if (!profile[key] && d[key] === 'Pending review') profile[key] = d[key]
    }
    if (!Object.values(profile).every(Boolean)) return flash(t('Complete driver details.', 'အချက်အလက်စုံအောင် ဖြည့်ပါ။'))
    payload.profile = profile
    if (!d) payload.attachments = {
      licence: files.licenceImg, nrc: files.nrcImg, nrcBack: files.nrcBack, driverPhoto: files.photo,
    }
  }
  if (a === 'updateDriver') {
    payload.car = number('assign')
    payload.rate = value('custom') ? number('custom') : null
    if (payload.rate != null && (!Number.isFinite(payload.rate) || payload.rate < 0 || payload.rate > 100))
      return flash('0 – 100%')
  }
  if (a === 'archiveDriver') {
    payload.reason = value('archiveReason')
    if (!payload.reason || payload.reason.length > 250)
      return flash(t('Enter a reason up to 250 characters.', 'အကြောင်းရင်းကို စာလုံး ၂၅၀ အတွင်း ဖြည့်ပါ။'))
  }
  const revision = live.revision
  live.send(a === 'saveDriver' ? 'editDriver' : a, payload, (id) => {
    files = {}
    if (a === 'archiveDriver') {
      dlg.close()
      return toast(t('Driver moved to Archived', 'ယာဉ်မောင်းစာရင်းမှ ဖယ်ထားပါပြီ'))
    }
    if (a === 'restoreDriver' || a === 'addDriver') go('drivers')
    showDriver(drv(id))
    toast(t('Driver saved', 'ယာဉ်မောင်း အချက်အလက်သိမ်းပြီးပါပြီ'))
  }, (message) => {
    if (live.revision !== revision || !manageDriver()) dlg.close()
    flash(managementError(message))
  })
}
function showDriver(d) {
  if (!d || !can('drivers')) return denied()
  const archived = d.status === 'Archived'
  const editable = manageDriver() && !archived
  const approved = d.status === 'Approved',
    pending = ['Pending', 'Re-upload', 'Rejected'].includes(d.status)
  popup(
    t('Driver details', 'ယာဉ်မောင်းအချက်အလက်') + ' · #' + d.id,
    row(person(d), !archived && holdReason(d) ? tag(holdReason(d), 'wait') : badge(d.status)) +
      card(
        line(
          t('Driving licence', 'လိုင်စင်'),
          d.licence === 'Pending review'
            ? badge(FileUI.find('licence', d.id)?.status || 'Missing')
            : esc(d.licence),
        ) +
          line(
            t('NRC', 'မှတ်ပုံတင်'),
            d.nrc === 'Pending review' ? badge(FileUI.find('nrc', d.id)?.status || 'Missing') : esc(d.nrc),
          ) +
          FileUI.button(t('Review documents & photo', 'စာရွက်စာတမ်းနှင့် ဓာတ်ပုံစစ်ရန်'), 'driver:' + d.id) +
          line(t('Vehicle', 'ကား'), esc(car(d.car)?.plate || '—')) +
          line(t('Commission', 'ကော်မရှင်'), (d.rate ?? S.rate) + '%') +
          line(t('Rating', 'အဆင့်'), esc(d.rating || '—')),
      ) +
      (archived
        ? info(t('Archived', 'ဖျက်ထားသည်') + ' · ' + esc(d.archive.at.slice(0, 10)) + ' · ' + esc(d.archive.reason))
        : actrow(
            editable ? secondary('editDriver:' + d.id, t('Edit profile', 'အချက်အလက်ပြင်ရန်')) : '',
            role().id === 1 ? link('driverLogin:' + d.id, t('Manage login', 'အကောင့်စီမံရန်')) : '',
          )) +
      (approved && editable
        ? select('assign', t('Assign vehicle', 'ကားချိတ်ရန်'), [[0, '—'], ...vehicleOpts(d)], d.car) +
          num(
            'custom',
            t('Commission % · blank uses default', 'သီးခြားကော်မရှင် % · မူလနှုန်းအတွက် ချန်ထားပါ'),
            d.rate ?? '',
          ) +
          actrow(
            secondary('updateDriver:' + d.id, t('Save assignment', 'ကားချိတ်သိမ်းရန်')),
            can('car') && can('cars') ? link('car:0', t('Add vehicle', 'ကားအသစ်')) : '',
          )
        : '') +
      (approved && d.car && can('trip') && can('trips')
        ? info(
            t(
              'Vehicle assigned. Create a trip here or open the Driver app to submit a request.',
              'ကားချိတ်ပြီးပါပြီ။ ခရီးစဉ်တင်နိုင်ပါပြီ။',
            ),
          )
        : '') +
      (!pending && editable
        ? actrow(
            ...(approved
              ? [link('suspend:' + d.id, t('Suspend', 'ရပ်ထားရန်')), link('ban:' + d.id, t('Ban', 'ပိတ်ရန်'))]
              : [link('approve:' + d.id, t('Restore', 'ပြန်ဖွင့်ရန်'))]),
          )
        : '') +
      (archiveAccess() && !archived
        ? actrow(btn('deleteDriver:' + d.id, t('Delete driver', 'ယာဉ်မောင်းဖျက်ရန်'), 'link record-delete'))
        : ''),
    archived
      ? (archiveAccess() ? btn('restoreConfirm:' + d.id, t('Restore driver', 'ပြန်ယူရန်')) : '')
      : pending && editable
      ? actrow(
          danger('rejectDriver:' + d.id, t('Reject', 'ငြင်းရန်')),
          secondary('reupload:' + d.id, t('Re-upload', 'ပြန်တင်ရန်')),
          btn('approve:' + d.id, t('Approve driver', 'အတည်ပြုရန်')),
        )
      : approved && d.car && can('trip') && can('trips')
        ? actrow(telephone(d.phone), btn('newTrip:' + d.id, t('Create trip', 'ခရီးစဉ်တင်ရန်')))
        : '',
  )
}
function vehicleForm(id, init = true) {
  const v = car(id) || { id: 0, plate: '', model: '', color: '', active: true, rows: [1, 2, 3] }
  if (init) carRows = [...v.rows]
  popup(
    t('Vehicle & layout', 'ကားနှင့် ထိုင်ခုံပုံစံ'),
    fields(
      field('model', t('Model', 'ကားအမျိုးအစား'), v.model),
      field('plate', t('Plate number', 'ကားနံပါတ်'), v.plate),
      field('color', t('Color', 'အရောင်'), v.color),
      upload('carPhoto', t('Photo', 'ဓာတ်ပုံ')),
    ) +
      (v.id ? FileUI.button(t('Review vehicle photo', 'ကားဓာတ်ပုံစစ်ရန်'), 'vehicle:' + v.id) : '') +
      box('enabled', t('Active', 'အသုံးပြုဆဲ'), v.active) +
      `<div id="layout">${layoutEditor()}</div>`,
    btn('saveCar:' + id, t('Save vehicle', 'ကားသိမ်းရန်')),
  )
}
function layoutEditor() {
  const rows = carRows.map((count, i) => {
    const label = String.fromCharCode(65 + i)
    const seats = Array.from({ length: count }, (_, k) => tag(label + (k + 1))).join('')
    const controls = [
      btn('less:' + i, ic('minus'), 'iconbtn', t('Remove seat', 'ခုံလျှော့ရန်') + ' · ' + label, count <= 1),
      btn('plus:' + i, ic('plus'), 'iconbtn', t('Add seat', 'ခုံထည့်ရန်') + ' · ' + label, count >= Schedule.rowLimit(i)),
    ]
    return row(
      '<b>' + label + '</b>',
      '<div class="row">' + (i === 0 ? ic('car-front') : '') + seats + '</div>' +
        '<div class="row">' + controls.join('') + '</div>',
    )
  })
  const actions = actrow(
    btn('removeRow', t('Remove row', 'တန်းဖယ်ရန်'), 'link', '', carRows.length <= 1),
    btn('addRow', t('Add row', 'တန်းထည့်ရန်'), 'link', '', carRows.length >= Schedule.maxRows),
  )
  return `<div class="stack"><h3>${t('Seat layout', 'ထိုင်ခုံပုံစံ')} · ${layoutFor(carRows).length}</h3>${rows.join('')}${actions}</div>`
}
function startTrip(driverId = 0, d = null, duplicate = false) {
  if (!driverOpts().length)
    return flash(t('First approve and assign a driver.', 'ယာဉ်မောင်း အတည်ပြုပြီး ကားချိတ်ပါ။'))
  if (!Business.active(S.business).length)
    return flash(t('Open a route in Settings.', 'Settings တွင် လမ်းကြောင်းဖွင့်ပါ။'))
  const who = driverOpts().some(([v]) => v === driverId) ? driverId : driverOpts()[0][0]
  tripDraft = d
    ? clone(d)
    : {
        id: 0,
        ...Business.pair(S.business),
        date: day(1),
        time: '08:00',
        durationMinutes: Schedule.defaults,
        driver: who,
        prices: {},
        source: 'Office',
      }
  if (!d) tripDraft.durationMinutes = Business.prices(S.business, tripDraft).duration
  if (duplicate) Object.assign(tripDraft, { id: 0, date: day(1), source: 'Office' })
  if (!tripDraft.id) tripDraft.batch = 0
  if (!d || duplicate || who !== d.driver || drv(who).car !== d.car) setLayout(who, !!d)
  else {
    // A vehicle may have gained seats since this departure was created.
    // Keep added seats closed until Office explicitly prices them.
    tripDraft.rows = [...car(d.car).rows]
    for (const seat of layoutFor(tripDraft.rows)) tripDraft.prices[seat] ??= 0
  }
  if (!d || duplicate) tripDraft.date = Schedule.suggest(S.trips, tripDraft, live.now())
  tripForm()
}
function setLayout(id, keep = false) {
  const v = car(drv(id).car)
  tripDraft.driver = id
  tripDraft.car = v.id
  tripDraft.rows = [...v.rows]
  const base = Business.prices(S.business, tripDraft).seat
  tripDraft.prices = Object.fromEntries(
    layoutFor(v.rows).map((s) => [s, keep ? (tripDraft.prices[s] ?? base) : base]),
  )
}
function priceEditor() {
  const d = tripDraft
  return `<div class="stack">${row(`<h3>${t('Seat prices', 'ထိုင်ခုံစျေးနှုန်း')}</h3>`, tag(esc(car(d.car).plate)))}<div class="row bottomAlign">${num('base', t('All seats · MMK', 'ခုံအားလုံး · ကျပ်'), Business.prices(S.business, d).seat)}${secondary('setAll', t('Apply all', 'အားလုံး သတ်မှတ်ရန်'))}</div><div class="priceGrid">${Object.entries(
    d.prices,
  )
    .map(([s, p]) => num('price' + s, s, p))
    .join('')}</div><small>${t('Set a seat to 0 to close it.', 'ခုံပိတ်လိုပါက 0 ထည့်ပါ။')}</small></div>`
}
function tripForm() {
  const d = tripDraft,
    opts = (from, selected) =>
      [...new Set([selected, ...Business.options(S.business, from)])].map((c) => [c, c])
  popup(
    t(d.id ? 'Review trip' : 'New trip', d.id ? 'ခရီးစဉ်စစ်ရန်' : 'ခရီးစဉ်အသစ်'),
    '<div class="tripEditor"><div class="stack">' +
      select('who', t('Driver & vehicle', 'ယာဉ်မောင်းနှင့်ကား'), driverOpts(), d.driver) +
      fields(
        select('from', t('From', 'ထွက်ခွာရာ'), opts(null, d.from), d.from),
        select('to', t('To', 'သွားမည့်နေရာ'), opts(d.from, d.to), d.to),
        field('date', t('Date', 'နေ့'), d.date, 'type="date" min="' + day() + '"'),
        field('time', t('Time · MMT', 'ထွက်ချိန် · MMT'), d.time, 'type="time"'),
        num('durationMinutes', t('Trip duration · minutes', 'ခရီးကြာချိန် · မိနစ်'), Schedule.duration(d)),
        '<div id="scheduleHint"></div>',
      ) +
      (!d.id ? recurrence() : '') +
      `</div><div id="prices">${priceEditor()}</div></div>`,
    actrow(
      d.id && d.status === 'Pending' ? danger('rejectTrip:' + d.id, t('Reject', 'ငြင်းရန်')) : '',
      btn(
        'publish',
        d.id
          ? d.status === 'Pending'
            ? t('Approve & publish', 'အတည်ပြုတင်ရန်')
            : t('Save trip', 'သိမ်းရန်')
          : t('Publish trip', 'ခရီးစဉ်တင်ရန်'),
      ),
    ),
  )
  scheduleHint()
}
function timetable() {
  return {
    ...tripDraft,
    from: value('from'),
    to: value('to'),
    date: value('date'),
    time: value('time'),
    durationMinutes: number('durationMinutes'),
  }
}
function scheduleHint() {
  if (!$('#scheduleHint')) return
  const d = timetable()
  const other = Schedule.conflict(S.trips, d)
  $('#scheduleHint').innerHTML = info(
    !Schedule.future(d, live.now())
      ? t('Choose a future departure and duration.', 'ထွက်ချိန်နှင့် ကြာချိန်ကို စစ်ပါ။')
      : other
        ? t('Conflict with ', 'အချိန်ထပ်နေပါသည် · ') +
          code('TR', other.id) +
          ' · ' +
          other.time +
          ' – ' +
          Schedule.arrival(other)
        : t('Arrival · ', 'ရောက်ချိန် · ') + Schedule.arrival(d) + ' MMT',
  )
}
function publish() {
  const d = clone(timetable())
  if (!can(d.id && d.status === 'Pending' ? 'approve' : 'trip')) return denied()

  if (
    !d.date ||
    !d.time ||
    !Business.route(S.business, d) ||
    !Schedule.future(d, live.now()) ||
    !driverOpts().some(([id]) => id === d.driver)
  )
    return flash(t('Check route, date, time and driver', 'ခရီးစဉ်၊ ရက်၊ ယာဉ်မောင်း စစ်ပါ'))
  for (const id in d.prices) {
    const p = number('price' + id)
    if (!valid(p) || (p && (p < S.min || (S.max && p > S.max))))
      return flash(t('Check price limits', 'စျေးနှုန်း ပြန်စစ်ပါ'))
    d.prices[id] = p
  }
  if (!Object.values(d.prices).some(Boolean) || (d.id && manifest(d).some((r) => !d.prices[r.seat])))
    return flash(t('Keep booked seats open and at least one seat available.', 'ရောင်းပြီးခုံများကို မပိတ်ပါနှင့်။'))
  const count = number('repeat') || 1
  const trips = []
  const dates = Schedule.series(d, count, number('interval') || 1)
  if (!dates.length) return flash('Check the schedule')
  for (let i = 0; i < count; i++) {
    const x = { ...d, date: dates[i] }
    if (i > 0 && Schedule.end(trips.at(-1)) > Schedule.start(x))
      return flash(t('A trip would overlap the next daily departure.', 'နောက်နေ့ခရီးနှင့် အချိန်ထပ်နေပါသည်။'))
    const overlap = Schedule.conflict(S.trips, x)
    if (overlap)
      return flash(
        t('Driver or vehicle busy · ', 'ယာဉ်မောင်း သို့မဟုတ် ကားအချိန်ထပ်နေသည် · ') +
          code('TR', overlap.id) +
          ' · ' +
          overlap.date +
          ' ' +
          overlap.time +
          ' – ' +
          Schedule.arrival(overlap),
      )
    trips.push(x)
  }
  return live.send(
    'publish',
    { trips },
    (id) => showTrip(trip(id)),
    (msg) => {
      scheduleHint()
      flash(msg)
    },
  )
}
function showTrip(d) {
  const active = d.status === 'Scheduled',
    rows = db(d)
  if (d.status === 'Pending' && can('approve')) return startTrip(d.driver, d)
  popup(
    code('TR', d.id),
    row(path(d), badge(d.status)) +
      (can('bookings') && ['Scheduled', 'Active', 'Completed'].includes(d.status)
        ? secondary('sheetOpen:' + d.id, t('Manifest · pickups & drop-offs', 'ခရီးသည် ကြိုပို့စာရင်း'))
        : '') +
      line(t('Departure', 'ထွက်ချိန်'), date(d.date) + ' · ' + d.time) +
      line(t('Arrival · MMT', 'ရောက်ချိန် · MMT'), Schedule.arrival(d)) +
      (scheduleIssue(d) ? info(scheduleIssue(d)) : '') +
      line(t('Vehicle', 'ကား'), esc(car(d.car).plate)) +
      person(drv(d.driver)) +
      `<div class="wrap">${Object.entries(d.prices)
        .map(([k, p]) =>
          tag(k + ' · ' + (p ? fmt(p) : '×'), occupied(d).includes(k) ? 'wait' : p ? '' : 'neutral'),
        )
        .join('')}</div>` +
      (can('trip') && (active || d.status === 'Active')
        ? actrow(
            active ? link('editTrip:' + d.id, t('Edit', 'ပြင်ရန်')) : '',
            active ? link('duplicate:' + d.id, t('Duplicate', 'ပုံစံကူးရန်')) : '',
            secondary('reassign:' + d.id, t('Reassign driver', 'ယာဉ်မောင်းပြောင်းရန်')),
            danger('cancelTrip:' + d.id, t('Cancel trip', 'ခရီးစဉ်ပယ်ဖျက်ရန်')),
          )
        : '') +
      (rows.length
        ? `<h3>${title('bookings')}</h3>` +
          rows
            .map((b) =>
              btn(
                'book:' + b.id,
                sub(
                  esc(b.owner),
                  code('BK', b.id) +
                    ' · ' +
                    living(b)
                      .map((r) => r.seat)
                      .join(', '),
                ) +
                  badge(b.status) +
                  ic('chevron-right', 16),
                'entry',
              ),
            )
            .join('')
        : '') +
      (d.status === 'Completed' ? card(breakdown([d])) : '') +
      (d.status === 'Active' ? driverLink(d) : '') +
      (d.status === 'Active' ? link('map:' + d.id, t('Open live map', 'မြေပုံကြည့်ရန်')) : ''),
    active
      ? actrow(
          driverLink(d),
          can('book') && bookable(d) && free(d).length
            ? btn('newBook:' + d.id, t('New booking', 'လက်မှတ်တင်ရန်'))
            : '',
        )
      : d.status === 'Completed'
        ? actrow(
            secondary('duplicate:' + d.id, t('Duplicate', 'ပုံစံကူးရန်')),
            btn('settlement:' + d.id, t('View settlement', 'ငွေရှင်းတမ်းကြည့်ရန်')),
          )
        : '',
  )
  if (d.status !== 'Pending') detailView = ['showTrip', d.id]
}
function startBooking(id, existing) {
  const d = existing
    ? trip(existing.trip)
    : trip(id) ||
      openTrips()
        .reverse()
        .find((v) => bookable(v) && free(v).length)
  if (!d || (!existing && !bookable(d)))
    return flash(t('Publish a trip with open seats first.', 'ခုံလွတ်ရှိသော ခရီးစဉ် လိုအပ်သည်။'))
  bookDraft = existing
    ? clone(existing)
    : {
        id: 0,
        trip: d.id,
        owner: '',
        phone: '',
        source: 'Office',
        date: day(),
        status: 'Pending',
        riders: [],
      }
  seatIndex = 0
  seatPage()
}
function seatPage() {
  const b = bookDraft,
    d = trip(b.trip),
    names = living(b).map((r) => r.seat),
    avail = free(d, b.id)
  const opts = openTrips()
    .filter((x) => bookable(x, book(b.id)?.trip === x.id) && free(x, b.id).length)
    .map((x) => [x.id, `#${x.id} · ${x.from} → ${x.to} · ${date(x.date)} ${x.time}`])
  const invalid = names.filter((id) => !avail.includes(id))
  const blocked = !bookable(d, book(b.id)?.trip === d.id) || !avail.length
  if (blocked) opts.unshift([d.id, t('Select another departure', 'အခြားခရီးစဉ်ရွေးပါ')])
  const chair = (id) =>
    `<div class="chair">${btn('seat:' + id, avail.includes(id) ? id : ic('lock-keyhole', 15), 'seat ' + (avail.includes(id) ? (names.includes(id) ? 'selected' : '') : 'taken'), id, !avail.includes(id))}${fmt(d.prices[id])}</div>`
  popup(
    t('Select seats', 'ခုံရွေးရန်'),
    Operations.datePicker(b) +
      select('bookTrip', title('trips'), opts, b.trip) +
      Operations.diff(b) +
      (invalid.length
        ? info(t('Choose replacement seats for ', 'အစားထိုးခုံ ရွေးပါ · ') + invalid.join(', '))
        : '') +
      row(
        sub(esc(drv(d.driver).name), esc(car(d.car).plate)),
        tag(free(d, b.id).length + t(' open', ' ခုံလွတ်')),
      ) +
      `<div class="cabin"><div class="wind"></div>${d.rows.map((n, i) => `<div class="seatrow">${i === 0 ? ic('car-front', 30) : ''}${Array.from({ length: n }, (_, k) => chair(String.fromCharCode(65 + i) + (k + 1))).join('')}</div>`).join('')}</div>` +
      info(
        t(
          b.id || b.repeatOf
            ? 'Select an open seat to replace a seat. Select a passenger’s seat to swap seats within the booking.'
            : 'Pending and confirmed seats are locked. Select one or more seats.',
          b.id || b.repeatOf
            ? 'ခုံပြောင်းရန် ခုံလွတ်ကို ရွေးပါ။ ခုံချင်းလဲရန် မူလခုံကို ရွေးပါ။'
            : 'တင်ပြီးခုံများ ပိတ်ထားသည်။ ခုံအများအပြား ရွေးနိုင်သည်။',
        ),
      ),
    row(
      sub(money(total(b)), names.join(', ') || '—'),
      btn(
        'riders',
        t('Passenger details', 'ခရီးသည်အချက်အလက်'),
        'btn',
        '',
        !names.length || !!invalid.length || blocked,
      ),
    ),
  )
}
function readRider() {
  if (!$('#rname')) return
  const b = bookDraft,
    r = living(b)[seatIndex]
  b.owner = value('owner')
  b.phone = value('bookPhone')
  b.linkBuyer = !!$('#linkBuyer')?.checked
  b.promo = value('promoName')
  Object.assign(r, {
    name: value('rname'),
    phone: value('rphone'),
    pickup: value('pickup'),
    drop: value('drop'),
    extra: number('extra'),
    parcelCount: value('parcelCount') === '' ? null : number('parcelCount'),
    note: value('note'),
  })
}
function riderForm() {
  const d = trip(bookDraft.trip),
    rates = Business.prices(S.business, d)
  const b = bookDraft,
    r = living(b)[seatIndex]
  popup(
    t('Passenger details', 'ခရီးသည်အချက်အလက်'),
    row(tag(t('Office booking', 'ရုံးမှ လက်မှတ်တင်ခြင်း')), '') +
      fields(
        field('owner', t('Booked by', 'ဝယ်ပေးသူ'), b.owner),
        field('bookPhone', t('Contact phone', 'ဆက်သွယ်ရန်'), b.phone),
      ) +
      link('opsBuyer', t('Look up buyer by phone', 'ဖုန်းဖြင့် ဝယ်သူရှာရန်')) +
      box(
        'linkBuyer',
        t('I verified this buyer. Link to their passenger account.', 'ဝယ်သူကို စစ်ပြီးပါပြီ။ သူ့အကောင့်နှင့် ချိတ်ပါ။'),
        b.linkBuyer,
      ) +
      tabs(
        'rider',
        living(b).map((v) => v.seat),
        seatIndex,
      ) +
      fields(
        field('rname', t('Passenger name', 'ခရီးသည်အမည်'), r.name),
        field('rphone', t('Phone', 'ဖုန်း'), r.phone),
      ) +
      link('opsRider', t('Use passenger history', 'ခရီးသည်မှတ်တမ်းမှ ဖြည့်ရန်')) +
      (seatIndex ? link('copy', t('Copy first passenger’s addresses', 'ပထမခရီးသည် လိပ်စာကူးရန်')) : '') +
      fields(
        ...['pickup', 'drop'].map(
          (k, i) =>
            `<div>${field(k, i ? t('Drop-off', 'ဆင်းရန်') : t('Pickup', 'ကြိုရန်'), r[k])}${link('pin:' + (i ? 'end' : 'pin'), ic('map-pin', 15) + t('Set map pin', 'မြေပုံရွေးရန်'))}</div>`,
        ),
      ) +
      '<small>' +
      esc(
        [Business.area(S.business, d.from, 'pickup'), Business.area(S.business, d.to, 'drop')]
          .filter(Boolean)
          .join(' → '),
      ) +
      '</small>' +
      field('note', t('Notes', 'မှတ်ချက်'), r.note) +
      fields(
        field(
          'parcelCount',
          t('Parcels', 'ပါဆယ်') + ' · ' + money(rates.parcel) + ' ×',
          r.parcelCount ?? '',
          'type="number" min="0" max="' + rates.limit + '" placeholder="0"',
        ),
        num('extra', t('Parcel fee', 'ပါဆယ်ခ'), r.extra),
        field('promoName', t('Promo code', 'လျှော့စျေးကုဒ်'), b.promo),
      ),
    actrow(
      secondary('backSeats', t('Seats', 'ခုံများ')),
      btn(
        'saveBooking',
        seatIndex < living(b).length - 1
          ? t('Next passenger', 'နောက်တစ်ဦး')
          : b.id
            ? t('Save booking', 'ပြင်ဆင်သိမ်းရန်')
            : t('Submit booking', 'တင်ရန်'),
      ),
    ),
  )
}
function saveBooking(confirmed = false) {
  readRider()
  const b = bookDraft,
    d = trip(b.trip),
    rs = living(b),
    r = rs[seatIndex]
  if (
    !b.owner ||
    !/^\+?[0-9 ()-]{7,24}$/.test(b.phone) ||
    !r.name ||
    !/^\+?[0-9 ()-]{7,24}$/.test(r.phone) ||
    r.phone.replace(/\D/g, '').length < 7 ||
    !r.pickup ||
    !r.drop ||
    !valid(r.extra) ||
    S.blocked[r.phone]
  )
    return flash(t('Check contact, addresses, fees and account status.', 'အချက်အလက်များ ပြန်စစ်ပါ။'))
  if (seatIndex < rs.length - 1) {
    seatIndex++
    return riderForm()
  }
  const promo = S.promos.find((v) => v.active && v.name === b.promo.toUpperCase())
  const prior = book(b.id),
    retained = prior?.promo && prior.promo.toUpperCase() === b.promo.toUpperCase()
  if (b.promo && !promo && !retained) return flash(t('Invalid promo code', 'ကုဒ်မှားနေပါသည်'))
  let disc = retained ? sum(living(prior), (r) => r.discount) : promo?.amount || 0
  for (let i = 0; i < rs.length; i++) {
    const x = rs[i]
    x.discount = Math.min(x.price + x.extra, disc)
    disc -= x.discount
    if (
      !x.name ||
      !x.pickup ||
      !x.drop ||
      x.phone.replace(/\D/g, '').length < 7 ||
      !valid(x.extra) ||
      x.price + x.extra - x.discount < x.cash ||
      S.blocked[x.phone]
    ) {
      seatIndex = i
      riderForm()
      return flash(t('Check passenger details or paid amount', 'ခရီးသည်အချက်အလက်နှင့် ငွေစာရင်း စစ်ပါ'))
    }
  }
  if (b.id && pendingAmount(b) > 0) return flash('Review pending payments first')
  if (!bookable(d, book(b.id)?.trip === d.id)) {
    seatPage()
    return flash(t('Choose another departure.', 'အခြားခရီးစဉ်ရွေးပါ။'))
  }
  const adjustment = Finance.repricing(rs)
  if (adjustment.credit && (!can('payments') || !can('refund')))
    return flash(t('Refund permission required for this fare difference.', 'ပြန်အမ်းခွင့်ရှိသူဖြင့် ပြင်ပါ။'))
  if (b.id && !confirmed) return Operations.review(b)
  const quote = Schedule.quote(
    d,
    rs.map((r) => r.seat),
  )
  return live.send(
    'saveBooking',
    { item: b, quote, total: total(b), credit: adjustment.credit },
    (id) => showBook(book(id)),
    (msg) => {
      const latest = trip(b.trip)
      if (
        latest &&
        (!bookable(latest, book(b.id)?.trip === latest.id) ||
          rs.some((r) => !free(latest, b.id).includes(r.seat)) ||
          quote !==
            Schedule.quote(
              latest,
              rs.map((r) => r.seat),
            ))
      ) {
        for (const r of rs) {
          if (!b.id || !book(b.id)?.riders.some((x) => x.seat === r.seat && latest.id === book(b.id)?.trip))
            r.price = latest.prices[r.seat] || 0
        }
        seatPage()
      }
      flash(msg)
    },
  )
}
const pendingAmount = (b) =>
  sum(
    S.slips.filter((s) => s.booking === b.id && s.status === 'Pending'),
    (s) => s.amount,
  )
function showPaper(b, receipt) {
  const d = trip(b.trip)
  const doc = travelDocument(b, d, car(d.car), drv(d.driver), S.slips, receipt)
  if (!doc) return showBook(b)
  popup(
    receipt ? t('E-receipt', 'ပြေစာ') : t('Digital ticket', 'လက်မှတ်'),
    doc,
    actrow(
      secondary('book:' + b.id, t('Back', 'နောက်သို့')),
      btn('printPaper', t('Print / Save PDF', 'PDF သိမ်းရန်')),
    ),
  )
  detailView = [receipt ? 'receipt' : 'ticket', b.id]
}
function showBook(b) {
  const d = trip(b.trip),
    editable = !d.batch && d.status !== 'Cancelled' && b.status !== 'Cancelled',
    live = editable && d.status === 'Scheduled'
  const riders = b.riders
    .map((r, i) =>
      card(
        row(
          sub(r.seat + ' · ' + esc(r.name), telephone(r.phone)),
          r.canceled
            ? badge('Cancelled')
            : r.state === 'absent'
              ? tag(t('No-show', 'မလာပါ'))
              : tag(money(fare(r))),
        ) +
          `<small>${esc(r.pickup)} → ${esc(r.drop)} ${esc(r.note || '')}</small>` +
          line(
            t('Fare + parcel − promo', 'ခုံ + ပါဆယ် − လျှော့စျေး') +
              (r.parcelCount ? ' (' + r.parcelCount + ')' : ''),
            `${fmt(r.price)} + ${fmt(r.extra)} − ${fmt(r.discount)}`,
          ) +
          (r.state ? line(t('Passenger status', 'ခရီးသည်အခြေအနေ'), esc(r.state)) : '') +
          line(t('Office / Cash', 'ရုံး / ငွေသား'), fmt(r.paid) + ' / ' + fmt(r.cash)) +
          (r.noShowFee ? line(t('No-show deduction', 'ပျက်ကွက်ခ ဖြတ်ငွေ'), money(r.noShowFee)) : '') +
          (r.canceled || r.state === 'absent'
            ? (r.canceled || r.noShow) && Finance.remaining(r)
              ? link('refund:' + b.id + '-' + r.seat, t('Process refund', 'ပြန်အမ်းရန်'))
              : ''
            : actrow(
                (b.trackingLinks?.[r.seat] &&
                b.status === 'Confirmed' &&
                ['Active', 'Scheduled'].includes(d.status) &&
                !['dropped', 'absent'].includes(r.state) &&
                can('book') &&
                can('map')
                  ? link('sendTracking:' + b.id + '-' + r.seat, t('Share tracking link', 'တည်နေရာလင့်ခ် မျှဝေရန်'))
                  : '') + link('places:' + b.id + '-' + r.seat, t('Map pins', 'တည်နေရာ')),
                editable && b.status === 'Confirmed' && can('cash')
                  ? link(
                      'cash:' + b.id + '-' + r.seat,
                      r.cash ? t('Correct cash', 'ငွေပြင်ရန်') : t('Record cash', 'ငွေသားထည့်ရန်'),
                    )
                  : '',
                live ? link('cancelSeat:' + b.id + '-' + r.seat, t('Cancel seat', 'ခုံပယ်ဖျက်ရန်')) : '',
              )),
      ),
    )
    .join('')
  const slips = S.slips
    .filter((s) => s.booking === b.id)
    .map((s) => btn('slip:' + s.id, esc(s.method) + ' · ' + money(s.amount) + badge(s.status), 'entry'))
    .join('')
  popup(
    code('BK', b.id),
    row(path(d), badge(b.status)) +
      (scheduleIssue(d) ? info(scheduleIssue(d)) : '') +
      line(t('Booked by', 'ဝယ်ပေးသူ'), esc(b.owner) + ' · ' + telephone(b.phone)) +
      line(t('Trip', 'ခရီးစဉ်'), code('TR', d.id) + ' · ' + d.date + ' · ' + d.time) +
      (editable && Finance.reviewNoShow(b)
        ? info(t('Review the old no-show payment before settlement.', 'ငွေမရှင်းမီ မလာသူ၏ ငွေစာရင်း စစ်ပါ။')) +
          (can('refund') && can('payments')
            ? secondary('reviewNoShow:' + b.id, t('Reconcile no-show', 'ပျက်ကွက်ငွေ စစ်ရန်'))
            : '')
        : '') +
      row(sub(money(total(b)), t('Total fare', 'ကျသင့်ငွေ')), sub(money(due(b)), t('Outstanding', 'ကျန်ငွေ'))) +
      (editable
        ? row(
            badge(paid(b)),
            !Finance.reviewNoShow(b) && !holdReason(drv(d.driver)) && due(b) > pendingAmount(b) && can('pay')
              ? link('transfer:' + b.id, t('Record transfer', 'ငွေလွှဲထည့်ရန်'))
              : '',
          )
        : '') +
      (b.status === 'Confirmed' && d.status !== 'Cancelled' ? driverLink(d) : '') +
      actrow(
        b.ticketNo ? secondary('ticket:' + b.id, t('Digital ticket', 'လက်မှတ်')) : '',
        b.receiptNo ? secondary('receipt:' + b.id, t('E-receipt', 'ပြေစာ')) : '',
      ) +
      (b.fareCredit
        ? line(t('Fare refund remaining', 'ကွာခြားငွေ ပြန်အမ်းရန်'), money(Finance.remaining(b.fareCredit))) +
          (can('payments') && can('refund')
            ? link('refund:' + b.id + '-DIFF', t('Fare refund', 'ကွာခြားငွေအမ်းရန်'))
            : '')
        : '') +
      changeSummary(b, true) +
      (can('book') && can('bookings') ? secondary('opsAgain:' + b.id, t('Book again', 'လက်မှတ်ထပ်မှာရန်')) : '') +
      slips +
      riders,
    actrow(
      b.status === 'Pending' ? danger('rejectBook:' + b.id, t('Reject', 'ငြင်းရန်')) : '',
      live && !pendingAmount(b) ? secondary('editBook:' + b.id, t('Edit / transfer', 'ပြင် / ပြောင်းရန်')) : '',
      b.status === 'Pending' && bookable(d, true)
        ? btn('accept:' + b.id, t('Accept booking', 'အတည်ပြုရန်'))
        : btn('trip:' + d.id, t('View trip', 'ခရီးစဉ်ကြည့်ရန်')),
    ),
  )
  detailView = ['showBook', b.id]
}

function transfer(b) {
  const opts = S.methods.filter((v) => v.active).map((v) => [v.id, v.name + ' · ' + v.phone])
  if (!opts.length) return flash(t('Enable a payment method first', 'ငွေလက်ခံနည်း ဖွင့်ပါ'))

  popup(
    t('Record transfer', 'ငွေလွှဲထည့်ရန်'),
    row(sub(code('BK', b.id), esc(b.owner)), badge(b.status)) +
      select('provider', t('Payment method', 'ငွေလက်ခံနည်း'), opts) +
      num('amount', t('Amount · MMK', 'ပမာဏ · ကျပ်'), due(b) - pendingAmount(b)) +
      upload('slipPhoto', t('Transfer screenshot', 'ပြေစာဓာတ်ပုံ')) +
      info('JPG, PNG, WebP · 3 MB'),
    btn('send:' + b.id, t('Review transfer', 'ငွေလွှဲစစ်ရန်')),
  )
}
function receiver(s) {
  if (s.provider) return s
  const list = S.methods.filter((m) => m.active && m.name === s.method)
  return list.length === 1 ? { provider: list[0].id, account: list[0].phone, receiver: list[0].account } : {}
}
function slip(s) {
  const b = book(s.booking)
  popup(
    code('PAY', s.id),
    row(sub(esc(b.owner), code('BK', b.id)), badge(s.status)) +
      line(esc(s.method), money(s.amount)) +
      (s.status === 'Pending' && b.riders.some((r) => r.noShow)
        ? Finance.proofParts(b, s)
            .map((x) =>
              line(
                esc(x.seat) +
                  ' · ' +
                  (b.riders.some((r) => r.seat === x.seat && (r.noShow || r.canceled))
                    ? t('Refund after verification', 'စစ်ပြီးလျှင် အမ်းရန်')
                    : t('Fare', 'ခရီးစရိတ်')),
                money(x.amount),
              ),
            )
            .join('')
        : '') +
      (s.cancelReview && s.status !== 'Rejected'
        ? info(
            t('Cancelled seats · Refund after bank verification', 'ပယ်ဖျက်ခုံ · ငွေဝင်စစ်ပြီးမှပြန်အမ်းရန်') +
              ' · ' +
              money(
                sum(
                  s.allocations.filter((x) => b.riders.some((r) => r.canceled && r.seat === x.seat)),
                  (x) => x.amount,
                ),
              ),
          )
        : '') +
      (s.reason ? line(t('Reason', 'အကြောင်းပြချက်'), esc(s.reason)) : '') +
      (s.status === 'Pending' && s.cancelReview
        ? field('rejectReason', t('Reason if not received', 'ငွေမဝင်ပါက အကြောင်းပြချက်'))
        : '') +
      line(esc(receiver(s).receiver), esc(receiver(s).account)) +
      (s.reference ? line(t('Transfer reference', 'ငွေလွှဲအမှတ်'), esc(s.reference)) : '') +
      (s.image
        ? '<a target="_blank" rel="noopener" href="' + esc(s.image) + '">' + pic(s.image) + '</a>'
        : info(t('No screenshot attached', 'ပြေစာပုံ မရှိပါ'))) +
      (s.image && s.status === 'Pending'
        ? field(
            'receivedDate',
            t('Received on · Myanmar', 'ငွေရသည့်ရက်'),
            day(),
            'type="date" max="' + day() + '"',
          ) +
          field('reference', t('Bank transaction ID', 'ဘဏ်ငွေလွှဲအမှတ်')) +
          box(
            'matched',
            t(
              'I checked the provider, receiving account and amount against the bank statement.',
              'ဘဏ်စာရင်းတွင် ငွေလွှဲနည်း၊ လက်ခံအကောင့်နှင့် ငွေပမာဏ ကိုက်ညီကြောင်း စစ်ပြီးပါပြီ။',
            ),
          )
        : '') +
      line(t('Balance', 'ကျန်ငွေ'), money(due(b))) +
      link('book:' + b.id, t('Booking details', 'လက်မှတ်အသေးစိတ်')),
    s.status === 'Pending'
      ? actrow(
          danger('rejectSlip:' + s.id, t('Reject', 'ငြင်းရန်')),
          s.cancelReview ? '' : secondary('retrySlip:' + s.id, t('Re-upload', 'ပြန်တင်ရန်')),
          s.image ? btn('verify:' + s.id, t('Verify payment', 'အတည်ပြုရန်')) : '',
        )
      : '',
  )
  detailView = ['slip', s.id]
}
async function showOperations() {
  if (role().id !== 1) return denied()
  try {
    const response = await fetch('/api/operations', { cache: 'no-store' })
    if (!response.ok) throw Error()
    const m = await response.json()
    const metric = (en, my, value) => line(t(en, my), esc(value))
    popup(
      t('System health', 'စနစ်အခြေအနေ'),
      card(
        metric('Health / 5 min errors','အခြေအနေ / ၅ မိနစ်အတွင်း အမှား', (m.ok?'OK':'Check')+' · '+m.recentErrors)+
        metric('DB used / budget','ဒေတာ အသုံးပြုမှု',m.dbMB+' / '+m.limitMB+' MB')+
        metric('Private files','ဖိုင်များ',m.files+' · '+m.filesMB+' MB')+
        metric('Full / incremental DB reads','အပြည့် / ပြောင်းလဲမှု',m.reads.snapshots+' / '+m.reads.incremental)+
        metric('Patches / unchanged','ပြင်ဆင် / မပြောင်း',m.sync.patches+' / '+m.sync.unchanged)+
        metric('Update bytes avoided','ပို့ရန်လျော့သည့်ပမာဏ',(m.sync.saved/1048576).toFixed(1)+' MB')+
        metric('Database', 'ဒေတာဘေ့စ်', m.dbMs + ' ms · ' + m.dbMB + ' MB') +
          metric(
            'DB pool limit / queued requests',
            'ချိတ်ဆက်မှုကန့်သတ်ချက် / စောင့်ခဲ့ရမှု',
            m.poolLimit + ' / ' + m.queued,
          ) +
          metric('Memory / CPU time', 'မှတ်ဉာဏ် / CPU အချိန်', m.rssMB + ' MB / ' + m.cpuSeconds + ' s') +
          metric('Worker uptime', 'စတင်ချိန်မှ', m.uptime + ' s'),
      ) +
        card(
          metric('Requests / active', 'တောင်းဆိုမှု / လက်ရှိ', m.requests + ' / ' + m.busy) +
            metric('p95 · last 512 / over 2s', 'p95 · နောက်ဆုံး ၅၁၂ / ၂ စက္ကန့်ကျော်', m.p95 + ' ms / ' + m.slow) +
            metric('409 / 429 / 5xx', '409 / 429 / 5xx', [m.conflicts, m.limited, m.errors].join(' / ')) +
            metric('Last server error', 'နောက်ဆုံးအမှား', m.lastError || '—'),
        ) +
        card(
          '<h3>' +
            t('Retention review', 'ဖိုင်သက်တမ်းစစ်ရန်') +
            '</h3>' +
            metric(
              'Rejected IDs · 90 days',
              'ပယ်ထားသော စာရွက်စာတမ်း · ရက် ၉၀',
              m.review.filter((x) => x.category !== 'payment').reduce((a, x) => a + Number(x.total), 0),
            ) +
            metric(
              'Payment proofs · 7 years',
              'ငွေလွှဲပုံ · ၇ နှစ်',
              m.review.find((x) => x.category === 'payment')?.total || 0,
            ) +
            '<small>' +
            t('Review only. No automatic deletion.', 'စစ်ဆေးရန်သာ။ အလိုအလျောက် မဖျက်ပါ။') +
            '</small>',
        ),
      btn('operations', t('Refresh', 'ပြန်စစ်ရန်')),
    )
  } catch {
    flash(t('System check failed', 'စနစ်စစ်ဆေး၍ မရပါ'))
  }
}
function accountMenu() {
  popup(
    t('Office account', 'ရုံးအကောင့်'),
    person({ ...actor(), phone: role().name, id: 0 }) +
      (role().id === 1 ? entry('accounts', 'users', t('User accounts', 'အကောင့်များ')) : '') +
      (role().id === 1 ? entry('operations', 'settings', t('System health', 'စနစ်အခြေအနေ')) : '') +
      entry('password', 'lock', t('Change password', 'စကားဝှက်ပြောင်းရန်')),
    btn('logout', t('Sign out', 'ထွက်ရန်')),
  )
}
const pages = {
  overview,
  trips,
  bookings,
  map: locationPanel,
  drivers,
  cars,
  people,
  payments,
  settlements,
  reports,
  support,
  staff,
  settings,
  activity,
}
function render() {
  Geo.close()
  document.documentElement.lang = S.my ? 'my' : 'en'
  if (!can(view)) view = areas.find(can)
  app.innerHTML =
    sidebar() +
    `<div class="work">${live.bar()}${header()}<main data-page="${view}">${pages[view]()}</main></div>`
  if (view === 'map') Geo.mount({ role: 'office', trip: mapTrip })
  save()
}
function go(k, f = '') {
  if (!can(k)) return denied()
  view = k
  filter = f
  query = ''
  chosen = []
  limit = 20
  payTab = settleTab = 0
  dlg.close()
  document.body.classList.remove('open')
  if (location.hash !== '#' + view) history.pushState(null, '', '#' + view)
  window.scrollTo(0, 0)
  render()
}
function denied() {
  return flash(t('This role does not have permission.', 'လုပ်ပိုင်ခွင့်မရှိပါ။'))
}
function cancellation(target, seat) {
  const sources = ['Office', 'Driver']
  if (seat) sources.push('Passenger')
  return popup(
    seat ? t('Cancel seat', 'ခုံပယ်ဖျက်ရန်') + ' · ' + seat.seat : t('Cancel trip', 'ခရီးစဉ်ပယ်ဖျက်ရန်'),
    select(
      'source',
      t('Cancelled by', 'ပယ်ဖျက်သည့်ဘက်'),
      sources.map((x) => [x, x]),
    ) +
      field('reason', t('Cancellation reason', 'ပယ်ဖျက်ရသည့်အကြောင်း')) +
      info(
        t(
          'Driver and office cancellations require a full refund.',
          'ယာဉ်မောင်း သို့မဟုတ် ရုံးဘက်မှ ပယ်ဖျက်ပါက အပြည့်ပြန်အမ်းရမည်။',
        ),
      ) +
      (seat ? line(t('Received', 'လက်ခံငွေ'), money(seat.paid + seat.cash)) : '') +
      (seat && can('payments') && can('refund')
        ? '<div hidden id="policyFee">' +
          num('deduction', t('Passenger policy deduction', 'မူဝါဒအရ နုတ်မည့်ငွေ'), 0) +
          '</div>'
        : ''),
    danger(target, t('Confirm cancellation', 'ပယ်ဖျက်မည်')),
  )
}
// Commit financial changes on the server before updating balances or closing the review.
function commitFinance(action, ref, extra = {}, done) {
  return live.send(
    action,
    { ref, ...extra },
    (result) => {
      dlg.close()
      done?.(result)
      toast(t('Saved', 'သိမ်းပြီးပါပြီ'))
    },
    flash,
  )
}
function search(v) {
  const list = []
  for (const [k, a, arr] of [
    ['trips', 'trip', S.trips.map((d) => [d.id, `${code('TR', d.id)} · ${d.from} → ${d.to}`])],
    ['cars', 'vehicle', S.cars.filter((v) => !v.archive).map((v) => [v.id, v.plate + ' · ' + v.model])],
    ['drivers', 'driver', S.drivers.map((d) => [d.id, d.name + ' · ' + d.phone])],
    ['bookings', 'book', S.bookings.map((b) => [b.id, code('BK', b.id) + ' · ' + b.owner + ' · ' + b.phone])],
  ]) {
    if (!can(k)) continue
    list.push(
      ...arr
        .reverse()
        .filter(([, s]) => s.toLowerCase().includes(v.toLowerCase()))
        .slice(0, 5)
        .map(([id, s]) => entry(a + ':' + id, areaIcon[areas.indexOf(k)], esc(s))),
    )
  }
  $('#results').innerHTML = list.join('') || empty()
}
const access = {
  driver: 'approve updateDriver newDriver addDriver editDriver saveDriver deleteDriver archiveDriver restoreConfirm restoreDriver suspend ban rejectDriver reupload',
  car: 'car saveCar assignCar deleteCar archiveCar restoreCarConfirm restoreCar',
  trip: 'newTrip duplicate editTrip reassign reassignYes cancelTrip cancelTripYes activate complete closeTrip',
  approve: 'rejectTrip',
  book: 'newBook editBook saveBooking accept rejectBook cancelSeat cancelYes',
  pay: 'send record transfer verify rejectSlip retrySlip',
  cash: 'cash saveCash',
  refund: 'refund saveRefund feeForm noShowFee reconcileNoShow reviewNoShow',
  settle: 'settle settleYes',
  reopen: 'reopen reopenYes',
  payout: 'payout payOutYes rejectPayout payOutPaid',
  user: 'changeUser',
  manageSupport: 'ackSOS resolve announce post',
  manageSettings: 'method saveMethod removeMethod saveRate savePolicies promo addPromo togglePromo',
  manageStaff: 'staff saveStaff',
  export: 'export print',
}
// Mutating controls check the staff permissions before applying changes.
function act(a, b) {
  if(['dirPrev','dirNext','dirRetry'].includes(a))return Directory.change(a)
  const n = +b
  const restrictions = {
    driver: 'drivers',
    vehicle: 'cars',
    car: 'cars',
    trip: 'trips',
    book: 'bookings',
    slip: 'payments',
    map: 'map',
    settlement: 'settlements',
    batch: 'settlements',
    passenger: 'people',
    issue: 'support',
    ticket: 'bookings',
    receipt: 'bookings',
    daily: 'reports',
  }
  if (restrictions[a] && !can(restrictions[a])) return denied()
  for (const [k, actions] of Object.entries(access))
    if (actions.split(' ').includes(a) && !can(k)) return denied()
  if (['role', 'saveRole', 'deleteRole', 'reset', 'resetYes'].includes(a) && role().id !== 1) return denied()
  const d = trip(n),
    dr = drv(n),
    bk = book(n),
    s = find(S.slips, n)
  const [ref, seat] = String(b || '').split('-'),
    item = book(ref),
    r = seat === 'DIFF' && a === 'refund' ? item?.fareCredit : item?.riders.find((x) => x.seat === seat)
  switch (a) {
    case 'menu':
      document.body.classList.toggle('open')
      return
    case 'close':
      return dlg.close()
    case 'go':
      return go(b)
    case 'lang':
      S.my = !S.my
      break
    case 'first': {
      if (!can('drivers')) return denied()
      const who = S.drivers.find((x) => x.status === 'Pending')
      go('drivers', 'Pending')
      return who ? showDriver(who) : toast(t('No pending drivers', 'စစ်ဆေးရန် မရှိပါ'))
    }
    case 'operations':
      return showOperations()
    case 'account':
      return accountMenu()
    case 'logout':
      return live.authenticate('logout')
    case 'accounts':
      if (role().id === 1) return location.assign('/auth/?role=office&mode=users')
      return denied()
    case 'password':
      return live.account('password')
    case 'notifications':
      return Inbox.show()
    case 'search':
      popup(t('Search', 'ရှာရန်'), '<input type="search" id="search" autofocus><div id="results"></div>')
      search('')
      return
    case 'queue':
      return go(pendingViews[n], 'Pending')
    case 'daily':
      return popup(
        date(b),
        breakdown(S.trips.filter((x) => x.date === b && ['Active', 'Completed'].includes(x.status))),
      )
    case 'more':
      limit += 20
      break
    case 'map':
      mapTrip = n
      return go('map')
    case 'driver':
      return showDriver(dr)
    case 'driverLogin':
      if (role().id !== 1 || !dr || dr.status === 'Archived') return denied()
      return location.assign('/auth/?role=office&mode=users&driver=' + dr.id)
    case 'newDriver':
      return driverForm()
    case 'editDriver':
      return driverForm(dr)
    case 'deleteDriver':
    case 'restoreConfirm':
      if (!archiveAccess()) return denied()
      return driverConfirmation(dr, a === 'restoreConfirm')
    case 'archiveDriver':
    case 'restoreDriver':
      if (!archiveAccess()) return denied()
      return submitDriver(a, dr)
    case 'addDriver':
    case 'saveDriver':
    case 'approve':
    case 'reupload':
    case 'rejectDriver':
    case 'ban':
    case 'suspend':
    case 'updateDriver':
      return submitDriver(a, dr)
    case 'vehicle':
      return showVehicle(car(n))
    case 'deleteCar':
    case 'restoreCarConfirm':
      return confirmVehicle(car(n), a === 'restoreCarConfirm')
    case 'car':
      if (n && (!car(n) || car(n).archive)) return denied()
      return vehicleForm(n)
    case 'less':
    case 'plus':
    case 'addRow':
    case 'removeRow':
      if (a === 'addRow' && carRows.length < Schedule.maxRows) carRows.push(2)
      if (a === 'removeRow' && carRows.length > 1) carRows.pop()
      if (a === 'plus' && carRows[n] < Schedule.rowLimit(n)) carRows[n]++
      if (a === 'less' && carRows[n] > 1) carRows[n]--
      $('#layout').innerHTML = layoutEditor()
      return
    case 'saveCar':
    case 'archiveCar':
    case 'restoreCar':
    case 'assignCar':
      return submitVehicle(a, n)
    case 'trip':
      return showTrip(d)
    case 'newTrip':
      return startTrip(n || 0)
    case 'editTrip':
      return startTrip(d.driver, d)
    case 'duplicate':
      return startTrip(d.driver, d, true)
    case 'setAll':
      if (!valid(number('base')) || !number('base')) return flash('Enter a positive price')
      for (const id in tripDraft.prices) $('#price' + id).value = number('base')
      return
    case 'publish':
      return publish()
    case 'rejectTrip':
      d.status = 'Rejected'
      return finish('Trip rejected · ' + d.id)
    case 'reassign': {
      const options = driverOpts().filter(([id]) => id !== d.driver)
      return popup(
        t('Reassign driver', 'ယာဉ်မောင်းပြောင်းရန်') + ' · ' + code('TR', d.id),
        person(drv(d.driver)) +
          info(
            t(
              'Seats, stops and payments stay. GPS stops and tracking links change. Share the new links.',
              'ခုံ၊ လိပ်စာနှင့် လက်ခံငွေများ မပြောင်းပါ။ GPS ရပ်ပါမည်။ လင့်ခ်အသစ်များ ပြန်မျှဝေပါ။',
            ),
          ) +
          (options.length
            ? select('replacement', t('Driver and vehicle', 'ယာဉ်မောင်းနှင့်ကား'), options) +
              field('reason', t('Reason', 'အကြောင်းပြချက်'))
            : info(t('No eligible replacement', 'အစားထိုးနိုင်သူ မရှိပါ'))),
        options.length ? btn('reassignYes:' + n, t('Confirm reassignment', 'ပြောင်းရန်အတည်ပြုပါ')) : '',
      )
    }
    case 'reassignYes':
      if (!value('reason')) return flash(t('Enter a reason', 'အကြောင်းပြချက်ထည့်ပါ'))
      return commitFinance('reassign', n, { driver: number('replacement'), reason: value('reason') }, () =>
        showTrip(trip(n)),
      )
    case 'cancelTrip':
      return cancellation('cancelTripYes:' + n)
    case 'cancelTripYes':
    case 'cancelYes': {
      if (!value('reason')) return flash(t('Enter a reason', 'အကြောင်းပြချက်ထည့်ပါ'))
      const source = value('source')
      return commitFinance(
        a,
        b,
        { reason: value('reason'), source, deduction: source === 'Passenger' ? number('deduction') : 0 },
        () => {
          if (a === 'cancelYes') showBook(book(ref))
        },
      )
    }
    case 'newBook':
      return startBooking(n)
    case 'editBook':
      return startBooking(null, bk)
    case 'seat': {
      const B = bookDraft,
        D = trip(B.trip),
        row = B.riders.find((x) => x.seat === b)
      if (row) {
        if ((B.id || B.repeatOf) && !row.canceled && living(B).length > 1)
          return popup(
            t('Swap seats', 'ခုံချင်းလဲရန်'),
            sub(esc(row.name), row.seat) +
              select(
                'old',
                t('Swap with', 'လဲလှယ်ရန်'),
                living(B)
                  .filter((x) => x !== row)
                  .map((x) => [x.seat, x.seat + ' · ' + x.name]),
              ),
            actrow(secondary('seatPage', t('Back', 'နောက်သို့')), btn('swap:' + b, t('Swap seats', 'ခုံချင်းလဲရန်'))),
          )
        if (row.paid || row.cash || B.id || B.repeatOf)
          return flash(t('For existing reservations, select a new seat to replace one.', 'ထိုင်ခုံအသစ်ကို ရွေးပါ။'))
        B.riders = B.riders.filter((x) => x !== row)
      } else if (!B.id && living(B).some((r) => !free(D).includes(r.seat))) {
        const displaced = living(B).find((r) => !free(D).includes(r.seat))
        displaced.seat = b
        displaced.price = D.prices[b]
      } else if (B.id || B.repeatOf) {
        const old = living(B)
        return popup(
          t('Replace seat', 'ထိုင်ခုံပြောင်းရန်'),
          select(
            'old',
            'Seat',
            old.map((x) => [x.seat, x.seat + ' · ' + x.name]),
          ),
          actrow(secondary('seatPage', t('Back', 'နောက်သို့')), btn('replace:' + b, '→ ' + b)),
        )
      } else B.riders.push(dataSeat(b, D.prices[b]))
      return seatPage()
    }
    case 'seatPage':
      return seatPage()
    case 'swap':
    case 'replace': {
      const B = bookDraft,
        original = book(B.id),
        old = living(B).find((x) => x.seat === value('old'))
      const other = B.riders.find((x) => x.seat === b)
      if (!old || other?.canceled || Boolean(other) !== (a === 'swap')) return seatPage()
      const assign = (row, seat) => {
        const orig = original?.riders[B.riders.indexOf(row)]
        row.seat = seat
        row.price = original?.trip === B.trip && orig.seat === seat ? orig.price : trip(B.trip).prices[seat]
      }
      if (other) assign(other, old.seat)
      assign(old, b)
      return seatPage()
    }
    case 'riders':
      seatIndex = 0
      return riderForm()
    case 'backSeats':
      readRider()
      return seatPage()
    case 'rider':
      readRider()
      seatIndex = n
      return riderForm()
    case 'copy':
      readRider()
      for (const k of ['pickup', 'drop', 'pin', 'end'])
        living(bookDraft)[seatIndex][k] = living(bookDraft)[0][k]
      return riderForm()
    case 'pin': {
      readRider()
      const row = living(bookDraft)[seatIndex],
        ride = trip(bookDraft.trip)
      return choosePin(b === 'pin' ? ride.from : ride.to, row[b], (point) => {
        row[b] = point
        riderForm()
      })
    }
    case 'riderForm':
      return riderForm()
    case 'saveBooking':
      return saveBooking()
    case 'ticket':
    case 'receipt':
      return showPaper(bk, a === 'receipt')
    case 'printPaper':
      return printDocument()
    case 'book':
      return showBook(bk)
    case 'accept':
      if (bk.status !== 'Pending') return
      return live.send('accept', { ref: n }, () => showBook(book(n)), flash)
    case 'rejectBook':
      return commitFinance(a, b)
    case 'cancelSeat':
      return cancellation('cancelYes:' + b, r)
    case 'sendTracking':
      if (can('map') && can('book') && item.trackingLinks?.[seat])
        return shareTracking(trackingLink(item.trackingLinks[seat]))
      return denied()
    case 'places':
      return popup(
        esc(r.name),
        mapLink(r.pin, t('Pickup map', 'ကြိုရန် မြေပုံ')) +
          mapLink(r.end, t('Drop-off map', 'ဆင်းရန် မြေပုံ')) +
          line(t('Pickup', 'ကြိုရန်'), esc(r.pickup)) +
          line(t('Drop-off', 'ဆင်းရန်'), esc(r.drop)),
        secondary('book:' + ref, t('Back', 'နောက်သို့')),
      )
    case 'passenger': {
      const v = passengers().find((x) => x.phone === b)
      return popup(
        t('Passenger history', 'ခရီးမှတ်တမ်း'),
        person(v) +
          select(
            'accountStatus',
            t('Status', 'အခြေအနေ'),
            ['Active', 'Suspended', 'Banned'].map((k) => [k, k]),
            S.blocked[b],
          ) +
          bookingTable(passengerHistory(b)),
        btn('changeUser:' + b, t('Save status', 'သိမ်းရန်')),
        true,
      )
    }
    case 'changeUser':
      if (value('accountStatus') === 'Active') delete S.blocked[b]
      else S.blocked[b] = value('accountStatus')
      return finish('Passenger status updated')
    case 'payTab':
      payTab = n
      filter = query = ''
      limit = 20
      break
    case 'record': {
      const list = S.bookings
        .filter((v) => v.status !== 'Cancelled' && !trip(v.trip).batch && due(v) > pendingAmount(v))
        .reverse()
      if (!list.length) return toast(t('No balance due', 'ကျန်ငွေမရှိပါ'))
      return popup(
        t('Choose booking', 'လက်မှတ်ရွေးပါ'),
        select(
          'payBooking',
          title('bookings'),
          list.map((v) => [v.id, `#${v.id} · ${v.owner} · ${money(due(v))}`]),
        ),
        btn('pickBook', t('Continue', 'ဆက်ရန်')),
      )
    }
    case 'pickBook':
      return transfer(book(number('payBooking')))
    case 'transfer':
      return transfer(bk)
    case 'send': {
      if (!files.slipPhoto) return flash(t('Attach a screenshot first.', 'ပြေစာပုံ ထည့်ပါ။'))
      const amount = number('amount')
      if (!valid(amount) || !amount || amount > due(bk) - pendingAmount(bk))
        return flash(t('Check the outstanding balance.', 'ကျန်ငွေကို စစ်ပါ။'))
      return commitFinance(
        a,
        b,
        { slip: { amount, provider: number('provider'), image: files.slipPhoto } },
        () => {
          files = {}
          slip(S.slips.at(-1))
        },
      )
    }
    case 'slip':
      return slip(s)
    case 'verify':
    case 'rejectSlip':
    case 'retrySlip': {
      if (a === 'verify' && (!value('reference') || !$('#matched')?.checked))
        return flash(t('Enter the bank ID and confirm the deposit.', 'ငွေလွှဲအမှတ်ထည့်ပြီး ငွေဝင်ကြောင်းစစ်ပါ။'))
      if (a === 'rejectSlip' && s.cancelReview && !value('rejectReason'))
        return flash(t('Enter a rejection reason', 'ငြင်းပယ်ရသည့်အကြောင်းထည့်ပါ'))
      const { provider, account } = receiver(s)
      return commitFinance(
        a,
        b,
        {
          provider,
          account,
          amount: s.amount,
          matched: !!$('#matched')?.checked,
          receivedDate: value('receivedDate') || undefined,
          reason: value('rejectReason'),
          reference: value('reference'),
        },
        () => {
          if (can('bookings')) showBook(book(s.booking))
        },
      )
    }
    case 'cash':
      if (trip(item.trip).batch) return flash(t('Reopen the settlement first.', 'ငွေရှင်းတမ်း ပြန်ဖွင့်ပါ။'))
      return popup(
        t('Cash record', 'ငွေသားစာရင်း'),
        sub(esc(r.name), seat) +
          line(t('Seat total', 'စုစုပေါင်း'), money(fare(r))) +
          line(t('Office received', 'ရုံးလက်ခံငွေ'), money(r.paid)) +
          num('amt', t('Cash received', 'ငွေသား'), r.cash || remain(r)) +
          field('reason', t('Reason for correction', 'ပြင်ဆင်ရသည့်အကြောင်း'), r.cash ? '' : 'Office record'),
        btn('saveCash:' + b, t('Confirm cash', 'အတည်ပြုရန်')),
      )
    case 'saveCash':
      if (!value('amt') || !value('reason'))
        return flash(t('Enter cash and reason', 'ငွေပမာဏနှင့် အကြောင်းပြချက်ထည့်ပါ'))
      return commitFinance(a, b, { amount: number('amt'), reason: value('reason') }, () =>
        showBook(book(ref)),
      )
    case 'reviewNoShow':
      return popup(
        t('Reconcile no-show', 'ပျက်ကွက်ငွေ စစ်ရန်'),
        info(
          t(
            'Apply verified transfers to outstanding riders in this booking. Any excess becomes refundable. Cash stays with its collector.',
            'ကြိုလွှဲငွေကို လိုက်ပါသူများ၏ ကျန်ငွေတွင် သုံးပြီး ပိုငွေကို ပြန်အမ်းရန် ထားပါမည်။ ငွေသားစာရင်း မပြောင်းပါ။',
          ),
        ),
        btn('reconcileNoShow:' + b, t('Confirm', 'အတည်ပြုမည်')),
      )
    case 'reconcileNoShow':
      return commitFinance(a, b, {}, () => showBook(book(b)))
    case 'feeForm':
      return popup(
        t('No-show deduction', 'ပျက်ကွက်ခ ဖြတ်ငွေ'),
        info(
          t(
            'Optional, once only. This reduces the refund and records office income.',
            'မူဝါဒအရသာ တစ်ကြိမ် ဖြတ်နိုင်ပါသည်။ အမ်းငွေလျော့ပြီး ရုံးဝင်ငွေ ဖြစ်ပါမည်။',
          ),
        ) +
          line(t('Refund due', 'ပြန်အမ်းရန်'), money(Finance.remaining(r))) +
          num('feeAmount', t('Deduct · MMK', 'ဖြတ်ငွေ · ကျပ်'), 0) +
          field('feeReason', t('Policy reason', 'ဖြတ်ရသည့်အကြောင်းရင်း')),
        actrow(
          secondary('refund:' + b, t('Back', 'နောက်သို့')),
          btn('noShowFee:' + b, t('Confirm deduction', 'ဖြတ်ငွေ အတည်ပြုမည်')),
        ),
      )
    case 'noShowFee':
      if (
        !valid(number('feeAmount')) ||
        !number('feeAmount') ||
        number('feeAmount') > Finance.remaining(r) ||
        !value('feeReason')
      )
        return flash(t('Check the amount and reason', 'ငွေပမာဏနှင့် အကြောင်းရင်း စစ်ပါ'))
      return commitFinance(a, b, { amount: number('feeAmount'), reason: value('feeReason') }, () =>
        act('refund', b),
      )
    case 'refund': {
      const left = Finance.remaining(r)
      const noShow = r.noShow && !r.canceled
      if (noShow && (trip(item.trip).status !== 'Completed' || pendingAmount(item)))
        return flash(
          t('Complete the trip and review all transfers first.', 'ခရီးပြီးဆုံးပြီး ငွေလွှဲအားလုံး စစ်ဆေးပြီးမှ အမ်းနိုင်ပါသည်။'),
        )
      return popup(
        t('Manual refund', 'ငွေပြန်အမ်းရန်'),
        sub(esc(r.name), seat + ' · ' + esc(r.cancelSource || 'Legacy')) +
          info(esc(r.cancelReason || t('Check prior payments before refunding.', 'အရင်အမ်းပြီးငွေကို အရင်စစ်ပါ။'))) +
          (noShow
            ? line(t('Excess payment', 'ပိုငွေ'), money(r.paid + r.cash)) +
              (r.noShowFee
                ? line(t('No-show deduction', 'ပျက်ကွက်ခ ဖြတ်ငွေ'), money(r.noShowFee))
                : !r.refund && left
                  ? secondary('feeForm:' + b, t('Apply policy deduction', 'မူဝါဒအရ ဖြတ်မည်'))
                  : '')
            : '') +
          line(t('Refund due', 'ပြန်အမ်းရန်'), money(Finance.target(r))) +
          line(t('Refunded', 'အမ်းပြီး'), money(r.refund || 0)) +
          (r.refunds || [])
            .map((x) => line(esc(x.payer || 'Office') + ' · ' + esc(x.reference), money(x.amount)))
            .join('') +
          (left && r.cash
            ? select('refundPayer', t('Refund paid by', 'ငွေပြန်အမ်းသူ'), [
                ['Office', t('Office', 'ရုံး')],
                [
                  'Driver',
                  t('Driver', 'ယာဉ်မောင်း') + ' · ' + drv(r.cashDriver ?? trip(item.trip).driver).name,
                ],
              ])
            : '') +
          line(t('Remaining', 'ကျန်ငွေ'), money(left)) +
          (left ? num('amt', 'MMK', left) + field('reference', t('Refund reference', 'ငွေပြန်အမ်းအမှတ်')) : ''),
        left ? btn('saveRefund:' + b, t('Confirm refund', 'အမ်းပြီးကြောင်းအတည်ပြုရန်')) : badge('Completed'),
      )
    }
    case 'saveRefund':
      return commitFinance(
        a,
        b,
        { amount: number('amt'), reference: value('reference'), payer: value('refundPayer') || 'Office' },
        () => act('refund', b),
      )
    case 'methods':
      go('payments')
      payTab = 3
      break
    case 'method': {
      const v = find(S.methods, n) || { active: true }
      return popup(
        t('Payment method', 'ငွေလက်ခံနည်း'),
        field('provider', 'Provider', v.name) +
          field('accountName', 'Account name', v.account) +
          field('phone', 'Phone / Account no.', v.phone) +
          upload('qr', 'QR code') +
          pic(v.qr) +
          box('enabled', t('Enabled', 'ဖွင့်ထားသည်'), v.active),
        actrow(
          n ? danger('removeMethod:' + n, t('Delete', 'ဖျက်ရန်')) : '',
          btn('saveMethod:' + n, t('Save', 'သိမ်းရန်')),
        ),
      )
    }
    case 'saveMethod': {
      if (!value('provider') || !value('phone') || !value('accountName')) return flash('Complete all fields')
      const v = {
        id: n || idFor(S.methods),
        name: value('provider'),
        phone: value('phone'),
        account: value('accountName'),
        active: $('#enabled').checked,
        qr: files.qr || find(S.methods, n)?.qr,
      }
      if (n) Object.assign(find(S.methods, n), v)
      else S.methods.push(v)
      return finish('Payment method saved')
    }
    case 'removeMethod':
      S.methods = S.methods.filter((m) => m.id !== n)
      return finish('Payment method removed')
    default:
      return other(a, b, n)
  }
  render()
}

function other(a, b, n) {
  const selected = settlementRows().filter((d) => chosen.includes(d.id)),
    batch = find(S.batches, n)
  switch (a) {
    case 'settlement':
      driverFilter = trip(n).driver
      go('settlements')
      if (trip(n).batch) return act('batch', trip(n).batch)
      chosen = [n]
      break
    case 'settleTab':
      settleTab = n
      chosen = []
      query = ''
      break
    case 'settle': {
      const plan = planFor(selected)
      if (!selected.length && !plan.recoveryAmount) return
      if (selected.some((d) => db(d).some(Finance.holdsSettlement)))
        return flash(
          t(
            'Resolve no-show payments in Bookings or Payments → Refunds first.',
            'မလာသူ၏ ငွေစာရင်းနှင့် ပြန်အမ်းငွေကို အရင်ရှင်းပါ။',
          ),
        )
      if (selected.some((d) => account(d).remaining || db(d).some((b) => pendingAmount(b))))
        return flash(t('Clear passenger balances and review transfers first.', 'ခရီးသည်ကျန်ငွေနှင့် ငွေလွှဲမှတ်တမ်း စစ်ပါ။'))
      if (plan.blocked)
        return flash(
          t('Resolve cash-out requests or select more trips.', 'ငွေထုတ်တောင်းဆိုမှုများကို စစ်ပါ သို့မဟုတ် ခရီးစဉ်ထပ်ရွေးပါ။'),
        )
      return popup(
        t('Confirm settlement', 'ငွေရှင်းရန်'),
        person(drv(driverFilter)) +
          (selected.length
            ? info(selected.map((d) => code('TR', d.id)).join(', ')) + breakdown(selected)
            : '') +
          settlementDetails(plan) +
          info(t('Confirm only after exchanging funds.', 'ငွေရှင်းပြီးမှ အတည်ပြုပါ။')),
        btn('settleYes', t('Mark as settled', 'ရှင်းပြီးမှတ်ရန်')),
      )
    }
    case 'settleYes': {
      const { amount, advanceIds, recoveryTrips } = planFor(selected)
      return commitFinance(
        a,
        b,
        { ids: selected.map((d) => d.id), driver: driverFilter, recoveryTrips, net: amount, advanceIds },
        (id) => {
          chosen = []
          settleTab = 1
          render()
          act('batch', id)
        },
      )
    }
    case 'batch': {
      const arr = batch.ids.map(trip)
      return popup(
        code('STL', n),
        row(badge(batch.reopened ? 'Reopened' : 'Settled'), esc(batch.staff) + ' · ' + batch.date) +
          person(drv(batch.driver)) +
          arr
            .map((d) => entry('trip:' + d.id, 'route', code('TR', d.id) + ' · ' + d.from + ' → ' + d.to))
            .join('') +
          (arr.length ? breakdown(arr, batch.totals) : '') +
          (batch.amount != null ? settlementDetails(batch) : '') +
          (batch.reopenReason ? info(esc(batch.reopenReason)) : ''),
        batch.ids.length > 0 && !batch.reopened && can('reopen')
          ? secondary('reopen:' + n, t('Reopen settlement', 'စာရင်းပြန်ဖွင့်ရန်'))
          : '',
      )
    }
    case 'reopen':
      return popup(
        code('STL', n),
        info(
          t(
            'Previous payments stay recorded. Only the difference will be due.',
            'ပေးပြီးငွေကို ဆက်မှတ်ထားမည်။ ကွာခြားချက်သာ ရှင်းရန်ကျန်မည်။',
          ),
        ) + field('reason', t('Reason for reopening', 'ပြန်ဖွင့်ရသည့်အကြောင်း')),
        btn('reopenYes:' + n, t('Reopen', 'ပြန်ဖွင့်မည်')),
      )
    case 'reopenYes':
      return commitFinance(a, b, { reason: value('reason') }, () => {
        driverFilter = batch.driver
        settleTab = 0
        render()
      })
    case 'payout': {
      const p = find(S.payouts, n)
      const approved = p.status === 'Approved'
      return popup(
        t('Cash-out', 'ငွေထုတ်ရန်') + ' #' + n,
        person(drv(p.driver)) +
          row(badge(p.status), money(p.amount)) +
          (p.reference ? line(t('Reference', 'ငွေလွှဲအမှတ်'), esc(p.reference)) : '') +
          (approved
            ? info(t('Record only money already paid to the driver.', 'ယာဉ်မောင်းထံ တကယ်ပေးပြီးမှ မှတ်ပါ။')) +
              field('reference', t('Payment reference', 'ငွေပေးချေမှုအမှတ်'))
            : p.status === 'Pending'
              ? info(
                  t(
                    'Approval reserves the amount. Record payment separately.',
                    'ခွင့်ပြုငွေကို ဖယ်ထားမည်။ ငွေထုတ်ပေးပြီးမှ ထပ်မှတ်ပါ။',
                  ),
                )
              : ''),
        approved || p.status === 'Pending'
          ? actrow(
              danger('rejectPayout:' + n, t('Release', 'ပယ်ဖျက်မည်')),
              approved
                ? btn('payOutPaid:' + n, t('Mark paid', 'ထုတ်ပေးပြီး'))
                : btn('payOutYes:' + n, t('Approve request', 'ခွင့်ပြုမည်')),
            )
          : '',
      )
    }
    case 'payOutYes':
    case 'payOutPaid':
    case 'rejectPayout':
      return commitFinance(a, b, { reference: value('reference') })
    case 'saveRate':
      if (
        !value('rate') ||
        number('rate') < 0 ||
        number('rate') > 100 ||
        !valid(number('min')) ||
        !valid(number('max')) ||
        (number('max') && number('max') < number('min'))
      )
        return flash('Check pricing and commission')
      for (const k of ['rate', 'min', 'max']) S[k] = number(k)
      return finish('Commission and pricing updated')
    case 'savePolicies':
      if (['support', 'emergency'].some((k) => value(k) && !Contact.number(value(k))))
        return flash(t('Check Office phone numbers.', 'ရုံးဖုန်းနံပါတ်များ ပြန်စစ်ပါ။'))
      for (const k of ['rules', 'refunds', 'support', 'emergency']) S[k] = value(k)
      return finish('Policies updated')
    case 'promo':
      return popup(
        t('Promo codes', 'လျှော့စျေးကုဒ်'),
        S.promos
          .map((p) =>
            row(
              sub(esc(p.name), money(p.amount)),
              link('togglePromo:' + p.id, p.active ? 'Disable' : 'Enable'),
            ),
          )
          .join('') +
          field('promo', 'Code') +
          num('amount', 'MMK', 5000),
        btn('addPromo', t('Add code', 'ထည့်ရန်')),
      )
    case 'togglePromo': {
      const p = find(S.promos, n)
      p.active = !p.active
      record('Promo updated')
      return other('promo')
    }
    case 'addPromo':
      if (
        !value('promo') ||
        !valid(number('amount')) ||
        !number('amount') ||
        S.promos.some((v) => v.name === value('promo').toUpperCase())
      )
        return flash('Check promo code and amount')
      S.promos.push({
        id: idFor(S.promos),
        name: value('promo').toUpperCase(),
        amount: number('amount'),
        active: true,
      })
      return finish('Promo added')
    case 'role': {
      const v = find(S.roles, n) || { name: '', access: [] }
      const checks = (arr, labels) =>
        fields(...arr.map((k, i) => box('perm' + k, labels[i], v.id === 1 || v.access.includes(k))))
      return popup(
        t('Role permissions', 'လုပ်ပိုင်ခွင့်များ'),
        field('name', t('Role name', 'ရာထူး'), v.name) +
          `<h3>${t('Screens', 'စာမျက်နှာများ')}</h3>` +
          checks(areas, names()) +
          rule +
          `<h3>${t('Actions', 'လုပ်ဆောင်ချက်များ')}</h3>` +
          checks(
            permissionKeys,
            t(policies, [
              'ယာဉ်မောင်းစီမံရန်',
              'ကားစီမံရန်',
              'ခရီးစဉ်စီမံရန်',
              'ခရီးစဉ်အတည်ပြုရန်',
              'လက်မှတ်စီမံရန်',
              'ငွေလွှဲစစ်ရန်',
              'ငွေသားပြင်ရန်',
              'ပြန်အမ်းရန်',
              'ငွေရှင်းရန်',
              'စာရင်းပြန်ဖွင့်ရန်',
              'ငွေထုတ်ရန်',
              'အသုံးပြုသူစီမံရန်',
              'အကူအညီပေးရန်',
              'အစီရင်ခံစာထုတ်ရန်',
              'ဆက်တင်ပြင်ရန်',
              'ဝန်ထမ်းစီမံရန်',
              'အသုံးစရိတ် စီမံရန်',
              'ယာဉ်မောင်း ဖျက်ရန်နှင့် ပြန်ယူရန်',
              'ကား ဖျက်ရန်နှင့် ပြန်ယူရန်',
            ]),
          ),
        n === 1
          ? tag('Super Admin')
          : actrow(
              n ? danger('deleteRole:' + n, t('Delete', 'ဖျက်ရန်')) : '',
              btn('saveRole:' + n, t('Save permissions', 'သိမ်းရန်')),
            ),
      )
    }
    case 'saveRole': {
      const access = [...areas, ...permissionKeys].filter((k) => $('#perm' + k).checked)
      if (!value('name') || !areas.some((k) => access.includes(k)) || n === 1)
        return flash('Enter name and select screens')
      const v = { id: n || idFor(S.roles), name: value('name'), access }
      if (n) Object.assign(find(S.roles, n), v)
      else S.roles.push(v)
      return finish('Role saved · ' + v.name)
    }
    case 'deleteRole':
      if (S.staff.some((v) => v.role === n) || n === 1) return flash('Role in use')
      S.roles = S.roles.filter((v) => v.id !== n)
      return finish('Role removed')
    case 'staff': {
      const v = find(S.staff, n) || { active: true, role: 2 }
      if (v.role === 1 && role().id !== 1) return denied()
      return popup(
        title('staff'),
        field('name', t('Name', 'အမည်'), v.name) +
          field('email', 'Email', v.email) +
          field('staffPhone', t('Phone', 'ဖုန်း'), v.phone) +
          info(
            t(
              'After saving, open User accounts to create a login.',
              'သိမ်းပြီးလျှင် အကောင့်များမှ ဝင်ရောက်ခွင့် ဖွင့်ပေးပါ။',
            ),
          ) +
          select(
            'roleName',
            t('Role', 'ရာထူး'),
            S.roles
              .filter((x) => x.id !== 1 && (role().id === 1 || x.access.every(can)))
              .map((x) => [x.id, x.name]),
            v.role,
          ) +
          box('enabled', t('Active', 'ဖွင့်ထားသည်'), v.active),
        btn('saveStaff:' + n, t('Save', 'သိမ်းရန်')),
      )
    }
    case 'saveStaff': {
      const v = {
        id: n || idFor(S.staff),
        name: value('name'),
        email: value('email'),
        phone: value('staffPhone'),
        role: number('roleName'),
        active: $('#enabled').checked,
      }
      if (
        !v.name ||
        (!v.phone && !v.email.includes('@')) ||
        (n === 1 && (!v.active || v.role !== 1)) ||
        (n === S.actor && (!v.active || v.role !== role().id))
      )
        return flash('Check staff details. Keep the owner active.')
      if (n) Object.assign(find(S.staff, n), v)
      else S.staff.push(v)
      return finish('Staff saved')
    }
    case 'issue': {
      const v = find(S.issues, n)
      if (!v) return go('support')
      const sos = v.kind === 'SOS',
        resolved = v.status === 'Resolved',
        ack = sos && v.status === 'Open'
      return popup(
        esc(v.kind) + ' #' + n,
        '<div class="sosPanel">' +
          sub(esc(v.name), esc(v.role)) +
          esc(v.text) +
          stamp(v.createdAt) +
          badge(v.status) +
          '</div>' +
          line(t('Call back', 'ပြန်ခေါ်ရန်'), telephone(v.account)) +
          (v.booking
            ? line(
                'Booking',
                can('bookings') && book(v.booking)
                  ? link('book:' + v.booking, 'BK-' + v.booking)
                  : 'BK-' + v.booking,
              )
            : '') +
          (v.trip ? line('Trip', tripCode(v.trip)) : '') +
          (sos
            ? mapLink(v.location, t('Sender location', 'ပို့သူတည်နေရာ')) ||
              '<small>' + t('No location attached', 'တည်နေရာ မပါပါ') + '</small>'
            : '') +
          (can('map') && trip(v.trip)?.status === 'Active'
            ? link('map:' + v.trip, t('Driver live GPS', 'ယာဉ်မောင်းတည်နေရာ'))
            : '') +
          line('Office', telephone(S.support)) +
          line('Emergency', telephone(S.emergency)) +
          (v.ackAt ? line(t('Acknowledged', 'လက်ခံပြီး'), esc(v.ackName) + ' · ' + stamp(v.ackAt)) : '') +
          (resolved
            ? line(t('Resolved', 'ဖြေရှင်းပြီး'), esc(v.resolvedName) + ' · ' + stamp(v.resolvedAt)) +
              '<p>' +
              esc(v.note) +
              '</p>'
            : !ack && can('manageSupport')
              ? area('resolution', t('Office notes', 'ရုံးတွင်း မှတ်ချက်'), v.note)
              : ''),
        resolved || !can('manageSupport')
          ? ''
          : ack
            ? btn('ackSOS:' + n, t('Acknowledge SOS', 'SOS လက်ခံမည်'))
            : btn('resolve:' + n, t('Resolve', 'ဖြေရှင်းပြီး')),
      )
    }
    case 'ackSOS':
    case 'resolve':
      if (a === 'resolve' && find(S.issues, n)?.kind === 'SOS' && !value('resolution'))
        return flash(t('Enter a resolution note', 'ဖြေရှင်းချက် ရေးပါ'))
      return live.send(a, { ref: n, note: value('resolution') }, () => act('issue', n), flash)
    case 'announce':
      return popup(
        t('Announcement', 'ကြေညာချက်'),
        select(
          'audience',
          'Audience',
          ['Drivers', 'Passengers', 'All'].map((v) => [v, v]),
        ) +
          area('msg', t('Message', 'စာသား')) +
          info(
            t('Send to the selected accounts · 500 characters max', 'ရွေးထားသောအကောင့်များသို့ ပို့မည် · စာလုံး ၅၀၀ အထိ'),
          ),
        btn('post', t('Send announcement', 'ကြေညာချက်ပို့ရန်')),
      )
    case 'post':
      if (!value('msg') || value('msg').length > 500) return flash('Enter a message up to 500 characters')
      S.announcements.unshift({ to: value('audience'), text: value('msg') })
      return finish(t('Announcement sent', 'ကြေညာချက် ပို့ပြီးပါပြီ'))
    case 'print':
      return window.print()
  }
  render()
}
document.addEventListener('click', (e) => {
  if (e.target === dlg) return dlg.close()
  const el = e.target.closest('[data-act]')
  if (el) {
    const [a, b] = el.dataset.act.split(':')
    if (['newDriver', 'car', 'method', 'transfer', 'pickBook'].includes(a)) files = {}
    officeAction(a, b)
  }
})
document.addEventListener('change', (e) => {
  const o = e.target
  if (o.closest('.reportTools')) return Reports.change(o)
  if (o.closest('.file-panel')) return
  if (o.type === 'file') {
    delete files[o.id]
    const f = o.files[0]
    if (!f) return
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
      f.size > (o.id === 'qr' ? 1000000 : 3000000)
    ) {
      o.value = ''
      return flash(o.id === 'qr' ? 'PNG, JPG or WebP · 1 MB max' : 'PNG, JPG or WebP · 3 MB max')
    }
    const rd = new FileReader()
    rd.onload = () => {
      if (o.isConnected && o.files[0] === f) files[o.id] = rd.result
    }
    rd.readAsDataURL(f)
    return
  }
  if (o.id === 'source' && $('#policyFee')) $('#policyFee').hidden = o.value !== 'Passenger'
  if (o.dataset.trip) {
    const id = +o.dataset.trip
    chosen = o.checked ? [...chosen, id] : chosen.filter((v) => v !== id)
  } else
    switch (o.id) {
      case 'filter':
        filter = o.value
        limit = 20
        break
      case 'period':
        period = +o.value
        break
      case 'live':
        mapTrip = +o.value
        break
      case 'driverFilter':
        chosen = []
        driverFilter = +o.value
        break
      case 'all':
        chosen = o.checked ? settlementRows().map((d) => d.id) : []
        break
      case 'from':
      case 'to': {
        if (!$('#prices')) return
        const pair = Business.pair(S.business, value('from'), value('to'))
        $('#from').value = pair.from
        Object.assign(tripDraft, pair)
        const pricing = Business.prices(S.business, pair)
        $('#to').replaceChildren(
          ...Business.options(S.business, pair.from).map((name) => new Option(name, name)),
        )
        $('#to').value = pair.to
        $('#durationMinutes').value = pricing.duration
        for (const seat in tripDraft.prices)
          if (number('price' + seat) > 0) tripDraft.prices[seat] = pricing.seat
          else tripDraft.prices[seat] = 0
        $('#prices').innerHTML = priceEditor()
        scheduleHint()
        return
      }
      case 'who':
        setLayout(+o.value)
        $('#prices').innerHTML = priceEditor()
        scheduleHint()
        return
      case 'bookTrip':
        return Operations.seats(trip(o.value))
      default:
        return
    }
  render()
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'parcelCount') {
    const prices = Business.prices(S.business, trip(bookDraft.trip))
    $('#extra').value = number('parcelCount') * prices.parcel
    return
  }
  if (e.target.id === 'extra' && $('#parcelCount')) $('#parcelCount').value = ''
  const o = e.target
  if (['time', 'date', 'durationMinutes'].includes(o.id)) scheduleHint()
  if (o.id === 'search') search(o.value)
  if (o.id === 'query') {
    const pos = o.selectionStart
    query = o.value
    limit = 20
    render()
    $('#query').focus()
    $('#query').setSelectionRange(pos, pos)
  }
})
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !dlg.open) {
    e.preventDefault()
    act('search')
  }
})
window.addEventListener('hashchange', () =>
  go(can(location.hash.slice(1)) ? location.hash.slice(1) : areas.find(can)),
)
view = location.hash.slice(1) || 'overview'

let officeMessage = '',
  detailView
function driverLink(d) {
  return telephone(drv(d.driver).phone, t('Call driver', 'ယာဉ်မောင်းထံ ခေါ်ရန်'))
}
function officeAction(a, b) {
  if (live.busy) return
  if (a.startsWith('sheet')) return TripSheet.handle(a, b)
  if (a.startsWith('ops')) return Operations.handle(a, b)
  if (a.startsWith('expense')) return ExpenseUI.handle(a, b)
  if (a.startsWith('report')) return Reports.actionFor(a)
  if (a.startsWith('config')) return OfficeConfig.actConfig(a, b)
  officeMessage = ''
  const p = { ref: b }
  if (
    ['addDriver', 'saveCar', 'send', 'saveMethod'].includes(a) &&
    [...dlg.querySelectorAll('input[type=file]')].some((el) => el.files.length && !files[el.id])
  )
    return flash(t('Wait for the photo to load.', 'ဓာတ်ပုံတင်နေပါသည်။'))
  act(a, b)
  if (!officeMessage) return
  p.message = officeMessage
  const groups = {
    methods: 'saveMethod removeMethod',
    promos: 'addPromo togglePromo',
    staff: 'saveStaff',
    roles: 'saveRole deleteRole',
    blocked: 'changeUser',
    announcements: 'post',
  }
  const fields =
    a === 'saveRate'
      ? ['min', 'max', 'rate']
      : a === 'savePolicies'
        ? ['rules', 'refunds', 'support', 'emergency']
        : Object.keys(groups).filter((k) => groups[k].split(' ').includes(a))
  p.changes = Object.fromEntries(fields.map((k) => [k, S[k]]))
  live.user = S.actor
  live.send(a, p, () => {
    if (['send', 'saveMethod'].includes(a)) files = {}
    toast(p.message)
  })
}
function receiveOffice(model, initial, local) {
  const prefs = initial
    ? JSON.parse(localStorage.getItem('evgo.office.preferences') || '{}')
    : { actor: S.actor, my: S.my }
  S = Object.assign(clone(model), {
    my: prefs.my ?? localStorage.getItem('evgo.lang') === 'my',
    actor: live.me.subject,
  })
  chosen = chosen.filter((id) => trip(id)?.status === 'Completed' && !trip(id).batch)
  render()
  if (initial) {
    const driver = drv(+params.get('driver'))
    const b = book(+params.get('booking')),
      d = trip(+params.get('trip')),
      sl = find(S.slips, +params.get('slip'))
    if (driver && can('drivers')) {
      const url = new URL(location.href)
      url.searchParams.delete('driver')
      history.replaceState(null, '', url)
      showDriver(driver)
    } else if (sl && can('payments')) slip(sl)
    else if (b && can('bookings')) showBook(b)
    else if (d && params.has('settle') && d.status === 'Completed' && can('settlements'))
      act('settlement', String(d.id))
    else if (d && can('trips')) showTrip(d)
  } else if (dlg.open && detailView) {
    const [type, id] = detailView
    if (type === 'ticket' || type === 'receipt')
      return book(id) && can('bookings') ? showPaper(book(id), type === 'receipt') : dlg.close()
    const item = type === 'showBook' ? book(id) : type === 'showTrip' ? trip(id) : find(S.slips, id)
    if (!item) dlg.close()
    else ({ showBook, showTrip, slip })[type](item)
  }
}
live.start(
  '',
  receiveOffice,
  () => (dlg.open && !detailView) || document.activeElement.matches('input,select,textarea'),
)
