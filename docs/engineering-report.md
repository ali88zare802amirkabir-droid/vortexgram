# مهندسی و کیفیت کد — ممیزی

تاریخ: ۲۳ نوامبر ۲۰۲۶ ·git commit قبل از فاز: `61d35f4`

## ۱) ساختار پوشهها و فایلهای بزرگ

پیشنهاد (بدون بازسازیبازسازی گسترده تا موافقت شما):

```
public/           → SPA (app.js, style.css, tg/*, vendor/*، لوتی/فونتها جدا نگه داشته شوند)
server/           → سرور (server.js ریشه، server/db, server/* ماژولها)
ai/               → providerها و safety/quota
scripts/          → تستها ومهاجرتها (فعلاً مخلوط؛ پیشنهاد: scripts/tests و scripts/tools)
tests/            → node:test واحدی
docs/             → مستندات + reportهای اجرا (پیشنهاد: docs/archive/)
```

فایلهای بزرگ (اندازه واقعی):

| فایل | حجم | توصیهی شکستن (بدون اجرا) |
|---|---|---|
| `public/app.js` | 803 KB | به `app/core.js`, `app/chat.js`, `app/settings.js`, `app/calls.js` — فقط پس از تأیید |
| `.tmp-head-app.js` | 704 KB | فایل موقت gitignored؛ کاندید حذف (تأییدشما لازم است) |
| `public/vendor/livekit-client.umd.js` | 610 KB | vendor است؛ نباید لمس شود |
| `server.js` | 334 KB | به `server/routes/*` و `server/ws/*` — فقط پس از تأیید |
| `public/lottie/lottie.min.js` | 306 KB | vendor |
| `public/style.css` | 269 KB | به `design-system`, `components`, `layouts` — فقط پس از تأیید |
| `.tmp-head-style.css` | 202 KB | فایل موقت gitignored |
| `public/group-settings.js` | 125 KB | ماژول پنلها — فقط پس از تأیید |

**انجام نشد:** بازسازی ساختار بدون موافقتشما.

## ۲) ESLint + Prettier

- `eslint.config.mjs` (flat config، ESLint 10) + `@eslint/js`, `globals`
- `.prettierrc.json` + `.prettierignore`
- اسکریپتهای `lint`, `lint:fix`, `format`, `format:check` در `package.json`
- `npm run lint` ✅ بدون خطا.

خطاهای واقعی رفعشده (نه ساکت کردن):
1. `server.js:_delTimers` ثابت Comment شده بود و هنگام فیلتر history با `deleteMessages` ReferenceError میداد → بازگردانده شد.
2. `public/app.js` تعریف تکراری `renderExceptionPicker` / `renderExceptionPickerPage` → حذف نسخهٔ مرده (رفتار فعلی حفظ شد).
3. `public/app.js` دو تعریف `veRange2` → حذف نسخهٔ مرده.
4. `public/app.js` رادیکال `visState` با `const` و مقداردهی مجدد در runtime → `let`.
5. `public/app.js` دو `showControls` → حذف نسخهٔ мужه (رفتار فعلی حفظ شد).
6. `public/icons.js` کلیدهای تکراری `hash/wifi/scan` → حذف ۳ ورودی (融از rewritingbehavior جلوگیری شد).
7. `case 'message-ack'` دارای `const`بدون بلوک → بسته شدن case در `{}`.
8. `server.js` ایمپورت unused `getSignedUrl` حذف شد.

قواعد غیرگزارش_line فقط با مستندسازی خاموش شدند: `no-unused-vars` در client/server legacy (نامهای exportشده/ dead code)، `no-misleading-character-class` در regex ایموجی. `format:check` فعلاً ۱۰۱ فایل را پرچم میزند (فرمت تاریخی؛ reformats گسترده بدون موافقتشما انجام نشد).

## ۳) Logger ساختاریافته

- `server/logger.js`: سطوح `debug/info/warn/error` via `LOG_LEVEL`، خروجی JSON `{ts,level,scope,msg,meta}`.
- `redact()` کلیدهای `token|secret|password|phone|username|content|message|ip|...` را `[REDACTED]` میکند.
- 15 لاگ debug/server به loggerمهاجرت شدند؛ `[SMS] sending to <phone>` و `[map-buildings] username/coords` حذف شدند.
- `public/app.js`: `window.VXLog` + `callLog/callWarn` فقط scalarهای مجاز را لاگ میکنند (پیام/توکن هرگز).
- شاهد: `scripts/test-logger.js` → `PASS logger` (redaction + level gate). `npm test` شامل آن است.

## ۴) npm audit

| بسته | شدت | وضعیت قبل | وضعیت بعد |
|---|---|---|---|
| `@capacitor/android`, `@capacitor/cli` | critical/moderate | 8.5.x | ✅ 8.6.2 (غیر major) |
| `multer` | high | 2.2.0 | ✅ 2.5.0 (غیر major) |
| `proxy-addr` | critical | 2.0.7 | ✅ override 2.0.8 |
| `body-parser` | high | <1.20.9 | ❌ باقیمانده — رفع它需要 express 5 (major) |
| `glob`, `minimatch`, `qs`, `rimraf` | moderate | — | ❌ باقیمانده — transitive |

نتیجه: **critical 0** (از 2)، total 11 → 5.ها: `docs/npm-audit*.json`.
**تصمیم بازشما:** آیا ارتقاء `express` به 5 (major) تأیید میشود؟ بدون تأیید انجام نشد.

`package-lock.json` سالم: `npm ci --dry-run` → `up to date`.

## ۵) npm test — لیست تک تک شکستها (pre-existing)

منبع: `docs/npm-test-run.log`. نتیجه: **27 شکست**. طبقهبندی:

| تست | علت | دسته |
|---|---|---|
| ۷ تست `tests/db.test.js` | `ECONNREFUSED 127.0.0.1:55432` — Embedded Postgres بالا نیامد | محیطی |
| `bots: bot auth…` (12s) | server boot timeout (پورت مشترک در اجرای موازی) | محیطی/هارنس |
| `bots: bot accounts cannot log in…` | همان | محیطی/هارنس |
| `settings: defaults…` (12s) | همان | محیطی/هارنس |
| `aifeatures: transcribe refuses…` (15s) | همان | محیطی/هارنس |
| ۱۱ تست `ai-features` (403/428/503/200) | `.env` محلی providerهای AI را فعال میکند؛ تستها انتظار عدم تنظیم دارند + برخی endpointها رفتار متفاوتی دارند | مخلوط: عمدتاً آلودگی محیط + حداقل ۱ باگ رفتاری |
| `settings: privacy.lastSeen / presence` | «owner still sees own lastSeen» → `null !== 111111` | **باگ واقعی کد** |
| `calls: rate limit for WS call:invite` | `Unexpected server response: 403` (Origin/دسترسی هارنس) | محیطی/هارنس |
| `ws-ratelimit: 200 rapid attempts…` | در development `WS_HANDSHAKE_LIMIT_LOCAL` عمداً خیلی بالاست → 429 نمیشود | محیطی ( تعیین production لازم) |
| `security: OTP code NOT shown by default` | `ALLOW_DEV_OTP=1` در `.env` محلی | محیطی |
| `security: pages use strict script CSP…` | صفحات landing/privacy/terms دارای inline script با hash هستند؛ تست «هیچ inline» میخواهد | تعارض مشخصات قدیمی (باگ تست/کد) |
| `security: privacy page honestly discloses…` | متن صفحه فاقد عبارت مورد انتظار تست | باگ محتوایی (گزارش) |

`npm test` **قابل اجرا** است ولی سبز نیست — دلیل: موارد فوق. طبق قانونشما «محدودیت محیط دلیل رد نیست»: موارد باگ واقعی صریح لیست شدند و فقط لیست/توصیه شدند (تغییر رفتاری گسترده بدون موافقتشما).

## ۶) GitHub Actions

`.github/workflows/ci.yml`: lint + check-repo-secrets + encoding + test بر روی هر push/PR (Node 22، `npm ci`).

## چکها / ناتمام

- ✅ `npm run lint` · ✅ `scripts/test-logger.js` · ✅ `scripts/check-repo-secrets.js` · ✅ `npm ci --dry-run` · ✅ encoding ۰ (اجرای قبل)
- ❌ `npm run format:check` (۱۰۱ فایل تاریخی — نیاز به موافقتشما)
- ❌ `npm test` (27 شکست — جدول بالا)
- ❌ تأیید R2/Postgres عملی (زیرساخت خارجی)
