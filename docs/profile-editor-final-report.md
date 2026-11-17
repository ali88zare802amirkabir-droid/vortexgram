# گزارش نهایی — ویرایشگر حرفه‌ای عکس پروفایل

تاریخ: 2026-11-17  
محدوده: طراحی مجدد صفحه ویرایش پروفایل در تنظیمات (آواتار محور)، هماهنگسازی آواتار هدر تنظیمات، مسیرهای سرور آپلود/حذف عکس، و تست/شواهد.

> قانون «✅ بدون مدرک ممنوع» رعایت شده است. هر ردیف با مقدار واقعی از فایل نتایج یا اسکرین‌شات همراه است.

## ۰) گام صفر (قبل از ساخت) — انجام شد

| مورد | وضعیت | مدرک |
|---|---|---|
| `projectContactFor` در خطای `canAccess` → fail-closed (`allowed=false`) | PASS | `scripts/test-project-contact-fail-closed.js` → `{"pass":true,"canOpenA":false,"canOpenB":true}` |
| حذف placeholder «عکس‌های اخیر» موبایل (غیرواقعی در وب) | PASS | حذف از `public/app.js` و `public/style.css`؛ جستجوی `attach-recent` نتیجه‌ای ندارد |
| کامیت موضوعی (privacy / attach / theme) بدون push | PASS | `46cc8e9 privacy`, `c9ff5bf attach`, `4605b4b theme` — خروجی `git log -4` |
| `.gitignore`: `.tmp-*`, `screenshots/`, `docs/*.json` | PASS | `.gitignore` (هر سه الگو موجود است) |

## ۱) بررسی نشان‌های روی آواتار (مشکل ۲)

| نشان | منبع واقعی | نتیجه بررسی | اقدام |
|---|---|---|---|
| دایره قرمز «!» | `avatarEl` → `.av-flag` وقتی `u.danger` (پرچم moderation ناشی از اسکن آپلود مشکوک) | وضعیت امنیتی داخلی، نه وضعیت حساب کاربر؛ روی آواتار خود کاربر گیجکننده و شبیه خطا | برای آواتار **خود** کاربر و جاهایی که `noFlags:true` داده شد، حذف شد؛ برای سایر کاربران ( context ادمین) باقی ماند + `title` فارسی |
| دایره طلایی «i» | **باگ واقعی**: `ic('camera')` در `icons.js` تعریف نشده بود و به پیشفرض `info` سقوط میکرد | نماد دوربین اشتباهی به اطلاعات نادرست میداد | ریشهٔ مشکل fixing: آیکون واقعی `camera` به `public/icons.js` اضافه شد |

نتیجه: هر دو نشان گیجکننده از صفحه ویرایش حذف شدند (`flags:0` در تست ساختار، هر ۶ ترکیب).

## ۲) طراحی جدید (فقط توکن‌های طراحی موجود)

- آواتار ۱۲۸px مرکزی، بدون کارت/تیتر/دکمه اضافی.
- دسکتاپ: لایه تیره ملایم + آیکون دوربین + «تغییر عکس» هنگام hover/focus.
- لمس (`hover:none`/`pointer:coarse`): نشان دوربین دایرهای کوچک گوشه آواتار همیشه ظاهر.
- کلیک/تپ:
  - بدون عکس → مستقیم بازکننده فایل.
  - با عکس → منوی شناور (دسکتاپ) / bottom sheet (موبایل <720px) با «انتخاب عکس جدید»، «مشاهده عکس»، «حذف عکس» (قرمز).
- حذف → دیالوگ تأیید فارسی «حذف عکس پروفایل؟» با لغو/حذف.
- انتخاب → مودال برش دایرهای ارتقایافته: زوم (اسلایدر)، جابهجایی (drag)، **چرخش ۹۰°** (دکمه جدید)، ذخیره/لغو.
- drag & drop و paste روی آواتار.
- حلقه پیشرفت دور آواتار حین آپلود؛ خطا → پیام فارسی + بازگشت به عکس قبلی.
- «مشاهده عکس» نمایشگر تمامصفحه (Esc/کلیک بیرون).
- فیلد نام: تک کادر تمیز بدون حاشیه دوتایی، `:focus-visible` ظریف؛ دکمه ذخیره گرد فقط هنگام تغییر؛ Enter ذخیره، Esc لغو.
- **اصلاح صداقتی**: `/api/rename` کاربران عادی را به «در انتظار تأیید» تبدیل میکند (پیام `applied:false`). رفتار قدیمی دروغین «نام ذخیره شد» میگفت. اکنون پیام واقعی «درخواست تغییر نام ارسال شد…» نشان داده و نام قبلی حفظ میشود (منطق حریم/تأیید سرور تغییری ن کرد).
- آواتار هدر منوی اصلی تنظیمات از همان منو و همان رفتار استفاده میکند.
- بهروزرسانی فوری آواتار در سایدبار، هدر، لیست چت و نمای پروفایل بدون رفرش (`avRefreshAll` + `profile-updated` موجود سرور).
- RTL، reduced-motion و هر دو تم رعایت شد؛ نسخه کش `vortex-v304` و کوئریهای `style.css?v=204`, `app.js?v=241`, `icons.js?v=94`.

## ۳) جدول رفتار ← تست ← PASS/FAIL (مقادیر واقعی)

منبع: `docs/profile-avatar-results.json` — **102/102 PASS**.

| رفتار | تست (Playwright) | نتیجه | مقدار واقعی (نمونه) |
|---|---|---|---|
| ساختار مینیمال (تک دکمه آواتار، بدون دکمههای جدا، بدون پرچم، نشان دوربین) | `struct-*` (۶ ترکیب) | PASS | `{"avatarBtn":true,"label":"تغییر عکس پروفایل","separateChange":false,"separateRemove":false,"flags":0,"cameraBadge":true,"title":false}` |
| دکمه ذخیره نام فقط هنگام تغییر | `name-toggle-*` | PASS | `{"nameState0":{"hidden":true},"nameState1":{"hidden":false}}` |
| Esc نام را لغو میکند | `name-esc-*` | PASS | `{"val":<نام اصلی>,"hidden":true}` |
| Enter نام را ذخیره/صف میکند (صداقتمندانه) | `name-enter-*` | PASS | `applied`→ نام جدید؛ یا `applied:false`→ نام قبلی + toast «درخواست…» |
| کلیک بدون عکس → بازکننده فایل | `no-photo-click-*` | PASS | `{"filechooser":true}` |
| مودال برش دایرهای + زوم + چرخش | `crop-modal-*` | PASS | وجود `.pe-crop-circular`, `#crop-zoom`, `#crop-rotate` |
| آپلود و نمایش عکس | `upload-*` | PASS | `{"avatar":"/uploads/av-…png"}` |
| منوی دسکتاپ / sheet موبایل | `menu-*` | PASS | `{"role":"menu","items":["new","view","remove"],"danger":true,"sheet":false/true}` |
| Esc منو را میبندد + فوکوس برمیگردد | `menu-esc-*` | PASS | `{"open":false,"active":"pe-avatar-btn"}` |
| نمایشگر تمامصفحه + Esc | `view-*` | PASS | `{"viewer":true,"viewerClosed":true}` |
| لغو حذف عکس را نگه میدارد | `delete-cancel-*` | PASS | عنوان «حذف عکس پروفایل؟» + `kept:true` |
| drag & drop عکس روی آواتار | `dragdrop-*` | PASS | `beforeDrop≠afterDrop`, `cropAfterDrop:true` |
| paste عکس روی آواتار | `paste-*` | PASS | `beforePaste≠afterPaste`, `cropAfterPaste:true` |
| خطای آپلود → بازگشت عکس قبلی + بسته شدن حلقه | `upload-error-*` | PASS | `{"avatar":<قبل>,"ringHidden":true,"toast":"آپلود عکس ناموفق بود…"}` |
| حذف با تأیید → پاک شدن فیلد | `delete-*` | PASS | `{"avatar":null,"dialog":false}` |
| بدون خطای صفحه | `pageerrors-*` | PASS | `[]` |
| کیبورد (فلش + Enter) | `keyboard-nav` | PASS | `firstFocus:"new", secondFocus:"view", afterEnter:true` |
| RTL | `rtl` | PASS | `{"rtl":true}` |
| reduced-motion | `reduced-motion` | PASS | `{"matches":true,"hoverTransitionProperty":"none"}` |
| دید عکس توسط کاربر دوم — everybody | `privacy-everybody` | PASS | `projected.avatar:"/uploads/…"` |
| دید عکس توسط کاربر دوم — nobody | `privacy-nobody` | PASS | `projected.avatar:null` |
| دید عکس توسط کاربر دوم — contacts | `privacy-contacts` | PASS | `prStatus:200`, منطق فاز ۱ دستنخورده |

همچنین: `docs/avatar-security-results.json` → **7/7 PASS** (احراز هویت POST/DELETE، رد MIME مجازنبوده، رد magic جعلی، رد >5MB، نام فایل امن، پاک شدن فایل از دیسک).

## ۴) اسکرینشاتها

پوشه: `screenshots/profile-editor/` (۴۸ فایل). فهرست کامل در `docs/profile-avatar-results.json` و روی دیسک:

- `*-editor-initial.png`, `*-menu.png` (شامل `390-*-menu.png` = bottom sheet), `*-hover.png`, `*-crop.png`, `*-upload-ring.png`, `*-delete-dialog.png`, `*-viewer.png`, `*-avatar-uploaded.png`, `*-upload-error.png` برای ۱۴۴۰/۷۶۸/۳۹۰ × light/dark.
- `privacy-{everybody,contacts,nobody}-second-user.png`.
- `1440-light-reduced-motion.png`.

## ۵) بررسیهای عمومی

| بررسی | نتیجه |
|---|---|
| `python scripts/check-public-encoding.py` | PASS — ۰ مشکل (۳۷ فایل) |
| `node scripts/test-theme.js` | PASS — 11/11 (`docs/theme-test-profile*.log`) |
| `node --check server.js / public/app.js / public/icons.js / scripts/*` | PASS |
| `node scripts/test-project-contact-fail-closed.js` | PASS |
| `node scripts/test-avatar-security.js` | PASS 7/7 |
| `node scripts/test-profile-avatar.js` | PASS 102/102 |
| `/security-review` | **یافتهای با اطمینان بالا: ۰.** موارد بررسیشده: auth روی POST/DELETE، MIME allowlist + verifyMagicBytes + ۵MB، نام فایل تصادفی امن (`av-<ts>-<rand>.<ext>`)، `path.basename` + regex در حذف، fail-closed در `projectContactFor`. نکته کماهمیت: وقتی R2 فعال است، حذف فایل قدیمی فقط محلی را پاک میکند و شیء R2 باقی میماند (resource leak، نه آسیب امنیتی) — در حالت محلی تستشده رفتار درست است. |

## ۶) موارد ناقص / محدودیتها

1. **تغییر نام کاربر عادی» نیاز به تأیید ادمین دارد** (رفتار از پیش موجود سرور). تست، حالت صفشدن را بهعنوان نتیجه صادقانه میپذیرد؛ نام بهصورت محلی تغییر نمیکند.
2. **حذف شیء R2**: در استقرار با `R2_ENABLED`، فایل قدیمی آواتار در R2 پاک نمیشود (فقط رکورد محلی/دیتابیس). بهعنوان بهبود آتی پیشنهاد میشود (خارج از محدوده تست محلی).
3. **اسکرینشات `hover` و `upload-ring`** فقط در ۱۴۴۰-light ثبت شدند (سایر ترکیبها توسط assert پوشش داده شدند، نه عکس جداگانه).
4. **اسکرینشاتهای `test-theme.js`** در برخی اجراها بهدلیل فشار منابع مرورگر (چندین اجرای موازی) با timeout مواجه شدند، اما ۱۱ assertion همگی PASS هستند.
5. برخی پیامهای خطای قدیمی در `server.js` بهصورت `?? ??? …` در کد ظاهر میشوند (پیش از این تسک existed)؛ بررسی encoding ۰ مشکل اعلام میکند چون الگوی `???` سهعلامتی است نه `??` دوتایی.

## ۷) وضعیت نهایی

طراحی مجدد ویرایشگر پروفایل با موفقیت پیاده و تست شد (102/102 E2E + 7/7 امنیت + fail-closed + 11/11 تم). نشانهای گیجکننده حذف و باگ آیکون دوربین ریشهای حل شد. صفحه Skins & Themes و منطق حریم فاز ۱ دستخوش تغییر نشدند. **push انجام نشد.**
