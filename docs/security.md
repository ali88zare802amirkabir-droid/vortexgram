# امنیت

## وضعیت فعلی (شواهد: `docs/data-safety-report.md`)

- مخزن **PUBLIC** است؛ `data/db.json` در ۱۳ کامیت قدیمی (۲۰۲۶-۰۸-۲۵ ← ۲۰۲۶-۰۹-۲۸) حضور داشته است. `.env` و sessionها هرگز ردیابی نشدند.
- ۲۹ فایل آپلود واقعی (آواتار/رسانه) در `android/app/src/main/assets/public/uploads` از ردیابی خارج شدند (`git rm --cached`)؛ فایلها از history حذف نشدند.
- `scripts/check-repo-secrets.js` در `npm test` اجرا میشود و الگوهای حساس را در فایلهای ردیابی شده بررسی میکند.

## تصمیمهای باز (بدون اجرا)

1. **چرخش رازها**: نشستها، `LIVEKIT_API_KEY/SECRET`، R2، AI keys.
2. **پاکسازی تاریخچه**: `git filter-repo`/BFG سپس force-push و اطلاعرسانی به همکاران.
3. **باطل کردن نشستها** پس از چرخش.

## کنترلهای فعلی

| حوزه | کنترل |
|---|---|
| احراز هویت | sessionها در Postgres (`expires_at`) یا فایلمربوط gitignored |
| مجوز چت | `canAccess()` در سرور تمام endpointها و WS |
| حریم | `canSeeField()` — فیلدهای ممنوع به کلاینت نمیرسند |
| CSP | `script-src` شامل self + hash دقیق inline scriptها (`tests/csp-hash.test.js`) |
| آپلود | احراز هویت، بررسی magic bytes، محدودیت حجم/تعداد، مسیر `/uploads/*` auth-gated |
| R2 | حذف فقط فایلهای `av-*` و بیمرجع (`removeAvatarFile`) |
| fail-fast | production بدون DB/R2 بالا نمیآید مگر `ALLOW_EPHEMERAL=1` |

## یافتهها

- خطای `Unchecked runtime.lastError … message port closed` مربوط به افزونه مرورگر است، نه اپ.
- اسپویلر محو کلاینتی است، نه رمزنگاری.
- متن ممنوعه: secretها را در `.env.example` یا مستندات ننویسید؛ همیشه `REPLACE_ME`.
