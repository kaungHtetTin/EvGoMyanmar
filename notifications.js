// One notification centre for the three apps. No customer data in browser storage.
const Inbox = (() => {
  const labels = {
    requested: ['Booking awaiting Office confirmation', 'ရုံးအတည်ပြုရန် လက်မှတ်အသစ်ရှိသည်'],
    confirmed: ['Booking confirmed', 'လက်မှတ် အတည်ပြုပြီးပါပြီ'],
    declined: ['Booking declined', 'လက်မှတ်တောင်းဆိုမှု ငြင်းပယ်ထားသည်'],
    cancelled: ['Booking cancelled', 'လက်မှတ် ပယ်ဖျက်ပြီးပါပြီ'],
    bookingUpdated: ['Booking updated', 'လက်မှတ်အချက်အလက် ပြောင်းထားသည်'],
    moved: ['Booking moved to another trip', 'လက်မှတ်ကို အခြားခရီးစဉ်သို့ ပြောင်းထားသည်'],
    seatCancelled: ['Seat cancelled', 'ထိုင်ခုံ ပယ်ဖျက်ထားသည်'],
    transferPending: ['Transfer submitted for review', 'ငွေလွှဲပြေစာ စစ်ဆေးရန် တင်ပြီးပါပြီ'],
    transferVerified: ['Transfer verified', 'ငွေလွှဲမှု အတည်ပြုပြီးပါပြီ'],
    transferRejected: ['Transfer declined', 'ငွေလွှဲပြေစာ ငြင်းပယ်ထားသည်'],
    'transferRe-upload': ['New payment screenshot requested', 'ငွေလွှဲပြေစာ ပြန်တင်ရန်လိုသည်'],
    cashPlan: ['Cash payment selected', 'ငွေသားဖြင့် ပေးချေရန် ရွေးထားသည်'],
    cashReceived: ['Cash received', 'ငွေသား လက်ခံပြီးပါပြီ'],
    cashCorrected: ['Cash amount corrected', 'လက်ခံငွေပမာဏ ပြင်ဆင်ထားသည်'],
    refund: ['Refund recorded', 'ငွေပြန်အမ်းမှု မှတ်တမ်းတင်ပြီးပါပြီ'],
    driverArchived: ['Driver archived', 'ယာဉ်မောင်းစာရင်းမှ ဖယ်ထားပါပြီ'],
    driverUpdated: ['Driver details updated', 'ယာဉ်မောင်း အချက်အလက် ပြင်ဆင်ပြီးပါပြီ'],
    driverPending: ['Driver awaiting approval', 'ယာဉ်မောင်း အတည်ပြုရန် စောင့်နေသည်'],
    driverApproved: ['Driver approved', 'ယာဉ်မောင်း အတည်ပြုပြီးပါပြီ'],
    driverRejected: ['Driver application declined', 'ယာဉ်မောင်းလျှောက်ထားမှု ငြင်းပယ်ထားသည်'],
    'driverRe-upload': ['Office requested new documents', 'စာရွက်စာတမ်းများ ပြန်တင်ပေးပါ'],
    driverSuspended: ['Driver suspended', 'ယာဉ်မောင်းအား ယာယီရပ်ထားသည်'],
    driverBanned: ['Driver banned', 'ယာဉ်မောင်းအကောင့် ပိတ်ထားသည်'],
    vehicleUpdated: ['Vehicle details updated', 'ကားအချက်အလက် ပြင်ဆင်ပြီးပါပြီ'],
    vehicleAssigned: ['Vehicle assigned', 'ကားချိတ်ပေးပြီးပါပြီ'],
    vehicleRemoved: ['Vehicle assignment removed', 'ကားချိတ်ဆက်မှု ဖယ်ရှားပြီးပါပြီ'],
    documentPending: ['File awaiting review', 'ဖိုင်စစ်ဆေးရန် တင်ထားသည်'],
    documentVerified: ['File verified', 'ဖိုင် အတည်ပြုပြီးပါပြီ'],
    documentRejected: ['File rejected', 'ဖိုင် ငြင်းပယ်ထားသည်'],
    'documentRe-upload': ['New document requested', 'စာရွက်စာတမ်း ပြန်တင်ပေးပါ'],
    tripPending: ['Trip submitted for approval', 'ခရီးစဉ် အတည်ပြုရန် တင်ထားသည်'],
    tripApproved: ['Trip approved', 'ခရီးစဉ် အတည်ပြုပြီးပါပြီ'],
    tripScheduled: ['Trip scheduled', 'ခရီးစဉ်အသစ် တင်ပြီးပါပြီ'],
    reviewCancelledPayment: ['Cancelled seat · Transfer still under review', 'ခုံပယ်ဖျက်ပြီး · ငွေလွှဲစစ်ဆေးဆဲ'],
    noShowFee: ['No-show deduction recorded', 'ပျက်ကွက်ခ ဖြတ်ငွေ မှတ်တမ်းတင်ပြီး'],
    refundDue: ['Refund due', 'ငွေပြန်အမ်းရန်ရှိသည်'],
    tripHeld: ['Trip paused · Contact Office', 'ခရီးစဉ်ခေတ္တရပ်ထားသည် · ရုံးသို့ဆက်သွယ်ပါ'],
    tripResumed: ['Driver cleared · Trip resumed', 'ခရီးစဉ် ပြန်စနိုင်ပါပြီ'],
    tripReassigned: [
      'Driver changed · Check ticket and share new link',
      'ယာဉ်မောင်းပြောင်းထားသည် · လက်မှတ်စစ်ပြီး လင့်ခ်အသစ်မျှဝေပါ',
    ],
    tripUpdated: ['Trip details changed', 'ခရီးစဉ်အချက်အလက် ပြောင်းထားသည်'],
    tripRejected: ['Trip request declined', 'ခရီးစဉ်တောင်းဆိုမှု ငြင်းပယ်ထားသည်'],
    tripCancelled: ['Trip cancelled', 'ခရီးစဉ် ပယ်ဖျက်ထားသည်'],
    unassigned: ['Trip reassigned', 'ခရီးစဉ်ကို အခြားယာဉ်မောင်းထံ ပြောင်းထားသည်'],
    pickupStarted: ['Driver left for pickup', 'ယာဉ်မောင်း လာကြိုရန် ထွက်လာပါပြီ'],
    arrived: ['Driver arrived at pickup', 'ယာဉ်မောင်း ကြိုမည့်နေရာသို့ ရောက်ပါပြီ'],
    boarded: ['Passenger picked up', 'ခရီးသည် ကားပေါ်ရောက်ပါပြီ'],
    absent: ['Passenger marked absent', 'ခရီးသည် ပျက်ကွက်ကြောင်း မှတ်ထားသည်'],
    onRoad: ['Trip started', 'ခရီးစဉ် စတင်ပါပြီ'],
    dropped: ['Drop-off confirmed', 'ခရီးသည် ဆင်းပြီးပါပြီ'],
    tripCompleted: ['Trip completed', 'ခရီးစဉ် ပြီးဆုံးပါပြီ'],
    settled: ['Settlement confirmed', 'ငွေရှင်းပြီးပါပြီ'],
    reopened: ['Settlement reopened', 'ငွေရှင်းစာရင်း ပြန်ဖွင့်ထားသည်'],
    payoutPending: ['Payout requested', 'ငွေထုတ်ရန် တောင်းဆိုထားသည်'],
    payoutApproved: ['Payout approved', 'ငွေထုတ်ခွင့် အတည်ပြုပြီးပါပြီ'],
    payoutPaid: ['Cash-out paid', 'ငွေထုတ်ပေးပြီးပါပြီ'],
    payoutRejected: ['Payout declined', 'ငွေထုတ်ခွင့် ငြင်းပယ်ထားသည်'],
    sosOpen: ['Emergency SOS · Open', 'အရေးပေါ် SOS · လက်ခံရန်'],
    sosAcknowledged: ['SOS acknowledged by Office', 'ရုံးက SOS လက်ခံပြီးပါပြီ'],
    sosResolved: ['SOS resolved', 'SOS ဖြေရှင်းပြီးပါပြီ'],
    announcement: ['Office announcement', 'ရုံးမှ ကြေညာချက်'],
  }
  const documents = {
    licence: ['Licence', 'လိုင်စင်'],
    nrc: ['NRC · Front', 'မှတ်ပုံတင် အရှေ့'],
    nrcBack: ['NRC · Back', 'မှတ်ပုံတင် အနောက်'],
    driverPhoto: ['Driver photo', 'ယာဉ်မောင်းဓာတ်ပုံ'],
  }
  const iconsByTopic = {
    booking: 'armchair',
    payment: 'wallet',
    driver: 'user-round',
    trip: 'car-front',
    settlement: 'file-check',
    emergency: 'bell',
    announcement: 'bell',
  }
  const title = (n) => t(...(labels[n.code] || ['Update', 'အပြောင်းအလဲ']))
  const detail = (n) => {
    const d = n.details
    if (d.text) return d.text
    return [
      d.issue && 'SOS #' + d.issue,
      d.driver && t('Driver', 'ယာဉ်မောင်း') + ' #' + d.driver,
      d.document && t(...documents[d.document]),
      d.batch && 'STL-' + d.batch,
      d.count && d.count + t(' trips', ' ခရီးစဉ်'),
      d.booking && 'BK-' + d.booking,
      d.trip && !d.batch && tripCode(d.trip),
      d.seat,
      d.slip && 'PAY-' + d.slip,
      d.from && d.from + ' → ' + d.to,
      d.date && d.date + ' ' + d.time,
      d.amount != null &&
        (d.batch && d.amount !== 0
          ? (d.amount > 0 ? t('Office pays ', 'ရုံးမှပေးရန် ') : t('Driver pays ', 'ယာဉ်မောင်းပေးရန် ')) +
            money(Math.abs(d.amount))
          : money(d.amount)),
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const panel = document.createElement('dialog'),
    banner = document.createElement('div')
  panel.className = 'inbox-panel'
  panel.setAttribute('aria-labelledby', 'inbox-title')
  banner.className = 'inbox-banner'
  banner.setAttribute('role', 'status')
  document.body.append(panel, banner)
  const q = (s) => panel.querySelector(s)
  let data = { items: [], version: 0, unread: 0 },
    unreadOnly = false,
    pending = false,
    hideTimer,
    pushKey,
    pushActive = false,
    registration,
    sub
  const baseTitle = document.title
  const count = () => (data.unread > 99 ? '99+' : String(data.unread))
  function badge() {
    return '<span class="inbox-count"' + (data.unread ? '' : ' hidden') + '>' + count() + '</span>'
  }
  function paint() {
    for (const el of document.querySelectorAll('.inbox-count')) {
      el.textContent = count()
      el.hidden = !data.unread
      el.parentNode.setAttribute('aria-label', t('Notifications', 'အသိပေးချက်') + ' · ' + data.unread)
    }
    document.title = (data.unread ? '(' + count() + ') ' : '') + baseTitle
  }
  async function api(route, payload, extra = '') {
    const r = await fetch('/api/' + route + '?role=' + live.role + extra, {
      method: payload ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-EVGO-Account': String(live.me.id) },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(10000),
    })
    if (r.status === 401) live.account()
    const result = await r.json()
    if (!r.ok) throw Error(result.error)
    return result
  }
  function update(next, silent = false) {
    if (!next || next.version < data.version) return
    const last = data.items[0]?.id || 0,
      newest = next.items[0]
    if (!silent && newest && newest.id > last && !newest.seen && !panel.open && !document.hidden) {
      clearTimeout(hideTimer)
      banner.innerHTML =
        ic('bell', 18) +
        '<div><strong>' +
        esc(title(newest)) +
        '</strong><span>' +
        esc(detail(newest)) +
        '</span></div>'
      banner.classList.add('shown')
      hideTimer = setTimeout(() => banner.classList.remove('shown'), 4300)
    }
    const changed =
      next.version !== data.version ||
      newest?.id !== last ||
      next.unread !== data.unread ||
      next.items.some((x, i) => x.id !== data.items[i]?.id)
    if (changed || !panel.open) data = next
    paint()
    if (panel.open && changed) render()
  }
  function render() {
    const list = data.items.filter((x) => !unreadOnly || !x.seen)
    const rows = list
      .map((n) => {
        const icon = iconsByTopic[n.topic]
        return (
          '<button data-notice="' +
          n.id +
          '" class="inbox-row ' +
          (n.seen ? '' : 'fresh') +
          '"><span class="inbox-symbol" data-topic="' +
          n.topic +
          '">' +
          ic(icons[icon] ? icon : 'bell', 18) +
          '</span><span><b>' +
          esc(title(n)) +
          '</b><span class="inbox-note">' +
          esc(detail(n)) +
          '</span><time>' +
          new Date(n.created).toLocaleString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }) +
          '</time></span><span class="inbox-indicator">' +
          (n.seen ? '›' : '●') +
          '</span></button>'
        )
      })
      .join('')
    const empty =
      '<div class="inbox-empty">' +
      ic('bell', 26) +
      '<b>' +
      t('No notifications yet', 'အသိပေးချက် မရှိသေးပါ') +
      '</b></div>'
    const supports =
      pushKey &&
      isSecureContext &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    panel.innerHTML =
      '<div class="inbox-head"><div><strong id="inbox-title">' +
      t('Notifications', 'အသိပေးချက်များ') +
      '</strong><button data-inbox-close aria-label="Close">×</button></div><div class="inbox-tabs"><button data-filter="all" aria-pressed="' +
      !unreadOnly +
      '">' +
      t('All', 'အားလုံး') +
      '</button><button data-filter="unread" aria-pressed="' +
      unreadOnly +
      '">' +
      t('Unread', 'မဖတ်ရသေး') +
      ' · ' +
      count() +
      '</button>' +
      (data.unread ? '<button data-read-all>' + t('Mark all read', 'အားလုံးဖတ်ပြီး') + '</button>' : '') +
      '</div></div>' +
      '<div class="inbox-body">' +
      (rows || (!data.more ? empty : '')) +
      (data.more
        ? '<button data-more>' + t('Load older notifications', 'အဟောင်းများကြည့်ရန်') + '</button>'
        : '') +
      '</div>' +
      '<div role="alert" class="inbox-error"></div>' +
      (supports
        ? '<div class="inbox-push"><span>' +
          t('Browser alerts', 'Browser အသိပေးချက်') +
          '</span><button data-push>' +
          t(pushActive ? 'Turn off' : 'Enable', pushActive ? 'ပိတ်ရန်' : 'ဖွင့်ရန်') +
          '</button></div>'
        : '')
  }
  function show() {
    unreadOnly = false
    banner.classList.remove('shown')
    render()
    if (!panel.open) panel.showModal()
    panel.scrollTop = 0
    if (q('[data-push]')) checkPush().catch(() => {})
  }
  async function checkPush() {
    registration = await navigator.serviceWorker.getRegistration(location.pathname)
    sub = await registration?.pushManager.getSubscription()
    pushActive = !!sub && (await api('push', { action: 'status', subscription: sub })).active
    if (panel.open && q('[data-push]'))
      q('[data-push]').textContent = t(pushActive ? 'Turn off' : 'Enable', pushActive ? 'ပိတ်ရန်' : 'ဖွင့်ရန်')
  }
  async function togglePush() {
    if (pushActive && sub) {
      await api('push', { action: 'unsubscribe', subscription: sub })
      await sub.unsubscribe()
      pushActive = false
    } else {
      if ((await Notification.requestPermission()) !== 'granted')
        throw Error(t('Allow notifications in your browser settings.', 'Browser settings မှာ ခွင့်ပြုပေးပါ။'))
      await navigator.serviceWorker.register('/push-worker.js', { scope: '/' + live.role + '/' })
      registration = await navigator.serviceWorker.ready
      const encoded = pushKey.replaceAll('-', '+').replaceAll('_', '/')
      const applicationServerKey = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
      sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
      pushActive = (await api('push', { action: 'subscribe', subscription: sub })).active
    }
    render()
  }
  panel.onclick = async (e) => {
    const b = e.target.closest('button')
    if (pending) return
    if (e.target === panel || b?.hasAttribute('data-inbox-close')) return panel.close()
    if (!b) return
    pending = true
    try {
      const id = Number(b.dataset.notice)
      if (b.dataset.filter) {
        unreadOnly = b.dataset.filter === 'unread'
        render()
        panel.scrollTop = 0
      } else if (b.hasAttribute('data-push')) await togglePush()
      else if (b.hasAttribute('data-more')) {
        const before = data.items.at(-1).id
        const page = await api('notifications', null, '&before=' + before)
        if (page.version !== data.version) return update(await api('notifications'), true)
        data.items.push(...page.items)
        data.more = page.more
        render()
      } else if (b.hasAttribute('data-read-all'))
        update(await api('notifications', { through: data.items[0].id }), true)
      else if (id) {
        const n = data.items.find((x) => x.id === id)
        if (!n) return
        if (!n.seen) update(await api('notifications', { read: id }), true)
        if (n.topic !== 'announcement' && panel.open) {
          panel.close()
          openNotification(n)
        }
      }
    } catch (err) {
      const error = q('.inbox-error')
      if (error) error.textContent = err.message
    } finally {
      pending = false
    }
  }
  function init(key) {
    pushKey = key
    if (params.has('notifications')) show()
    navigator.serviceWorker?.addEventListener('message', async (event) => {
      if (event.data?.role !== live.role) return
      await live.refresh()
      if (event.data.open) show()
    })
  }
  return {
    badge,
    update,
    init,
    paint,
    show,
    get version() {
      return data.version
    },
  }
})()
