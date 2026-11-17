# Round 3 — Root-cause notes

## 1) اتصال و toast
**علت ریشه‌ای (مشاهده از کد):**
- قطع/وصل مکرر WebSocket در این کلاینت عمدتاً توسط گاردهای لایهٔ کلاینت و شرایط شبکه/پروکسی رخ می‌دهد: `startWsPing` هر 25 ثانیه ping می‌فرستد و اگر برای 60 ثانیه هیچ ترافیکی (از جمله pong) دریافت نشود، سوکت را به‌صورت اجباری می‌بندد تا reconnect تمیز انجام شود (`public/app.js:~1550-1556`, «Half-open guard: no traffic for 60s»). سمت سرور هم heartbeat دارد (`server.js` حوالی `WS_HEARTBEAT_MS = 30000`، ارسال ping و terminate در صورت نبود pong). در محیط‌های پشت پروکسی (مثلاً Render) یا هنگام ری‌استارت dev server، drop شدن سوکت‌های idle/درحال عبور طبیعی است و منجر به چرخهٔ close→reconnect می‌شود.
- مشکل UI (دو toast هم‌زمان/جایگزینی نادرست): پیام موفق reconnect قبلاً با شناسهٔ متفاوت (`id: 'ws-reconnected'`) ساخته می‌شد در حالی که toast قطع با `id: 'ws-disconnect'` persistent بود؛ بنابراین «متصل شد» جایگزین «قطع شد» نمی‌شد و می‌توانست هم‌زمان نمایش داده شود. همچنین به‌روزرسانی متن toast قطع روی همان instance بدون reset کلاس/حالت موفقیت، رفتار جایگزینی را مبهم می‌کرد.

**اصلاح انجام‌شده:**
- `public/app.js` (`toast` helper، onclose و `case 'ready'`): toastها با همان شناسهٔ `ws-disconnect` مدیریت می‌شوند؛ هنگام reconnect موفق (`wsSawClose === true`) همان toast با متن «متصل شد»، نوع `success` و مدت محدود جایگزین می‌شود؛ در non-reconnect ready، toast قطع باقی‌مانده پاک می‌شود. catch مسیر ساخت WS هم در حالت توقف تلاش، toast خطای پایدار را با همان شناسه ثبت می‌کند.
- `public/style.css`: کانتینر `#toast` fixed، bottom-center، `z-index:1200`، `pointer-events:none`، عرض محدود (`max-width:min(420px, calc(100vw - 32px))`)؛ فاصلهٔ ایمن بالای نوار پایین موبایل با `body.has-bottom-nav` (`bottom: calc(var(--bottom-nav-h) + var(--vx-pill-inset) + env(safe-area-inset-bottom) + 24px)`) و در صفحات تنظیمات/room-open/keyboard-open بدون تداخل با کنترل‌ها. شواهد اسکرین‌شات: `screenshots/round3/item1/`.

## 2) فوکوس/بوردر چسبیده
**علت ریشه‌ای (قاعده/حالت):**
- ردیف‌های دسته‌بندی تنظیمات (`button.set-cat`) در حالت انتخاب‌شده به‌صورت عمدی استایل فعال می‌گیرند: `public/shell.css:691` (`.set-cat.active, .set-cat[aria-current="true"]` با `border-inline-start` و پس‌زمینهٔ فعال). این برای نمایش زیرصفحهٔ باز در چیدمان دو ستونه درست است.
- برای جلوگیری از حلقه/بوردر چسبیدهٔ فوکوس پس از کلیک ماوس/لمس، حلقه باید فقط در `:focus-visible` نمایش داده شود: `public/shell.css:690` حلقهٔ کیبورد را فقط روی `:focus-visible` اعمال می‌کند و `public/design-system.css:446,782` قوانین `:focus:not(:focus-visible)` را برای `.set-cat` (و ردیف‌های مشابه) حذف می‌کند. با این حال در تعامل pointer، فوکوس می‌تواند روی دکمه باقی بماند و تجربهٔ بصری را مبهم کند.

**اصلاح انجام‌شده:**
- `public/app.js:8269-8275` (handler کلیک `.set-cat` در `renderSettingsMain`): پس از کلیک pointer، `blur()` روی آیتم انجام می‌شود تا فوکوس چسبنده باقی نماند؛ ناوبری/فعال‌سازی زیرصفحه بدون تغییر منطق باقی می‌ماند. حلقهٔ کیبورد همچنان از مسیر `:focus-visible` (`Tab`) در دسترس است.
- شواهد Playwright (computed states): پس از click و بازگشت در موبایل (single-column) و پس از انتخاب/رفتن به دستهٔ دیگر در دسکتاپ، ردیف‌ها `focus/focusVisible=false` و بدون outline/box-shadow چسبیده بودند (`screenshots/round3/item2/info.json`, `screenshots/round3/item2/diag*.json`).

## 3) تب‌های پنل اطلاعات
- `public/group-settings.css`: `.vx-tabs` با `padding-inline-start:16px`، `padding-inline-end:48px`، `scroll-padding-inline` متناظر و `::after` spacer برای اطمینان از دید کامل تب آخر/اول در RTL هنگام اسکرول به ابتدا/انتها. ماسک/فید لبه‌ها در `public/tg/user-info.js` و `public/tg/group-info.js` بر اساس جهت RTL محاسبه می‌شود.
- شواهد 420px: `screenshots/round3/item3/` و `screenshots/round3/item7/user-panel-last-tab-420-night.png`.

## 4) چیدمان تنظیمات
- `public/shell.css` (>=1280px): `.settings-layout` به صورت grid دو ستونه با `gap:24px`، `align-items:start`، `max-width:1200px` و `margin-inline:auto` (بلوک دو ستونه وسط‌چین)؛ محتوای `.settings-pane-content .settings-sub` دیگر وسط شناور نیست (`margin:0`).
- شواهد: `screenshots/round3/item4/`, `screenshots/round3/item7/settings-*-1440.png`.
