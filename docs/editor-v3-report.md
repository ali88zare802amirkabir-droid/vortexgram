# ویرایشگر عکس V2 — مرحله ۱ (برش، چرخش، تاریخچه)

تاریخ: ۲۱ نوامبر ۲۰۲۶ · شواهد: `docs/editor-v3-results.json` (**52/52 PASS**) · اسکرینشات: `screenshots/editor-v3/` (24 PNG) · `index.md` · ZIP: `screenshots/editor-v3-screenshots.zip` · فیکسچرها: `tests/fixtures/`

## مشکلات قبلی و رفع

| # | مشکل | رفع |
|---|---|---|
| 1 | عکس تا لبه، پنل روی عکس، دستگیرهها بریده/زیر پنل | stage با حاشیهٔ ۲۴px + canvas fit با `px` (نه auto)؛ dock جدا در grid (auto / 1fr / auto)؛ دستگیرهٔ ۴۴×۴۴ با `setPointerCapture` |
| 2 | متن ناحیهٔ برش روی عکس + ترتیب ابعاد RTL | chip ابعاد به dock منتقل شد (`dir=ltr; unicode-bidi:isolate`)؛ متن `۱۲۰۰ × ۹۰۰` با ارقام فارسی |
| 3 | بیرون قاب تیره نبود / شبکه نبود | `dimOutside` با evenodd + شبکهٔ ۳×۳ فقط هنگام drag/چرخش |
| 4 | فقط چرخش ۹۰° | چرخش ۹۰° چپ/راست + برگردان افقی + چرخش ظریف ±۴۵° (۰٫۱°) با auto-inscribed crop |
| 5 | اسلایدر در دو تم متفاوت | `.pe-range` توکاندار با thumb `var(--primary)` + حاشیه `var(--on-primary)` در هر دو تم |

## معماری جدید

- **لایهها**: `base` (اصل) / `ink` (قلم) / `mask` (سانسور) / `blurF` (تار) / `bc` (ترکیب). همه با `requestAnimationFrame` رندر میشوند و زمان فریم در `window.__pePerf` ثبت میشود.
- **تبدیلها**: چرخش ۹۰° و برگردان افقی روی پیکسلها bake میشوند؛ چرخش ظریف زنده رندر و در `change` bake میشود؛ `bc/mb` بعد از تغییر ابعاد بازسازیشده میشوند.
- **تاریخچه**: stack کامل (base/ink/mask + crop + angle + ratio) با `pushHistory` پیش از هر عملیات؛ undo/redo با Ctrl/Cmd+Z و Shift+Ctrl+Z؛ دکمهها با stack خالی غیرفعال.
- **مقایسه**: نگهداشتن ۳۸۰ms روی عکس یا نگهداشتن Space → نمایش `original` + نشان «اصل».
- **EXIF**: `createImageBitmap(file,{imageOrientation:'from-image'})` با fallback به `<img>`.
- **کیبورد**: R چرخش، H برگردان، Enter اعمال، Esc (دو مرحلهای)، Tab focus trap.
- **موبایل**: `navigator.vibrate(9)` هنگام snap به نسبت؛ ویرایشگر تمامصفحه؛ dock لمسی ۴۴px.
- **انیمیشن**: ورود/خروج و پنل با فنر کوتاه؛ `prefers-reduced-motion` → بدون انیمیشن.
- **قلم/سانسور**: همان موتور قبلی (pen/marker/brush/neon/hilite/censor/eraser) — تست واقعی نقاشی را تأیید کرد.

## جدول تست (شاهد واقعی)

| assertion | شاهد | نتیجه |
|---|---|---|
| ۸ دستگیره، ۴۴×۴۴، داخل viewport، elementFromPoint | همه `hit:true, inView:true, size:[44,44]` | **PASS ۴/۴** |
| dock با عکس همپوشانی ندارد | `cv.bottom <= dock.top` | **PASS ۴/۴** |
| chip ابعاد: dir=ltr، `۱۲۰۰ × ۹۰۰`، بیرون عکس | `overlapsImage=false` | **PASS ۴/۴** |
| حین drag: شبکه + scrim | `grid=true, cropVisible=true` | **PASS ۴/۴** |
| برش ۱:۱ واقعی | dims `۹۰۰ × ۹۰۰`؛ گیرنده **900×900** | **PASS ۴/۴** |
| برش ۱۶:۹ واقعی | گیرنده ≈ 16:9 | **PASS ۴/۴** |
| چرخش ظریف ۱۰° بدون لبهٔ خالی | **1091×721**، `emptyCorners=0` | **PASS ۴/۴** |
| undo/redo | undo→`۱۲۰۰ × ۹۰۰`، redo→`۹۰۰ × ۹۰۰` | **PASS ۴/۴** |
| مقایسه با اصل (نگهداشتن) | visibleDuring=true، hiddenAfter=true | **PASS ۴/۴** |
| سانسور واقعاً نقاشی میکند | میانگین پیکسل ۹×۹ تغییر کرد | **PASS ۴/۴** |
| کارایی | max frame **1.3–2.7ms** (bodies ≤1280px) | **PASS ۴/۴** |
| console بدون خطا | ۰ | **PASS ۴/۴** |

## چکها

| چک | نتیجه |
|---|---|
| `scripts/test-editor-v3.js` (۴ قطعه) | **52/52 PASS** |
| `python scripts/check-public-encoding.py` | **۰ مشکل** |
| `node scripts/test-theme.js` | **11/11 PASS** |
| `node --check` (photo-editor.js / app.js / icons.js) | PASS |
| `sw.js` | `vortex-v317`, `app.js?v=253`, `photo-editor.js?v=8`, `style.css?v=212`, `icons.js?v=96` |

## صادقانه

1. بازرسی چشمی تصویر ممکن نبود؛ همه با `elementFromPoint`/هندسه/پیکسل تأیید شدند. ۲۴ اسکرینشات ذخیره شد.
2. تست سانسور با رویدادهای `PointerEvent` مصنوعی انجام شد (چون `page.mouse` روی emulation لمسی پایدار نبود)؛ نتیجه: پیکسل واقعاً تغییر کرد.
3. فیلتر و تنظیم (مرحله ۲) عمداً ساخته نشد.
4. چرخش ظریف روی canvas محدود به ۱۲۸۰px است (برای کارایی)؛ کیفیت خروجی برای چت کافی است.
5. `.pe-crop-circular` (ویرایشگر آواتار قدیمی) دستنخورده باقی ماند.