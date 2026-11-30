# Group / Channel / Bot management — فاز پیادهسازی

**Stack decision (تأییدشده توسط you):** پروژه vanilla JS است؛ کامپوننتها بهصورت ES-module/clasic script با JSDoc نوشته شدند، نه React+TS. state همان `window.state` و سرویس همان `VXGroupSettings._svc` است.

## فایلهای ایجادشده
- `public/components/AvatarUploader.js` — گالری/دوربین/حذف، پیشنمایش دایرهای
- `public/components/PermissionMatrix.js` — ۸ مجوز گروه + ۱۰ مجوز ربات
- `public/components/AdminRightsPanel.js` — شیت قابلاستفاده برای ادمین و ربات (عنوان سفارشی)
- `public/components/InviteLinkManager.js` — لیست/ساخت/کپی/لغو لینک (از طریق سرویس موجود)
- `public/components/MemberList.js` — جستجو، نقشها، promote/restrict/kick/ban
- `public/components/AdminLog.js` — فیلتر بر اساس نوع عمل و ادمین
- `public/components/ConfirmModal.js` — تأییدیهای خطرناک با ESC
- `public/components/BotManager.js` — لیست رباتها + افزودن/ویرایش مجوز/حذف (سرویس TODO)
- `public/components/GroupManagementPanel.js` — پنل اصلی ویرایش گروه/کانال
- `public/components.css` — تم dark-glass RTL، drawer 250ms، حداقل ۴۸px ردیفها

## فایلهای تغییریافته
- `public/index.html` — لینک `components.css?v=2` و ۹ اسکریپت کامپوننت
- `public/tg/group-info.js` — اکشن «ویرایش» برای staff/owner + هدایت به پنل جدید
- `public/sw.js` — `vortex-v329`، اضافه شدن assetهای جدید به SHELL

## تست واقعی
`node scripts/test-group-management.js` → **8/8 PASS** (دسکتاپ ۱۴۴۰ و موبایل ۳۹۰):
```
panel-open  {title:"ویرایش گروه", name:"گروه تست مدیریت", sections:[نوع و دسترسی, مجوزها و دسترسی, اجتماع, رباتها 0, منطقه خطر], rows:13, fits:true}
permission-matrix {items:8, title:"مجوزها"}
no-page-errors {errs:[]}
```
اسکرینشاتها: `screenshots/group-management/{main,panel}-{desktop,mobile}.png`

## چکها
- `node --check` روی تمام فایلهای `public/components/` → PASS
- `node node_modules/eslint/bin/eslint.js public/components public/tg/group-info.js` → ۰ خطا
- `python scripts/check-public-encoding.py` → ۰ مشکل
- CSP hashes تحت تأثیر قرار نگرفت (هیچ inline script اضافه نشد)

## صادقانه / تأییدنشده
1. **React+TypeScript پیاده نشد** — طبق تصمیم you مسیر vanilla JS انتخاب شد.
2. **pixel-faithful به اسکرینشات مرجع تأییدنشده** — تصویر مرجع در محیط موجود نبود؛ ساختار Telegram-like پیاده شد.
3. **درگاه/API رباتها موجود نیست** — `BotManager` با TODO روی `updateSettings({bots})` کار میکند؛ endpoint اختصاصی `/api/groups/:id/bots` نیاز به بکاند دارد.
4. **انقضاء/محدودیت تعداد استفاده لینک دعوت** و **ویرایشگر متن پیام خوشآمد** و **انتخابگر واکنشها** فقط بهصورت ردیف/shell پیاده شدند، نه CRUD کامل.
5. **اعتبارسنجی username عمومی** (`@[a-z0-9_]{5,32}`) و **virtualized member list** و **focus trap کامل** پیاده نشدند (ESC و aria-label هست).
6. **تست ذخیره واقعی (Save)** و حذف گروه با بکاند Postgres/R2 تأییدنشده؛ فقط رندر و تعامل محلی تست شد.
