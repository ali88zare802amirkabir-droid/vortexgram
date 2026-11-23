# پنج باگ — بازتولید، ریشه، رفع، تست

تاریخ: ۲۳ نوامبر ۲۰۲۶ · محدوده: ۵ مورد درخواستشده · تمام شواهد از اجرای واقعی است.

## ۱) پنل پروفایل: باز میشود، با کلیک بسته میشود، اسکرول ندارد

- **بازتولید (قبل):** `elementFromPoint` مرکز `.vx-hero-name` → `DIV.tg-scrim-new` (panelZ=`1000`, scrimZ=`1000`)؛ کلیک داخل → `{"panelOpen":false}`. منبع: `docs/bugfix-three-report.md:15`.
- **ریشه:** `public/group-settings.css` هر دو لایه (panel و scrim) از `var(--z-modal)` استفاده میکردند و scrim بعد از panel به DOM اضافه میشد → scrim روی panel نقاشی و کلیکها را میخورد؛ قفل اسکرول også در مسیر بستهشدن آزاد نمیشد.
- **رفع:** scrim → `z-index: calc(var(--z-modal) - 1)`؛ بستن فقط X / Esc / کلیک بیرون، آزادسازی قفل در هر مسیر.
- **تست تازه (همین جلسه):** `node scripts/test-profile-panel.js` → **36/36 PASS**، شامل `no-scroll-lock-leak-m390-dark {"leaked":false,"cycles":3}` و `console-m390-dark []`.

## ۲) نقاشی بعد از چرخش عکس، جای اشتباه

- **بازتولید (قبل):** `inkT:"matrix(-1,0,0,1,1200,0)"`؛ نقطهٔ 30%/40٪ → انتظار `[360,360]`، واقعی `[837,362]` (فاصله ۴۷۷px). منبع: `docs/bugfix-three-report.md:16`.
- **ریشه:** `getContext()` روی canvas تازه همان context قبلی را برمیگرداند؛ ماتریس چرخش/برگردان در `ictx/mctx` باقی میماند و نگاشت `getBoundingClientRect` بعد از ریسایز کهنه میشد.
- **رفع:** `setTransform(1,0,0,1,0,0)` بعد از هر bake در `rotateLayer` / `flipHorizontal` / `bakeAngle` / `bakeCrop` + `ResizeObserver` با cleanup.
- **تست تازه:** `node scripts/test-editor-pointer.js` → **32/32 PASS**، شامل `pointer-resize-m390-dark {"canvas":[1200,900],"dist":0.71,"pixels":584}`.

## ۳) سنجاق پیام کار نمیکرد

- **بازتولید (قبل):** بعد از کلیک «پین» وضعیت ذخیره میشد ولی نوار وجود نداشت: `bar:false` در هر دو طرف. منبع: `docs/bugfix-three-report.md:17`.
- **ریشه:** `/api/pin` فقط `canAccess` داشت (نه مجوز گروه، نه پیام سیستمی، نه unpin-on-delete) و کلاینت فقط `state.pinned` مینوشت — هیچ `#pin-bar` ای وجود نداشت.
- **رفع:** مجوز سرور (`groupAdminOf` + `permissions.pinMessages`)، پیام سیستمی، حذف pin هنگام حذف پیام، نوار سنجاق با شمارنده/چرخش/پرش+هایلایت/برداشتن.
- **تست تازه:** `node scripts/test-message-pin.js` → **44/44 PASS** (پس از اصلاح هارنس تست: هر سناریو اتاق/کاربران جداگانه؛ قبل از اصلاح ۳ شکست ناشی از نشت وضعیت بین سناریوها بود، نه باگ محصول). شواهد: `count:"1"→"2"`, `pin-jump-highlight:true`, `pin-persists-refresh count:"2"`, `denied:403 / allowed:200`.

## ۴) صفحهٔ تماس (CSP فونت، connect-src، قطع زودهنگام WebSocket)

- **فونت گوگل:** بازتولید نشد — از قبل self-host است. شواهد: `no-external-font-in-html {"fontsExternal":false}`, `no-external-font-in-css {"cssHits":[]}`, `font-src 'self' data:`. منبع: `docs/network-storage-console-report.md:20` و تست تازه.
- **connect-src:** **بازتولید شد** → `[FAIL] connect-src-livekit-wildcard {"connect":"… wss://meet-jdv715vs.livekit.cloud …"}` (فاقد `wss://*.livekit.cloud`) — خروجی قبل از رفع در `docs/call-csp-results.json` ثبت شد.
  - **ریشه:** CSP فقط host دقیق `LIVEKIT_WS_URL` را اضافه میکرد (`server.js` توضیح: «فقط host دقیق … نه *.livekit.cloud»).
  - **رفع:** وقتی host متعلق به `.livekit.cloud` است، علاوه بر host دقیق، `wss://*.livekit.cloud https://*.livekit.cloud` هم اضافه میشود (دامنه دلخواه باز نمیشود).
  - **تست:** `scripts/test-call-csp.js`-new → **6/6 PASS**؛ `scripts/test-csp-hashes.js` → 4/4؛ `tests/csp-hash.test.js` → 5/5 (هشها تغییری نکردند).
- **قطع WebSocket قبل از اتصال کامل:** شواهد قبل: `endCall()` هنگام `connect()`، `room.disconnect()` میزد → `WebSocket is closed before the connection is established` (`docs/network-storage-console-report.md:9`). رفع: ماشین حالت صریح + `CALL.pendingDisconnect` تا settle؛ جلوگیری از init دوباره با `CALL.connecting` و guard `phase !== 'idle'`. تست تازه: `node scripts/test-calls-network.js` → `no-ws-race {"wsRaceError":false}`, `double-accept-guard PASS`, `state-machine-outgoing PASS`.
- **صادقانه:** همان اسکریپت در اجرای اخیر 8/12 است؛ 4 مورد شکست مربوط به اتصال واقعی LiveKit/TURN در این ماشین است (`two-context-connected`, `media-stats`, `ice-candidates`, `lifecycle-debug`) — همان مواردی که در report قبلی 12/12 PASS بودند.цеلهٔ CSPS/WSS و ماشین حالت PASSاند؛ اتصال رسانهٔ خارجی مجدداً تأییدنشده است.

## ۵) آواتار/آپلود 404 → fallback

- **بازتولید (قبل):** 404 از `/uploads/*` درRender (دیسک موقتی، R2 خاموش) → تصویر شکسته بدون جایگزین. منبع: `docs/network-storage-console-report.md:17-18`.
- **ریشه:** مسیر رسانه محلی بعد از redeploy از بین میرود؛کلاینت هیچ `onerror` و placeholderای نداشت.
- **رفع:** آواتار → حروف اول نام با gradient؛ رسانه → placeholder «فایل دیگر در دسترس نیست»؛ هشدار استارت و فیلدهای health برایStorage.
- **تست تازه:** `node scripts/test-storage-console.js` → **11/11 PASS**، شامل `avatar-404-fallback {"text":"آ","cls":"av md hg-0"}` و `media-404-placeholder {"text":"فایل دیگر در دسترس نیست","hasPh":true}`.

## چکهای عمومی همین جلسه

| چک | نتیجه |
|---|---|
| `node node_modules/eslint/bin/eslint.js .` | PASS (0 خطا) |
| `node --check server.js` | PASS |
| `python scripts/check-public-encoding.py` | 0 مشکل |
| `scripts/test-csp-hashes.js` | 4/4 |
| `tests/csp-hash.test.js` | 5/5 |
| `scripts/test-sw-version.js` | 7/8 — `update-message-present` یک عدمتطابق تست قدیمی با بنر «نسخهٔ جدید آماده است» در `pwa.js` است (غیرمرتبط با این 5 باگ). |

## ناتمام

- اتصال رسانهٔ واقعی LiveKit مجدداً تأییدنشده (۴ تست شبکه در اجرای اخیر).
- تنظیم R2/Postgres و پاکسازی history عمومی طبق تصمیم صاحب پروژه باقی است.
