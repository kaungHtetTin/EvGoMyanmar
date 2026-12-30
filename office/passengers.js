// Load only the requested Office page. Account data never enters the shared app model.
const PassengerUI = (() => {
  let kind = '',
    offset = 0,
    version,
    selected,
    detailOffset = 0,
    payment = false,
    delay,
    request = 0
  const manage = () => can('people') && can('user')
  const permission = (k) => manage() && (role().id === 1 || can(k))
  const type = (k) => (k === 'Registered' ? t('Registered', 'အကောင့်ရှိသူ') : t('Guest', 'ဧည့်သည်'))
  const actions = () => [t('All passengers', 'အားလုံး'), type('Registered'), type('Guest')]
  const archive = () => permission('passengerArchive')
  const login = () => permission('passengerLogin')
  const statusText = (k) => t(k, statusMap[k] || k)
  const head = (x) =>
    '<div class="row pxIdentity">' +
    av(x.name, x.kind === 'Registered' ? FileUI.find('passengerPhoto', +x.key.slice(1))?.url : '') +
    sub(esc(x.name), [x.phone ? telephone(x.phone) : '', esc(x.email)].filter(Boolean).join('<br>')) +
    '</div>'

  async function api(args, payload) {
    const res = await fetch('/api/auth/passengers?' + new URLSearchParams({ role: 'office', ...args }), {
      headers: { 'Content-Type': 'application/json', 'X-EVGO-Account': String(live.me.id) },
      method: payload ? 'POST' : 'GET',
      body: payload ? JSON.stringify(payload) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(14000),
    })
    if (res.status === 401) live.account()
    const data = await res.json()
    if (!res.ok) throw Error(data.error)
    return data
  }
  function pager(start, count, action) {
    return start || count > 20
      ? row(
          '<small>' +
            fmt(start + 1) +
            '–' +
            fmt(Math.min(count, start + 20)) +
            ' / ' +
            fmt(count) +
            '</small>',
          actrow(
            btn(action + ':' + (start - 20), t('Previous', 'ရှေ့သို့'), 'btn secondary', '', !start),
            btn(action + ':' + (start + 20), t('Next', 'နောက်သို့'), 'btn secondary', '', start + 20 >= count),
          ),
          'pxPager',
        )
      : ''
  }
  const spent = () => t('Total spent', 'စုစုပေါင်းပေးငွေ')
  const balance = () => t('Outstanding', 'ကျန်ငွေ')
  const trips = () => t('Trips', 'ခရီးစဉ်')
  function page() {
    return (
      listHeader(
        title('people') + ' <span class="num" id="pxCount">…</span>',
        t('Accounts, buyers and riders', 'အကောင့်များ၊ လက်မှတ်ဝယ်သူနှင့် ခရီးသည်များ'),
        '<div class="directoryTools">' +
          directoryFilters(['Active', 'Suspended', 'Banned', 'Disabled', 'Archived'], '') +
          (manage() ? action('pxAdd', t('Add passenger', 'ခရီးသည်ထည့်ရန်')) : '') +
          '</div>',
      ) +
      '<div class="pxKinds">' +
      tabs('pxKind', actions(), ['', 'Registered', 'Guest'].indexOf(kind)) +
      '</div>' +
      '<section class="card panel directory" id="pxRows">' +
      empty(t('Loading…', 'ခဏစောင့်ပါ…')) +
      '</section>'
    )
  }
  function load() {
    clearTimeout(delay)
    const panel = $('#pxRows')
    if (!panel) return
    const seq = ++request
    delay = setTimeout(
      async () => {
        try {
          const data = await api({ kind, offset, q: query.trim(), status: filter })
          if (!panel.isConnected || seq !== request) return
          if (offset && offset >= data.count) {
            offset = 0
            return load()
          }
          const moneyView = data.items[0]?.spent !== undefined
          $('#pxCount').textContent = fmt(data.count)
          panel.innerHTML =
            table(
              [
                t('Passenger', 'ခရီးသည်'),
                t('Type', 'အမျိုးအစား'),
                trips(),
                ...(moneyView ? [spent(), balance()] : []),
                t('Status', 'အခြေအနေ'),
                '',
              ],
              data.items.map((x) => [
                head(x),
                tag(type(x.kind), x.kind === 'Registered' ? 'blue' : ''),
                fmt(x.trips),
                ...(moneyView ? [money(x.spent), money(x.balance)] : []),
                badge(x.status),
                more('pxView:' + x.key, t('Profile', 'ကိုယ်ရေး')),
              ]),
            ) + pager(offset, data.count, 'pxPage')
        } catch (e) {
          if (panel.isConnected)
            panel.innerHTML = info(esc(e.message)) + secondary('pxRetry', t('Retry', 'ပြန်ကြိုးစားရန်'))
        }
      },
      query ? 180 : 0,
    )
  }
  function bookingLink(id) {
    return can('bookings') ? link('book:' + id, code('BK', id)) : code('BK', id)
  }
  function history(x) {
    const rows = [],
      entries = x.history.map((e) => ({ ...e, b: book(e.id) })).filter((e) => e.b)
    if (!payment)
      return table(
        t(['Booking', 'Trip', 'Role / seat', 'Status'], ['လက်မှတ်', 'ခရီးစဉ်', 'ဝယ်သူ / ခုံ', 'အခြေအနေ']),
        entries.map(({ id, b, buyer, seats }) => {
          const d = trip(b.trip)
          return [
            bookingLink(id),
            sub(path(d), esc(d.date + ' · ' + d.time)),
            [buyer ? t('Buyer', 'ဝယ်သူ') : '', esc(seats.join(', '))].filter(Boolean).join(' · '),
            badge(b.status) + ' ' + badge(d.status),
          ]
        }),
      )
    for (const { id, b, buyer } of entries) {
      if (!buyer) continue
      const add = (label, amount, at, status) =>
        rows.push([bookingLink(id), esc(label), esc(at?.slice(0, 10) || '—'), money(amount), badge(status)])
      let received = 0
      for (const v of x.transfers.filter((v) => v.booking === id)) {
        add(v.method, v.amount, v.date, v.status)
        if (v.status === 'Verified') received += v.amount
      }
      let paid = 0
      for (const r of [...b.riders, b.fareCredit].filter(Boolean)) {
        paid += r.paid
        if (r.cash) add(t('Cash', 'ငွေသား') + ' · ' + r.seat, r.cash, r.recorded, 'Paid')
        let returned = 0
        for (const v of r.refunds || r.refundPayments || []) {
          add(t('Refund', 'ပြန်အမ်းငွေ') + ' · ' + r.seat, -v.amount, v.at, 'Refunded')
          returned += v.amount
        }
        if (r.refund > returned) add(t('Refund', 'ပြန်အမ်းငွေ'), returned - r.refund, '', 'Refunded')
        if ((r.canceled || r.noShow) && Finance.remaining(r))
          add(t('Refund due', 'ပြန်အမ်းရန်'), Finance.remaining(r), '', 'Pending')
      }
      if (paid > received) add(t('Transfer', 'ငွေလွှဲ'), paid - received, '', 'Paid')
      if (b.status !== 'Cancelled' && due(b) > 0) add(balance(), due(b), '', 'Unpaid')
    }
    return table(
      t(['Booking', 'Method', 'Date', 'Amount', 'Status'], ['လက်မှတ်', 'နည်းလမ်း', 'ရက်စွဲ', 'ငွေ', 'အခြေအနေ']),
      rows,
    )
  }
  function details() {
    const x = selected,
      archived = x.status === 'Archived',
      financial = x.spent !== undefined
    const buttons = []
    if (archived) {
      if (archive()) buttons.push(btn('pxRestore', t('Restore', 'ပြန်ယူရန်')))
    } else if (manage()) {
      buttons.push(
        secondary('pxEdit', t('Edit', 'ပြင်ရန်')),
        secondary('pxStatus', t('Change status', 'အခြေအနေပြောင်းရန်')),
      )
      if (login() && x.status === 'Active')
        buttons.push(
          x.kind === 'Registered'
            ? secondary('pxReset', t('Reset password', 'စကားဝှက်ပြန်သတ်မှတ်ရန်'))
            : secondary('pxConvert', t('Create login', 'အကောင့်ဖွင့်ရန်')),
        )
      if (archive()) buttons.push(danger('pxDelete', t('Delete', 'ဖျက်ရန်')))
    }
    popup(
      t('Passenger profile', 'ခရီးသည်အချက်အလက်'),
      row(head(x), actrow(tag(type(x.kind)), badge(x.status))) +
        (x.emergency ? line(t('Emergency contact', 'အရေးပေါ်ဖုန်း'), telephone(x.emergency)) : '') +
        (x.temporary
          ? info(t('Password change required at sign-in.', 'အကောင့်ဝင်ချိန်တွင် စကားဝှက်ပြောင်းရန်လိုပါသည်။'))
          : '') +
        (x.archive ? line(t('Deletion reason', 'ဖျက်ရသည့်အကြောင်း'), esc(x.archive.reason)) : '') +
        '<div class="pxMetrics">' +
        sub(fmt(x.trips), t('Completed trips', 'ပြီးဆုံးသည့်ခရီးစဉ်')) +
        (financial ? sub(money(x.spent), spent()) + sub(money(x.balance), balance()) : '') +
        '</div>' +
        (financial
          ? info(
              t(
                'Buyer totals include all seats, less refunds paid. Trips count completed rides only.',
                'ဝယ်သူပေးငွေတွင် ခုံအားလုံးပါပြီး ပြန်အမ်းပြီးငွေ နုတ်ထားသည်။ ခရီးစဉ်မှာ ကိုယ်တိုင်စီးပြီးသည့် အကြိမ်ရေဖြစ်သည်။',
              ),
            )
          : '') +
        (financial
          ? tabs(
              'pxHistory',
              [t('Booking history', 'လက်မှတ်မှတ်တမ်း'), t('Payment history', 'ငွေပေးချေမှု')],
              +payment,
            )
          : '<h3>' + t('Booking history', 'လက်မှတ်မှတ်တမ်း') + '</h3>') +
        history(x) +
        pager(detailOffset, x.count, 'pxMore'),
      actrow(...buttons),
      true,
    )
  }
  async function open(key, start = 0, payments = false) {
    const seq = ++request
    try {
      const data = await api({ key, offset: start, payments: +payments })
      if (seq !== request || !can('people')) return
      if (data.revision !== live.revision) {
        await live.refresh()
        if (data.revision !== live.revision) throw Error(t('Refresh and try again.', 'ထပ်မံဖွင့်ကြည့်ပါ။'))
      }
      if (seq !== request || !can('people')) return
      payment = payments
      version = data.revision
      selected = data.detail
      detailOffset = start
      details()
    } catch (e) {
      flash(e.message)
    }
  }
  function form(op) {
    const x = selected,
      registered = ['convert', 'register'].includes(op) || x?.kind === 'Registered'
    const fresh = ['guest', 'register'].includes(op)
    const titles = {
      guest: t('Add guest', 'ဧည့်သည်ထည့်ရန်'),
      register: t('Add registered passenger', 'အကောင့်ဖွင့်ရန်'),
      convert: t('Create login', 'အကောင့်ဖွင့်ရန်'),
      edit: t('Edit passenger', 'ခရီးသည်အချက်အလက်ပြင်ရန်'),
      status: t('Change status', 'အခြေအနေပြောင်းရန်'),
      reset: t('Reset password', 'စကားဝှက်ပြန်သတ်မှတ်ရန်'),
      archive: t('Delete passenger', 'ခရီးသည်ဖျက်ရန်'),
      restore: t('Restore passenger', 'ခရီးသည်ပြန်ယူရန်'),
    }
    let html = fresh && login() ? tabs('pxNew', [type('Guest'), type('Registered')], +registered) : ''
    if (fresh || op === 'edit' || op === 'convert') {
      const lock = registered && !login() ? 'readonly' : ''
      html += fields(
        field('pxName', t('Name', 'အမည်'), x?.name),
        field(
          'pxPhone',
          t('Phone', 'ဖုန်း'),
          x?.phone,
          'type="tel" ' + (op === 'convert' || (x && x.status !== 'Active') ? 'readonly' : lock),
        ),
        registered ? field('pxEmail', t('Email', 'အီးမေးလ်'), x?.email, 'type="email" ' + lock) : '',
        field(
          'pxEmergency',
          t('Emergency phone (optional)', 'အရေးပေါ်ဖုန်း (ရှိလျှင်)'),
          x?.emergency,
          'type="tel"',
        ),
      )
      if (registered)
        html += info(
          op === 'edit'
            ? t(
                'Saving signs this passenger out. Existing tickets keep their original contact details.',
                'သိမ်းပြီးလျှင် ပြန်ဝင်ရမည်။ လက်မှတ်ဟောင်းရှိ ဖုန်းနံပါတ် မပြောင်းပါ။',
              )
            : t(
                'Enter a phone or email. A phone is needed to book.',
                'ဖုန်း သို့မဟုတ် အီးမေးလ်ထည့်ပါ။ လက်မှတ်ဝယ်ရန် ဖုန်းလိုပါသည်။',
              ),
        )
    } else html += head(x)
    if (['convert', 'register', 'reset'].includes(op)) {
      html +=
        fields(
          select(
            'pxVerify',
            t('Identity verified by', 'အတည်ပြုသည့်နည်းလမ်း'),
            [
              ['', t('Choose…', 'ရွေးရန်')],
              ['in-person', t('In person', 'လူကိုယ်တိုင်')],
              ['callback', t('Verified callback', 'ဖုန်းပြန်ဆက်စစ်ပြီး')],
            ],
            '',
          ),
          field(
            'pxPassword',
            t('Temporary password', 'ယာယီစကားဝှက်'),
            '',
            'type="password" autocomplete="new-password"',
          ),
        ) +
        info(
          t(
            'Use 10–110 characters. Expires in 24 hours. Change required on first login.',
            'စာလုံး ၁၀ မှ ၁၁၀ ထိ။ ၂၄ နာရီအတွင်း ပထမဆုံးဝင်ပြီး စကားဝှက်ပြောင်းရပါမည်။',
          ),
        )
    }
    if (op === 'status')
      html +=
        select(
          'pxState',
          t('Status', 'အခြေအနေ'),
          ['Active', 'Suspended', 'Banned'].map((k) => [k, statusText(k)]),
          x.status,
        ) +
        info(
          t(
            'Suspension and bans block sign-in and new bookings.',
            'ရပ်ဆိုင်း၊ ပိတ်ပင်ပါက အကောင့်ဝင်ခြင်းနှင့် လက်မှတ်အသစ်ဝယ်ခြင်း ပိတ်မည်။',
          ),
        )
    if (op === 'archive')
      html +=
        info(
          x.open
            ? t(
                'Resolve open bookings, balances and refunds first.',
                'ခရီးစဉ်၊ ပေးရန်နှင့် ပြန်အမ်းရန် ကျန်ငွေများ အရင်ရှင်းပါ။',
              )
            : t(
                'Login stops. History is retained and the profile can be restored.',
                'အကောင့်ဝင်ခွင့်ပိတ်မည်။ မှတ်တမ်းများမပျက်ဘဲ ပြန်ယူနိုင်ပါသည်။',
              ),
        ) + area('pxReason', t('Deletion reason', 'ဖျက်ရသည့်အကြောင်း'))
    if (op === 'restore') html += line(t('Previous status', 'မူလအခြေအနေ'), badge(x.archive.previous))
    popup(
      titles[op],
      html,
      actrow(
        secondary(fresh ? 'close' : 'pxBack', t('Cancel', 'မလုပ်တော့ပါ')),
        btn(
          'pxSave:' + op,
          ['archive', 'restore', 'reset'].includes(op) ? titles[op] : t('Save', 'သိမ်းရန်'),
          op === 'archive' ? 'btn danger' : 'btn',
          '',
          op === 'archive' && x.open,
        ),
      ),
    )
  }
  async function savePerson(op) {
    const payload = { op, revision: version, key: selected?.key }
    if ($('#pxName'))
      Object.assign(payload, {
        name: value('pxName'),
        phone: value('pxPhone'),
        email: value('pxEmail'),
        emergency: value('pxEmergency'),
      })
    if ($('#pxPassword'))
      Object.assign(payload, { password: $('#pxPassword').value, verification: value('pxVerify') })
    if (op === 'archive') payload.reason = value('pxReason')
    if (op === 'status') payload.status = value('pxState')
    live.busy = true
    try {
      await api({}, payload)
      dlg.close()
      dlg.innerHTML = ''
      if (['register', 'guest', 'convert', 'restore'].includes(op)) {
        kind = ''
        filter = query = ''
        offset = 0
      }
      if (op === 'edit' || op === 'status') {
        filter = query = ''
        offset = 0
      }
      selected = null
      try {
        const updated = await live.fetch({})
        if (updated) live.apply(updated, false, true)
        toast(t('Saved', 'သိမ်းပြီးပါပြီ'))
      } catch {
        render()
        toast(t('Saved. Refresh to see changes.', 'သိမ်းပြီးပါပြီ။ စာမျက်နှာပြန်ဖွင့်ပါ။'))
      }
    } catch (e) {
      flash(e.message)
    } finally {
      live.busy = false
    }
  }
  function reset() {
    request++
    kind = ''
    offset = 0
    selected = null
  }
  function handle(a, b) {
    if (!can('people')) return denied()
    switch (a) {
      case 'pxFind': {
        const q = value('search')
        go('people')
        query = q.slice(0, 96)
        return render()
      }
      case 'pxKind':
        kind = ['', 'Registered', 'Guest'][+b]
        offset = 0
        return render()
      case 'pxPage':
        offset = +b
        return load()
      case 'pxRetry':
        return load()
      case 'pxView':
        return open(b)
      case 'pxMore':
        return open(selected.key, +b, payment)
      case 'pxHistory':
        return open(selected.key, 0, !!+b)
      case 'pxBack':
        return details()
      case 'pxAdd':
        request++
        version = live.revision
        selected = null
        return form('guest')
      case 'pxNew':
        return form(+b ? 'register' : 'guest')
      case 'pxEdit':
        return form('edit')
      case 'pxDelete':
        return form('archive')
      case 'pxStatus':
        return form('status')
      case 'pxRestore':
        return form('restore')
      case 'pxConvert':
        return form('convert')
      case 'pxReset':
        return form('reset')
      case 'pxSave':
        return savePerson(b)
    }
  }
  return {
    page,
    load,
    handle,
    reset,
    first() {
      offset = 0
    },
  }
})()
