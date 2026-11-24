# Security Review: مهاجرت رمز به bcrypt (ضمیمه ۴.۵٫۱)

**Scope:** `server.js` (`hash`, `setPassword`, `verifyPassword`, `/api/login`, `/api/skin`), `server/logger.js`, `server/db/repositories.js`، `scripts/test-password-migration.js`.

## Summary
- **Findings:** ۰ یافتهٔ HIGH CONFIDENCE باقیمانده؛ ۱ یافتهٔ MEDIUM (مقایسهٔ غیر زمان-ثابت هش قدیمی) شناسایی و در همان فاز رفع شد.
- **Risk Level:** Low (پس از رفع)
- **Confidence:** High (دادهها و مسیرها با اجرای واقعی بررسی شدند)

## بررسی موردبهورد درخواستشده

| مورد | وضعیت | شاهد |
|---|---|---|
| مهاجرت فقط **پس از** تأیید رمز موفق | ✅ | `verifyPassword()` تنها داخل بلاک `timingSafeEqual` موفق، `setPassword()` + `saveDB()` را صدا میزند. تست: `node scripts/test-password-migration.js` → `PASS … before:cab10a5… after:bcrypt$$2b$12$` |
| مقایسهٔ زمان-ثابت برای هش قدیمی | ✅ (پس از رفع) | قبل: `ph === hash(p,user.salt)` (مقایسهٔ عادی JS). بعد: `Buffer.from(ph,'hex')` و `crypto.timingSafeEqual(a,b)`؛ طولها برابر چک میشوند. |
| هش هرگز لاگ نشود | ✅ | `grep -R 'passHash\|pass_hash' server/**/*.js` تنها ۵ نتیجه در `repositories.js` (ذخیره/بارگذاری) و الگوی redaction در `logger.js:8`؛ هیچ فراخوانی `log.*` با هش وجود ندارد. |
| Rate limit ورود | ✅ | `authRateDbOk('login:'+clientIp(req),20,60*1000)` + `authLimiter` (max 5/15min، کلید: `req.body.username || req.user.username || IP`) نصبشده روی `/api/login`. شاهد: ۲۱ درخواست → ۲۰×200 سپس 429 (فاز ۴.۵). |
| هش قدیمی بدون salt | ⚠️ Needs Verification | در کد کنونی چنین کاربری را نمیتوان تأیید کرد چون `verifyPassword` نیاز به `user.salt` دارد. پیشنهاد: پرچم `passwordResetRequired=true` در رکورد کاربر و اجبار تغییر رمز (یا انقضای نشست و لینک بازنشانی) با پیام فارسی؛ **پیاده نشد** چون نیاز به تصمیم محصول/زیرساخت ایمیل دارد. |

## Finding رفعشده

### [SEC-001] مقایسهٔ غیر زمان-ثابت هش قدیمی (Medium — رفع شد)
- **Location:** `server.js` تابع `verifyPassword` (قبل از این فاز)
- **Confidence:** High
- **Issue:** مقایسهٔ `===` بر روی رشتهٔ هش SHA-256 قدیمی، timing side-channel ایجاد میکرد.
- **Impact:** مهاجم با اندازهگیری زمان پاسخ میتوانست هش قدیمی را تدریجاً حدس بزند (پس از دسترسی به رکورد کاربر).
- **Evidence (قبل):**
  ```js
  return user.passHash !== null && user.passHash === hash(p, user.salt);
  ```
- **Fix (بعد):**
  ```js
  const a = Buffer.from(ph, 'hex');
  const b = Buffer.from(hash(p, user.salt), 'hex');
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    setPassword(user, p); try { saveDB(); } catch (e) {} return true;
  }
  ```

## یافتهٔ مثبت (Design)
- bcryptjs@3.0.3 با cost=12، هش شامل salt تصادفی است (`bcrypt$<hash>`).
-argon2 نصب شده ولی در کد 사용 نمیشود → حذف از `package.json` پیشنهاد میشود (تا کنون فقط uninstall محلی انجام شد؛ در lockfile باقی است — **تأیید نشد**).

## چکها
- `node scripts/test-password-migration.js` → PASS (login موفق + ارتقا به bcrypt).
- `node node_modules/eslint/bin/eslint.js .` → ۰ خطا.
- `node --check server.js` → PASS.
- `python scripts/check-public-encoding.py` → ۰ مشکل.

## تأییدنشده
- رفتار دقیق timing در production (اندازهگیری واقعی کannel نیاز بهaبنچمارک خارج از محیط فعلی دارد).
- اجبار تغییر رمز برای هشهای بدون salt (پیشنهاد شد، پیاده نشد).
- حذف نهایی `argon2` از `package.json`/lockfile (نیاز به تأیید مالک).
