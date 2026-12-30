// Driver IDs are permanent. Bookings, documents, logins and financial history refer to them.
const { isDeepStrictEqual: equal } = require('node:util')
const statuses = {
  approve: 'Approved',
  suspend: 'Suspended',
  ban: 'Banned',
  rejectDriver: 'Rejected',
  reupload: 'Re-upload',
}
const actions = [
  'addDriver',
  'editDriver',
  'archiveDriver',
  'restoreDriver',
  'updateDriver',
  ...Object.keys(statuses),
]
const identity = ['licence', 'nrc']
const restricted = ['Suspended', 'Banned', 'Rejected', 'Re-upload']
function apply(s, staff, action, payload, wallet) {
  const { phone, name, check, requireAccess } = require('./auth.cjs')
  const create = action === 'addDriver'
  const id = create ? Math.max(0, ...s.drivers.map((x) => x.id)) + 1 : Number(payload.ref)
  const d = s.drivers.find((x) => x.id === id)
  check(create || d, 'Driver unavailable.')
  const restore = action === 'restoreDriver'
  if (!create) check((d.status === 'Archived') === restore, 'Check the driver archive status.')
  // Already-open Office tabs may send the old full list. Never install it as application state.
  const rows = payload.changes?.drivers
  let input = payload
  if (rows !== undefined) {
    check(Array.isArray(rows) && rows.length === s.drivers.length + Number(create), 'Check the driver list.')
    requireAccess(!['editDriver', 'archiveDriver', 'restoreDriver'].includes(action))
    input = create ? rows.at(-1) : rows.find((v) => v?.id === id)
    check(input?.id === id, 'Refresh the driver list.')
    for (const [i, row] of s.drivers.entries()) {
      if (row !== d) requireAccess(equal(row, rows[i]))
      else {
        const allowed = action === 'updateDriver' ? ['car', 'rate'] : ['status']
        const next = { ...row }
        for (const key of allowed) if (Object.hasOwn(input, key)) next[key] = input[key]
        requireAccess(equal(input, next) && rows[i] === input)
      }
    }
    if (create) check(input.status === 'Pending' && !input.car, 'Review documents first.')
    if (Object.hasOwn(statuses, action)) requireAccess(input.status === statuses[action])
  }
  const hasTrips = () =>
    s.trips.some((t) => t.driver === id && ['Pending', 'Scheduled', 'Active'].includes(t.status))
  const requireFree = () => check(!hasTrips(), 'Resolve pending, scheduled or active trips first.')
  const details = { driver: id }
  if (create || action === 'editDriver') {
    const p = rows ? input : payload.profile
    check(p && typeof p.phone === 'string', 'Enter the driver phone.')
    const profile = { name: name(p.name), phone: phone(p.phone) }
    check(profile.phone, 'Enter the driver phone.')
    check(
      !s.drivers.some((x) => x !== d && phone(x.phone) === profile.phone),
      'Phone already registered. Check active and archived drivers.',
    )
    for (const field of identity) {
      const value = p[field]
      check(
        typeof value === 'string' && value.trim() && value.length <= 110 && !/[<>]/.test(value),
        'Enter the licence and NRC numbers.',
      )
      profile[field] = value.trim()
    }
    if (create) {
      s.drivers.push({
        id,
        ...profile,
        car: 0,
        rate: null,
        rating: '—',
        status: 'Pending',
        documentsRequired: true,
      })
    } else {
      details.fields = Object.keys(profile).filter((k) => profile[k] !== d[k])
      check(details.fields.length, 'No changes to save.')
      if (identity.some((key) => details.fields.includes(key))) {
        requireFree()
        d.documentsRequired = true
        if (!restricted.includes(d.status)) d.status = 'Pending'
      }
      Object.assign(d, profile)
    }
  } else if (action === 'archiveDriver') {
    requireFree()
    const w = wallet(s, id)
    check(
      !s.trips.some((t) => t.driver === id && t.status === 'Completed' && !t.batch) &&
        !(w.pending || w.approved || w.paid || w.held),
      'Settle trips, outstanding cash and payouts first.',
    )
    check(
      typeof payload.reason === 'string' && payload.reason.trim() && payload.reason.length <= 250,
      'Enter a reason up to 250 characters.',
    )
    d.archive = {
      previous: d.status,
      at: new Date().toISOString(),
      by: staff.id,
      reason: payload.reason.trim(),
    }
    d.status = 'Archived'
    details.releasedCar = d.car
    d.car = 0
  } else if (restore) {
    d.status = restricted.includes(d.archive?.previous) ? d.archive.previous : 'Pending'
    delete d.archive
  } else if (action === 'updateDriver') {
    check(d.status === 'Approved', 'Approve the driver before assignment.')
    const car = input.car
    check(
      Number.isSafeInteger(car) && (car === 0 || car === d.car || s.cars.some((x) => x.id === car && x.active)),
      'Choose an active car.',
    )
    if (car !== d.car) requireFree()
    d.car = car
    d.rate = input.rate ?? null
  } else {
    if (action !== 'approve') requireFree()
    d.status = statuses[action]
  }
  s.logs.unshift({
    user: staff.name,
    at: new Date().toISOString(),
    details,
    text: action + ' · Driver #' + id + (details.fields ? ' · ' + details.fields.join(', ') : ''),
  })
  return id
}

async function sync(c, old, s, action, id) {
  const { revoke } = require('./auth.cjs')
  const d = s.drivers.find((x) => x.id === id)
  const before = old.drivers.find((x) => x.id === id)
  if (action === 'editDriver') {
    for (const field of identity) {
      if (before[field] === d[field]) continue
      await c.query(
        `UPDATE evgo_files SET review_status='Pending',reviewed_by=NULL,reviewed_ms=NULL,review_note=''
        WHERE owner_id=? AND category IN (?)`,
        [id, field === 'nrc' ? ['nrc', 'nrcBack'] : ['licence']],
      )
    }
  }
  if (!['editDriver', 'archiveDriver', 'suspend', 'ban'].includes(action)) return
  const [[user]] = await c.execute(
    "SELECT id FROM evgo_accounts WHERE kind='driver' AND subject_id=? FOR UPDATE",
    [id],
  )
  if (!user) return
  if (action === 'editDriver') {
    await c.execute('UPDATE evgo_accounts SET display_name=?,phone=? WHERE id=?', [d.name, d.phone, user.id])
    if (before.phone === d.phone) return
  }
  await revoke(c, user.id)
}
module.exports = { actions, apply, sync }
