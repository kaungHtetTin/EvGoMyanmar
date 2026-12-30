# EV GO · MySQL and Hostinger shared hosting

[Phase 8B · Production stability and Office pagination](PHASE8B.md)

[Phase 8 · Hostinger performance, monitoring and rollback](PHASE8.md)

[Phase 1A · ယာဉ်မောင်း၊ စစ်ဆေးဆဲငွေလွှဲနှင့် အရေးပေါ်ခရီးစဉ်](PHASE1A.md)

[ငွေစာရင်း အဆင့်မြှင့်မည့်အခါ စစ်ရန်](FINANCE.md)

[ခရီးစဉ်အချိန်နှင့် ထိုင်ခုံစနစ် အဆင့်မြှင့်နည်း](SCHEDULING.md)

[လက်မှတ်၊ ပြေစာ၊ ဖုန်းနှင့် SOS စစ်ရန်](TICKETS-SOS.md)

## hPanel မှာ တင်ရန်

1. Managed Node.js လက်ခံတဲ့ Hostinger plan မှာ HTTPS ပါတဲ့ သီးခြား subdomain သုံးပါ။ Node.js app အဖြစ် ZIP တင်ပါ။ Static site အဖြစ် public_html ထဲ မဖြည်ပါနှင့်။
2. MySQL database အသစ် ဖန်တီးပါ။ hPanel မှာပြထားတဲ့ prefix အပါအဝင် DB_NAME နဲ့ DB_USER အပြည့်အစုံ သုံးပါ။ အရင် EV GO MySQL version ကို ပြောင်းတင်ရင် လက်ရှိ database ကို backup လုပ်ပြီးမှ အဲဒီ database ကိုပဲ ချိတ်ပါ။
3. [ဖိုင်သိမ်းဆည်းနည်း](FILES.md) အတိုင်း EVGO_FILE_KEY ကို တစ်ကြိမ်ဖန်တီးပြီး backup ထားပါ။ အောက်က environment variables တွေကို hPanel မှာ သတ်မှတ်ပါ။ ပထမဆုံး Super Admin အတွက် ကိုယ့် Email၊ ဖုန်းနဲ့ စကားဝှက် သတ်မှတ်ပါ။ Preview အကောင့်တွေကို ဒီမှာ မသုံးပါနှင့်။
4. Deploy ပြီးရင် startup log မှာ EV GO ready ကို စစ်ပါ။ /office/ မှာ ကိုယ်သတ်မှတ်ထားတဲ့ Email သို့မဟုတ် Phone နဲ့ ဝင်ပါ။ အောင်မြင်ရင် EVGO_ADMIN_* နဲ့ EVGO_SEED ကို hPanel မှာ ဖြုတ်ပြီး app ကို restart လုပ်ပါ။ EVGO_FILE_KEY နဲ့ Database ချိတ်ဆက်တဲ့ variable တွေ ဆက်ထားပါ။ အရင်က ဖွင့်ထားပြီးသား Admin ရဲ့ စကားဝှက်ကို environment variable ပြောင်းရုံနဲ့ ပြန်ပြောင်းလို့မရပါ။
5. [Account guide](ACCOUNTS.md) မှာ ဝန်ထမ်း၊ ယာဉ်မောင်းနဲ့ ခရီးသည်အကောင့်များ စီမံပုံ ဖတ်နိုင်ပါတယ်။

| Setting | Value |
|---|---|
| Runtime | Node.js 22.13+ or 24, tested on 24 |
| App type | Node.js server / Other |
| App root | Folder containing package.json |
| Installation | npm ci --omit=dev --include=optional |
| Build command / output directory | Leave empty |
| Entry file | server.js |
| Start command | npm start |
| Port | Use the host-provided PORT |
| Health check | GET /connect/ |
| NODE_ENV | production, requires HTTPS for session cookies |
| DB_HOST / DB_PORT | 127.0.0.1 / 3306 for an account with local MySQL |
| DB_NAME, DB_USER, DB_PASSWORD | Private hPanel database credentials |
| DB_POOL_SIZE | Defaults to 3 per process |
| EVGO_FILE_KEY | Required permanent secret. Generate once locally with `npm run file-key --silent` and back it up separately |
| EVGO_ADMIN_EMAIL | Required for the first Super Admin login |
| EVGO_ADMIN_PHONE | Optional phone login. Set this for both login options |
| EVGO_ADMIN_NAME | Office administrator name |
| EVGO_ADMIN_PASSWORD | Required on first start. Use a long random unique password stored in a password manager |
| EVGO_SEED | clean for a new installation. Demo fixtures are restricted to automated tests. Existing initialized workspaces are preserved |
| EVGO_PUBLIC_TRACKING | 0 for private use. Set 1 to let holders of a valid tracking link view their ride without signing in |

The old EVGO_PREVIEW_PASSWORD gate is retired. Individual accounts protect the APIs. Forward Cookie, Set-Cookie, Content-Type and X-EVGO-* headers and disable caching for HTML and API requests. Use HTTPS redirects. No second port, daemon or persistent background worker is required.

The application needs CREATE, REFERENCES, SELECT, INSERT, UPDATE and DELETE on its own database. The startup script adds account, session rate-limit and encrypted image tables to the existing schema. The first administrator links to staff record 1. No credentials are supplied for imported staff or drivers. Existing passenger bookings are kept in Office and remain unclaimed until the office verifies the account. See [CONNECTED.md](CONNECTED.md) for optional import from earlier SQLite builds.

For a local installation, create a private .env following .env.example, set NODE_ENV=development and HOST=127.0.0.1 for HTTP on localhost, then run npm ci --include=optional and node --env-file=.env server.js. Keep .env, credentials, private backups and test data out of source control.

## Notifications

[Notification လမ်းညွှန်](NOTIFICATIONS.md) အတိုင်း Browser alerts ကို ဖွင့်နိုင်ပါတယ်။ In-app Inbox က မူလ database နဲ့ အလုပ်လုပ်ပါတယ်။ Web Push အတွက် EVGO_PUSH_PUBLIC၊ EVGO_PUSH_PRIVATE၊ EVGO_PUSH_CONTACT သုံးခုနဲ့ outbound HTTPS လိုပါတယ်။ Serve /push-worker.js from the domain root with a JavaScript content type. Exclude API, HTML, service worker and manifest routes from CDN caching.

## Before a public launch

- Pilot with trusted testers first. Document and payment review are manual. Test encrypted storage and restoration with fictional photos before using sensitive information. Configure Office support and emergency numbers, verify the receiving account and assign an SOS responder before real operations.
- Email and phone ownership are unverified. Do not treat either as proof of identity. Establish an office verification procedure for driver approval, account linking and password resets. Protect Super Admin credentials and arrange offline recovery with the host administrator.
- Test with the actual hosting limits and phones. Confirm the guest link works in a separate browser and expires at drop-off. Verify session cookies, MySQL backups and restores, upload controls, capacity and privacy obligations. Each worker caches a workspace revision, and ordinary writes still compare the full workspace. Use scoped SQL queries and pagination before scaling to larger histories.
- MySQL stores only the latest driver fix per trip. Fixes older than 90 seconds are hidden and periodically deleted by incoming requests. An expired row can remain while idle. Database backups may retain historic values. Restrict access and define retention.

[Phase 1B operations and recovery](PHASE1B.md)
