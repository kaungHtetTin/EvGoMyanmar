# Daily accounting and financial reports

Office → Reports uses MMK and Myanmar dates. The Reports permission enables statements. Closing also requires Settlements and the Settle action. Export enables Excel, CSV and print. Choose Save as PDF in the browser print dialog. Office statements use the current business name. Drivers can choose Dates under Earnings for their own completed trips.

## Daily process

1. Review transfers against the bank. Set Received on when verifying, using the actual receipt day if still open. Old verified slips default to verification day, then submission day when no timestamp exists. Pending proofs are excluded. For a late receipt after a prior day has closed, post it today and retain the bank reference.
2. Compare Receiving accounts with incoming bank transfers. Transactions shows Office inflows and outflows separately from cash held by drivers. Account rows are gross incoming transfers, not bank balances. The app cannot infer which bank funded a refund or driver payment.
3. Select Today or set Through to the date to close. On first close, enter the office funds held before the first entry in the system. Count current Office funds across accounts, excluding driver cash. Opening plus receipts minus payments gives book closing. A variance requires an explanation and does not change ledger balances. The next day carries the book balance forward. Expenses outside EV GO are not posted by this release.
4. Review Daily closings for saved counts and revisions. Close in chronological order. Same-day operations stay open. A new entry after closing requires a fresh count and note before closing the next day. Only the latest date may be revised. Earlier snapshots and audit records remain available.

## Reading reports

- A driver's cash correction changes the ledger by the difference on the correction date. Refunds follow their actual payer. Cash-outs are charged only when paid. Each settlement counts the signed amount transferred after advances and recoveries. Reopening preserves earlier transfers.
- Daily/monthly, route, vehicle and commission reports use departure dates and collections on active and completed trips. They can change as payments arrive. Driver statements list trips by departure and financial transfers by payment date. The driver's preset earnings periods use completion dates. The custom date range uses departures.
- Partial payments first cover the discounted seat price. Any remainder covers parcels if a parcel count is recorded, otherwise Other. Historical extras are not silently labeled as parcels. Current outstanding balances use all dates. Passenger dues exclude absent seats and unconfirmed bookings.
- No schema migration or data import is needed. Closing history is part of the existing transactional MySQL settings. Historical cash without a usable timestamp and batches without recorded amounts are excluded from dated movements. Reconcile legacy records before the first close.

Run npm test and python3 tests/accounting.py using disposable MySQL, Python Playwright, Chromium and openpyxl. The browser suite covers all three roles, count revision and persistence, exports and mobile layouts.
