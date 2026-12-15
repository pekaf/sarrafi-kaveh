/**
 * store.js — وضعیت مرکزی برنامه + ذخیره در localStorage + رویدادهای سبک
 */

import { CONFIG } from './config.js';

const { storage } = CONFIG;

function readLS(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw;
  } catch {
    return fallback;
  }
}

function writeLS(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* حالت مرورگر خصوصی — نادیده گرفته می‌شود */
  }
}

const listeners = new Map();

export const store = {
  state: {
    theme: readLS(storage.theme, 'dark') === 'light' ? 'light' : 'dark',
    unit: readLS(storage.unit, 'toman') === 'rial' ? 'rial' : 'toman',
    status: 'connecting', // connecting | online | offline
    error: null,
    /** داده‌های سه منبع — همیشه آرایه است، حتی اگر API خالی برگرداند */
    data: { gold: [], coins: [], fiats: [] },
    /** زمان آخرین بروزرسانی موفق (Timestamp) */
    updatedAt: null,
    /** تازه‌ترین last_updated_at موجود در داده‌های API */
    sourceUpdatedAt: null,
    /** آیا داده نمایش‌داده‌شده از cache آمده است */
    fromCache: false,
    /** فیلتر و مرتب‌سازی بخش‌ها */
    filters: {
      coins: { q: '', sort: 'default' },
      fiat: { q: '', sort: 'default' },
    },
    /** شناسه دارایی انتخاب‌شده در محاسبه‌گر */
    calcKey: null,
  },
};

/* ---------------- رویدادها ---------------- */

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event)?.delete(handler);
}

export function emit(event, payload) {
  const set = listeners.get(event);
  if (!set) return;
  for (const handler of set) {
    try {
      handler(payload);
    } catch (err) {
      console.error(`[store] خطا در اجرای رویداد "${event}"`, err);
    }
  }
}

/* ---------------- تم ---------------- */

export function setTheme(theme, { persist = true } = {}) {
  const next = theme === 'light' ? 'light' : 'dark';
  if (store.state.theme === next) return;
  store.state.theme = next;
  document.documentElement.dataset.theme = next;
  if (persist) writeLS(storage.theme, next);
  emit('theme', next);
}

export function toggleTheme() {
  setTheme(store.state.theme === 'dark' ? 'light' : 'dark');
}

/* ---------------- واحد قیمت ---------------- */

export function setUnit(unit, { persist = true } = {}) {
  const next = unit === 'rial' ? 'rial' : 'toman';
  if (store.state.unit === next) return;
  store.state.unit = next;
  if (persist) writeLS(storage.unit, next);
  emit('unit', next);
}

/** ضریب تبدیل واحد انتخابی نسبت به تومان */
export function unitFactor() {
  return CONFIG.unitFactor[store.state.unit];
}

export function unitLabel() {
  return CONFIG.unitLabel[store.state.unit];
}

/** تبدیل مقدار تومان به واحد انتخابی */
export function fromToman(toman) {
  const n = Number(toman);
  if (!Number.isFinite(n)) return NaN;
  return n * unitFactor();
}

/* ---------------- وضعیت اتصال ---------------- */

export function setStatus(status, error = null) {
  if (store.state.status === status && store.state.error === error) return;
  store.state.status = status;
  store.state.error = error;
  emit('status', { status, error });
}

/* ---------------- داده‌ها ---------------- */

/** زمان تازه‌ترین last_updated_at در میان همه آیتم‌ها */
function latestSourceTime(groups) {
  let latest = 0;
  for (const items of Object.values(groups)) {
    for (const item of items) {
      const t = Date.parse(item.last_updated_at);
      if (Number.isFinite(t) && t > latest) latest = t;
    }
  }
  return latest || null;
}

export function setData(groups, { at = Date.now(), fromCache = false } = {}) {
  store.state.data = {
    gold: groups.gold ?? [],
    coins: groups.coins ?? [],
    fiats: groups.fiats ?? [],
  };
  store.state.updatedAt = at;
  store.state.sourceUpdatedAt = latestSourceTime(store.state.data);
  store.state.fromCache = fromCache;
  emit('data', store.state.data);
  saveSnapshot();
}

/* ---------------- Snapshot (بازیابی سریع و مقاوم در برابر خطا) ---------------- */

const SNAPSHOT_MAX_AGE = 30 * 60 * 1000; // ۳۰ دقیقه

export function saveSnapshot() {
  const { data, updatedAt } = store.state;
  if (!updatedAt || (!data.gold.length && !data.coins.length && !data.fiats.length)) return;
  try {
    writeLS(storage.snapshot, JSON.stringify({
      at: updatedAt,
      sourceUpdatedAt: store.state.sourceUpdatedAt,
      data,
    }));
  } catch {
    /* سهمیه ذخیره‌سازی پر است — بی‌اهمیت */
  }
}

export function loadSnapshot() {
  try {
    const raw = readLS(storage.snapshot);
    if (!raw) return null;
    const snap = JSON.parse(raw);
    if (!snap?.at || Date.now() - snap.at > SNAPSHOT_MAX_AGE) return null;
    if (!snap.data?.fiats?.length && !snap.data?.coins?.length && !snap.data?.gold?.length) return null;
    return snap;
  } catch {
    return null;
  }
}