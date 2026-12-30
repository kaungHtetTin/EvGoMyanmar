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
  let selected,
    generation = 0
  async function voucher(id) {
    const request = ++generation
    let data
    try {
      const res = await fetch('/api/voucher?id=' + id, {
        headers: { 'X-EVGO-Account': String(live.me.id) },
        signal: AbortSignal.timeout(12000),
      })
      if (res.status === 401) return live.account()
      if (!res.ok) throw Error('Voucher unavailable')
      data = await res.json()
      if (data.revision !== live.revision) {
        await live.refresh()
        throw Error('Refresh voucher')
      }
    } catch {
      return flash(t('Voucher unavailable. Retry.', 'ပြေစာ ပြန်စမ်းပါ'))
    }
    if (request !== generation || view !== 'reports' || dlg.open || !can('reports')) return
    const x = (selected = data.expense)
    const file = data.url ? data : null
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
      const posted = value('expenseDate')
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
          Reports.reveal(posted)
          voucher(n)
        },
      )
    }
    if (a === 'expenseReverse') {
      const x = selected
      if (x?.id !== id) return denied()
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
  return { controls, category: () => category, handle, filter: (v) => (category = +v) }
})()
