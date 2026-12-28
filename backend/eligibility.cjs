// Keep these derived flags with the driver in the same transaction as a review/account change.
// A hold preserves the approved assignment, reserved seats and payment history.
function eligible(driver) {
  return driver?.status === 'Approved' && !driver.accountDisabled && !driver.documentHold
}
async function sync(c, s) {
  const [accounts] = await c.query(
    "SELECT subject_id FROM evgo_accounts WHERE kind='driver' AND enabled=0",
  )
  const disabled = new Set(accounts.map((x) => x.subject_id))
  const [files] = await c.query(
    "SELECT owner_id,category,review_status FROM evgo_files WHERE category IN ('licence','nrc','nrcBack')",
  )
  const byOwner = new Map()
  for (const f of files) {
    if (!byOwner.has(f.owner_id)) byOwner.set(f.owner_id, new Map())
    byOwner.get(f.owner_id).set(f.category, f.review_status)
  }
  let changed = false
  for (const v of s.drivers) {
    const docs = byOwner.get(v.id) || new Map()
    const flags = {
      accountDisabled: disabled.has(v.id),
      documentHold:
        v.status === 'Approved' &&
        ([...docs.values()].some((x) => x !== 'Verified') ||
          (!!v.documentsRequired && (!docs.has('licence') || !docs.has('nrc')))),
    }
    for (const [key, value] of Object.entries(flags)) {
      if (value === !!v[key]) continue
      changed = true
      if (value) v[key] = true
      else delete v[key]
    }
    if (!eligible(v))
      for (const d of s.trips) {
        if (d.status === 'Active' && d.driver === v.id && (d.gps || d.gpsSession)) {
          d.gps = false
          d.gpsSession = null
          changed = true
        }
      }
  }
  return changed
}
async function initialize(store) {
  for (;;) {
    const { state, revision } = await store.current()
    if (!(await sync(store.pool, structuredClone(state)))) return
    try {
      await store.change(
        revision,
        () => {},
        async (c, s, result, old) => {
          await sync(c, s)
          await require('./notifications.cjs').record(c, old, s, 'eligibility')
        },
      )
      return
    } catch (e) {
      if (e.status !== 409) throw e
    }
  }
}
module.exports = { eligible, sync, initialize }
