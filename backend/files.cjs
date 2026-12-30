// Private, versioned image slots. Only ciphertext ever goes into the file table.
const { randomUUID, randomBytes, createHash, createCipheriv, createDecipheriv } = require('node:crypto')
const sharp = require('sharp')
const { check, requireAccess, roleOf } = require('./auth.cjs')
sharp.cache(false)
sharp.concurrency(1)
const rules = {
  licence: ['drivers', 'driver'],
  nrc: ['drivers', 'driver'],
  nrcBack: ['drivers', 'driver'],
  driverPhoto: ['drivers', 'driver'],
  passengerPhoto: ['people', 'user'],
  vehicle: ['cars', 'car'],
  payment: ['payments', 'pay'],
  voucher: ['reports', 'expense'],
}
const identity = (k) => ['licence', 'nrc', 'nrcBack'].includes(k)
const summary =
  'file_id AS id,category,owner_id AS owner,created_ms AS created,byte_count AS bytes,review_status AS status,reviewed_ms AS reviewed,review_note AS note'
let key
let processing = false
function fail(status, message) {
  throw Object.assign(Error(message), { status })
}
function validOwner(state, category, owner) {
  if (!Number.isSafeInteger(owner) || owner <= 0 || !Object.hasOwn(rules, category)) return false
  if (category === 'voucher') return state.expenses?.some((x) => x.id === owner)
  if (category === 'passengerPhoto') return true
  const rows = category === 'payment' ? state.slips : category === 'vehicle' ? state.cars : state.drivers
  return rows.some((x) => x.id === owner)
}
function allowed(state, u, category, owner, write = false) {
  if (!validOwner(state, category, owner)) return false
  if (category === 'voucher')
    return !write && u.kind === 'office' && roleOf(state, u)?.access.includes('reports')
  if (u.kind === 'office') {
    const permissions = roleOf(state, u)?.access || []
    const [screen, action] = rules[category]
    if (write && category === 'passengerPhoto' && state.passengerData?.archived['R' + owner]) return false
    if (write && category === 'vehicle' && state.cars.some((v) => v.id === owner && v.archive))
      return false
    if (write && screen === 'drivers' && state.drivers.some((d) => d.id === owner && d.status === 'Archived'))
      return false
    return permissions.includes(screen) && (!write || permissions.includes(action))
  }
  if (category === 'payment') {
    if (write || u.kind !== 'passenger') return false
    const slip = state.slips.find((x) => x.id === owner)
    return state.bookings.some((b) => b.id === slip.booking && b.accountId === u.id)
  }
  if (u.kind === 'passenger') return category === 'passengerPhoto' && owner === u.id
  if (u.kind !== 'driver' || category === 'passengerPhoto') return false
  if (category === 'vehicle')
    return state.drivers.some((d) => d.id === u.subject && d.status === 'Approved' && d.car === owner)
  return owner === u.subject
}
async function normalize(src, category) {
  check(typeof src === 'string', 'Choose a photo.')
  if (src.length > 4000100) fail(413, 'Choose an image up to 3 MB.')
  const match = /^data:image\/(jpeg|webp|png);base64,/.exec(src)
  check(match, 'Choose a JPG, PNG or WebP image.')
  const encoded = src.slice(match[0].length)
  check(encoded.length % 4 === 0 && /^[a-zA-Z0-9+/]+={0,2}$/.test(encoded), 'Invalid image data.')
  const raw = Buffer.from(encoded, 'base64')
  if (raw.length > 3000000) fail(413, 'Choose an image up to 3 MB.')
  const type = match[1]
  const signature =
    type === 'jpeg'
      ? raw.subarray(0, 3).toString('hex') === 'ffd8ff'
      : type === 'png'
        ? raw.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        : raw.toString('ascii', 0, 4) === 'RIFF' && raw.toString('ascii', 8, 12) === 'WEBP'
  check(signature, 'Image content does not match its file type.')
  if (processing) fail(429, 'Another photo is processing. Please retry shortly.')
  processing = true
  try {
    const image = sharp(raw, { limitInputPixels: 25000000, failOn: 'warning', sequentialRead: true })
    const meta = await image.metadata()
    check(
      meta.format === type &&
        meta.width > 0 &&
        meta.height > 0 &&
        meta.width <= 12000 &&
        meta.height <= 12000 &&
        (meta.pages || 1) === 1,
      'Use a single still image, up to 25 megapixels.',
    )
    const side = category.endsWith('Photo') ? 768 : category === 'vehicle' ? 1600 : 2304
    // Orientation is applied before stripping EXIF (including GPS) and all original containers.
    const clean = await image
      .rotate()
      .resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90, effort: 3 })
      .toBuffer()
    if (clean.length > 3000000) fail(413, 'Please choose a smaller image.')
    if (category === 'payment') clean.originalDigest = digest(raw)
    return clean
  } catch (e) {
    if (e.status) throw e
    fail(422, 'Cannot read this image. Use a valid JPG, PNG or WebP up to 25 megapixels.')
  } finally {
    processing = false
  }
}
function aad(id, category, owner) {
  return Buffer.from('evgo:v1:' + id + ':' + category + ':' + owner)
}
async function save(c, category, owner, content, account, status = 'Pending') {
  const id = randomUUID(),
    iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(aad(id, category, owner))
  const encrypted = Buffer.concat([cipher.update(content), cipher.final()])
  // An edit supersedes one slot. The surrounding transaction restores it on failure.
  if (category !== 'payment' && category !== 'voucher')
    await c.execute('DELETE FROM evgo_files WHERE category=? AND owner_id=?', [category, owner])
  await c.execute(
    'INSERT INTO evgo_files(file_id,category,owner_id,uploader,created_ms,byte_count,review_status,iv,auth_tag,ciphertext) VALUES(?,?,?,?,?,?,?,?,?,?)',
    [id, category, owner, account, Date.now(), content.length, status, iv, cipher.getAuthTag(), encrypted],
  )
  return id
}
async function read(store, u, id, slip) {
  const { state } = await store.current()
  const clause = slip ? "category='payment' AND owner_id=?" : 'file_id=?'
  const [[file]] = await store.pool.execute('SELECT ' + summary + ' FROM evgo_files WHERE ' + clause, [
    slip || id,
  ])
  if (!file?.bytes) fail(404, 'File unavailable.')
  requireAccess(allowed(state, u, file.category, file.owner))
  const [[row]] = await store.pool.execute(
    'SELECT ciphertext,iv,auth_tag FROM evgo_files WHERE file_id=? AND byte_count>0',
    [file.id],
  )
  if (!row) fail(404, 'File replaced.')
  return decrypt(file, row)
}
function decrypt(file, row) {
  const decipher = createDecipheriv('aes-256-gcm', key, row.iv)
  decipher.setAAD(aad(file.id, file.category, file.owner))
  decipher.setAuthTag(row.auth_tag)
  return Buffer.concat([decipher.update(row.ciphertext), decipher.final()])
}
const permitted = (state, u) => {
  const access = roleOf(state, u)?.access || []
  return Object.keys(rules).filter((k) => access.includes(rules[k][0]))
}
function metadata(state, u, f) {
  return {
    ...f,
    editable: allowed(state, u, f.category, f.owner, true),
    url: '/api/files/' + f.id + '?role=' + u.kind,
  }
}
// Identity slots are required for approval; the general queue and passenger
// profiles are read on demand. Never fetch the encrypted blobs in either query.
// Archived records retain read-only documents in their own detail panel.
const currentOwner = `(f.category NOT IN ('licence','nrc','nrcBack','driverPhoto') OR NOT EXISTS (
  SELECT 1 FROM evgo_drivers archived WHERE archived.id=f.owner_id AND archived.status='Archived'))
  AND (f.category <> 'vehicle' OR NOT EXISTS (
    SELECT 1 FROM evgo_cars v WHERE v.id=f.owner_id AND JSON_EXTRACT(v.details,'$.archive') IS NOT NULL))`
async function officeSlots(store, state, u) {
  const cats = permitted(state, u)
  if (!cats.length) return { files: [], pendingFiles: 0 }
  const [[{ pendingFiles }]] = await store.pool.query(
    "SELECT COUNT(*) AS pendingFiles FROM evgo_files f WHERE review_status='Pending' AND byte_count>0 AND category IN (?) AND " + currentOwner,
    [cats],
  )
  const slots = cats.filter((k) => !['passengerPhoto', 'payment', 'voucher'].includes(k))
  const files = []
  if (slots.length) {
    const [rows] = await store.pool.query(
      'SELECT ' + summary + ' FROM evgo_files WHERE category IN (?) AND byte_count>0',
      [slots],
    )
    for (const f of rows) if (allowed(state, u, f.category, f.owner)) files.push(metadata(state, u, f))
  }
  return { files, pendingFiles }
}
async function voucher(store, u, params) {
  const { state, revision } = u.snapshot
  requireAccess(roleOf(state, u)?.access.includes('reports'))
  const id = Number(params.get('id'))
  const expense = state.expenses?.find((x) => x.id === id)
  if (!expense) fail(404, 'Expense unavailable.')
  const [[file]] = await store.pool.execute(
    "SELECT file_id FROM evgo_files WHERE category='voucher' AND owner_id=? AND byte_count>0",
    [id],
  )
  return { revision, expense, url: file ? '/api/files/' + file.file_id + '?role=office' : null }
}
async function page(store, u, params) {
  const { state, revision } = u.snapshot
  const cats = permitted(state, u)
  requireAccess(cats.length > 0)
  const q = (params.get('q') || '').trim(),
    status = params.get('status') || '',
    offset = Number(params.get('offset') || 0)
  check(
    q.length <= 96 &&
      ['', 'Pending', 'Verified', 'Rejected', 'Re-upload'].includes(status) &&
      Number.isSafeInteger(offset) &&
      offset >= 0 &&
      offset <= 10000000,
    'Invalid file filters.',
  )
  if (Number(params.get('revision')) !== revision) fail(409, 'Refresh and try again.')
  const where = ['f.category IN (?)', 'f.byte_count>0', currentOwner],
    args = [cats]
  if (status) {
    where.push('f.review_status=?')
    args.push(status)
  }
  let joins = ''
  if (q) {
    joins = ` LEFT JOIN evgo_drivers d ON f.category IN ('licence','nrc','nrcBack','driverPhoto') AND d.id=f.owner_id
      LEFT JOIN evgo_cars c ON f.category='vehicle' AND c.id=f.owner_id
      LEFT JOIN evgo_slips s ON f.category='payment' AND s.id=f.owner_id`
    const fields = [
      'f.category',
      'f.owner_id',
      'a.display_name',
      'a.phone',
      "CONCAT('BK-',s.booking_id)",
      "CONCAT('PAY-',s.id)",
      's.amount',
      "IF(f.category='voucher',CONCAT('EXP-',LPAD(f.owner_id,6,'0')),NULL)",
      ...['d.name', 'd.phone', 'c.model', 'c.plate', 's.method'].map(
        (x) => 'JSON_UNQUOTE(JSON_EXTRACT(' + x.split('.')[0] + ".details,'$." + x.split('.')[1] + "'))",
      ),
    ]
    const matches = (params.get('categories') || '').split(',').filter((k) => cats.includes(k))
    where.push(
      "(LOCATE(LOWER(?),LOWER(CONCAT_WS(' '," +
        fields.join(',') +
        ')))>0' +
        (matches.length ? ' OR f.category IN (?)' : '') +
        ')',
    )
    args.push(q)
    if (matches.length) args.push(matches)
  }
  const sql =
    `SELECT f.file_id AS id,f.category,f.owner_id AS owner,f.created_ms AS created,f.byte_count AS bytes,
    f.review_status AS status,f.reviewed_ms AS reviewed,f.review_note AS note, CONCAT_WS(' · ',a.display_name,a.phone) AS label
    FROM evgo_files f LEFT JOIN evgo_accounts a ON f.category='passengerPhoto' AND a.kind='passenger' AND a.id=f.owner_id` +
    joins +
    ' WHERE ' +
    where.join(' AND ') +
    ' ORDER BY f.created_ms DESC,f.file_id DESC LIMIT 21 OFFSET ?'
  return store.transact(async (c) => {
    const [[meta]] = await c.query('SELECT revision FROM evgo_meta WHERE id=1')
    if (meta.revision !== revision) fail(409, 'Refresh and try again.')
    const [rows] = await c.query(sql, [...args, offset])
    return {
      revision,
      more: rows.length > 20,
      items: rows
        .slice(0, 20)
        .filter((f) => allowed(state, u, f.category, f.owner))
        .map((f) => metadata(state, u, f)),
    }
  })
}
async function list(store, state, u) {
  const where = [],
    args = []
  if (u.kind === 'office') {
    const perms = roleOf(state, u)?.access || []
    for (const [cat, [screen]] of Object.entries(rules)) {
      if (perms.includes(screen)) {
        where.push('category=?')
        args.push(cat)
      }
    }
  } else if (u.kind === 'driver') {
    const driver = state.drivers.find((x) => x.id === u.subject)
    where.push("(category IN ('driverPhoto','licence','nrc','nrcBack') AND owner_id=?)")
    args.push(u.subject)
    if (driver?.car && driver.status === 'Approved') {
      where.push("(category='vehicle' AND owner_id=?)")
      args.push(driver.car)
    }
  } else {
    where.push("(category='passengerPhoto' AND owner_id=?)")
    args.push(u.id)
    // Resolve ownership from the same authorized snapshot, then use the file index.
    const mine = new Set(state.bookings.filter((b) => b.accountId === u.id).map((b) => b.id))
    const ids = state.slips.filter((slip) => mine.has(slip.booking)).map((slip) => slip.id)
    if (ids.length) {
      where.push("(category='payment' AND owner_id IN (?))")
      args.push(ids)
    }
  }
  if (!where.length) return []
  const [rows] = await store.pool.query(
    'SELECT ' + summary + ' FROM evgo_files WHERE ' + where.join(' OR ') + ' ORDER BY created_ms DESC',
    args,
  )
  const names = new Map()
  if (u.kind === 'office' && rows.some((x) => x.category === 'passengerPhoto')) {
    const [people] = await store.pool.query(
      "SELECT id,display_name,phone FROM evgo_accounts WHERE kind='passenger'",
    )
    for (const p of people) names.set(p.id, [p.display_name, p.phone].filter(Boolean).join(' · '))
  }
  return rows
    .filter((f) => f.bytes && allowed(state, u, f.category, f.owner))
    .map((f) => ({
      ...f,
      label: f.category === 'passengerPhoto' ? names.get(f.owner) || u.name : undefined,
      editable: allowed(state, u, f.category, f.owner, true),
      url: '/api/files/' + f.id + '?role=' + u.kind,
    }))
}
async function review(c, state, u, p) {
  const [[file]] = await c.execute(
    'SELECT ' + summary + ' FROM evgo_files WHERE file_id=? AND byte_count>0 FOR UPDATE',
    [String(p.id)],
  )
  check(file, 'The file was replaced. Refresh the list.')
  requireAccess(
    u.kind === 'office' && file.category !== 'payment' && allowed(state, u, file.category, file.owner, true),
  )
  check(['Verified', 'Rejected', 'Re-upload'].includes(p.status), 'Choose a review decision.')
  const reason = String(p.note || '').trim()
  check(reason.length <= 300 && (p.status === 'Verified' || reason), 'Enter a reason for the uploader.')
  await c.execute(
    'UPDATE evgo_files SET review_status=?,review_note=?,reviewed_by=?,reviewed_ms=? WHERE file_id=?',
    [p.status, reason, u.id, Date.now(), file.id],
  )
  if (identity(file.category)) {
    const d = state.drivers.find((d) => d.id === file.owner)
    if (['Pending', 'Re-upload'].includes(d.status) && p.status !== 'Verified') d.status = 'Re-upload'
  }
  state.logs.unshift({
    at: new Date().toISOString(),
    user: u.name,
    text: p.status + ' · ' + file.category + ' #' + file.owner + ' · ' + file.id,
  })
  return { category: file.category, owner: file.owner, status: p.status }
}
async function bindKey(db, secret) {
  if (!/^[a-f0-9]{64}$/i.test(secret || ''))
    throw Error('Set EVGO_FILE_KEY to a persistent 32-byte random key in hex. See FILES.md.')
  key = Buffer.from(secret, 'hex')
  const fp = createHash('sha256').update(key).digest()
  await db.execute('INSERT INTO evgo_file_key(id,fingerprint) VALUES(1,?) ON DUPLICATE KEY UPDATE id=1', [fp])
  const [[stamp]] = await db.query('SELECT fingerprint FROM evgo_file_key WHERE id=1')
  if (!stamp.fingerprint.equals(fp))
    throw Error('EVGO_FILE_KEY does not match this database. Restore the original key.')
}
async function initialize(store, secret) {
  await bindKey(store.pool, secret)
  await migrate(store)
  // Give existing verified payments priority over old pending duplicates. Never change prior credits.
  const [rows] = await store.pool.query(`SELECT f.owner_id id FROM evgo_files f
    LEFT JOIN evgo_payment_claims p ON p.slip_id=f.owner_id AND p.claim_type='image'
    WHERE f.category='payment' AND f.byte_count>0 AND f.review_status IN ('Verified','Pending') AND p.slip_id IS NULL
    ORDER BY (f.review_status='Verified') DESC,f.owner_id`)
  for (const { id } of rows)
    await store.transact(async (c) => {
      const [[file]] = await c.execute(
        "SELECT file_id id, category,owner_id owner,ciphertext,iv,auth_tag FROM evgo_files WHERE category='payment' AND owner_id=? AND review_status IN ('Pending','Verified') FOR UPDATE",
        [id],
      )
      if (!file) return
      const hash = digest(decrypt(file, file))
      await c.execute(
        "INSERT INTO evgo_payment_claims VALUES('image',?,?) ON DUPLICATE KEY UPDATE slip_id=slip_id",
        [hash, id],
      )
      const [[owner]] = await c.execute(
        "SELECT slip_id FROM evgo_payment_claims WHERE claim_type='image' AND fingerprint=?",
        [hash],
      )
      if (owner.slip_id !== id) console.warn('Review legacy duplicate proof for slip', id)
    })
}
const digest = (bytes) => createHash('sha256').update(bytes).digest()
async function claim(c, type, hash, id) {
  try {
    await c.execute('INSERT INTO evgo_payment_claims VALUES(?,?,?)', [type, hash, id])
  } catch (e) {
    if (e.code !== 'ER_DUP_ENTRY') throw e
    fail(
      422,
      type === 'reference'
        ? 'Transfer reference already verified. Check the bank statement.'
        : 'This screenshot is already in use. Check existing payments.',
    )
  }
}
async function claimProof(c, content, id) {
  const stored = digest(content)
  await claim(c, 'image', stored, id)
  if (content.originalDigest && !stored.equals(content.originalDigest))
    await claim(c, 'image', content.originalDigest, id)
}
async function reviewProof(c, slip) {
  if (slip.status !== 'Verified') {
    await c.execute("DELETE FROM evgo_payment_claims WHERE slip_id=? AND claim_type='image'", [slip.id])
    return
  }
  const [[row]] = await c.execute(
    "SELECT 1 FROM evgo_payment_claims WHERE slip_id=? AND claim_type='image' LIMIT 1",
    [slip.id],
  )
  check(row, 'Missing or duplicate screenshot. Request a new upload.')
  await claim(c, 'reference', digest(slip.referenceKey), slip.id)
  delete slip.referenceKey
}
async function migrate(store) {
  // Upgrade old attachments before serving a request. Each conversion commits separately.
  const [legacy] = await store.pool.query('SELECT slip_id FROM evgo_proofs')
  for (const { slip_id: id } of legacy) {
    await store.transact(async (c) => {
      const [[old]] = await c.execute(
        'SELECT media_type, content FROM evgo_proofs WHERE slip_id=? FOR UPDATE',
        [id],
      )
      if (!old) return
      const [[slip]] = await c.execute('SELECT status FROM evgo_slips WHERE id=?', [id])
      const bytes = await normalize(
        'data:' + old.media_type + ';base64,' + old.content.toString('base64'),
        'payment',
      )
      await save(c, 'payment', id, bytes, null, slip.status)
      await c.execute('DELETE FROM evgo_proofs WHERE slip_id=?', [id])
    })
  }
  const { state, revision } = await store.current()
  if (hasLegacy(state))
    await store.change(
      revision,
      () => {},
      async (c, s) => convertProfiles(c, s),
    )
}
const profileFields = {
  drivers: { photo: 'driverPhoto', licenceImg: 'licence', nrcImg: 'nrc', nrcBack: 'nrcBack' },
  cars: { photo: 'vehicle' },
}
function hasLegacy(s) {
  return Object.entries(profileFields).some(([group, fields]) =>
    s[group].some((row) => Object.keys(fields).some((k) => row[k])),
  )
}
async function convertProfiles(c, s) {
  for (const [group, fields] of Object.entries(profileFields)) {
    for (const item of s[group])
      for (const [field, category] of Object.entries(fields)) {
        if (item[field]) await save(c, category, item.id, await normalize(item[field], category), null)
        delete item[field]
      }
  }
}
async function prepareImport(c, s) {
  await bindKey(c, process.env.EVGO_FILE_KEY)
  await convertProfiles(c, s)
  for (const slip of s.slips) {
    if (!slip.image) continue
    const content = await normalize(slip.image, 'payment')
    await save(c, 'payment', slip.id, content, null, slip.status)
    slip.image = '/api/proofs/' + slip.id
  }
}
module.exports = {
  page,
  officeSlots,
  voucher,
  claimProof,
  reviewProof,
  initialize,
  prepareImport,
  save,
  list,
  read,
  review,
  normalize,
  allowed,
  identity,
}
