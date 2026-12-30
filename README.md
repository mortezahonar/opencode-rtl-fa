# opencode-rtl-fa

پلاگین پشتیبانی فارسی و راست‑چین برای OpenCode 2.

نسخهٔ ۱.X فقط دو لایهٔ ساده داشت: یک یادآور در system prompt و اضافه کردن U+200F به آغاز خطوط.
نسخهٔ ۱.۱.۰ بر اساس معماری دقیق‌تر [opencode-rtl](https://github.com/razavioo/opencode-rtl) بازنویسی شد تا با OpenCode 2 هماهنگ باشد و متن فنی را دستکاری نکند.

## آنچه انجام میدهد

- دستورالعمل RTL را از طریق `session.hook("context")` به system prompt اضافه میکند.
- وقتی کاربر فارسی مینویسد، مدل را به فکر کردن و نوشتن فارسی تشویق میکند، بدون اینکه زبان کد یا مسیرها را تغییر دهد.
- متن کاربر را هنگام ورود و در پیامهای ارسالی به مدل، با Unicode bidi isolate جدا میکند تا قطعات LTR در میان فارسی خوانا بمانند.
- متن دستیار را در جریان SSE ارائهدهنده بازنویسی میکند؛ چون OpenCode 2 هوک `experimental.text.complete` را حذف کرده است.
- با گزینهٔ `avoidLeadingEnglish` اگر هر خط پاسخ دستیار با کلمهٔ انگلیسی شروع شود، یک پیشوند کوتاه فارسی (پیش‌فرض `ج_`) پس از نشانه‌های Markdown اضافه می‌کند تا خط با کلمهٔ انگلیسی آغاز نشود و از سمت راست شروع شود (خطوط کد دست‌نخورده می‌مانند). با گزینهٔ `anchorAllLines` این پیشوند روی هر خط غیرکد و غیرخالی، حتی خطوط فارسی، عددی، فهرست و خط‌تیره‌دار، در ابتدای خط قرار می‌گیرد تا چیدمان همیشه راست‌به‌چپ باشد؛ خطوط کد و خطوط خالی دست‌نخورده می‌مانند. واژه‌های انگلیسی داخل متن فارسی هم (بیرون از کد، URL و لینک) با RLM و isolate چپ‌به‌راست جدا می‌شوند تا اگر ترمینال خط را بشکند، خط بعدی از سمت راست شروع شود. هر بلوک RTL هم با RLM پیش از RLI شروع می‌شود تا جهت پایهٔ خط راست‌به‌چپ باشد.
- در هر خط فهرست شماره‌دار که متن فارسی/عربی دارد، حتی اگر کد و شناسهٔ انگلیسی بیشتر باشد، جهت خط را راست‌به‌چپ می‌کند و شمارهٔ لاتین یا عربی مانند `1.` را به عدد فارسی (`۱.`) تبدیل می‌کند تا ترتیب فهرست به هم نریزد؛ اگر محتوای آیتم با کد یا واژهٔ انگلیسی شروع شود، پیشوند کوتاه فارسی پیش از شماره اضافه می‌شود تا خط واقعاً از راست شروع شود.
- بلوکهای کد، کدهای تودرتو، دستورات، مسیرها، URLها و لاگها را دستکاری نمیکند.
- گزینهٔ اختیاری جداسازی خروجی ابزار و متغیرهای محیطی `OPENCODE_RTL_*` را دارد.
- دو دستور TUI برای بررسی وضعیت و تشخیص جهت ثبت میکند.

## نصب

از npm:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-rtl-fa"]
}
```

یا از یک کپی محلی:

```bash
cd /path/to/opencode-rtl-fa
npm install
npm run build
```

سپس در کانفیگ:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-rtl-fa",
      "options": {
        "language": "auto",
        "systemGuidance": true,
        "isolateUserMessages": "auto",
        "isolateAssistantText": "auto",
        "isolateToolOutput": "off",
        "anchorAllLines": true,
        "alignRtlParagraphs": false,
        "notifyOnStart": true
      }
    }
  ]
}
```

برای بارگذاری پلاگین محلی، فایلهای `index.js` و `tui.js` در ریشهٔ پوشه لازم است؛ OpenCode هنگام خواندن پلاگین محلی فقط به این دو نام نگاه میکند و `main`/`exports` را نادیده میگیرد.

تغییرات کانفیگ زنده اعمال میشوند. اگر کد پلاگین محلی را عوض کردید، `/reload` بزنید یا OpenCode را دوباره باز کنید.

## تنظیمات

| گزینه | پیشفرض | توضیح |
| --- | --- | --- |
| `enabled` | `true` | خاموش کردن تمام رفتارها. |
| `language` | `"auto"` | `"auto"`, `"none"` یا کد زبان RTL مانند `fa`. |
| `systemGuidance` | `true` | متن پیشفرض یا متن دلخواه system prompt. |
| `isolateUserMessages` | `"auto"` | جداسازی متن کاربر هنگام ورود و ارسال به مدل. |
| `isolateAssistantText` | `"auto"` | بازنویسی متن دستیار داخل جریان SSE. |
| `isolateToolOutput` | `"off"` | جداسازی خروجی ابزار؛ برای کپی دقیق خاموش بماند. |
| `minRtlRatio` | `0.2` | حداقل نسبت کاراکتر RTL برای تشخیص خودکار. |
| `minRtlCharacters` | `2` | حداقل تعداد کاراکتر RTL. |
| `digitMode` | `"preserve"` | `"preserve"`, `"latin"`, `"arabic-indic"`, `"eastern-arabic"`. |
| `forceDirection` | `"auto"` | اجبار جهت `"rtl"` یا `"ltr"`. |
| `alignRtlParagraphs` | `false` | شکستن و راستچین کردن پاراگرافها در ترمینال. |
| `rtlWrapColumn` / `rtlAlignColumn` | `96` | تنظیمات تراز ترمینال. |
| `wrapRtlMarkdown` | `"off"` | پوشش تجربی `<div dir="rtl">`; پیشفرض خاموش. |
| `avoidLeadingEnglish` | `false` | اگر هر خط با کلمهٔ انگلیسی شروع شود، پیشوند فارسی اضافه می‌کند. |
| `anchorAllLines` | `false` | پیشوند فارسی را به ابتدای همهٔ خطوط غیرکد اضافه می‌کند و خطوط بلندتر از `rtlWrapColumn` را می‌شکند تا هر سطر نمایشی هم با پیشوند شروع شود. |
| `leadingPersianPrefix` | `"ج_"` | پیشوند برای `avoidLeadingEnglish`؛ مثلاً `"ج_"`، `"خب"`، `"؛"` یا `"\u061C"`. |
| `directionEnv` | `true` | ارسال متغیرهای `OPENCODE_RTL_*` به ابزار shell. |
| `includeLanguageHint` | `true` | اضافه کردن خط زبان به system prompt. |
| `notifyOnStart` | `false` | نمایش toast هنگام بارگذاری. |
| `debug` | `false` | ثبت جزئیات در لاگ OpenCode. |

## دستورات

- `/rtl-fa-status` — نمایش تنظیمات فعال.
- `/rtl-fa-sample` — اجرای تشخیص جهت روی یک نمونهٔ مختلط فارسی/انگلیسی.

## بررسی بارگذاری

```bash
opencode api plugin.list
```

باید `opencode-rtl-fa` با `features.server: true`، `features.tui: true` و `status: "active"` دیده شود.
توجه: `opencode plugin list` فقط بستههای نصبشده با `opencode plugin add` را نشان میدهد، نه ورودیهای محلی کانفیگ.

```bash
npm run typecheck
npm test
```

## محدودیتها

- منوها و متنهای داخلی OpenCode ترجمه نمیشوند؛ پلاگینها به آنها دسترسی ندارند.
- جریان reasoning قابل بازنویسی با هوک نیست؛ فارسی بودن آن فقط از طریق system prompt دنبال میشود.
- جداسازی متن دستیار به پروتکل جریان ارائهدهنده بستگی دارد: Anthropic Messages، OpenAI Chat Completions، OpenAI Responses و Gemini پشتیبانی میشوند. سایر پروتکلها بدون تغییر رد میشوند.
- ترمینال، فونت و نحوهٔ حرکت مکاننما هنوز تحت کنترل OpenCode و ترمینال شماست.
- توابع `forceRtl` و `RTL_REMINDER` فقط سازگاری با نسخهٔ ۱.X را حفظ میکنند و منسوخاند.

## مجوز

GPL-2.0-or-later. بخشی از منطق RTL از پروژهٔ MIT [`razavioo/opencode-rtl`](https://github.com/razavioo/opencode-rtl) اقتباس شده است؛ اطلاعات بیشتر در [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) است.

Copyright (C) 2026 Morteza Honar
