# Step 0 — ممیزی نمایشگر رسانه (VXMediaViewer)

تاریخ: 2026-11-17

## ۱) جدول نقطه ورود ← ویژگی فعلی ← مشکل

| نقطه ورود | مکان (فایل:خط) | ویژگی‌های فعلی | مشکل |
|---|---|---|---|
| `openLightbox(items, idx, opts)` | `public/app.js:12576` | زوم (چرخ، دابل‌کلیک، pinch)، پن (ماوس/لمس)، swipe ناوبری (←/→)، swipe-down بستن، کیبورد (Esc، ←/→، +/-)، retry تصویر شکسته، preload همسایه‌ها، شمارنده، thumbnails، کپشن، دانلود/کپی/اشتراک/پاسخ/هدایت/نمایش-در-چت/ویرایش/حذف | فقط تصویر (نه ویدیو)؛ بدون FLIP از بندانگشت؛ بدون focus trap / قفل اسکرول؛ بدون glow ambient؛ دکمه‌ها بدون tooltip فارسی؛ شمارنده با ارقام لاتین؛ بدون Space/0/F برای ویدیو؛ بدون lazy load ۱۰ تایی |
| `openViewer(src, kind, origUrl)` | `public/app.js:12862` | wrapper: برای video → `_origOpenViewer` (پلیر vxp)، برای image → `openLightbox` با یک آیتم | دو مسیر متفاوت → UX ناهماهنگ؛ نام فرستنده/تاریخ به lightbox پاس داده نمی‌شود (opts.sender/date خالی) |
| `openVideoPlayer(src, origUrl)` | `public/app.js:7392` | پلیر اختصاصی: play/pause، نوار پیشرفت + بافر، seek، صدا+اسلایدر، سرعت (۰.۵–۳×)، PiP، فول‌اسکرین (روی کانتینر `v`), دانلود، چرخش، ویرایش، GIF، loop، caption، کیبورد (K/J/L/arrows/M/F/0-9؟ خیر)، hold-scrub، speed menu | بدون ذخیره volume/mute/speed در localStorage؛ بدون auto-hide کنترل‌ها؛ بدون double-tap ±10 روی موبایل؛ بدون حالت خطا/بارگذاری ظریف؛ دو هندلر کیبورد (onKeyVxp + onKey) — leak؛ close فقط onKeyVxp را حذف می‌کند |
| `vxpOpenMedia(it)` | `public/app.js:7385` | باز کردن image/video از آیتم media | `openViewer` را صدا می‌زند (دو مسیر) |
| `avViewPhoto()` | `public/app.js:9944` | نمایشگر بسیار ساده: overlay + `<img>` + close | بدون زوم/ناوبری/کپشن/دانلود؛ ناهماهنگ با lightbox |
| `openAttachPreviewModal` | `public/app.js:5484` | پیش‌نمایش چندرسانه‌ای + caption + progress + cancel | بندانگشت ویدیو سیاه (بدون poster)؛ در تم تاریک خاکستری روشن (glass)؛ بدون Enter/Shift+Enter |
| `vxpMediaItems()` | `public/app.js:7383` | جمع‌آوری image/gif/video از پیام‌های چت جاری | فقط چت جاری؛ بدون lazy load ۱۰ تایی |

## ۲) Range (۲۰۶ Partial Content) — پشتیبانی سرور

| مسیر | پشتیبانی Range | شواهد (curl/node) |
|---|---|---|
| `/uploads/*` (express.static) | ✅ بله | `FULL 200 bytes video/mp4 … 12674311` · `RANGE 206 "bytes 0-1023/12674311" 1024 video/mp4` · `RANGE2 206 "bytes 1024-2047/…" 1024` · `UNAUTH 401` |
| R2 proxy (`r2Proxy`) | ✅ بله | `cmdOpts.Range = rangeHeader` → `res.status(206)` + `Content-Range` + `Accept-Ranges: bytes` |
| Content-Type | ✅ درست | `video/mp4`, `audio/mpeg`, `video/webm` از MIME_BY_EXT |
| Cache-Control | ✅ | `private, max-age=31536000, immutable` (local) / `public, max-age=31536000, immutable` (R2) |

نتیجه گام ۰: Range پشتیبانی می‌شود؛ نیاز به اضافه کردن endpoint جدید نیست. فقط باید poster برای ویدیو (canvas از فریم اول) و preload بندانگشت ساخته شود.

## ۳) علت بندانگشت سیاه ویدیو در پیش‌نمایش

- در `renderGrid` (line ~5520) برای ویدیو یک `<video src=it.url muted playsInline preload=metadata>` بدون `poster` ساخته می‌شود. تا زمانی که فریم اول decode نشده، عنصر سیاه است. همچنین `URL.createObjectURL(file)` برای فایل محلی ساخته شده و `preload=metadata` ممکن است فریم اول را نکشد.
- راه‌حل: تولید poster از فریم اول با `<video>` + canvas (drawImage در رویداد `loadeddata`/`seeked`) و قرار دادن آن در `video.poster`؛ fallback به gradient/placeholder.

## ۴) علت خاکستری روشن مودال در تم تاریک

- `design-system.css:424`: قاعده `.modal { background: var(--surface) !important; backdrop-filter: blur(16px) saturate(130%) !important; ... }` که `--surface` در تم شب = `rgba(18,26,52,0.55)` (glass).
- برای مودال‌هایی که باید solid باشند (پیش‌نمایش/ارسال)، باید `.modal` (یا `.attach-preview-modal`) از `--surface-solid` (solid) استفاده کند، نه `--surface` (glass). این یک override هدفمند و نه یک hack است.

## ۵) شکاف‌ها در برابر spec (برای گزارش نهایی)

- ambient glow (canvas): **نیست** — باید اضافه شود.
- FLIP از بندانگشت: **نیست**.
- focus trap + scroll lock: **نیست**.
- lazy load ۱۰ تایی + preload همسایه: **pre-load همسایه هست، lazy ۱۰ تایی نیست**.
- persistence volume/mute/speed: **فقط position ذخیره می‌شود**.
- auto-hide کنترل‌ها: **نیست**.
- mobile double-tap ±10s: **نیست**.
- poster در bubble: **خالی (بدون poster)**.
- short silent video loop: **نیست**.
- unified component: **دو مسیر جدا (openLightbox / openVideoPlayer)**.
- profile photo viewer: **ساده، بدون زوم/ناوبری**.
- کنترل‌های پلیر در فول‌اسکرین: **Fullscreen روی کانتینر `v` زده می‌شود (درست)**.
- top bar: بدون آواتار/نام فرستنده، بدون تاریخ شمسی، بدون tooltip فارسی، شمارنده با ارقام لاتین.
- کیبورد: 0/F/Space در lightbox برای ویدیو **نیست**.

## ۶) برنامه اجرا (گام‌های بعدی)

1. اصلاح پیش‌نمایش (poster + solid modal) — root-cause.
2. پلیر: persistence + auto-hide + mobile ±10 + poster در bubble + loop کوتاه.
3. VXMediaViewer واحد: یک تابع که image/video را با shell مشترک (top bar + stage + caption + thumbs + actions) نمایش می‌دهد؛ focus trap، scroll lock، FLIP، ambient glow، lazy load.
4. نمایشگر عکس پروفایل با حالت profile (حلقه طلایی، glow، نام/username، download/change/delete).
5. تست‌ها + گزارش + کامیت.
