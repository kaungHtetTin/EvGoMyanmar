const { day } = require('../schedule.js')
const { validDate } = require('./accounting.cjs')
const actions = ['saveExpenseCategory', 'postExpense', 'voidExpense']
const categories = (s) =>
  s.expenseCategories ??
  ['Rent', 'Utilities', 'Salaries', 'Office supplies', 'Transport', 'Other'].map((name, i) => ({
    id: i + 1,
    name,
    active: true,
  }))
const ref = (id) => 'EXP-' + String(id).padStart(6, '0')
const key = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
function change(s, a, p, staff, check) {
  const label = (v, max, optional = false) => {
    check(
      typeof v === 'string' && v.length <= max && (optional || v.trim()) && !/[<>\x00-\x1f]/.test(v),
      'Check the expense details.',
    )
    return v.trim().normalize('NFC')
  }
  const rows = (s.expenses ??= [])
  const list = (s.expenseCategories ??= categories(s))
  const now = day(),
    stamp = { staffId: staff.id, staff: staff.name, at: new Date().toISOString() }
  if (a === 'saveExpenseCategory') {
    const existing = list.find((x) => x.id === p.id)
    check((existing || (p.id === 0 && list.length < 300)) && typeof p.active === 'boolean', 'Check category.')
    const name = label(p.name, 64)
    check(!list.some((x) => x !== existing && key(x.name) === key(name)), 'Category already exists.')
    const record = { id: existing?.id ?? list.length + 1, name, active: p.active }
    const before = existing ? { ...existing } : null
    if (existing) Object.assign(existing, record)
    else list.push(record)
    return {
      text: 'Expense category · ' + name + ' · ' + (p.active ? 'Active' : 'Paused'),
      details: { before, after: { ...record } },
    }
  }
  if (a === 'voidExpense') {
    const x = rows.find((x) => x.id === p.id)
    check(x && !x.void && x.date <= now, 'Voucher unavailable or already reversed.')
    x.void = { ...stamp, date: now, reason: label(p.reason, 240) }
    return {
      text: 'Reverse ' + ref(x.id) + ' · ' + x.amount + ' MMK · ' + x.void.reason,
      details: { expense: x.id, amount: x.amount, ...x.void },
    }
  }
  const category = list.find((x) => x.id === p.category && x.active)
  check(category, 'Select an active expense category.')
  const closed = s.closings?.at(-1)?.date
  check(
    validDate(p.date) && (!closed || p.date > closed || p.date === now),
    'Select an open date or post today.',
  )
  check(
    Number.isSafeInteger(p.amount) && p.amount > 0 && p.amount <= 1e10,
    'Enter a positive whole amount in MMK.',
  )
  const payee = label(p.payee, 100),
    reference = label(p.reference ?? '', 80, true),
    account = label(p.account, 80)
  const note = label(p.note ?? '', 240, true)
  check(
    !reference ||
      !rows.some((x) => !x.void && key(x.payee) === key(payee) && key(x.reference) === key(reference)),
    'Duplicate receipt reference for this payee.',
  )
  const id = (rows.at(-1)?.id || 0) + 1
  const x = {
    id,
    date: p.date,
    category: category.id,
    categoryName: category.name,
    amount: p.amount,
    account,
    payee,
    reference,
    note,
    ...stamp,
  }
  rows.push(x)
  return {
    text: ref(id) + ' · ' + category.name + ' · ' + p.amount + ' MMK',
    details: { expense: id, category: category.id, date: p.date, amount: x.amount },
  }
}
module.exports = { actions, categories, change, ref }
