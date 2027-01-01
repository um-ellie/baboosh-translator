<div dir="rtl">

# راهنمای توسعه

[← بازگشت به README فارسی](../../README.fa.md) · [English](../development.md)

## پیش‌نیازها

- Node.js نسخهٔ ۲۰ یا جدیدتر (پروژه هیچ پکیج npm برای نصب ندارد)
- ابزار خط فرمان `zip` (فقط اگر بخواهید خروجی zip را محلی بسازید)

## دستورهای پرکاربرد

</div>

```sh
npm test                  # اجرای تمام تست‌ها (node:test)
npm run build             # ساخت dist/chrome و dist/firefox
npm run build:chrome      # فقط ساخت dist/chrome
npm run build:firefox     # فقط ساخت dist/firefox
npm run package           # ساخت هر دو خروجی و فایل‌های dist/*.zip
node scripts/build.js --sync-manifests  # بازسازی مانیفست‌های داخل مخزن
```

<div dir="rtl">

## ساختار پوشه‌ها

</div>

```text
src/
  background/   نقطهٔ ورود پس‌زمینه و کلاینت Google Translate/TTS
  content/      آیکون شناور، کارت داخل صفحه، هندسه، پخش صدا و کنترلر
  popup/        پنجرهٔ پاپ‌آپ نوار ابزار
  options/      صفحهٔ تنظیمات افزونه
  about/        صفحهٔ درباره
  utils/        ابزارهای مشترک i18n، تنظیمات، ترجمه، پیام‌رسانی، آیکون و فونت
  styles/       فونت‌ها و توکن‌های طراحی مشترک
  assets/       آیکون‌ها و فایل‌های woff2 فونت‌های Inter و Vazirmatn
_locales/       پیام‌های انگلیسی (en) و فارسی (fa)
manifests/      مانیفست پایه و خروجی‌های کروم/فایرفاکس
scripts/        اسکریپت بیلد و همگام‌سازی مانیفست
test/           تست‌های واحد با node:test
```

<div dir="rtl">

## مانیفست و نسخه

تغییرات پایه را در `manifests/base.manifest.json` و شمارهٔ نسخه را در `package.json` اعمال کنید، سپس اجرا کنید:

</div>

```sh
node scripts/build.js --sync-manifests
```

<div dir="rtl">

این دستور فایل‌های `manifest.json`، `manifests/manifest.chrome.json` و `manifests/manifest.firefox.json` را هماهنگ می‌کند. تست `test/build.test.js` بررسی می‌کند که این فایل‌ها و همچنین ترتیب `importScripts` در `src/background/background.js` با `BACKGROUND_SCRIPTS` هم‌خوان باشند.

## انتشار نسخه (Release)

با ارسال یک تگ با پیشوند `v` (مثل `v3.2.0`)، ورک‌فلوی `.github/workflows/release.yml` به‌صورت خودکار تست‌ها را اجرا می‌کند، فایل‌های zip کروم و فایرفاکس را می‌سازد و Release جدید را در گیت‌هاب ثبت می‌کند.

</div>
