# Office expenses and monthly profit & loss

Open **Office → Reports → Office expenses**. Reports access includes payees, notes and private vouchers. Super Admin can post immediately. To delegate posting, category changes and reversals, grant a staff role both Reports and Manage expenses. Export reports enables Excel, CSV and browser printing or Save as PDF.

## Office workflow

1. Use Categories to add or rename categories. Pausing a category removes it from new expense forms. Existing vouchers retain their original category names. The filter uses the category ID across renames.
2. Choose New expense. Enter payment date, category, positive whole MMK, source of funds and payee. Enter the supplier reference when available. An active reference cannot repeat for the same payee. An optional JPG, PNG or WebP receipt of up to 3 MB is normalized, encrypted and committed in the same transaction.
3. Select the generated EXP number to view or print the voucher. Correct a posting by reversing it with a reason and recording a replacement. The original record and receipt remain available. A reversal credits the office on the Myanmar day of reversal, including when the original was in a previous month.
4. Reconcile Daily accounting. Transactions include expenses and reversals. Prior closed days cannot be backdated. A late entry on a day closed today requires re-closing with a note. Only enter business spending here. Driver transfers and passenger refunds already have their own records.

## Profit & loss

Reports → Monthly profit & loss opens the current month to date. Choose From and Through for earlier periods. Partial months only include days in the selected range.

- Income is the commission on completed trips by finish date (departure date for legacy rows without a finish date) plus retained cancellation fees from dated cancellation records. Changes to a trip's recorded collections can change its calculated commission.
- Net spending is posted expenses less reversals by posting date. Profit or loss equals office income less net spending. The category breakdown and monthly figures export together.
- Gross fares, passenger deposits, driver earnings, advances and settlement transfers are excluded from office income. A cash balance is not a profit figure.

## Deployment and checks

Startup creates the evgo_expenses table if absent. Categories use the existing workspace settings, receipts use evgo_files, and actions use the existing activity and retry records. Existing bookings and close snapshots need no import. The snapshot script includes all evgo_ tables. Keep the existing file key. Older releases cannot account for posted expenses, so avoid running daily closing on them after entering expenses.

Run npm test and python3 tests/expenses.py on the disposable MySQL test setup with Playwright, Chromium and openpyxl. EVGO_PREVIOUS_DIR can point to an installed Phase 3A/3B checkout to test the upgrade with pre-existing users and trips.
