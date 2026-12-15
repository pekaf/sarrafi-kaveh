/**
 * sections/calculator.js — محاسبه‌گر
 * ورودی مقدار + انتخاب دارایی از میان همه آیتم‌های دریافت‌شده از API
 * نتیجه به‌صورت لحظه‌ای (بدون reload) محاسبه می‌شود.
 */

import { store, on, setUnit, unitFactor, unitLabel } from '../store.js';
import {
  $,
  el,
  fa,
  formatDelta,
  formatPercent,
  formatTime,
  deltaFromPercent,
  directionOf,
  parseNumber,
  setText,
  faDigitsKeys,
  normalizeText,
} from '../utils.js';
import { makeLogo } from '../ui.js';

const DEFAULT_AMOUNT = '10';

export function initCalculator() {
  const form = $('#calcForm');
  const amountInput = $('#calcAmount');
  const assetInput = $('#calcAssetInput');
  const combo = $('#calcCombo');
  const menu = $('#calcAssetList');
  const toggleBtn = $('#calcComboToggle');
  const metaEl = $('#calcAssetMeta');
  const resultEl = $('#calcResult');
  const resultUnitEl = $('#calcResultUnit');
  const summaryEl = $('#calcSummary');
  const breakdownEl = $('#calcBreakdown');
  const resetBtn = $('#calcReset');
  const swapBtn = $('#calcSwap');

  if (!form || !amountInput || !assetInput) return { update() {} };

  let selectedKey = null;   // key آیتم انتخاب‌شده
  let cursor = -1;          // مکان‌نما در لیست باز شده
  let openItems = [];

  /* ---------- انتخاب پیش‌فرض ---------- */

  function findItem(key) {
    if (!key) return null;
    return [...store.state.data.fiats, ...store.state.data.coins, ...store.state.data.gold]
      .find((i) => i.key === key) ?? null;
  }

  /** اگر هنوز انتخابی نشده، دلار (یا اولین ارز موجود) را انتخاب می‌کند */
  function ensureSelection() {
    if (findItem(selectedKey)) return;
    const fiats = store.state.data.fiats;
    const preferred = fiats.find((i) => normalizeText(i.slug).includes('dollar'))
      ?? fiats.find((i) => normalizeText(i.symbol) === 'usd')
      ?? fiats[0];
    const fallback = preferred ?? store.state.data.coins[0] ?? store.state.data.gold[0] ?? null;
    if (!fallback) return;
    selectedKey = fallback.key;
    store.state.calcKey = fallback.key;
    setAssetInputText(fallback);
    calculate();
  }

  function setAssetInputText(item) {
    // از جداکننده «·» استفاده می‌شود تا در چیدمان راست‌به‌چپ خواناتر باشد
    assetInput.value = item ? [item.fa_name, item.symbol].filter(Boolean).join(' · ') : '';
  }

  /* ---------- محاسبه ---------- */

  function calculate() {
    const item = findItem(selectedKey);
    const amount = parseNumber(amountInput.value);
    const factor = unitFactor();

    if (!item) {
      setText(resultEl, '—');
      setText(resultUnitEl, unitLabel());
      setText(metaEl, 'نرخ واحد: —');
      summaryEl.replaceChildren();
      breakdownEl.replaceChildren();
      return;
    }

    const unitPrice = item.toman === null ? null : item.toman * factor;
    setText(metaEl, `نرخ واحد: ${unitPrice === null ? '—' : fa(unitPrice)} ${unitLabel()}`);

    if (!Number.isFinite(amount) || amount <= 0) {
      setText(resultEl, '—');
      setText(resultUnitEl, unitLabel());
      summaryEl.replaceChildren();
      breakdownEl.replaceChildren();
      return;
    }

    const total = unitPrice === null ? NaN : amount * unitPrice;
    setText(resultEl, Number.isFinite(total) ? fa(total) : '—');
    setText(resultUnitEl, unitLabel());

    // خلاصه: «۱۰ دلار × ۲۵۸,۹۰۰ تومان = ۲,۵۸۹,۰۰۰ تومان»
    const amountText = fa(amount, Number.isInteger(amount) ? 0 : undefined);
    summaryEl.replaceChildren(
      el('b', { text: amountText }),
      el('span', { text: item.fa_name }),
      el('span', { class: 'op', text: '×' }),
      el('b', { text: unitPrice === null ? '—' : fa(unitPrice) }),
      el('span', { text: unitLabel() }),
      el('span', { class: 'op', text: '=' }),
      el('b', { text: Number.isFinite(total) ? fa(total) : '—' }),
      el('span', { text: unitLabel() }),
    );

    // جزئیات تکمیلی
    const delta = item.ch.h24 === null ? NaN : deltaFromPercent(item.toman, item.ch.h24) * factor;
    const dir = directionOf(item.ch.h24);
    const rows = [
      ['نرخ واحد', unitPrice === null ? '—' : `${fa(unitPrice)} ${unitLabel()}`],
      ['تغییر ۲۴ ساعته', `${dir > 0 ? '↑' : dir < 0 ? '↓' : '—'} ${formatPercent(item.ch.h24)}`],
      ['مقدار تغییر ۲۴ ساعته', Number.isFinite(delta) ? `${formatDelta(delta)} ${unitLabel()}` : '—'],
      ['آخرین بروزرسانی', formatTime(item.last_updated_at)],
    ];
    breakdownEl.replaceChildren(
      ...rows.map(([label, value]) => el('li', {}, [el('span', { text: label }), el('b', { text: value })])),
    );
  }

  /* ---------- لیست قابل جستجو ---------- */

  function filterItems(query) {
    const q = normalizeText(query);
    const all = [
      ...store.state.data.fiats,
      ...store.state.data.coins,
      ...store.state.data.gold,
    ];
    if (!q) return all.slice(0, 60);
    return all
      .filter((item) => faDigitsKeys(item).some((f) => f.includes(q)))
      .slice(0, 60);
  }

  function buildMenu() {
    const factor = unitFactor();
    openItems = filterItems(assetInput.dataset.query || '');
    cursor = openItems.findIndex((i) => i.key === selectedKey);

    if (!openItems.length) {
      menu.replaceChildren(el('p', { class: 'sr-empty', text: 'موردی پیدا نشد.' }));
      return;
    }

    const frag = document.createDocumentFragment();
    let lastGroup = null;
    openItems.forEach((item, index) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        frag.append(el('p', { class: 'sr-group', text: groupLabel(item.group) }));
      }
      const price = item.toman === null ? null : item.toman * factor;
      frag.append(el('button', {
        type: 'button',
        class: `combo-item${index === cursor ? ' is-cursor' : ''}`,
        role: 'option',
        'aria-selected': item.key === selectedKey,
        dataset: { index: String(index), key: item.key },
        on: { click: () => selectItem(item) },
      }, [
        makeLogo(item, 'sm'),
        el('span', { class: 'combo-item-body' }, [
          el('span', { class: 'combo-item-name', text: item.fa_name }),
          el('span', { class: 'combo-item-sym', text: [item.symbol, item.fa_symbol].filter(Boolean).join(' · ') }),
        ]),
        el('span', { class: 'combo-item-price', text: price === null ? '—' : `${fa(price)} ${unitLabel()}` }),
      ]));
    });
    menu.replaceChildren(frag);
  }

  function groupLabel(group) {
    return group === 'fiats' ? 'ارزها' : group === 'coins' ? 'مسکوکات' : 'طلا';
  }

  function openMenu() {
    // مقدار ورودی = عبارت جستجوی فعلی؛ پس از انتخاب، متن نمایشی در dataset نگهداری می‌شود
    menu.hidden = false;
    assetInput.setAttribute('aria-expanded', 'true');
    buildMenu();
  }

  function closeMenu() {
    menu.hidden = true;
    assetInput.setAttribute('aria-expanded', 'false');
  }

  function selectItem(item) {
    selectedKey = item.key;
    store.state.calcKey = item.key;
    setAssetInputText(item);
    assetInput.dataset.query = '';
    closeMenu();
    calculate();
  }

  /* ---------- رویدادها ---------- */

  assetInput.addEventListener('focus', () => {
    assetInput.dataset.query = assetInput.value;
    openMenu();
  });

  assetInput.addEventListener('input', () => {
    assetInput.dataset.query = assetInput.value;
    if (menu.hidden) menu.hidden = false;
    buildMenu();
  });

  assetInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (menu.hidden) {
        openMenu();
        return;
      }
      if (!openItems.length) return;
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + openItems.length) % openItems.length;
      buildMenu();
      menu.querySelector('.combo-item.is-cursor')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      if (menu.hidden) {
        openMenu();
        return;
      }
      const picked = openItems[cursor];
      if (picked) {
        e.preventDefault();
        selectItem(picked);
      }
    } else if (e.key === 'Escape') {
      if (!menu.hidden) {
        e.stopPropagation();
        closeMenu();
      } else {
        const item = findItem(selectedKey);
        setAssetInputText(item);
      }
    }
  });

  toggleBtn?.addEventListener('click', () => {
    if (menu.hidden) {
      assetInput.dataset.query = '';
      openMenu();
      assetInput.focus();
    } else {
      closeMenu();
    }
  });

  document.addEventListener('click', (e) => {
    if (!menu.hidden && !combo.contains(e.target)) closeMenu();
  });

  amountInput.addEventListener('input', calculate);
  amountInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.preventDefault();
  });

  resetBtn?.addEventListener('click', () => {
    amountInput.value = DEFAULT_AMOUNT;
    setUnit('toman');
    assetInput.value = '';
    const fiats = store.state.data.fiats;
    const dollar = fiats.find((i) => normalizeText(i.symbol) === 'usd') ?? fiats[0];
    if (dollar) selectItem(dollar);
    else calculate();
  });

  swapBtn?.addEventListener('click', () => {
    setUnit(store.state.unit === 'toman' ? 'rial' : 'toman');
  });

  form.addEventListener('submit', (e) => e.preventDefault());

  /* ---------- همگام‌سازی ---------- */

  // تغییر واحد قیمت (از هدر یا همین بخش)
  on('unit', () => {
    swapBtn && setText(swapBtn, store.state.unit === 'toman' ? 'تبدیل به ریال' : 'تبدیل به تومان');
    if (!menu.hidden) buildMenu();
    calculate();
  });

  on('data', () => {
    ensureSelection();
    if (!menu.hidden) buildMenu();
  });

  // مقدار اولیه
  amountInput.value = DEFAULT_AMOUNT;
  ensureSelection();
  swapBtn && setText(swapBtn, store.state.unit === 'toman' ? 'تبدیل به ریال' : 'تبدیل به تومان');
  calculate();

  return { update: calculate, focus: () => scrollIntoViewSafe(assetInput) };
}

function scrollIntoViewSafe(node) {
  node?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}