# EV GO · အကောင့် စီမံခန့်ခွဲနည်း

## Login

- /connect/ မှာ Passenger၊ Driver၊ Office ကို ရွေးပါ။ ဖုန်းနံပါတ် သို့မဟုတ် Email တစ်ခုနဲ့ စကားဝှက်ကို ထည့်ပါ။ OTP မသုံးပါ။ စကားဝှက်က ၁၀ လုံးမှ ၁၂၈ လုံးအထိ ဖြစ်ရပါမယ်။
- Passenger နဲ့ Driver ကိုယ်တိုင် Create account လုပ်နိုင်ပါတယ်။ Passenger အတွက် ဖုန်း သို့မဟုတ် Email တစ်ခုနဲ့ အကောင့်ဖွင့်နိုင်ပါတယ်။ လက်မှတ်မဝယ်ခင် Phone ထည့်ပါ။ Driver က ဖုန်းနံပါတ်နဲ့ စာရင်းသွင်းပြီး Email ပါ ထည့်ထားရင် နှစ်မျိုးလုံးနဲ့ ဝင်နိုင်ပါတယ်။
- တူညီတဲ့ဖုန်း သို့မဟုတ် Email ကို မတူညီတဲ့ App တွေမှာ သီးခြားအကောင့်အဖြစ် သုံးနိုင်ပါတယ်။ App တစ်ခုထဲမှာတော့ ထပ်သုံးလို့မရပါ။ မြန်မာမိုဘိုင်း +959 နဲ့ 09 ကို တူညီတဲ့နံပါတ်အဖြစ် စစ်ပါတယ်။ Email ရဲ့ စာလုံးအကြီးအသေး မခွဲပါ။
- Driver အသစ်ရဲ့ အခြေအနေက Pending ဖြစ်ပါတယ်။ [Files](FILES.md) မှာ လိုင်စင်နဲ့ NRC ကို စစ်ဆေးပြီး Office → Drivers မှာ အတည်ပြုပြီး ကားချိတ်ပေးမှ ခရီးစဉ်ကို စီမံနိုင်ပါတယ်။ ရုံးက ဖွင့်ပေးပြီးသား Driver အတွက် ထပ်မံ Sign up လုပ်ရန် မလိုပါ။

## Super Admin

1. Office → Staff မှာ New role နှိပ်ပါ။ Screens မှာ မြင်ခွင့်ရှိမယ့် စာမျက်နှာတွေ ရွေးပါ။ Actions မှာ လုပ်ဆောင်ခွင့် သီးခြားရွေးပါ။ ဥပမာ booking တင်နိုင်ပြီး ငွေလွှဲအတည်မပြုနိုင်တဲ့ ဝန်ထမ်းအတွက် Bookings နဲ့ Manage bookings ရွေးပါ။ Payments နဲ့ Verify transfers မရွေးပါနှင့်။
2. Add staff မှာ အမည်၊ Email သို့မဟုတ် ဖုန်း၊ Role နဲ့ Active ကို သတ်မှတ်ပါ။
3. Office → Staff → User accounts သို့မဟုတ် ညာဘက်အပေါ် Account → User accounts ကို ဖွင့်ပါ။ Without login ထဲက ဝန်ထမ်း သို့မဟုတ် Driver ကို ရှာပြီး Create login လုပ်ပါ။ ယာယီစကားဝှက်ကို သက်ဆိုင်သူထံ လုံခြုံစွာ ပေးပါ။ ပထမဆုံးဝင်တဲ့အခါ Current password မှာ ယာယီစကားဝှက်ကို ထည့်ပြီး စကားဝှက်အသစ် သတ်မှတ်ရပါမယ်။
4. အကောင့်တစ်ခုချင်းစီကို ရှာဖွေပြီး Disable / Enable လုပ်နိုင်ပါတယ်။ Reset password မလုပ်မီ လူမှန်ကြောင်း ရုံးက စစ်ဆေးပါ။ Reset လုပ်ရင် အရင် session တွေ ပိတ်ပြီး စကားဝှက်အသစ် ပြောင်းဖို့ လိုပါမယ်။ Super Admin ကိုယ်တိုင်အတွက် အပေါ်ဘားက Password ကို သုံးပါ။
5. Staff Edit မှာ Role ပြောင်းနိုင်ပါတယ်။ Role permission ပြင်လျှင် server က နောက် request မှစပြီး ပြန်စစ်ပါတယ်။ Staff role ပြောင်းခြင်း၊ account ပိတ်ခြင်းနဲ့ စကားဝှက်ပြောင်းခြင်းတွေက အရင် session တွေကို ပိတ်ပေးပါတယ်။
6. Office က ဖုန်းနဲ့ လက်မှတ်တင်ပေးလျှင် ဝယ်သူကို အတည်ပြုပြီးမှ “I verified this buyer” ကို ရွေးပါ။ ခရီးသည်အကောင့်မရှိသေးလည်း အဲဒီအကွက်ကို မရွေးဘဲ Booking တင်နိုင်ပါတယ်။ ဖုန်းနံပါတ်တူရုံနဲ့ အရင်လက်မှတ်တွေကို Account အသစ်မှာ ပြသမပေးပါ။

## Access model

Passwords are salted and hashed with scrypt. MySQL stores session token digests. Each app uses a separate HttpOnly cookie with a 12-hour lifetime, SameSite=Lax and Secure in production. Sign out separately from each app on shared devices. Repeated login failures are throttled for 15 minutes. There is no OTP, automatic email reset or SMS service.

The Super Admin alone edits role definitions, creates login credentials, disables user accounts and resets passwords. A staff member with Staff and Manage staff can maintain staff records within their own permissions. They cannot assign themselves new rights or grant access they lack. Operational screens may include related data needed to do the work. For example, booking staff see trip, driver and seat information. Driver documents, payment proof downloads, account administration and live GPS have separate server checks.

A login identifies an EV GO account. Unverified contact details do not establish real-world identity. Keep all temporary passwords private and replace them during first login.
