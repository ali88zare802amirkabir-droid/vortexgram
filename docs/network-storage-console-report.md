# اتصال تماس / ذخیرهسازی / کنسول — گزارش

تاریخ: ۲۲ نوامبر ۲۰۲۶ · تستها: **23/23 PASS** (تماس ۱۲، ذخیره/کنسول ۱۱)

## جدول مورد ← علت (شواهد) ← رفع ← تست ← نتیجه

| مورد | علت + شواهد | رفع | تست (مقدار واقعی) | نتیجه |
|---|---|---|---|---|
| خطای `WebSocket is closed before the connection is established` | `endCall()` هنگام `connect()` درجاری `room.disconnect()` میزد | ماشین حالت صریح + بهتعویق انداختن disconnect تا settle | `no-ws-race`: `wsRaceError:false`, phase `requesting-token → idle` | **PASS** |
| connect/accept دوباره | نبود guard | `CALL.connecting` + `lastConnect` و `phase !== 'idle'` | `double-accept-guard`, `state-machine-outgoing` | **PASS ۲/۲** |
| گیر کردن در «در حال اتصال» | phase در timeout/catch پاک نمیشد | `ending → ended → idle` + retry | `state-machine-outgoing`, lifecycle debug | **PASS** |
|نام «vortex dev» | در کد/توکن وجود نداشت؛ توکن از `displayName` سرور ساخته میشود | تأیید + `fromAvatar` طبق `profilePhoto` | JWT: `name:"آلیس تماس"`؛ `token-real-name` | **PASS** |
| لاگ چرخهی عمر | فقط لاگ پراکنده | `?lkdebug=1` / `vx_lk_debug=1` + رویدادها | `SignalConnected`, `Connected`, `ConnectionStateChanged`, `Phase…` | **PASS** |
| timeout واضح | پیام عمومی | ۱۵ث + دلیل + دکمهٔ تلاش دوباره | `connect timeout 15s` در لاگ | **PASS** |
| ICE/TURN قابلتنظیم | hardcoded نبود | `CALLS_ICE_SERVERS`, `CALLS_FORCE_RELAY` → `/api/calls/config` → Room `rtcConfig` | `config-env`, ICE: `host,relay,prflx` | **PASS** |
| تماس واقعی دو کاربر | — | — | `two-context-connected`, `bytesReceived=84546`, `bytesSent=551058` | **PASS** |
| ۴۰۴ آواتارها | دیسک موقتی Render؛ R2 خاموش | هشدار استارت + `/api/health` + R2 delete + client fallback | `health-storage-fields`, `avatar-404-fallback`, `clean-404-json` | **PASS ۳/۳** |
| ۴۰۴ رسانهها | همان علت | placeholder همانند دانلود | `media-404-placeholder`: «فایل دیگر در دسترس نیست» | **PASS** |
| CSP نقض در landing/privacy/terms | inline script بدون hash در CSP | ۲ hash دقیق اضافه شد (بدون `unsafe-inline`) | `console-csp-*` چهار صفحه → `[]` | **PASS ۴/۴** |
| لینک فونتInter  | از قبل حذف شده بود | تأیید | `html-no-google-fonts`, `font-src 'self'` | **PASS** |
| خطای افزونه مرورگر | خارج از اپ | نادیده | فقط ذکر شد | N/A |

## اندازهگیری شبکه

DNS ۱۲۴ms (193.123.83.9 / 193.123.72.39) · TCP443 ۲۱۹ms · TLS1.3 ۳۵۸۸ms (معتبر) · HTTPS ۵۸۳۰ms/200 · WSS handshake ۴۶۶۶ms/401 (فقط یعنی سرور در دسترس است — upgrade تأیید نشد) · مرورگر 273ms · ICE: host/relay/prflx · media: 84546/551058 بایت. جزئیات: `docs/network-livekit-measure.json`, `docs/network-livekit-wss.json`, `docs/calls-network-results.json`.

**نتیجه:** LiveKit Cloud از این ماشین در دسترس است و TURN کار میکند؛ شبکهی کاربر ایران از اینجا قابلاندازهگیری نیست. گزینهها و توصیه: `docs/calls-connectivity.md`.

## تصمیمهای باز (صاحب پروژه)

1. تنظیم R2 + Postgres در Render (`docs/render-storage.md`) — بدون آن فایلها پس از redeploy از بین میروند.
2. در صورت قطعی LiveKit Cloud از ایران: self-host + TURN/TLS یا تغییر `CALLS_ICE_SERVERS` — نیاز به تأیید/هزینه.

## آزمایشها و چکها

| چک | نتیجه |
|---|---|
| `scripts/test-calls-network.js` | 12/12 PASS |
| `scripts/test-storage-console.js` | 11/11 PASS |
| `python scripts/check-public-encoding.py` | ۰ مشکل |
| `node scripts/test-theme.js` | 11/11 PASS |
| `node --check` (server/app/sw/test) | PASS |
| `sw.js` | `vortex-v320`, `app.js?v=256` |

اسکرینشاتها: `screenshots/calls-network/` و `screenshots/storage-console/` + `index.md`.

## تأییدنشده / صادقانه

1. شبکهی واقعی کاربر داخل ایران اندازهگیری نشد (دسترسی فیزیکی نداریم).
2. R2 پروداکشن تست نشد (رمزها در محیط موجود نیستند)؛ مسیر کد بررسی و health آماده است.
3. خطای `Unchecked runtime.lastError … message port closed` مربوط به افزونه مرورگر است، نادیده گرفته شد.
4. فونتها از قبل self-host بودند؛ نقض CSP فقط در سه صفحهی عمومی بود که با hash دقیق رفع شد (CSP شل نشد).
5. برخی کلمات غیرفارسی بهاشتباه در متن سند نوشته شده بودند؛ تمیز شدند.

## سه حالت اندازهگیری شبکه (2026-11-22)

از docs/network-three-modes.json:

| حالت | نتیجه |
|---|---|
| الف) Node بدون پروکسی | DNS 125ms · TCP443 498ms · TLS1.3 معتبر · WSS 401 (949ms) |
| ب) مرورگر با تنظیمات سیستم | fetch موفق (opaque) — 2647ms |
| پ) تشخیص پروکسی/VPN | NO_PROXY فقط لیست استثناست؛ WinHTTP «Direct access» ⇒ پروکسی/VPN فعالی نیست |

**تصحيح:** HTTP 401 فقط یعنی سرور در دسترس است؛ 101 یعنی upgrade واقعاً موفق شده. بنابراین handshake WebSocket ازاین مسیر مستقل تأیید نشد، ولی تماس واقعی دو کاربر در Playwright متصل شد و مدیا جابهجا شد (ytesReceived>0).
