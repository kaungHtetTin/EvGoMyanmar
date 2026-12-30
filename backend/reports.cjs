// Build totals over the full filtered ledger. Only selected pages go to the browser.
const { roleOf, requireAccess, check } = require('./auth.cjs')
const { byTrip: indexBookings, balance } = require('./domain.cjs')
const { living } = require('./seed.cjs')
const Finance = require('../finance.js')
const { model } = require('./policy.cjs')
const validDate = (v) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v
function page(u, params) {
  const { state, revision } = u.snapshot
  const access = roleOf(state, u)?.access || []
  requireAccess(access.includes('reports'))
  const exporting = params.get('export') === '1'
  if (exporting) requireAccess(access.includes('export'))
  if (Number(params.get('revision')) !== revision)
    throw Object.assign(Error('Refresh and try again.'), { status: 409 })
  const kind = params.get('kind'),
    start = params.get('start'),
    end = params.get('end')
  const int = (k) => {
    const v = Number(params.get(k))
    check(Number.isSafeInteger(v) && v >= 0 && v <= 10000000, 'Invalid report filter.')
    return v
  }
  const driver = int('driver'),
    category = int('category'),
    offset = int('offset')
  const t = (en, my) => (params.get('lang') === 'my' ? my : en)
  const sum = (rows, f) => rows.reduce((s, r) => s + f(r), 0)
  const code = (id) => 'EXP-' + String(id).padStart(6, '0')
  const categoryLabel = () => t('Category', 'အမျိုးအစား')
  const voucherLabel = () => t('Voucher', 'ပြေစာ')
  const noteLabel = () => t('Note', 'မှတ်ချက်')
  const payeeLabel = () => t('Paid to', 'ငွေလက်ခံသူ')
  const accountLabel = () => t('Paid from', 'ငွေပေးချေသည့်အကောင့်')
  const referenceLabel = () => t('Receipt reference', 'ဘောင်ချာအမှတ်')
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
  const isTripReport = () => ['day', 'month', 'statement', 'route', 'vehicle', 'commission'].includes(kind)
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
    if (kind === 'expenses' || kind === 'profit') note = expenseReport({ kind, range, card, add, start, end })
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
          [t('Passengers', 'ခရီးသည်'), new Set(S.bookings.flatMap((b) => b.riders.map((r) => r.phone))).size],
          [t('Completed', 'ပြီးဆုံး'), S.trips.filter((d) => d.status === 'Completed').length],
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
    } else if (!isTripReport()) {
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
  function expenseReport({ kind, range, card, add, start, end }) {
    const movements = []
    for (const x of S.expenses || []) {
      if (kind === 'expenses' && category && x.category !== category) continue
      if (range(x.date)) movements.push({ x, date: x.date, amount: x.amount })
      if (x.void && range(x.void.date)) movements.push({ x, date: x.void.date, amount: -x.amount })
    }
    movements.sort((a, b) => b.date.localeCompare(a.date) || b.x.id - a.x.id || a.amount - b.amount)
    const total = sum(movements, (r) => r.amount)
    const summary = new Map()
    for (const { x, amount } of movements) {
      const row = summary.get(x.categoryName) || [x.categoryName, 0, 0, 0]
      row[amount < 0 ? 2 : 1] += Math.abs(amount)
      row[3] += amount
      summary.set(x.categoryName, row)
    }
    const reversed = t('Reversals', 'ပြန်ပယ်ငွေ'),
      net = t('Net expenses', 'အသားတင်အသုံးစရိတ်'),
      paid = t('Paid', 'ပေးငွေ')
    if (kind === 'expenses') {
      card(
        paid,
        sum(movements, (r) => Math.max(0, r.amount)),
      )
      card(
        reversed,
        sum(movements, (r) => Math.max(0, -r.amount)),
      )
      card(net, total)
      add(
        t('Voucher register', 'ပြေစာမှတ်တမ်း'),
        [
          t('Date', 'ရက်စွဲ'),
          voucherLabel(),
          categoryLabel(),
          payeeLabel(),
          accountLabel(),
          'MMK',
          t('Status', 'အခြေအနေ'),
          referenceLabel(),
          t('Staff', 'ဝန်ထမ်း'),
          noteLabel(),
        ],
        movements.map(({ x, date, amount }) => [
          date,
          code(x.id),
          x.categoryName,
          x.payee,
          x.account,
          amount,
          amount < 0 ? t('Reversal', 'ပြန်ပယ်') : x.void ? t('Reversed', 'ပယ်ပြီး') : paid,
          x.reference,
          amount < 0 ? x.void.staff : x.staff,
          amount < 0 ? x.void.reason : x.note,
        ]),
      )
    } else {
      const result = new Map()
      const month = (date) => {
        const key = date.slice(0, 7)
        if (!result.has(key)) result.set(key, { month: key, trips: 0, commission: 0, fees: 0, expenses: 0 })
        return result.get(key)
      }
      // Include quiet months between postings, even when there is no activity.
      month(start)
      month(end)
      const from = Date.parse(start.slice(0, 7) + '-01T00:00Z'),
        until = Date.parse(end.slice(0, 7) + '-01T00:00Z')
      const cursor = new Date(from)
      while (cursor.getTime() < until && result.size < 240) {
        month(cursor.toISOString())
        cursor.setUTCMonth(cursor.getUTCMonth() + 1)
      }
      for (const d of S.trips) {
        const stamp = d.finished || d.date
        if (d.status !== 'Completed' || !range(stamp)) continue
        const row = month(stamp)
        row.trips++
        row.commission += account(d).fee
      }
      for (const x of S.accounting.cancellationFees) if (range(x.date)) month(x.date).fees += x.amount
      for (const x of movements) month(x.date).expenses += x.amount
      const rows = [...result.values()].sort((a, b) => b.month.localeCompare(a.month))
      const commission = t('Commission', 'ကော်မရှင်'),
        fees = t('Cancellation fees / no-show', 'ပယ်ဖျက်ခ / ပျက်ကွက်ခ'),
        profit = t('Profit / loss', 'အမြတ် / အရှုံး')
      const income = sum(rows, (r) => r.commission + r.fees)
      card(
        commission,
        sum(rows, (r) => r.commission),
      )
      card(
        fees,
        sum(rows, (r) => r.fees),
      )
      card(net, total)
      card(profit, income - total)
      add(
        t('Monthly profit & loss', 'လစဉ်အမြတ်အရှုံးစာရင်း'),
        [t('Month', 'လ'), t('Trips', 'ခရီးစဉ်'), commission, fees, t('Office income', 'ရုံးဝင်ငွေ'), net, profit],
        rows.map((r) => [
          r.month,
          r.trips,
          r.commission,
          r.fees,
          r.commission + r.fees,
          r.expenses,
          r.commission + r.fees - r.expenses,
        ]),
      )
    }
    add(
      t('Spending by category', 'အမျိုးအစားအလိုက် အသုံးစရိတ်'),
      [categoryLabel(), paid, reversed, net],
      [...summary.values()].sort((a, b) => b[3] - a[3]),
    )
    return kind === 'expenses'
      ? t(
          'Select a voucher to view its receipt. Reversals are credited on the day they are entered.',
          'ပြေစာအမှတ်ကို နှိပ်၍ကြည့်ပါ။ ပယ်ဖျက်သည့်နေ့တွင် ငွေပြန်ပေါင်းပါမည်။',
        )
      : t(
          'Completed trip commission + retained cancellation and no-show fees − net office expenses. Based on completion and posting dates within the selected period.',
          'ပြီးဆုံးခရီးစဉ် ကော်မရှင်၊ ပယ်ဖျက်ခနှင့် ပျက်ကွက်ခ စုစုပေါင်းမှ ရုံးအသုံးစရိတ်နုတ်ထားသည်။ ရွေးထားသော ကာလအတွင်းသာ တွက်ထားသည်။',
        )
  }

  check(
    Object.hasOwn(types(), kind) && validDate(start) && validDate(end) && start <= end,
    'Select a valid report and dates.',
  )
  const S = model(state, u)
  const driversById = new Map(S.drivers.map((d) => [d.id, d])),
    cars = new Map(S.cars.map((c) => [c.id, c]))
  const drv = (id) => driversById.get(id),
    car = (id) => cars.get(id)
  const db = indexBookings(S),
    account = (d) => balance(S, d, db(d))
  const result = data()
  const limit = exporting ? 500 : 20
  const totalRows = Math.max(0, ...result.sections.map((s) => s.rows.length))
  const daily = kind === 'book' ? book(end, end, 0) : undefined
  return {
    ...result,
    revision,
    daily,
    offset,
    limit,
    totalRows,
    sections: result.sections.map((section) => ({
      ...section,
      count: section.rows.length,
      rows: section.rows.slice(offset, offset + limit),
    })),
  }
}
module.exports = { page }
