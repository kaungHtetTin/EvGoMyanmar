// Expense documents are append-only. Corrections post separately on the reversal date.
const ExpenseUI = (() => {
  let category = 0
  const manage = () => role().id === 1 || can('expense')
  const code = (id) => 'EXP-' + String(id).padStart(6, '0')
  const categories = () => S.expenseCategories
  const options = () => categories().map((c) => [c.id, c.name])
  const expenseLabel = () => t('Expenses', 'အသုံးစရိတ်')
  const categoryLabel = () => t('Category', 'အမျိုးအစား')
  const voucherLabel = () => t('Voucher', 'ပြေစာ')
  const noteLabel = () => t('Note', 'မှတ်ချက်')
  const payeeLabel = () => t('Paid to', 'ငွေလက်ခံသူ')
  const accountLabel = () => t('Paid from', 'ငွေပေးချေသည့်အကောင့်')
  const referenceLabel = () => t('Receipt reference', 'ဘောင်ချာအမှတ်')
  function controls() {
    return (
      select('expenseFilter', categoryLabel(), [[0, t('All categories', 'အားလုံး')], ...options()], category) +
      (manage()
        ? secondary('expenseCategories', t('Categories', 'အမျိုးအစားများ')) +
          action('expenseNew', t('New expense', 'အသုံးစရိတ်ထည့်ရန်'))
        : '')
    )
  }
  function report({ kind, range, card, add, start, end }) {
    const movements = []
    for (const x of S.expenses) {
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
  function categoryList() {
    popup(
      t('Expense categories', 'အသုံးစရိတ်အမျိုးအစားများ'),
      categories()
        .map((c) =>
          row(
            esc(c.name) + (c.active ? '' : ' · ' + t('Paused', 'ပိတ်ထားသည်')),
            link('expenseEdit:' + c.id, t('Edit', 'ပြင်ရန်')),
            'line',
          ),
        )
        .join(''),
      action('expenseEdit:0', t('Add category', 'အမျိုးအစားသစ်')),
    )
  }
  function voucher(id) {
    const x = find(S.expenses, id)
    if (!x) return flash(t('Voucher unavailable', 'ပြေစာမရှိပါ'))
    const file = FileUI.find('voucher', id)
    popup(
      code(id),
      '<article class="expensePaper"><small>' +
        esc(S.business.brand) +
        '</small><h3>' +
        t('Expense voucher', 'အသုံးစရိတ်ပြေစာ') +
        '</h3>' +
        '<h1>' +
        money(x.amount) +
        '</h1>' +
        line(t('Payment date', 'ငွေပေးရက်'), x.date) +
        line(categoryLabel(), esc(x.categoryName)) +
        line(payeeLabel(), esc(x.payee)) +
        line(accountLabel(), esc(x.account)) +
        line(referenceLabel(), esc(x.reference || '—')) +
        line(noteLabel(), esc(x.note || '—')) +
        line(t('Recorded by', 'စာရင်းသွင်းသူ'), esc(x.staff)) +
        (x.void
          ? info(
              t('Reversed', 'ပယ်ပြီး') +
                ' · ' +
                x.void.date +
                ' · ' +
                esc(x.void.staff) +
                ' · ' +
                esc(x.void.reason),
            )
          : '') +
        (file ? '<img class="receipt" alt="Voucher" src="' + esc(file.url) + '">' : '') +
        '</article>',
      actrow(
        !x.void && manage() ? danger('expenseReverse:' + id, t('Reverse expense', 'အသုံးစရိတ်ပယ်ဖျက်ရန်')) : '',
        can('export') ? secondary('expensePrint', t('Print / PDF', 'ပုံနှိပ် / PDF')) : '',
      ),
    )
  }
  function handle(a, b) {
    if (view !== 'reports' || !can('reports')) return denied()
    const id = +b
    if (a === 'expenseView') return voucher(id)
    if (a === 'expensePrint' && can('export')) return window.print()
    if (!manage()) return denied()
    if (a === 'expenseCategories') return categoryList()
    if (a === 'expenseEdit') {
      const c = find(categories(), id)
      return popup(
        categoryLabel(),
        field('expenseName', t('Name', 'အမည်'), c?.name || '') +
          box('expenseActive', t('Available for new expenses', 'အသုံးစရိတ်သစ် ထည့်နိုင်သည်'), c?.active ?? true) +
          info(
            t('Existing vouchers keep their original category name.', 'ပြေစာဟောင်းများတွင် မူလအမည်ကို သိမ်းထားပါမည်။'),
          ),
        btn('expenseSaveCategory:' + id, t('Save category', 'သိမ်းမည်')),
      )
    }
    if (a === 'expenseSaveCategory')
      return commitFinance(
        'saveExpenseCategory',
        id,
        { id, name: value('expenseName'), active: $('#expenseActive').checked },
        categoryList,
      )
    if (a === 'expenseNew') {
      files = {}
      const active = categories().filter((x) => x.active)
      if (!active.length) return categoryList()
      return popup(
        t('New office expense', 'ရုံးအသုံးစရိတ်သစ်'),
        fields(
          field('expenseDate', t('Payment date', 'ငွေပေးရက်'), day(), 'type="date" max="' + day() + '"'),
          select(
            'expenseCategory',
            categoryLabel(),
            active.map((c) => [c.id, c.name]),
            category,
          ),
          num('expenseAmount', t('Amount · MMK', 'ငွေပမာဏ · ကျပ်'), ''),
          field('expenseAccount', accountLabel(), 'Cash'),
          field('expensePayee', payeeLabel()),
          field('expenseRef', referenceLabel()),
        ) +
          field('expenseNote', noteLabel()) +
          upload('voucher', t('Receipt photo · optional · up to 3 MB', 'ပြေစာဓာတ်ပုံ · 3 MB အထိ · မဖြစ်မနေမလို')) +
          info(
            t(
              'Posting deducts this amount from office funds. Correct a mistake by reversing the voucher.',
              'စာရင်းသွင်းသည်နှင့် ရုံးလက်ကျန်ငွေမှ နုတ်ပါမည်။ မှားပါက ပြေစာကို ပယ်ဖျက်နိုင်သည်။',
            ),
          ),
        btn('expensePost', t('Post expense', 'စာရင်းသွင်းမည်')),
      )
    }
    if (a === 'expensePost') {
      if ($('#voucher').files.length && !files.voucher)
        return flash(t('Wait for the photo to load.', 'ဓာတ်ပုံတင်နေပါသည်။'))
      return commitFinance(
        'postExpense',
        0,
        {
          date: value('expenseDate'),
          category: +value('expenseCategory'),
          amount: +value('expenseAmount'),
          account: value('expenseAccount'),
          payee: value('expensePayee'),
          reference: value('expenseRef'),
          note: value('expenseNote'),
          attachments: { voucher: files.voucher },
        },
        (n) => {
          files = {}
          category = 0
          Reports.reveal(find(S.expenses, n).date)
          voucher(n)
        },
      )
    }
    if (a === 'expenseReverse') {
      const x = find(S.expenses, id)
      return popup(
        t('Reverse expense', 'အသုံးစရိတ်ပြန်ပယ်မည်'),
        line(code(id), money(x.amount)) +
          line(t('Reversal date', 'ပယ်ဖျက်ရက်'), day()) +
          field('expenseReason', t('Reason', 'အကြောင်းပြချက်')),
        danger('expenseConfirm:' + id, t('Confirm reversal', 'အတည်ပြုမည်')),
      )
    }
    if (a === 'expenseConfirm')
      return commitFinance('voidExpense', id, { id, reason: value('expenseReason') }, () => {
        Reports.reveal(day())
        voucher(id)
      })
  }
  return { controls, report, handle, filter: (v) => (category = +v) }
})()
