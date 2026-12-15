/**
 * app.js — نقطه شروع برنامه
 * راه‌اندازی رابط کاربری، مدیریت چرخه بروزرسانی خودکار، وضعیت اتصال و خطاها
 */

import { CONFIG } from './config.js';
import { fetchMarket, invalidateCache } from './api.js';
import {
  store,
  on,
  emit,
  setTheme,
  toggleTheme,
  setUnit,
  setStatus,
  setData,
  loadSnapshot,
  unitLabel,
} from './store.js';
import { initMarketSections } from './sections/market.js';
import { initCalculator } from './sections/calculator.js';
import { initSearch } from './search.js';
import { $, $$, formatTime, formatRelative, setText, scrollToId } from './utils.js';

/* =========================================================
   ۱) تم و واحد قیمت
   ========================================================= */

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === 'dark' ? 'حالت تیره' : 'حالت روشن';
  $$('[data-theme-label]').forEach((node) => setText(node, label));
  document.querySelector('meta[name="theme-color"]:not([media])')
    ?.setAttribute('content', theme === 'dark' ? '#0A100E' : '#F7F4EC');
}

function syncUnitControls() {
  const unit = store.state.unit;
  $$('[data-unit-group] .seg-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.unit === unit));
  });
  $$('[data-unit-label]').forEach((node) => setText(node, unitLabel()));
}

function initThemeAndUnit() {
  applyTheme(store.state.theme);
  syncUnitControls();

  $$('[data-theme-toggle]').forEach((btn) => btn.addEventListener('click', toggleTheme));
  $$('[data-unit-group]').forEach((group) => {
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn) setUnit(btn.dataset.unit);
    });
  });

  on('theme', applyTheme);
  on('unit', () => {
    syncUnitControls();
    renderUpdatedLabels();
  });
}

/* =========================================================
   ۲) ناوبری (منو، همبرگری، اسکرول نرم)
   ========================================================= */

function initNav() {
  const nav = $('#mainNav');
  const burger = $('#burgerBtn');
  const backdrop = $('#navBackdrop');

  const setOpen = (open) => {
    nav?.classList.toggle('is-open', open);
    burger?.setAttribute('aria-expanded', String(open));
    if (backdrop) backdrop.hidden = !open;
    document.body.classList.toggle('nav-open', open);
  };

  burger?.addEventListener('click', () => setOpen(!nav?.classList.contains('is-open')));
  backdrop?.addEventListener('click', () => setOpen(false));

  nav?.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    e.preventDefault();
    const id = link.getAttribute('href').slice(1);
    setOpen(false);
    scrollToId(id);
    history.replaceState(null, '', `#${id}`);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900) setOpen(false);
  });

  // مشخص کردن لینک فعال بر اساس بخش قابل مشاهده
  const links = new Map();
  $$('.nav-link').forEach((link) => links.set(link.getAttribute('href').slice(1), link));

  const sections = ['top', 'gold', 'coins', 'fiat', 'calculator']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver((entries) => {
      // بخشی که بیشترین نسبت دید را دارد فعال می‌شود
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      $$('.nav-link').forEach((l) => l.classList.remove('is-active'));
      links.get(visible.target.id)?.classList.add('is-active');
    }, { rootMargin: '-72px 0px -55% 0px', threshold: [0.05, 0.25, 0.6] });

    sections.forEach((s) => observer.observe(s));
  }
}

/* =========================================================
   ۳) وضعیت اتصال، زمان بروزرسانی و مدیریت خطا
   ========================================================= */

const STATUS_TEXT = {
  connecting: 'در حال اتصال به بازار…',
  online: 'اتصال به بازار فعال',
  offline: 'اتصال به منبع قیمت برقرار نیست',
};

function renderStatus() {
  const pill = $('#statusPill');
  const text = $('#statusText');
  const { status } = store.state;
  if (pill) pill.dataset.state = status;
  setText(text, STATUS_TEXT[status] ?? STATUS_TEXT.connecting);
}

function renderUpdatedLabels() {
  const { updatedAt, sourceUpdatedAt, fromCache } = store.state;
  if (!updatedAt) {
    setText($('#statusUpdated'), 'آخرین بروزرسانی: —');
    setText($('#heroUpdated'), 'آخرین بروزرسانی: —');
    setText($('#footerUpdated'), '—');
    return;
  }
  // زمان نمایشی از last_updated_at خود API گرفته می‌شود، نه از ساعت مرورگر
  const stamp = sourceUpdatedAt ?? updatedAt;
  const time = formatTime(stamp);
  const relative = formatRelative(stamp);

  setText($('#statusUpdated'), `آخرین بروزرسانی: ${time}${fromCache ? ' — از حافظه موقت' : ''}`);
  setText($('#heroUpdated'), `آخرین بروزرسانی: ${time} (${relative})`);
  setText($('#footerUpdated'), `${time} — ${relative}`);
}

function renderError(error) {
  const alert = $('#errorAlert');
  const textEl = $('#errorText');
  const subEl = $('#errorSub');
  if (!alert) return;

  if (!error) {
    alert.hidden = true;
    return;
  }

  alert.hidden = false;
  setText(textEl, 'در حال حاضر دریافت قیمت‌ها با مشکل مواجه شده است. اتصال مجدداً بررسی می‌شود.');

  const { updatedAt } = store.state;
  if (updatedAt) {
    subEl.hidden = false;
    setText(subEl, `آخرین بروزرسانی موفق: ${formatTime(updatedAt)} — نمایش آخرین داده معتبر`);
  } else {
    subEl.hidden = true;
  }
  console.warn('[صرافی کاوه] خطای دریافت داده:', error?.message ?? error);
}

function initStatusUI() {
  renderStatus();
  on('status', ({ status, error }) => {
    renderStatus();
    renderError(status === 'offline' ? error : null);
  });

  // برچسب «زمان نسبی» هر ۳۰ ثانیه تازه می‌شود (بدون درخواست مجدد به API)
  setInterval(renderUpdatedLabels, 30_000);
}

/* =========================================================
   ۴) چرخه بروزرسانی خودکار
   ========================================================= */

function initRefreshLoop() {
  const btn = $('#refreshBtn');
  let timer = null;
  let failures = 0;
  let lastRequestAt = 0;
  let running = false;

  const delay = () => Math.min(
    CONFIG.retryBaseMs * 2 ** Math.min(failures, 2),
    CONFIG.retryMaxMs,
  );

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(refresh, failures === 0 ? CONFIG.refreshMs : delay());
  }

  /** فاصله حداقلی بین درخواست‌ها — از فشار غیرضروری روی API جلوگیری می‌کند */
  function respectMinInterval() {
    const wait = CONFIG.minIntervalMs - (Date.now() - lastRequestAt);
    return wait > 0 ? new Promise((r) => setTimeout(r, wait)) : Promise.resolve();
  }

  async function refresh({ force = false } = {}) {
    if (running) return;
    running = true;

    if (btn) {
      btn.classList.add('is-loading');
      btn.disabled = true;
    }
    setStatus('connecting');

    try {
      await respectMinInterval();
      lastRequestAt = Date.now();

      const payload = await fetchMarket({ force });
      const total = payload.gold.length + payload.coins.length + payload.fiats.length;
      if (!total) throw new Error('هیچ داده‌ای از منابع دریافت نشد');

      failures = 0;
      setData(payload, { at: Date.now(), fromCache: false });
      setStatus('online');
      renderUpdatedLabels();
    } catch (error) {
      failures += 1;
      // قیمت‌های قبلی پاک نمی‌شوند؛ فقط وضعیت و پیام خطا به‌روز می‌شود
      setStatus('offline', error);
    } finally {
      running = false;
      if (btn) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
      }
      schedule();
    }
  }

  btn?.addEventListener('click', () => {
    invalidateCache();
    failures = 0;
    refresh({ force: true });
  });
  $('#errorRetry')?.addEventListener('click', () => {
    invalidateCache();
    failures = 0;
    refresh({ force: true });
  });

  // در تب پنهان، درخواست‌های غیرضروری متوقف می‌شود
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const stale = Date.now() - lastRequestAt > CONFIG.refreshMs;
      if (stale) refresh();
      else schedule();
    } else {
      clearTimeout(timer);
    }
  });

  // مکث هنگام قطع اینترنت و ادامه پس از برقراری مجدد
  window.addEventListener('offline', () => clearTimeout(timer));
  window.addEventListener('online', () => {
    invalidateCache();
    refresh({ force: true });
  });

  return { refresh, schedule };
}

/* =========================================================
   ۵) راه‌اندازی
   ========================================================= */

function boot() {
  // نشانه‌ی بالا آمدن موفق برنامه (نگهبان راه‌اندازی در index.html)
  window.__kavehBooted = true;

  // سال فوتر
  setText($('#year'), new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(new Date().getFullYear()));

  initThemeAndUnit();
  initNav();
  initStatusUI();

  const loop = initRefreshLoop();

  // بخش‌ها و ابزارها (اسکلت لودینگ در همین مرحله نمایش داده می‌شود)
  initMarketSections();
  initCalculator();
  initSearch();

  // اگر داده معتبر قبلی ذخیره شده، ابتدا همان نمایش داده می‌شود (نمایش آنی) و سپس تازه می‌شود
  const snapshot = loadSnapshot();
  if (snapshot) {
    setData(snapshot.data, { at: snapshot.at, fromCache: true });
    renderUpdatedLabels();
    setStatus('connecting');
  }

  // دریافت اولیه داده‌ها
  loop.refresh({ force: true });

  // به‌روزرسانی خودکار زمان‌های نسبی هنگام بازگشت به تب
  on('data', () => {
    renderUpdatedLabels();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

// دسترسی برای debugging (بدون هیچ قیمت Hard-code شده)
window.kaveh = { store, emit, config: CONFIG };