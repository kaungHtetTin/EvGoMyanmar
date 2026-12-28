# EV GO operations

## Check the service

GET /healthz returns 200 and {"ok":true} after a database revision check. Checks share a pending query
and successes are reused for two seconds. A failed or slow check returns 503. Keep this route out of
CDN caches. Probe every five minutes with curl -fsS --max-time 12 https://evgomyanmar.com/healthz.
An on-host probe shares the host's failure domain. Use an independent uptime provider for off-site paging.

Office → profile menu → System health is for Super Admin only. Refresh for new readings. The counters,
RSS, CPU time and p95 (last 512 completed API requests) are per Node worker and reset on restart.
Queued requests count waits for a MySQL connection, not the current queue length. Database MB is an
estimate for EV GO tables. Check hPanel resource charts for the whole hosting plan. Review Node runtime
logs for evgo.api on 5xx or requests over 2 s. Check the database connection limit before raising the
per-worker pool. Review sustained 429s, timeouts or slow requests before increasing traffic.

## Account recovery

In User accounts, verify the person in office or call the existing registered number and cross-check
records. A phone number or email alone does not establish identity. Use in-person verification when in
doubt. Select the method and deliver a unique temporary password privately. A reset revokes sessions.
Temporary sign-ins expire after 24 hours, including a one-time grace period for pre-upgrade temporary
accounts. No OTP. After expiry repeat the verified reset. Do not put passwords or ID images in audit notes.

For loss of the first Super Admin only, authenticate to the hosting account independently. In a private
terminal with the app's DB environment, run the following Bash commands. This will not enable a disabled
owner. A successful recovery is logged, revokes sessions and requires rotation on login.

    read -rs -p 'New temporary password: ' temp
    printf '%s' "$temp" | node scripts/recover-admin.cjs --confirm-owner
    unset temp

## File retention

Reject or request replacement of unusable IDs. Review rejected licence and NRC images after 90 days
and verified or rejected transfer proofs after 2,557 days (about seven years). These are initial review
windows, subject to office policy and local legal requirements. Retain verified driver records while in use.
Review active records at offboarding and replace outdated documents. No automatic deletion. Check for
disputes, open refunds and legal holds. Obtain a recorded office decision before removing any image.

    node scripts/retention.cjs review
    node scripts/retention.cjs redact FILE_UUID REVIEW-TICKET --approved-no-hold

The first command lists up to 100 candidates. The second permanently clears one eligible image and
review note, records the decision and keeps status and duplicate-payment claims. Rejected IDs continue
to block approval. Payment image removal requires a closed trip. Keep backups restricted. After restore
apply any subsequent retention decisions before returning service to users.

## Backup and restore

Use Hostinger account backups before deployment. Verify a database snapshot exists for the intended
website and keep the original EVGO_FILE_KEY separately in a protected password manager. Hostinger
environment values may be masked. Never rotate the file key as a restore step.

Optional independent encrypted copies require a trusted Unix host with Bash, MySQL 8 clients, GnuPG 2.2+
and direct DB access. Use a private directory outside the web root, a separate random EVGO_BACKUP_SECRET
of at least 24 characters and the DB environment variables. Keep the backup passphrase separate from
the database and EVGO_FILE_KEY. Protect the process environment. Avoid schema changes during a snapshot.

    scripts/snapshot.sh backup /private/evgo-release.gpg

Set DB_NAME and credentials to a new, isolated empty database with no public app attached. Only use
trusted snapshots. Never point a rehearsal at the live database.

    scripts/snapshot.sh restore /private/evgo-release.gpg --empty-target="$DB_NAME"

The tool checks the encrypted file, refuses nonempty targets and clears restored sessions, push
subscriptions via foreign keys, GPS fixes and temporary access. It requires a Phase 1B snapshot.
Discard any partially restored database on failure. For Hostinger native snapshots use a separate
empty recovery database and invalidate sessions there too. With push and public tracking off, verify
file decryption, counts and recent bookings. Reconcile payments, cash, refunds, settlements, account
changes and any writes since the snapshot. Reissue affected tracking links before reopening access.

## Release and rollback

Use Node 24, npm, server.js, no build step. Keep secrets in hPanel. For Git deployments authorize the
Hostinger GitHub App for this repository and select main in Node.js deployments. Confirm the build
source and the deployed commit in hPanel. An archive deployment does not enable Git auto-deploy.

Before each release record the current known-good SHA, preserve a database snapshot and verify the
app archive. For a code rollback pause writes, stop automatic deployment of the bad revision, and
redeploy the signed-off previous source archive with the same environment. Generate an archive using
git archive --format=zip -o /private/rollback.zip APPROVED_SHA. Do not roll back the database for an
app-only change. Phase 1B adds a table and remains readable by e54ab90. The old code does not enforce
temporary password deadlines, so restrict access during an emergency downgrade and roll forward promptly.
Check /healthz on the new release, login, /office/, /driver/, /passenger/ and stored test images.

## Local verification

Use a disposable MySQL 8 server with DB_SOCKET and DB_USER and permission to create test schemas.
Run npm test and python3 tests/operations.py with the MySQL 8 clients, GnuPG, Chromium and Python
Playwright installed. Set EVGO_PREVIOUS_DIR to a prepared previous release with dependencies for the
backward and forward startup check. Operations tests use fictional data only.
