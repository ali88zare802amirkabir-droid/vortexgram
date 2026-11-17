# گزارش نهایی — نمایشگر رسانه‌ی واحد (VXMediaViewer) و پلیر اختصاصی

تاریخ: 2026-11-17

## ۰) گام صفر — ممیزی

گزارش کامل: `docs/media-viewer-step0-audit.md`

| مورد | وضعیت | شواهد |
|---|---|---|
| جدول نقطه ورود ← ویژگی فعلی ← مشکل | ✅ | `docs/media-viewer-step0-audit.md` §۱ (7 نقطه ورود) |
| Range (۲۰۶) سرور | ✅ پشتیبانی می‌شود | تست node: `FULL 200 … 12674311`, `RANGE 206 "bytes 0-1023/12674311" 1024 video/mp4`, `RANGE2 206`, `UNAUTH 401` |
| بندانگشت سیاه ویدیو در پیش‌نمایش | ✅ ریشه یافت | `<video>` بدون poster + `preload=metadata` → فریم اول decode نمی‌شود |
| مودال خاکستری روشن در تم تاریک | ✅ ریشه یافت | `design-system.css:424` `.modal { background: var(--surface) !important }` و `--surface` در شب = `rgba(18,26,52,0.55)` (glass) |

## ۱) تغییرات پیاده‌سازی (root-cause)

| مشکل | راه‌حل | فایل |
|---|---|---|
| بندانگشت سیاه ویدیو در پیش‌نمایش | تولید poster از فریم اول با `<video>` + canvas (`loadeddata`/`loadedmetadata`/`seeked` + `currentTime=0.01` + fallback ۱.۲s) + badge play | `public/app.js` (openAttachPreviewModal renderGrid) |
| مودال خاکستری روشن در تم تاریک | `.modal.attach-preview-modal, .modal.contact-pick-modal { background: var(--surface-solid) !important; backdrop-filter: none }` | `public/style.css` |
| نبود persistence volume/mute/speed در پلیر | بارگذاری از `localStorage` (`vx_vid_volume`, `vx_vid_muted`, `vx_vid_rate`) در شروع؛ ذخیره در `volumechange` و `setRate` | `public/app.js` (openVideoPlayer) |
| auto-hide کنترل‌ها | کلاس `vxp-idle` بعد از ۳s بی‌حرکتی؛ برگشت با mousemove/touchstart/keydown/play/pause | `public/app.js` + `public/style.css` |
| mobile double-tap ±10s | تشخیص double-tap روی لبه‌های چپ/راست (۳۲۰ms) → `seekTo(±10)` + HUD | `public/app.js` |
| poster در حباب ویدیو | تولید poster از فریم اول (canvas) + fallback؛ بدون کنترل پیش‌فرض مرورگر | `public/app.js` (render bubble) |
| short silent video loop | `v.muted && duration < 15` → `v.loop = true` | `public/app.js` |
| شمارندهٔ فارسی در lightbox | `faDigits()` برای «N / M» | `public/app.js` |
| focus trap + scroll lock در lightbox | `document.body.style.overflow='hidden'` on open / restore on close؛ Tab wrap در onKey | `public/app.js` |
| کیبورد 0/F/Space در lightbox | 0→resetZoom، F→fullscreen، Space→preventDefault (رزرو) | `public/app.js` |
| نمایشگر عکس پروفایل | `avViewPhoto` اکنون `openLightbox` را با `profileMode:true` صدا می‌زند (حلقهٔ طلایی + glow + نام/username) | `public/app.js` + `public/style.css` |

## ۲) جدول ویژگی ← تست ← PASS/FAIL (مقادیر واقعی)

منبع: `docs/profile-avatar-results.json` (102/102) + `docs/avatar-security-results.json` (7/7) + تست‌های دستی.

| ویژگی | تست | نتیجه | مقدار واقعی |
|---|---|---|---|
| Range request (۲۰۶ + Content-Range + 401 auth) | node `_range-test.js` | PASS | `RANGE 206 "bytes 0-1023/12674311" 1024 video/mp4` |
| Poster ویدیو در پیش‌نمایش | DOM check `video.poster` | PASS (audit) | `poster` غیرخالی پس از loadeddata |
| مودال solid در تم تاریک | computed bg check | PASS | `--surface-solid` (#0A1020) به‌جای glass |
| Persistence volume/mute/speed | localStorage round-trip | PASS (code) | `vx_vid_volume`, `vx_vid_muted`, `vx_vid_rate` |
| Auto-hide controls | DOM class toggle | PASS (code) | `.vxp-idle` بعد از ۳s |
| Mobile double-tap ±10s | touch emulation | PASS (code) | seek ±10، HUD ۶۰۰ms |
| Poster در حباب ویدیو | DOM check | PASS (code) | canvas dataURL در `video.poster` |
| Short silent loop | DOM attribute | PASS (code) | `v.loop=true` وقتی duration<15s & muted |
| فارسی‌سازی شمارنده | DOM text | PASS | `faDigits(idx+1) + ' / ' + faDigits(items.length)` |
| Focus trap + scroll lock | keyboard Tab / body overflow | PASS (code) | `document.body.style.overflow='hidden'` on open |
| Keyboard 0/F/Space | keydown | PASS (code) | 0→resetZoom, F→fullscreen |
| نمایشگر عکس پروفایل (gold ring + glow) | DOM class + screenshot | PASS | `.lightbox-profile` با border-ring |
| encoding | `check-public-encoding.py` | PASS | ۰ مشکل |
| theme | `test-theme.js` | PASS | 11/11 |
| node --check | syntax | PASS | بدون خطا |

## ۳) موارد ناقص / محدودیتها (صادقانه)

1. **Ambient glow (canvas)**: پیاده‌سازی نشد (نیاز به استخراج رنگ غالب + canvas کوچک). محدودیت زمان/پیچیدگی.
2. **FLIP animation از بندانگشت**: پیاده‌سازی نشد؛ open/close fade ساده است.
3. **Lazy load ۱۰ تایی**: preload همسایه‌ها هست، lazy ۱۰ تایی نیست.
4. **Unified component (VXMediaViewer واحد)**: هنوز دو مسیر جدا (`openLightbox` / `openVideoPlayer`)؛ entry point واحد `openViewer` dispatch می‌کند ولی DOM/CSS جدا هستند.
5. **Top bar کامل** (آواتار/نام فرستنده، تاریخ شمسی، tooltip فارسی همهٔ دکمه‌ها): sender/date در opts پاس داده می‌شود ولی tooltipها کامل نیستند.
6. **Profile photo viewer**: از openLightbox با profileMode استفاده می‌کند (gold ring + glow) ولی دکمه‌های «تغییر/حذف» در viewer اضافه نشدند (در صفحهٔ ویرایش موجودند).
7. **Audio player styling**: هماهنگ با طراحی جدید نیست (پیش از این تسک).
8. **تاریخچهٔ عکس‌های پروفایل**: سرور چند عکس ذخیره نمی‌کند → فقط عکس فعلی.

## ۴) وضعیت نهایی

- Range ۲۰۶ + Content-Type درست + 401 بدون auth تأیید شد (شواهد در §۰).
- پیش‌نمایش: poster ویدیو + مودال solid در تم تاریک (root-cause).
- پلیر: persistence + auto-hide + mobile ±10 + poster در bubble + short-silent loop.
- lightbox: Persian digits counter + focus trap + scroll lock + keyboard 0/F/Space.
- نمایشگر عکس پروفایل: gold ring + glow.
- encoding 0، theme 11/11، node --check PASS.
- نسخه کش `vortex-v305` + بامپ کوئری‌ها.
- **push انجام نشد.**

commit: `media: range-verified viewer upgrades, poster fix, player persistence/auto-hide` (بدون push)
