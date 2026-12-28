// Shared UI. Values from account and booking records are always escaped before rendering.
function telephone(raw, label = '', style = 'dial') {
  const number = Contact.number(raw)
  if (!number) return '<small>' + t('Phone unavailable', 'ဖုန်းနံပါတ် မရှိသေးပါ') + '</small>'
  return (
    '<a class="' +
    style +
    '" href="tel:' +
    number +
    '" aria-label="' +
    esc(label || number) +
    '">' +
    ic('phone', 16) +
    (style === 'iconbtn' ? '' : esc(label || raw)) +
    '</a>'
  )
}
function contactBox() {
  popup(
    esc(live.model.business.brand),
    '<small>' +
      esc(live.model.business.address) +
      '</small>' +
      telephone(live.model.support) +
      (Contact.number(live.model.emergency)
        ? '<small>' + t('Emergency', 'အရေးပေါ်') + '</small>' + telephone(live.model.emergency)
        : ''),
  )
}
function stamp(at) {
  if (!at) return ''
  if (!/^\d{4}-\d\d-\d\dT/.test(at)) return esc(at)
  return (
    new Date(at).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Yangon',
    }) + ' MMT'
  )
}
function mapLink(point, label) {
  const p = Contact.point(point)
  if (!p) return ''
  return (
    '<a class="dial" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=' +
    p.lat +
    '&amp;mlon=' +
    p.lng +
    '#map=17/' +
    p.lat +
    '/' +
    p.lng +
    '">' +
    esc(label) +
    ' ↗</a>'
  )
}
function choosePin(city, point, save) {
  const zone = live.model.business.cities.find((c) => c.name === city)
  const center = zone?.lat != null ? [zone.lat, zone.lng] : null
  let current = Contact.point(point)
  popup(
    t('Choose location', 'တည်နေရာရွေးပါ'),
    '<div id="pinMap"></div><small id="pinCoords"></small><button class="btn" type="button" id="pinSave">' +
      t('Save pin', 'တည်နေရာ သိမ်းရန်') +
      '</button><button class="link" type="button" id="pinClear">' +
      t('Remove pin', 'တည်နေရာ ဖယ်ရန်') +
      '</button>',
  )
  const map = L.map('pinMap').setView(current || center || [21, 96], current ? 16 : center ? 12 : 5)
  if (zone?.radius) {
    const circle = L.circle(center, { radius: zone.radius * 1000, color: '#008653', weight: 1 }).addTo(map)
    if (!current) map.fitBounds(circle.getBounds(), { animate: false })
  }
  const marker = L.marker([0, 0])
  const caption = $('#pinCoords'),
    commit = $('#pinSave')
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map)
  function show() {
    commit.disabled = !current
    caption.textContent = current
      ? current.lat.toFixed(6) + ', ' + current.lng.toFixed(6)
      : t('Tap the map to place a pin', 'မြေပုံပေါ်တွင် တည်နေရာ ရွေးပါ')
    if (current) marker.setLatLng(current).addTo(map)
    if (current && !Business.inside(zone, current)) {
      commit.disabled = true
      caption.textContent = t('Choose a pin inside the service area.', 'သတ်မှတ်နယ်မြေအတွင်း ရွေးပေးပါ။')
    }
  }
  show()
  map.on('click', (e) => {
    current = Contact.point(e.latlng.wrap())
    show()
  })
  dlg.addEventListener('close', () => map.remove(), { once: true })
  commit.onclick = () => {
    if (current) {
      dlg.close()
      save(current)
    }
  }
  $('#pinClear').onclick = () => {
    dlg.close()
    save(null)
  }
}
const Safety = (() => {
  let location
  function alerts(issues) {
    const pending = issues.filter((v) => v.kind === 'SOS' && v.status !== 'Resolved')
    const n = pending.filter((v) => v.status === 'Open').length
    let bar = document.getElementById('sosAlert')
    if (!bar) {
      bar = document.createElement('button')
      bar.id = 'sosAlert'
      bar.setAttribute('role', 'alert')
      bar.onclick = async () => {
        await live.refresh()
        go('support')
      }
      document.body.append(bar)
    }
    bar.hidden = !pending.length
    if (!bar.hidden) {
      const title =
        'SOS · ' +
        pending.length +
        (n ? ' · ' + n + (document.documentElement.lang === 'my' ? ' လက်ခံရန်' : ' awaiting response') : '')
      bar.textContent = title
      if (dlg.open && !dlg.querySelector('.sosPanel')) {
        let notice = dlg.querySelector('.urgentNotice')
        if (!notice) {
          notice = document.createElement('strong')
          notice.className = 'urgentNotice'
          notice.setAttribute('role', 'alert')
          dlg.prepend(notice)
        }
        notice.textContent = title
      }
    } else dlg.querySelector('.urgentNotice')?.remove()
  }
  const emergency = () =>
    telephone(
      Contact.number(live.model.emergency) || live.model.support,
      t('Call Office emergency line', 'ရုံးသို့ အရေးပေါ် ဖုန်းခေါ်ရန်'),
    )
  function open(data) {
    location = null
    const passenger = live.role === 'passenger'
    const rides = passenger
      ? live.model.bookings.filter(
          (b) =>
            b.status === 'Confirmed' &&
            live.model.trips.some((d) => d.id === b.trip && ['Scheduled', 'Active'].includes(d.status)),
        )
      : live.model.trips.filter((d) => ['Active', 'Scheduled'].includes(d.status))
    const key = passenger ? 'booking' : 'trip'
    popup(
      t('Emergency SOS', 'အရေးပေါ် SOS'),
      emergency() +
        (passenger && Contact.number(live.me.emergency)
          ? telephone(live.me.emergency, t('Call my emergency contact', 'ကိုယ်ပိုင်အရေးပေါ်ဖုန်း ခေါ်ရန်'))
          : '') +
        '<p>' +
        t(
          'Send your name, contact number and selected trip to EV GO Office. For immediate danger call local emergency services directly.',
          'သင့်အမည်၊ ဖုန်းနှင့် ရွေးထားသောခရီးစဉ်ကို ရုံးသို့ ပို့မည်။ အန္တရာယ်ရှိလျှင် ဒေသခံ အရေးပေါ်ဌာနကို တိုက်ရိုက်ခေါ်ပါ။',
        ) +
        '</p>' +
        (rides.length
          ? '<select aria-label="Trip" id="sosTrip"><option value="">' +
            t('No trip selected', 'ခရီးစဉ် မရွေးပါ') +
            '</option>' +
            rides
              .map((r) => {
                const d = passenger ? live.model.trips.find((x) => x.id === r.trip) : r
                return (
                  '<option value="' +
                  r.id +
                  '" ' +
                  (r.id === data[key] ? 'selected' : '') +
                  '>' +
                  (passenger ? 'BK-' + r.id : tripCode(r.id)) +
                  ' · ' +
                  esc(d.from) +
                  ' → ' +
                  esc(d.to) +
                  ' · ' +
                  d.date +
                  ' ' +
                  d.time +
                  '</option>'
                )
              })
              .join('') +
            '</select>'
          : '') +
        '<textarea maxlength="300" id="sosText" placeholder="' +
        t('Optional details or landmark', 'အကြောင်းအရာ၊ အနီးဆုံးနေရာ (လိုအပ်ပါက)') +
        '"></textarea>' +
        btn('locateSOS', t('Attach my location', 'လက်ရှိတည်နေရာ တွဲပို့ရန်'), 'link') +
        '<small id="fixState" role="status"></small><small id="sosError" role="alert"></small>' +
        btn('sendSOS', t('Send SOS to Office', 'ရုံးသို့ SOS ပို့မည်'), 'btn urgent'),
    )
  }
  function locate() {
    const el = $('#fixState')
    location = null
    const failed = () =>
      (el.textContent = t(
        'GPS unavailable. You can send without a location.',
        'GPS မရပါ။ တည်နေရာ မပါဘဲ ပို့နိုင်သည်။',
      ))
    if (!navigator.geolocation) return failed()
    el.textContent = t('Waiting for GPS. You can send now.', 'GPS စောင့်နေသည်။ ယခုပင် ပို့နိုင်သည်။')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!el.isConnected || !dlg.open) return
        location = Contact.point({ lat: coords.latitude, lng: coords.longitude })
        el.textContent = t('Location attached · ±', 'တည်နေရာ ထည့်ပြီး · ±') + Math.round(coords.accuracy) + ' m'
      },
      failed,
      { timeout: 8000, maximumAge: 15000, enableHighAccuracy: true },
    )
  }
  function send() {
    const id = Number($('#sosTrip')?.value)
    const context = live.role === 'driver' ? { trip: id || undefined } : { booking: id || undefined }
    const known = live.model.issues.map((x) => x.id)
    live.send(
      'sos',
      { ...context, location, text: $('#sosText').value.trim() },
      (id) => {
        dlg.close()
        if (known.includes(id)) return toast(t('SOS already open · #', 'SOS ပို့ထားပြီးပါပြီ · #') + id)
        toast(t('SOS sent to Office · #', 'ရုံးသို့ SOS ပို့ပြီးပါပြီ · #') + id)
      },
      () => {
        $('#sosError').textContent = t(
          'Delivery unconfirmed. Call Office or retry.',
          'ရောက်ရှိကြောင်း အတည်မပြုနိုင်ပါ။ ရုံးသို့ဖုန်းခေါ်ပါ သို့မဟုတ် ပြန်ပို့ပါ။',
        )
      },
    )
  }
  function history(all = false) {
    return live.model.issues
      .filter((v) => v.kind === 'SOS' && (all || v.status !== 'Resolved'))
      .reverse()
      .map(
        (v) =>
          '<div class="sosPanel"><b>SOS #' +
          v.id +
          ' · ' +
          (v.status === 'Open'
            ? t('Sent · Awaiting Office', 'ပို့ပြီး · ရုံးမှ လက်ခံရန်စောင့်နေသည်')
            : v.status === 'Acknowledged'
              ? t('Acknowledged', 'ရုံးမှ လက်ခံပြီး')
              : t('Resolved', 'ဖြေရှင်းပြီး')) +
          '</b>' +
          '<small>' +
          [v.booking ? 'BK-' + v.booking : '', v.trip ? tripCode(v.trip) : '', stamp(v.createdAt)]
            .filter(Boolean)
            .join(' · ') +
          '</small>' +
          (v.ackAt ? '<small>' + esc(v.ackName) + ' · ' + stamp(v.ackAt) + '</small>' : '') +
          (v.resolvedAt
            ? '<small>' + esc(v.resolvedName) + ' · ' + stamp(v.resolvedAt) + '</small>'
            : emergency()) +
          '</div>',
      )
      .join('')
  }
  return { open, locate, send, history, alerts }
})()
function travelDocument(b, d, car, driver, slips, receipt) {
  const id = receipt ? b.receiptNo : b.ticketNo
  if (!id) return ''
  const active = b.riders.filter((r) => !r.canceled)
  const sum = (rows, value) => rows.reduce((n, r) => n + value(r), 0)
  const fare = (r) => r.price + r.extra - r.discount
  const collected = (r) => r.paid + r.cash
  const charged = active.filter((r) => r.state !== 'absent')
  const total = sum(charged, fare),
    balance = total - sum(charged, collected)
  const financialRows = b.fareCredit ? [...b.riders, b.fareCredit] : b.riders
  const gross = sum(financialRows, collected),
    returned = sum(financialRows, (r) => r.refund || 0)
  const pending = sum(
    financialRows.filter((r) => r.canceled || r.noShow),
    (r) => (r.refundTarget ?? collected(r)) - (r.refund || 0),
  )
  const finished = d.status === 'Completed' || active.every((r) => ['dropped', 'absent'].includes(r.state))
  const row = (a, v) => '<div class="docLine"><span>' + a + '</span><b>' + v + '</b></div>'
  const amount = (label, value) => row(label, money(value))
  const when = (at) => (at ? '<small>' + stamp(at) + '</small>' : '')
  const verified = slips.filter((x) => x.booking === b.id && x.status === 'Verified')
  const paid = sum(financialRows, (r) => r.paid)
  const transactions = () => {
    let out =
      sum(verified, (x) => x.amount) === paid
        ? verified
            .map((x) => amount('PAY-' + x.id + ' · ' + esc(x.method) + when(x.verifiedAt), x.amount))
            .join('')
        : amount(t('Office received', 'ရုံးလက်ခံငွေ'), paid)
    for (const r of b.riders) {
      if (r.cash) out += amount(t('Cash', 'ငွေသား') + ' · ' + esc(r.seat) + when(r.recorded), r.cash)
    }
    out += amount(t('Total received', 'လက်ခံငွေ စုစုပေါင်း'), gross)
    for (const r of financialRows) {
      const refunds = r.refundPayments || r.refunds || []
      const label = t('Refund', 'အမ်းငွေ') + ' · ' + esc(r.seat)
      if (r.refund)
        out +=
          sum(refunds, (x) => x.amount) === r.refund
            ? refunds.map((x) => amount(label + when(x.at), -x.amount)).join('')
            : amount(label, -r.refund)
    }
    return (
      out +
      amount(t('Net received', 'အသားတင်ရငွေ'), gross - returned) +
      (pending ? amount(t('Refund outstanding', 'အမ်းရန်ကျန်'), pending) : '')
    )
  }
  return (
    '<article class="travelDoc" data-document="' +
    id +
    '"><div class="docHead"><b>' +
    esc(live.model.business.brand) +
    ' · ' +
    (receipt ? t('E-RECEIPT', 'ပြေစာ') : t('DIGITAL TICKET', 'ခရီးသွားလက်မှတ်')) +
    '</b><h2>' +
    esc(d.from) +
    ' → ' +
    esc(d.to) +
    '</h2><div>' +
    d.date +
    ' · ' +
    d.time +
    ' MMT</div><strong>' +
    id +
    '</strong></div><div class="docBody">' +
    row(
      'BK-' + b.id + ' · ' + tripCode(d.id),
      receipt ? esc(b.status) : finished ? t('Trip ended', 'ခရီးစဉ်ပြီးဆုံးပြီ') : t('Confirmed', 'အတည်ပြုပြီး'),
    ) +
    (!receipt && b.confirmedAt ? row(t('Confirmed on', 'အတည်ပြုချိန်'), stamp(b.confirmedAt)) : '') +
    (receipt
      ? row(t('Booked by', 'ဝယ်ပေးသူ'), esc(b.owner))
      : row(esc(car.model) + ' · ' + esc(car.plate), esc(driver.name))) +
    '<hr>' +
    (receipt ? b.riders : active)
      .map(
        (r) =>
          row(
            esc(r.seat) + ' · ' + esc(r.name),
            r.canceled
              ? t('Cancelled', 'ပယ်ဖျက်ပြီး')
              : r.state === 'absent'
                ? t('No-show · 0', 'မလာပါ · 0')
                : money(fare(r)),
          ) +
          (!receipt ? '<small>' + esc(r.pickup) + ' → ' + esc(r.drop) + '</small>' : '') +
          (r.parcelCount ? '<small>' + t('Parcels', 'ပါဆယ်') + ' × ' + r.parcelCount + '</small>' : '') +
          (r.noShowFee ? amount(t('No-show deduction', 'ပျက်ကွက်ခ ဖြတ်ငွေ'), r.noShowFee) : '') +
          (r.state !== 'absent' && (r.extra || r.discount)
            ? '<small>' +
              t('Seat + parcel − discount', 'ခုံ + ပါဆယ် − လျှော့စျေး') +
              ' · ' +
              fmt(r.price) +
              ' + ' +
              fmt(r.extra) +
              ' − ' +
              fmt(r.discount) +
              '</small>'
            : '') +
          (['absent', 'dropped'].includes(r.state) ? '<small>' + esc(r.state) + '</small>' : ''),
      )
      .join('') +
    '<hr>' +
    amount(t('Active fare', 'လက်ရှိကျသင့်ငွေ'), total) +
    (receipt ? transactions() : amount(t('Paid on active seats', 'လက်ရှိခုံများအတွက် ရငွေ'), total - balance)) +
    amount(t('Outstanding', 'ပေးရန်ကျန်'), balance) +
    '<hr><small>' +
    (receipt
      ? t(
          'Payment record only. Excludes unverified transfers.',
          'ငွေလက်ခံပြေစာသာ ဖြစ်သည်။ မစစ်ဆေးရသေးသော လွှဲငွေများ မပါပါ။',
        )
      : finished
        ? t('Travel closed · For your records', 'ခရီးစဉ် ပြီးဆုံးပြီး မှတ်တမ်း')
        : t(
            'Show this code to the driver. Check the current seat list before boarding.',
            'ယာဉ်မောင်းကို ဤကုဒ်ပြပါ။ မတက်မီ လက်ရှိခုံစာရင်းနှင့် တိုက်စစ်ပါ။',
          )) +
    '</small>' +
    (Contact.number(live.model.support) ? row(t('Office', 'ရုံး'), esc(live.model.support)) : '') +
    '</div></article>'
  )
}
// Compare with the authenticated server state immediately before printing.
async function printDocument() {
  const id = document.querySelector('[data-document]')?.dataset.document
  if (!id) return
  try {
    const data = await live.fetch({})
    if (!data || data.revision < live.revision) throw Error()
    live.apply(data, false, true)
    if (document.querySelector('[data-document]')?.dataset.document !== id)
      return toast(t('Record changed. Review before printing.', 'မှတ်တမ်းပြောင်းသွားပါသည်။ ပြန်စစ်ပါ။'))
    window.print()
  } catch {
    toast(t('Reconnect to check this document.', 'အင်တာနက် ပြန်ချိတ်ပြီး စစ်ပါ။'))
  }
}

// Office and Driver use the same recurrence controls and the same Myanmar day boundaries.
function recurrence(count = 1, interval = 1) {
  return (
    '<div class="seriesFields">' +
    select(
      'repeat',
      t('Departures', 'ခရီးစဉ်အရေအတွက်'),
      Array.from({ length: 31 }, (_, i) => [i + 1, i ? String(i + 1) : t('Once', 'တစ်ကြိမ်')]),
      count,
    ) +
    select(
      'interval',
      t('Repeat every', 'အကြိမ်ကြားကာလ'),
      [1, 2, 3, 4, 5, 6, 7, 14, 21, 28].map((n) => [
        n,
        n === 1 ? t('Day', 'နေ့စဉ်') : n === 7 ? t('Week', 'အပတ်စဉ်') : n + t(' days', ' ရက်'),
      ]),
      interval,
    ) +
    '</div><small id="seriesEnd"></small>'
  )
}
function seriesEnd() {
  const hint = $('#seriesEnd')
  if (!hint) return
  const dates = Schedule.series(
    { date: value('date'), time: value('time') },
    +value('repeat'),
    +value('interval'),
  )
  hint.textContent = dates.length > 1 ? t('Last departure · ', 'နောက်ဆုံးခရီးစဉ် · ') + dates.at(-1) : ''
}
document.addEventListener('input', seriesEnd)

function changeSummary(b, office = false) {
  if (!b.changes?.length) return ''
  const describe = (x) =>
    'TR-' +
    x.trip +
    ' · ' +
    esc(x.from) +
    ' → ' +
    esc(x.to) +
    ' · ' +
    x.date +
    ' ' +
    x.time +
    ' · ' +
    x.seats.join(', ') +
    ' · ' +
    money(x.total)
  return (
    '<details class="changeTrail"><summary>' +
    t('Booking changes', 'ပြောင်းလဲမှုမှတ်တမ်း') +
    ' · ' +
    b.changes.length +
    '</summary>' +
    [...b.changes]
      .reverse()
      .map(
        (x) =>
          '<section><b>' +
          Schedule.day(0, Date.parse(x.at)) +
          (office ? ' · ' + esc(x.staff) : '') +
          ' · ' +
          (x.delta > 0 ? '+' : '') +
          money(x.delta) +
          '</b><small>' +
          describe(x.before) +
          '</small><small>→ ' +
          describe(x.after) +
          '</small></section>',
      )
      .join('') +
    '</details>'
  )
}

const TripSheet = (() => {
  let current, mode, revision
  const title = () => t('Passenger manifest', 'ခရီးသည်စာရင်း')
  function show(id, tab = 0) {
    const office = live.role === 'office'
    if (office && (!can('bookings') || !can('trips'))) return denied()
    const m = live.model,
      d = m.trips.find((x) => x.id === id)
    if (!d || !['Scheduled', 'Active', 'Completed'].includes(d.status)) return dlg.close()
    const rows = office
      ? m.bookings
          .filter((b) => b.trip === id && b.status === 'Confirmed')
          .flatMap((b) =>
            b.riders
              .filter((r) => !r.canceled)
              .map((r) => ({
                ...r,
                booking: b.id,
                hold: m.slips.some((x) => x.booking === b.id && x.status === 'Pending'),
              })),
          )
      : [...d.riders]
    const driver = office ? m.drivers.find((x) => x.id === d.driver) : m.driver
    const vehicle = office ? m.cars.find((x) => x.id === d.car) : d.vehicle
    current = id
    mode = tab
    revision = live.revision
    const labels = [t('Seats', 'ခုံ'), t('Pickups', 'ကြိုရန်'), t('Drop-offs', 'ပို့ရန်')]
    const key = ['seat', 'pickup', 'drop'][mode]
    rows.sort((a, b) => String(a[key]).localeCompare(String(b[key])) || a.seat.localeCompare(b.seat))
    const stop = (r, pickup) => {
      const address = pickup ? r.pickup : r.drop,
        point = pickup ? r.pin : r.end
      return (
        '<div><small>' +
        (pickup ? t('Pickup', 'ကြိုရန်') : t('Drop-off', 'ပို့ရန်')) +
        '</small>' +
        esc(address) +
        ' ' +
        mapLink(point, t('Map', 'မြေပုံ')) +
        '</div>'
      )
    }
    const sheet =
      '<section class="runSheet"><h3>' +
      esc(m.business.brand) +
      ' · TR-' +
      id +
      ' · ' +
      esc(d.from) +
      ' → ' +
      esc(d.to) +
      '</h3>' +
      '<p>' +
      d.date +
      ' · ' +
      d.time +
      ' · ' +
      esc(driver.name) +
      ' · ' +
      esc(vehicle.plate) +
      ' · ' +
      rows.length +
      ' ' +
      t('confirmed', 'အတည်ပြုပြီး') +
      '</p>' +
      '<div class="sheetTools">' +
      labels.map((l, i) => btn('sheetMode:' + i, l, i === tab ? 'btn' : 'btn secondary')).join('') +
      '</div><strong>' +
      labels[tab] +
      '</strong>' +
      (rows
        .map(
          (r) =>
            '<article><div><b>' +
            r.seat +
            ' · ' +
            esc(r.name) +
            '</b> ' +
            telephone(r.phone) +
            '<small>BK-' +
            r.booking +
            ' · ' +
            esc(r.state || 'waiting') +
            '</small></div>' +
            (tab === 2 ? '' : stop(r, true)) +
            (tab === 1 ? '' : stop(r, false)) +
            '<div><small>' +
            t('Balance', 'ကျန်ငွေ') +
            '</small>' +
            (r.state === 'absent'
              ? '—'
              : r.hold
                ? t('Check transfer', 'ငွေလွှဲစစ်ရန်')
                : money(r.price + r.extra - r.discount - r.paid - r.cash)) +
            (r.parcelCount ? '<small>' + t('Parcels', 'ပါဆယ်') + ' × ' + r.parcelCount + '</small>' : '') +
            '</div>' +
            (r.note ? '<small class="sheetNote">' + esc(r.note) + '</small>' : '') +
            '</article>',
        )
        .join('') || '<p>' + t('No confirmed passengers', 'အတည်ပြုပြီး ခရီးသည်မရှိပါ') + '</p>') +
      (rows.length && (!office || can('export'))
        ? btn('sheetPrint', t('Print / Save PDF', 'ပုံနှိပ် / PDF'))
        : '') +
      '</section>'
    if (dlg.open) dlg.close()
    popup(title(), sheet, '', true)
  }
  async function handle(a, b) {
    if (a === 'sheetOpen') return show(+b)
    if (!dlg.open || !dlg.querySelector('.runSheet')) return
    if (a === 'sheetMode') return show(current, +b)
    if (a !== 'sheetPrint' || (live.role === 'office' && !can('export'))) return
    try {
      const fresh = await live.fetch({})
      if (!dlg.open || !dlg.querySelector('.runSheet')) return
      if (fresh.revision !== revision) {
        dlg.close()
        live.apply(fresh, false, true)
        return toast(t('Trip updated. Reopen the manifest.', 'ခရီးစဉ်ပြောင်းသွားသည်။ စာရင်းပြန်ဖွင့်ပါ။'))
      }
      window.print()
    } catch {
      return toast(t('Reconnect before printing', 'အင်တာနက်ပြန်ချိတ်ပါ'))
    }
  }
  return { handle }
})()
