# Changelog

تمام تغییرات قابل توجه در این قالب مستند میشوند.
قالب بر اساس [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) است.

## [Unreleased]

### Added
- مستندات کامل پروژه: README، architecture، deployment، api، security، troubleshooting، backup
- اسکریپت `check-repo-secrets.js` در `npm test`
- fail-fast و حالت «degraded» در production هنگام نبود ذخیرهساز پایدار
- اسکریپتهای مهاجرت `migrate-json-to-pg.js` و `migrate-uploads-to-r2.js` (dry-run پیشفرض)
- توست «نسخهی جدید آماده است» هنگام آپدیت SW در حالتهای مشغول

### Changed
- خارج کردن ۲۹ فایل آپلود از ردیابی Git و تقویت `.gitignore`
- نمایش commit/زمان ساخت/نسخهٔ SW در `/api/version` و صفحهٔ «درباره»

### Security
- هشدار حقوقی: مخزن PUBLIC است و `data/db.json` در تاریخچهٔ قدیمی حضور داشته؛ چرخش رازها و پاکسازیhistory توسط صاحب پروژه لازم است.

## [1.0.0] - 2026-11-22

### Added
- چت realtime، گروه/کانال، واکنشها، سنجاق، فوروارد
- ویرایشگر عکس (برش/چرخش/تاریخچه)، دیالوگ ارسال رسانه
- تماس LiveKit، R2، PWA، تم روز/شب

[Unreleased]: https://github.com/ali88zare802amirkabir-droid/vortexgram/compare/master...HEAD
[1.0.0]: https://github.com/ali88zare802amirkabir-droid/vortexgram/releases/tag/v1.0.0
