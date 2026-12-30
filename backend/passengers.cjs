// Office-only directory. Matching a phone never changes ticket ownership or login access.
const {
  check,
  requireAccess,
  roleOf,
  name,
  phone,
  email,
  add,
  hash,
  revoke,
  resetTemporary,
} = require('./auth.cjs')
const { due } = require('./seed.cjs')
const Finance = require('../finance.js')
const Contact = require('../contact.js')
const accountKey = (id) => 'R' + id
const guestKey = (tel) => 'G' + tel
const conflict = () => {
  throw Object.assign(Error('Data changed. Refresh and try again.'), { status: 409 })
}
function data(s) {
  return (s.passengerData ??= { guests: {}, past: {}, archived: {}, statuses: {} })
}

// Bind old contact numbers to existing bookings only. Reusing a phone later must
// not give the next owner the previous passenger's history.
function move(s, key, previous, next) {
  if (!previous || previous === next) return
  const d = data(s),
    dest = key.startsWith('R') ? key : guestKey(next)
  const end = s.bookings.reduce((n, b) => Math.max(n, b.id), 0)
  for (const ranges of Object.values(d.past))
    for (const range of ranges) if (range.key === guestKey(previous) || range.key === key) range.key = dest
  if (end) (d.past[previous] ??= []).push({ end, key: dest })
  delete d.guests[previous]
}
function statusFor(s, key, tel, restrictions) {
  if (s.passengerData?.archived[key]) return 'Archived'
  return (
    s.passengerData?.statuses[key] ||
    (restrictions ? restrictions.get(tel) : Contact.restriction(s.blocked, tel)) ||
    ''
  )
}
function setStatus(s, key, tel, status) {
  const d = data(s)
  delete d.statuses[key]
  if (tel) for (const raw of Object.keys(s.blocked)) if (Contact.canonical(raw) === tel) delete s.blocked[raw]
  if (status !== 'Active' && status !== 'Disabled') {
    if (tel) s.blocked[tel] = status
    else d.statuses[key] = status
  }
}
function directory(s, accounts) {
  const persons = new Map(),
    numbers = new Map(),
    trips = new Map(s.trips.map((t) => [t.id, t]))
  const pending = new Set(s.slips.filter((v) => v.status === 'Pending').map((v) => v.booking))
  const d = s.passengerData
  const restrictions = new Map(Object.entries(s.blocked).map(([k, v]) => [Contact.canonical(k), v]))
  restrictions.delete('')
  function insert(key, record) {
    const tel = record.phone || ''
    const status = statusFor(s, key, tel, restrictions) || (record.enabled === 0 ? 'Disabled' : 'Active')
    const x = {
      key,
      name: record.name,
      phone: tel,
      email: record.email || '',
      emergency: record.emergency || '',
      kind: record.id ? 'Registered' : 'Guest',
      status,
      trips: 0,
      spent: 0,
      balance: 0,
      id: record.id,
      enabled: record.enabled,
      temporary: !!record.temporary,
      history: new Map(),
      completed: new Set(),
      open: false,
    }
    persons.set(key, x)
    if (tel) numbers.set(tel, x)
    return x
  }
  for (const a of accounts) insert(accountKey(a.id), a)
  for (const g of Object.values(d?.guests || {})) if (!numbers.has(g.phone)) insert(guestKey(g.phone), g)
  function resolve(b, raw, label) {
    let tel = Contact.canonical(raw)
    if (!tel) return
    const past = d?.past[tel]?.find((x) => b.id <= x.end)
    if (past) {
      if (persons.has(past.key)) return persons.get(past.key)
      tel = past.key.slice(1)
    }
    return numbers.get(tel) || insert(guestKey(tel), { phone: tel, name: label || tel })
  }
  for (const b of s.bookings) {
    const trip = trips.get(b.trip)
    const unresolved =
      pending.has(b.id) ||
      Finance.reviewNoShow(b) ||
      [...b.riders, b.fareCredit].some((r) => r && (r.canceled || r.noShow) && Finance.remaining(r) > 0)
    const outstanding = b.status === 'Cancelled' ? 0 : due(b)
    const active = b.status !== 'Cancelled' && !['Cancelled', 'Completed'].includes(trip?.status)
    function link(x, buyer, r) {
      if (!x) return
      if (!x.history.has(b.id)) x.history.set(b.id, { id: b.id, buyer: false, seats: [] })
      const entry = x.history.get(b.id)
      if (buyer) {
        entry.buyer = true
        x.balance += outstanding
        for (const seat of [...b.riders, b.fareCredit])
          if (seat) x.spent += (seat.paid || 0) + (seat.cash || 0) - (seat.refund || 0)
        if (active || unresolved || outstanding > 0) x.open = true
      } else {
        entry.seats.push(r.seat)
        if ((active && !r.canceled) || unresolved) x.open = true
        if (trip?.status === 'Completed' && b.status === 'Confirmed' && Finance.billable(r) && !r.noShow)
          x.completed.add(b.trip)
      }
    }
    link(persons.get(accountKey(b.accountId)) || resolve(b, b.phone, b.owner), true)
    for (const r of b.riders) link(resolve(b, r.phone, r.name), false, r)
  }
  for (const raw of Object.keys(s.blocked)) {
    const tel = Contact.canonical(raw)
    if (tel && !numbers.has(tel)) insert(guestKey(tel), { name: tel, phone: tel })
  }
  for (const x of persons.values()) x.trips = x.completed.size
  return { persons, numbers }
}
function summary(x, finance) {
  const { key, name, phone, email, kind, status, trips, spent, balance } = x
  return { key, name, phone, email, kind, status, trips, ...(finance ? { spent, balance } : {}) }
}
function read(s, persons, params, finance) {
  const key = params.get('key'),
    offset = Number(params.get('offset') || 0)
  check(Number.isSafeInteger(offset) && offset >= 0, 'Check page.')
  if (key) {
    const x = persons.get(key)
    check(x, 'Passenger unavailable.')
    const payments = finance && params.get('payments') === '1'
    const history = [...x.history.values()].filter((entry) => !payments || entry.buyer).reverse()
    const detail = {
      ...summary(x, finance),
      emergency: x.emergency,
      temporary: x.temporary,
      archive: s.passengerData?.archived[key],
      open: x.open,
      history: history.slice(offset, offset + 20),
      count: history.length,
    }
    if (finance) {
      const ids = new Set(detail.history.filter((e) => e.buyer).map((e) => e.id))
      detail.transfers = s.slips
        .filter((v) => ids.has(v.booking))
        .map(({ booking, amount, method, status, date, receivedDate }) => ({
          booking,
          amount,
          method,
          status,
          date: receivedDate || date,
        }))
    }
    return { detail }
  }
  const q = (params.get('q') || '').toLowerCase().trim(),
    kind = params.get('kind'),
    status = params.get('status')
  check(q.length <= 96, 'Search is too long.')
  const digits = Contact.canonical(q)
  const matches = [...persons.values()].filter(
    (x) =>
      (!kind || x.kind === kind) &&
      (status ? x.status === status : x.status !== 'Archived') &&
      (!q ||
        [x.name, x.phone, x.email].join(' ').toLowerCase().includes(q) ||
        (digits && digits === x.phone)),
  )
  return { count: matches.length, items: matches.slice(offset, offset + 20).map((x) => summary(x, finance)) }
}

async function route(store, auth, u, params, p) {
  const { revision, state: s } = u.snapshot,
    role = roleOf(s, u)
  const can = (k) => role?.id === 1 || role?.access.includes(k)
  requireAccess(role && can('people') && !u.temporary)
  const op = p?.op
  if (p) {
    requireAccess(can('user'))
    if (['archive', 'restore'].includes(op)) requireAccess(can('passengerArchive'))
    if (['register', 'convert', 'reset'].includes(op)) requireAccess(can('passengerLogin'))
    if (p.revision !== revision) conflict()
  }
  const accounts = await store.transact(async (c) => {
    const [[meta]] = await c.query('SELECT revision FROM evgo_meta WHERE id=1')
    if (meta.revision !== revision) conflict()
    const [rows] = await c.query(
      "SELECT id,display_name AS name,phone,email,emergency,enabled,must_change AS temporary FROM evgo_accounts WHERE kind='passenger' ORDER BY id DESC",
    )
    return rows
  })
  const { persons, numbers } = directory(s, accounts)
  if (!p) return { revision, ...read(s, persons, params, can('payments') || can('reports')) }
  const create = ['guest', 'register'].includes(op),
    login = ['register', 'convert', 'reset'].includes(op)
  check(
    create || ['edit', 'convert', 'status', 'reset', 'archive', 'restore'].includes(op),
    'Invalid action.',
  )
  const x = create ? null : persons.get(p.key)
  check(create || x, 'Passenger unavailable.')
  if (x) check((x.status === 'Archived') === (op === 'restore'), 'Check passenger status.')
  let profile, encoded, enabled
  if (create || op === 'edit' || op === 'convert') {
    const registered = op === 'register' || op === 'convert' || x?.id
    const tel = phone(p.phone) || '',
      mail = registered ? email(p.email) : null
    check(tel || mail, 'Enter a phone number or email.')
    if (op === 'convert')
      check(!x.id && x.status === 'Active' && tel === x.phone, 'Use the active guest phone.')
    if (op === 'edit') {
      if (x.id && (tel !== x.phone || mail !== (x.email || null))) requireAccess(can('passengerLogin'))
      if (tel !== x.phone) check(x.status === 'Active', 'Reactivate before changing phone.')
    }
    check(
      !tel || !numbers.has(tel) || numbers.get(tel) === x,
      'Phone already used. Open the existing passenger.',
    )
    check(!mail || !accounts.some((a) => a.email === mail && a.id !== x?.id), 'Email already used.')
    const emergency = p.emergency === x?.emergency ? x?.emergency : phone(p.emergency)
    profile = { name: name(p.name), phone: tel || null, email: mail, emergency: emergency || '' }
  }
  if (login) {
    if (op === 'reset') check(x.id && x.status === 'Active', 'Select an active account.')
    check(['in-person', 'callback'].includes(p.verification), 'Verify identity before setting a password.')
    await auth.limit('passenger-login|' + u.id, 20)
    encoded = await hash(p.password)
  }
  if (op === 'archive') {
    check(!x.open, 'Resolve open bookings, balances and refunds first.')
    check(
      typeof p.reason === 'string' && p.reason.trim() && p.reason.length <= 300,
      'Enter a deletion reason.',
    )
  }
  if (op === 'status') check(['Active', 'Suspended', 'Banned'].includes(p.status), 'Choose status.')
  const result = await store.change(
    revision,
    (state) => {
      const d = data(state)
      if (x && !x.id && ['status', 'archive'].includes(op))
        d.guests[x.phone] = { name: x.name, phone: x.phone, emergency: x.emergency }
      if (op === 'archive') {
        d.archived[x.key] = {
          reason: p.reason.trim(),
          at: new Date().toISOString(),
          previous: x.status,
          enabled: x.enabled,
        }
        setStatus(state, x.key, x.phone, 'Archived')
        enabled = false
      } else if (op === 'restore') {
        const previous = d.archived[x.key]
        setStatus(state, x.key, x.phone, previous.previous)
        enabled = !!previous.enabled
        delete d.archived[x.key]
      } else if (op === 'status') {
        setStatus(state, x.key, x.phone, p.status)
        enabled = p.status === 'Active'
      }
      if (op === 'edit') move(state, x.key, x.phone, profile.phone)
      if (profile) {
        if (op === 'guest' || (op === 'edit' && !x.id)) d.guests[profile.phone] = profile
        else if (profile.phone) delete d.guests[profile.phone]
      }
      const audit = {
        user: u.name,
        actorId: u.id,
        kind: 'office',
        subject: u.subject,
        at: new Date().toISOString(),
        action: 'passenger-' + op,
        revision: revision + 1,
        text:
          'Passenger · ' +
          op +
          (op === 'status' ? ' · ' + p.status : '') +
          (login ? ' · ' + p.verification : ''),
      }
      state.logs.unshift(audit)
    },
    async (c, state) => {
      await auth.recheck(c, u)
      let id = x?.id
      if (op === 'register' || op === 'convert') {
        id = await add(c, 'passenger', null, profile, encoded, true)
        if (profile.emergency)
          await c.execute('UPDATE evgo_accounts SET emergency=? WHERE id=?', [profile.emergency, id])
      } else if (id) {
        if (op === 'reset') await resetTemporary(c, id, encoded)
        if (op === 'edit') {
          await c.execute(
            "UPDATE evgo_accounts SET display_name=?,phone=?,email=?,emergency=? WHERE id=? AND kind='passenger'",
            [profile.name, profile.phone, profile.email, profile.emergency, id],
          )
          await revoke(c, id)
        }
        if (enabled !== undefined) {
          await c.execute("UPDATE evgo_accounts SET enabled=? WHERE id=? AND kind='passenger'", [enabled, id])
          await revoke(c, id)
        }
      }
      state.logs[0].text += ' · ' + (id ? accountKey(id) : guestKey(profile?.phone || x.phone))
    },
  )
  return { revision: result.revision, ok: true }
}
module.exports = { route, directory, move, statusFor }
