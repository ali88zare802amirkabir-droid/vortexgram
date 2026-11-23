# معماری

## نمای کلی

VortexGram یک SPA سمت کلاینت (`public/app.js`) است که با یک سرور Express (`server.js`) از طریق HTTP و WebSocket صحبت میکند. سرور مسئول احراز هویت، مجوزها، ذخیرهسازی و broadcast است.

```mermaid
flowchart TB
  UI[public/index.html + app.js] --> HTTP[REST /api/*]
  UI --> WS[WebSocket /ws]
  HTTP --> AUTH[auth / sessions]
  HTTP --> RULES[canAccess / canSeeField]
  RULES --> DB[(Postgres or data/db.json)]
  HTTP --> MEDIA[durableUpload + r2Proxy]
  MEDIA --> R2[(Cloudflare R2)]
  WS --> RELAY[broadcast / rooms]
  RELAY --> LK[LiveKit room]
  UI --> SW[sw.js cache]
```

## لایهها

| لایه | فایل | وظیفه |
|---|---|---|
| ورودی | `server.js` | Express، WebSocket، تمام endpointها، rate-limit، CSP |
| دیتابیس | `db.js`, `server/db/connection.js`, `server/db/repositories.js` | دو حالت: Postgres (`DATABASE_URL`) یا فایل `data/db.json` |
| migration | `server/db/migrations/000N_*` | اسکیما نسخهدار (0001..0007) |
| کلاینت | `public/app.js`, `public/style.css`, `public/tg/*` | رابط RTL، چت، ویرایشگر، پنلها |
| کش | `public/sw.js`, `public/pwa.js` | شبکه-first برای HTML، cache-first با `?v=`, update ایمن |
| رسانه | `/uploads/*` | پروکسی احرازهویتدار → R2 یا دیسک |

## جریان دادهها

- **پیام**: `doSend()` → WS `type:'message'` → سرور اعتبارسنجی → `db.messages[room]` + `broadcast` → کلاینتها.
- **رسانه**: آپلود `/api/upload` → `durableUpload` → R2 (یا دیسک) → URL پایدار در پیام.
- **تماس**: `/api/calls/token` → JWT LiveKit → `Room.connect()` → WS signal `call:invite/accept/end`.
- **حریم**: `canSeeField()` در سرور，「فقط_field مجاز» به کلاینت میرسد.

## محدودیتها

- بدون `DATABASE_URL` و R2، تمام دادهها روی دیسک کانتینر زندگی میکنند و با redeploy از بین میروند.
- سنجاق «فقط من» در `chatState.pinned` ذخیره میشود؛ سنجاق عمومی در جدول `pinned`.
- اسپویلر فقط محو کلاینتی است (رمزنگاری محتوا نیست).

## تصمیمهای باز

پاکسازی تاریخچه (دادهٔ واقعی در کامیتهای قدیمی `data/db.json`) و چرخش رازها — [`docs/data-safety-report.md`](data-safety-report.md).
