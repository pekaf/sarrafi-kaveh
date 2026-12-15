#!/usr/bin/env node
/**
 * update-market.mjs — ساخت فایل داده استاتیک بازار
 *
 * سه منبع API بازار را می‌گیرد، فقط فیلدهای لازم را نگه می‌دارد و
 * خروجی را در data/market.js می‌نویسد. اگر یکی از منابع در دسترس نباشد،
 * داده قبلی همان گروه حفظ می‌شود تا سایت ناقص نشود.
 *
 * اجرا: node sarrafi/scripts/update-market.mjs
 */

import { readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'data', 'market.js');

const SOURCES = {
  gold: 'https://lake.arzdigital.com/web/api/v1/pub/commodity?tag=gold-commodity',
  coins: 'https://lake.arzdigital.com/web/api/v1/pub/commodity?tag=gold-coins',
  fiats: 'https://lake.arzdigital.com/web/api/v1/pub/fiats?limit=100',
};

const FIELDS = [
  'id',
  'slug',
  'symbol',
  'name',
  'fa_name',
  'fa_symbol',
  'logo',
  'color',
  'toman',
  'usd',
  'price_change_percent_irt_1h',
  'price_change_percent_irt_24h',
  'price_change_percent_irt_7d',
  'price_change_percent_irt_30d',
  'last_updated_at',
];

const PREFIX = 'window.__KAVEH_MARKET__ = ';
const SUFFIX = ';\n';

function trimPayload(payload) {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const items = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const clean = {};
    for (const field of FIELDS) {
      if (Object.prototype.hasOwnProperty.call(item, field)) clean[field] = item[field];
    }
    if ('toman' in clean || 'id' in clean) items.push(clean);
  }
  return items;
}

async function fetchSource(url) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'sarrafi-kaveh/1.0 (+github-actions)',
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const items = trimPayload(json);
  if (!items.length) throw new Error('پاسخ خالی بود');
  return items;
}

async function readPrevious() {
  try {
    const raw = await readFile(OUT, 'utf8');
    if (!raw.startsWith(PREFIX)) return null;
    const end = raw.lastIndexOf(';');
    if (end <= PREFIX.length) return null;
    const parsed = JSON.parse(raw.slice(PREFIX.length, end));
    return parsed?.data && typeof parsed.data === 'object' ? parsed.data : null;
  } catch {
    return null;
  }
}

async function main() {
  const previous = await readPrevious();
  const data = {};
  const meta = {};
  let failed = 0;

  const results = await Promise.all(Object.entries(SOURCES).map(async ([key, url]) => {
    try {
      return [key, await fetchSource(url), false];
    } catch (err) {
      console.warn(`[sarrafi] منبع ${key} در دسترس نیست: ${err.message} — استفاده از داده قبلی`);
      const kept = Array.isArray(previous?.[key]) ? previous[key] : [];
      return [key, kept, true];
    }
  }));

  for (const [key, items, isError] of results) {
    data[key] = items;
    meta[key] = { count: items.length, error: isError };
    if (isError) failed += 1;
  }

  const total = data.gold.length + data.coins.length + data.fiats.length;
  if (total === 0) {
    console.error('[sarrafi] هیچ داده‌ای از منابع دریافت نشد؛ فایل قبلی دست‌نخورده ماند.');
    process.exit(1);
  }

  const payload = {
    status: 'success',
    degraded: failed > 0,
    fetched_at: new Date().toISOString(),
    meta,
    data,
  };

  const tmp = `${OUT}.tmp`;
  await writeFile(tmp, PREFIX + JSON.stringify(payload) + SUFFIX, 'utf8');
  await rename(tmp, OUT);

  console.log(
    `[sarrafi] به‌روزرسانی شد: ${data.gold.length} طلا، ${data.coins.length} سکه، ${data.fiats.length} ارز` +
    (failed ? ` (${failed} منبع از داده قبلی)` : ''),
  );
}

main().catch((err) => {
  console.error('[sarrafi] خطای غیرمنتظره:', err);
  process.exit(1);
});
