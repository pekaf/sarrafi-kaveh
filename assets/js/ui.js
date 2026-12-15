/**
 * ui.js — اجزای مشترک رابط کاربری
 * ساخت کارت قیمت، ردیف جدول، لیست کلیدی (برای بروزرسانی بدون رندر کامل) و اسکلت لودینگ
 */

import { unitFactor, unitLabel } from './store.js';
import {
  $,
  el,
  fa,
  formatDelta,
  formatPercent,
  formatTime,
  directionOf,
  deltaFromPercent,
  ARROW,
  setText,
} from './utils.js';

/* ---------------- لوگو با fallback ---------------- */

function initialOf(item) {
  const src = item.fa_name || item.fa_symbol || item.symbol || '؟';
  return src.trim().charAt(0);
}

/**
 * ساخت لوگو با بارگذاری تنبل و حالت جایگزین در صورت خطا یا نبود لوگو
 */
export function makeLogo(item, size = '') {
  const wrap = el('div', { class: `logo${size ? ` logo-${size}` : ''}`, 'aria-hidden': 'true' });
  wrap.append(el('span', { class: 'logo-fallback', text: initialOf(item) }));
  if (item.logo) {
    const img = new Image();
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.addEventListener('load', () => wrap.replaceChildren(img), { once: true });
    img.addEventListener('error', () => { /* fallback باقی می‌ماند */ }, { once: true });
    img.src = item.logo;
  }
  return wrap;
}

/* ---------------- انیمیشن تغییر قیمت ---------------- */

export function flash(node, dir) {
  if (!node || dir === 0) return;
  const cls = dir > 0 ? 'flash-up' : 'flash-down';
  node.classList.remove('flash-up', 'flash-down');
  // بازفعال‌سازی انیمیشن
  void node.offsetWidth;
  node.classList.add(cls);
  setTimeout(() => node.classList.remove(cls), 950);
}

/* ---------------- تغییرات ---------------- */

/** به‌روزرسانی نشان درصد تغییر */
function setChangePct(node, percent, { compact = false } = {}) {
  const dir = directionOf(percent);
  node.dataset.dir = dir > 0 ? 'up' : dir < 0 ? 'down' : 'flat';
  if (compact) {
    setText(node, `${ARROW[dir]} ${formatPercent(percent)}`);
  } else {
    setText(node, `${ARROW[dir]} ${formatPercent(percent).replace(/^[+−]/, '')}`);
  }
  return dir;
}

/** مقدار تغییر بر پایه درصد ۲۴ ساعته و قیمت واحد (در واحد انتخابی) */
function delta24(item) {
  if (item.ch.h24 === null) return NaN;
  const raw = deltaFromPercent(item.toman, item.ch.h24);
  if (!Number.isFinite(raw)) return NaN;
  return raw * unitFactor();
}

/* ---------------- کارت قیمت ---------------- */

/**
 * کارت قیمت (برای شش نرخ اصلی، طلا و مسکوکات)
 * خروجی: { el, update(item, prevToman) }
 */
export function createPriceCard(item, { showTime = true, size = '' } = {}) {
  const logo = makeLogo(item, 'sm');
  const nameEl = el('div', { class: 'card-name' });
  const symEl = el('span', { class: 'card-sym' });
  const tagEl = el('span', { class: 'tag' });

  const priceEl = el('span', { class: 'p' });
  const unitEl = el('span', { class: 'card-unit' });
  const pctEl = el('span', { class: 'change-pct' });
  const amtEl = el('span', { class: 'change-amt' });
  const timeEl = el('span', { class: 'card-time' });

  const node = el('article', { class: `price-card${size ? ` ${size}` : ''}` }, [
    el('div', { class: 'card-top' }, [
      logo,
      el('div', { class: 'card-ident' }, [nameEl, symEl]),
      tagEl,
    ]),
    el('div', { class: 'card-price' }, [priceEl, unitEl]),
    el('div', { class: 'card-foot' }, [
      el('div', { class: 'change' }, [pctEl, amtEl]),
      timeEl,
    ]),
  ]);

  const refs = { el: node, logo, nameEl, symEl, tagEl, priceEl, unitEl, pctEl, amtEl, timeEl, lastKey: null, lastToman: null };

  refs.update = (next, prevToman = null) => {
    if (!next) return;

    // هویت (فقط یک‌بار یا هنگام تغییر کلید)
    if (refs.lastKey !== next.key) {
      refs.lastKey = next.key;
      setText(nameEl, next.fa_name);
      setText(symEl, next.symbol || next.slug || '');
      const tagText = next.fa_symbol && next.fa_symbol !== next.fa_name ? next.fa_symbol : '';
      setText(tagEl, tagText);
      tagEl.hidden = !tagText;
    }

    // قیمت در واحد انتخابی
    const price = next.toman === null ? null : next.toman * unitFactor();
    setText(priceEl, price === null ? '—' : fa(price));
    setText(unitEl, unitLabel());

    // درصد تغییر ۲۴ ساعته + فلش
    setChangePct(pctEl, next.ch.h24);

    // مقدار تغییر ۲۴ ساعته
    const delta = delta24(next);
    setText(amtEl, Number.isFinite(delta) ? formatDelta(delta) : '—');

    // زمان
    if (showTime) setText(timeEl, formatTime(next.last_updated_at));

    // انیمیشن تغییر نسبت به مقدار قبلی
    if (prevToman !== null && next.toman !== null && prevToman !== next.toman) {
      flash(priceEl, next.toman > prevToman ? 1 : -1);
    }
    refs.lastToman = next.toman;
  };

  refs.update(item, null);
  return refs;
}

/* ---------------- ردیف جدول ارز ---------------- */

const FIAT_COLUMNS = [
  { cls: 'col-asset', label: 'ارز' },
  { cls: 'col-price', label: 'قیمت' },
  { cls: 'col-change', label: '۱ ساعت' },
  { cls: 'col-change', label: '۲۴ ساعت' },
  { cls: 'col-change', label: '۷ روز' },
  { cls: 'col-updated', label: 'بروزرسانی' },
];

export function createFiatRow(item) {
  const logo = makeLogo(item, 'sm');
  const nameEl = el('div', { class: 'cell-name' });
  const subEl = el('span', { class: 'cell-name-sub' });
  const priceEl = el('span', { class: 'p' });
  const priceUnitEl = el('span', { class: 'cell-price-unit' });
  const h1El = el('span', { class: 'mini-change' });
  const h24El = el('span', { class: 'mini-change' });
  const d7El = el('span', { class: 'mini-change' });
  const updEl = el('span', { class: 'cell-updated' });

  const row = el('tr', {}, [
    el('td', { class: 'col-asset', 'data-label': 'ارز' }, [
      el('div', { class: 'cell-asset' }, [
        logo,
        el('div', { class: 'cell-asset-body' }, [nameEl, subEl]),
      ]),
    ]),
    el('td', { class: 'col-price', 'data-label': 'قیمت' }, [
      el('div', { class: 'cell-price' }, [priceEl, priceUnitEl]),
    ]),
    el('td', { class: 'col-change', 'data-label': '۱ ساعت' }, [h1El]),
    el('td', { class: 'col-change', 'data-label': '۲۴ ساعت' }, [h24El]),
    el('td', { class: 'col-change', 'data-label': '۷ روز' }, [d7El]),
    el('td', { class: 'col-updated', 'data-label': 'بروزرسانی' }, [updEl]),
  ]);

  const refs = { el: row, nameEl, subEl, priceEl, priceUnitEl, h1El, h24El, d7El, updEl, lastKey: null };

  refs.update = (next, prevToman = null) => {
    if (!next) return;
    if (refs.lastKey !== next.key) {
      refs.lastKey = next.key;
      setText(nameEl, next.fa_name);
      setText(subEl, next.symbol || next.fa_symbol || '');
    }

    const price = next.toman === null ? null : next.toman * unitFactor();
    setText(priceEl, price === null ? '—' : fa(price));
    setText(priceUnitEl, unitLabel());

    setChangePct(h1El, next.ch.h1, { compact: true });
    setChangePct(h24El, next.ch.h24, { compact: true });
    setChangePct(d7El, next.ch.d7, { compact: true });
    setText(updEl, formatTime(next.last_updated_at));

    if (prevToman !== null && next.toman !== null && prevToman !== next.toman) {
      flash(priceEl, next.toman > prevToman ? 1 : -1);
    }
  };

  refs.update(item, null);
  return refs;
}

/* ---------------- لیست کلیدی (بروزرسانی حداقلی) ---------------- */

/**
 * رندر لیستی از آیتم‌ها با کلید پایدار.
 * - اگر ترتیب و اعضا تغییر نکرده باشد: فقط محتوای متنی به‌روزرسانی می‌شود (بدون دست‌زدن به DOM ساختاری)
 * - اگر ترتیب تغییر کرده باشد: فقط یک‌بار جابه‌جایی گره‌ها انجام می‌شود
 *
 * @param {HTMLElement} container
 * @param {{key:(item:any)=>string, create:(item:any)=>{el:HTMLElement,update:Function}, onRemove?:Function}} options
 */
export function createKeyedList(container, { key, create, onRemove }) {
  const entries = new Map();
  let currentOrder = [];
  let lastValues = new Map();

  return {
    render(items) {
      const nextOrder = [];
      let hasNewEntry = false;

      for (const item of items) {
        const k = key(item);
        nextOrder.push(k);
        let entry = entries.get(k);
        const isNew = !entry;
        if (isNew) {
          entry = create(item);
          entries.set(k, entry);
          hasNewEntry = true;
        }
        entry.update(item, lastValues.get(k) ?? null);
        lastValues.set(k, item.toman ?? null);
        entry.el.dataset.k = k;
      }

      // حذف آیتم‌هایی که دیگر در API نیستند
      const nextSet = new Set(nextOrder);
      for (const [k, entry] of entries) {
        if (!nextSet.has(k)) {
          entry.el.remove();
          entries.delete(k);
          lastValues.delete(k);
          onRemove?.(k, entry);
          hasNewEntry = true;
        }
      }

      const sameOrder =
        currentOrder.length === nextOrder.length && currentOrder.every((k, i) => k === nextOrder[i]);

      // اگر نه ترتیب تغییر کرده و نه عضوی از لیست، فقط متن‌ها به‌روز شده‌اند
      // و ساختار DOM اصلاً دست‌کاری نمی‌شود (سریع‌ترین حالت ممکن).
      if (!sameOrder || hasNewEntry) {
        const frag = document.createDocumentFragment();
        for (const k of nextOrder) frag.appendChild(entries.get(k).el);
        container.replaceChildren(frag);
        currentOrder = nextOrder;
      }
    },

    clear() {
      entries.clear();
      lastValues.clear();
      currentOrder = [];
      container.replaceChildren();
    },

    get size() {
      return entries.size;
    },
  };
}

/* ---------------- اسکلت لودینگ ---------------- */

export function skeletonCards(count, container, { className = '' } = {}) {
  container.replaceChildren();
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    frag.append(el('div', { class: `skeleton-card${className ? ` ${className}` : ''}` }, [
      el('div', { class: 'sk-row' }, [
        el('div', { class: 'sk sk-circle' }),
        el('div', { class: 'sk sk-line sm', style: 'flex:1' }),
      ]),
      el('div', { class: 'sk sk-price' }),
      el('div', { class: 'sk-row', style: 'margin:0' }, [
        el('div', { class: 'sk sk-chip' }),
        el('div', { class: 'sk sk-line sm', style: 'margin-inline-start:auto;width:40%' }),
      ]),
    ]));
  }
  container.append(frag);
}

export function skeletonRows(count, container) {
  container.replaceChildren();
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    frag.append(el('div', { class: 'skel-row' }, [
      el('div', { class: 'skel-cell', style: 'width:32px;height:32px;border-radius:50%' }),
      el('div', { class: 'skel-cell', style: 'width:28%' }),
      el('div', { class: 'skel-cell', style: 'width:20%;margin-inline-start:auto' }),
      el('div', { class: 'skel-cell', style: 'width:16%' }),
      el('div', { class: 'skel-cell', style: 'width:14%' }),
    ]));
  }
  container.append(frag);
}

/** پیام «در حال دریافت آخرین قیمت‌ها...» */
export function showLoadingText(container) {
  if ($('[data-loading-text]', container)) return;
  container.prepend(el('p', {
    class: 'empty-state',
    'data-loading-text': '',
    style: 'margin-bottom:10px',
    text: 'در حال دریافت آخرین قیمت‌ها...',
  }));
}

export function hideLoadingText(container) {
  $('[data-loading-text]', container)?.remove();
}

export { FIAT_COLUMNS };