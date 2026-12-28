See [SCHEDULING.md](SCHEDULING.md) for Myanmar time, booking cutoffs, overlapping trips and concurrent seat requests.

See [FINANCE.md](FINANCE.md) for transfer verification, driver payouts, settlement, refunds and upgrade checks.

# EV GO · Connected apps

Follow [HOSTINGER.md](HOSTINGER.md) for startup and [ACCOUNTS.md](ACCOUNTS.md) for sign-in. Set EVGO_SEED=clean on an empty MySQL database. See [TICKETS-SOS.md](TICKETS-SOS.md) to configure contacts, response permissions and printed documents. Individual sign-ins are required.

The launcher links to /passenger/, /office/ and /driver/. Each app has an All apps link. You can keep the apps open in separate tabs or browsers using the same server. They check the server for changes every 3.5 seconds in visible tabs and on window focus. Open forms may defer a refresh to preserve typing. Close an open form to see deferred updates.

## Try a round trip through all three roles

1. Sign in at /office/ as Super Admin. Register a driver, verify the documents, assign the car and publish a trip. Create a Passenger account with a phone, choose that departure, select seats, enter details for each passenger and submit.
2. In Office → Bookings open the new BK number and accept. You can accept before any payment. The passenger sees the confirmation and the assigned driver receives the passenger list. For an office phone booking, explicitly confirm the buyer when linking their account.
3. In Passenger → Make payment, choose cash or any positive amount up to the balance for a transfer. Attach a payment screenshot for transfers. Office → Payments reviews the slip. Approved transfers reduce the outstanding amount seat by seat. Pending slips must be reviewed before collecting cash for that booking.
4. Open the assigned Driver account. Start pickup, mark Arrived, then Picked up for each passenger. Enter the actual cash received and confirm once. Office staff can correct it with a reason. After all stops, start the trip, confirm drop-offs and complete the trip. The app permits a remaining balance if the driver explicitly confirms it.
5. In Office open the completed trip, choose View settlement, check the amount and mark as settled. A batch may contain several completed trips from one driver. Driver → Earnings shows the updated status. Reopen from Office for a correction. The passenger can view their receipt and rate the trip.
6. To try driver submission, sign in to Driver and use New trip. In Office → Trips review and publish it. For a new driver, use Office → Drivers to approve and assign a vehicle first. Use today or a future date. Demo trips are dated on first launch. When those dates pass, publish a new trip.

## Live driver location

1. After the office confirms a booking, open the assigned Driver app on a phone in a full browser tab over HTTPS. Turn on location services, tap **Start pickup → Start & share location**, and allow precise location. On a development computer, localhost also works. Plain HTTP on a local network IP typically blocks location.
2. Keep Driver in the foreground with the screen awake. Mobile browsers may suspend tracking when locked, backgrounded or closed. GPS accuracy depends on the device, signal, OS and permissions. The browser chooses the positioning source. If denied, enable browser and site location permissions, then tap **Retry GPS**. Use **Pause GPS** to stop and **Share GPS** to resume. When safe, have a second person check the other screens.
3. In Passenger, open the booking or **Track ride**. In Office, select **Live map** and choose the active trip. Drag to inspect the area or tap **Recenter** to follow. The marker includes the measurement age and an accuracy circle. This feature replaces the driver position only. Pickup and drop-off pins in the booking form remain illustrative.
4. From Passenger or Office booking details choose **Share tracking link** and the rider. Send or copy the full link, including the fragment after the # sign. Each seat has a separate link. It opens in a browser without EV GO sign-in. It shows the scheduled route and vehicle, then the live map after pickup begins. A link holder can forward it, so share privately. No rider list, phone, address, payment details or driver contact are returned by the guest endpoint.
5. Each rider's access ends on drop-off, no-show, cancellation or trip completion. Editing a confirmed booking replaces its links. Share the new link if needed. Links from the previous simulated viewer are disabled.

Driver uses the browser Geolocation API with high accuracy requested. Movement uploads are limited to one every three seconds. A stationary device requests another measurement about every 16 seconds. Viewers check every 3 seconds. A fix older than 30 seconds is labeled last known and disappears after 90 seconds. Reconnect after a network failure may take a few seconds. No artificial vehicle movement is generated. MySQL retains just the latest fix per trip in a separate table. Refreshing Driver can resume the current tab session. No cron service is needed.

The map uses bundled Leaflet 1.9.4 and OpenStreetMap standard tiles. Viewing a map sends tile area and network information to the tile service. Keep the attribution and review https://operations.osmfoundation.org/policies/tiles/ before using it at scale. If tiles fail, the latest coordinates and Open map link are still available.

## Sharing outside a private preview

The Cloud preview remains private. On a reachable HTTPS host, see the EVGO_PUBLIC_TRACKING setting in [HOSTINGER.md](HOSTINGER.md). It enables only guest routes on the existing app port. Keep the full workspace password protected.

## Import an earlier EV GO test database

Use a trusted local machine with Node 22.13+ and a read-only copy of the old database. Stop writes to the old instance first. Prepare an empty MySQL destination, export its DB_* variables and a permanent EVGO_FILE_KEY (see [FILES.md](FILES.md)), and run `npm run db:import -- /path/to/evgo.sqlite`. This refuses an initialized destination, clears location sessions and rotates tracking links. Verify records before switching. For shared hosting without remote MySQL access, import locally into a fresh MySQL database and transfer its SQL export to a new empty database via phpMyAdmin. Keep both backups private.

## Storage and scope

- One MySQL database stores the versioned shared workspace. The server checks the revision before each write. New bookings recheck the current seats, departure and fare under the database lock. SOS commands validate the current sender and issue state under the same lock. Other stale writes return HTTP 409. Review the refreshed information before retrying. Successful operations commit atomically, including multi-seat bookings and group settlement. The database persists across restarts. Historical local-only bookings from the standalone prototypes are not imported.
- The initial commission is 10%, with a per-driver override. Trips retain their rate. Commission is rounded to whole kyat on confirmed receipts including parcel fees, excluding canceled riders and uncollected balances. Office receipts minus commission is the amount payable to the driver. A negative result means the driver owes the office. Payout requests and settlement confirmations are manual records. No funds move.
- A clean installation excludes demo history. Use fictional data for testing. Sign-in, user management and role permissions are backed by MySQL. Follow [FILES.md](FILES.md) for encrypted image uploads and Office review. See [NOTIFICATIONS.md](NOTIFICATIONS.md) for the shared inbox and optional Web Push. Bank checks are manual. Call links open the device dialer.
- The apps need the Node server. Inter, Noto Sans Myanmar and Lucide licenses are included with the assets.

## Checks

Run `npm test` for tracking rules. For the Python integration tests use a disposable **local** MySQL instance with a development account that can create and remove temporary test databases. Export DB_USER, DB_PASSWORD and optionally DB_PORT or DB_SOCKET. The tests connect locally, create randomly named test schemas and clean up only those schemas. Do not use hosting credentials. Browser tests need Python Playwright and Chromium on PATH.

- `python tests/api.py` covers simultaneous booking, role restrictions, cash locking, settlement, restart and reopening on port 3102.
- `python tests/storage.py` checks two server instances, Burmese names, screenshot retrieval and GPS across a restart on ports 3111 and 3112.
- `python tests/flow.py` checks booking, partial transfer, cash collection, driver approval, office phone booking and settlement on port 3101.
- `python tests/gps.py` checks simulated coordinates, permission revocation, retry, pause, drop-off and anonymous guest access on the same app port 3104.

- `python tests/auth.py` checks credentials, protected roles and session revocation in an isolated test schema.
- `python tests/auth_ui.py` exercises clean installation, mobile login, new roles, staff onboarding and deactivation with Chromium.

- `python tests/files.py` checks image validation, encryption, owner and staff permissions, driver approval, screenshots and key errors on port 3118.
- `python tests/files_ui.py` checks the file picker, Office review, replacement and persistence in Chromium on port 3119.
- `python tests/file_migration.py` checks upgrading existing MySQL attachments and importing SQLite images.

- python3 tests/tickets_ui.py checks live documents, ticket and receipt codes, PDF, calls, GPS consent, staff roles and SOS on port 3147.
