# VortexGram (URIDOX Messenger)

پیامرسان وب مبتنی بر Express + WebSocket با رابط RTL فارسی، تم نوی/طلایی URIDOX، تماس صوتی/تصویری (LiveKit)، آپلود رسانه (Cloudflare R2 یا دیسک محلی) و ذخیرهساز Postgres / فایل.

> مرحلهٔ فعلی: پایدارسازی production و مستندسازی. جزئیات ممیزی اخیر: [`docs/data-safety-report.md`](docs/data-safety-report.md)، [`docs/version-audit-report.md`](docs/version-audit-report.md).

## امکانات

- چت دو نفره/گروهی/کانال، پیامرسانی realtime از طریق WebSocket
- پیوست: عکس/ویدیو/فایل/صدا/موقعیت/مخاطب، پیشنمایش و ویرایشگر عکس (برش، چرخش، تاریخچه)
- واکنشها، ریپلای، فوروارد، سنجاق، ذخیرهشدهها، یادآوری، نظرسنجی/چکلیست
- تماس صوتی/تصویری با LiveKit، احترام به حریم `calls`
- حریم فاز ۱ (lastSeen/profilePhoto/bio/phone/...) اعمالشده در سرور
- پشتیبانی PWA/Service Worker، تم روز/شب، 여러 اسکین
- اعلان ترجمه/خلاصه و رباتها (اختیاری)

## اسکرینشات

> جای خالی: تصاویر در `screenshots/` (gitignored). جدول زیر را پس ازتهیه assetها پر کنید.

| حالت | مسیر |
|---|---|
| چت (تاریک) | `screenshots/theme-final/chat-dark-1440.png` |
| چت (روشن) | `screenshots/theme-final/chat-light-1440.png` |
| دیالوگ ارسال رسانه | `screenshots/send-dialog/` |
| ویرایشگر عکس | `screenshots/editor-v3/` |

## معماری

```mermaid
flowchart LR
  B[Browser SPA\public/app.js] -->|HTTP + WebSocket| S[Express server.js]
  S -->|SQL / snapshot| PG[(Postgres\nDATABASE_URL)]
  S -->|file fallback| F[(data/db.json\nمحلی — موقتی)]
  S -->|S3 API| R2[(Cloudflare R2\nرسانهها)]
  S -->|token + realtime| LK[LiveKit Server\nتماسها]
  SW[Service Worker\npublic/sw.js] -.-> B
  B --> SW
```

جزئیات: [`docs/architecture.md`](docs/architecture.md).

## پیشنیازها

- Node.js 20+ (توصیه: 22)
- اختیاری: Postgres (`DATABASE_URL`) و Cloudflare R2 برای production پایدار
- اختیاری: LiveKit Cloud یا self-hosted برای تماس

## نصب و اجرای محلی

```bash
git clone https://github.com/ali88zare802amirkabir-droid/vortexgram.git
cd vortexgram
cp .env.example .env
npm install
node server.js          # http://localhost:3000
```

> `npm start` معادل `node server.js` است. در محیط ما `\npm`自身 دچار خطای نصب شد؛ بنابراین اجرا با `node server.js` تأیید شده است (`GET /api/health` → 200).

در محیط development نیازی به Postgres/R2 نیست. در production سرور بدون آنها بالا نخواهد آمد مگر `ALLOW_EPHEMERAL=1` (فقط تست).

## متغیرهای محیطی

| نام | الزامی | توضیح | مثال بیخطر |
|---|---|---|---|
| `PORT` | خیر | پورت HTTP | `3000` |
| `NODE_ENV` | در production | حالت اجرا | `production` |
| `PUBLIC_ORIGIN` | بله (production) | origins رسمی برنامه | `https://example.onrender.com` |
| `ALLOWED_ORIGINS` | بله (production) | لیست origins مجاز WS | `https://example.onrender.com` |
| `TRUST_PROXY` | خیر | اعتماد به X-Forwarded-For پشتproxy | `1` |
| `DATABASE_URL` | بله (production) | connection string Postgres | `postgres://u:p@h:5432/db` |
| `R2_ACCOUNT_ID` | بله (production) | شناسه حساب R2 | `xxxx` |
| `R2_ACCESS_KEY_ID` | بله (production) | کلید API | `REPLACE_ME` |
| `R2_SECRET_ACCESS_KEY` | بله (production) | secret | `REPLACE_ME` |
| `R2_BUCKET` | بله (production) | نام bucket | `vortexgram-media` |
| `R2_PUBLIC_BASE` | خیر | دامنهٔ عمومی R2 | `https://pub-example.r2.dev` |
| `LIVEKIT_API_KEY` | خیر | کلید LiveKit | `REPLACE_ME` |
| `LIVEKIT_API_SECRET` | خیر | secret LiveKit | `REPLACE_ME` |
| `LIVEKIT_WS_URL` | خیر | آدرس WS تماس | `wss://project.livekit.cloud` |
| `CALLS_ICE_SERVERS` | خیر | JSON لیست ICE/TURN | `[{"urls":"stun:stun.example.org:3478"}]` |
| `CALLS_FORCE_RELAY` | خیر | فقط TURN | `0` |
| `KAVENEGAR_KEY` | خیر | SMS OTP | `REPLACE_ME` |
| `VX_HIDE_CODE` | خیر | پنهان کردن کد OTP | `1` |
| `ALLOW_EPHEMERAL` | خیر | فقط تست؛ production degraded | `1` |

<!-- کامل: .env.example -->

## دیپلوی Render

1. سرویس Docker با `render.yaml` و `Dockerfile`.
2. متغیرهای `PUBLIC_ORIGIN`/`ALLOWED_ORIGINS`/`TRUST_PROXY` و `DATABASE_URL` + چهار متغیر R2 را در Dashboard تنظیم کنید.
3. `GET /api/health` باید `status:"ok"` و `durableMedia:true` برگرداند.
4. جزئیات: [`docs/deployment.md`](docs/deployment.md)، [`docs/backup.md`](docs/backup.md).

## تستها

```bash
npm test                      # شامل بررسی اسرار مخزن و CSP hash
node scripts/test-theme.js    # 11/11
node scripts/test-failfast.js # fail-fast / degraded
```

> وضعیت محیط تست: `npm test` دارای شکستهای pre-existing وابسته به Postgres/Embedded است؛ جزئیات در [`docs/troubleshooting.md`](docs/troubleshooting.md).

## اسناد

[architecture](docs/architecture.md) · [deployment](docs/deployment.md) · [security](docs/security.md) · [api](docs/api.md) · [backup](docs/backup.md) · [troubleshooting](docs/troubleshooting.md) · [CONTRIBUTING](CONTRIBUTING.md) · [CHANGELOG](CHANGELOG.md)

## لایانس

فعلاً مشخص نشده — لطفاً در [`CONTRIBUTING.md`](CONTRIBUTING.md) نظر دهید تا فایل `LICENSE` اضافه شود.
