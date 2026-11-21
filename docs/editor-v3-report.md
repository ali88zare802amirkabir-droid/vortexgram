# ویرایشگر عکس — مرحله ۱ (برش، چرخش، تاریخچه) + پولیش

تاریخ: ۲۱ نوامبر ۲۰۲۶

## شواهد

| مرحله | نتایج | اسکرینشات |
|---|---|---|
| V2 (اجرای قبلی) | `docs/editor-v3-results.json` — **52/52 PASS** | `screenshots/editor-v3/` (24 PNG) |
| پولیش (این مرحله) | `docs/editor-polish-results.json` — **54/54 PASS** | `screenshots/editor-polish/` (24 PNG) |
| فهرست پولیش | `screenshots/editor-polish/index.md` | ZIP: `screenshots/editor-polish-screenshots.zip` |
| فیکسچرها | `tests/fixtures/` | شامل `censor-detail.png` (متن + بافت) |

همهٔ تستها در ۱۴۴۰ و ۳۹۰ × روشن/تاریک، `deviceScaleFactor: 2`، با `elementFromPoint`، هندسه و استایل محاسبهشده اجرا شدند.

---

## الف) رفع مشکلات V2 (مرحله قبل)

| # | مشکل | رفع |
|---|---|---|
| 1 | عکس تا لبه، پنل روی عکس، دستگیرهها بریده | stage با حاشیه ۲۴px + canvas fit با px؛ dock جدا در grid؛ دستگیرهٔ ۴۴×۴۴ |
| 2 | متن برش روی عکس + ترتیب RTL | chip ابعاد به dock، `dir=ltr` |
| 3 | scrim/شبکه نبود | evenodd + شبکهٔ ۳×۳ هنگام drag/چرخش |
| 4 | فقط چرخش ۹۰° | ۹۰° چپ/راست + برگردان + چرخش ظریف ±۴۵° |
| 5 | اسلایدر ناهماهنگ | `.pe-range` توکاندار |

---

## ب) پولیش مرحله ۱ — ۹ مورد

| # | مورد | وضعیت | شاهد |
|---|---|---|---|
| 1 | تم `--editor-*`，تیره در هر دو تم، کنتراست | ✅ | توKENها در `design-system.css`؛ `modal=rgb(11,18,38)`, `top=dock=rgb(8,14,28)`, `stage=rgb(6,10,20)` — **یکسان در light/dark**؛ کنتراست متن 16.28، آیکون 8.56، ابزار 17.12 (≥4.5/≥3) |
| 2 | کاشیهای قلم: آیکون یکتا + برچسب، هماندازه، پالت ۵×۲ | ✅ | ۷ آیکون منحصربهفرد `[pencil, pen-tool, paintbrush, sparkles, highlighter, eye-off, eraser]`؛ آیکون بالای برچسب؛ عرض/ارتفاع برابر؛ ۱۰ رنگ دقیقاً ۲ ردیف ۵تایی |
| 3 | WYSIWYG: برش/چرخش رویbase اعمال، تب قلم همان ابعاد | ✅ | برش ۱:۱ → chip `۹۰۰ × ۹۰۰` → تب قلم: canvas 900×900، aspect=1، chip همان، قاب برش مخفی |
| 4 | مقایسه: دکمهٔ چشم + tooltip، برچسب فقط هنگام نگهداشتن | ✅ | `title="نگه دارید تا اصل را ببینید"`؛ برچسب قبل hidden، حین pointerdown visible، بعد hidden؛ Space/لمس طولانی حفظ شد |
| 5 | حذف قاب سفید (canvas + پیشنمایش دیالوگ) | ✅ | `border-top-width=0px` در canvas؛ img پیشنمایش `border=0`؛ حلقه فقط هنگام فوکوس |
| 6 | chip ابعاد: letter-spacing عادی، × واقعی، ارقام فارسی | ✅ | `dir=ltr`, `unicode-bidi=isolate`, `letter-spacing=normal`, متن `۱۲۰۰ × ۹۰۰` |
| 7 | نوار ابزار مورد: inset 8px RTL، پسزمینه توکنی | ✅ | `top=8`, `inset-inline-end=8` (چپ در RTL)؛ `background=color(srgb …/0.62)`؛ حذف `rgb(217,58,73)` پررنگ |
| 8 | فیکسچر سانسور + assertion + اسکرینشات ۴× | ✅ | انحرافمعیار 71.7 → 48.76؛ پیکسل قرمز 2057 → 12173؛ `*-censor-before/after.png` |
| 9 | بررسی/بازنویسی.report | ✅ | فایل سالم UTF-8 (بدون markup خراب)؛ اینجا دوباره و کامل نوشته شد |

### ریشهٔ باگ اضافی کشفشده در حین پولیش

پس از bake کردن برش هنگام رفتن به تب قلم، `commit()` چون `crop` کامل و `ink/mask` خالی بودند تصور میکرد «ویرایشی نشده» و **فایل اصلی ۱۲۰۰×۹۰۰** را ارسال میکرد. رفع: پرچم `baseChanged` به state، snapshot/undo و منطق خروجی اضافه شد (`reset` آن را خاموش میکند). شاهد: گیرنده ۹۰۰×۹۰۰.

---

## ج) جدول تست پولیش (شاهد واقعی)

| assertion | شاهد | نتیجه |
|---|---|---|
| editor tokens + یکسانی تمها | مقادیر بالا، برابر در light/dark | PASS ۶/۶ |
| contrast | 16.28 / 8.56 / 16.28 / 17.12 | PASS ۴/۴ |
| pen tiles | ۷ آیکون یکتا، هماندازه، آیکون بالا | PASS ۴/۴ |
| palette 5×2 | ۱۰ رنگ، ۵ ستون، ۲ ردیف | PASS ۴/۴ |
| WYSIWYG crop→pen | 900×900 در تب قلم | PASS ۴/۴ |
| compare button | title + label حین نگهداشتن | PASS ۴/۴ |
| no white frame | border=0px | PASS ۴/۴ |
| dims chip | ltr/isolate/normal/۱۲۰۰ × ۹۰۰ | PASS ۴/۴ |
| dialog toolbar | inset 8 + bg توکنی | PASS ۴/۴ |
| censor blur | sd 71.7 → 48.76 | PASS ۴/۴ |
| pen color | reds 2057 → 12173 | PASS ۴/۴ |
| receiver-square | 900×900 | PASS ۴/۴ |
| console بدون خطا | ۰ | PASS ۴/۴ |

---

## د) چکها

| چک | نتیجه |
|---|---|
| `scripts/test-editor-polish.js` (۴ قطعه) | **54/54 PASS** (شامل ۲ assertion میانتمی) |
| `scripts/test-editor-v3.js` | **52/52 PASS** (اجرای قبلی) |
| `python scripts/check-public-encoding.py` | **۰ مشکل** |
| `node scripts/test-theme.js` | **11/11 PASS** |
| `node --check` (app/photo-editor/icons/sw) | PASS |
| `sw.js` | `vortex-v318`, `app.js?v=254`, `photo-editor.js?v=9`, `style.css?v=213`, `design-system.css?v=19` |

---

## هـ) صادقانه

1. بازرسی چشمی تصویر در این محیط ممکن نبود؛ تمام موارد با `elementFromPoint`، هندسه و استایل محاسبهشده تأیید شدند. ۲۴ اسکرینشات پولیش ذخیره شد.
2. تست سانسور/قلم با `PointerEvent` مصنوعی اجرا شد (`page.mouse` روی emulation لمسی پایدار نبود).
3. فیلتر و تنظیم (مرحله ۲) عمداً ساخته نشد.
4. پیکسلهای قرمز «پیش از قلم» در فیکسچر نویزی وجود دارند (رنگ غالب قرمز است)؛ assertion بر **افزایش معنادار** آنها تمرکز دارد، نه صفر بودن مبدأ.
5. حلقهٔ فوکوس canvas فقط هنگام `focus-within` ظاهر میشود؛ در حالت عادی هیچ قابی وجود ندارد.
6. `.pe-crop-circular` (ویرایشگر آواتار قدیمی) دستنخورده باقی ماند.
