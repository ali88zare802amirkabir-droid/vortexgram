# صفحهٔ تماس — ارتقای بصری (فاز جدید)

پایه: `a044646` · فقط ظاهر تغییر کرد؛ ماشین حالت تماس، کانال LiveKit و منطق disconnect دستنخوردهاند.

| مورد | قبل (شاهد) | بعد (شاهد) | نتیجه |
|---|---|---|---|
| پشت تماس | تک رنگ تیره + دو radial ساده | aurora بنفش/سیان/قرمز با `conic-gradient` متحرک روی کارت (`vxCallSpin`) | ✅ |
| کارت | `radius 22–28px`، سایه تک لایه | `radius 32px` (موبایل 28)، سایه ۴ لایه +inner glow + conic blur | ✅ |
| هدر | فقط timer | `VORTEX CALL` gradient + نشانگر کیفیت `HD` با ۳ میله سبز | ✅ |
| آواتار | ۹۶px (موبایل ۸۴) با حلقه ساده | ۱۱۲px (موبایل ۱۰۴)، گرادIENT بنفش→سیان، حلقهٔ مدار چرخان (`call-orbit`) + ripple نبضی | ✅ |
| نام/زیرنویس | ساده | 24px با text-shadow بنفش، رنگ مات، فاصلهٔ tighter | ✅ |
| تایمر | pill طلایی | pill بنفش شفاف با inner glow و tabular-nums | ✅ |
|.active | بدون موج زنده | ۲۸ میلهٔ waveform (`call-wave`) با animation موجی و delay تدریجی | ✅ |
| دکمهها | ۵۶px ساده | ۶۰px neumorphic: سایه برجسته در حالت عادی، معکوس شدن سایه در `:active`، برجستهتر شدن Accept/Hangup | ✅ |
| نوار مینیمال | ساده | گرادIENT بنفش/سیان + هاله + آواتار حلقهدار | ✅ |
| reduced-motion | فقط دکمهها | تمام انیمیشنهایجدید خاموش میشوند | ✅ |

## اسکرینشاتها
- قبل: `screenshots/calls-before/{call-incoming,call-outgoing,call-active,call-minibar}-{desktop,mobile}.png`
- بعد: `screenshots/calls-after/{...}.png`

## چکها
- `node scripts/test-call-skin.js` → **2/2 PASS** (`avatarSize:112/104`, `btnSize:60`, `waveBars:28`, `cardFits:true`, `errs:[]`)
- `node scripts/test-csp-hashes.js` → 4/4 · `node --test tests/csp-hash.test.js` → 5/5 (هیچ inline script اضافه نشد)
- `node node_modules/eslint/bin/eslint.js .` → ۰ خطا
- `python scripts/check-public-encoding.py` → ۰ مشکل
- SW: `vortex-v327` · `app.js?v=263` · `style.css?v=216`

## تأییدنشده
- تماس واقعی LiveKit مجدداً اندازهگیری نشد (زیرساخت خارجی).
- Lighthouse اجرا نشد.
