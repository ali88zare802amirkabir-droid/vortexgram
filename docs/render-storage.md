# ذخیرهسازی رسانه در Render — راهنمای تنظیم

## وضعیت فعلی (شواهد)

- `docs/storage-audit.json`: R2 تنظیم نشده، دیتابیس محلی `data/db.json`، ۴۲۹ فایل روی دیسک، ۲۶۵ مرجع، فقط ۱ فایل گمشده (`test-voice.ogg`)، صفر آواتار گمشده.
- `/api/health` → `mediaStorage: "local-filesystem"`, `durableMedia: false`, `durableHint: "ephemeral — media is lost on redeploy/restart"`.
- سرور هنگام استارت در production هشدار بلند چاپ میکند:
  `*** WARNING: R2 not configured — uploaded images/voice/avatars will be lost on every Render deploy/restart. ***`

**علت ۴۰۴ها:** دیسک کانتینر Render موقتی است؛ بعد از redeploy / خواب و بیداری، فایلهای `public/uploads/*` پاک میشوند، در حالی که رکورد پیام/کاربر در دیتابیس باقی میماند. کد حذف آواتار فقط `av-*` و آنهم پس از بررسی مرجع حذف میکند (`server.js:removeAvatarFile`) — عامل ۴۰۴ها نیست.

## دیتابیس

- با `DATABASE_URL` → Postgres (`server/db/repositories.js`) پایدار است.
- بدون آن → `data/db.json` محلی (روی Render موقتی). **برای production حتماً Postgres تنظیم کنید.**

## متغیرهای محیطی لازم (بدون درج رمز)

```
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
R2_PUBLIC_BASE=https://<your-r2-domain-or-custom-domain>
PUBLIC_ORIGIN=https://<your-app>.onrender.com
ALLOWED_ORIGINS=https://<your-app>.onrender.com
DATABASE_URL=postgres://...
```

رمزها را فقط در Render Dashboard → Environment وارد کنید، نه در مخزن.

## مسیر بعد از تنظیم R2

1. آپلود: `durableUpload` → `PutObjectCommand` به `uploads/<filename>`؛ اگر `R2_PUBLIC_BASE` تنظیم باشد URL مستقیم ذخیره میشود، وگرنه `/uploads/...` از طریق پروکسی احرازهویتده سرو میشود.
2. سرو: `r2Proxy` → `GetObjectCommand` با پشتیبانی `Range` (206 / `Content-Range` / `Accept-Ranges`). تستشده در کد.
3. حذف امن: `removeAvatarFile` → `DeleteObjectCommand` فقط برای `av-*` و فقط زمانی که جای دیگری ارجاع نشده باشد.
4. هنگام R2، فایل موقت محلی حذف میشود.

## تست بعد از تنظیم

- `GET /api/health` → `mediaStorage: "cloudflare-r2"`, `durableMedia: true`, `r2PublicBase: true`.
- آپلود آواتار → آدرس `https://...`، رفرش → همچنان موجود.
- `GET /uploads/<name>` با Range → 206.
- حذف آواتار قدیمی → 404 روی شیء R2.
