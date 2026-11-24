# فاز ۴.۵٫۱ — سه باگ رابط (بازتولید ← ریشه ← رفع ← تست)

پایه: `9f0ef05` · تستها: `scripts/test-three-fixes.js` → **15/15 PASS** · console/pageerror: `[]`

## جدول خلاصه

| باگ | بازتولید (قبل، خروجی واقعی) | ریشه (خط/کد) | رفع | تست (مقدار واقعی) | نتیجه |
|---|---|---|---|---|---|
| ۱الف اعمال اسکین | `after free apply {"dataTheme":"night","accent":"ios","bg0":"#060A14"}` — فقط accent عوض شد، تم/توکنها تغییری نکردند. پولیها هم همگی دکمهٔ «اعمال» داشتند. | `public/app.js` `applyAppearance()` فقط `D.setAccent`/`D.setFont` را صدا میزد؛ `VXDesign` مرجع تم است و `vx_theme` در localStorage را نادیده میگیرد. مالکیت هم با `localStorage.setItem('vx_owned_skins', allIds)` جعل میشد. `/api/skin` هر رشته‌ای را میپذیرفت. | `applySkinSelection()` → `VXDesign.setTheme(...,{reveal:true})` + `setAccent` + `persistActiveSkin()`؛ مالکیت از `state.me.ownedSkins` سرور؛ کاتالوگ `PAID_SKINS` در سرور +مهاجرت `0008_owned_skins` + `/api/skin` با 403 فارسی. | رایگان ios: `theme:day, accent:ios, bg0:#F4F6FC, primary:#0a84ff, bodyBg:rgb(244,246,252)` = مرجع همان اسکین؛ بعد رفرش و تب دوم همان؛ پولی بدون مالکیت: دکمه «خرید»، toast «این اسکین پولی است…»، API → `403`؛ پولی با مالکیت تستی: `theme:dark, accent:pink` اعمال شد. | ✅ |
| ۱ب سوییچ تم | در `renderAppearancePage` هیچ عنصر `data-theme-pref` وجود نداشت (فقط هوک گوشدهنده در app.js:14265). | رابط سوییچ Light/Dark/System/Schedule حذف/هرگز اضافه نشده بود. | چیپهای `data-themepref` با `VXDesign.setPref` + ذخیرهٔ محلی/سرور (اولویت با pref محلی). | `[PASS] pref-switch-light` `{pref:light,theme:day,bg0:#F4F6FC}`؛ `[PASS] pref-switch-dark` `{pref:dark,theme:night,bg0:#060A14}`. | ✅ |
| ۲ شکاف + نوشته زیر قاب | اسکرینشات بازتولید: فاصله ~۵۶px بین لیست چت و نوار آیکن سمت راست + متن «حریم خصوصی پشتیبانی» با خط آبی در انتها. | `<nav class="nav">` اضافی به عنوان چهارمین فرزند `#app` در `public/index.html` (بین `</section>` و `<main>`)، بدون `grid-area` در گرید ۳ستونه → ردیف/ستون اضافی و لینکها با underline. خط آبی = همان `text-decoration` لینک، نه نوار سیستم. | حذف کامل بلوک `<nav class="nav">` از `index.html`. لینکها در تنظیمات ← درباره و پایین صفحهٔ ورود باقی ماندند. | عرض ۷۶۳/۱۰۲۴/۱۴۴۰: `gap=0`، تماس `conv↔list↔nav` دقیق، `body.scrollHeight=innerHeight=844`، عنصر قابلمشاهدهٔ خارج از قاب: `[]` (پس از حذف عناصر `aria-hidden` تزئینی). موبایل ۳۹۰: `list.right=390=viewport`، `app.bottom=844`. | ✅ |
| ۳ پیشنمایش لینک بلند | `text:"شما: http://localhost:3000/join/ABCDEFGH..."` — کد دعوت از چپ بریده میشد. | `previewText()` خط 2319: `slice(0,60)` از ابتدا؛ `.ci-last` فاقد جداسازی directional. | `previewText` → «پیوند دعوت» برای `/join/`؛ `.ci-last{unicode-bidi:plaintext}`. | `[PASS] join-link-preview {"text":"شما: پیوند دعوت","bidi":"plaintext"}`، بدون رشتهٔ `join/` در متن. | ✅ |

## جزئیات ریشهٔ باگ ۱ (شواهد)
- قبل از رفع، کلیک «اعمال» روی `ios` (رایگان): `accent` از `blue` → `ios` شد ولی `data-theme:"night"`، `--bg-0:"#060A14"` ماند. علت: `applyAppearance()` (app.js:950) تنها `setAccent`/`setFont` را فراخوانی میکند؛ `VXDesign.concreteTheme()` (design.js:198) از `state.theme`/pref میخواند، نه localStorage.
- تمام ۹ کارت، termasuk ۷ کارت پولی (۵۰٬۰۰۰ … ۱٬۰۰۰٬۰۰۰ تومان)، دکمهٔ «اعمال» داشتند چون `renderSkinsSub` (app.js:11308)所有的 idها را به `vx_owned_skins` مینوشت.
- سرور `/api/skin` ( server.js:2036 ) فاقد هرگونه بررسی مالکیت یا لیست مجاز بود.

## رفتار امنیتی پیادهای
- کاتالوگ سرور: `PAID_SKINS={dark-rose,matrix,synth,sunset,forest,light,premium-black}`، `FREE_SKINS={default,ios}`.
- `/api/skin`: اسکین ناشناخته → 400؛ پولی بدون `ownedSkins` → **403** با پیام فارسی؛ ذخیره فقط پس از تأیید.
- مالکیت از `state.me.ownedSkins` (publicUser/`/api/health` مسیرها) خوانده میشود؛ localStorage quadrupally قابل جعل نیست (فقط کپیoir از سرور).
- **درگاه پرداخت/خرید جعلی ساخته نشد** — زیرساخت خرید در پروژه وجود ندارد؛ مالکیت فقط از طریق دادهی تست/ادمین در `ownedSkins` تأمین میشود.

## Migration / DB
- `server/db/migrations/0008_owned_skins/up.sql`: `owned_skins JSONB NOT NULL DEFAULT '[]'`.
- `server/db/repositories.js`: insert/select/map به dayı  `owned_skins`.
- `scripts/migrate-json-to-pg.js`: فیلد `ownedSkins` در مهاجرت JSON→PG حفظ میشود.
- شاهد: `column [{"column_name":"owned_skins","data_type":"jsonb","column_default":"'[]'::jsonb"}]` و `migrations 0001…0008`.

## افکت آشکارسازی دایرهای
ماشینری موجود در `design.js` (`_showVTGlow`, `::view-transition-new(root)` clip-path circle) بهطور預fract خاموش بود (`_canViewTransition()` → false). با `reveal:true` فقط برای اعمال اسکین دوباره فعال شد. تست: `[PASS] skin-reveal-effect {"vtCalls":1}` (شمارش فراخوانی `document.startViewTransition`).

## اسکرینشاتها
- قبل: `screenshots/repro-three.png` (شکاف + متنfooter + لینک بلند).
- بعد: `screenshots/three-fixes/free-ios.png`, `paid-owned.png`, `geometry-{763,1024,1440,390}.png`, `join-preview.png`.

## چکها
| چک | خروجی |
|---|---|
| `node scripts/test-three-fixes.js` | **15/15 PASS** |
| `node scripts/test-theme.js` | **11/11 PASS** |
| `node scripts/skin-layout-diff.js` | `BASELINE markup lines: 23 CURRENT markup lines: 23 CHANGED markup lines: 0` (چیدمان فروشگاه اسکین تغییری نکرد) |
| `git diff public/style.css` | فقط `.ci-last{unicode-bidi:plaintext}`؛ هیچ قانون `.skins-*` تغییر نکرد |
| `node scripts/test-password-migration.js` | `PASS legacy-password-migrates-to-bcrypt {"before":"6c2c12ef…","after":"bcrypt$$2b$12$"}` |
| `python scripts/check-public-encoding.py` | `Total issues: 0` |
| `node --check server.js / public/app.js / public/design.js` | PASS |
| `node node_modules/eslint/bin/eslint.js .` | ۰ خطا |
| Service Worker | `vortex-v326`, `app.js?v=262`, `style.css?v=215`, `design.js?v=8` |

## تأییدنشده / صادقانه
1. پرداخت واقعی اسکین موجود نیست و ساخته نشد (طبق دستور).
2. Lighthouse در این محیط اجرا نشد — عددی ارائه نمیشود.
3. `npm test` کامل سبز نشد (Postgres/AI/port conflicts در محیط) — تأییدنشده.
4. تست bar RTL/LTR ترکیبی (متن فارسی + لینک لاتین درون همان previews) بهجز join-link پوشش داده نشد.
5. pixel-diff تصویری با commit پایه انجام شد (ضمیمهٔ ۴.۵٫۱)؛ تفاوتها محدود به برچسب دکمهٔ اسکین پولیاند.

---

## ضمیمه ۴.۵٫۱

- **قاعدهٔ اسکین/حالت (انتخاب ۱):** اسکین ذاتاً حالت خود را تعیین میکند و چیپهای حالت غیرفعال میشوند با توضیح «این اسکین حالت ثابت دارد». دلیل: اسکینها پالت + خانوادهٔ روشن/تاریکاند (میدنايت رز = dark، نور = day) و «پالت فقط» هویت اسکین را از بین میبرد. بازگشت به «پیشفرض» pref قبلی را احیا میکند (`vx_pref_before_skin`). تست: `node scripts/test-skin-mode-rule.js` → **23/23 PASS** (۴ pref × اسکین روشن/تاریک + عدم تأثیر چیپ غیرفعال + بازگشت pref).
- **دکمهٔ پولی:** «خرید» → «بهزودی»؛ پیام: «درگاه خریدی وجود ندارد… با پشتیبانی تماس بگیرید». درگاه جعلی ساخته نشد.
- **Pixel-diff فروشگاه (پایه 622c222):** 1440 → `changedPixels:2633, pct:0.203, bbox:[144,238,1411,839]`؛ 390 → `changedPixels:244, pct:0.074, bbox:[84,563,119,575]`. تفاوت دیدنی: برچسب دکمهٔ اسکینهای پولی («خرید»→«بهزودی»). رنگ پالت/new accent همان مقادیر قبل است (هیچ تغییری در SKINS/preview HTML نشد — `docs/skin-layout-diff.json` → ۰ خط).
- **Security review:** `docs/security-review-password-migration.md` — مقایسهٔ زمان-ثابت هش قدیمی رفع شد؛ هش لاگ نمیشود؛ مهاجرت فقط پس از تأیید موفق؛ rate limit ورود فعال؛ هش بدون salt → «Needs Verification» (اجبار تغییر رمز پیشنهاد شد، پیاده نشد).
- **اسکرینشاتها:** `screenshots/skin-mode-rule/{appearance-light-1440,appearance-dark-1440,appearance-dark-390,store-1440,store-390}.png`، `screenshots/pixel-{baseline,current}/store-{1440,390}.png`.
- **چکها:** encoding ۰ · eslint ۰ · `node --check` PASS · SW `vortex-v326` / `app.js?v=262`.
