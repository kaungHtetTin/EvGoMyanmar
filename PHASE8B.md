# EV GO · Phase 8B

## Runtime

Hostinger can end an idle Node worker after 300 seconds without a request. A later request wakes a new worker. Count repeated failed startups, crashes or API 5xx responses separately from idle exits and normal stops. A single failed probe needs two retries. Check both /healthz and /readyz for HTTP 200 and JSON ok true. Inspect the past hour of runtime events privately. Avoid including raw logs, account details or payloads in alerts.

SIGINT and SIGTERM stop new connections. In-flight HTTP requests get up to 30 seconds before forced disconnection. EVGO_DRAIN and EVGO_STOP mark an orderly shutdown. The host can still kill a worker without sending these signals. Verify the current payment or booking before retrying an interrupted operation.

## Office

Updated clients opt in with X-EVGO-Pages. Keep legacy snapshots available for already open tabs. Reports use a role-filtered snapshot for totals across the entire selection and return 20 rows per section. Export permission allows 500 rows per section per request. A changed revision invalidates the export. Refresh and retry the whole export. Server totals still scan the selected data, so large exports can consume CPU. The review queue filters in SQL and orders by creation time and file ID. Open a voucher to fetch its details. An additive index is installed on first start.

## Rehearsal

Use disposable local MySQL databases and synthetic data only. Run npm test, python3 tests/phase8b.py, python3 tests/mixed_load.py and TEST_SIZE=10000 python3 tests/scale.py. The load test simulates 30 clients sharing three accounts over 60 seconds with 2,000 extra bookings and one full trip including payment and settlement. The scale test measures warm unchanged polls and a booking separately. Neither measures the shared host's capacity.

Run EVGO_PREVIOUS_DIR=/private/previous python3 tests/operations.py with the previous release and its dependencies. This verifies application backup recovery into an empty database and rollback compatibility. A provider snapshot still needs its own restore rehearsal. Never target production for a drill. Verify domain, database, timestamp and approval before an in-place staging restore.

## Release

Follow [the Hostinger runbook](PHASE8.md). Phase 8B's rollback point is dcad7fe. Check nonempty file and database snapshots before release. Verify the exact Git archive on isolated staging and sign in with all three test roles. On production compare the deployed scripts, probe health and verify anonymous access is denied on the protected APIs. Keep the same environment and file encryption key. For automatic deployments, connect the repository in hPanel, select main and verify the deployed revision against GitHub.
