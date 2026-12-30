const eligibility = require('./eligibility.cjs')
const { createHash } = require('node:crypto')
const notifications = require('./notifications.cjs')
const { roleOf, requireAccess, access, phone, email, name, check, revoke } = require('./auth.cjs')
const { areas, permissionKeys } = require('./seed.cjs')
const expenses = require('./expenses.cjs')
const { project, command, wallet, byTrip, publicCredit } = require('./domain.cjs')
const { isDeepStrictEqual: equal } = require('node:util')
const member = (s, u) => (u.kind === 'passenger' ? u : u.subject)
function model(state, u, compact = false) {
  const s = { ...state, trips: state.trips.map(({ gpsSession, position, ...trip }) => trip) }
  requireAccess(access(state, u))
  const data = project(s, u.kind, member(s, u))
  data.business = state.business || require('../business.js').defaults()
  if (u.kind === 'passenger') {
    // The passenger may see driver contact details only on confirmed trips.
    for (const d of data.trips)
      if (d.onHold || !data.bookings.some((b) => b.trip === d.id && b.status === 'Confirmed'))
        d.driver.phone = ''
  }
  if (u.kind !== 'office') return data
  const role = roleOf(state, u)
  const can = (...permissions) => permissions.some((k) => role.access.includes(k))
  const result = { ...data, actor: u.subject }
  delete result.closings
  delete result.opening
  if (can('reports')) {
    if (compact)
      result.accounting = { opening: state.opening || 0, closings: (state.closings || []).slice(-1) }
    else {
      const indexed = byTrip(state)
      result.accounting = require('./accounting.cjs').report(state, (s, id) => wallet(s, id, indexed))
    }
  } else {
    delete result.expenses
    delete result.expenseCategories
    result.logs = result.logs.filter((x) => x.action !== 'closeDay' && !expenses.actions.includes(x.action))
  }
  if (can('reports')) result.expenseCategories = expenses.categories(state)
  if (role.id === 1) return result
  if (!can('staff')) {
    result.staff = data.staff.filter((x) => x.id === u.subject)
    result.roles = [role]
  }
  if (!can('support')) result.issues = result.announcements = []
  if (!can('activity')) result.logs = []
  if (!can('settings', 'payments')) result.methods = []
  if (!can('settlements', 'reports')) result.recoveries = []
  if (!can('settlements')) result.payouts = data.payouts.map(({ reference, paidBy, ...p }) => p)
  if (!can('settings', 'bookings')) result.promos = []
  if (!can('people', 'bookings', 'user')) result.blocked = {}
  if (!can('settlements', 'reports', 'overview')) result.batches = result.payouts = []
  if (!can('payments', 'reports', 'bookings', 'settlements', 'overview')) result.slips = []
  else if (!can('payments'))
    result.slips = data.slips.map(({ image, reference, account, receiver, ...row }) => row)
  const detail = can('bookings', 'people', 'payments')
  const events = detail || can('overview', 'trips', 'map', 'settlements', 'reports', 'drivers')
  if (!events) result.bookings = []
  else if (!detail)
    result.bookings = data.bookings.map((b) => ({
      id: b.id,
      trip: b.trip,
      status: b.status,
      date: b.date,
      source: b.source,
      owner: '',
      phone: '',
      riders: b.riders.map((r) => ({
        name: '',
        phone: '',
        seat: r.seat,
        state: r.state,
        canceled: r.canceled,
        noShow: r.noShow,
        refundTarget: r.refundTarget,
        price: r.price,
        discount: r.discount,
        extra: r.extra,
        parcelCount: r.parcelCount,
        paid: r.paid,
        cash: r.cash,
        cashDriver: r.cashDriver,
        refund: r.refund,
      })),
    }))
  else if (!can('bookings'))
    result.bookings = data.bookings.map(({ trackingLinks, token, ...b }) => ({
      ...b,
      riders: b.riders.map(({ pin, end, pickup, drop, note, ...r }) => r),
    }))
  if (!can('payments'))
    result.bookings = result.bookings.map((b) => ({
      ...b,
      fareCredit: publicCredit(b.fareCredit),
      riders: b.riders.map(({ refunds, ...r }) => ({
        ...r,
        refundPayments: refunds?.map(({ amount, at }) => ({ amount, at })),
      })),
    }))
  if (!events && !can('cars')) result.trips = []
  if (!can('drivers')) {
    result.drivers =
      events || can('cars')
        ? data.drivers.map(
            ({ name, id, car, status, rate, rating, phone, accountDisabled, documentHold }) => ({
              name,
              id,
              car,
              status,
              accountDisabled,
              documentHold,
              rate,
              rating,
              phone: can('bookings', 'trips', 'map') ? phone : '',
            }),
          )
        : []
  }
  if (!events && !can('cars')) result.cars = []
  if (!can('settings'))
    for (const k of ['rules', 'refunds', ...(can('support') ? [] : ['emergency'])]) result[k] = ''
  return result
}
const source = {
  driver: 'drivers',
  car: 'cars',
  book: 'bookings',
  trip: 'trips',
  approve: 'trips',
  pay: 'payments',
  cash: 'payments',
  refund: 'payments',
  expense: 'reports',
  settle: 'settlements',
  reopen: 'settlements',
  payout: 'settlements',
  manageSupport: 'support',
  manageSettings: 'settings',
  manageStaff: 'staff',
  user: 'people',
}
const actions = require('./seed.cjs').access
function guardOffice(s, u, a, p) {
  const role = roleOf(s, u),
    can = (k) => role.access.includes(k)
  const policy = Object.keys(actions).find((k) => actions[k].split(' ').includes(a))
  requireAccess(a !== 'resetYes')
  if (policy === 'expense') {
    requireAccess(can('reports') && (role.id === 1 || can('expense')))
    return
  }
  if (a === 'closeDay') requireAccess(can('reports'))
  if (['saveRole', 'deleteRole'].includes(a)) {
    requireAccess(role.id === 1)
    const roles = p.changes.roles
    check(
      Array.isArray(roles) &&
        equal(
          roles.find((x) => x.id === 1),
          s.roles.find((x) => x.id === 1),
        ),
      'Super Admin is protected.',
    )
    for (const r of roles) {
      name(r.name)
      check(
        Number.isSafeInteger(r.id) &&
          r.id > 0 &&
          Array.isArray(r.access) &&
          r.access.every((x) => [...areas, ...permissionKeys].includes(x)) &&
          r.access.some((x) => areas.includes(x)),
        'Set at least one screen.',
      )
    }
    check(
      s.staff.every((m) => roles.some((r) => r.id === m.role)),
      'Role still assigned.',
    )
    return
  }
  if (a === 'publish') {
    requireAccess(can('trips') && (can('trip') || can('approve')))
    return
  }
  requireAccess(policy && can(policy) && can(source[policy]))
  if (a === 'saveStaff') {
    const list = p.changes.staff
    check(
      Array.isArray(list) &&
        list.length >= s.staff.length &&
        list.length <= s.staff.length + 1 &&
        s.staff.every((m) => list.some((x) => x.id === m.id)),
      'Check staff list.',
    )
    for (const m of list) {
      const old = s.staff.find((x) => x.id === m.id)
      if (equal(m, old)) continue
      const target = s.roles.find((r) => r.id === m.role)
      check(
        target && typeof m.active === 'boolean' && Number.isSafeInteger(m.id) && m.id > 0,
        'Check staff role.',
      )
      requireAccess(m.id !== 1 && m.id !== u.subject && m.role !== 1 && old?.role !== 1)
      if (role.id !== 1) {
        const manageable = (r) => r && r.access.every((k) => can(k))
        requireAccess(manageable(target) && (!old || manageable(s.roles.find((r) => r.id === old.role))))
      }
      m.name = name(m.name)
      m.email = email(m.email) || ''
      m.phone = phone(m.phone) || ''
      check(m.email || m.phone, 'Provide phone or email.')
    }
  }
}
const files = require('./files.cjs')
async function changeFile(store, auth, u, revision, a, p) {
  const upload = a === 'uploadFile'
  const { category, owner } = p
  const canUpload = (s) => category !== 'payment' && files.allowed(s, u, category, owner, true)
  const current = (await store.current()).state
  requireAccess(upload ? canUpload(current) : u.kind === 'office')
  const content = upload ? await files.normalize(p.image, category) : null
  return store.change(
    revision,
    (s) => {
      requireAccess(access(s, u) && (!upload || canUpload(s)))
    },
    async (c, s, result, old) => {
      await auth.recheck(c, u)
      if (!upload) {
        const file = await files.review(c, s, u, p)
        await eligibility.sync(c, s)
        return notifications.record(c, old, s, a, file)
      }
      if (category === 'passengerPhoto') {
        const [[person]] = await c.execute("SELECT id FROM evgo_accounts WHERE kind='passenger' AND id=?", [
          owner,
        ])
        check(person, 'Passenger not found.')
      }
      if (files.identity(category)) {
        const [[slot]] = await c.execute(
          'SELECT review_status FROM evgo_files WHERE category=? AND owner_id=? FOR UPDATE',
          [category, owner],
        )
        check(slot?.review_status !== 'Verified', 'Ask Office to request a new upload first.')
      }
      const id = await files.save(c, category, owner, content, u.id)
      if (files.identity(category)) await eligibility.sync(c, s)
      await notifications.record(c, old, s, a, { category, owner, status: 'Pending' })
      if (files.identity(category)) {
        const driver = s.drivers.find((d) => d.id === owner)
        if (driver.status === 'Re-upload') {
          const [[outstanding]] = await c.execute(
            "SELECT 1 FROM evgo_files WHERE category IN ('licence','nrc','nrcBack') AND owner_id=? AND review_status IN ('Re-upload','Rejected') LIMIT 1",
            [owner],
          )
          if (!outstanding) driver.status = 'Pending'
        }
      }
      s.logs.unshift({
        at: new Date().toISOString(),
        user: u.name,
        text: 'Uploaded · ' + category + ' #' + owner + ' · ' + id,
      })
    },
  )
}
async function prepareFiles(store, u, a, p) {
  const attachments = []
  const isOffice = u.kind === 'office'
  if (isOffice && ['addDriver', 'saveCar', 'send', 'postExpense'].includes(a))
    guardOffice((await store.current()).state, u, a, p)
  if (isOffice && a === 'postExpense' && p.attachments?.voucher)
    return [['voucher', await files.normalize(p.attachments.voucher, 'voucher')]]
  if ((a === 'transfer' && u.kind === 'passenger') || (a === 'send' && isOffice)) {
    const src = isOffice ? p.slip?.image : p.proof
    check(src, 'Attach your payment screenshot.')
    return [['payment', await files.normalize(src, 'payment')]]
  }
  if (isOffice && ['addDriver', 'saveCar'].includes(a)) {
    const slots = a === 'addDriver' ? ['licence', 'nrc', 'nrcBack', 'driverPhoto'] : ['vehicle']
    for (const category of slots) {
      const src = p.attachments?.[category]
      if (src) attachments.push([category, await files.normalize(src, category)])
    }
  }
  return attachments
}
async function saveAttachments(c, s, old, u, a, p, attachments) {
  for (const [category, content] of attachments) {
    let item
    if (category === 'voucher') {
      check(a === 'postExpense' && s.expenses.length === old.expenses.length + 1, 'Invalid expense.')
      await files.save(c, category, s.expenses.at(-1).id, content, u.id, 'Verified')
      continue
    }
    if (category === 'payment') {
      check(s.slips.length === old.slips.length + 1, 'Check payment details.')
      item = s.slips.at(-1)
      item.image = '/api/proofs/' + item.id
      await files.claimProof(c, content, item.id)
    } else {
      item =
        category === 'vehicle'
          ? +p.ref
            ? s.cars.find((x) => x.id === +p.ref)
            : s.cars.at(-1)
          : s.drivers.at(-1)
      requireAccess(item && files.allowed(s, u, category, item.id, true))
    }
    await files.save(c, category, item.id, content, u.id)
  }
  if (u.kind !== 'office') return
  if (p.changes?.drivers || p.changes?.cars) {
    for (const group of ['drivers', 'cars']) {
      if (!p.changes[group]) continue
      const add = group === 'drivers' ? a === 'addDriver' : a === 'saveCar' && !Number(p.ref)
      check(s[group].length === old[group].length + Number(add), 'Check the record count.')
      for (const [i, item] of s[group].entries()) {
        check(
          !['photo', 'licenceImg', 'nrcImg', 'nrcBack'].some((k) => item[k] != null),
          'Use the file uploader.',
        )
        const prev = old[group][i]
        if (!prev) {
          check(Number.isSafeInteger(item.id) && item.id > 0, 'Invalid record.')
          if (group === 'drivers') {
            item.documentsRequired = true
            check(item.status === 'Pending', 'Review driver documents first.')
          }
          continue
        }
        check(item.id === prev.id, 'Record identifier cannot be changed.')
        if (equal(item, prev)) continue
        requireAccess(item.id === +p.ref)
        if (group === 'drivers') {
          requireAccess(prev.documentsRequired === item.documentsRequired)
          if (item.status === 'Approved' && prev.status !== 'Approved') {
            requireAccess(a === 'approve')
            check(!prev.accountDisabled, 'Enable this account before approving the driver.')
            const [docs] = await c.execute(
              "SELECT category,review_status FROM evgo_files WHERE category IN ('licence','nrc','nrcBack') AND owner_id=?",
              [item.id],
            )
            check(
              docs.every((x) => x.review_status === 'Verified') &&
                (!item.documentsRequired ||
                  ['licence', 'nrc'].every((cat) => docs.some((x) => x.category === cat))),
              'Verify the licence and NRC in Files before approving this driver.',
            )
          }
        }
      }
    }
  }
  for (const [i, slip] of s.slips.entries()) {
    if (old.slips[i] && slip.status !== old.slips[i].status) {
      await files.reviewProof(c, slip)
      const [update] = await c.execute(
        "UPDATE evgo_files SET review_status=?,reviewed_by=?,reviewed_ms=? WHERE category='payment' AND owner_id=?",
        [slip.status, u.id, Date.now(), slip.id],
      )
      if (slip.status === 'Verified')
        check(update.affectedRows, 'Screenshot unavailable. Request a new upload.')
    }
  }
}
const repeatable = new Set([
  'sos',
  'ackSOS',
  'resolve',
  'book',
  'saveBooking',
  'accept',
  'publish',
  'reassign',
  'rejectBook',
  'cancelYes',
  'cancelTripYes',
  'rejectSlip',
  'submit',
  'transfer',
  'send',
  'verify',
  'lock',
  'saveCash',
  'saveRefund',
  'noShowFee',
  'reconcileNoShow',
  'absentYes',
  'request',
  'payOutPaid',
  'settleYes',
  'closeDay',
  ...expenses.actions,
])
function receipt(body, u, auth) {
  if (body.requestId === undefined || !repeatable.has(body.action)) return
  check(
    typeof body.requestId === 'string' && /^[a-zA-Z0-9_-]{8,96}$/.test(body.requestId),
    'Invalid request ID.',
  )
  const hash = createHash('sha256')
    .update(JSON.stringify([body.action, body.payload]))
    .digest()
  return {
    account: u.id,
    id: body.requestId,
    hash,
    async authorize(c, s) {
      await auth.recheck(c, u)
      requireAccess(access(s, u))
      if (u.kind === 'office') guardOffice(s, u, body.action, body.payload)
    },
  }
}
async function apply(store, auth, u, body) {
  const { action: a, payload: p = {} } = body
  requireAccess(!['register', 'profile', 'resetYes'].includes(a))
  if (['uploadFile', 'transfer', 'send'].includes(a) || p.attachments)
    await auth.limit('upload|' + u.id, u.kind === 'office' ? 120 : 30)
  if (['uploadFile', 'reviewFile'].includes(a)) return changeFile(store, auth, u, body.revision, a, p)
  const request = receipt(body, u, auth)
  const reserve =
    (u.kind === 'passenger' && a === 'book') || (u.kind === 'office' && a === 'saveBooking' && !p.item?.id)
  const timed = ['publish', 'reassign', 'submit', 'accept', 'saveBooking', 'goPick'].includes(a)
  const attachments = await prepareFiles(store, u, a, p)
  return store.change(
    body.revision,
    (s, revision) => {
      requireAccess(access(s, u))
      if (u.kind === 'office') {
        guardOffice(s, u, a, p)
        if (Array.isArray(p.changes?.drivers))
          for (const item of p.changes.drivers) {
            const current = s.drivers.find((x) => x.id === item.id)
            for (const key of ['accountDisabled', 'documentHold']) {
              if (current?.[key]) item[key] = true
              else delete item[key]
            }
          }
        p.message = a + ' · ' + String(p.ref ?? '').slice(0, 50)
      }
      if (u.kind === 'passenger') {
        p.name = u.name
        p.owner = u.name
      }
      if (reserve && body.revision !== revision && p.quote === undefined) {
        const trip = s.trips.find((t) => t.id === Number(a === 'book' ? p.trip : p.item?.trip))
        if (trip?.scheduleRevision > body.revision)
          throw Object.assign(Error('Trip changed. Review the departure and fares.'), { status: 409 })
      }
      if (['reassign', 'publish'].includes(a)) p.scheduleRevision = revision + 1
      const result = command(s, u.kind, member(s, u), a, p)
      if (a === 'saveCash') {
        const { booking, seat } = s.logs[0].details
        s.logs[0].collector = s.bookings
          .find((b) => b.id === booking)
          .riders.find((r) => r.seat === seat).cashDriver
      }
      if (u.kind === 'driver' && ['goPick', 'gps'].includes(a))
        return { session: s.trips.find((t) => t.id === p.trip).gpsSession }
      return result
    },
    async (c, s, result, old, revision) => {
      await auth.recheck(c, u)
      await saveAttachments(c, s, old, u, a, p, attachments)
      if (p.changes?.drivers) await eligibility.sync(c, s)
      if (a === 'updateDriver') {
        const before = old.drivers.find((d) => d.id === +p.ref)?.rate ?? null
        const after = s.drivers.find((d) => d.id === +p.ref)?.rate ?? null
        if (before !== after) {
          s.logs[0].text += ' · Commission ' + (before ?? 'default') + ' → ' + (after ?? 'default')
          s.logs[0].details = { driver: +p.ref, before, after }
        }
      }
      if (s.logs.length > old.logs.length)
        Object.assign(s.logs[0], {
          actorId: u.id,
          kind: u.kind,
          subject: u.subject,
          action: a,
          at: new Date().toISOString(),
          revision,
        })
      if (u.kind !== 'office') return notifications.record(c, old, s, a)
      if (a === 'saveBooking' && p.item.linkBuyer) {
        const b = s.bookings.find((x) => x.id === result)
        const [[owner]] = await c.execute(
          "SELECT id FROM evgo_accounts WHERE kind='passenger' AND phone=? AND enabled=1",
          [phone(b.phone)],
        )
        check(owner, 'No active passenger account with this phone. Uncheck link to continue.')
        b.accountId = owner.id
      }
      if (a === 'saveStaff') {
        for (const m of s.staff) {
          if (
            equal(
              old.staff.find((x) => x.id === m.id),
              m,
            )
          )
            continue
          const [[account]] = await c.execute(
            "SELECT id FROM evgo_accounts WHERE kind='office' AND subject_id=?",
            [m.id],
          )
          if (account) {
            await c.execute('UPDATE evgo_accounts SET phone=?,email=?,display_name=? WHERE id=?', [
              m.phone || null,
              m.email || null,
              m.name,
              account.id,
            ])
            await revoke(c, account.id)
          }
        }
      }
      if (a === 'changeUser' || a === 'suspend' || a === 'ban' || a === 'rejectDriver') {
        const [accounts] = await c.query(
          'SELECT id,kind,subject_id AS subject,enabled,phone FROM evgo_accounts',
        )
        for (const x of accounts) if (!access(s, x)) await revoke(c, x.id)
      }
      await notifications.record(c, old, s, a)
    },
    { reserve: reserve || ['sos', 'ackSOS', 'resolve'].includes(a), request, timed },
  )
}
module.exports = { model, apply }
