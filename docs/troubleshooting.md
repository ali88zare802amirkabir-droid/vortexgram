# عیبیابی

## سرور بالا نمیآید

| پیام لاگ | علت | رفع |
|---|---|---|
| `FATAL: Missing required env vars in production` | `PUBLIC_ORIGIN` یا `ALLOWED_ORIGINS` خالی | در Render Environment ست کنید |
| `FATAL: production without durable storage` | `DATABASE_URL` یا R2 ناقص | متغیرها را کامل کنید یا `ALLOW_EPHEMERAL=1` فقط تست |
| `DEGRADED MODE ... WILL be lost` | حالت موقتی باuo| produção واقعی نیست | ذخیرهساز پایدار تنظیم کنید |
| `DATABASE_URL env required` (دستورات migrate) | migration فقط روی Postgres کار میکند | `export DATABASE_URL=...` سپس اجرا |

## ۴۰۴ رسانهها

- `/uploads/*` احرازهویت میخواهد (401 بدون توکن) — عمدی است.
- فایل گمشده → JSON تمیز `{"error":"پیدا نشد"}`؛ کلاینت آواتار را با گرادیان جایگزین میکند و رسانه placeholder «فایلدیگر در دسترس نیست» میدهد.
- علت رایج production: دیسک موقتی Render بدون R2.

## تماس

- `WebSocket is closed before the connection is established` → race قدیمی کلاینت؛ اکنون disconnect تا settle شدن connect به تعویق میافتد (`CALL.phase`).
- `اتصال ... برقرار نشد` → timeout ۱۵ث؛ دکمهٔ «تلاش دوباره».
- LiveKit Cloud از/شبکه ایران قابلاندازهگیری از این ماشین نبود — [`docs/calls-connectivity.md`](calls-connectivity.md).

## Service Worker

- نسخهٔ قدیمی بعد از deploy → `sw.js` cache name را bump بزنید و query تمام assetها (`?v=`) را بالا ببرید.
- رفرش ناخواسته حین تماس/آپلود/پیشنویس → اکنون فقط توست «نسخهی جدید آماده است» نمایش میدهد.

## تستها

- `npm run db:migrate` نیاز به `DATABASE_URL` دارد؛ بدون آن `DATABASE_URL env required` میدهد (تأییدشده).
- برخی تستهای `npm test` به Embedded Postgres/سرور محلی وابستهاند و در محیط فاقد آنها شکست میخورند — «محدودیت محیط»، نه نقص کد.

## اسرار

اگر متوجه رویداد فوری درhistory شدید، [`docs/data-safety-report.md`](data-safety-report.md) را ببینید.
