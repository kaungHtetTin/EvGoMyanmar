// Keep only short-lived, session-bound fingerprints of already authorized projections.
// A cold worker, missing baseline or older client receives a full projection.
const { createHash, randomUUID } = require('node:crypto')
const cache = new Map()
let bytes = 0
const budget = 8 * 1024 * 1024
const stats = { full: 0, patches: 0, unchanged: 0, saved: 0 }
const hash = (value) =>
  createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('base64url')
function forget(k) {
  const v = cache.get(k)
  if (v) bytes -= v.size
  cache.delete(k)
}
function encode(model, u, revision, token) {
  const now = Date.now()
  for (const [k, v] of cache) {
    if (v.expires > now) break
    forget(k)
  }
  const session = hash([u.id, u.kind, u.session])
  const prior = cache.get(token)
  const base = prior?.session === session && prior.revision <= revision ? prior : null
  const fields = {},
    set = {},
    lists = {}
  const raw = JSON.stringify(model)
  const size = Buffer.byteLength(raw)
  if (size > budget) {
    stats.full++
    return { model }
  }
  for (const [key, value] of Object.entries(model)) {
    const before = base?.fields[key]
    if (
      Array.isArray(value) &&
      value.length >= 8 &&
      value.every((r) => r && Number.isSafeInteger(r.id)) &&
      new Set(value.map((r) => r.id)).size === value.length
    ) {
      const order = value.map((r) => r.id),
        signatures = new Map(),
        changed = []
      for (const row of value) {
        const digest = hash(row)
        signatures.set(row.id, digest)
        if (before?.signatures?.get(row.id) !== digest) changed.push(row)
      }
      const digest = hash(order)
      fields[key] = { signatures, digest }
      if (!before?.signatures) set[key] = value
      else if (changed.length || digest !== before.digest)
        lists[key] = { changed, order: digest === before.digest ? undefined : order }
    } else {
      fields[key] = hash(value)
      if (before !== fields[key]) set[key] = value
    }
  }
  const ticket = randomUUID()
  cache.set(ticket, { session, fields, revision, size, expires: now + 120000 })
  bytes += size
  if (base) forget(token)
  while (bytes > budget || cache.size > 120) forget(cache.keys().next().value)
  if (base) {
    const patch = {
      set,
      lists,
      drop: Object.keys(base.fields).filter((k) => !Object.hasOwn(fields, k)),
      base: token,
    }
    const cost = Buffer.byteLength(JSON.stringify(patch))
    if (cost < size) {
      stats.patches++
      stats.saved += size - cost
      return { ticket, patch }
    }
  }
  stats.full++
  return { model, ticket }
}
module.exports = { encode, stats }
