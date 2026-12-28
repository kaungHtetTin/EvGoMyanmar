// Same arithmetic for server validation and the Office settlement preview. All amounts are integer MMK.
const Finance = (() => {
  const sum = (rows, key) => rows.reduce((n, r) => n + (r[key] ?? 0), 0)
  function collections(rows, driver) {
    let transfers = 0,
      cash = 0,
      otherCash = 0
    for (const r of rows) {
      transfers += r.paid
      if ((r.cashDriver ?? driver) === driver) cash += r.cash
      else otherCash += r.cash
    }
    return { cash, otherCash, office: transfers + otherCash }
  }
  // Discount the seat first. Only receipts above the discounted fare fund extras.
  function split(rows) {
    let parcel = 0,
      extra = 0,
      seat = 0
    for (const r of rows) {
      const amount = r.paid + r.cash
      const fare = Math.min(amount, Math.max(0, r.price - (r.discount || 0)))
      seat += fare
      if (r.parcelCount) parcel += amount - fare
      else extra += amount - fare
    }
    return { seat, parcel, extra }
  }
  function wallet(outstanding, payouts, recoveries = []) {
    const open = recoveries.filter((x) => !x.batch && x.due > 0)
    const ready = open.filter((x) => !x.waiting)
    const held = sum(open, 'due')
    const recoveryAmount = sum(ready, 'due')
    const recoveryTrips = ready.map((x) => x.trip).sort((a, b) => a - b)
    const pending = sum(
      payouts.filter((p) => p.status === 'Pending'),
      'amount',
    )
    const approved = sum(
      payouts.filter((p) => p.status === 'Approved'),
      'amount',
    )
    const advances = payouts.filter((p) => p.status === 'Paid' && !p.batch)
    const paid = sum(advances, 'amount')
    const net = outstanding - paid - held
    const free = net - pending - approved
    return {
      recoveryTrips,
      recoveryAmount,
      held,
      pending,
      approved,
      paid,
      net,
      free,
      available: Math.max(0, free),
      advanceIds: advances.map((p) => p.id),
    }
  }
  function settlement(wallet, totals, all) {
    const net = sum(totals, 'net'),
      prior = sum(totals, 'prior')
    const delta = net - prior
    // Apply a paid advance once in full. Allow a final negative reconciliation after a correction.
    const apply = totals.length > 0 && (all || delta >= wallet.paid)
    const paid = apply ? wallet.paid : 0
    const advanceIds = apply ? wallet.advanceIds : []
    const { recoveryAmount = 0, recoveryTrips = [] } = wallet
    const amount = delta - paid - recoveryAmount
    const blocked = (wallet.pending + wallet.approved > 0 && wallet.free < amount) || (!apply && delta > 0)
    return { net, prior, paid, advanceIds, amount, blocked, recoveryTrips, recoveryAmount }
  }
  // Preserve per-rider payments. Redistribute only the excess of an office prepayment.
  function repricing(rows) {
    const room = rows.map((r) => r.price + r.extra - r.discount - r.cash)
    const paid = rows.map((r, i) => Math.min(r.paid, Math.max(0, room[i])))
    let credit = rows.reduce((n, r, i) => n + r.paid - paid[i], 0)
    for (let i = 0; i < paid.length && credit; i++) {
      const used = Math.min(credit, Math.max(0, room[i] - paid[i]))
      paid[i] += used
      credit -= used
    }
    return { paid, credit, cashConflict: room.some((n) => n < 0) }
  }
  const target = (r) => r.refundTarget ?? r.paid + r.cash
  const remaining = (r) => Math.max(0, target(r) - (r.refund || 0))
  return { repricing, collections, split, wallet, settlement, target, remaining }
})()
if (typeof module !== 'undefined') module.exports = Finance
