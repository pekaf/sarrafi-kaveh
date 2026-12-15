/**
 * api.js — لایه داده استاتیک
 *
 * داده‌های بازار در فایل data/market.js قرار دارد و توسط GitHub Actions
 * به‌طور خودکار به‌روز می‌شود. این فایل با تگ <script> بارگذاری می‌شود تا
 * سایت بدون سرور، بدون CORS و حتی با باز کردن مستقیم index.html کار کند.
 *
 * هیچ قیمتی اینجا ثابت نمی‌شود؛ همه‌چیز از پاسخ واقعی API خوانده می‌شود.
 */

import { CONFIG } from './config.js';

/* ---------------- کش محلی کوتاه‌مدت ---------------- */

const CACHE_TTL = 15_000;
let cache = { at: 0, payload: null };
let inflight = null;
let loaderSeq = 0;

export function invalidateCache() {
  cache = { at: 0, payload: null };
}

/* ---------------- بارگذاری فایل داده ---------------- */

function payloadFromWindow() {
  return window.__KAVEH_MARKET__ && typeof window.__KAVEH_MARKET__ === 'object'
    ? window.__KAVEH_MARKET__
    : null;
}

/**
 * فایل data/market.js را دوباره بارگذاری می‌کند.
 * از تگ script (به‌جای fetch) استفاده می‌شود تا روی file:// هم کار کند.
 */
function loadSnapshotScript() {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      const current = payloadFromWindow();
      if (current) resolve(current);
      else reject(new Error('داده بازار در دسترس نیست'));
      return;
    }

    const script = document.createElement('script');
    script.src = `${CONFIG.data.script}?v=${Date.now()}-${++loaderSeq}`;
    script.async = true;
    const cleanup = () => script.remove();

    script.onload = () => {
      cleanup();
      const payload = payloadFromWindow();
      if (payload) resolve(payload);
      else reject(new Error('داده بازار در دسترس نیست'));
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('بارگذاری داده بازار ناموفق بود'));
    };
    document.head.appendChild(script);
  });
}

/* ---------------- نرمال‌سازی پاسخ API ---------------- */

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** تبدیل یک آیتم خام API به ساختار یکسان داخلی */
function normalizeItem(raw, group) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw.slug;
  if (id === undefined || id === null) return null;

  return {
    id: String(id),
    key: `${group}:${id}`,
    group,
    slug: raw.slug ?? '',
    symbol: raw.symbol ?? '',
    name: raw.name ?? '',
    fa_name: raw.fa_name ?? raw.fa_symbol ?? raw.symbol ?? raw.slug ?? '',
    fa_symbol: raw.fa_symbol ?? '',
    logo: raw.logo ?? '',
    color: raw.color ?? '',
    /** قیمت پایه همیشه به تومان نگهداری می‌شود و فقط برای نمایش تبدیل می‌گردد */
    toman: num(raw.toman),
    usd: num(raw.usd),
    ch: {
      h1: num(raw.price_change_percent_irt_1h),
      h24: num(raw.price_change_percent_irt_24h),
      d7: num(raw.price_change_percent_irt_7d),
      d30: num(raw.price_change_percent_irt_30d),
    },
    last_updated_at: raw.last_updated_at ?? null,
  };
}

/**
 * استخراج لیست آیتم‌ها از پاسخ.
 * هم شکل خام API ({ data: [...] }) و هم آرایه مستقیم را می‌پذیرد.
 */
function pickList(source, group) {
  const list = Array.isArray(source)
    ? source
    : Array.isArray(source?.data)
      ? source.data
      : [];
  return list.map((item) => normalizeItem(item, group)).filter(Boolean);
}

function normalizePayload(raw) {
  const body = raw?.data ?? raw;
  return {
    gold: pickList(body?.gold, 'gold'),
    coins: pickList(body?.coins, 'coins'),
    fiats: pickList(body?.fiats, 'fiats'),
    via: 'static',
  };
}

/* ---------------- دریافت داده ---------------- */

async function requestAll() {
  const raw = await loadSnapshotScript();
  const payload = normalizePayload(raw);
  const total = payload.gold.length + payload.coins.length + payload.fiats.length;
  if (total === 0) throw new Error('داده‌ای از منبع دریافت نشد');
  return payload;
}

/**
 * دریافت (و کش کوتاه‌مدت) داده‌های بازار.
 * درخواست‌های هم‌زمان روی هم یک Promise را به اشتراک می‌گذارند.
 */
export function fetchMarket({ force = false } = {}) {
  const fresh = cache.payload && Date.now() - cache.at < CACHE_TTL;
  if (!force && fresh) return Promise.resolve(cache.payload);
  if (inflight) return inflight;

  inflight = requestAll()
    .then((payload) => {
      cache = { at: Date.now(), payload };
      return payload;
    })
    .catch((err) => {
      // اگر بارگذاری مجدد شکست خورد ولی داده معتبر قبلی داریم، همان نمایش داده می‌شود
      if (cache.payload) return cache.payload;
      const initial = payloadFromWindow();
      if (initial) {
        const payload = normalizePayload(initial);
        const total = payload.gold.length + payload.coins.length + payload.fiats.length;
        if (total > 0) {
          cache = { at: Date.now(), payload };
          return payload;
        }
      }
      throw err;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

/** همه آیتم‌ها در یک آرایه، برای جستجو و محاسبه‌گر */
export function allItems(data) {
  return [...(data?.fiats ?? []), ...(data?.coins ?? []), ...(data?.gold ?? [])];
}
