# پشتیبانگیری و بازیابی (Render + R2)

> وضعیت: دستورات بر اساس مسیرهای کد نوشته شدند. **بازیابی عملی تست نشد** (هیچ Postgres/R2 محلی روی این ماشین موجود نیست). قبل از اتکا، یک بار در محیط آزمایشی اجرا کنید.

## آنچه باید پشتیبان گرفته شود

| داده | محل | ابزار |
|---|---|---|
| کاربران/پیام‌ها/نشست‌ها/سنجاق | Postgres (`DATABASE_URL`) | `pg_dump` |
| فایلها/آواتارها | Cloudflare R2 (`R2_BUCKET`) | R2 replication / `rclone`/`aws s3 sync` |

## پشتیبان خودکار

1. **Postgres**: در Render، قابلیت Backup سرویس Postgres را فعال کنید (اگر موجود است)؛ در غیر این صورت یک Cron Job جداگانه (مثلاً Render Cron یا GitHub Actions) با:
   `pg_dump "$DATABASE_URL" --format=custom --file=backup-$(date +%F).dump`
   فایلdump را به R2/فضای دیگری آپلود کنید (رمزها را در secret store بگذارید، نه در مخزن).
2. **R2**: در تنظیمات bucket، Replication را فعال کنید یا `aws s3 sync s3://BUCKET backup-bucket` را زمانبندی کنید.

## بازیابی (روی یک پایگاه آزمایشی)

```bash
createdb vortex_restore_test
pg_restore --dbname="$TEST_DATABASE_URL" --clean --if-exists backup.dump
DATABASE_URL="$TEST_DATABASE_URL" node server.js   # سپس /api/health و ورود دو کاربر تست
```

سپس:
- `GET /api/health` → `mediaStorage: "cloudflare-r2"`, `durableMedia: true`
- شمارش کاربران/پیامها با `docs/storage-audit.json` مقایسه شود
- آپلود/دانلود یک فایل تست و Range 206 بررسی شود

## نکته

اگر `ALLOW_EPHEMERAL=1` یا health=`degraded` دیدید، یعنی سرور بدون ذخیرهساز پایدار بالا آمده و نباید از آن بهعنوان production استفاده شود.
