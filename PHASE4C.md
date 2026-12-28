# Phase 4C — No-shows and financial reconciliation

## At pickup

The driver marks each missing rider No-show before boarding. Confirm carefully. The rider stays in the manifest with a zero fare and zero balance. Any attached parcel fee or discount is removed from that rider's fare. Cash remains with the recorded collector.

Verified transfers belong to the booking. They first cover remaining fares on the same booking in rider order. The audit log records movements between seats. A pending screenshot never pays a fare. On verification, the current transfer takes priority over other pending proofs. Previously cancelled seats retain their frozen allocation. An excess payment is refundable and excluded from driver revenue and commission.

## Office actions

- Finish the trip and verify or reject outstanding transfers. Passengers can submit a screenshot for a remaining balance after completion. Office can also record a transfer or record driver cash with a reason before settlement.
- Under Payments → Refunds, choose the No-show row. The default is to return the full excess. If office policy requires a deduction, an authorized staff member may record it once, with an amount and reason, before any refund. It is office income on the decision date and is included with cancellation fees in monthly P&L.
- Make the actual refund separately. Record the payer, amount and a unique reference for each installment. A driver's refund cannot exceed their recorded cash. When the Office returns driver-held cash, the existing cash recovery workflow reconciles it.
- Settle after all passenger dues, pending transfers and no-show refunds on the selected trips are resolved. Repeat settlement is blocked. Reopening retains the prior paid amount.
- For a pre-upgrade unsettled booking with money on an absent rider, review the booking and choose Reconcile no-show. This is an explicit Office decision with Payments and Refund permissions. Review the new balances before collecting or refunding. Existing settled batches are preserved.

## Release checks

The data uses existing rider details, proof allocations and audit records. No schema migration is needed. After using this release, avoid running older application versions against these records since they can count no-show money as driver earnings.

Run `npm test` and `python3 tests/phase4c.py` with disposable MySQL, Playwright and Chromium. The latter checks independent mobile Driver and Passenger sessions and Office, late transfer verification, refund, settlement, receipt, account balances and restart persistence.
