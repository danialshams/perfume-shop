This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## پرداخت کیف پول بله (Fertini)

روش پرداخت سایت فقط کیف پول بله است. پروژه از درگاه بانکی یا پرداخت شبیه‌سازی‌شده برای سفارش واقعی استفاده نمی‌کند.

### متغیرهای محیطی

این متغیرها را در تنظیمات محیط اجرای سرور (cPanel Node.js application) وارد کنید؛ مقادیر واقعی را در GitHub یا فایل‌های commitشده قرار ندهید:

- `APP_URL=https://fertiniperfume.com`
- `BALE_BOT_TOKEN`: توکن معمولی بازوی `@Fertinibot`
- `BALE_WALLET_PROVIDER_TOKEN`: توکن پرداخت کیف پولی که از BotFather دریافت می‌شود
- `BALE_BOT_USERNAME=Fertinibot`
- `BALE_WEBHOOK_SECRET`: یک مقدار تصادفی محرمانه با حداقل ۳۲ کاراکتر

برای ساخت secret می‌توانید در محیط امن سرور اجرا کنید:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### تنظیم وب‌هوک

بعد از قرار دادن متغیرهای بالا و راه‌اندازی نسخه جدید برنامه روی دامنه HTTPS، این دستور را در محیطی اجرا کنید که `BALE_BOT_TOKEN` و `BALE_WEBHOOK_SECRET` در دسترس آن باشد:

```bash
npm run bale:webhook:set
```

اسکریپت وب‌هوک را روی مسیر محرمانه زیر تنظیم می‌کند:

```
/api/v1/payment/bale/webhook/<BALE_WEBHOOK_SECRET>
```


### آزادسازی موجودی سفارش‌های پرداخت‌نشده

برای جلوگیری از قفل‌ماندن موجودی کالا، سفارش پرداخت‌نشده پس از ۶۰ دقیقه منقضی می‌شود و موجودی آن آزاد خواهد شد. در cPanel یک Cron Job با اجرای هر ۵ دقیقه بسازید و این فرمان را ثبت کنید (بخش `<BALE_WEBHOOK_SECRET>` را با secret واقعی تنظیمات سرور جایگزین کنید):

```bash
*/5 * * * * curl --fail --silent --show-error "https://fertiniperfume.com/api/v1/payment/bale/webhook/<BALE_WEBHOOK_SECRET>" >/dev/null 2>&1
```

### روند پرداخت مشتری

1. مشتری در سایت سفارش را ثبت می‌کند و به پیوند شروع بازوی فرتینی در بله هدایت می‌شود.
2. با باز کردن پیوند، پیام شروع به بازو ارسال می‌شود و فاکتور همان سفارش در گفت‌وگوی خصوصی مشتری فرستاده می‌شود.
3. سرور مبلغ و وضعیت سفارش را در مرحله پیش‌پرداخت بررسی می‌کند.
4. سفارش فقط پس از دریافت و اعتبارسنجی رویداد `successful_payment` از وب‌هوک بله، پرداخت‌شده ثبت می‌شود.

قیمت سفارش در سایت به تومان نگهداری می‌شود و هنگام ساخت فاکتور به ریال تبدیل می‌شود (هر تومان برابر ۱۰ ریال).

توکن آزمایشی `WALLET-TEST-1111111111111111` فقط برای آزمایش است و انتقال وجه واقعی انجام نمی‌دهد؛ طبق مستندات بله، فقط مالک فعلی بازو می‌تواند با آن پرداخت آزمایشی را تکمیل کند. برای پرداخت واقعی، توکن کیف پولی اصلی لازم است.

