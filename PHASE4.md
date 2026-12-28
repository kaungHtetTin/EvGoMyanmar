# Phase 4 — Booking and trip operations

## Dispatch

- In Office, open Trips → Calendar. Select a date to see departures, confirmed and pending seats, seats available for sale and confirmed occupancy. The calendar includes proposals. Seat totals cover scheduled, active and completed trips. Only bookable departures contribute to open seats.
- Choose a departure and use Duplicate to reuse its route and fares. Check the proposed date before saving. For a series, choose the number of departures including the first (up to 31) and the interval in days. Dates use Myanmar time. Each departure is independent after publication. A scheduling conflict rejects the batch.
- Driver proposals require Office approval per departure. Changing an existing departure time records both times on each active booking.
- Office staff with Trips and Bookings access and the assigned driver can open the passenger manifest. Choose Seats, Pickups or Drop-offs, then Print / Save PDF. Office printing requires Export. Reopen the list after updates. The list contains private addresses and phone numbers. Keep printed copies with authorized staff.

## Bookings

- Bookings → Phone history matches the buyer or an individual rider by full phone number. Review the name, phone, stops and map pins when reusing details. Book again in Office or Passenger creates a fresh request with current prices. Review the departure and seats and add any parcels or new promo before submission.
- In Office, edit the booking and choose a date and departure or another open trip. Select a free seat to replace an existing seat. Select an assigned seat to swap two riders in the same booking. Check the fare difference and confirm. Share updated tracking links with riders after editing a confirmed booking.
- Review pending transfers before editing. Transfers between departures require a scheduled booking without cash or cancelled seats. Existing verified payments are allocated to active fares before calculating outstanding amounts. A higher fare leaves a balance. Unchanged promo codes retain the previously applied discount up to the new fare.
- Excess prepayment requires Payments and Refund access. Pay the customer separately and record each payment under Manual refunds using the booking reference ending in DIFF. Each reference must be unique. Only recorded refunds reduce the office cashbook. Clear outstanding fare refunds before changing seats or fares again.
- Booking changes show old and new dates, seat assignments and fare differences. Passenger views omit internal staff and refund references.

## Verification

Run `npm test` and `python3 tests/phase4.py` in the disposable integration environment described by the other test suites. The latter needs MySQL, Chromium and Playwright. It exercises the three signed-in roles and verifies persistence after app restart. Never run integration fixtures against the production database.
