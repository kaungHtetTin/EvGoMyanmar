const Reports = (() => {
  let kind = 'book',
    start,
    end,
    driver = 0,
    draft
  const ledger = () => S.accounting
  const name = (id) => drv(id)?.name + ' #' + id
  const range = (date) => date >= start && date <= end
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
  const filterable = () => !['book', 'history', 'operations', 'expenses', 'profit'].includes(kind)

  let offset = 0,
    key = '',
    current,
    failed = false,
    request = 0,
    exporting = false
  const filters = () =>
    new URLSearchParams({
      kind,
      start,
      end,
      driver,
      category: ExpenseUI.category(),
      lang: S.my ? 'my' : 'en',
      revision: live.revision,
    })
  async function get(params) {
    const response = await fetch('/api/reports?' + params, {
      headers: { 'X-EVGO-Account': String(live.me.id) },
      signal: AbortSignal.timeout(20000),
    })
    if (response.status === 401) live.account()
    if (response.status === 409) await live.refresh()
    if (!response.ok) throw Error('Report unavailable')
    const data = await response.json()
    if (data.revision !== live.revision) throw Error('Report changed')
    return data
  }
  function load() {
    const params = filters()
    if (key === String(params)) return
    key = String(params)
    current = null
    failed = false
    const id = ++request
    params.set('offset', offset)
    get(params)
      .then((data) => {
        if (id !== request) return
        if (offset && offset >= data.totalRows) {
          offset = 0
          key = ''
        } else current = data
      })
      .catch(() => {
        if (id === request) failed = true
      })
      .finally(() => {
        if (id === request && view === 'reports') render()
      })
  }
  async function exportAll(a) {
    if (!can('export')) return denied()
    if (exporting || !current) return
    exporting = true
    const params = filters(),
      original = String(params)
    params.set('export', 1)
    try {
      let full
      for (let i = 0; ;) {
        params.set('offset', i)
        const data = await get(params)
        if (view !== 'reports' || original !== String(filters())) throw Error('Changed')
        if (!full) full = data
        else full.sections.forEach((s, k) => s.rows.push(...data.sections[k].rows))
        i += data.limit
        if (i >= data.totalRows) break
      }
      if (a === 'reportPrint') {
        const page = current
        try {
          current = { ...full, printing: true }
          render()
          window.print()
        } finally {
          current = page
          render()
        }
        return
      }
      download(a, full)
    } catch {
      flash(t('Report changed or unavailable. Retry export.', 'အစီရင်ခံစာ ပြန်ထုတ်ပါ။'))
    } finally {
      exporting = false
    }
  }
  function screen() {
    start ??= day(-29)
    end ??= day()
    if (!ledger()) return empty()
    load()
    const { cards, sections, subtitle, note } = current || { cards: [], sections: [], subtitle: '', note: '' }
    const tools =
      current && can('export')
        ? actrow(
            secondary('reportCSV', 'CSV'),
            secondary('reportExcel', 'Excel'),
            action('reportPrint', t('Print / PDF', 'ပုံနှိပ် / PDF'), 'printer'),
          )
        : ''
    const latest = ledger().closings.at(-1)
    const close =
      current &&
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
      (!current
        ? failed
          ? secondary('reportRetry', t('Retry', 'ပြန်စမ်းရန်'))
          : '<p role="status">…</p>'
        : '<span hidden data-report-loaded></span>') +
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
        .filter((s) => !offset || s.rows.length || current.printing)
        .map(({ title, cols, rows, count }) =>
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
            '<small>' + count + '</small>',
          ),
        )
        .join('') +
      (current && !current.printing && current.totalRows > current.limit
        ? '<div class="row center pad">' +
          (offset ? secondary('reportPrev', t('Previous', 'ရှေ့စာမျက်နှာ')) : '') +
          '<small>' +
          (offset + 1) +
          '–' +
          Math.min(offset + current.limit, current.totalRows) +
          ' / ' +
          current.totalRows +
          '</small>' +
          (offset + current.limit < current.totalRows
            ? secondary('reportNext', t('Next', 'နောက်စာမျက်နှာ'))
            : '') +
          '</div>'
        : '') +
      '</div>'
    )
  }
  function change(o) {
    offset = 0
    key = ''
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
    const daily = draft.daily
    const b = { ...daily, opening: daily.opening + base, expected: daily.expected + base }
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
    if (['reportPrev', 'reportNext', 'reportRetry'].includes(a)) {
      offset = Math.max(0, offset + (a === 'reportNext' ? 20 : a === 'reportPrev' ? -20 : 0))
      key = ''
      return render()
    }
    if (['reportToday', 'reportMonth'].includes(a)) {
      offset = 0
      key = ''
    }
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
          date: draft.date,
          opening: draft.opening,
          expected: draft.expected,
          count: draft.count,
          counted: Number(value('reportCount')),
          note: value('reportNote'),
        })
      }
      if (!current?.daily) return
      draft = { date: end, daily: current.daily }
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
    return exportAll(a)
  }
  function download(a, { cards, sections, subtitle, note }) {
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
    paged: true,
    screen,
    change,
    actionFor,
    reveal(date) {
      offset = 0
      key = ''
      if (!range(date)) start = end = date
      render()
    },
  }
})()
