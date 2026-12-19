# Implementation Plan: Premium for All (VortexGram)

Source spec: user request (Persian) — make every premium feature free for all
registered VortexGram users, in three phases with honest reporting.

## Overview

Introduce one server-side entitlement layer (`server/entitlements.js`, default
`PREMIUM_FOR_ALL=true`) and migrate every existing premium gate onto it. Then
ship the missing Telegram-style features (multi/custom reactions, emoji status,
name/profile colors, server-synced folders, saved-message tags, pinned chats,
free AI translation/transcription quotas, server-enforced privacy rules, and an
honest «Premium» settings page) with E2E coverage. Finally, add optional
chunked direct-to-R2 uploads when R2 is configured.

Legacy mode (`PREMIUM_FOR_ALL=false`) must keep the previous per-user
`isPremium` gate behaviour intact for existing deployments/tests.

## Architecture Decisions

- **Single source of truth**: `server/entitlements.js` exports
  `getEntitlements(user)` and `premiumForAll()`; no scattered `isPremium` /
  `LIMITS` checks remain in `server.js`.
- **Runtime-derived, no migration**: entitlements are computed from
  `PREMIUM_FOR_ALL` + `user.isPremium`; no new DB column is required.
- **Expose to client**: `publicUser()` includes `entitlements`, so the SPA reads
  upload/msg/bio caps, skin unlock and feature flags from `state.me.entitlements`
  instead of hard-coded numbers.
- **No un-implemented UI**: the Premium settings page renders only entitlements
  that map to real, working server behaviour (honesty ledger in `BACKLOG.md`).
- **AI quotas stay bounded**: `aiDailyBoost` multiplies per-user daily quotas
  (not unlimited); global budgets remain in force.
- **Security invariants unchanged**: `/uploads/*` stays auth-gated, CSP is not
  relaxed for new CDNs, all new endpoints validate ownership/access and are
  rate-limited.

## Task List

### Phase 1: Entitlement foundation
- [ ] Task 1.1: Create `server/entitlements.js` with `PREMIUM_FOR_ALL` parsing, free/premium entitlement sets (`uploadMB`, `bioMax`, `ownedGroupsMax`, `msgMax`, `pinnedChatsMax`, `foldersMax`, `reactionsPerMsg`, `customEmoji`, `nameColor`, `profileColor`, `emojiStatus`, `allSkinsUnlocked`, `aiDailyBoost`), helpers `premiumForAll`, `getEntitlements`, `maxUploadMB`.
- [ ] Task 1.2: Wire `server.js`: `publicUser()` ships `entitlements`; bio, upload (multer `fileSize` + per-user check), group cap, message max, skin ownership, emoji status, admin premium notify use entitlements; legacy messages no longer upsell.
- [ ] Task 1.3: Client (`public/app.js`): read upload cap and skin unlock from `state.me.entitlements`; remove «پرمیوم» badges and skin prices; sync `premium-changed` entitlements.
- [ ] Task 1.4: Add `tests/entitlements.test.js` (unit + spawned-server API tests for `PREMIUM_FOR_ALL` true and false); add to `package.json` `test`.
- [ ] Checkpoint 1: `node --check public/*.js`, `npm test`, lint, Playwright smoke, `security-review`, `code-review`; bump SW cache/assets; update `CHANGELOG.md`/`BACKLOG.md`.

### Phase 2: Feature parity
- [x] Task 2.1: `docs/PREMIUM_PARITY.md` (feature → done/todo/absent, based on `Telegram-web-k-master` reference + repo reality).
- [x] Task 2.2: Multiple reactions per message (`reactionsPerMsg` 1/3; at the cap one previous reaction makes room); custom reaction sets are explicitly absent.
- [x] Task 2.3: Emoji status UI + WS broadcast — already existed; verified and documented (not gated).
- [ ] Task 2.4: Name colour + profile colour/background — **not implemented**; flags reserved, nothing advertised.
- [x] Task 2.5: Chat folders: server sync + cap (manual chat lists; type rules and share link remain absent).
- [x] Task 2.6: Saved-message tags (server + UI) — already existed; verified.
- [x] Task 2.7: Pinned chats up to `pinnedChatsMax` (10, server + client); legacy mode keeps no cap, and personal message pins moved to `pinnedMsgs` so they no longer collide with the chat-pin flag.
- [x] Task 2.8: AI quota boost (`aiDailyBoost` ×1/×4 around the existing per-user budget).
- [x] Task 2.9: Advanced privacy for DM/call/voice — already enforced server-side; verified.
- [x] Task 2.10: «Premium» settings page showing only real limits from `me.entitlements`.
- [x] Task 2.11: Tests (reactions, pins, folders), live browser check, `code-review`, docs/changelog/backlog.
- [x] Checkpoint 2: commit `3265c3c` — full `npm test` 162/162, eslint/mojibake/theme green,
  live check in both modes, `code-review` findings fixed.

### Phase 3 (optional): Direct-to-R2 chunked upload — **blocked**
- [blocked] Task 3.1: Presigned upload sessions when `R2_*` is configured.
  Reason: this environment has **no R2 credentials** (`.env` has no `R2_*`,
  `R2_ENABLED === false`), so no presigned PUT/Complete/Abort flow can be
  exercised against a real bucket. Shipping an upload path that nobody can test
  would risk silent data loss, and there is no local S3/MinIO to stand in.
  **Proposal to unblock:** staging bucket + local MinIO, then
  `POST /api/uploads/presign` with an integration test that runs only when
  `R2_ENDPOINT` is set; meanwhile the verified multer → disk → `durableUpload`
  path stays.
- [ ] Task 3.2: Tests + E2E + `security-review` + `code-review`.
- [ ] Checkpoint 3: gates green; docs updated.
- Decision: keep the existing server-side multipart upload (multer → local disk or
  `durableUpload` → R2) which **is** verified; revisit presigned direct upload
  when credentials and a staging bucket exist.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Existing tests rely on legacy free/premium behaviour | Med | Keep `PREMIUM_FOR_ALL=false` legacy path; default true only upgrades limits so tests remain valid; run full `npm test`. |
| `publicUser` payload bloat / projection tests | Low | Entitlements are small non-sensitive constants; verify security tests. |
| Multi-reaction/custom emoji XSS | High | Whitelist/react validation, escape rendering, rate limit, run security review. |
| Folder/privacy data leaks | High | Ownership checks on every new endpoint; server-side enforcement; security review. |
| Version skew / stale client assets | Med | Bump `public/sw.js` `CACHE` + asset `?v=` on every client change. |

## Open Questions
- None blocking; Phase 3 depends on real `R2_*` credentials for live verification.

---

## فاز ۲.۵ — پاس وفاداری بصری به تلگرام (Telegram fidelity pass)

هدف: رساندن ظاهر و رفتار VortexGram به تلگرام بر پایهٔ مرجع‌های موجود در
`design-reference/telegram-official/` و مشخصات پیش‌فرض تعیین‌شده برای صفحه‌هایی
که مرجع ندارند. همهٔ تغییرات فقط با اندازه‌گیری و الگو انجام می‌شود؛ هیچ کد،
آیکون یا دارایی تلگرام کپی نمی‌شود. برند VortexGram و نام آن حفظ می‌شود.

### تصمیم‌های معماری
- **CSS**: فایل جدید `public/tg/phase25.css` آخرین استایل بارگذاری می‌شود و
  توکن‌های `--vx-*`/`--tg-*` و کلاس‌های `--vxu-*` را بازتعریف می‌کند؛ بدون
  دست‌زدن به CSP یا احراز هویت `/uploads`.
- **پایهٔ رنگ P0**: علت متن سیاه روی پس‌زمینهٔ تیره در لیست چت، رنگ ثابت
  `--vx-p-1c1c1d` روی `.chat-item.pinned` بود؛ به `--vx-chat-pinned` تغییر کرد و
  تست خودکار کنتراست (≥ ۴.۵:۱) برای هر سه صفحهٔ لیست چت، تنظیمات و گفتگو در
  تم‌های day/night/dark اضافه می‌شود.
- **P1**: یک الگوی مشترک «گروه‌بندی شیشه‌ای» (`.vxu-*` و بازآرایی
  `.settings-sec`/`.set-rows`/`.set-cat`) برای همهٔ صفحات تنظیمات، پرمیوم،
  پوشه‌ها و پروفایل؛ هدر باریک و صاف ۵۲px؛ نوار پوشه ۴۴px با خط زیرین فعال؛
  ردیف‌های لیست چت ~۷۶px؛ حباب‌ها با شعاع ۱۸، رنگ صاف، متادیتای ۱۱px؛
  ناوبری موبایل کپسول شیشه‌ای پایین و دسکتاپ الگوی تلگرام دسکتاپ (همبرگر + ستون
  پوشه‌ها، بدون قرص عمودی تب‌ها).
- **P2**: صفحهٔ پرمیوم با ساختار تلگرام (آیکون ستاره + عنوان + وضعیت «فعال» چون
  برای همه رایگان است + فهرست واقعی قابلیت‌های پیاده‌سازی‌شده با آیکون رنگی،
  عنوان و توضیح یک‌خطی). پوشه‌ها با مدل قانون‌محور
  `{id,name,chats,include:{contacts,nonContacts,groups,channels,bots},exclude:{muted,read,archived}}`
  ذخیره‌شده در سرور (`/api/folders`) و جابه‌جایی با کشیدن.
- **P3**: جایگزینی همهٔ رشته‌های «URIDOX» در `public/` (HTML، manifest، og،
  splash، UI، PWA) با «VortexGram».
- **روش تأیید**: اسکرین‌شات Playwright در ۳۹۰×۸۴۴ (dsf 2) و ۱۲۸۰×۸۰۰، روز/شب،
  مقایسهٔ کنارهم در `design-reference/out/`، و تست `tests/visual-geometry.test.js`
  برای قفل‌کردن ابعاد و تست کنتراست.

> **وضعیت (به‌روزرسانی):** این فاز به درخواست کاربر لغو و کل تغییراتش با
> `git restore`/`git clean` برگشت داده شد (HEAD = `3265c3c`). موارد زیر
> دست‌نخورده باقی مانده‌اند تا سابقهٔ تصمیم از بین نرود؛ کار جدید در «فاز ۲.۶»
> ادامه دارد.

### فهرست کارها
- [ ] Task 2.5.1: `public/tg/phase25.css` + لینک آخر در `index.html`؛ توکن‌های
  روز/شب؛ رفع P0 با متغیر `--vx-chat-pinned`؛ تست کنتراست.
- [ ] Task 2.5.2: بازآرایی `public/app.js` (کمکی‌های `.vxu-*`، صفحات
  تنظیمات/پرمیوم/پوشه‌ها/پروفایل، انتخابگر واکنش کپسولی + شبکهٔ ایموجی،
  مدل قانون‌محور پوشه‌ها و رفع باگ شناسهٔ ویرایش پوشه).
- [ ] Task 2.5.3: سرور `/api/folders` — ذخیرهٔ قوانین `include`/`exclude` و
  ترتیب پوشه‌ها با حفظ سقف‌ها و رفتار حالت قدیمی + تست.
- [ ] Task 2.5.4: جایگزینی برند «URIDOX» → «VortexGram» در `public/` و manifest.
- [ ] Task 2.5.5: `tests/visual-geometry.test.js` (ابعاد از `getComputedStyle` و
  کنتراست ≥ ۴.۵:۱ در تم‌ها) و افزودن به `package.json`.
- [ ] Task 2.5.6: اسکرین‌شات‌ها و تصاویر کنارهم در `design-reference/out/`؛
  به‌روزرسانی `CHANGELOG.md`/`BACKLOG.md`؛ افزایش `CACHE` در `public/sw.js` و
  نسخهٔ دارایی‌ها.
- [ ] Checkpoint 2.5: `node --check public/*.js`، `npm test`، `npm run lint`،
  تست کدگذاری/تم، `security-review` و `code-review`، گزارش صادقانهٔ هر صفحه
  («مطابق مرجع / نزدیک ولی تفاوت X / مرجع نبود»).

---

## فاز ۲.۶ — Liquid Glass «خفن» + رفع نظرات کاربر روی UI زنده

هدف: بازگشت به ظاهر `3265c3c` و ساخت یک سیستم بصری منسجم پیام‌رسانی با
انیمیشن‌های مایع/کشسان الهام‌گرفته از Metaball، همراه با رفع دقیق ۸ مورد
گزارش‌شده روی اپ زنده (viewport 444×886، تم dark).

### تصمیم‌های معماری
- **CSS افزایشی**: فایل جدید `public/tg/liquid.css` آخرین استایل `index.html`
  بارگذاری می‌شود؛ بدون تغییر CSP، احراز هویت `/uploads` یا فایل‌های قبلی.
  همهٔ رنگ‌ها از توکن‌های `--tg-*`/`--vxl-*` می‌آیند و در تم‌های
  dark/night/amoled/day/light/ios و اسکین‌ها سازگارند.
- **JS مایع**: `public/liquid.js` (بدون وابستگی بیرونی، بدون CDN):
  فیلتر SVG gooey (`feGaussianBlur` + `feColorMatrix`) برای حباب‌های متابال
  دور آواتار پروفایل/اطلاعات، کشسانی اسکرول (pull/stretch) با rAF، و
  همگام‌سازی نرم نشانگر تب‌ها. با `prefers-reduced-motion` و
  `VXDesign.settings.animations === false` غیرفعال می‌شود.
- **مهارت محلی**: `.agents/skills/metaball/SKILL.md` — تحلیل رفتار کتابخانهٔ
  Android `MehdiSekoba/Metaball` (بدون LICENSE؛ کپی کد/دارایی ممنوع) و
  معادل‌سازی وب آن (gooey blob + banner morph + spring).
- **رفع موارد کاربر**:
  1. `.cl-title` مارجین `margin-bottom:6px` از `style.css` باعث بالا رفتن ۳px
     و بریدگی می‌شد؛ صفر می‌شود و فاصلهٔ بالای نوار شیشه‌ای ۱۲px می‌شود.
  2. عنوان تنظیمات (`h2.tg-head-title`): spacer انتهایی حذف و کپسول عنوان از
     سمت چپ تا لبهٔ صفحه کشیده و فونت ۲۱px می‌شود (در موبایل، گوشه‌های چپ صاف).
  3. `#set-default`: بازطراحی کامل به کارت‌های شیشه‌ای مجزا، آیکون‌تیل‌های
     گرادیانی هم‌خانوادهٔ آبی/بنفش و تایپوگرافی دوخطی.
  4. همهٔ زیرصفحه‌های تنظیمات: همان زبان شیشه‌ای (`.settings-sec`،
     `.settings-row`، سوییچ‌ها، چیپ‌ها، سلکت‌ها، `.set-rows`، `.pe-page`).
  5. پنل اطلاعات کاربر/گروه (`.vx-info-scroll`): هیرو شیشه‌ای با هالهٔ مایع،
     کارت‌های شیشه‌ای، تب‌های کپسولی و ردیف‌های تمیز؛ همراستا با پروفایل.
  6. `.vx-quick`: دکمه‌های جدا با `gap` و کارت مستقل (نه نوار چسبیده).
  7. `.vx-topbar-title`: وسط‌چین در مرکز توپ‌بار (آواتار کوچک absolute در کنار).
  8. `.prof-scroll`: هیرو شیشه‌ای/اورورا، آواتار با حلقهٔ گرادیانی و متابال،
     دکمه‌های جدا، کارت اطلاعات شیشه‌ای، تب‌های کپسولی، FAB گرادیانی.
- **SW/کش**: افزایش `CACHE` در `public/sw.js` و نسخهٔ `?v=` فایل‌های تغییریافته
  (`liquid.css`, `liquid.js`, `sw.js` registration).

### فهرست کارها
- [x] Task 2.6.1: نگارش `tasks/plan.md`/`todo.md`، مهارت `.agents/skills/metaball/SKILL.md`، `public/liquid.js`.
  - معیار پذیرش: بدون خطای کنسول، احترام به reduced-motion، عدم وابستگی بیرونی.
  - تأیید: `node --check public/liquid.js`.
- [x] Task 2.6.2: `public/tg/liquid.css` برای هدر چت/تنظیمات، تنظیمات اصلی و زیرصفحه‌ها.
  - معیار پذیرش: `.cl-title` y≥10 بدون بریدگی؛ `.tg-head-title` از لبهٔ چپ تا back؛
    رنگ‌بندی یکدست؛ خوانایی در day/dark/amoled.
  - تأیید: Playwright 444×886 و 1280×800 + اسکرین‌شات.
- [x] Task 2.6.3: `public/tg/liquid.css` برای پنل اطلاعات، پروفایل خود و پنل گروه.
  - معیار پذیرش: `.vx-quick` gap≥8 و کارت‌های جدا؛ `.vx-topbar-title` وسط‌چین؛
    `.prof-acts` جدا؛ هیرو/کارت/تب شیشه‌ای.
  - تأیید: Playwright اندازه‌گیری + اسکرین‌شات.
- [x] Task 2.6.4: اتصال در `index.html`، bump نسخه‌ها و `sw.js`.
  - معیار پذیرش: استایل/اسکریپت آخر بارگذاری می‌شوند؛ SW cache جدید.
- [x] Task 2.6.5: راستی‌آزمایی: `node --check public/*.js`، `npm run lint`،
  mojibake، Playwright در تم‌های dark/day و viewportها، بررسی کنسول.
- [x] Checkpoint 2.6: `security-review` + `code-review` (دو محور از `3265c3c`)،
  پاک‌سازی اسکریپت‌های موقت، گزارش صادقانهٔ فارسی؛ push فقط با تأیید کاربر.
  - نتیجه: هر ۸ مورد تأیید شد؛ `.cl-title` در y=12، عنوان تنظیمات در موبایل تا لبهٔ چپ (x=0 با گوشه‌های چپ صاف)، سوییچ‌ها با knob سفید، بازگشت خودکار لایه پس از خاموش‌شدن reduced-motion. پنل گروه از همان کلاس‌های `.vx-info-panel` ارث می‌برد ولی اسکرین‌شات جدا ندارد (گروهی در دادهٔ seed نبود). انحراف عمدی: هالهٔ رنگی روی سایهٔ FAB/حالت‌های فعال (مستند در بالای liquid.css).

### ریسک‌ها
| ریسک | اثر | کاهش |
|------|-----|------|
| تضاد specificity با لایه‌های `!important` قبلی | بالا | فایل آخر + پیشوند `html[data-theme][data-theme]` و `#view-host`/`#app` |
| خرابی خوانایی در تم روز | متوسط | متغیرهای `--vxl-*` جدا برای day/light + بررسی اسکرین‌شات |
| افت کارایی فیلتر SVG/انیمیشن | متوسط | فقط آواتارها، `rAF` فقط هنگام تغییر، خاموشی با reduced-motion/انیمیشن خاموش |
| تداخل JS با منطق موجود | کم | بدون دست‌زدن به هندلرها؛ فقط تزئینی و idempotent |

---

## فاز ۲.۷ — پروفایل تلگرامی طبق اسکرین‌شات‌های مرجع + هیروی کشسان

هدف: جایگزینی ظاهر پروفایل خود با سه اسکرین‌شات مرجع (حالت عادی، هیروی بازشدهٔ
تمام‌قد، حالت اسکرول‌شده) و انتقال رفتار فنری پروتوتوی تأییدشده به اپ اصلی.

### تصمیم‌ها
- پروتوتوی `vx-hero-test` کنار گذاشته شد؛ پیاده‌سازی مستقیم در فایل‌های اصلی
  (`public/app.js`، `public/tg/liquid.css`، `public/liquid.js`).
- هر ردیف اطلاعات «مقدار بالا / برچسب پایین»، بدون آیکون‌تیل و فلش؛ اکشن‌ها آیکون
  بالا و برچسب پایین (تنظیم عکس / ویرایش اطلاعات / تنظیمات) با همان هندلرهای قبلی.
- `HeroController` (فنر k=190 c=18، اورشوت ≈۵٪): در بالای صفحه wheel/touch pull/
  mouse drag/ArrowUp → باز شدن مربع ۴۴۴×۴۴۴؛ اسکرول پایین/ArrowDown → جمع شدن.
  `reduced-motion` → پرش آنی بدون فنر. افکت‌های `::before/::after` قدیمی هیرو خنثی شد.
- نسخه‌ها: `vortex-v470`، `app.js?v=313`، `tg/liquid.css?v=2`، `liquid.js?v=2`.

### نتیجه
- ۳۰/۳۰ چک Playwright (لِی‌اوت rest/expanded/scrolled، فنر، اورشوت/آندر‌شوت،
  تب‌ها، تم روز، reduced-motion) و ۹/۹ چک هندلرها (فایل‌چوسر، ویرایش، فوکوس
  موبایل، منوها، پست جدید، بازگشت) پاس شد.
- `node --check` تمیز؛ `lint:theme` فقط تخلف از قبل موجود `phase5.css .tg-skel::after`؛
  `npm test` 162/162 (پس از بازسازی خوشهٔ PG تست با UTF8).
- commit/push انجام نشد (نیازمند تأیید صریح کاربر).
