# راهنمای استقرار امن — VORTEXGRAM

## متغیرهای محیطی Render

### ضروری (بدون این‌ها سرور بوت نمی‌شود یا ناامن است)

| متغیر | معنی | مقدار نمونه | اگر اشتباه باشد |
|-------|------|-------------|------------------|
| `NODE_ENV` | محیط اجرا | `production` | در development، کد OTP در پاسخ API برگردانده می‌شود |
| `DATABASE_URL` | آدرس PostgreSQL | `postgres://user:pass@host:5432/db` | بدون آن، داده‌ها در فایل JSON ذخیره می‌شوند (از بین می‌روند) |
| `PUBLIC_ORIGIN` | آدرس عمومی سایت | `https://vortexgram.ir` | CSP و WebSocket به درستی کار نمی‌کند |
| `ALLOWED_ORIGINS` | origins مجاز برای WebSocket | `https://vortexgram.ir,https://www.vortexgram.ir` | WebSocket اتصال را رد می‌کند (403) |
| `TRUST_PROXY` | تعداد hopهای پروکسی | `1` | IP واقعی خوانده نمی‌شود، rate-limit بی‌اثر می‌شود |

### احراز هویت و امنیت

| متغیر | معنی | مقدار نمونه | اگر اشتباه باشد |
|-------|------|-------------|------------------|
| `VX_SHOW_OTP_ON_PAGE` | نمایش کد OTP در پاسخ API/صفحه (حالت تست پیش‌فرض) | پیش‌فرض روشن؛ برای امن‌سازی `0` بگذارید | پیش‌فرض پروژه: کد روی صفحه نمایش داده می‌شود و پیامکی ارسال نمی‌شود |
| `VX_SEND_SMS` | اجازهٔ ارسال واقعی پیامک با Kavenegar | پیش‌فرض خاموش؛ فقط `1` روشن می‌کند | تا وقتی اشتراک پیامکی ندارید خاموش بماند |
| `VX_HIDE_CODE` | مخفی کردن OTP در پاسخ (وقتی حالت تست خاموش است) | `1` | فقط وقتی `VX_SHOW_OTP_ON_PAGE=0` باشد اثر دارد |
| `ALLOW_DEV_OTP` | فعال‌سازی devCode در development (حالت تست خاموش) | `0` (یا unset) | در production هرگز 1 نگذارید |
| `VX_NO_OTP` | ورود بدون OTP (فقط تست) | unset | در production نباید 1 باشد |
| `VX_DISABLE_PHONE_AUTH` | غیرفعال‌سازی ورود با شماره | `0` (یا unset) | 1 = ورود با شماره غیرفعال |

### AI (اختیاری)

| متغیر | معنی | مقدار نمونه |
|-------|------|-------------|
| `GROQ_API_KEYS_STR` | کلیدهای Groq | `gsk_...` |
| `GEMINI_API_KEY` | کلید Gemini | `AIza...` |
| `NVIDIA_API_KEY` | کلید NVIDIA | `nvapi-...` |
| `OPENROUTER_API_KEY` | کلید OpenRouter | `sk-or-...` |

### ذخیره‌سازی (اختیاری اما توصیه‌شده)

| متغیر | معنی | مقدار نمونه | اگر تنظیم نشود |
|-------|------|-------------|------------------|
| `R2_ACCOUNT_ID` | Cloudflare R2 account | `abc123` | فایل‌ها در دیسک کانتینر ذخیره می‌شوند (از بین می‌روند) |
| `R2_ACCESS_KEY_ID` | R2 access key | `...` | همان بالا |
| `R2_SECRET_ACCESS_KEY` | R2 secret key | `...` | همان بالا |
| `R2_BUCKET` | نام bucket | `vortexgram-uploads` | همان بالا |
| `R2_PUBLIC_BASE` | URL عمومی R2 | `https://pub-xxx.r2.dev` | فایل‌ها فقط از طریق سرور قابل دسترسی هستند |

### تماس صوتی (اختیاری)

| متغیر | معنی | مقدار نمونه |
|-------|------|-------------|
| `LIVEKIT_API_KEY` | LiveKit API key | `API...` |
| `LIVEKIT_API_SECRET` | LiveKit API secret | `...` |
| `LIVEKIT_WS_URL` | LiveKit WebSocket URL | `wss://meet-xxx.livekit.cloud` |

### پیامک (اختیاری)

| متغیر | معنی | مقدار نمونه |
|-------|------|-------------|
| `KAVENEGAR_KEY` | کلید Kavenegar | `...` |
| `KAVENEGAR_SENDER` | شماره فرستنده | `1000...` |

### امنیت (توصیه‌شده)

| متغیر | معنی | مقدار نمونه | توضیح |
|-------|------|-------------|-------|
| `ALLOWED_ORIGINS` | Origins مجاز برای WebSocket | `https://vortexgram.ir` | جداسازی با کاما |
| `TRUST_PROXY` | تعداد hopهای پروکسی | `1` | روی Render: 1 |
| `VX_HIDE_CODE` | مخفی کردن OTP | `1` | در production حتماً 1 |

### بررسی هنگام بوت (Production)

سرور در production بررسی می‌کند:
- اگر `ALLOWED_ORIGINS` تنظیم نباشد → هشدار
- اگر `PUBLIC_ORIGIN` تنظیم نباشد → هشدار
- اگر `VX_NO_OTP=1` در production → امتناع از بوت (FATAL)
- اگر `DATABASE_URL` تنظیم نباشد → هشدار (داده‌ها ephemeral)

### چک‌لیست قبل از deploy

- [ ] `NODE_ENV=production`
- [ ] `DATABASE_URL` تنظیم شده (PostgreSQL)
- [ ] `PUBLIC_ORIGIN` با آدرس واقعی سایت
- [ ] `ALLOWED_ORIGINS` با دامنه‌های مجاز
- [ ] `TRUST_PROXY=1`
- [ ] `VX_SHOW_OTP_ON_PAGE=0` و `VX_HIDE_CODE=1` (فقط اگر حالت تست/نمایش کد روی صفحه را خاموش کرده‌اید؛ پیش‌فرض پروژه طبق تصمیم کاربر روشن است — AGENTS.md)
- [ ] `VX_SEND_SMS=1` فقط اگر اشتراک پیامکی Kavenegar فعال است
- [ ] `VX_NO_OTP` تنظیم نشده (یا 0)
- [ ] `R2_*` متغیرها برای ذخیره‌سازی پایدار
- [ ] `LIVEKIT_*` برای تماس صوتی
- [ ] `KAVENEGAR_KEY` برای ارسال پیامک

### توجه
- آدرس `vortexgram.ir` نمونه است — آدرس واقعی سایت خود را جایگزین کنید
- تاریخچهٔ git هنوز `data/db.json` و `public/uploads/` را دارد — نیاز به `git filter-repo`
- Android: اجرای `node scripts/patch-android-security.js` پس از `npx cap sync android`
