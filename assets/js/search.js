/**
 * search.js — جستجوی سریع و بدون reload در هدر
 *
 * در fa_name، fa_symbol و symbol (و معادل‌های عددی/لاتین) جستجو می‌کند:
 * «دلار»، «یورو»، «پوند»، «USD»، «EUR»، «سکه امامی»، «ربع سکه»، «طلا» و...
 */

import { store, on, unitFactor } from './store.js';
import { GROUPS } from './config.js';
import { allItems } from './api.js';
import {
  $,
  el,
  fa,
  debounce,
  normalizeText,
  faDigitsKeys,
  scrollToId,
} from './utils.js';
import { makeLogo } from './ui.js';
import { setFilterQuery } from './sections/market.js';

const MAX_RESULTS = 12;
const GROUP_ORDER = ['fiats', 'coins', 'gold'];

export function initSearch() {
  const input = $('#globalSearch');
  const panel = $('#searchResults');
  const clearBtn = $('#searchClear');
  if (!input || !panel) return;

  let results = [];
  let cursor = -1;

  const close = () => {
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    cursor = -1;
  };

  const open = () => {
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  function score(item, query) {
    const fields = faDigitsKeys(item);
    const faName = normalizeText(item.fa_name);
    const faSym = normalizeText(item.fa_symbol);
    const code = normalizeText(item.symbol);
    if (faName === query || faSym === query || code === query) return 0;
    if (faName.startsWith(query) || faSym.startsWith(query) || code.startsWith(query)) return 1;
    if (fields.some((f) => f.includes(query))) return 2;
    return -1;
  }

  function render(query) {
    const q = normalizeText(query);
    clearBtn.hidden = !input.value;

    if (!q) {
      panel.replaceChildren();
      close();
      return;
    }

    const factor = unitFactor();
    const scored = allItems(store.state.data)
      .map((item) => ({ item, s: score(item, q) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || (b.item.toman ?? 0) - (a.item.toman ?? 0));

    // بیشترین نتیجه از هر گروه + پر کردن باقیمانده تا سقف
    const perGroup = new Map(GROUP_ORDER.map((g) => [g, 0]));
    const picked = [];
    for (const entry of scored) {
      const g = entry.item.group;
      const used = perGroup.get(g) ?? 0;
      if (used >= 5) continue;
      perGroup.set(g, used + 1);
      picked.push(entry.item);
      if (picked.length >= MAX_RESULTS) break;
    }

    results = picked;
    cursor = results.length ? 0 : -1;

    if (!results.length) {
      panel.replaceChildren(
        el('p', { class: 'sr-empty', text: `نتیجه‌ای برای «${input.value.trim()}» پیدا نشد.` }),
      );
      open();
      return;
    }

    const frag = document.createDocumentFragment();
    let lastGroup = null;
    results.forEach((item, index) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        frag.append(el('p', { class: 'sr-group', text: groupLabel(item.group) }));
      }
      const price = item.toman === null ? null : item.toman * factor;
      frag.append(el('button', {
        type: 'button',
        class: `sr-item${index === cursor ? ' is-cursor' : ''}`,
        role: 'option',
        'aria-selected': 'false',
        dataset: { index: String(index), key: item.key },
        on: { click: () => choose(item) },
      }, [
        makeLogo(item, 'sm'),
        el('span', { class: 'sr-item-body' }, [
          el('span', { class: 'sr-item-name', text: item.fa_name }),
          el('span', { class: 'sr-item-meta', text: [item.symbol, item.fa_symbol].filter(Boolean).join(' · ') }),
        ]),
        el('span', { class: 'sr-item-price', text: price === null ? '—' : fa(price) }),
      ]));
    });
    frag.append(el('p', { class: 'sr-hint', text: 'برای رفتن به بخش مربوطه، روی نتیجه کلیک کنید (↑ ↓ برای جابه‌جایی، Enter برای انتخاب)' }));
    panel.replaceChildren(frag);
    open();
  }

  function groupLabel(group) {
    return group === 'fiats' ? 'ارزها' : group === 'coins' ? 'مسکوکات' : 'طلا';
  }

  /** انتخاب یک نتیجه: نمایش در بخش درست + اسکرول + هایلایت */
  function choose(item) {
    close();
    input.blur();

    if (item.group === 'fiats') {
      setFilterQuery('fiat', item.symbol || item.fa_symbol || item.fa_name);
      scrollToId(GROUPS.fiats.anchor);
      highlightAfterRender('#fiatBody', item.key);
    } else if (item.group === 'coins') {
      setFilterQuery('coins', item.symbol || item.fa_symbol || item.fa_name);
      scrollToId(GROUPS.coins.anchor);
      highlightAfterRender('#coinsGrid', item.key);
    } else {
      scrollToId(GROUPS.gold.anchor);
      highlightAfterRender('#goldGrid', item.key);
    }
  }

  /** بعد از رندر، کارت یا ردیف موردنظر را پیدا و برای لحظه‌ای برجسته می‌کند */
  function highlightAfterRender(containerSelector, key) {
    requestAnimationFrame(() => {
      const node = $(containerSelector)?.querySelector(`[data-k="${CSS.escape(key)}"]`);
      if (!node) return;
      const target = node.tagName === 'TR' ? node : node.querySelector('.card-price') ?? node;
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      node.classList.add('is-highlight');
      setTimeout(() => node.classList.remove('is-highlight'), 1800);
      void target;
    });
  }

  const run = debounce((value) => render(value), 130);

  input.addEventListener('input', (e) => run(e.target.value));
  input.addEventListener('focus', () => {
    if (input.value.trim()) render(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!panel.hidden) close();
      else {
        input.value = '';
        clearBtn.hidden = true;
        close();
      }
      return;
    }
    if (panel.hidden || !results.length) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      panel.querySelectorAll('.sr-item').forEach((node, i) => {
        node.classList.toggle('is-cursor', i === cursor);
      });
      panel.querySelector('.sr-item.is-cursor')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = results[cursor];
      if (picked) choose(picked);
    }
  });

  clearBtn?.addEventListener('click', () => {
    input.value = '';
    clearBtn.hidden = true;
    close();
    input.focus();
  });

  document.addEventListener('click', (e) => {
    if (!panel.hidden && !input.closest('.search-box')?.contains(e.target)) close();
  });

  // با تغییر واحد قیمت، قیمت نتایج هم به‌روز می‌شود
  on('unit', () => {
    if (!panel.hidden && input.value.trim()) render(input.value);
  });

  return { close };
}