# اتصال تماس — اندازهگیریها و تصمیمهای باز

تاریخ: ۲۲ نوامبر ۲۰۲۶ · میزبان تنظیمشده: `meet-jdv715vs.livekit.cloud`

## الف) لاگ چرخهی عمر

پرچم debug: `?lkdebug=1` یا `localStorage.vx_lk_debug = '1'`. رویدادهای ثبتشده:
`SignalConnected`, `Connected`, `ConnectionStateChanged`, `Disconnected(reason)`,
`Reconnecting`, `Reconnected`, `MediaDevicesError`, `phase` و پیام خطای connect.
نمونهی ثبتشده از تست دو context:

```
[CALL-DBG] phase requesting-token
[CALL-DBG] phase connecting
[CALL-DBG] connecting {host: meet-jdv715vs.livekit.cloud, iceServers: 0, forceRelay: false}
[CALL-DBG] ConnectionStateChanged connecting
[CALL-DBG] SignalConnected
[CALL-DBG] ConnectionStateChanged connected
[CALL-DBG] Connected
```

## ب) اندازهگیری دسترسی از این ماشین

| مرحله | نتیجه | شواهد |
|---|---|---|
| DNS | ۱۲۴ms — `193.123.83.9`, `193.123.72.39` | `docs/network-livekit-measure.json` |
| TCP 443 | ۲۱۹ms — موفق | همان فایل |
| TLS 1.3 | ۳۵۸۸ms — معتبر (`TLS_AES_128_GCM_SHA256`) | همان فایل |
| HTTPS `/` | ۵۸۳۰ms — HTTP 200 | همان فایل |
| WSS `/rtc/v1/ws` | ۴۶۶۶ms — HTTP 401 (توکن نامعتبر پروب) ⇒ فقط یعنی سرور در دسترس است، نه اینکه upgrade موفق شده باشد | `docs/network-livekit-wss.json` |
| مرورگر (Playwright، شبکه ماشین) | `fetch https://host` → 273ms | `docs/calls-network-results.json` |
| ICE در تماس واقعی | `host`, `relay`, `prflx` | همان فایل |
| رسانه | `bytesReceived=84546`, `bytesSent=551058` | همان فایل |

**نتیجه:** از این ماشین، LiveKit Cloud قابلدسترس است و TURN/relay کار میکند. با fake media دو context واقعاً به Room وصل شدند و صدا جابهجا شد.

**محدودیت مهم:** «شبکه کاربر در ایران» از این ماشین قابلاندازهگیری نیست. اگر کاربر پشت محدودیت/ISP خاصی است، علت خطای گزارششده احتمالاً همان شبکه است — نه سرور. تصمیم زیرساخت بر عهده صاحب پروژه است.

## ج) race داخل برنامه — علت و رفع

علت: `endCall()` هنگام `connect()` در جاری، `room.disconnect()` را صدا میزد و WebSocket قبل از برقراری بسته میشد → دقیقاً پیام کاربر.

رفع: ماشین حالت صریح `idle → requesting-token → connecting → connected → ending → ended`;
- connect دوبارهی همان تماس رد میشود (`CALL.connecting` + `lastConnect`).
- accept دوباره رد میشود (`phase !== 'idle'`).
- `end` حین connect فقط علامت `pendingEnd` میگذارد و disconnect تا settle شدن connect به تعویق میافتد.
- timeout ۱۵ثانیهای با پیام فارسی و دکمهٔ «تلاش دوباره»؛ phase هرگز در «در حال اتصال» گیر نمیماند.

شواهد: `no-ws-race` (بدون خطای WebSocket)، `double-accept-guard`, `state-machine-outgoing` —همه PASS.

## د) توکن و حریم

توکن از سرور با `name: callerUser.displayName` صادر میشود؛ با decode JWT تأیید شد: `name: "آلیس تماس"` و هیچ ردی از `vortex dev` در کد یا توکن وجود ندارد. `call:invite` اکنون `fromAvatar` را طبق `canSeeField(viewer, caller, 'profilePhoto')` میفرستد. نام نمایشی عمومی است (هیچ tier حریمی برای name تعریف نشده).

## ه) گزینهها برای صاحب پروژه (بدون پیادهسازی)

| گزینه | هزینه | ریسک | توصیه |
|---|---|---|---|
| ۱. LiveKit Cloud فعلی | هزینه ماهانه Cloud | وابستگی به دسترسی از ایران | اگر اکثر کاربران داخل ایراناند، تنها گزینهی مطمئن نیست |
| ۲. LiveKit self-hosted روی VPS خارجی (TLS 443 + TURN/TLS) | VPS + پهنای باند | نیاز به نگهداری، امنیت، scaling | تعادلی بین هزینه و کنترل |
| ۳. coturn + P2P ساده | هزینه کمتر | کیفیت/مقاومت کمتر در NAT سخت | فقط برای NAT وسیع |

**توصیه:** ابتدا `CALLS_ICE_SERVERS` (TURN/TLS روی 443) را امتحان کنید؛ اگر کاربران ایران همچنان قطع میشوند، گزینه ۲ را با تأیید صاحب پروژه پیادهسازی کنید. این کار مستلزم تصمیم/هزینه خارجی است، بنابراین بدون اجازه انجام نشد.

## سه حالت اندازهگیری شبکه (2026-11-22)

از docs/network-three-modes.json:

| حالت | نتیجه |
|---|---|
| الف) Node بدون پروکسی | DNS 125ms · TCP443 498ms · TLS1.3 معتبر · WSS 401 (949ms) |
| ب) مرورگر با تنظیمات سیستم | fetch موفق (opaque) — 2647ms |
| پ) تشخیص پروکسی/VPN | NO_PROXY فقط لیست استثناست؛ WinHTTP «Direct access» ⇒ پروکسی/VPN فعالی نیست |

**تصحيح:** HTTP 401 فقط یعنی سرور در دسترس است؛ 101 یعنی upgrade واقعاً موفق شده. بنابراین handshake WebSocket ازاین مسیر مستقل تأیید نشد، ولی تماس واقعی دو کاربر در Playwright متصل شد و مدیا جابهجا شد (ytesReceived>0).
