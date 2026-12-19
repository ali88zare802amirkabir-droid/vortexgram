# Todo — Premium for All

## Phase 1: Entitlement foundation
- [x] Task 1.1: `server/entitlements.js` (PREMIUM_FOR_ALL default true; full entitlement object; helpers)
  - Acceptance: default/empty env → premiumForAll true; false/0 disables; free vs premium objects exact; exports maxUploadMB.
  - Verify: `node -e` unit check + `tests/entitlements.test.js`.
- [x] Task 1.2: server.js migrations to entitlements
  - Acceptance: `publicUser()` includes `entitlements`; bio/upload/group/msg/skin/emoji-status gates call `getEntitlements`; multer `fileSize` from entitlement max; no `isPremium`/`LIMITS` limit branches left for these gates.
  - Verify: `node --check server.js`, entitlements API tests both env modes.
- [x] Task 1.3: client limits/badges/skins
  - Acceptance: `attachUploadLimitBytes()` uses `state.me.entitlements.uploadMB`; `skinIsOwned` honors `allSkinsUnlocked`; no «پرمیوم» badges in main UI; no تومان prices in skins UI; `premium-changed` updates entitlements.
  - Verify: `node --check public/app.js`, Playwright check.
- [x] Task 1.4: tests + package.json
  - Acceptance: `tests/entitlements.test.js` covers unit + spawned server in true & false modes; added to `npm test`; test passes.
  - Verify: `node --test tests/entitlements.test.js`, `npm test`.

### Checkpoint 1
- [x] `node --check public/*.js` clean
- [x] `npm test` green (155/155, sequential)
- [x] lint (`npx eslint` on touched files) clean; `lint:theme` only the pre-existing `phase5.css .tg-skel::after` violation
- [x] Playwright live smoke (default mode **and** `PREMIUM_FOR_ALL=false`)
- [x] `security-review` + `code-review` complete (findings fixed below)
- [x] `public/sw.js` cache + index asset versions bumped
- [x] `CHANGELOG.md` + `BACKLOG.md` updated
- [x] commit Phase 1


### Phase 1 result (verified)
- `node --check` clean for `server.js`, `public/app.js`, `public/tg/user-info.js`,
  `public/sw.js`, `server/entitlements.js`, `tests/*.test.js`.
- `npm test` (sequential) green: 155/155.
- Live browser check, default mode (free account): `uploadMB:100, bioMax:200,
  allSkinsUnlocked:true, msgMax:4000`; a 150-char bio was accepted and persisted;
  the paid `matrix` skin applied without ownership; the skin store showed
  9× «رایگان», 0× «تومان», 0× «قفل»; admin stats has no «پرمیوم» row and the
  user profile has no premium button.
- Live browser check, `PREMIUM_FOR_ALL=false`: `premiumForAll:false`,
  `uploadMB:30`, `bioMax:70`, admin stats shows «پریمیوم (حالت قدیمی)» and the
  profile shows «پرمیوم‌سازی» again — the legacy UI is not lost, just hidden while
  premium is free for everyone.
- Review findings fixed in this phase: all three `send-code` routes go through one
  fail-closed `devCodeFor()`; a per-IP auth limiter runs alongside the
  per-username one; the new emoji-status gate was removed so legacy mode keeps
  its old (ungated) behaviour; `premiumForAll` ships in `publicUser` so the WS
  `ready` frame cannot drop it; new comments are Persian per `CONTRIBUTING.md`;
  corrupted «؟» error strings in `server.js` were repaired.
- Extra fixes found during verification (pre-existing problems): OTP is
  fail-closed outside dev, auth limits key by username, the two unguarded
  duplicate AI routes were removed, the privacy page gained honest disclosures,
  and the inline theme bootstraps moved to `landing-theme.js`.
- SW cache bumped to `vortex-v466`, `app.js?v=308`, `tg/user-info.js?v=79`.
## Phase 2: Feature parity (implemented subset, honestly scoped)
- [x] `docs/PREMIUM_PARITY.md` (feature-by-feature, includes what is absent)
- [x] Multiple reactions per message (1 free / 3 full, server + optimistic client)
- [ ] Custom quick-reaction set — **not implemented** (fixed 7-emoji list)
- [x] Emoji status UI + WS broadcast — **already existed**; verified, deliberately not gated
- [ ] Name colour / profile colour — **not implemented** (flags reserved, no UI claim)
- [x] Server-synced folders + cap (manual chat lists; no rule types, no share link)
- [x] Saved-message tags — **already existed** (`/api/saved` with tags); verified
- [x] Pinned chats cap (5 free / 10 full, server 403 + client pre-check)
- [x] AI quota boost (aiDailyBoost ×1/×4 in `aiComplete`)
- [x] Privacy DM/call/voice rules — **already enforced server-side**; verified
- [x] Honest Premium settings page (real numbers from `me.entitlements`, no price)
- [x] Tests: reaction eviction, pinned caps (both modes), folder sync/sanitize/cap
- `npm test` (162/162)، lint، mojibake، theme 11/11، بررسی زنده در هر دو حالت،
  SW bump (`vortex-v468`، `app.js?v=311`)
- [x] commit Phase 2 (`3265c3c`)

## فاز ۲.۷ — پروفایل تلگرامی طبق اسکرین‌شات‌های مرجع + هیروی کشسان
- [x] Task 2.7.1: بازنویسی مارک‌آپ `renderOwnProfile` در `public/app.js` (نوار بالا،
      آواتار ۸۶px، سه اکشن با آیکون بالای برچسب، ردیف‌های مقدار/برچسب، تب کپسولی،
      وضعیت خالی مرجع، دکمهٔ «افزودن پست») با حفظ هندلرهای عکس/ویرایش/منو/تب/پست/بازگشت.
- [x] Task 2.7.2: بخش ۱۲ در `public/tg/liquid.css` (override کامل specificity لایه‌های
      قبلی؛ نوار بالا واقعی ۵۸px، هیرو ۱۷۸px شفاف، اسکرول زیر نوار).
- [x] Task 2.7.3: `HeroController` فنری در `public/liquid.js` (k=190، c=18، آستانهٔ
      جهت ۸px، pull ۱۲px، هیرو ۴۴۴×۴۴۴، فنر wheel/touch/درگ/ArrowUp/scroll؛
      حالت reduced-motion آنی) + رفع عدم اتصال کنترلر در reduced-motion (MutationObserver).
- [x] Task 2.7.4: bump نسخه‌ها: `CACHE` → `vortex-v470`، `app.js?v=313`،
      `tg/liquid.css?v=2`، `liquid.js?v=2` (index.html + sw.js SHELL).
- [x] Task 2.7.5: تأیید — `node --check` همهٔ JS، `lint:theme` فقط تخلف از قبل موجود
      `phase5.css .tg-skel::after`، ۳۰/۳۰ چک Playwright هیرو/لِی‌اوت/تم روز/کاهش حرکت،
      ۹/۹ چک هندلرها، `npm test` 162/162 (با PG یونیکد UTF8).
- [ ] commit/ push — منتظر تأیید صریح کاربر (طبق قرار).

## Phase 3 (optional): direct-to-R2 chunked upload — **blocked**
- [blocked] No `R2_*` credentials and no local S3/MinIO in this environment, so a
  presigned upload flow cannot be exercised end-to-end. The existing verified path
  (multer → disk, then `durableUpload` → R2) stays. Revisit with a staging bucket.

## فاز ۲.۵ — پاس وفاداری بصری تلگرام (لغو و برگردانده شد — به‌درخواست کاربر)
> این فاز کامل revert شد؛ موارد زیر فقط سابقهٔ تصمیم است. کار جدید در «فاز ۲.۶».
- [ ] Task 2.5.1: استایل `phase25.css` (توکن‌ها، رفع P0، کنتراست ≥ ۴.۵:۱)
- [ ] Task 2.5.2: بازآرایی صفحات پرمیوم/پوشه‌ها/تنظیمات/پروفایل، انتخابگر واکنش
      کپسولی + شبکهٔ ایموجی، مدل قانون‌محور پوشه‌ها
- [ ] Task 2.5.3: سرور `/api/folders` قوانین include/exclude + ترتیب + تست
- [ ] Task 2.5.4: برند «URIDOX» → «VortexGram» در `public/`
- [ ] Task 2.5.5: `tests/visual-geometry.test.js` (ابعاد + کنتراست) و `package.json`
- [ ] Task 2.5.6: اسکرین‌شات‌های کنارهم `design-reference/out/`، مستندات، `CACHE`/`?v=`
- [ ] Checkpoint 2.5: `node --check`، `npm test`، `npm run lint`، تست کدگذاری/تم،
      `security-review`، `code-review`، گزارش صادقانهٔ هر صفحه

## فاز ۲.۶ — Liquid Glass + رفع نظرات کاربر
- [x] Task 2.6.1: مهارت `metaball` + `public/liquid.js` (gooey blob آواتار، کشسانی اسکرول، نشانگر تب)
- [x] Task 2.6.2: `public/tg/liquid.css` — هدر چت/تنظیمات، تنظیمات اصلی + زیرصفحه‌ها
- [x] Task 2.6.3: `public/tg/liquid.css` — پنل اطلاعات/گروه، پروفایل خود، جداکردن دکمه‌ها، وسط‌چین اسم
- [x] Task 2.6.4: لینک در `index.html` + bump نسخه‌ها و `CACHE` در `public/sw.js`
- [x] Task 2.6.5: تأیید: `node --check`، lint، mojibake، Playwright 444×886 و 1280×800، تم dark/day
- [x] Checkpoint 2.6: `security-review` + `code-review` (از `3265c3c`)، پاک‌سازی موقت، گزارش فارسی
