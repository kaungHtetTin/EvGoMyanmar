// Short comparison codes for the live manifest. Neither code grants API access.
const { createHash } = require('node:crypto')
function documents(b, trip) {
  const { token, ...booking } = b
  const code = (prefix, values) =>
    prefix +
    '-' +
    b.id +
    '-' +
    createHash('sha256')
      .update(JSON.stringify([prefix, token, b.id, b.trip, ...values]))
      .digest('hex')
      .slice(0, 10)
      .toUpperCase()
  const active = b.riders.filter((r) => !r.canceled)
  if (b.status === 'Confirmed' && trip && trip.status !== 'Cancelled' && active.length)
    booking.ticketNo = code('TK', [
      trip.date,
      trip.time,
      ...(trip.assignmentId ? [trip.assignmentId] : []),
      trip.driver,
      trip.car,
      trip.from,
      trip.to,
      b.confirmedAt,
      ...active.filter((r) => r.noShow).map((r) => [r.seat, 'absent']),
      active.map((r) => [r.seat, r.name, r.price, r.extra, r.discount]),
    ])
  if (b.fareCredit || b.riders.some((r) => r.paid + r.cash > 0))
    booking.receiptNo = code('RC', [
      ...active.filter((r) => r.noShow).map((r) => [r.seat, 'absent']),
      ...(b.fareCredit ? [[b.fareCredit.paid, b.fareCredit.refund]] : []),
      b.riders.map((r) => [
        r.seat,
        r.name,
        r.price,
        r.extra,
        r.discount,
        r.paid,
        r.cash,
        r.recorded,
        r.canceled,
        r.refund,
        r.refundTarget,
      ]),
    ])
  return booking
}
module.exports = documents
