# گزارش — دیالوگ «پیش‌نمایش و ارسال» به سبک Telegram Web (URIDOX skin)

تاریخ: 2026-11-19 — شواهد: `docs/attach-composer-results.json` (**32/32**) + `docs/attach-composer-extra-results.json` (**5/5**)

## گام ۰ — ممیزی (گزینه ← واقعی؟ ← نیاز سرور)

| گزینه | قابل پیاده‌سازی واقعی؟ | نیاز سرور | وضعیت |
|---|---|---|---|
| فشرده‌سازی ↔ ارسال به‌صورت فایل (اصل کیفیت) | بله (کاربر بالای فرم؛ asFile ⇒ kind=file) | فیلد `asFile` (bool) + پذیرش `kind:'file'` | پیاده‌سازی شد |
| گروه‌بندی آلبوم ↔ ارسال جداگانه | بله (`kind:'album'` موجود) | فقط پشتیبانی آلبوم + caption برای آلبوم | پیاده‌سازی شد |
| کپشن بالا/پایین | بله (رندر کلاینت) | فیلد `captionAbove` (bool) | پیاده‌سازی شد |
| اسپویلر per-item | بله (**فقط کلاینتی**: تار تا کلیک گیرنده) | فیلد `spoiler` (bool) | پیاده‌سازی شد (محدودیت اعلام‌شده) |
| ویرایش ساده (برش/چرخش) | بله (canvas، `openAvatarCrop`) | — | پیاده‌سازی شد |
| ارسال بی‌صدا | بله | فیلد `silent` (موجود) + احترام در notification | پیاده‌سازی شد |
| افزودن فایل بیشتر / حذف تکی / drag&drop / paste | بله | — | پیاده‌سازی شد |
| ارسال زمان‌بندی‌شده | خیر در این دیالوگ (مسیر outbox جداست) | — | **ساخته نشد** (طبق قانون) |
| تایمر خودتخریب | خیر (سرور ندارد) | — | **ساخته نشد** |

## جدول گزینه ← تست ← نتیجه (شواهد واقعی)

| گزینه/رفتار | تست | شاهد | نتیجه |
|---|---|---|---|
| ساختار دیالوگ (عنوان «ارسال ۲ عکس»، ۵ گزینه ⋮، نوار بندانگشت + افزودن) | dialog-* (۶ ترکیب) | `{"title":"ارسال ۲ عکس","menuCount":5,"thumbs":2,"hasAdd":true}` | PASS ۶/۶ |
| اسپویلر (تار در پیش‌نمایش) | spoiler-toggle-* | `{"veils":2}` | PASS ۶/۶ |
| گیرنده: آلبوم + اسپویلر + کپشن بالا | receiver-render-* | `{"hasAlbum":true,"hasSpoiler":true,"capAbove":true}` | PASS ۶/۶ |
| ارسال بی‌صدا (silent در پیام) | silent-flag-* | `{"silentOk":true}` | PASS ۶/۶ |
| بدون خطای کنسول | console-* | `[]` | PASS ۶/۶ |
| Esc بستن / Enter ارسال | keyboard-esc/enter | `{"closedEsc":true}` / `{"closedEnter":true}` | PASS |
| ارسال به‌صورت فایل (compress off) | send-as-file | `{"kind":"file","asFile":true,"hasFileRow":true}` | PASS |
| ارسال جداگانه (album off) دو پیام | separate send | `{"before":2,"after":4}` | PASS |
| reveal اسپویلر با کلیک گیرنده | spoiler reveal | `{"beforeBlur":true,"afterClickBlur":false,"veils":2}` | PASS |
| افزودن/حذف آیتم | add/delete | `{"before":2,"afterAdd":3,"afterDelete":2}` | PASS |

## تغییرات کلیدی
- بازنویسی کامل `openAttachPreviewModal` (دسکتاپ مودال وسط، موبایل sheet تمام‌ارتفاع): سربرگ با عنوان داینامیک + منوی ⋮ + بستن؛ ناحیه‌ی پیش‌نمایش (تک‌عکس/آلبوم + نوار بندانگشت + افزودن)؛ اقدامات per-item (ویرایش/اسپویلر/حذف)؛ فیلد کپشن با ایموجی و شمارنده؛ ارسال/انصراف؛ localStorage برای انتخاب‌ها (`vx_attach_prefs`).
- رندر گیرنده: `bodyEl` حالا `m.spoiler` را با veil+blur و `m.captionAbove` را با `.media-cap.above` اعمال می‌کند.
- سرور: افزودن `spoiler`/`captionAbove`/`asFile` (همه `!!` Boolean)، و **اصلاح باگ قبلی**: کپشن آلبوم قبلاً ذخیره نمی‌شد؛ اکنون `content` برای `kind:'album'` ذخیره می‌شود.
- اصلاح ریشه‌ای `doSend`: throttle/duplicate فقط برای متن؛ ارسال‌های رسانه‌ای پشت‌سرهم (ارسال جداگانه/سریع) دیگر حذف نمی‌شوند.
- silent: `dispatchChatNotification` اگر `m.silent` باشد صدا/اعلان نمی‌فرستد (badge خوانده‌نشده حفظ می‌شود).

## بررسی امنیتی (فیلدهای جدید)
- تمام فیلدهای جدید با `!!` به Boolean تبدیل می‌شوند (بدون تزریق)، `content` برای آلبوم با `slice(0,maxLen)` محدود، آیتم‌های آلبوم با regex `/^\/uploads\/[\w.-]+$/` اعتبارسنجی می‌شوند. یافتهٔ HIGH: ندارد.

## بررسی‌ها
- `scripts/test-attach-composer.js` → **32/32** · `scripts/test-attach-composer-extra.js` → **5/5**
- `node scripts/test-theme.js` → **11/11**
- `python scripts/check-public-encoding.py` → **۰ مشکل** · `node --check` → PASS
- اسکرین‌شات‌ها: `screenshots/attach-composer/*-composer.png`, `*-receiver.png` (۶ ترکیب)
- کش: `vortex-v312` (+`app.js?v=248`, `style.css?v=209`)

## محدودیت‌ها (صریح)
1. **اسپویلر فقط کلاینتی است**: پیام شامل `spoiler:true` ذخیره می‌شود و گیرنده نسخهٔ اپ، رسانه را تار نشان می‌دهد تا کلیک کند؛ اما این یک «فیلتر نمایش» است، نه رمزنگاری/حذف واقعی. کلاینت‌های دیگر (API خام) محتوا را می‌بینند.
2. **ارسال زمان‌بندی‌شده و تایمر خودتخریب** در این دیالوگ ساخته نشدند (سرور واقعی برای خودتخریب وجود ندارد؛ زمان‌بندی مسیر جداگانه دارد).
3. ویرایش ویdeo (برش/چرخش) پشتیبانی نمی‌شود؛ ویرایش تصویری (crop/rotate) واقعی است.
