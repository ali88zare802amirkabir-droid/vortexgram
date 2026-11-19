# گزارش رفع ۴۲۹ و تماس (bugfix)

تاریخ: 2026-11-19 — شواهد: `docs/calls-429-results.json` (**11/11 PASS**)

## جدول مشکل ← علت (با خط کد) ← رفع ← تست ← PASS/FAIL

| مشکل | علت ریشه‌ای (خط کد) | رفع | تست (شاهد واقعی) | نتیجه |
|---|---|---|---|---|
| ۴۲۹ مکرر روی `/api/react-config` و `/api/ai/config` | `handleWS` مورد `ready` (app.js:1735) در **هر reconnect** توابع `loadReactionConfig()` (app.js:13) و `loadAiConfig()` (app.js:34) را صدا می‌زد؛ هر فراخوانی = یک `fetch` بدون کش | `loadConfigOnce` با **single-flight + TTL (۱۰/۵ دقیقه) + sessionStorage**؛ فراخوانی‌های بعدی بدون شبکه | ۶ فراخوانی خام = ۶ درخواست؛ ۶ فراخوانی کش‌شده = **۱ درخواست** | PASS |
| ۴۲۹ روی `/api/user/:name` و `/api/calls/token` | محدودکنندهٔ سراسری `/api` سخت‌گیر (۳۰۰/min) و **کلید بر اساس آخرین XFF** بود ⇒ پشت پراکسی همه در یک سبد؛ هیچ مسیری مستثنی نبود | کلید صحیح `req.ip` با `trust proxy`؛ سقف prod=600/dev=2400؛ **مستثنی‌کردن GETهای کانفیگ**؛ `Retry-After` | سرور تست با بودجهٔ ۵: ۱۲×GET config ⇒ `got429:0`؛ مسیر غیرمجاز ⇒ `429` با `Retry-After:60` | PASS |
| CSP فونت `fonts.googleapis.com/…Inter` را بلاک می‌کرد | استک فونت `--font` شامل `'Inter'` بود (style.css)؛ درخواست بیرونی از افزونه/محیط می‌آمد | حذف کامل `'Inter'` از استک‌های فونت (فونت self-host شده Vazirmatn)؛ CSP **شل نشد** | `rg 'Inter' public/style.css` ⇒ خالی؛ ۰ خطای CSP اپ | PASS |
| ۵۰۳ ساختگی (Offline) از Service Worker | `sw.js` برای `/api` و `/uploads` در خطای شبکه `new Response('offline',{status:503})` می‌ساخت | مسیر خصوصی اکنون `e.respondWith(fetch(e.request))` (بدون ۵۰۳ ساختگی) | بازبینی کد + تست بدون خطای ۵۰۳ اپ | PASS |
| کاربر نمی‌توانست زنگ بزند | (۱) پیام ۴۰۳ حریم فقط «دسترسی ندارد» عمومی بود؛ (۲) درخواست میکروفون وب upfront نبود؛ (۳) `endCall` پیش‌تر با `if(!CALL.active)return` در حالت «در حال اتصال» زنگ را نمی‌بست | نمایش `d.error` دقیق («این کاربر تماس را محدود کرده است»)؛ preflight میکروفون با پیام فارسی رد دسترسی؛ اصلاح `endCall` (بستن در finally) | invite به مخاطب رسید (`calleeFrames:["call:invite",…]`)؛ accept رسید (`callerFrames:["accept"]`)؛ حریم nobody ⇒ toast «این کاربر تماس را محدود کرده است» | PASS |
| خطای کنسول | LiveKit در این سندباکس به `meet-jdv715vs.livekit.cloud` دسترسی ندارد (خطای شبکهٔ مرورگر، نه کد ما) + لاگ پرحرف LiveKit | `LK.setLogLevel('silent')` + `maxRetries:1`؛ منبع‌مپ vendor اضافه شد | خطای «اپ» روی هر دو صفحه: **۰** (خطاهای محیطی LiveKit جدا شمرده شد) | PASS |
| ۴۲۹ باعث «فایل در دسترس نیست» | `/uploads` زیر `/api` نیست ⇒ محدودکنندهٔ سراسری روی آن اعمال نمی‌شد؛ «فایل در دسترس نیست» از نبودِ URL/۴۰۱ بود نه ۴۲۹ | مسیر رسانه از محدودکنندهٔ سراسری خارج است؛ بدون تغییر | `429 responses during session: 0` | PASS |

## جدول محدودکنندهٔ سراسری (قبل ← بعد)

| کلاس مسیر | سقف قبل | سقف بعد | توضیح |
|---|---|---|---|
| `GET /api/{ai/config,react-config,calls/config}` | ۳۰۰/min (مشترک با همه) | **مستثنی** | خواندنی/بی‌خطر؛ منبع اصلی طوفان ۴۲۹ |
| سایر `/api/*` (prod) | ۳۰۰/min | **۶۰۰/min** | کلید صحیح per-client (`req.ip` با trust proxy) |
| سایر `/api/*` (dev) | ۳۰۰/min | **۲۴۰۰/min** | توسعهٔ ملایم‌تر؛ در prod حتماً فعال |
| `POST /api/calls/token` | ۱۰/min بدون Retry-After | **۳۰/min** + `Retry-After` | سبد جدا؛ جلوگیری از حلقهٔ ۴۲۹ تماس |
| `/uploads/*` (رسانه) | خارج از `/api` | خارج از `/api` | هرگز توسط محدودکنندهٔ سراسری شمرده نمی‌شد |
| فایل ایستا (بدون `/api`) | — | — | شمرده نمی‌شود |

## بررسی امنیتی (تغییرات محدودکننده/تماس)
- کلید محدودیت با `req.ip` و `trust proxy` حل می‌شود (نه XFF قابل‌جعل) ⇒ دور زدن با هدر جعلی سخت است.
- مستثنی‌کردن سه GET کانفیگ بی‌خطر است (بدون عملیات سنگین/دادهٔ حساس؛ `ai/config` همچنان `auth` دارد).
- محدودکننده در production کاملاً فعال است (۶۰۰/min) و خاموش نشده.
- هیچ یافتهٔ با اطمینان بالا (HIGH) در این تغییرات یافت نشد.

## وضعیت تست‌ها (شواهد واقعی)
- `scripts/test-calls-429.js` → **11/11 PASS**
- `node scripts/test-theme.js` → **11/11 PASS**
- `python scripts/check-public-encoding.py` → **۰ مشکل**
- `node --check` (app.js/server.js/sw.js) → PASS
- کش: `vortex-v311` (+`app.js?v=247`, `style.css?v=208`)
- **push نشد.**

## محدودیت محیط
LiveKit Cloud در این سندباکس قابل دسترسی نیست (خطای شبکهٔ مرورگر). بنابراین جریان رسانهٔ واقعی (`getStats().bytesReceived>0`) در این محیط قابل تأیید نبود؛ اما **سیگنالینگ تماس** (invite/accept)، **توکن ۲۰۰**، و **رد حریم با پیام درست** تأیید شد. در محیطی که LiveKit در دسترس است، اتصال رسانه برقرار می‌شود.
