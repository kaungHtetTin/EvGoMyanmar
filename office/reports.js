const Reports = (() => {
  let kind = 'book',
    start,
    end,
    driver = 0,
    draft
  const ledger = () => S.accounting
  const name = (id) => (id ? drv(id)?.name + ' #' + id : '—')
  const include = (id) => !driver || driver === id
  const range = (date) => date >= start && date <= end
  const total = (rows, k) => rows.reduce((v, x) => v + x[k], 0)
  const types = () => ({
    book: t('Daily accounting', 'နေ့စဉ် ငွေစာရင်း'),
    expenses: t('Office expenses', 'ရုံးအသုံးစရိတ်'),
    profit: t('Monthly profit & loss', 'လစဉ်အမြတ်အရှုံး'),
    journal: t('Transactions', 'ငွေဝင်ထွက်'),
    bank: t('Receiving accounts', 'ငွေလက်ခံအကောင့်များ'),
    balances: t('Outstanding balances', 'ရှင်းရန်ကျန်ငွေ'),
    operations: t('Operations', 'လုပ်ငန်း'),
    history: t('Daily closings', 'နေ့ပိတ်မှတ်တမ်း'),
    day: t('Daily revenue', 'နေ့စဉ်ဝင်ငွေ'),
    month: t('Monthly revenue', 'လစဉ်ဝင်ငွေ'),
    statement: t('Driver statement', 'ယာဉ်မောင်းစာရင်း'),
    route: t('Revenue by route', 'လမ်းကြောင်းအလိုက် ဝင်ငွေ'),
    vehicle: t('Revenue by vehicle', 'ကားအလိုက် ဝင်ငွေ'),
    commission: t('Commission', 'ကော်မရှင်'),
    refunds: t('Refunds', 'ငွေပြန်အမ်းစာရင်း'),
    settlements: t('Settlements & cash-outs', 'ငွေရှင်းတမ်းနှင့် ထုတ်ငွေ'),
  })
  const byTrip = () => ['day', 'month', 'statement', 'route', 'vehicle', 'commission'].includes(kind)
  const filterable = () => !['book', 'history', 'operations', 'expenses', 'profit'].includes(kind)
  const book = (from, to, base = ledger().opening) => {
    let opening = base,
      received = 0,
      paid = 0,
      cash = 0,
      count = 0
    for (const x of ledger().entries) {
      if (x.date < from) opening += x.office
      else if (x.date <= to) {
        count++
        received += Math.max(0, x.office)
        paid += Math.max(0, -x.office)
        cash += x.driverCash
      }
    }
    return { opening, received, paid, cash, count, expected: opening + received - paid }
  }
  function data() {
    const { entries, closings, dues, refunds, balances } = ledger()
    const sections = []
    const add = (title, cols, rows) => sections.push({ title, cols, rows })
    const cards = []
    const card = (label, value) => cards.push([label, value])
    const date = t('Date', 'ရက်စွဲ'),
      who = t('Driver', 'ယာဉ်မောင်း'),
      fee = t('Commission', 'ကော်မရှင်'),
      net = t('Earnings', 'လုပ်အားခ'),
      gross = t('Collected', 'ရငွေ')
    const opening = t('Opening', 'အဖွင့်'),
      received = t('Office in', 'ရုံးရငွေ'),
      paid = t('Office out', 'ရုံးပေးငွေ'),
      cash = t('Driver cash net', 'ယာဉ်မောင်းအသားတင်ငွေ'),
      expected = t('Book closing', 'စာရင်းအပိတ်')
    const tx = entries.filter((x) => range(x.date) && (!filterable() || include(x.driver)))
    const drivers = balances.filter((x) => include(x.driver))
    const caption = ['balances', 'operations'].includes(kind)
      ? t('Current balances · all dates', 'လက်ရှိလက်ကျန် · ရက်အားလုံး')
      : start + ' — ' + end
    const subtitle = caption + ' · MMK' + (driver && filterable() ? ' · ' + name(driver) : '')
    let note = ''
    if (kind === 'expenses' || kind === 'profit')
      note = ExpenseUI.report({ kind, range, card, add, start, end })
    else if (kind === 'book') {
      const b = book(start, end)
      ;[
        [opening, b.opening],
        [received, b.received],
        [paid, b.paid],
        [expected, b.expected],
        [cash, b.cash],
      ].forEach((x) => card(...x))
      const days = [
        ...new Set([
          start,
          end,
          ...tx.map((x) => x.date),
          ...closings.filter((x) => range(x.date)).map((x) => x.date),
        ]),
      ].sort()
      let amount = b.opening
      const daily = new Map(days.map((d) => [d, { in: 0, out: 0, cash: 0, n: 0 }]))
      for (const x of tx) {
        const r = daily.get(x.date)
        r.in += Math.max(0, x.office)
        r.out += Math.max(0, -x.office)
        r.cash += x.driverCash
        r.n++
      }
      add(
        types().book,
        [
          date,
          opening,
          received,
          paid,
          expected,
          cash,
          t('Counted', 'အမှန်ရှိ'),
          t('Variance', 'ကွာဟ'),
          t('Status', 'အခြေအနေ'),
        ],
        days
          .map((d) => {
            const x = daily.get(d),
              before = amount,
              c = closings.findLast((z) => z.date === d)
            amount += x.in - x.out
            return [
              d,
              before,
              x.in,
              x.out,
              amount,
              x.cash,
              c?.counted ?? '—',
              c ? c.counted - amount : '—',
              !c ? t('Open', 'မပိတ်ရသေး') : c.count !== x.n ? t('Re-close', 'ပြန်ပိတ်ရန်') : t('Closed', 'ပိတ်ပြီး'),
            ]
          })
          .reverse(),
      )
      note = t(
        'Office balances exclude driver-held cash. A difference stays visible and does not change the books. Close the end date of the range.',
        'ယာဉ်မောင်းကိုင်ငွေ မပါ။ ကွာဟချက်ကို စာရင်းတွင် အလိုအလျောက်မညှိပါ။ နောက်ဆုံးရက်ကို ပိတ်နိုင်သည်။',
      )
    } else if (kind === 'operations') {
      add(
        types().operations,
        [t('Metric', 'အမျိုးအစား'), t('Value', 'ပမာဏ')],
        [
          [t('Drivers', 'ယာဉ်မောင်း'), S.drivers.length],
          [t('Passengers', 'ခရီးသည်'), passengers().length],
          [t('Completed', 'ပြီးဆုံး'), completed().length],
          [t('Cancelled', 'ပယ်ဖျက်'), S.trips.filter((x) => x.status === 'Cancelled').length],
          [t('Active trips', 'ပြေးဆွဲဆဲ'), S.trips.filter((x) => x.status === 'Active').length],
          [
            t('Pending payouts · MMK', 'ငွေထုတ်ရန်'),
            total(
              S.payouts.filter((x) => ['Pending', 'Approved'].includes(x.status)),
              'amount',
            ),
          ],
        ],
      )
    } else if (kind === 'history') {
      add(
        types().history,
        [date, '#', opening, expected, 'Counted', 'Variance', 'Staff', 'Note', 'Closed · MMT'],
        closings
          .filter((x) => range(x.date))
          .reverse()
          .map((x) => [
            x.date,
            x.revision,
            x.opening,
            x.expected,
            x.counted,
            x.variance,
            x.staff,
            x.note,
            new Date(Date.parse(x.at) + 23400000).toISOString().slice(0, 16).replace('T', ' '),
          ]),
      )
    } else if (kind === 'balances') {
      const owing = dues.filter((x) => include(x.driver)),
        pending = refunds.filter((x) => include(x.driver))
      card(t('Passenger dues', 'ခရီးသည်ပေးရန်'), total(owing, 'due'))
      card(t('Refund due', 'ပြန်အမ်းရန်'), total(pending, 'due'))
      card(
        t('From drivers', 'ယာဉ်မောင်းထံမှ ရရန်'),
        drivers.reduce((s, v) => s + Math.max(0, -v.net), 0),
      )
      card(
        t('To drivers', 'ယာဉ်မောင်းအား ပေးရန်'),
        drivers.reduce((s, v) => s + Math.max(0, v.net), 0),
      )
      add(
        t('Driver balances', 'ယာဉ်မောင်း လက်ကျန်'),
        [who, 'Held cash', 'Advances', 'Reserved', 'From driver', 'To driver'],
        drivers.map((v) => [
          name(v.driver),
          v.held,
          v.paid,
          v.pending + v.approved,
          Math.max(0, -v.net),
          Math.max(0, v.net),
        ]),
      )
      for (const [label, rows] of [
        [cards[0][0], owing],
        [cards[1][0], pending],
      ])
        add(
          label,
          ['Booking', 'Trip', who, 'Due'],
          rows.map((x) => [x.ref, 'TR-' + x.trip, name(x.driver), x.due]),
        )
      note = t(
        'Driver net uses completed unsettled trips, cash recoveries and paid advances. Reservations are included in the balance.',
        'ပြီးဆုံးခရီးစဉ်၊ ပြန်ရရန်ငွေနှင့် ကြိုထုတ်ငွေအပေါ် တွက်ထားသည်။',
      )
    } else if (kind === 'bank') {
      const grouped = new Map()
      for (const x of tx.filter((x) => x.type === 'Transfer')) {
        const a = grouped.get(x.account) || [x.account, 0, 0]
        a[1]++
        a[2] += x.office
        grouped.set(x.account, a)
      }
      card(
        received,
        [...grouped.values()].reduce((s, a) => s + a[2], 0),
      )
      add(types().bank, [t('Provider · account', 'ငွေလက်ခံအကောင့်'), 'Transfers', gross], [...grouped.values()])
      note = t(
        'Verified incoming transfers only. Refunds and payouts are listed separately.',
        'အတည်ပြုပြီး ငွေလွှဲများသာ ပါဝင်သည်။',
      )
    } else if (!byTrip()) {
      const rows = tx.filter((x) =>
        kind === 'refunds'
          ? x.type === 'Refund'
          : kind === 'settlements'
            ? ['Cash-out', 'Settlement'].includes(x.type)
            : true,
      )
      card(
        received,
        rows.reduce((v, x) => v + Math.max(0, x.office), 0),
      )
      card(
        paid,
        rows.reduce((v, x) => v + Math.max(0, -x.office), 0),
      )
      card(cash, total(rows, 'driverCash'))
      if (kind === 'refunds')
        card(t('Refunded', 'ပြန်အမ်းပြီး'), -total(rows, 'office') - total(rows, 'driverCash'))
      add(
        types()[kind],
        [date, 'Type', 'Reference', who, 'Account / status', 'Office ±', 'Driver cash ±'],
        rows.map((x) => [x.date, x.type, x.ref, name(x.driver), x.account, x.office, x.driverCash]),
      )
      if (kind === 'settlements') {
        note = t(
          'Positive office amounts are received from drivers. Reopening preserves the original transfer.',
          'အပေါင်းငွေသည် ယာဉ်မောင်းမှ ရုံးသို့ ပေးသွင်းငွေဖြစ်သည်။',
        )
        add(
          t('Settlement batches', 'အစုလိုက်ငွေရှင်းတမ်း'),
          [date, 'ID', who, 'Trips', 'Prior', 'Advances', 'Recovery', 'To driver', 'Status'],
          S.batches
            .filter((b) => range(b.date) && include(b.driver))
            .map((b) => [
              b.date,
              'STL-' + b.id,
              name(b.driver),
              b.ids.join(', '),
              b.prior ?? 0,
              b.paid ?? 0,
              b.recoveryAmount ?? 0,
              b.amount ?? '—',
              b.reopened ? 'Reopened' : 'Settled',
            ]),
        )
      }
    } else {
      const trips = S.trips
        .filter((d) => range(d.date) && include(d.driver) && ['Active', 'Completed'].includes(d.status))
        .sort((a, b) => b.date.localeCompare(a.date))
      const rows = trips.map((d) => {
        const a = account(d)
        const { parcel, extra } = Finance.split(
          db(d)
            .filter((b) => b.status === 'Confirmed')
            .flatMap(living),
        )
        return {
          ...a,
          parcel,
          extra,
          seat: a.gross - parcel - extra,
          d,
          route: d.from + ' → ' + d.to,
          vehicle: (car(d.car)?.plate || '') + ' #' + d.car,
        }
      })
      for (const [label, k] of [
        [gross, 'gross'],
        [t('Seats', 'ထိုင်ခုံ'), 'seat'],
        [t('Parcels', 'ပါဆယ်'), 'parcel'],
        [fee, 'fee'],
        [net, 'earned'],
      ])
        card(label, total(rows, k))
      note = t(
        'By departure day · active and completed trips. Collections cover discounted seats first. Unclassified extras are separate.',
        'ခရီးထွက်ရက်အလိုက် လက်ရှိနှင့် ပြီးဆုံးခရီးများ။ လျှော့ပြီးခုံဈေးကို ဦးစွာတွက်သည်။',
      )
      if (kind === 'commission')
        add(
          types().commission,
          [date, 'Trip', who, 'Route', gross, 'Rate', fee, net],
          rows.map((x) => [
            x.d.date,
            'TR-' + x.d.id,
            name(x.d.driver),
            x.route,
            x.gross,
            x.d.rate + '%',
            x.fee,
            x.earned,
          ]),
        )
      else if (kind === 'statement') {
        add(
          types().statement,
          [date, who, 'Trip', 'Route', gross, 'Cash', fee, net, 'Status'],
          rows.map((x) => [
            x.d.date,
            name(x.d.driver),
            'TR-' + x.d.id,
            x.route,
            x.gross,
            x.cash,
            x.fee,
            x.earned,
            x.d.batch ? 'STL-' + x.d.batch : x.d.status,
          ]),
        )
        add(
          t('Transfers with office · payment date', 'ရုံးနှင့်ငွေရှင်းမှတ်တမ်း'),
          [date, who, 'ID', 'To driver'],
          tx
            .filter((x) => ['Cash-out', 'Settlement'].includes(x.type))
            .map((x) => [x.date, name(x.driver), x.ref, -x.office]),
        )
      } else {
        const groups = new Map()
        for (const x of rows) {
          const k = kind === 'day' ? x.d.date : kind === 'month' ? x.d.date.slice(0, 7) : x[kind]
          if (!groups.has(k)) groups.set(k, [])
          groups.get(k).push(x)
        }
        add(
          types()[kind],
          [
            { day: date, month: 'Month', route: 'Route', vehicle: 'Vehicle' }[kind],
            'Trips',
            'Seats',
            'Parcels',
            'Other',
            gross,
            fee,
            net,
          ],
          [...groups].map(([k, v]) => [
            k,
            v.length,
            ...['seat', 'parcel', 'extra', 'gross', 'fee', 'earned'].map((f) => total(v, f)),
          ]),
        )
      }
    }
    if (ledger().legacy)
      note +=
        ' ' +
        t(
          'Some historical entries lack dated records. Reconcile the initial balance.',
          'မှတ်တမ်းဟောင်းအချို့ ရက်စွဲမရှိပါ။ အဖွင့်ငွေစစ်ပါ။',
        )
    return { cards, sections, subtitle, note }
  }
  function screen() {
    start ??= day(-29)
    end ??= day()
    if (!ledger()) return empty()
    const { cards, sections, subtitle, note } = data()
    const tools = can('export')
      ? actrow(
          secondary('reportCSV', 'CSV'),
          secondary('reportExcel', 'Excel'),
          action('reportPrint', t('Print / PDF', 'ပုံနှိပ် / PDF'), 'printer'),
        )
      : ''
    const latest = ledger().closings.at(-1)
    const close =
      kind === 'book' &&
      can('settlements') &&
      can('settle') &&
      end <= day() &&
      (!latest || end >= latest.date)
    return (
      '<div class="reportBody">' +
      listHeader(types()[kind], esc(S.business.brand + ' · ' + subtitle), tools) +
      '<div class="reportTools">' +
      select('reportKind', t('Report', 'အစီရင်ခံစာ'), Object.entries(types()), kind) +
      (['balances', 'operations'].includes(kind)
        ? ''
        : field('reportStart', t('From', 'မှ'), start, 'type="date"') +
          field('reportEnd', t('Through', 'အထိ'), end, 'type="date"') +
          secondary('reportToday', t('Today', 'ယနေ့'))) +
      (kind === 'expenses' ? ExpenseUI.controls() : '') +
      (kind === 'profit' ? secondary('reportMonth', t('This month', 'ယခုလ')) : '') +
      (filterable()
        ? select(
            'reportDriver',
            t('Driver', 'ယာဉ်မောင်း'),
            [[0, t('All drivers', 'အားလုံး')], ...S.drivers.map((d) => [d.id, name(d.id)])],
            driver,
          )
        : '') +
      (close
        ? action(
            'reportClose',
            latest?.date === end ? t('Review close', 'ပြန်စစ်ရန်') : t('Close day', 'နေ့ပိတ်ရန်'),
            'lock',
          )
        : '') +
      '</div>' +
      (cards.length
        ? '<div class="reportCards">' +
          cards
            .map(
              ([label, n]) =>
                '<div class="card' +
                (n < 0 ? ' reportNegative' : '') +
                '"><small>' +
                label +
                '</small><strong>' +
                fmt(n) +
                '</strong></div>',
            )
            .join('') +
          '</div>'
        : '') +
      (note ? info(note) : '') +
      sections
        .map(({ title, cols, rows }) =>
          panel(
            title,
            table(
              cols,
              rows.map((r) =>
                r.map((v, i) =>
                  kind === 'expenses' && i === 1 && /^EXP-\d+$/.test(v)
                    ? link('expenseView:' + Number(v.slice(4)), v)
                    : typeof v === 'number'
                      ? fmt(v)
                      : esc(v),
                ),
              ),
              'statementTable',
            ),
            '<small>' + rows.length + '</small>',
          ),
        )
        .join('') +
      '</div>'
    )
  }
  function change(o) {
    if (o.id === 'expenseFilter') ExpenseUI.filter(o.value)
    if (o.id === 'reportKind') {
      kind = o.value
      if (kind === 'profit') {
        start = day().slice(0, 7) + '-01'
        end = day()
      }
    }
    if (o.id === 'reportStart' && o.value) {
      start = o.value
      if (end < start) end = start
    }
    if (o.id === 'reportEnd' && o.value) {
      end = o.value
      if (start > end) start = end
    }
    if (o.id === 'reportDriver') driver = +o.value
    render()
  }
  function preview() {
    const base = ledger().closings.length ? ledger().opening : Number(value('reportBase'))
    const b = book(draft.date, draft.date, base)
    $('#closeTotals').innerHTML =
      line(t('Opening', 'အဖွင့်'), money(b.opening)) +
      line(t('In / out', 'ရငွေ / ပေးငွေ'), fmt(b.received) + ' / ' + fmt(b.paid)) +
      line(t('Expected', 'စာရင်းအပိတ်'), money(b.expected)) +
      line(
        t('Difference', 'ကွာဟချက်'),
        value('reportCount') ? money(Number(value('reportCount')) - b.expected) : '—',
      )
    Object.assign(draft, { opening: base, expected: b.expected, count: b.count })
  }
  function actionFor(a) {
    if (!can('reports') || view !== 'reports') return denied()
    if (a === 'reportMonth') {
      start = day().slice(0, 7) + '-01'
      end = day()
      return render()
    }
    if (a === 'reportToday') {
      start = end = day()
      return render()
    }
    if (a === 'reportClose' || a === 'reportSave') {
      if (!can('settle') || !can('settlements')) return denied()
      if (a === 'reportSave') {
        if (!value('reportCount') || ($('#reportBase') && !value('reportBase')))
          return flash(t('Enter amounts', 'ငွေပမာဏထည့်ပါ'))
        return commitFinance('closeDay', draft.date, {
          ...draft,
          counted: Number(value('reportCount')),
          note: value('reportNote'),
        })
      }
      draft = { date: end }
      const last = ledger().closings.at(-1)
      popup(
        t('Daily closing', 'နေ့ပိတ်စာရင်း') + ' · ' + esc(end),
        info(
          t(
            'Count all office funds including receiving accounts. Exclude driver cash. Explain any difference or revision.',
            'ငွေလက်ခံအကောင့်များ အပါအဝင် ရုံးရှိငွေကို ထည့်ပါ။ ယာဉ်မောင်းငွေ မပါ။ ကွာဟချက် သို့မဟုတ် ပြင်ဆင်ချက်အတွက် မှတ်ချက်ရေးပါ။',
          ),
        ) +
          (!last
            ? num('reportBase', t('Opening before first recorded entry', 'ပထမဆုံးမှတ်တမ်းမတိုင်မီ အဖွင့်ငွေ'), 0)
            : last.date === end
              ? line(t('Previous count', 'ယခင်ရေတွက်ငွေ'), money(last.counted))
              : '') +
          num('reportCount', t('Actual office balance · MMK', 'အမှန်တကယ်ရှိငွေ · ကျပ်'), '') +
          '<div id="closeTotals"></div>' +
          area('reportNote', t('Note', 'မှတ်ချက်')),
        btn('reportSave', t('Confirm closing', 'နေ့ပိတ်အတည်ပြုမည်')),
      )
      return preview()
    }
    if (!can('export')) return denied()
    if (a === 'reportPrint') return window.print()
    const { cards, sections, subtitle, note } = data()
    Workbook.download(
      'EVGO-' + kind + '-' + (['balances', 'operations'].includes(kind) ? day() : start + '-' + end),
      [
        [S.business.brand, types()[kind]],
        [subtitle],
        ...cards,
        ...sections.flatMap((s) => [[], [s.title], s.cols, ...s.rows]),
        [note],
      ],
      a === 'reportExcel',
    )
  }
  document.addEventListener('input', (e) => {
    if (['reportBase', 'reportCount'].includes(e.target.id)) preview()
  })
  return {
    screen,
    change,
    actionFor,
    reveal(date) {
      if (!range(date)) start = end = date
      render()
    },
  }
})()
