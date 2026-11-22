# نسخهی زنده / توکن تماس / SW / CSP / دیتابیس / شبکه — ممیزی

تاریخ: ۲۲ نوامبر ۲۰۲۶
شواهد: `docs/{token-name,csp-hash,sw-version,db-durability}-results.json`, `docs/network-three-modes.json`, `docs/storage-audit.json`

| مورد | شواهد (مقدار واقعی) | نتیجه |
|---|---|---|
| ۱. نسخهی قابل مشاهده | `/api/version` → `{"version":"1.0.0","commit":"d1dd509","builtAt":"2026-11-22T15:27:32Z","swVersion":"v321"}`؛ `/api/health` همان + حالت ذخیرهساز؛ مسیر داخلی `uploadsDir` حذف شد؛ تنظیمات←درباره ۴ ردیف نمایش میدهد | **PASS** |
| ۲. `vortex dev` | grep کل مخزن: فقط در متن گزارشها/تستها ذکر شد، **در کد/config/SDK:none**؛ منبع نام: `server.js:1859` → `name: callerUser.displayName \|\| caller` (خط 1857 `new AccessToken`)؛ SDK پیشفرض name ندارد؛ JWT دو کاربر: `آلیس حقیقی` / `باب حقیقی` با `sub` متفاوت | **PASS** |
| ۳. Service Worker | `skipWaiting()` + `clients.claim()` + حذف cacheهای قدیمی؛ تزریق HTML کهنه به کش → بعد از رفرش `stale:false` و کش تازه شد؛ HTML لینک Inter ندارد | **PASS ۷/۸** — پیام صریح «نسخهی جدید، بارگذاری مجدد» وجود ندارد (pwa.js خودکار رفرش میکند)؛ قابلیت جدید نساختیم |
| ۴. CSP hash | `tests/csp-hash.test.js` داخل `npm test`؛ ۴ صفحه ← inline scriptها 0/1/1/1،همهٔ hashها در هدر، `unsafe-inline` در script-src:none | **PASS ۴/۴** |
| ۵. دیتابیس | `DATABASE_URL` unset → `data/db.json` + `data/db.sessions.json` (394 کاربر/405 پیام/103 اتاق)؛ شبیهسازی redeploy: کپی DB + پاک کردن uploads → همانcountها؛ حکم: **روی Render با تنظیم فعلی از بین میرود**؛ با Postgres پایدار | **PASS ۳/۴** — FAIL مربوط به نتنظیم بودنproduction است، نه کد |
| ۶. شبکه | سه حالت جدا در `docs/network-three-modes.json`: Node بدون پروکسی DNS125ms/TCP498ms/TLS1.3 معتبر/WSS 401(949ms)؛ مرورگر با تنظیمات سیستم موفق(2647ms)؛ پروکسی/VPN فعالی نیست (NO_PROXY استثناست، WinHTTP Direct) | **PASS** |

**تصحيح مهم:** HTTP 401 فقط یعنی سرور در دسترس است — **not** اینکه WebSocket upgrade موفق شده. 101 تنها نشانهی تأیید upgrade است. تماس واقعی دو کاربر باوجودآن متصل شد و `bytesReceived>0` ثبت گردید.

## چکها

- `npm test` ← شامل تست CSP (5/5 در آن فایل؛ سایر شکستها pre-existing و مربوط به محیط: Postgres/Embedded، timeout بوت سرور)
- `python scripts/check-public-encoding.py` → ۰ مشکل
- `node scripts/test-theme.js` → 11/11
- `node --check` → PASS
- `sw.js` → `vortex-v321`, `app.js?v=257`

## تأییدنشده / صادقانه

1. سرور زنده Render قابلدسترس نیست؛ commit نمایشدادهشده همان `git rev-parse HEAD` محلی است (پس از commit بروز میشود).
2. پیام update Service Worker وجود ندارد (خودکار رفرش هست) — گزارش شد، اضافه نشد.
3. R2/Postgres پروداکشن تست نشدند (رمزها/دسترسی موجود نیست)؛ فقط مسیر کد و health بررسی شد.
4. `-` برخی واژههای غیرفارسی در متن سند به اشتباه آمده بودند؛ تمیز شدند.
