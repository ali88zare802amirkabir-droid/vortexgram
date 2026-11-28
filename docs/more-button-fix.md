# دکمهٔ «بیشتر» — بازتولید، ریشه، رفع، تست

## بازتولید (قبل)
کلیک روی `.vx-action-card[data-act="more"]` در پنل اطلاعات کاربر/گروه:
- DOM: `<div class="tg-sheet-scrim is-open">` ساخته میشد و ۴ آیتم داشت،
- ولی هیتست: `rect [0,900,1440,268]` یعنی شیت **زیر viewport** (ارتفاع ۹۰۰) قرار میگرفت؛ `elementFromPoint(720,450)` → `tg-scrim-new` بود،
- نتیجهی کاربر: «هیچ اتفاقی نمیوفته».

شاهد خام: `screenshots/more-button/before-click.png` و `after-click.png` (پیش از رفع).

## ریشه
`future.css` جایی است که `.tg-sheet-scrim` را `position:fixed; inset:0; z-index:...` میکند، ولی **در `public/index.html` لینک نشده است** (فقط style/telegram-tokens/design-system/tokens/shell/group-settings/user-profile/vortex لود میشوند). بنابراین شیت فقط استایلهای سطحی `telegram-tokens.css` را میگرفت و بهعنوان بلوک معمولی انتهای body در y=900 رندر میشد. (`z-index` هم `auto` میماند.)

## رفع
قوانین لازم مستقیماً در `public/style.css` (فایلی که واقعاً لود میشود) اضافه شد:
- `.tg-sheet-scrim/.vx-sheet-scrim/.action-sheet-scrim` → `position:fixed; inset:0; z-index:1500; display:flex; align-items:flex-end;opacity:0→1`
- `.tg-sheet` → عرض `min(560px,100%-16px)`، `max-height:80vh`، گرادIENT تیره، border، box-shadow، transform `translateY(10px)→0`
- `.tg-sheet-item` و حالت danger، handle/title، reduced-motion

بدون بارگذاری `future.css` (که صدها قانون دیگر دارد و میتوانست عوارض جانبی ایجاد کند).

## تست
`node scripts/test-more-button.js` → **3/3 PASS**
```
more-sheet-visible-user  {"z":1500,"opacity":"1","rect":[0,900],"innerY":597,"innerH":296,"items":4,"hit":"tg-sheet-item","title":"بیشتر"}
more-sheet-visible-group {"z":1500,"opacity":"1","rect":[0,900],"innerY":653,"innerH":240,"items":3,"hit":"tg-sheet-item","title":"بیشتر"}
no-console-page-errors   {"logs":[],"errs":[]}
```
اسکرینشات بعد از رفع: `screenshots/more-button/fixed-user.png`, `fixed-group.png`.

## چکها
- eslint ۰ · encoding ۰ · CSP hashes 4/4
- SW: `vortex-v328` · `style.css?v=217`

## تأییدنشده
رفتار آیتمهای داخل شیت (مثلاً مسدود کردن/اشتراکگذاری) جداگانه تست نشد؛ فقط نمایش و قابلکلیک بودن شیت تأیید شد.
