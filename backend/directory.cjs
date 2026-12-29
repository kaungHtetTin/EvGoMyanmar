// Return ordered IDs for the authorized client model. Audit history is not part
// of the working set, so only the visible fields of that page are returned.
const { roleOf, requireAccess, check } = require('./auth.cjs')
const expenses = require('./expenses.cjs')
const field = (alias, key) => 'JSON_UNQUOTE(JSON_EXTRACT(' + alias + ".details,'$." + key + "'))"
const cols = (alias, keys) => keys.map((key) => field(alias, key)).join(',')
const match = (expr) => "LOCATE(LOWER(?),LOWER(CONCAT_WS(' '," + expr + ')))>0'
async function page(store, u, params) {
  const kind = params.get('kind'),
    q = (params.get('q') || '').trim(),
    status = params.get('status') || ''
  const offset = Number(params.get('offset') || 0)
  check(
    Number.isSafeInteger(offset) && offset >= 0 && offset <= 10000000 && q.length <= 96 && status.length < 24,
    'Check page and filter.',
  )
  const { state, revision } = u.snapshot
  const role = roleOf(state, u)
  const allowed = (k) => role?.access.includes(k)
  const where = [],
    args = []
  let table, id, order, projection
  if (kind === 'activity') {
    requireAccess(allowed('activity'))
    table = 'evgo_logs l'
    id = 'l.id'
    projection = 'l.details'
    if (!allowed('reports')) {
      where.push('COALESCE(' + field('l', 'action') + ",'') NOT IN (?)")
      args.push(['closeDay', ...expenses.actions])
    }
    if (q) {
      where.push(match(cols('l', ['user', 'text', 'actorId', 'action'])))
      args.push(q)
    }
  } else if (kind === 'bookings') {
    requireAccess(allowed('bookings'))
    table = 'evgo_bookings b'
    id = 'b.id'
    if (status) {
      where.push('b.status=?')
      args.push(status)
    }
    if (q) {
      where.push(
        '(' +
          match('b.id,b.contact,b.trip_id,' + field('b', 'owner')) +
          ' OR EXISTS (SELECT 1 FROM evgo_riders r WHERE r.booking_id=b.id AND ' +
          match(cols('r', ['name', 'phone'])) +
          '))',
      )
      args.push(q, q)
    }
  } else if (kind === 'trips') {
    requireAccess(allowed('trips'))
    table = 'evgo_trips t'
    id = 't.id'
    order = 't.departure DESC,t.id DESC'
    if (status) {
      where.push('t.status=?')
      args.push(status)
    }
    if (q) {
      table += ' JOIN evgo_drivers d ON d.id=t.driver_id JOIN evgo_cars c ON c.id=t.car_id'
      where.push(
        match(
          't.id,t.departure,' +
            cols('t', ['from', 'to']) +
            ',' +
            field('d', 'name') +
            ',' +
            field('c', 'plate'),
        ),
      )
      args.push(q)
    }
  } else if (kind === 'history' && u.kind === 'driver') {
    table = 'evgo_trips t'
    id = 't.id'
    where.push("t.driver_id=? AND t.status='Completed'")
    args.push(u.subject)
  } else if (kind === 'history' && u.kind === 'passenger') {
    table = 'evgo_bookings b JOIN evgo_trips t ON t.id=b.trip_id'
    id = 'b.id'
    where.push(field('b', 'accountId') + "=? AND b.status='Confirmed' AND t.status='Completed'")
    args.push(String(u.id))
  } else requireAccess(false)
  const sql = ' FROM ' + table + (where.length ? ' WHERE ' + where.join(' AND ') : '')
  return store.transact(async (c) => {
    const [[meta]] = await c.query('SELECT revision FROM evgo_meta WHERE id=1')
    if (meta.revision !== revision) throw Object.assign(Error('Refresh and try again.'), { status: 409 })
    const [rows] = await c.query(
      'SELECT ' +
        (projection || id + ' AS id') +
        sql +
        ' ORDER BY ' +
        (order || id + ' DESC') +
        ' LIMIT 21 OFFSET ?',
      [...args, offset],
    )
    const items = rows.slice(0, 20).map((r) => {
      if (!projection) return r.id
      const { at, user, actorId, kind, text } = JSON.parse(r.details)
      return { at, user, actorId, kind, text }
    })
    return { revision, items, more: rows.length > 20 }
  })
}
module.exports = { page }
