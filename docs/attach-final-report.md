# گزارش نهایی — بازطراحی منوی پیوست (Telegram-like Attach Menu)

تاریخ: 2026-11-16  
محدوده: پیاده‌سازی/اصلاح منوی پیوست Composer، اتصال نوار وضعیت «متصل شد/در حال اتصال»، مسیرهای واقعی ارسال برای گالری/فایل/موقعیت/مخاطب/موسیقی، اعتبارسنجی آپلود، و تست/شواهد.

> محدودیت مهم گزارش: طبق دستور «✅» فقط با مدرک استفاده شده است. موارد ناقص/محدودیت محیطی صریحاً در بخش «موارد ناقص/محدودیت‌ها» آمده‌اند.

## 1) ممیزی Step 0 (قبل از ساخت)

جدول کامل: [`docs/attach-step0-audit.md`](attach-step0-audit.md)

| گزینه (UI) | نوع پیام/رفتار | Endpoint / مسیر ارسال | وضعیت |
|---|---|---|---|
| گالری (عکس/ویدیو) | `image` / `gif` / `video` / `album` (چند رسانه) + کپشن اختیاری | `POST /api/upload` (auth, multipart) → WS `type:"message"` با `kind` متناظر و `src`; چند رسانه: `kind:"album"` با `album[]` | واقعی/پیاده‌سازی‌شده |
| فایل (سند) | `file` (document) با نام/حجم/MIME | `POST /api/upload` → WS `kind:"file"` (`src,name,size,mime`) | واقعی/پیاده‌سازی‌شده |
| موقعیت | `location` با `geo{lat,lng,label}` | انتخابگر نقشه `window.VXMapOpenPicker` یا `navigator.geolocation` → WS `kind:"location"` (`lat,lng,label`) | واقعی/پیاده‌سازی‌شده |
| مخاطب | `contact` (کارت مخاطب) با `contact{username,name,...}` و پروجکشن حریم خصوصی | WS `kind:"contact"` + `contact`; enrich سرور: `projectContactFor`/`enrichMsg(Batch)` (فیلتر شماره/عکس سیستم‌کاربر طبق `canSeeField`) | واقعی/پیاده‌سازی‌شده (gap قبلی برطرف شد) |
| موسیقی | `audio` (پلیر) با `name`,`duration`,`size`,`mime` | `POST /api/upload` → WS `kind:"audio"` (`src,name,size,duration,mime`)؛ استخراج duration سمت کلاینت | واقعی/پیاده‌سازی‌شده (قبلاً به‌اشتباه `voice` بود) |
| Poll | `poll` | WS `kind:"poll"` | در منوی پیوست اضافه نشد (خارج از خواسته/منوی نهایی؛ گزینه تزئینی اضافه نشده) |

استانداردهای تکمیلی: drag&drop و paste تصویر حفظ شد؛ آپلود چند فایل/آلبوم پشتیبانی شد؛ اعتبارسنجی نهایی MIME/حجم/نام فایل سمت سرور انجام می‌شود.

## 2) تغییرات اصلی پیاده‌سازی

- **UI منو:** پاپ‌اور دسکتاپ/وب بالای دکمه کلیپ (۲۰۰–۲۴۰px، لیست عمودی آیکن+لیبل، glass/blur، سایه نرم، انیمیشن ۱۸۰ms scale+opacity، anchor-aware/RTL-aware)، و Bottom Sheet موبایل `<720px` (هندل، backdrop تیره، گرید آیکن، drag-down، safe-area). بستن با کلیک بیرون/Esc/انتخاب، ناوبری کیبورد، ARIA `menu/menuitem`، بازگشت فوکوس.
- **گالری:** انتخاب چندتایی، مودال پیش‌نمایش با کپشن/حذف، فشرده‌سازی تصویر سمت کلاینت (`prepImage`)، پیشرفت و لغو آپلود، ارسال آلبوم.
- **فایل:** ارسال به‌صورت document با نام/حجم/نوع، محدودیت پلن (۳۰MB عادی/۱۰۰MB پرمیوم) سمت کلاینت + اعمال نهایی سرور.
- **موقعیت:** انتخابگر نقشه (`VXMapOpenPicker`) یا geolocation، پیام‌های فارسی روشن برای رد/عدم دسترس/timeout، ارسال و رندر کارت موقعیت (`.vxloc`).
- **مخاطب:** انتخاب از مخاطبین محلی، ارسال WS `kind:"contact"`، رندر `.contact-card`؛ سرور شماره/آواتار مخاطبِ کاربر سامانه را per-viewer بر اساس حریم خصوصی فاز ۱ فیلتر می‌کند.
- **موسیقی:** فایل صوتی به‌صورت `audio` با نام و مدت‌زمان، رندر پلیر `.audio-card` (ضبط صدا جداگانه همچنان `voice`).
- **نوار وضعیت اتصال (Step 3):** `#conn-bar` بالای محتوای چت/صفحه (`public/index.html`)، route شدن toastهای اتصال به آن، «متصل شد» با fade خودکار ~۲ ثانیه؛ روی composer/منو قرار نمی‌گیرد.
- **نسخه/کش:** `public/sw.js` → `vortex-v303`، bump version کوئری‌ها در `index.html` (`style.css?v=203`, `app.js?v=240`).

فایل‌های اصلی تغییر یافته (uncommitted): `public/app.js`, `public/style.css`, `public/index.html`, `public/sw.js`, `server.js` (+ اسکریپت‌ها/اسناد تست).

## 3) جدول نهایی گزینه‌ها

| گزینه | Endpoint / نوع پیام | تست | نتیجه | مقادیر واقعی (خلاصه مدرک) |
|---|---|---|---|---|
| منوی پیوست (ساختار/رفتار) | UI (`#attach-pop`, `#attach-backdrop`) | Playwright v2: ساختار پاپ‌اور دسکتاپ و bottom-sheet موبایل، ARIA، RTL، Esc+بازگشت فوکوس، بستن بیرون/Backdrop، reduced-motion | **PASS** | `docs/attach-test-results-v2.json` (64/66). نمونه: `menu-desktop-1440-*` و `menu-mobile-390-*` PASS، `kbd-esc-*` PASS، `close-outside-*` PASS (شامل موبایل بعد اصلاح)، `rtl-*` PASS، `reduced-motion-desktop-1440-*` PASS. |
| گالری (عکس/ویدیو/آلبوم) | `POST /api/upload` → WS `image/gif/video/album` | Playwright v2: باز شدن مودال پیش‌نمایش (کپشن/کنترل‌ها) + ارسال چندرسانه‌ای و دریافت توسط کاربر دوم؛ اسکرین‌شات‌ها در ۶ ترکیب | **PASS** | `gallery-preview-*` PASS و `gallery-send-*` PASS برای ۱۴۴۰/۷۶۸/۳۹۰ × روشن/تاریک (نمونه actual: `{"previewVisible":true}`, `{"hasMedia":true,...}`). شواهد: `*-gallery-preview.png`, `*-gallery-received.png`. |
| فایل (سند) | `POST /api/upload` → WS `kind:"file"` | Playwright v2: انتخاب فایل، ارسال document، دریافت توسط کاربر دوم (نام/نمایش فایل) در ۶ ترکیب | **PASS** | `file-send-*` PASS در هر ۶ ترکیب (نمونه: `{"hasFile":true,"text":"hello.txt..."}`). شواهد: `*-file-sent.png`, `*-file-received.png`. |
| موقعیت | `VXMapOpenPicker`/geolocation → WS `kind:"location"` | Playwright v2: باز شدن گزینه موقعیت، تأیید ارسال از پیکر نقشه (`.vxmp-send`)، دریافت کارت `.vxloc` توسط کاربر دوم در ۶ ترکیب | **PASS** | `location-send-*` PASS در هر ۶ ترکیب (نمونه: `{"hasLoc":true,...}`). شواهد: `*-location-sent.png`, `*-location-received.png`. پیام‌های خطای فارسی برای denial/unavailable/timeout در کد پیاده‌سازی شده (`handleLocationShare`). |
| مخاطب | WS `kind:"contact"` + پروجکشن سرور | شواهد ترکیبی: v2 (پاسخ گزینه/پیکر) + تست اصلاحی هدفمند `scripts/test-contact-evidence.js` (seed صحیح `vx_contacts_<username>`)، باز شدن پیکر، انتخاب، ارسال، دریافت `.contact-card` توسط کاربر دوم | **PASS (با مدرک اصلاحی)** | `docs/contact-evidence.json`: `desktop-1440-light` و `mobile-390-dark` هر دو `{"picker":true,"picked":true,"hasCard":true,...}`. شواهد: `desktop-1440-light-contact-picker-evidence.png`, `desktop-1440-light-contact-sent-evidence.png`, `desktop-1440-light-contact-received-evidence.png`, `mobile-390-dark-contact-*-evidence.png`. توجه: در v2 دو مورد desktop به‌دلیل کلید seed اشتباه در اسکریپت FAIL ثبت شد (اسکریپت، نه قابلیت) — جزئیات در موارد ناقص. |
| موسیقی | `POST /api/upload` → WS `kind:"audio"` | Playwright v2: ارسال فایل صوتی، دریافت به‌صورت پلیر `.audio-card` با عنوان/نام در ۶ ترکیب | **PASS** | `music-send-*` PASS در هر ۶ ترکیب (نمونه: `{"hasAudioCard":true,"title":"sample.mp3",...}`). شواهد: `*-music-sent.png`, `*-music-received.png`. مدت‌زمان (`duration`) سمت کلاینت استخراج و در payload ارسال می‌شود. |
| امنیت آپلود (سرور) | `POST /api/upload` (auth, rate/quota, allowlist MIME, magic-bytes, filename تصادفی امن) | تست‌های HTTP خودکار در v2: فایل بیش‌ازحد، magic/MIME ناسازگار، نام فایل path traversal | **PASS** | v2 security: oversized `status:400 {"error":"فایل حداکثر حجم مجاز است"}`؛ fake MIME/magic mismatch `status:400 {"error":"محتوای فایل با نوع اعلامی مطابقت ندارد"}`؛ traversal filename `status:200` با `url:/uploads/1794833895317-...txt`, `name:"evil.txt"`, `safe:true` (نام/مسیر ذخیره‌سازی تصادفی و امن، بدون `..`). |

## 4) بررسی‌های خودکار/کیفیت

| بررسی | نتیجه | مدرک |
|---|---|---|
| `python scripts/check-public-encoding.py` | PASS | `Scanned: 37 files ... Total issues: 0` |
| `node scripts/test-theme.js` (پس از اصلاح) | PASS (11/11) | `screenshots/theme-final/results.json`, لاگ `docs/theme-test-after-attach.log` (`Passed: 11/11, Failed: 0/11`) |
| `node --check server.js` / `node --check public/app.js` / `node --check public/sw.js` | PASS | اجرای موفق بدون خطا |
| Playwright منوی پیوست v2 (۱۴۴۰/۷۶۸/۳۹۰، روشن/تاریک، ۲ کاربر) | **64/66 PASS** | `docs/attach-test-results-v2.json`, `docs/attach-test-v2.log` |
| تست اصلاحی مخاطب (هدفمند) | **PASS** | `docs/contact-evidence.json`, `docs/contact-evidence.log`, اسکرین‌شات‌های `*-contact-*-evidence.png` |
| نوار وضعیت اتصال بالای صفحه | PASS (شاهد) | `screenshots/phase1-attach/desktop-1440-light-conn-bar.png`, `desktop-1440-dark-conn-bar.png` |

## 5) شواهد اسکرین‌شات (فهرست)

پوشه: `screenshots/phase1-attach/` (۶۸ فایل پس از اجرای v2 + شواهد تکمیلی)

- **منو بسته/باز (هر ۶ ترکیب viewport/theme):** `*-menu-closed.png`, `*-menu-open.png` برای `desktop-1440-{light,dark}`, `tablet-768-{light,dark}`, `mobile-390-{light,dark}`
- **Reduced motion (دسکتاپ):** `desktop-1440-light-reduced-motion-open.png`, `desktop-1440-dark-reduced-motion-open.png`
- **فایل:** `*-file-sent.png`, `*-file-received.png` (۶ ترکیب)
- **موسیقی:** `*-music-sent.png`, `*-music-received.png` (۶ ترکیب)
- **موقعیت:** `*-location-sent.png`, `*-location-received.png` (۶ ترکیب)
- **گالری پیش‌نمایش/دریافت:** `*-gallery-preview.png`, `*-gallery-received.png` (۶ ترکیب)
- **مخاطب (v2 پیکر/پاسخ):** `*-contact-picker.png` (۶ ترکیب)
- **مخاطب (شاهد اصلاحی ارسال/دریافت کارت):** `desktop-1440-light-contact-picker-evidence.png`, `desktop-1440-light-contact-sent-evidence.png`, `desktop-1440-light-contact-received-evidence.png`, `mobile-390-dark-contact-picker-evidence.png`, `mobile-390-dark-contact-sent-evidence.png`, `mobile-390-dark-contact-received-evidence.png`
- **نوار اتصال:** `desktop-1440-light-conn-bar.png`, `desktop-1440-dark-conn-bar.png`

سایر شواهد مرتبط تم: `screenshots/theme-final/*`

## 6) بازبینی امنیتی آپلود/جریان‌ها (خلاصه `/security-review`)

محدوده بررسی: `POST /api/upload`, `POST /api/profile/avatar`, `POST /api/profile/background`, `POST /api/gif/ingest`, سرو مسیر `/uploads`، و جریان کلاینت ارسال پیوست.

- **احراز هویت و دسترسی:** مسیرهای آپلود با `auth` محافظت شده‌اند؛ سرو `/uploads` auth-gated است (در صورت نبود کاربر معتبر 401/محدودیت). ✅
- **اعتبارسنجی نوع/محتوا:** `multer` fileFilter بر اساس allowlist MIME، بررسی magic-bytes (`verifyMagicBytes`) نسبت به MIME اعلامی، و رد ناسازگاری‌ها. برای GIF ingest، محدودیت host allowlist (SSRF mitigation)، فقط https/443، محدودیت اندازه/redirect، و بررسی magic-bytes GIF. ✅ (شاهد تست mismatch = رد 400).
- **محدودیت اندازه/نرخ:** محدودیت پلن (۳۰/۱۰۰MB)، rate-limit و quota/شمارنده روزانه سمت سرور؛ محدودیت جداگانه avatar (5MB). ✅ (شاهد تست oversize = رد 400).
- **نام فایل/Path traversal:** نام فایل ذخیره‌سازی تصادفی (`Date.now()-randomBytes` + پسوند از نگاشت MIME) در مسیر مقصد ثابت (`UPLOAD_DIR`)؛ نام اصلی کاربر فقط به‌صورت metadata محدود (`slice(0,80)`) برگردانده می‌شود. ✅ (شاهد تست traversal: URL/نام ذخیره امن).
- **اسکن محتوای مشکوک تصویر:** `flagSuspiciousUpload` دادهٔ پنهان متنی در PNG/JPEG را علامت‌گذاری/گزارش می‌کند (کنترل دفاعی). ℹ️
- **نکته نیازمند توجه (ریسک متوسط/نیاز به تأیید):** در `projectContactFor` (پیام `contact`، سرور) برای کاربر غیرسیستمی در صورت خطای `canAccess` مقدار `allowed = true` در نظر گرفته می‌شود (fallback). در حالت عادی منطق دسترسی اعمال می‌شود، اما بهتر است fallback پیش‌فرض «عدم دسترسی» باشد تا در خطاهای غیرمنتظره نشتی رخ ندهد. این مورد خارج از تغییرات ظاهری منو اما مرتبط با مسیر contact اضافه‌شده در همین تسک است.
- **یافته بحرانی/قابل بهره‌برداری با اطمینان بالا (در محدوده بررسی‌شده):** موردی مشاهده نشد.

## 7) موارد ناقص/محدودیت‌ها (شفاف)

1. **دو FAIL در `docs/attach-test-results-v2.json` (هر دو contact، دسکتاپ روشن/تاریک):** ناشی از خطای اسکریپت تست v2 در seed مخاطب (استفاده از کلید `vx_contacts` به‌جای `vx_contacts_<username>`). قابلیت ارسال/دریافت کارت مخاطب با شواهد اصلاحی `docs/contact-evidence.json` و اسکرین‌شات‌های `*-contact-*-evidence.png` تأیید شد.
2. **«نوار عکس‌های اخیر» موبایل:** در وب/مرورگر امکان دسترسی واقعی به recent photos دستگاه وجود ندارد؛ ساختار UI/اسلات best-effort در شیت موبایل لحاظ شده اما محتوای واقعی recent-strip از گالری سیستم پر نمی‌شود (محدودیت پلتفرم وب).
3. **شواهد لحظه‌ای پیشرفت/لغو آپلود گالری:** UI و منطق (نوار پیشرفت، دکمه لغو/abort، کپشن، حذف آیتم) پیاده‌سازی شده‌اند و مودال پیش‌نمایش تصویربرداری شده، اما ثبت اسکرین‌شات میانهٔ transition حالت progress/cancel در تست خودکار قطعی انجام نشد.
4. **پوشش دقیق «هر گزینه باز/انتخاب» به‌صورت اسکرین‌شات مجزای تک‌گزینه در هر ۶ ترکیب:** منوی باز در هر ۶ ترکیب تصویربرداری شده و جریان‌های انتخاب/ارسال/دریافت هر گزینه با شواهد مجزا ثبت شده‌اند؛ اسکرین‌شات جداگانه صرفاً از state hover/focus هر آیتم منو برای تک‌تک گزینه‌ها در همه ترکیب‌ها تولید نشده است.
5. **اجرا در مرورگر/کانال واقعی نصب‌شده:** تست‌ها با Playwright (`channel: 'chrome'`, headless) اجرا شدند؛ رفتار لمسی واقعی دستگاه فیزیکی متفاوت از شبیه‌سازی است (touch emulation انجام شد).

## 8) وضعیت نهایی

- پیاده‌سازی خواسته‌های اصلی منو/جریان‌های گالری، فایل، موقعیت، مخاطب، موسیقی و جابه‌جایی نوار وضعیت اتصال انجام شد؛ شواهد خودکار و تصویری برای بخش عمدهٔ سناریوها موجود است.
- دو مورد FAIL در گزارش v2 مربوط به اسکریپت تست مخاطب بود و با شواهد اصلاحی پوشش داده شد؛ محدودیت‌های محیطی/وب صریحاً اعلام شده‌اند.
- فایل‌های تم/Skins & Themes بدون تغییر ظاهری عمدی در این تسک باقی مانده‌اند و تست تم 11/11 PASS است.


---

## Post-run check
- `node --check public/app.js`/`server.js`/`sw.js`: PASS
- `python scripts/check-public-encoding.py`: 0 issues (PASS)
- `node scripts/test-theme.js`: **11/11 PASS** (`screenshots/theme-final/results.json`)
- Attach Playwright v2 (`docs/attach-test-results-v2.json`): **64/66 PASS**; 2 FAILs are contact cases caused by wrong localStorage seed key in v2 script. Contact send/receive verified with corrective targeted evidence (`docs/contact-evidence.json`, `docs/contact-evidence.log`, `screenshots/phase1-attach/*contact*-evidence.png`).
- Security upload tests in v2: **PASS** (oversize rejected, fake MIME/magic mismatch rejected, traversal filename sanitized/safe). Brief security review notes included in final report; one medium follow-up noted for contact projection fallback behavior.
- Final deliverables: `docs/attach-step0-audit.md`, `docs/attach-final-report.md`, `docs/attach-test-results-v2.json`, `docs/contact-evidence.json`, screenshots in `screenshots/phase1-attach/` and `screenshots/theme-final/`. Server restarted earlier to load updated `server.js`. No commit/push performed.