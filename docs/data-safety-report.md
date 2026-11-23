# ایمنی داده و مخزن — ممیزی

تاریخ: ۲۳ نوامبر ۲۰۲۶ · مخزن: `vortexgram` (**PUBLIC** طبق `gh repo view`)

| مورد | شواهد | نتیجه |
|---|---|---|
| ۱a. فایلهای حساس ردیابیفعلی | `git ls-files` ← `.env`:none، `data/db.json`:none، `*.sessions.json`:none، `public/uploads/`:none؛ **اما ۲۹ فایل `android/app/src/main/assets/public/uploads/*` (آواتار/رسانه realtime، ۲۱٫۹MB) ردیابی میشد** | **PASS** بعد از untrack |
| ۱b. تاریخچه | `git log --all -- data/db.json` ← ۱۳ کامیت از `1ec80b3` (۲۰۲۶-۰۸-۲۵) تا حذف در `c574c81` (۲۰۲۶-۰۹-۲۸). `.env` و session هرگز در تاریخچه نبودهاند | **FAIL (تاریخچه آلوده)** — نیاز به تصمیم صاحب پروژه |
| ۱c. FROM ردیابی + gitignore | ۲۹ فایل با `git rm --cached` خارج شدند؛ `.gitignore` شامل `data/`, `.env*`, `*.sessions.json`, `uploads/`, `android/.../uploads/`, `screenshots/`, `output/` | **PASS** |
| ۱d. اسکریپت بررسی | `scripts/check-repo-secrets.js` در `npm test` → `OK — tracked files: 896` | **PASS** |
| ۲. fail-fast production | تست: بدون `DATABASE_URL`/R2 → exit 1 + `FATAL: production without durable storage`؛ با `ALLOW_EPHEMERAL=1` → بالا آمد + health `status:"degraded", degraded:true` + هشدار بلند | **PASS** |
| ۳. مسیر Postgres | فقط بررسی استاتیک: `poolFromEnv`SSL/reconnect، migration ۰۰۰۱–۰۰۰۷، ایندکس `idx_messages_room_time (conversation_id, time)`، جدول `sessions(expires_at)` | **تأیید نشد (محیط)** — بدون Postgres/Docker، npm نصب معیوب |
| ۴. مهاجرت JSON→PG | `scripts/migrate-json-to-pg.js` dry-run پیشفرض، idempotent (`ON CONFLICT DO NOTHING`)، بدون حذف منبع؛ تست با داده ساختگی ۲ کاربر/۲ پیام → PASS | **PASS** (dry-run؛ --apply بدون PG تست نشد) |
| ۵. R2 | اسکریپت مهاجرت dry-run (۴۲۹ فایل/۲۴۹MB)؛ کد `r2Proxy` Range/206 و `DeleteObjectCommand` موجود | **تأیید نشد** — MinIO/S3 محلی در دسترس نیست |
| ۶. پشتیبان | `docs/backup.md` شامل pg_dump/R2 sync/بازیابی | **نوشته شد** — بازیابی عملی تست نشد |
| ۷. SW update | بیکار→رفرش خودکار؛ تماس/آپلود/پیشنویس→توست «نسخهی جدید آماده است» + دکمه «بارگذاری مجدد» | **PASS ۵/۵** |

## تصمیمهای باز (صاحب پروژه — بدون اجرا)

1. **چرخش رازها**: نشستها (JWT/session token)، `LIVEKIT_API_KEY/SECRET`، کلیدهای R2، کلیدهای AI — چون مخزن PUBLIC است و `data/db.json` حاوی داده واقعی در تاریخچه بوده است.
2. **پاکسازی تاریخچه**: `git filter-repo` یا BFG حذف `data/db.json` و ۲۹ فایل آپلود از تمام کامیتها، سپس force-push و اطلاعرسانی به همکاران.
3. **باطل کردن تمام نشستهای فعلی** پس از چرخش.
4. **سرویسدهنده Postgres/R2**: تنظیم `DATABASE_URL` + R2 در Render؛ در غیر این صورت سرور production بالا نخواهد آمد (ALLOW_EPHEMERAL فقط تست).

## چکها

- `python scripts/check-public-encoding.py` → ۰ مشکل
- `node scripts/test-theme.js` → 11/11
- `node --check` → PASS
- `sw.js` → `vortex-v322`, `app.js?v=258`, `pwa.js?v=6`
- `npm test` → شامل `check-repo-secrets.js` (PASS)؛ سایر شکستها pre-existing و محیطیاند (Postgres/Embedded در دسترس نیست)

## تأییدنشده / صادقانه

1. Postgres و R2 پروداکشن قابلدسترس نیستند — تست E2E روی آنها انجام نشد.
2. `npm install` در این محیط خراب است (`make-fetch-happen/cache/policy.js`) بنابراین نصب pg-mem/MinIO ممکن نشد.
3. بازیابی پشتیبان عملی اجرا نشد.
4. متن تاریخچه فقط با `git log` بررسی شد؛ محتوای دقیق `data/db.json` در کامیتهای قدیمی خوانده نشد (برای جلوگیری از افشای داده واقعی). فرض امن: حاوی داده کاربران بوده است.
