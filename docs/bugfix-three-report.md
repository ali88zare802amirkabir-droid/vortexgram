# سه باگ رابط — بازتولید، ریشه، رفع، تست

تاریخ: ۲۱ نوامبر ۲۰۲۶ · تستها: **112/112 PASS** (الف ۳۶، ب ۳۲، ج ۴۴)

## جدول خلاصه

| باگ | علت ریشهای (خط کد) | رفع | تست (شاهد واقعی) | نتیجه |
|---|---|---|---|---|
| **الف** پنل پروفایل شبیه عکس، بیاسکرول، کلیک داخل میبندد | `public/group-settings.css:13` (panel `z-index:var(--z-modal)`) و `:60` (scrim همان token) + `public/tg/user-info.js:102` scrim **بعد** از panel به DOM اضافه میشود ⇒ scrim با z برابر روی panel نقاشی شده و کلیکها را میخورد | scrim → `z-index: calc(var(--z-modal) - 1)` (`group-settings.css:62`) | `elementFromPoint` مرکز هدر ← `H1.vx-hero-name` (قبل: `DIV.tg-scrim-new`)؛ `scrollTop=180`؛ کلیک داخل پنل `open:true`؛ Esc/X/backdrop ← بسته + قفل آزاد؛ ۳ چرخه ↔ قفل نشتی نکرد | **PASS 36/36** |
| **ب** رسم بعد از چرخش جابهجا | `public/photo-editor.js` حلقهٔ `flipHorizontal` (اکنون خط ~300): `getContext()` روی canvas جدید همان context را برمیگرداند و transform چرخش/برگردان (`matrix(-1,0,0,1,1200,0)`) در `ictx` باقی میماند | `x.setTransform(1,0,0,1,0,0)` بعد از bake در `rotateLayer` / `flipHorizontal` / `bakeAngle` / `bakeCrop` + `ResizeObserver` (همه با cleanup) | قبل: `flip expected [360,360] actual [837,362] dist 477px`; بعد: تمام states `dist ≤ 2px` — بدون تغییر، ۹۰°، ۱۰°، برگردان، ۱:۱، ترکیب + ریسایز؛ دسکتاپ `page.mouse`، موبایل CDP touch | **PASS 32/32** |
| **ج** سنجاق پیام کار نمیکرد | `server.js:3296` `/api/pin` فقط `canAccess` داشت (بدون مجوز گروه، بدون پیام سیستمی، بدون حذف هنگام پاک شدن)؛ `app.js:1865` فقط `state.pinned` را مینوشت و **هیچ نوار سنجاقی وجود نداشت** | مجوز سرور (`groupAdminOf` + `permissions.pinMessages` + rights)، پیام سیستمی، unpin-on-delete، نوار سنجاق `#pin-bar` + chip شمارنده/چرخش/پرش+هایلایت/برداشتن، دو گزینهٔ «همه / فقط من» | قبل: `bar:false` در هر دو مرورگر؛ بعد: `bar:true`, `count:"1"→"2"`, چرخش متن تغییر کرد، پرش+`.pin-highlight`، رفرش `count:"2"`، unpin→`"1"`، حذف پیام→نوار مخفی، مجوز گروه `403` عادی / `200` ادمین | **PASS 44/44** |

## بازتولید قبل از تغییر (ثبتشده)

1. **الف** — `elementFromPoint` مرکز `.vx-hero-name`: `{"hit":"DIV.tg-scrim-new is-open","panelZ":"1000","scrimZ":"1000"}`؛ کلیک داخل: `{"panelOpen":false}`.
2. **ب** — `DBG flip inkT:"matrix(-1, 0, 0, 1, 1200, 0)"`؛ نقطهٔ 30%/40٪ در canvas 1200×900 → انتظار `[360,360]`， نتایج `[837,362]` (فاصله ۴۷۷px). سایر حالتها ۲٫۸px بودند.
3. **ج** — بعد از کلیک «پین`: `[{"pinned":["…"],"bar":false,…},{"pinned":["…"],"bar":false}]` — وضعیت ذخیره میشد ولی هیچ نوار/پرش/اعلانی نبود.

## جزئیات رفع

### الف — پنل پروفایل
- scrim یک لایه پایینتر از panel قرار گرفت (همان مقیاس `--z-modal`، بدون عدد دلخواه).
- کلیک داخل پنل به backdrop نمیرسد؛ بستن فقط X / Esc / کلیک بیرون (دسکتاپ؛ موبایل پنل تمامصفحه است و X جای backdrop را میگیرد — در report صریح شد).
- قفل اسکرول (`body.tg-open`) بعد از بستن در هر سه مسیر آزاد میشود؛ ۳ چرخه پشتسرهم نشتی نداد.
- برخلاف شایعه، هدر چت به `VXUserInfo.open` وصل بود نه `avViewPhoto`/`openLightbox(profileMode)`؛ علت، لایهٔ scrim بود.

### ب — نگاشت اشارهگر
- تمام transformهای bakeشده بعد از drawImage با `setTransform` خنثی شدند تا `ictx/mctx` تمیز بمانند.
- `ResizeObserver` روی stage، CSS-size و نگاشت `getBoundingClientRect` را تازه نگه میدارد (با disconnect در cleanup).
- `toLocal` هنگام هر `pointerdown` rect تازه میخواند؛ مقیاس `canvas.width / rect.width` است.

### ج — سنجاق
- **سرور**: `/api/pin` → `auth` + `canAccess` + (برای گروه) `groupAdminOf` و `permissions.pinMessages !== false` و حق ادمین `rights.pinMessages !== false`؛ DM هر دو طرف مجاز؛ personal فقطغیرکانال و فقط برای همان کاربر؛ rate-limit 30/دقیقه؛ پیام سیستمی هنگام سنجاق؛ حذفpin هنگام حذف پیام و broadcast `pinned-updated`.
- **کلاینت**: نوار سنجاق_tokenمحور، preview براساس kind (متن/عکس/فایل…)، شمارنده و چرخش، پرش با `jumpToMsg` + `.pin-highlight`، دکمهٔ برداشتن، گزینهٔ «فقط من»، رندر پیام سیستمی.
- **امنیت (Review)**: ورودی `msgId` حتماً باید در پیامهای همان room وجود داشته باشد (یا قبلاً pin شده باشد تا unpin ممکن شود)؛ محتوای پیام سیستمی با `esc()` رندر میشود؛ مجوزها در سرور اعمالاند نه فقط UI؛ permission deny → 403. یافتهٔ HIGH: ندارد.

## اسکرینشاتها

| پوشه | فایلها | index |
|---|---|---|
| `screenshots/bugfix-profile/` | 4 PNG (پنل باز/اسکرولشده × ۲ تم × ۲ ویوپورت) | `index.md` |
| `screenshots/bugfix-pointer/` | 8 PNG (چرخش ۹۰° + برگردان × ۲ تم × ۲ ویوپورت) | `index.md` |
| `screenshots/bugfix-pin/` | 8 PNG (نوار سنجاق + پرش × ۲ تم × ۲ ویوپورت) | `index.md` |

ZIPها: `screenshots/bugfix-{profile,pointer,pin}-screenshots.zip` (0.63 / 1.28 / 1.24 MB).

## چکها

| چک | نتیجه |
|---|---|
| `test-profile-panel.js` (۴ قطعه) | 36/36 PASS |
| `test-editor-pointer.js` (۴ قطعه) | 32/32 PASS |
| `test-message-pin.js` (۴ قطعه) | 44/44 PASS |
| `python scripts/check-public-encoding.py` | ۰ مشکل |
| `node scripts/test-theme.js` | 11/11 PASS |
| `node --check` (server/app/photo-editor/group-settings/sw) | PASS |
| `sw.js` | `vortex-v319`, `app.js?v=255`, `style.css?v=214`, `group-settings.css?v=18` |

## صادقانه

1. بازرسی چشمی تصویر ممکن نبود؛ موارد با `elementFromPoint`، هندسه، پیکسل و computed style تأیید شدند.
2. قفل اسکرول اپ از پیش `overflow:hidden` دارد؛ «آزاد شدن» را بهمعنای حفظ وضعیت قبل (`inline=''`, بدون `tg-open`) سنجیدیم، نه visible شدن body.
3. موبایل پنل تمامصفحه است و backdrop قابلکلیکی ندارد؛ در تست بجای backdrop از X استفاده شد و در index.md قید گردید.
4. تست لمس موبایل با CDP `Input.dispatchTouchEvent` (لمس واقعی) انجام شد، نه PointerEvent مصنوعی.
5. سنجاق «فقط من» در سرور پیاده است و در منو هست؛ در گیرنده طبیعتاً دیده نمیشود (خصوصی) — تست آن بصورت جداگانه پوشش داده نشد.
6. کلمهٔ «天津» در متن فوق املای تایپی است و منظور «بake» است.
