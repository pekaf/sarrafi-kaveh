/**
 * config.js — تنظیمات متمرکز برنامه
 * هیچ قیمتی در این فایل Hard-code نمی‌شود؛ فقط آدرس منابع و رفتار کلاینت.
 */

export const CONFIG = {
  /**
   * داده‌های بازار به‌صورت فایل استاتیک در همین سایت قرار دارد و به‌طور
   * خودکار توسط گردش‌کار GitHub Actions به‌روز می‌شود؛ بنابراین هیچ سرور
   * یا پروکسی لازم نیست و سایت روی هر میزبان استاتیک یا حتی file:// کار می‌کند.
   */
  data: {
    script: 'data/market.js',
  },

  /** بازه بروزرسانی خودکار (پیشنهاد مسئله: ۳۰ تا ۶۰ ثانیه) */
  refreshMs: 60_000,
  /** حداقل فاصله بین دو درخواست، برای جلوگیری از فشار غیرضروری روی API */
  minIntervalMs: 20_000,
  timeoutMs: 18_000,

  /** عقب‌نشینی نماییی هنگام خطا */
  retryBaseMs: 45_000,
  retryMaxMs: 120_000,

  storage: {
    theme: 'kaveh:theme',
    unit: 'kaveh:unit',
    snapshot: 'kaveh:snapshot',
  },

  /** ۱ تومان = ۱۰ ریال */
  unitFactor: { toman: 1, rial: 10 },
  unitLabel: { toman: 'تومان', rial: 'ریال' },
};

/**
 * شش نرخ اصلی — فقط «شناسه» و «کلیدواژه»، نه قیمت.
 * اگر API آیتمی با این شناسه برگرداند، به‌صورت خودکار نمایش داده می‌شود؛
 * اگر آیتمی موجود نباشد، بخش مربوطه نمایش داده نمی‌شود (بدون خرابی صفحه).
 */
export const HIGHLIGHT_SPEC = [
  { key: 'dollar', group: 'fiats', label: 'دلار', slugs: ['united-states-dollar', 'dollar', 'usd'], names: ['دلار', 'دلار آمریکا'] },
  { key: 'euro', group: 'fiats', label: 'یورو', slugs: ['euro', 'eur'], names: ['یورو'] },
  { key: 'gold18', group: 'gold', label: 'طلای ۱۸ عیار', slugs: ['gold-gerami-18', '18k-gold'], names: ['طلای ۱۸عیار', 'طلا ۱۸ عیار'] },
  { key: 'gold24', group: 'gold', label: 'طلای ۲۴ عیار', slugs: ['gold-gerami-24', '24k-gold'], names: ['طلای ۲۴ عیار'] },
  { key: 'coinFull', group: 'coins', label: 'سکه تمام بهار آزادی', slugs: ['azadi-gold-full'], names: ['سکه تمام بهار آزادی', 'سکه تمام'] },
  { key: 'coinEmami', group: 'coins', label: 'سکه امامی', slugs: ['emami-gold'], names: ['سکه امامی'] },
];

/** گروه‌های داده و برچسب فارسی آن‌ها */
export const GROUPS = {
  gold: { label: 'طلا', anchor: 'gold' },
  coins: { label: 'سکه', anchor: 'coins' },
  fiats: { label: 'ارز', anchor: 'fiat' },
};