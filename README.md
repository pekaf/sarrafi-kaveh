# صرافی کاوه — نسخه استاتیک

نسخه کاملاً HTML/CSS/JS سایت «صرافی کاوه» بدون نیاز به PHP، هاست یا دامنه.
فایل‌ها را می‌توان روی هر میزبان استاتیک (GitHub Pages، Netlify، هر CDN)
قرار داد؛ حتی با دابل‌کلیک روی `index.html` هم باز می‌شود.

## ساختار

```
index.html                  صفحه اصلی (بارگذاری data/market.js و app.bundle.js)
assets/css/styles.css       استایل‌ها
assets/fonts/               فونت وزیرمتن
assets/js/                  سورس ماژول‌های جاوااسکریپت
assets/js/app.bundle.js     خروجی بسته‌بندی‌شده (همان چیزی که index.html استفاده می‌کند)
data/market.js              آخرین داده واقعی بازار (تولیدشده)
scripts/update-market.mjs   اسکریپت دریافت داده از API و ساخت data/market.js
```

## به‌روزرسانی داده‌ها

گردش‌کار `.github/workflows/update-market.yml` هر ۱۵ دقیقه
`scripts/update-market.mjs` را اجرا می‌کند و در صورت تغییر، `data/market.js`
را کامیت می‌کند. هیچ قیمتی در کد نوشته نشده و همه‌چیز از API واقعی بازار
(`lake.arzdigital.com`) خوانده می‌شود.

به‌روزرسانی دستی:

```bash
node scripts/update-market.mjs
```

## بیلد مجدد جاوااسکریپت

در صورت تغییر فایل‌های داخل `assets/js/` (به‌جز bundle):

```bash
npx --yes esbuild assets/js/app.js --bundle --format=iife --target=es2020 --outfile=assets/js/app.bundle.js
```
