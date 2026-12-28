// Review windows, not legal deadlines. Never remove financial or eligibility decisions.
function candidates(now = Date.now()) {
  return {
    where: `byte_count > 0 AND (
      (category IN ('licence','nrc','nrcBack') AND review_status IN ('Rejected','Re-upload')
       AND reviewed_ms <= ?) OR (category='payment' AND review_status IN ('Rejected','Verified')
       AND COALESCE(reviewed_ms,created_ms) <= ?))`,
    args: [now - 90*86400000, now - 2557*86400000],
  }
}
async function review(pool, detailed=false) {
  const {where,args} = candidates()
  const select = detailed ? 'file_id,category,owner_id,review_status,reviewed_ms' : 'category,COUNT(*) AS total'
  const suffix = detailed ? 'ORDER BY created_ms LIMIT 100' : 'GROUP BY category'
  const [rows] = await pool.execute('SELECT '+select+' FROM evgo_files WHERE '+where+' '+suffix,args)
  return rows
}
async function redact(store, id, ticket) {
  const {where,args} = candidates()
  const {revision} = await store.current()
  await store.change(revision, () => {}, async (c,state) => {
    const [[file]] = await c.execute('SELECT category,owner_id FROM evgo_files WHERE file_id=? AND '+where+' FOR UPDATE',[id,...args])
    if (!file) throw Error('Not eligible')
    if (file.category==='payment') {
      const slip = state.slips.find(s=>s.id===file.owner_id)
      const booking = state.bookings.find(b=>b.id===slip?.booking)
      const trip = state.trips.find(t=>t.id===booking?.trip)
      if (!slip || slip.cancelReview || !['Completed','Cancelled'].includes(trip?.status))
        throw Error('Unresolved trip')
      delete slip.image
    }
    // Preserve the reviewed slot so a rejected document still blocks driver approval.
    await c.execute("UPDATE evgo_files SET byte_count=0,ciphertext='',review_note='' WHERE file_id=?",[id])
    state.logs.unshift({user:'Hosting owner',at:new Date().toISOString(),
      text:'Retention · '+file.category+' #'+file.owner_id+' · '+id+' · '+ticket})
  })
}
module.exports = {review,redact}
