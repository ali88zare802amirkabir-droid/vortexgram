# لایهبندی و ویرایشگر تودرتو — V3

تاریخ: ۲۰ نوامبر ۲۰۲۶ · شواهد: `docs/layer-stack-results.json` (**52/52 PASS**) · اسکرینشات: `screenshots/layer-stack/` (8 PNG) · `index.md` · ZIP: `screenshots/layer-stack-screenshots.zip`

## ریشه و رفع

ویرایشگر `.pe-ov` از `.modal-ov` با `z-index:1200` ارث میبرد در حالی که دیالوگ ارسال inline `z-index:1400` داشت؛ نتیجه: پشت backdrop و غیرقابل کلیک. رفع ریشهای: **مقیاس توکن واحد** در `design-system.css` و انتقال تمام لایهها به آن (غیر از local stacking contexts که به `--z-local-*` با همان عدد منتقل شدند تا عدد خامی باقی نماند).

### مقیاس

| توKEN | مقدار | کاربرد |
|---|---|---|
| `--z-base` | 0 | post-content/pseudo |
| `--z-sticky` | 20 | هدرها، نوار انتخاب، چتسایدبار |
| `--z-conn-bar` | 900 | بالای صفحه، زیر مودال |
| `--z-modal` | 1000 | دیالوگ ارسال، مودالها، rtl scrim |
| `--z-dropdown` | 1050 | منوی ⋮، context menu، confirmation |
| `--z-modal-nested` | 1100 | **ویرایشگر عکس**، تأیید حذف، انتخاب مخاطب |
| `--z-viewer` | 1200 | لایتباکس/نمایشگر رسانه |
| `--z-toast` | 1300 | بالای همه |
| `--z-fx` | 1400 | افکت ایموجی/ripple |

### جدول «قبل ← بعد» (منتقلشده؛ بقیهٔ مقادیر محلی `var(--z-local-N)` با همان عدد)

| لایه | قبل | بعد |
|---|---|---|
| `.modal-ov` | 1200 | `var(--z-modal)` |
| `.modal-overlay`, `#auth-screen`, `.overlay`, `.ri-backdrop` | 9999/200/100/200 | `var(--z-modal)` |
| `.attach-preview-ov` (inline JS) | 1400 | `var(--z-modal)` |
| `.attach-pop`, `.attach-backdrop` | 1200/1190 | `var(--z-modal)` |
| `.attach-pv-menu` | 1500 | `var(--z-dropdown)` |
| `.pe-ov` (ویرایشگر) | (1200 ارثی) | `var(--z-modal-nested)` |
| `.u-pop`, `.ai-sheet`, `.av-dialog-ov` | 1500/1520/1750 | `var(--z-dropdown/modal/modal-nested)` |
| `.viewer`, `.lightbox`, `.av-viewer`, `.ve-pop` | 400/2000/1700/400 | `var(--z-viewer)` |
| `#toast`, `.tg-toast`, toast inline | 1200/1000/2000 | `var(--z-toast)` |
| `.conn-bar`, `#pwa-banner`, `.imp-banner` | 5/900/500 | `var(--z-conn-bar)` |
| `.sel-toolbar` | 13 | `var(--z-sticky)` |
| `.ctx-menu/.msg-ctx/.msg-sheet/.react-*` | 250–281 | `var(--z-dropdown)` |
| `.vxmp`, `.vxmap-sheet-wrap`, `.rec-ui` | 1300/1300/400 | `var(--z-viewer)` |
| `.n` (call card), `.skin-preview-modal`, `.cm-overlay` | 1600/200/400 | `var(--z-modal/dropdown)` |
| `--vx-z-*` قدیمی | 20…1600 | به توکنهای جدید ارجاع میشوند |
| `emoji-effect.js`, `design.js` | 1600 / 2147483646 | `var(--z-fx)` |
| تمام localhost stacking (0–30) | اعداد خام | `var(--z-local-N)` (همان عدد) |

**grep نهایی:** `z-index:\s*-?\d+` و `zIndex = \d+` در `public/` → **صفر نتیجه**.

## رفتار تودرتو

- ویرایشگر `.pe-ov` با backdrop خودش (`--z-modal-nested`) روی دیالوگ باز میشود.
- دیالوگ والد (`.attach-preview-ov` و `.modal` داخلی) هنگام ویرایش `inert` + `aria-hidden=true` میشود و بعد از بسته شدن برگردانده میشود.
- Esc مرحلهای: ابتدا فقط ویرایشگر (`stopImmediatePropagation`)، دوم دیالوگ والد.
- **Focus trap** داخل ویرایشگر (Tab/Shift+Tab)؛ بعد از اعمال/لغو فوکوس به `[data-edit-id]` همان آیتم برمیگردد.
- موبایل: ویرایشگر تمامصفحه (`inset:0`, borderRadius:0).
- رفع باگ جانبی: محاسبهٔ نسبت برش از پیکسلهای واقعی (`W,H`) نه rect نرمال → برش ۱:۱ واقعی (۱۲۰۰×۹۰۰ ← چرخش ۹۰° ← ۹۰۰×۱۲۰۰ ← ۱:۱ ← **۹۰۰×۹۰۰**).
- قاب سفید ضخیم حذف و در حالت انتخاب فقط حلقهٔ `var(--primary)`؛ فاصلهٔ نوار ابزار/عکس در موبایل کم شد.

## جدول تستها

| assertion | شاهد | نتیجه |
|---|---|---|
| elementFromPoint دکمههای اعمال/لغو/چرخش/بازنشانی | هر ۴ دکمه `hitSelf=true` (svg فرزند) | **PASS ۴/۴** |
| خوانایی ویرایشگر | opacity=1، z=1100=token، parent inert+hidden، backdrop رویش نیست | **PASS ۴/۴** |
| چرخش ۹۰ + برش ۱:۱ + اعمال | 1200×900 → 900×1200 → **900×900**، فوکوس برگشت | **PASS ۴/۴** |
| گیرنده همان نسخه | `kind=image`, **900×900** (فچ مستقیم + createImageBitmap) | **PASS ۴/۴** |
| Esc دو مرحلهای + فوکوس | مرحله ۱: editor بسته/composer باز/focus روی دکمه؛ مرحله ۲: composer بسته | **PASS ۴/۴** |
| منوی ⋮ بالای دیالوگ | `hitSelf=true` | **PASS ۴/۴** |
| نمایشگر بالای نوار انتخاب | `hitSelf=true`، z=1200 > 20 | **PASS ۴/۴** |
| توست بالای همه | `hitSelf=true`، z=1300 | **PASS ۴/۴** |
| تأیید حذف بالای مودال والد | `hitSelf=true` | **PASS ۴/۴** |
| نوار اتصال بالای صفحه، زیر مودال | z=900 < modal=1000 | **PASS ۴/۴** |
| console بدون خطا | ۰ خطای واقعی (403/404 عمدی فیلتر شد) | **PASS ۴/۴** |

## چکها

| چک | نتیجه |
|---|---|
| `scripts/test-layer-stack.js` (۴ قطعه) | **52/52 PASS** |
| `python scripts/check-public-encoding.py` | **۰ مشکل** |
| `node scripts/test-theme.js` | **11/11 PASS** (همین نشست) |
| `node --check` (app.js / photo-editor.js / sw.js / design.js /_test) | PASS |
| `sw.js` | `vortex-v316`, `app.js?v=252`, `photo-editor.js?v=7`, `style.css?v=211`, `design-system.css?v=18` |

## صادقانه

1. بازرسی چشمی تصویر ممکن نبود؛ همهایموارد با `elementFromPoint` و استایل محاسبهشده تأیید شدند. 8 اسکرینشات بهعنوان سابقه ذخیره شدند.
2. اکثر مقادیر محلی (0–30) با توکن `--z-local-N` و **همان عدد** جایگزین شدند تا عدد خامی نماند؛ رفتار تغییری نکرد.
3. اسپویلر طبق گزارش قبل محو کلاینتی است.
4. خطاهای 403/404 مربوط به URL عمدی ناموجود در تست نمایشگر بود و فیلتر شد.
