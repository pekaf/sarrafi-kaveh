/**
 * sections/market.js — رندر بخش‌های بازار:
 * شش نرخ اصلی، طلا، مسکوکات و جدول نرخ ارز
 *
 * همه بخش‌ها کاملاً پویا هستند: هر آیتمی که API برگرداند نمایش داده می‌شود.
 */

import { HIGHLIGHT_SPEC, GROUPS } from '../config.js';
import { store, on } from '../store.js';
import {
  createKeyedList,
  createPriceCard,
  createFiatRow,
  skeletonCards,
  skeletonRows,
  showLoadingText,
  hideLoadingText,
} from '../ui.js';
import { $, $$, el, normalizeText, faDigitsKeys, setText, scrollToId } from '../utils.js';

/* ---------------- ابزار فیلتر و مرتب‌سازی ---------------- */

/** فیلدهایی که در جستجو بررسی می‌شوند: fa_name، fa_symbol، symbol (و معادل‌های عددی) */
function makeMatcher(query) {
  const q = normalizeText(query);
  if (!q) return null;
  const terms = q.split(' ').filter(Boolean);
  return (item) => {
    const fields = faDigitsKeys(item);
    return terms.every((term) => fields.some((f) => f.includes(term)));
  };
}

const SORTERS = {
  default: () => 0,
  alpha: (a, b) => normalizeText(a.fa_name).localeCompare(normalizeText(b.fa_name), 'fa'),
  'price-desc': (a, b) => (b.toman ?? -1) - (a.toman ?? -1),
  'price-asc': (a, b) => (a.toman ?? Infinity) - (b.toman ?? Infinity),
  gain: (a, b) => (b.ch.h24 ?? -Infinity) - (a.ch.h24 ?? -Infinity),
  lose: (a, b) => (a.ch.h24 ?? Infinity) - (b.ch.h24 ?? Infinity),
  updated: (a, b) => (Date.parse(b.last_updated_at) || 0) - (Date.parse(a.last_updated_at) || 0),
};

/** تعداد با ارقام فارسی */
const toFaLen = (n) => new Intl.NumberFormat('fa-IR').format(n);

export function applyFilterSort(items, { q = '', sort = 'default', reverse = false } = {}) {
  const match = makeMatcher(q);
  const list = match ? items.filter(match) : items.slice();
  const sorter = SORTERS[sort] ?? SORTERS.default;
  if (sorter !== SORTERS.default) list.sort(sorter);
  if (reverse) list.reverse();
  return list;
}

/* ---------------- شش نرخ اصلی ---------------- */

/** پیدا کردن آیتم متناسب با spec، بدون فرض کردن وجود یا قیمت آن */
function resolveHighlight(spec, data) {
  const pool = data[spec.group] ?? [];
  if (!pool.length) return null;

  const bySlug = spec.slugs.map((s) => pool.find((i) => normalizeText(i.slug) === normalizeText(s))).find(Boolean);
  if (bySlug) return bySlug;

  const names = spec.names.map((n) => normalizeText(n));
  const byName = pool.find((item) =>
    names.includes(normalizeText(item.fa_name)) || names.includes(normalizeText(item.fa_symbol)));
  if (byName) return byName;

  return null;
}

function initHighlight() {
  const grid = $('#highlightGrid');
  if (!grid) return { render() {} };

  const list = createKeyedList(grid, {
    key: (item) => item.key,
    create: (item) => createPriceCard(item),
  });

  let hasData = false;

  return {
    showSkeleton() {
      if (hasData) return;
      skeletonCards(6, grid);
      showLoadingText(grid.parentElement);
    },
    render() {
      const { data } = store.state;
      const items = HIGHLIGHT_SPEC
        .map((spec) => resolveHighlight(spec, data))
        .filter(Boolean)
        .map((item) => ({ ...item, key: `hl:${item.key}`, fa_name: item.fa_name }));
      // حذف تکراری‌ها (مثلاً اگر دو spec به یک آیتم اشاره کنند)
      const unique = items.filter((item, i) => items.findIndex((x) => x.id === item.id && x.group === item.group) === i);

      hideLoadingText(grid.parentElement);
      grid.setAttribute('aria-busy', 'false');
      hasData = unique.length > 0;

      if (!unique.length) {
        list.clear();
        grid.replaceChildren(el('p', {
          class: 'empty-state',
          style: 'grid-column:1/-1',
          text: 'در حال حاضر نرخ اصلی در دسترس نیست.',
        }));
        return;
      }
      if ($('.empty-state', grid)) grid.replaceChildren();
      list.render(unique);
    },
  };
}

/* ---------------- بخش طلا ---------------- */

function initGold() {
  const grid = $('#goldGrid');
  const countEl = $('#goldCount');
  if (!grid) return { render() {}, showSkeleton() {} };

  const list = createKeyedList(grid, { key: (i) => i.key, create: (i) => createPriceCard(i) });

  return {
    showSkeleton() {
      skeletonCards(4, grid);
      showLoadingText(grid.parentElement);
    },
    render() {
      const items = store.state.data.gold ?? [];
      hideLoadingText(grid.parentElement);
      grid.setAttribute('aria-busy', 'false');
      setText(countEl, items.length ? `${toFaLen(items.length)} مورد` : '');
      list.render(items);
    },
  };
}

/* ---------------- بخش مسکوکات ---------------- */

function initCoins() {
  const grid = $('#coinsGrid');
  const countEl = $('#coinsCount');
  const emptyEl = $('[data-empty="coins"]');
  if (!grid) return { render() {}, showSkeleton() {} };

  const list = createKeyedList(grid, { key: (i) => i.key, create: (i) => createPriceCard(i) });

  return {
    showSkeleton() {
      skeletonCards(6, grid);
      showLoadingText(grid.parentElement);
    },
    render() {
      const all = store.state.data.coins ?? [];
      const { q, sort } = store.state.filters.coins;
      const items = applyFilterSort(all, { q, sort });

      hideLoadingText(grid.parentElement);
      grid.setAttribute('aria-busy', 'false');
      setText(countEl, all.length ? `${toFaLen(items.length)} از ${toFaLen(all.length)} مورد` : '');
      if (emptyEl) emptyEl.hidden = items.length > 0 || all.length === 0;
      list.render(items);
    },
  };
}

/* ---------------- بخش ارز ---------------- */

function initFiat() {
  const body = $('#fiatBody');
  const countEl = $('#fiatCount');
  const footEl = $('#fiatFootCount');
  const emptyEl = $('[data-empty="fiat"]');
  if (!body) return { render() {}, showSkeleton() {}, focus() {} };

  const list = createKeyedList(body, { key: (i) => i.key, create: (i) => createFiatRow(i) });

  return {
    // اسکلت داخل tbody رندر می‌شود تا ساختار جدول دست‌نخورده بماند
    showSkeleton() {
      skeletonRows(8, body);
    },
    render() {
      const all = store.state.data.fiats ?? [];
      const { q, sort, reverse } = store.state.filters.fiat;
      const items = applyFilterSort(all, { q, sort, reverse });

      body.querySelectorAll('.skel-row').forEach((n) => n.remove());

      body.parentElement.setAttribute('aria-busy', 'false');
      setText(countEl, all.length ? `${toFaLen(items.length)} از ${toFaLen(all.length)} ارز` : '');
      setText(footEl, items.length ? `نمایش ${toFaLen(items.length)} ارز — قیمت‌ها مستقیم از منبع بازار` : '');
      if (emptyEl) emptyEl.hidden = items.length > 0 || all.length === 0;
      list.render(items);
    },
    /** اسکرول به یک آیتم مشخص در جدول */
    focus(key) {
      const row = body.querySelector(`tr[data-k="${CSS.escape(key)}"]`);
      if (!row) return false;
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.classList.add('is-highlight');
      setTimeout(() => row.classList.remove('is-highlight'), 1800);
      return true;
    },
  };
}

/* ---------------- اتصال کنترل‌های فیلتر/مرتب‌سازی ---------------- */

function bindControls(section, onChange) {
  const search = $(`[data-filter-search="${section}"]`);
  const sort = $(`[data-filter-sort="${section}"]`);

  search?.addEventListener('input', (e) => {
    store.state.filters[section].q = e.target.value;
    onChange();
  });
  search?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      search.value = '';
      store.state.filters[section].q = '';
      onChange();
    }
  });

  sort?.addEventListener('change', (e) => {
    store.state.filters[section].sort = e.target.value;
    store.state.filters[section].reverse = false;
    onChange();
  });

  // هدرهای قابل مرتب‌سازی جدول ارز
  if (section === 'fiat') {
    $$('#fiatTable th[data-sortable]').forEach((th) => {
      const mode = th.dataset.sortable;
      if (mode === 'none') return;
      th.querySelector('.th-sort')?.addEventListener('click', () => {
        const filters = store.state.filters.fiat;
        if (filters.sort === mode) {
          // کلیک دوباره روی همان ستون → جهت مرتب‌سازی معکوس می‌شود
          filters.reverse = !filters.reverse;
        } else {
          filters.sort = mode;
          filters.reverse = false;
        }
        $$('#fiatTable th').forEach((other) => other.removeAttribute('aria-sort'));
        th.setAttribute('aria-sort', filters.reverse ? 'ascending' : 'descending');
        onChange();
      });
    });
  }
}

/* ---------------- راه‌اندازی ---------------- */

let coinsSection = null;
let fiatSection = null;

export function initMarketSections() {
  const highlight = initHighlight();
  const gold = initGold();
  const coins = initCoins();
  const fiat = initFiat();

  coinsSection = coins;
  fiatSection = fiat;

  highlight.showSkeleton();
  gold.showSkeleton();
  coins.showSkeleton();
  fiat.showSkeleton();

  bindControls('coins', () => coins.render());
  bindControls('fiat', () => fiat.render());

  on('data', () => {
    highlight.render();
    gold.render();
    coins.render();
    fiat.render();
  });

  // تغییر واحد قیمت → فقط متن قیمت‌ها دوباره نوشته می‌شود (بدون تغییر ساختار)
  on('unit', () => {
    highlight.render();
    gold.render();
    coins.render();
    fiat.render();
  });

  return {
    highlight, gold, coins, fiat,
    renderAll() {
      highlight.render();
      gold.render();
      coins.render();
      fiat.render();
    },
  };
}

/**
 * تنظیم عبارت جستجوی یک بخش از بیرون (مثلاً از نتایج جستجوی هدر)
 * تا آیتم انتخاب‌شده در آن بخش دیده شود.
 */
export function setFilterQuery(section, query) {
  if (!store.state.filters[section]) return;
  store.state.filters[section].q = query ?? '';
  const input = $(`[data-filter-search="${section}"]`);
  if (input) input.value = store.state.filters[section].q;
  if (section === 'coins') coinsSection?.render();
  if (section === 'fiat') fiatSection?.render();
}

/** اسکرول به بخش متناظر با گروه یک آیتم */
export function scrollToGroup(group) {
  const anchor = GROUPS[group]?.anchor;
  if (anchor) scrollToId(anchor);
}