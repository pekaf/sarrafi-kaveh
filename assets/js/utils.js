/**
 * utils.js — توابع کمکی: DOM، قالب‌بندی اعداد فارسی، زمان، جستجو
 */

/* ---------------- DOM ---------------- */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

/**
 * ساخت المان با ویژگی‌ها و فرزندان
 * @param {string} tag
 * @param {object} props  - className | text | html(dataset) | attrs | dataset | on
 * @param {Array<Node|string>} children
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class' || key === 'className') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'on') for (const [ev, fn] of Object.entries(value)) node.addEventListener(ev, fn);
    else if (key in node && key !== 'list' && typeof value !== 'object') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function setText(node, value) {
  const next = String(value ?? '');
  if (node && node.textContent !== next) node.textContent = next;
}

export function debounce(fn, wait = 140) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function throttle(fn, wait = 200) {
  let last = 0;
  let pending = null;
  return (...args) => {
    const now = Date.now();
    if (now - last >= wait) {
      last = now;
      fn(...args);
    } else {
      clearTimeout(pending);
      pending = setTimeout(() => {
        last = Date.now();
        fn(...args);
      }, wait - (now - last));
    }
  };
}

/* ---------------- اعداد فارسی ---------------- */

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** تبدیل ارقام لاتین به فارسی (و نقطه به جداکننده اعشار فارسی) */
export function toFa(input) {
  return String(input ?? '')
    .replace(/[0-9]/g, (d) => FA_DIGITS[+d])
    .replace(/\./g, '٫');
}

/** تبدیل ارقام فارسی/عربی به لاتین */
export function toEn(input) {
  return String(input ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** تعداد رقم اعشار مناسب برای یک عدد */
export function autoDecimals(n) {
  const abs = Math.abs(Number(n) || 0);
  if (abs >= 1000) return 0;
  if (abs >= 1) return 2;
  if (abs >= 0.01) return 4;
  if (abs === 0) return 2;
  return 6;
}

const nfCache = new Map();
function nf(decimals) {
  if (!nfCache.has(decimals)) {
    nfCache.set(decimals, new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }));
  }
  return nfCache.get(decimals);
}

/** قالب‌بندی عدد با جداکننده هزارگان (لاتین) — سپس به ارقام فارسی تبدیل می‌شود */
export function formatNumber(value, decimals) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const d = decimals === undefined ? autoDecimals(n) : decimals;
  return nf(d).format(n);
}

/** عدد + ارقام فارسی */
export const fa = (value, decimals) => toFa(formatNumber(value, decimals));

/** درصد با علامت و ارقام فارسی: +۱٫۲۵٪ */
export function formatPercent(value, decimals = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${toFa(formatNumber(Math.abs(n), decimals))}٪`;
}

/** مقدار تغییر با علامت: +۳٬۲۰۰ */
export function formatDelta(value, decimals) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${toFa(formatNumber(Math.abs(n), decimals))}`;
}

/** خواندن عدد از ورودی کاربر (پشتیبانی از ارقام فارسی، جداکننده اعشار و هزارگان) */
export function parseNumber(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
  let text = toEn(String(input ?? ''));
  text = text.replace(/٫/g, '.'); // جداکننده اعشار فارسی → نقطه
  text = text.replace(/[,\s،٬٫']/g, ''); // جداکننده هزارگان و کاما حذف
  const n = parseFloat(text.replace(/(?!^)-/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

/* ---------------- وضعیت تغییر ---------------- */

/** جهت تغییر: 1 افزایش، -1 کاهش، 0 بدون تغییر */
export function directionOf(value, epsilon = 0.0001) {
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n) < epsilon) return 0;
  return n > 0 ? 1 : -1;
}

export const ARROW = { 1: '↑', '-1': '↓', 0: '—' };

/**
 * درصد تغییر را به «مقدار تغییر» تبدیل می‌کند.
 * prev = price / (1 + pct/100)  →  delta = price - prev
 */
export function deltaFromPercent(price, percent) {
  const p = Number(price);
  const r = Number(percent);
  if (!Number.isFinite(p) || !Number.isFinite(r) || r === -100) return NaN;
  const prev = p / (1 + r / 100);
  return p - prev;
}

/* ---------------- تاریخ و زمان ---------------- */

const TZ = 'Asia/Tehran';

let timeFmt;
function getTimeFormatter() {
  if (!timeFmt) {
    try {
      timeFmt = new Intl.DateTimeFormat('fa-IR', {
        timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      });
    } catch {
      timeFmt = new Intl.DateTimeFormat('fa-IR', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      });
    }
  }
  return timeFmt;
}

/** زمان (تهران) — مثال: ۱۳:۱۰:۱۳ */
export function formatTime(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return getTimeFormatter().format(d);
}

/** تاریخ و زمان کامل (تهران) */
export function formatDateTime(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (!d || Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: TZ, year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(d);
  } catch {
    return formatTime(d);
  }
}

const RELATIVE_UNITS = [
  [60_000, 1000, 'ثانیه'],
  [3_600_000, 60_000, 'دقیقه'],
  [86_400_000, 3_600_000, 'ساعت'],
  [Infinity, 86_400_000, 'روز'],
];

/** زمان نسبی: «۲ دقیقه پیش» */
export function formatRelative(input, now = Date.now()) {
  const d = input instanceof Date ? input : new Date(input);
  if (!d || Number.isNaN(d.getTime())) return '—';
  const diff = now - d.getTime();
  if (diff < 45_000) return 'لحظه‌ای';
  for (const [limit, divisor, label] of RELATIVE_UNITS) {
    if (diff < limit) {
      const value = Math.max(1, Math.floor(diff / divisor));
      return `${toFa(value)} ${label} پیش`;
    }
  }
  return '—';
}

/* ---------------- متن و جستجو ---------------- */

/** یکسان‌سازی متن فارسی/عربی برای جستجو */
export function normalizeText(value) {
  return String(value ?? '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[-‏‪-‮﻿]/g, '')
    .replace(/[‌‏]/g, ' ')
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** ساخت متن قابل جستجو برای یک آیتم */
export function searchTextOf(item) {
  return normalizeText([item.fa_name, item.fa_symbol, item.symbol, item.slug, item.name].filter(Boolean).join(' '));
}

/** سازگار کردن اعداد فارسی تا دیکشنری فارسی روی مرورگرهای مختلف یکسان باشد */
export function faDigitsKeys(item) {
  return [
    item.fa_name, item.fa_symbol, item.symbol, item.slug, item.name,
    toFa(item.fa_name), toFa(item.fa_symbol), toFa(item.symbol),
    toEn(item.fa_name), toEn(item.fa_symbol),
  ].filter(Boolean).map(normalizeText);
}

/* ---------------- متفرقه ---------------- */

export function clearNode(node) {
  if (node) node.replaceChildren();
}

export function scrollToId(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const top = target.getBoundingClientRect().top + window.scrollY - 72;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
}