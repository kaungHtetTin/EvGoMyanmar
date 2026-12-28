# EV GO · ဖိုင်တင်ခြင်းနှင့် Office စစ်ဆေးခြင်း

## စတင်အသုံးပြုရန်

1. [Hostinger လမ်းညွှန်](HOSTINGER.md) အတိုင်း HTTPS သုံးတဲ့ Node.js app နဲ့ MySQL ပြင်ဆင်ပါ။ လက်ရှိ database ရှိရင် app အဟောင်းကို ရပ်ပြီး database အပြည့်အစုံ backup ယူပါ။ အဟောင်းနဲ့ အသစ်ကို တစ်ချိန်တည်း မဖွင့်ပါနှင့်။
2. ကိုယ့်စက်မှာ ZIP ဖြည်ပြီး project folder ထဲကနေ `npm run file-key --silent` ကို ပထမဆုံးတစ်ကြိမ်သာ run ပါ။ ထွက်လာတဲ့ ၆၄ လုံး hex key ကို password manager မှာ လုံခြုံစွာသိမ်းပါ။ hPanel ရဲ့ Node.js Environment Variables မှာ `EVGO_FILE_KEY` အဖြစ် ထည့်ပါ။ စမ်းသပ်စက်နဲ့ လက်တွေ့သုံးစက်မှာ သီးခြား database နဲ့ သီးခြား key သုံးပါ။ ချိတ်ထားတဲ့ database တူရင် key လည်း တူရပါမယ်။
3. Deploy မှာ `npm ci --omit=dev --include=optional` သုံးပါ။ ပုံပြောင်းပေးတဲ့ sharp ရဲ့ Linux binary ကို hosting ပေါ်မှာ install လုပ်ပါ။ စက်ထဲက node_modules ကို တင်စရာမလိုပါ။ App start လုပ်ရင် လိုအပ်တဲ့ table တွေကို အလိုအလျောက် တည်ဆောက်ပါတယ်။
4. အရင် version မှာပါတဲ့ MySQL ပုံတွေနဲ့ ပြေစာတွေကို ပထမဆုံး start မှာ ပြောင်းပေးပါတယ်။ မဖတ်နိုင်တဲ့ပုံကြောင့် ရပ်ရင် backup အရင်စစ်ပြီး မူရင်းဖိုင်ကို ပြင်ဆင်ကာ key အတူတူနဲ့ ပြန်စပါ။ ပြောင်းပြီးသား screenshot တွေကို ထပ်မပြောင်းပါ။ Browser ထဲမှာသာ သိမ်းခဲ့တဲ့ Profile ပုံတွေကို ပြန်တင်ပါ။
5. Deploy ပြန်လုပ်တိုင်း EVGO_FILE_KEY ကို ဆက်ထားရပါမယ်။ Database backup ပြန်တင်ရင် အဲဒီ database ရဲ့ မူလ key ကို ပြန်သုံးပါ။ **Key ပျောက်ရင် ကုဒ်ဝှက်ထားတဲ့ပုံတွေ ပြန်ဖွင့်မရပါ။** Key နဲ့ database backup ကို ခွဲသိမ်းပါ။ Key ကို ZIP၊ Git၊ chat၊ log သို့မဟုတ် browser code မှာ မထည့်ပါနှင့်။ Backup ပြန်ယူတာကို သီးခြားစမ်းသပ်စက်မှာ အရင်စစ်ပါ။

## ဖိုင်တင်သူ

- Driver App → Files မှာ လိုင်စင်၊ NRC အရှေ့/အနောက်၊ Profile ပုံ ရွေးပြီး ပုံစစ်ပါ။ Upload for review နှိပ်ပါ။ ရုံးက ကားချိတ်ပြီး အတည်ပြုပြီးသား Driver က မိမိကားရဲ့ ပုံလည်း တင်နိုင်ပါတယ်။
- Passenger App → Profile သို့မဟုတ် Files မှာ Profile ပုံတင်နိုင်ပါတယ်။ Passenger NRC မလိုပါ။ ငွေလွှဲရင် လက်မှတ်ရဲ့ Make payment မှာ ပမာဏထည့်၊ Screenshot ရွေးပြီး Submit for verification နှိပ်ပါ။ ငွေပမာဏ အနည်းအများ စိတ်ကြိုက်ဖြစ်ပြီး ကျန်ငွေထက် မကျော်ရပါ။ Cash အတွက် ပုံမလိုပါ။
- ပုံတင်ပြီး Pending ဖြစ်ပါတယ်။ Office စစ်ပြီးရင် Files မှာ Verified၊ Re-upload သို့မဟုတ် Rejected နဲ့ မှတ်ချက်ကို တွေ့ရပါမယ်။ လိုင်စင် သို့မဟုတ် NRC အတည်ပြုပြီးသားကို ပြင်ရန် Office က အရင် Request re-upload လုပ်ပေးပါ။ အစားထိုးပြီးရင် ပုံအဟောင်းလင့်ခ် ပျက်ပါမယ်။ ပြေစာအဟောင်းကို ပြန်ပြင်လို့မရပါ။ လိုအပ်ရင် လက်မှတ်ထဲကနေ အသစ်တင်ပါ။

## Office

အပေါ်ဘားက **Files** ကို ဖွင့်ပါ။ နာမည်၊ ဖုန်း၊ ကားနံပါတ်၊ Booking နံပါတ်နဲ့ ရှာနိုင်ပါတယ်။ Pending ရွေးပြီး ဖိုင်ကို ဖွင့်ပါ။ Full size နဲ့ ချဲ့ကြည့်ပါ။ Verify နှိပ်နိုင်သလို မှတ်ချက်ရေးပြီး Reject သို့မဟုတ် Request re-upload ရွေးနိုင်ပါတယ်။ မှတ်ချက်ကို ဖိုင်ပိုင်ရှင်ပါ မြင်နိုင်ပါတယ်။ အရေးကြီးတဲ့ ကိုယ်ရေးအချက်အလက်တွေကို မှတ်ချက်ထဲ ထပ်မထည့်ပါနှင့်။

- Office → Drivers မှာ ယာဉ်မောင်းသစ်အတွက် လိုင်စင်နဲ့ NRC အရှေ့ကို အတည်ပြုပြီးမှ Approve driver နှိပ်ပါ။ အနောက်ဘက် တင်ထားရင် အဲဒါပါ စစ်ပေးရပါမယ်။ Profile ပုံနဲ့ ကားပုံက သီးခြားဖြစ်ပါတယ်။ လိုင်စင် သို့မဟုတ် NRC ကို Re-upload / Rejected ပြောင်းရင် ပြန်စစ်ပြီး Verified ဖြစ်တဲ့အထိ ခရီးစဉ်တွေ ခေတ္တရပ်ထားပါမယ်။ [Phase 1A လမ်းညွှန်](PHASE1A.md) ကို ကြည့်ပါ။
- Office → Payments သို့မဟုတ် Files → Open in Payments မှာ ပြေစာပုံ၊ ရက်စွဲ၊ ပမာဏနဲ့ လက်မှတ်ကိုကြည့်ပြီး ငွေလက်ခံအကောင့်စာရင်းနဲ့ တိုက်စစ်ပါ။ Verify payment နှိပ်မှ လက်ကျန်ငွေ လျော့ပါမယ်။ ဘဏ်ကို အလိုအလျောက် စစ်ပေးခြင်း မပါပါ။ Booking အတည်ပြုတာနဲ့ ငွေပေးချေတာ သီးခြားဖြစ်ပါတယ်။
- Super Admin က Staff → Roles မှာ ကြည့်ခွင့်နဲ့ စစ်ဆေးခွင့် နှစ်ခုလုံး ရွေးပါ။ ကြည့်ခွင့်ပေးရင် အဲဒီအမျိုးအစားရဲ့ ပုံအပြည့်ကို မြင်နိုင်ပါတယ်။

| ဖိုင် | ကြည့်ရန် Screen | စစ်ဆေးရန် Action |
|---|---|---|
| လိုင်စင်၊ NRC၊ Driver ပုံ | Drivers | Manage drivers |
| ကားပုံ | Vehicles | Manage vehicles |
| Passenger ပုံ | Passengers | Manage users |
| ငွေလွှဲပြေစာ | Payments | Verify transfers |

## Storage and limits

- JPG, PNG and WebP photos up to 3,000,000 bytes each, 25 megapixels and 12,000 pixels per side. Convert HEIC or PDF first. The server checks the file signature, decodes, rotates, strips EXIF and stores a resized WebP copy. The longest edge is at most 768 pixels for portraits, 1,600 for vehicles and 2,304 for documents and payment proofs. Original bytes, original metadata and filenames are discarded. Keep originals separately if required for compliance.
- MySQL InnoDB stores AES-256-GCM encrypted image bytes in evgo_files. A unique random nonce and authenticated file ID, category and owner protect each image. evgo_file_key holds a fingerprint. File metadata, review notes and existing form fields such as typed licence and NRC numbers remain regular database records. Restrict database, hosting and backup access. Older backups can retain original images. Set retention and deletion policies before collecting real documents. There is no automatic retention deadline or external virus scanner.
- Server-side sessions, ownership and staff permissions protect each image request. Tracking URLs grant no file access. A replacement removes the active image, while a new payment attempt creates a separate record. The host can still read data in the running application. Authorized viewers may save copies.
- For shared hosting, allow a 4.1 MB JSON request per image and up to 16.5 MB for the combined Office driver form. If a proxy rejects the combined form, create the driver without photos and use Files one at a time. Check MySQL max_allowed_packet (at least 4 MiB), database quota and backup limits. Monitor database growth and restore time. Nothing depends on a writable public directory, a second service or a scheduled job.
- One image is processed at a time per Node process. Retry if another upload is processing. Upload attempts per account per 15 minutes are limited to 30 for passengers and drivers, 120 for staff. Review actions and cash collection are independent.
