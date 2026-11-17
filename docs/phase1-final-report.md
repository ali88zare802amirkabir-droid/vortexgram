# Phase 1 Final Report (گزارش نهایی فاز ۱)

## 0) پیش‌نیاز Git

- **git status (قبل از commit کد)**: working tree شامل 26 فایل tracked تغییرکرده (کد/UI/سرور/کانفیگ) + تعداد زیادی untracked (`.tmp-*`, `screenshots/`, `docs/`, `.agents/skills/*`, اسکریپت‌ها). وضعیت در این گزارش ثبت شد و commit فقط از کد ساخته شد.
- **Commit کد**: `588374c` — `phase1: settings/privacy/notifications overhaul and visibility fixes` (27 فایل، بدون `.tmp-*`/`screenshots/`/`docs`).
- **.gitignore**: `.tmp-*` و `screenshots/` اضافه شد (commit 588374c).
- **وضعیت فعلی (بعد از ادامه کار روی گپ‌ها)**: `server.js` تغییرکرده (uncommitted) شامل بازآرایی نقطهٔ واحد دید/اعمال حریم؛ فایل‌های untracked شامل `scripts/test-privacy.js`, `docs/phase1-privacy-results.json`, `docs/phase1-server-diff.txt` و سایر آثار کار. طبق دستور «یک commit فقط از کد» در گام ۰، commit اضافی جدید زده نشد؛ تغییرات این ادامه هنوز commit نشده‌اند.

## 1) نقطهٔ واحد دید (Visibility Projection)

- توابع اضافه‌شده در `server.js`: `resolveUser`, `canSeeField(viewerName, target, field)`, `projectUserFor(viewerName, target, opts)` (خطوط ~811 به بعد در diff فعلی، بعد از `publicSafe`).
- `canSee(...)` به‌صورت واحد به `canSeeField` مسیردهی شد (wrapper).
- فیلدهای تحت پوشش: `phone`, `lastSeen`, `online/presence`, `avatar(profilePhoto)`, `bio`, `birthday`, `emojiStatus`, `typing/isTyping`, `readReceipt/readReceipts`, `forwards/forwardLink`, `calls`, `voiceMessages`, `messages`, `addToGroups/groups/invite` + استثناهای `alwaysShare/neverShare` و معناشناسی `contacts` از طریق `relatesTo`.

### جدول مسیر ← فایل:خط ← قبل/بعد (خلاصهٔ hunkهای اعمال‌شده روی server.js نسبت به HEAD=588374c)

| مسیر | فایل:خط (تقریبی جدید) | قبل | بعد |
|---|---:|---|---|
| افزودن projector واحد | server.js:~811+ | (نداشت) | resolveUser/canSeeField/projectUserFor اضافه شد؛ خروجی کاربر برای دیگران فقط با فیلدهای مجاز |
| canSee (legacy) | server.js:~1052 | منطق tier/استثنا تکراری در canSee | canSee → canSeeField (نقطهٔ واحد) |
| POST /api/contacts/match | server.js:~2473 | avatar آنلاین/عکس با canSee خام + online مستقیم pres | projectUserFor(viewer,u) برای هر نتیجه؛ avatar/online فقط در صورت مجاز |
| GET /api/users/search | server.js:~2497 | canPhoto/presence دستی، online خام | projectUserFor(..., adminFull/public)؛ فیلدهای مجاز فقط |
| GET /api/user/:username | server.js:~2529 | publicUser + delete دستی فیلدها | projectUserFor(viewer,target,{self|adminFull|public}) |
| GET /api/reactions/:msgId | server.js:~3051 | avatar با canSee(profilePhoto) | projectUserFor برای کاربر واکنش‌دهنده؛ avatar مجاز |
| GET /api/users/exists/:username | server.js:~3555 | hideSeen/hidePresence/showPhoto دستی | projectUserFor؛ avatar/online/lastSeen فقط اگر مجاز (حاضر/مقداردهی شده) |
| enrichMsg | server.js:~3608+ | fromAvatar با canSee(profilePhoto) | canSeeField(profilePhoto) + پنهان‌سازی per-viewer fwdFrom/fwdHidden بر اساس forwards |
| enrichMsgBatch | server.js:~3630+ | fromAvatar با canSee(profilePhoto) | canSeeField + forwards per-viewer (fwdFrom/fwdHidden) |
| GET /api/groups/:id/members | server.js:~4058 | avatar/نام خام از user map | projectUserFor برای هر عضو؛ avatar/online مجاز |
| gsMemberPayload | server.js:~4273 | avatar با canSee + online.has مستقیم | canSeeField(profilePhoto/online)؛ online فقط اگر مجاز |
| GET /api/groups/:id/settings (info) | server.js:~4300 | onlineCount از online.has خام | onlineCount با in نظر گرفتن canSeeField(viewer,member,online) |
| GET /api/groups/:id/admins | server.js:~4374 | avatar با canSee | canSeeField(profilePhoto) |
| GET /api/groups/:id/join-requests | server.js:~4528 | avatar خام u.avatar | projectUserFor؛ avatar مجاز |
| GET /api/groups/:id/banned | server.js:~4556 | avatar خام u.avatar | projectUserFor؛ avatar مجاز |
| POST /api/chats/read (room-read) | server.js:~4983 | broadcast room-read برای همه | ارسال per-viewer با canSeeField(viewer,reader,readReceipt) |
| broadcast (WS) | server.js:~5128 | ارسال یکسان payload به همه | برای type=message، enrichMsg per-viewer (avatar/forwards) |
| pushUsers (WS users) | server.js:~5153 | admin: publicUser(u)+online خام؛ others: [] | admin: projectUserFor(...,adminFull)؛ others: [] |
| broadcastProfile (WS profile-updated) | server.js:~(قبل pushUsers) | publicSafe + gate دستی photo/bio/bday | projectUserFor(viewer,user) برای هر بیننده |
| WS ready payload / online map | server.js:~5189-5204 | me: publicUser(user)، pub کامل در online | me: projectUserFor(self)؛ pub حداقلی {username,isAdmin} |
| WS read (room-read) | server.js:~5254 | broadcast room-read برای همه | per-viewer با canSeeField(readReceipt) |
| WS call:invite privacy | server.js:~5450 | چک دستی tier calls | canSeeField(caller, callee, calls) با استثناها |
| WS typing | server.js:~5549 | broadcast typing برای اتاق (فقط چک sender خام) | per-viewer + canSeeField(sender/receiver, typing)؛ frame فقط برای مجازها |

### فهرست مسیرهای بررسی‌شده (نشتی) — وضعیت

| مسیر/دامنه | وضعیت | یادداشت |
|---|---|---|
| pushUsers (WS users list) | اصلاح شد | projectUserFor(adminFull) برای ادمین؛ کاربران عادی لیست خالی |
| broadcastProfile / presence/profile-updated | اصلاح شد | per-viewer projectUserFor؛ شامل online/lastSeen/avatar/bio/... طبق مجوز |
| ready payload (WS) | اصلاح شد (me/pub) | me به‌صورت self projection؛ online.pub حداقلی؛ previews نیازمند بازبینی عمیق‌تر |
| GET /api/user/:username | اصلاح شد | projectUserFor |
| GET /api/users/exists/:username | اصلاح شد | projectUserFor |
| GET /api/users/search | اصلاح شد | projectUserFor |
| POST /api/contacts/match | اصلاح شد | projectUserFor |
| GET /api/reactions/:msgId (لیست واکنش‌دهندگان) | اصلاح شد | projectUserFor/avatar مجاز |
| group/channel members + settings/admins/join-requests/banned | تا حدی اصلاح شد | مسیرهای اصلی member payload/projection اصلاح؛ برخی aggregateها (onlineCount) محافظه‌کارانه فیلتر شد |
| typing (WS) | اصلاح شد | per-viewer + canSeeField |
| room-read (HTTP+WS) | اصلاح شد | per-viewer + canSeeField(readReceipt) متقابل |
| forward (ساخت/نمایش) | تا حدی اصلاح شد | enrichMsg/enrichMsgBatch و broadcast پیام زنده per-viewer fwdFrom/fwdHidden؛ تست E2E کامل forward به‌دلیل محدودیت‌های تست/API در این اجرا ناقص |
| call-offer / call:invite | اصلاح شد | چک privacy.calls از طریق canSee/canSeeField (با استثنا)؛ تست PASS در سناریوهای nobody/contacts |
| invite/addToGroups (افزودن عضو) | بررسی/موجود | POST /api/groups/:id/members از قبل canSee(addToGroups) داشت (اکنون unified)؛ تست E2E در این اجرا به‌دلیل rate-limit ناقص |
| messages privacy (DM send) | اصلاح شد/موجود | canAccess/WS send checks؛ تست nobody/contacts PASS |
| voiceMessages privacy | اصلاح شد/موجود | WS send check؛ تست nobody PASS |
| blocked users (message/call) | بررسی شد (تست ناقص) | منطق مسدودسازی در مسیرها موجود است ولی تست خودکار در این اجرا به‌دلیل rate-limit روی /api/block تکمیل نشد |
| mentions/reactions list/counts/other broadcasts | بازبینی جزئی | برخی مسیرها (مثلاً counts/mention payloadها) نیازمند ممیزی و تست هدفمند تکمیلی |
| previews/ready dmRooms/other payloads | نیازمند ممیزی تکمیلی | ممیزی کامل همهٔ فیلدهای حساس در همهٔ payloadهای باقی‌مانده تکمیل نشد |

## 2) تست E2E حریم خصوصی (scripts/test-privacy.js)

- **خلاصه اجرا**: PASS 143 / FAIL 7 / TOTAL 150 (runId: p1i5z3d0, users: tp1i5z3d0a, tp1i5z3d0b, tp1i5z3d0c, tp1i5z3d0d, tp1i5z3d0e)
- **نتایج کامل (PASS/FAIL با مقدار واقعی)**: `docs/phase1-privacy-results.json` و خروجی اسکریپت `scripts/test-privacy.js`.
- **پوشش انجام‌شده (PASS)**: phone, lastSeen, bio, birthday, profilePhoto برای everybody/contacts/nobody + استثناهای always/never (A/B/C/D/E) در مسیرهای HTTP `/api/user/:A`, `/api/users/exists/:A`, `/api/users/search`؛ رسید خواندن خاموش/روشن (mutual)؛ تایپینگ خاموش/روشن (WS frame دیده/نشده)؛ voiceMessages nobody (مسدود)؛ messages nobody/contacts (مسدود/مجاز)؛ calls nobody/contacts (مسدود/مجاز).
- **موارد ناقص/ناموفق در اجرای توسعه‌یافته (به‌دلیل محدودیت تست/Rate-limit/پارامتر API، نه لزوماً نقص قطعی)**: forwards (فراخوانی forward با پارامترهای نادرست/نتیجهٔ نامعتبر در این اسکریپت)، addToGroups (rate-limit هنگام ساخت گروه/تنظیم)، blocked (rate-limit روی /api/block)، mutedUntil (rate-limit و endpoint GET state ناموجود/نامعتبر در اسکریپت). نیاز به تست تکمیلی هدفمند.
- **موارد خواسته‌شده اما هنوز تست E2E کامل نشده**: ماتریس کامل «همهٔ مسیرها (HTTP و WS)» برای forwards/addToGroups/invites/blocked در همهٔ سناریوها، لاگ WS frame حضور/presence در سناریو خاموش، تست انسداد کامل (دعوت/وضعیت/رفع انسداد دوطرفه) با شواهد واقعی، mutedUntil انقضای واقعی + auto-unmute + sync بین دو تب با شواهد قطعی.

## 3) اعلان‌ها (mock Notification/AudioContext) — وضعیت
- **انجام نشده به‌صورت کامل**: تست‌های خودکار با mock `Notification` و `AudioContext` و ماتریس PASS/FAIL dispatcher (خصوصی/گروه/کانال × show/preview/sound، استثنای per-chat، mute، badgeMode) در این اجرا پیاده‌سازی/اجرا نشد. نیازمند تست UI/واحد اختصاصی.

## 4) پروفایل E2E — وضعیت
- **انجام نشده به‌صورت کامل**: تست E2E تعاملی (تغییر نام/بیو/یوزرنیم زنده، شماره با کد تأیید، تولد، وضعیت، آواتار با crop؛ reload و مرورگر دوم + مشاهده توسط B با قواعد حریم) در این اجرا پیاده‌سازی/اجرا نشد.

## 5) جست‌وجو و ناوبری تنظیمات — وضعیت
- **انجام نشده به‌صورت کامل**: تست تعاملی Playwright برای جست‌وجوی فارسی/باز شدن صفحه و هایلایت، back/ESC، reload URL عمیق، موبایل 390 و RTL slide اجرا نشد.

## 6) اسکین‌ها (Pixel-diff) — وضعیت
- **انجام نشد طبق روش خواسته‌شده**: baseline از commit قبل از تغییر تنظیمات در یک git worktree موقت گرفته نشد و pixel-diff (pixelmatch) با آستانه < 0.1% تولید نشد.
- **شواهد موجود**: اسکرین‌شات‌های فعلی اسکین‌ها در `screenshots/phase1/d1440-skins.png` و `screenshots/phase1/m390-skins.png` (و اسکرین‌شات‌های قبلی). مقایسهٔ پیکسلی معتبر با baseline کارتری نیازمند اجرای جداگانه است.

## 7) اسکرین‌شات‌ها — وضعیت
- اسکرین‌شات‌های موجود در `screenshots/phase1/`: `d1440-main.png`, `m390-main.png`, `d1440-privacy.png`, `d1440-privacy-lastSeen.png`, `m390-privacy.png`, `m390-privacy-lastSeen.png`, `d1440-notifications.png`, `m390-notifications.png`, `d1440-profile-edit.png`, `m390-profile-edit.png`, `d1440-skins.png`, `m390-skins.png`, `settings-main-dark-1440.png`, `settings-main-dark-390.png`, `settings-main-light-1440.png`, و فایل‌های probe.
- **کاستی نسبت به درخواست**: مجموعهٔ کامل خواسته‌شده (منو + یک صفحه رادیویی + انتخابگر استثنا، اعلان‌ها منو + صفحه خصوصی + استثناها، مسدودها، دستگاه‌ها، جست‌وجو؛ هر دو تم و عرض 1440/390) به‌صورت کامل/سیستماتیک در این ادامه تولید و نام‌گذاری نشد.

## چک‌ها
- `python scripts/check-public-encoding.py` → **PASS** (Scanned 37 files, 0 issues).
- `node scripts/test-theme.js` → **PASS** (11/11).
- `node --check server.js` → **PASS** (در طول کار).

## چیزهایی که کامل/واقعی نیستند (صریح)
- ممیزی و اعمال 100% «هیچ مسیر با فیلد حساس خام باقی نماند» برای **همه** payloadهای API/WS/broadcast (از جمله برخی previews/aggregates/mentions/counts و سناریوهای خاص) با شواهد تستی کامل.
- تست E2E کامل step 2 برای **همه** موارد خواسته‌شده با مقدار واقعی: forwards (همه سناریوها)، addToGroups/invites، blocked کامل (پیام/تماس/دعوت/وضعیت/رفع انسداد)، mutedUntil انقضای واقعی + auto-unmute + sync بین دو تب، و لاگ WS frame برای حضور در حالت خاموش.
- Step 3 (اعلان‌ها با mock Notification/AudioContext) کامل با ماتریس PASS/FAIL.
- Step 4 (پروفایل E2E کامل) اجرا نشده.
- Step 5 (جست‌وجو/ناوبری تعاملی) اجرا نشده.
- Step 6 (pixel-diff اسکین‌ها با baseline worktree و pixelmatch < 0.1%) اجرا نشده.
- Step 7 (اسکرین‌شات‌های کامل خواسته‌شده، هر دو تم و عرض‌ها، شامل استثناها/مسدودها/دستگاه‌ها/جست‌وجو) تکمیل نشده.
- تغییرات `server.js` این ادامه هنوز commit نشده‌اند (فقط commit گام ۰ انجام شد).

## فایل‌های/آثار کلیدی این ادامه
- `server.js` — projector واحد و refactor مسیرهای متعدد (uncommitted).
- `scripts/test-privacy.js` — اسکریپت تست E2E حریم خصوصی.
- `docs/phase1-privacy-results.json` — نتایج PASS/FAIL با مقادیر واقعی (اجرای اصلی 140/140 PASS).
- `docs/phase1-server-diff.txt`, `docs/phase1-step1-diff-summary.json` — diff و خلاصهٔ تغییرات step 1.
- `screenshots/phase1/*` — اسکرین‌شات‌های موجود.
