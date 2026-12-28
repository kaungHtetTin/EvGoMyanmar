const Operations = (() => {
  let selected = '',
    calendar = false
  const summary = (list) => {
    const trips = list.filter((x) => ['Scheduled', 'Active', 'Completed'].includes(x.status))
    let capacity = 0,
      confirmed = 0,
      pending = 0,
      open = 0
    for (const d of trips) {
      capacity += Object.values(d.prices).filter(Boolean).length
      for (const b of db(d)) {
        if (b.status === 'Confirmed') confirmed += living(b).length
        if (b.status === 'Pending') pending += living(b).length
      }
      if (bookable(d)) open += free(d).length
    }
    return (
      '<div class="tripStats">' +
      [
        [t('Trips', 'ခရီးစဉ်'), trips.length],
        [t('Confirmed', 'အတည်ပြုပြီး'), confirmed],
        [t('Pending', 'စောင့်ဆိုင်း'), pending],
        [t('Open for sale', 'ရောင်းရန်ကျန်'), open],
        [
          t('Confirmed seats', 'ရောင်းပြီးနှုန်း'),
          (capacity ? Math.round((100 * confirmed) / capacity) : 0) + '%',
        ],
      ]
        .map(([a, v]) => '<div><small>' + a + '</small><b>' + v + '</b></div>')
        .join('') +
      '</div>'
    )
  }
  const caption = () => (calendar ? t('List view', 'စာရင်း') : t('Calendar', 'ပြက္ခဒိန်'))
  const toggle = () => secondary('opsCalendar', caption())
  function month() {
    const first = selected.slice(0, 7) + '-01',
      base = Date.parse(first + 'T00:00Z'),
      shift = (new Date(base).getUTCDay() + 6) % 7
    const days = new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 0)).getUTCDate()
    const daysMap = new Map()
    for (const d of S.trips)
      if (!['Rejected', 'Cancelled'].includes(d.status)) daysMap.set(d.date, (daysMap.get(d.date) || 0) + 1)
    return panel(
      new Date(base).toLocaleDateString(S.my ? 'my-MM' : 'en-GB', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      '<div class="monthGrid">' +
        t(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], ['လာ', 'ဂါ', 'ဟူး', 'တေး', 'ကြာ', 'နေ', 'နွေ'])
          .map((x) => '<small>' + x + '</small>')
          .join('') +
        '<span></span>'.repeat(shift) +
        Array.from({ length: days }, (_, i) => {
          const key = Schedule.day(i, base),
            count = daysMap.get(key)
          return btn(
            'opsDate:' + key,
            '<span>' + (i + 1) + '</span>' + (count ? '<b>' + count + '</b>' : ''),
            'calDay ' + (key === selected ? 'chosen' : '') + (key === day() ? ' today' : ''),
            key,
          )
        }).join('') +
        '</div>',
      actrow(
        secondary('opsMonth:-1', '‹'),
        secondary('opsDate:' + day(), t('Today', 'ယနေ့')),
        secondary('opsMonth:1', '›'),
      ),
    )
  }
  function board() {
    selected ||= day()
    const list = S.trips.filter((d) => d.date === selected).sort((a, b) => a.time.localeCompare(b.time))
    const first = list.find((d) => bookable(d) && free(d).length)
    return (
      listHeader(
        title('trips'),
        selected,
        actrow(
          toggle(),
          can('trip') ? action('opsCreate', t('New trip', 'ခရီးစဉ်တင်ရန်')) : '',
          first && can('book') ? action('newBook:' + first.id, t('New booking', 'လက်မှတ်တင်ရန်'), 'plus') : '',
        ),
      ) +
      '<div class="calendarLayout">' +
      month() +
      '<div>' +
      summary(list) +
      panel(selected, tripTable(list)) +
      '</div></div>'
    )
  }
  const digits = (x) => (Contact.number(x) || '').replace(/^\+?95(?=9)/, '0')
  function matches(phone) {
    const key = digits(phone)
    if (!key) return []
    return S.bookings
      .filter((b) => digits(b.phone) === key || b.riders.some((r) => digits(r.phone) === key))
      .reverse()
  }
  function lookup() {
    popup(
      t('Customer history', 'ခရီးသည်မှတ်တမ်း'),
      field('customerPhone', t('Phone number', 'ဖုန်းနံပါတ်'), '', 'type="tel" autofocus') +
        '<div id="customerResults"></div>',
      '',
      true,
    )
  }
  function historyResults() {
    const phone = value('customerPhone'),
      rows = matches(phone)
    $('#customerResults').innerHTML = !rows.length
      ? empty()
      : rows
          .map((b) => {
            const d = trip(b.trip)
            return card(
              row(sub(esc(b.owner), 'BK-' + b.id + ' · ' + d.date + ' ' + d.time), badge(b.status)) +
                path(d) +
                '<small>' +
                b.riders.map((r) => esc(r.name) + ' · ' + r.seat).join(', ') +
                '</small>' +
                actrow(
                  secondary('book:' + b.id, t('Details', 'အသေးစိတ်')),
                  can('book') ? btn('opsAgain:' + b.id, t('Book again', 'ထပ်မှာရန်')) : '',
                ),
            )
          })
          .join('')
  }
  const open = (n = 1) =>
    S.trips
      .filter((d) => bookable(d) && free(d, bookDraft?.id).length >= n)
      .sort((a, b) => Schedule.start(a) - Schedule.start(b))
  function copyCustomer() {
    const phone = value('bookPhone'),
      record = matches(phone)[0]
    if (!record) return flash(t('No previous booking for this number.', 'ယခင် မှတ်တမ်းမရှိပါ။'))
    const same = digits(record.phone) === digits(phone)
    const rider = record.riders.find((x) => digits(x.phone) === digits(phone))
    $('#owner').value = same ? record.owner : rider.name
    $('#linkBuyer').checked = false
    if (!$('#rname').value && rider) fillRider(record, rider)
  }
  function fillRider(b, r) {
    const src = trip(b.trip),
      target = trip(bookDraft.trip)
    const current = living(bookDraft)[seatIndex]
    $('#rname').value = r.name
    $('#rphone').value = r.phone
    for (const [city, address, pin] of [
      ['from', 'pickup', 'pin'],
      ['to', 'drop', 'end'],
    ]) {
      $('#' + address).value = src[city] === target[city] ? r[address] : ''
      current[pin] = src[city] === target[city] ? r[pin] : null
    }
  }
  function again(b) {
    const src = trip(b.trip),
      people = living(b).length ? living(b) : b.riders
    const d = S.trips
      .filter((x) => x.from === src.from && x.to === src.to && bookable(x) && free(x).length >= people.length)
      .sort((a, b) => Schedule.start(a) - Schedule.start(b))[0]
    if (!d)
      return flash(t('No open departure on this route with enough seats.', 'ဤလမ်းကြောင်းအတွက် ခုံလွတ်မလုံလောက်ပါ။'))
    startBooking(d.id)
    bookDraft.owner = b.owner
    bookDraft.phone = b.phone
    const seats = free(d)
    bookDraft.riders = people.map((r) => {
      const seat = seats.splice(Math.max(0, seats.indexOf(r.seat)), 1)[0]
      const { name, phone, pickup, drop, pin, end } = r
      return { ...dataSeat(seat, d.prices[seat]), name, phone, pickup, drop, pin, end }
    })
    bookDraft.repeatOf = b.id
    seatPage()
  }
  function seats(d) {
    const b = bookDraft,
      old = book(b.id),
      names = living(b)
    const avail = free(d, b.id).filter((id) => !b.riders.some((r) => r.canceled && r.seat === id))
    if (avail.length < names.length) {
      seatPage()
      return flash(t('Not enough seats', 'ခုံလွတ်မလုံလောက်ပါ'))
    }
    const prev = trip(b.trip)
    b.trip = d.id
    const used = new Set(names.map((r) => r.seat).filter((id) => avail.includes(id)))
    for (const [i, r] of names.entries()) {
      if (!avail.includes(r.seat)) {
        r.seat = avail.find((id) => !used.has(id))
        used.add(r.seat)
      }
      const orig = old && living(old)[i]
      r.price = orig && old.trip === d.id && orig.seat === r.seat ? orig.price : d.prices[r.seat]
      if (r.parcelCount != null)
        r.extra =
          orig && old.trip === d.id && orig.parcelCount === r.parcelCount
            ? orig.extra
            : r.parcelCount * Business.prices(S.business, d).parcel
      if (prev.from !== d.from) {
        r.pickup = ''
        r.pin = null
      }
      if (prev.to !== d.to) {
        r.drop = ''
        r.end = null
      }
    }
    seatPage()
  }
  function datePicker(b) {
    const d = trip(b.trip)
    return fields(
      field('moveDate', t('Departure date', 'ခရီးထွက်ရက်'), d.date, 'type="date" min="' + day() + '"'),
      select(
        'moveHour',
        t('Same route · departures', 'လမ်းကြောင်းတူ ခရီးစဉ်'),
        open(living(b).length || 1)
          .filter((x) => x.date === d.date && x.from === d.from && x.to === d.to)
          .map((x) => [x.id, x.time + ' · TR-' + x.id]),
        d.id,
      ),
    )
  }
  function diff(b) {
    const old = book(b.id)
    if (!old)
      return b.repeatOf
        ? info(
            t(
              'Copied contacts and stops only. Review seats, addresses and parcels.',
              'အမည်၊ ဖုန်းနှင့် နေရာများ ကူးထားပါသည်။ ခုံနှင့် ပါဆယ်ပြန်စစ်ပါ။',
            ),
          )
        : ''
    const change = total(b) - total(old),
      split = Finance.repricing(living(b))
    return (
      '<div class="fareChange">' +
      line(t('Previous fare', 'ယခင်ဈေး'), money(total(old))) +
      line(t('New fare', 'ဈေးအသစ်'), money(total(b))) +
      line(t('Difference', 'ကွာခြားငွေ'), (change > 0 ? '+' : '') + money(change)) +
      (split.credit
        ? line(t('Office refund due', 'ရုံးမှ ပြန်အမ်းရန်'), money(split.credit))
        : line(t('Balance due', 'ကျန်ငွေ'), money(Math.max(0, due(b))))) +
      '</div>'
    )
  }
  function review(b) {
    const old = book(b.id),
      d = trip(b.trip)
    popup(
      t('Review booking change', 'လက်မှတ်ပြောင်းလဲမှု စစ်ဆေးရန်'),
      line(t('From', 'မူလ'), trip(old.trip).date + ' ' + trip(old.trip).time + ' · TR-' + old.trip) +
        line(t('To', 'အသစ်'), d.date + ' ' + d.time + ' · TR-' + d.id) +
        path(d) +
        living(b)
          .map((r, i) => line(esc(r.name), living(old)[i].seat + ' → ' + r.seat))
          .join('') +
        diff(b) +
        info(
          t(
            'Saving replaces the ticket and tracking links. Share the new links after confirmation.',
            'သိမ်းပြီးလျှင် လက်မှတ်နှင့် တည်နေရာလင့်ခ်အသစ်ကို ပြန်မျှဝေပါ။',
          ),
        ),
      actrow(secondary('opsBack', t('Back', 'နောက်သို့')), btn('opsConfirm', t('Confirm change', 'ပြောင်းလဲမည်'))),
    )
  }
  function handle(a, b) {
    if (a === 'opsCalendar' && can('trips')) {
      calendar = !calendar
      return render()
    }
    if (a === 'opsMonth' && can('trips')) {
      const date = new Date(selected.slice(0, 7) + '-01T00:00Z')
      date.setUTCMonth(date.getUTCMonth() + Number(b))
      selected = date.toISOString().slice(0, 10)
      return render()
    }
    if (a === 'opsDate' && can('trips')) {
      selected = b
      return render()
    }
    if (a === 'opsCreate' && can('trip') && can('trips')) {
      if (selected < day()) return flash(t('Choose today or later', 'ယနေ့မှစ၍ ရွေးပါ'))
      startTrip()
      if ($('#scheduleHint')) {
        $('#date').value = selected
        scheduleHint()
      }
      return
    }
    if (!can('bookings')) return denied()
    if (a === 'opsLookup') return lookup()
    if (!can('book')) return denied()
    if (a === 'opsAgain') return again(book(b))
    if (a === 'opsBuyer') return copyCustomer()
    if (a === 'opsRider') {
      const key = digits(value('rphone')),
        src = matches(value('rphone')).find((x) => x.riders.some((r) => digits(r.phone) === key))
      if (!src) return flash(t('No passenger found', 'ခရီးသည် ရှာမတွေ့ပါ'))
      return fillRider(
        src,
        src.riders.find((x) => digits(x.phone) === key),
      )
    }
    if (a === 'opsBack') return riderForm()
    if (a === 'opsConfirm') return saveBooking(true)
  }
  document.addEventListener('input', (e) => {
    const el = e.target
    if (el.id === 'customerPhone') historyResults()
    if (el.id === 'bookPhone' && $('#linkBuyer')) {
      $('#linkBuyer').checked = false
      if (!value('owner') && matches(el.value).length) copyCustomer()
    }
    if (el.id === 'rphone' && !value('rname')) {
      const key = digits(el.value),
        src = matches(el.value).find((x) => x.riders.some((r) => digits(r.phone) === key))
      if (src)
        fillRider(
          src,
          src.riders.find((x) => digits(x.phone) === key),
        )
    }
  })
  document.addEventListener('change', (e) => {
    if (e.target.id === 'moveHour') return seats(trip(e.target.value))
    if (e.target.id !== 'moveDate') return
    const d = trip(bookDraft.trip)
    const target = open(living(bookDraft).length || 1).find(
      (x) => x.date === e.target.value && x.from === d.from && x.to === d.to,
    )
    if (!target) {
      e.target.value = d.date
      return flash(t('No matching departure with enough seats.', 'ခုံလွတ်ရှိသောခရီးစဉ် မတွေ့ပါ။'))
    }
    seats(target)
  })
  return { summary, board, show: () => calendar, toggle, handle, seats, datePicker, diff, review }
})()
