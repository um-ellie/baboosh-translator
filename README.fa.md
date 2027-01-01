<div dir="rtl" align="center">

<img src="src/assets/icon128.png" width="88" height="88" alt="آیکون ببوش ترنسلیت" />

# ببوش ترنسلیت (Baboosh Translate)

افزونه‌ای ساده برای کروم و فایرفاکس که متن انتخاب‌شده را ترجمه و تلفظ می‌کند.

<p dir="ltr">
  <a href="https://github.com/um-ellie/baboosh-translator/releases"><img src="https://img.shields.io/badge/version-3.2.0-1f2937?style=flat-square" alt="Version 3.2.0" /></a>
  <a href="https://addons.mozilla.org/en-US/firefox/addon/baboosh-translate/"><img src="https://img.shields.io/badge/firefox-AMO-1f2937?style=flat-square&logo=firefox-browser&logoColor=white" alt="Firefox Add-ons" /></a>
  <a href="https://github.com/um-ellie/baboosh-translator/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/um-ellie/baboosh-translator/release.yml?branch=main&style=flat-square&label=tests" alt="Tests" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f2937?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="README.md">English</a> · <strong>فارسی</strong>
</p>

</div>

<div dir="rtl">

---

ببوش ترنسلیت وقتی متنی را در صفحهٔ وب انتخاب می‌کنید، یک آیکون کوچک کنار آن نمایش می‌دهد. با کلیک روی آیکون، یک کارت ترجمه داخل صفحه باز می‌شود. یک پنجرهٔ پاپ‌آپ هم در نوار ابزار مرورگر هست که می‌توانید متن را مستقیم در آن تایپ یا جای‌گذاری کنید.

### چه کارهایی انجام می‌دهد

- **کارت داخل صفحه** — متن اصلی و ترجمه را داخل یک Shadow DOM نشان می‌دهد تا استایل سایت ظاهرش را به‌هم نریزد. در متن‌های طولانی، با کلیک روی متن اصلی، خود کارت تا اندازهٔ متن باز می‌شود ولی از صفحه بیرون نمی‌زند.
- **کپی هر دو متن** — هم برای متن اصلی و هم برای ترجمه، دکمهٔ کپی در کارت و پاپ‌آپ وجود دارد.
- **تلفظ صوتی** — دو دکمهٔ جدا برای شنیدن و متوقف‌کردن متن اصلی و ترجمه، با انتخاب لهجهٔ آمریکایی یا بریتانیایی و امکان پخش خودکار.
- **ترجمهٔ معکوس به انگلیسی** — اگر زبان مقصد روی فارسی باشد و متن راست‌به‌چپ انتخاب کنید، متن به انگلیسی ترجمه می‌شود.
- **پاپ‌آپ نوار ابزار** — ترجمهٔ مستقیم تا ۵۰۰۰ کاراکتر، جابه‌جایی زبان‌ها و دسترسی سریع به تنظیمات.
- **حالت تاریک/روشن و دوزبانه** — با تم سیستم و زبان مرورگر (فارسی و انگلیسی) هماهنگ می‌شود.

### زبان‌های مقصد

زبان‌هایی که از داخل پاپ‌آپ، کارت یا صفحهٔ تنظیمات قابل انتخاب هستند:

`فارسی` · `ایتالیایی` · `اسپانیایی` · `فرانسوی` · `آلمانی` · `چینی`

### نصب

- **فایرفاکس** — نصب از [فروشگاه رسمی افزونه‌های فایرفاکس (AMO)](https://addons.mozilla.org/en-US/firefox/addon/baboosh-translate/).
- **کروم** — فایل `baboosh-translate-chrome.zip` را از بخش [Releases](https://github.com/um-ellie/baboosh-translator/releases) دانلود و به صورت unpacked بارگذاری کنید.

مراحل کامل و نکات راه‌اندازی در [docs/fa/installation.md](docs/fa/installation.md) نوشته شده‌اند.

### توسعه

هیچ وابستگی اجرایی (runtime dependency) ندارد و فقط به Node.js نسخهٔ ۲۰ یا جدیدتر نیاز دارد.

</div>

```sh
npm test       # اجرای تست‌ها
npm run build  # ساخت خروجی dist/chrome و dist/firefox
```

<div dir="rtl">

توضیح ساختار پوشه‌ها، همگام‌سازی مانیفست‌ها و ساخت بسته در [docs/fa/development.md](docs/fa/development.md) است.

### حریم خصوصی و نکات

- متن انتخاب‌شده فقط هنگام ترجمه یا پخش صدا به سرویس‌های گوگل ترنسلیت و Google TTS ارسال می‌شود.
- تنظیمات شما در `chrome.storage.sync` ذخیره می‌شوند.
- هیچ آمارگیری، حساب کاربری یا کلید API در کار نیست.
- متن‌های صوتی بلند به چند بخش تقسیم و در دسته‌های کوچک دریافت می‌شوند؛ اگر سرویس گوگل محدودیت بگذارد یا در دسترس نباشد، پیام خطا نمایش داده می‌شود.

---

<div align="center">

<sub>
  <a href="docs/fa/installation.md">راهنمای نصب</a> ·
  <a href="docs/fa/development.md">راهنمای توسعه</a> ·
  <a href="https://github.com/um-ellie/baboosh-translator/releases">نسخه‌ها</a> ·
  <a href="mailto:umellie8@gmail.com">umellie8@gmail.com</a> ·
  <a href="LICENSE">مجوز MIT</a>
</sub>
<br />
<sub>نام این پروژه به یاد گربه‌ای به نام ببوش انتخاب شده است. — Ellie</sub>

</div>

</div>
