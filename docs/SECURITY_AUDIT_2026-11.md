# 🔒 گزارش ممیزی امنیتی VORTEXGRAM (نسخه جدید)

**تاریخ:** ۲۰۲۶/۱۱/۰۷  
**شاخه:** security/audit  
**وضعیت:** فقط ممیزی — هیچ کدی تغییر نکرده است.

---

## خلاصه ۱۰ خطی (برای کاربر غیرفنی)

این گزارش یک بازبینی امنیتی کامل از پروژه VORTEXGRAM است. مشکلات اصلی: (۱) داده‌های کاربران (شماره تلفن، هش رمز، پیام‌ها) در تاریخچه گیت ذخیره شده‌اند و هر کسی به مخزن دسترسی داشته باشد می‌تواند آن‌ها را ببیند؛ (۲) کد OTP در حالت توسعه در پاسخ API و لاگ سرور چاپ می‌شود؛ (۳) WebSocket بدون Origin header اتصال را می‌پذیرد که امکان حمله CSWSH را فراهم می‌کند؛ (۴) CSP به ws: و wss: هر میزبانی اجازه می‌دهد؛ (۵) اندروید کلاینت اجازه ترافیک HTTP (cleartext) می‌دهد؛ (۶) توکن‌های نشست در پایگاه داده به صورت plaintext ذخیره می‌شوند؛ (۷) noOtpEnabled می‌تواند بدون OTP ورود بدهد؛ (۸) devCodeEnabled در حالت توسعه همیشه کد OTP را برمی‌گرداند؛ (۹) نرخ‌محدودیت فقط در حافظه است و با ری‌استارت ریست می‌شود؛ (۱۰) گزارش قبلی (SECURITY_AUDIT.md) برخی موارد را "رفع شده" علامت زده اما هنوز باز هستند. توصیه فوری: پاک‌سازی داده‌ها از تاریخچه گیت و تنظیم متغیرهای محیطی در production.

---

## جدول یافته‌ها

### بحرانی (CRITICAL)

| # | شدت | فایل:خط | توضیح | سوءاستفاده | اثبات |
|---|------|---------|-------|-----------|-------|
| C-001 | بحرانی | `data/db.json` (git-tracked) | داده‌های کاربران (شماره، هش رمز، پیام‌ها) در تاریخچه گیت | هر کسی با دسترسی به مخزن می‌تواند تمام داده‌ها را ببیند | `git ls-files data/` → 3 فایل ردیابی‌شده |
| C-002 | بحرانی | `public/uploads/*` (git-tracked) | فایل‌های آپلودی کاربران در git | لو رفتن تصاویر، ویس‌ها و فایل‌های خصوصی | `git ls-files public/uploads/` → 100+ فایل |
| C-003 | بحرانی | `server.js:754` | کد OTP در حالت dev در لاگ سرور چاپ می‌شود | در production بدون KAVENEGAR_KEY، کد ورود در لاگ سرور قابل مشاهده است | `console.log('[SMS] no KAVENEGAR_KEY — dev mode, code:', text)` |

### بالا (HIGH)

| # | شدت | فایل:خط | توضیح | سوءاستفاده | اثبات |
|---|------|---------|-------|-----------|-------|
| H-001 | بالا | `server.js:4777` | WebSocket بدون Origin header اتصال را می‌پذیرد (CSWSH) | مهاجم می‌تواند از صفحه وب خود به WebSocket سرور متصل شود و داده‌ها را بخواند/ارسال کند | `if (!origin) return true;` در `originAllowed()` |
| H-002 | بالا | `server.js:1001` | CSP `connect-src` به `ws:` و `wss:` هر میزبانی اجازه می‌دهد | مهاجم می‌تواند اتصال WebSocket به هر سروری برقرار کند | `let connectSrc = "'self' blob: ws: wss:";` |
| H-003 | بالا | `server.js:56` | `devCodeEnabled` در حالت توسعه همیشه کد OTP را برمی‌گرداند | اگر NODE_ENV=development در production تنظیم شود، کد OTP در پاسخ API لو می‌رود | `devCodeEnabled = !HIDE_CODE \|\| !IS_PROD \|\| ...` |
| H-004 | بالا | `server.js:62` | `noOtpEnabled` بدون OTP ورود می‌دهد | اگر VX_NO_OTP=1 در production تنظیم شود، بدون OTP ورود ممکن است | `const noOtpEnabled = String(process.env.VX_NO_OTP || '').trim() === '1';` |
| H-005 | بالا | `android/.../AndroidManifest.xml` | `usesCleartextTraffic="true"` + network_security_config cleartext | MITM حمله روی ترافیک HTTP | `<base-config cleartextTrafficPermitted="true">` |
| H-006 | بالا | `android/.../AndroidManifest.xml:5` | `allowBackup="true"` | داده‌های اپ در بکاپ Android ذخیره می‌شود | `android:allowBackup="true"` |
| H-007 | بالا | `server.js:541` | توکن‌های نشست در DB به صورت plaintext ذخیره می‌شوند | اگر DB لو برود، تمام نشست‌ها قابل سرقت هستند | `sessions.set(token, record)` بدون هش |
| H-008 | بالa | `capacitor.config.json` | URL سرور هاردکد شده | تغییر سرور نیاز به rebuild دارد | `"url": "https://66ae722b68435c.lhr.life"` |

### متوسط (MEDIUM)

| # | شدت | فایل:خط | توضیح | سوءاستفاده | اثبات |
|---|------|---------|-------|-----------|-------|
| M-001 | متوسط | `server.js:1206` | مقایسه کد OTP با `!==` (نه constant-time) | timing attack برای حدس کد OTP | `if (rec.code !== code) return res.status(401)...` |
| M-002 | متوسط | `server.js:413-422` | rate-limit فقط در حافظه | ری‌استارت = ریست rate-limit | `const wsRateLimits = new Map();` |
| M-003 | متوسط | `public/app.js:20` | توکن در localStorage ذخیره می‌شود | XSS می‌تواند توکن را از localStorage بخواند | `localStorage.getItem('ft_token')` |
| M-004 | متوسط | `server.js:987-1019` | هدرها دستی تنظیم شده، بدون helmet | route جدید ممکن است هدرها را فراموش کند | هدرها در middleware تنظیم شده |
| M-005 | متوسط | `server.js:1657` | LiveKit token TTL پیش‌فرض (6 ساعت) | توکن طولانی‌مدت برای تماس | `accessToken.addGrant({ room, roomJoin, canPublish, canSubscribe })` بدون ttl |
| M-006 | متوسط | `server.js:169` | `phoneAuthDisabled = false` هاردکد | غیرفعال‌سازی phone auth نیاز به تغییر کد دارد | `const phoneAuthDisabled = false;` |
| M-007 | متوسط | `public/app.js:10671` | لاگ خطای `/api/me` ممکن است اطلاعات حساس را لو دهد | stack trace در console مرورگر | `console.error('init: /api/me failed', e)` |

### پایین (LOW)

| # | شدت | فایل:خط | توضیح | سوءاستفاده | اثبات |
|---|------|---------|-------|-----------|-------|
| L-001 | پایین | `server.js:754` | کد OTP در dev mode در لاگ سرور چاپ می‌شود | در development، کد در console سرور قابل مشاهده است | `console.log('[SMS] no KAVENEGAR_KEY — dev mode, code:', text)` |
| L-002 | پایین | `server.js:1021` | HSTS فقط وقتی HTTPS باشد تنظیم می‌شود | در HTTP، HSTS تنظیم نمی‌شود | `if (req.secure || req.headers['x-forwarded-proto'] === 'https')` |

### بررسی‌نشده

| مورد | دلیل |
|------|------|
| `npm audit` با شبکه | npm audit نیاز به دسترسی به registry دارد (mirrors.cloud.tencent.com not found) |
| `npm audit --offline` | 0 آسیب‌پذیری یافت شد، اما ممکن است بسته‌های قدیمی باشد |
| Capacitor WebView debugging | پوشه android/ در .gitignore است و بخشی از مخزن نیست |
| Database SSL | نیاز به بررسی تنظیمات PostgreSQL در production |
| Rate-limit با Redis | فقط In-memory rate-limit بررسی شد |
| E2EE claims | FEATURES.md می‌گوید E2EE "DEFER" است و نباید ادعا شود — privacy.html به درستی می‌گوید E2EE وجود ندارد |
| `.env.example` tracked in git | فایل tracked است اما فقط placeholders دارد (بدون مقادیر واقعی) |

---

## مقایسه با گزارش قبلی (SECURITY_AUDIT.md)

گزارش قبلی چند مورد را "رفع شده" علامت زده که هنوز باز هستند:
- **C-001/C-002**: داده‌های کاربران و فایل‌های آپلودی هنوز در git ردیابی می‌شوند
- **H-002**: capacitor.config.json هنوز URL هاردکد دارد (اما allowNavigation محدود شده)
- **M-003**: توکن هنوز در localStorage است (گزارش قبلی می‌گوید "رفع نشد")
- **M-004**: آپلود فایل اکنون magic bytes را بررسی می‌کند (بهبود یافته)
- **M-005**: CSRF token هنوز وجود ندارد

موارد جدید در این ممیزی:
- CSWSH vulnerability (H-001)
- CSP connect-src بسیار باز (H-002)
- devCodeEnabled/noOtpEnabled risks (H-003, H-004)
- Android cleartext traffic (H-005)
- Android allowBackup (H-006)
- Session tokens in plaintext (H-007)
- Hardcoded server URL (H-008)
- OTP timing attack (M-001)
- LiveKit token TTL (M-005)

---

## توصیه‌های فوری

1. **پاک‌سازی git history** (C-001, C-002) — فوراً
2. **تنظیم VX_HIDE_CODE=1 در production** (H-003, L-001)
3. **غیرفعال‌سازی noOtpEnabled در production** (H-004)
4. **محدود کردن CSP connect-src** (H-002)
5. **رفع CSWSH** (H-001) — اضافه کردن Origin check سخت‌گیرانه
6. **غیرفعال‌سازی cleartext traffic در Android** (H-005)
7. **غیرفعال‌سازی allowBackup** (H-006)
8. **هش‌کردن session tokens در DB** (H-007)
9. **تنظیم LiveKit token TTL** (M-005)
10. **استفاده از constant-time comparison برای OTP** (M-001)

---

*این گزارش فقط ممیزی است — هیچ کدی تغییر نکرده است.*
