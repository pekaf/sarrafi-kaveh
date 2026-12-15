(() => {
  // assets/js/config.js
  var CONFIG = {
    /**
     * داده‌های بازار به‌صورت فایل استاتیک در همین سایت قرار دارد و به‌طور
     * خودکار توسط گردش‌کار GitHub Actions به‌روز می‌شود؛ بنابراین هیچ سرور
     * یا پروکسی لازم نیست و سایت روی هر میزبان استاتیک یا حتی file:// کار می‌کند.
     */
    data: {
      script: "data/market.js"
    },
    /** بازه بروزرسانی خودکار (پیشنهاد مسئله: ۳۰ تا ۶۰ ثانیه) */
    refreshMs: 6e4,
    /** حداقل فاصله بین دو درخواست، برای جلوگیری از فشار غیرضروری روی API */
    minIntervalMs: 2e4,
    timeoutMs: 18e3,
    /** عقب‌نشینی نماییی هنگام خطا */
    retryBaseMs: 45e3,
    retryMaxMs: 12e4,
    storage: {
      theme: "kaveh:theme",
      unit: "kaveh:unit",
      snapshot: "kaveh:snapshot"
    },
    /** ۱ تومان = ۱۰ ریال */
    unitFactor: { toman: 1, rial: 10 },
    unitLabel: { toman: "\u062A\u0648\u0645\u0627\u0646", rial: "\u0631\u06CC\u0627\u0644" }
  };
  var HIGHLIGHT_SPEC = [
    { key: "dollar", group: "fiats", label: "\u062F\u0644\u0627\u0631", slugs: ["united-states-dollar", "dollar", "usd"], names: ["\u062F\u0644\u0627\u0631", "\u062F\u0644\u0627\u0631 \u0622\u0645\u0631\u06CC\u06A9\u0627"] },
    { key: "euro", group: "fiats", label: "\u06CC\u0648\u0631\u0648", slugs: ["euro", "eur"], names: ["\u06CC\u0648\u0631\u0648"] },
    { key: "gold18", group: "gold", label: "\u0637\u0644\u0627\u06CC \u06F1\u06F8 \u0639\u06CC\u0627\u0631", slugs: ["gold-gerami-18", "18k-gold"], names: ["\u0637\u0644\u0627\u06CC \u06F1\u06F8\u0639\u06CC\u0627\u0631", "\u0637\u0644\u0627 \u06F1\u06F8 \u0639\u06CC\u0627\u0631"] },
    { key: "gold24", group: "gold", label: "\u0637\u0644\u0627\u06CC \u06F2\u06F4 \u0639\u06CC\u0627\u0631", slugs: ["gold-gerami-24", "24k-gold"], names: ["\u0637\u0644\u0627\u06CC \u06F2\u06F4 \u0639\u06CC\u0627\u0631"] },
    { key: "coinFull", group: "coins", label: "\u0633\u06A9\u0647 \u062A\u0645\u0627\u0645 \u0628\u0647\u0627\u0631 \u0622\u0632\u0627\u062F\u06CC", slugs: ["azadi-gold-full"], names: ["\u0633\u06A9\u0647 \u062A\u0645\u0627\u0645 \u0628\u0647\u0627\u0631 \u0622\u0632\u0627\u062F\u06CC", "\u0633\u06A9\u0647 \u062A\u0645\u0627\u0645"] },
    { key: "coinEmami", group: "coins", label: "\u0633\u06A9\u0647 \u0627\u0645\u0627\u0645\u06CC", slugs: ["emami-gold"], names: ["\u0633\u06A9\u0647 \u0627\u0645\u0627\u0645\u06CC"] }
  ];
  var GROUPS = {
    gold: { label: "\u0637\u0644\u0627", anchor: "gold" },
    coins: { label: "\u0633\u06A9\u0647", anchor: "coins" },
    fiats: { label: "\u0627\u0631\u0632", anchor: "fiat" }
  };

  // assets/js/api.js
  var CACHE_TTL = 15e3;
  var cache = { at: 0, payload: null };
  var inflight = null;
  var loaderSeq = 0;
  function invalidateCache() {
    cache = { at: 0, payload: null };
  }
  function payloadFromWindow() {
    return window.__KAVEH_MARKET__ && typeof window.__KAVEH_MARKET__ === "object" ? window.__KAVEH_MARKET__ : null;
  }
  function loadSnapshotScript() {
    return new Promise((resolve, reject) => {
      if (typeof document === "undefined") {
        const current = payloadFromWindow();
        if (current) resolve(current);
        else reject(new Error("\u062F\u0627\u062F\u0647 \u0628\u0627\u0632\u0627\u0631 \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A"));
        return;
      }
      const script = document.createElement("script");
      script.src = `${CONFIG.data.script}?v=${Date.now()}-${++loaderSeq}`;
      script.async = true;
      const cleanup = () => script.remove();
      script.onload = () => {
        cleanup();
        const payload = payloadFromWindow();
        if (payload) resolve(payload);
        else reject(new Error("\u062F\u0627\u062F\u0647 \u0628\u0627\u0632\u0627\u0631 \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A"));
      };
      script.onerror = () => {
        cleanup();
        reject(new Error("\u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u062F\u0627\u062F\u0647 \u0628\u0627\u0632\u0627\u0631 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F"));
      };
      document.head.appendChild(script);
    });
  }
  var num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  function normalizeItem(raw, group) {
    if (!raw || typeof raw !== "object") return null;
    const id = raw.id ?? raw.slug;
    if (id === void 0 || id === null) return null;
    return {
      id: String(id),
      key: `${group}:${id}`,
      group,
      slug: raw.slug ?? "",
      symbol: raw.symbol ?? "",
      name: raw.name ?? "",
      fa_name: raw.fa_name ?? raw.fa_symbol ?? raw.symbol ?? raw.slug ?? "",
      fa_symbol: raw.fa_symbol ?? "",
      logo: raw.logo ?? "",
      color: raw.color ?? "",
      /** قیمت پایه همیشه به تومان نگهداری می‌شود و فقط برای نمایش تبدیل می‌گردد */
      toman: num(raw.toman),
      usd: num(raw.usd),
      ch: {
        h1: num(raw.price_change_percent_irt_1h),
        h24: num(raw.price_change_percent_irt_24h),
        d7: num(raw.price_change_percent_irt_7d),
        d30: num(raw.price_change_percent_irt_30d)
      },
      last_updated_at: raw.last_updated_at ?? null
    };
  }
  function pickList(source, group) {
    const list = Array.isArray(source) ? source : Array.isArray(source?.data) ? source.data : [];
    return list.map((item) => normalizeItem(item, group)).filter(Boolean);
  }
  function normalizePayload(raw) {
    const body = raw?.data ?? raw;
    return {
      gold: pickList(body?.gold, "gold"),
      coins: pickList(body?.coins, "coins"),
      fiats: pickList(body?.fiats, "fiats"),
      via: "static"
    };
  }
  async function requestAll() {
    const raw = await loadSnapshotScript();
    const payload = normalizePayload(raw);
    const total = payload.gold.length + payload.coins.length + payload.fiats.length;
    if (total === 0) throw new Error("\u062F\u0627\u062F\u0647\u200C\u0627\u06CC \u0627\u0632 \u0645\u0646\u0628\u0639 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F");
    return payload;
  }
  function fetchMarket({ force = false } = {}) {
    const fresh = cache.payload && Date.now() - cache.at < CACHE_TTL;
    if (!force && fresh) return Promise.resolve(cache.payload);
    if (inflight) return inflight;
    inflight = requestAll().then((payload) => {
      cache = { at: Date.now(), payload };
      return payload;
    }).catch((err) => {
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
    }).finally(() => {
      inflight = null;
    });
    return inflight;
  }
  function allItems(data) {
    return [...data?.fiats ?? [], ...data?.coins ?? [], ...data?.gold ?? []];
  }

  // assets/js/store.js
  var { storage } = CONFIG;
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
    }
  }
  var listeners = /* @__PURE__ */ new Map();
  var store = {
    state: {
      theme: readLS(storage.theme, "dark") === "light" ? "light" : "dark",
      unit: readLS(storage.unit, "toman") === "rial" ? "rial" : "toman",
      status: "connecting",
      // connecting | online | offline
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
        coins: { q: "", sort: "default" },
        fiat: { q: "", sort: "default" }
      },
      /** شناسه دارایی انتخاب‌شده در محاسبه‌گر */
      calcKey: null
    }
  };
  function on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, /* @__PURE__ */ new Set());
    listeners.get(event).add(handler);
    return () => listeners.get(event)?.delete(handler);
  }
  function emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[store] \u062E\u0637\u0627 \u062F\u0631 \u0627\u062C\u0631\u0627\u06CC \u0631\u0648\u06CC\u062F\u0627\u062F "${event}"`, err);
      }
    }
  }
  function setTheme(theme, { persist = true } = {}) {
    const next = theme === "light" ? "light" : "dark";
    if (store.state.theme === next) return;
    store.state.theme = next;
    document.documentElement.dataset.theme = next;
    if (persist) writeLS(storage.theme, next);
    emit("theme", next);
  }
  function toggleTheme() {
    setTheme(store.state.theme === "dark" ? "light" : "dark");
  }
  function setUnit(unit, { persist = true } = {}) {
    const next = unit === "rial" ? "rial" : "toman";
    if (store.state.unit === next) return;
    store.state.unit = next;
    if (persist) writeLS(storage.unit, next);
    emit("unit", next);
  }
  function unitFactor() {
    return CONFIG.unitFactor[store.state.unit];
  }
  function unitLabel() {
    return CONFIG.unitLabel[store.state.unit];
  }
  function setStatus(status, error = null) {
    if (store.state.status === status && store.state.error === error) return;
    store.state.status = status;
    store.state.error = error;
    emit("status", { status, error });
  }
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
  function setData(groups, { at = Date.now(), fromCache = false } = {}) {
    store.state.data = {
      gold: groups.gold ?? [],
      coins: groups.coins ?? [],
      fiats: groups.fiats ?? []
    };
    store.state.updatedAt = at;
    store.state.sourceUpdatedAt = latestSourceTime(store.state.data);
    store.state.fromCache = fromCache;
    emit("data", store.state.data);
    saveSnapshot();
  }
  var SNAPSHOT_MAX_AGE = 30 * 60 * 1e3;
  function saveSnapshot() {
    const { data, updatedAt } = store.state;
    if (!updatedAt || !data.gold.length && !data.coins.length && !data.fiats.length) return;
    try {
      writeLS(storage.snapshot, JSON.stringify({
        at: updatedAt,
        sourceUpdatedAt: store.state.sourceUpdatedAt,
        data
      }));
    } catch {
    }
  }
  function loadSnapshot() {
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

  // assets/js/utils.js
  var $ = (selector, root = document) => root.querySelector(selector);
  var $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === void 0 || value === false) continue;
      if (key === "class" || key === "className") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key === "on") for (const [ev, fn] of Object.entries(value)) node.addEventListener(ev, fn);
      else if (key in node && key !== "list" && typeof value !== "object") node[key] = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of [].concat(children)) {
      if (child === null || child === void 0 || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }
  function setText(node, value) {
    const next = String(value ?? "");
    if (node && node.textContent !== next) node.textContent = next;
  }
  function debounce(fn, wait = 140) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }
  var FA_DIGITS = ["\u06F0", "\u06F1", "\u06F2", "\u06F3", "\u06F4", "\u06F5", "\u06F6", "\u06F7", "\u06F8", "\u06F9"];
  function toFa(input) {
    return String(input ?? "").replace(/[0-9]/g, (d) => FA_DIGITS[+d]).replace(/\./g, "\u066B");
  }
  function toEn(input) {
    return String(input ?? "").replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d))).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  }
  function autoDecimals(n) {
    const abs = Math.abs(Number(n) || 0);
    if (abs >= 1e3) return 0;
    if (abs >= 1) return 2;
    if (abs >= 0.01) return 4;
    if (abs === 0) return 2;
    return 6;
  }
  var nfCache = /* @__PURE__ */ new Map();
  function nf(decimals) {
    if (!nfCache.has(decimals)) {
      nfCache.set(decimals, new Intl.NumberFormat("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }));
    }
    return nfCache.get(decimals);
  }
  function formatNumber(value, decimals) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "\u2014";
    const d = decimals === void 0 ? autoDecimals(n) : decimals;
    return nf(d).format(n);
  }
  var fa = (value, decimals) => toFa(formatNumber(value, decimals));
  function formatPercent(value, decimals = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "\u2014";
    const sign = n > 0 ? "+" : n < 0 ? "\u2212" : "";
    return `${sign}${toFa(formatNumber(Math.abs(n), decimals))}\u066A`;
  }
  function formatDelta(value, decimals) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "\u2014";
    const sign = n > 0 ? "+" : n < 0 ? "\u2212" : "";
    return `${sign}${toFa(formatNumber(Math.abs(n), decimals))}`;
  }
  function parseNumber(input) {
    if (typeof input === "number") return Number.isFinite(input) ? input : NaN;
    let text = toEn(String(input ?? ""));
    text = text.replace(/٫/g, ".");
    text = text.replace(/[,\s،٬٫']/g, "");
    const n = parseFloat(text.replace(/(?!^)-/g, ""));
    return Number.isFinite(n) ? n : NaN;
  }
  function directionOf(value, epsilon = 1e-4) {
    const n = Number(value);
    if (!Number.isFinite(n) || Math.abs(n) < epsilon) return 0;
    return n > 0 ? 1 : -1;
  }
  var ARROW = { 1: "\u2191", "-1": "\u2193", 0: "\u2014" };
  function deltaFromPercent(price, percent) {
    const p = Number(price);
    const r = Number(percent);
    if (!Number.isFinite(p) || !Number.isFinite(r) || r === -100) return NaN;
    const prev = p / (1 + r / 100);
    return p - prev;
  }
  var TZ = "Asia/Tehran";
  var timeFmt;
  function getTimeFormatter() {
    if (!timeFmt) {
      try {
        timeFmt = new Intl.DateTimeFormat("fa-IR", {
          timeZone: TZ,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        });
      } catch {
        timeFmt = new Intl.DateTimeFormat("fa-IR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        });
      }
    }
    return timeFmt;
  }
  function formatTime(input) {
    const d = input instanceof Date ? input : new Date(input);
    if (!d || Number.isNaN(d.getTime())) return "\u2014";
    return getTimeFormatter().format(d);
  }
  var RELATIVE_UNITS = [
    [6e4, 1e3, "\u062B\u0627\u0646\u06CC\u0647"],
    [36e5, 6e4, "\u062F\u0642\u06CC\u0642\u0647"],
    [864e5, 36e5, "\u0633\u0627\u0639\u062A"],
    [Infinity, 864e5, "\u0631\u0648\u0632"]
  ];
  function formatRelative(input, now = Date.now()) {
    const d = input instanceof Date ? input : new Date(input);
    if (!d || Number.isNaN(d.getTime())) return "\u2014";
    const diff = now - d.getTime();
    if (diff < 45e3) return "\u0644\u062D\u0638\u0647\u200C\u0627\u06CC";
    for (const [limit, divisor, label] of RELATIVE_UNITS) {
      if (diff < limit) {
        const value = Math.max(1, Math.floor(diff / divisor));
        return `${toFa(value)} ${label} \u067E\u06CC\u0634`;
      }
    }
    return "\u2014";
  }
  function normalizeText(value) {
    return String(value ?? "").replace(/[يى]/g, "\u06CC").replace(/ك/g, "\u06A9").replace(/[أإآ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/[-‏‪-‮﻿]/g, "").replace(/[‌‏]/g, " ").replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d))).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/\s+/g, " ").trim().toLowerCase();
  }
  function faDigitsKeys(item) {
    return [
      item.fa_name,
      item.fa_symbol,
      item.symbol,
      item.slug,
      item.name,
      toFa(item.fa_name),
      toFa(item.fa_symbol),
      toFa(item.symbol),
      toEn(item.fa_name),
      toEn(item.fa_symbol)
    ].filter(Boolean).map(normalizeText);
  }
  function scrollToId(id) {
    const target = document.getElementById(id);
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - 72;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  }

  // assets/js/ui.js
  function initialOf(item) {
    const src = item.fa_name || item.fa_symbol || item.symbol || "\u061F";
    return src.trim().charAt(0);
  }
  function makeLogo(item, size = "") {
    const wrap = el("div", { class: `logo${size ? ` logo-${size}` : ""}`, "aria-hidden": "true" });
    wrap.append(el("span", { class: "logo-fallback", text: initialOf(item) }));
    if (item.logo) {
      const img = new Image();
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = "";
      img.addEventListener("load", () => wrap.replaceChildren(img), { once: true });
      img.addEventListener("error", () => {
      }, { once: true });
      img.src = item.logo;
    }
    return wrap;
  }
  function flash(node, dir) {
    if (!node || dir === 0) return;
    const cls = dir > 0 ? "flash-up" : "flash-down";
    node.classList.remove("flash-up", "flash-down");
    void node.offsetWidth;
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), 950);
  }
  function setChangePct(node, percent, { compact = false } = {}) {
    const dir = directionOf(percent);
    node.dataset.dir = dir > 0 ? "up" : dir < 0 ? "down" : "flat";
    if (compact) {
      setText(node, `${ARROW[dir]} ${formatPercent(percent)}`);
    } else {
      setText(node, `${ARROW[dir]} ${formatPercent(percent).replace(/^[+−]/, "")}`);
    }
    return dir;
  }
  function delta24(item) {
    if (item.ch.h24 === null) return NaN;
    const raw = deltaFromPercent(item.toman, item.ch.h24);
    if (!Number.isFinite(raw)) return NaN;
    return raw * unitFactor();
  }
  function createPriceCard(item, { showTime = true, size = "" } = {}) {
    const logo = makeLogo(item, "sm");
    const nameEl = el("div", { class: "card-name" });
    const symEl = el("span", { class: "card-sym" });
    const tagEl = el("span", { class: "tag" });
    const priceEl = el("span", { class: "p" });
    const unitEl = el("span", { class: "card-unit" });
    const pctEl = el("span", { class: "change-pct" });
    const amtEl = el("span", { class: "change-amt" });
    const timeEl = el("span", { class: "card-time" });
    const node = el("article", { class: `price-card${size ? ` ${size}` : ""}` }, [
      el("div", { class: "card-top" }, [
        logo,
        el("div", { class: "card-ident" }, [nameEl, symEl]),
        tagEl
      ]),
      el("div", { class: "card-price" }, [priceEl, unitEl]),
      el("div", { class: "card-foot" }, [
        el("div", { class: "change" }, [pctEl, amtEl]),
        timeEl
      ])
    ]);
    const refs = { el: node, logo, nameEl, symEl, tagEl, priceEl, unitEl, pctEl, amtEl, timeEl, lastKey: null, lastToman: null };
    refs.update = (next, prevToman = null) => {
      if (!next) return;
      if (refs.lastKey !== next.key) {
        refs.lastKey = next.key;
        setText(nameEl, next.fa_name);
        setText(symEl, next.symbol || next.slug || "");
        const tagText = next.fa_symbol && next.fa_symbol !== next.fa_name ? next.fa_symbol : "";
        setText(tagEl, tagText);
        tagEl.hidden = !tagText;
      }
      const price = next.toman === null ? null : next.toman * unitFactor();
      setText(priceEl, price === null ? "\u2014" : fa(price));
      setText(unitEl, unitLabel());
      setChangePct(pctEl, next.ch.h24);
      const delta = delta24(next);
      setText(amtEl, Number.isFinite(delta) ? formatDelta(delta) : "\u2014");
      if (showTime) setText(timeEl, formatTime(next.last_updated_at));
      if (prevToman !== null && next.toman !== null && prevToman !== next.toman) {
        flash(priceEl, next.toman > prevToman ? 1 : -1);
      }
      refs.lastToman = next.toman;
    };
    refs.update(item, null);
    return refs;
  }
  function createFiatRow(item) {
    const logo = makeLogo(item, "sm");
    const nameEl = el("div", { class: "cell-name" });
    const subEl = el("span", { class: "cell-name-sub" });
    const priceEl = el("span", { class: "p" });
    const priceUnitEl = el("span", { class: "cell-price-unit" });
    const h1El = el("span", { class: "mini-change" });
    const h24El = el("span", { class: "mini-change" });
    const d7El = el("span", { class: "mini-change" });
    const updEl = el("span", { class: "cell-updated" });
    const row = el("tr", {}, [
      el("td", { class: "col-asset", "data-label": "\u0627\u0631\u0632" }, [
        el("div", { class: "cell-asset" }, [
          logo,
          el("div", { class: "cell-asset-body" }, [nameEl, subEl])
        ])
      ]),
      el("td", { class: "col-price", "data-label": "\u0642\u06CC\u0645\u062A" }, [
        el("div", { class: "cell-price" }, [priceEl, priceUnitEl])
      ]),
      el("td", { class: "col-change", "data-label": "\u06F1 \u0633\u0627\u0639\u062A" }, [h1El]),
      el("td", { class: "col-change", "data-label": "\u06F2\u06F4 \u0633\u0627\u0639\u062A" }, [h24El]),
      el("td", { class: "col-change", "data-label": "\u06F7 \u0631\u0648\u0632" }, [d7El]),
      el("td", { class: "col-updated", "data-label": "\u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC" }, [updEl])
    ]);
    const refs = { el: row, nameEl, subEl, priceEl, priceUnitEl, h1El, h24El, d7El, updEl, lastKey: null };
    refs.update = (next, prevToman = null) => {
      if (!next) return;
      if (refs.lastKey !== next.key) {
        refs.lastKey = next.key;
        setText(nameEl, next.fa_name);
        setText(subEl, next.symbol || next.fa_symbol || "");
      }
      const price = next.toman === null ? null : next.toman * unitFactor();
      setText(priceEl, price === null ? "\u2014" : fa(price));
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
  function createKeyedList(container, { key, create, onRemove }) {
    const entries = /* @__PURE__ */ new Map();
    let currentOrder = [];
    let lastValues = /* @__PURE__ */ new Map();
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
        const sameOrder = currentOrder.length === nextOrder.length && currentOrder.every((k, i) => k === nextOrder[i]);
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
      }
    };
  }
  function skeletonCards(count, container, { className = "" } = {}) {
    container.replaceChildren();
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      frag.append(el("div", { class: `skeleton-card${className ? ` ${className}` : ""}` }, [
        el("div", { class: "sk-row" }, [
          el("div", { class: "sk sk-circle" }),
          el("div", { class: "sk sk-line sm", style: "flex:1" })
        ]),
        el("div", { class: "sk sk-price" }),
        el("div", { class: "sk-row", style: "margin:0" }, [
          el("div", { class: "sk sk-chip" }),
          el("div", { class: "sk sk-line sm", style: "margin-inline-start:auto;width:40%" })
        ])
      ]));
    }
    container.append(frag);
  }
  function skeletonRows(count, container) {
    container.replaceChildren();
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      frag.append(el("div", { class: "skel-row" }, [
        el("div", { class: "skel-cell", style: "width:32px;height:32px;border-radius:50%" }),
        el("div", { class: "skel-cell", style: "width:28%" }),
        el("div", { class: "skel-cell", style: "width:20%;margin-inline-start:auto" }),
        el("div", { class: "skel-cell", style: "width:16%" }),
        el("div", { class: "skel-cell", style: "width:14%" })
      ]));
    }
    container.append(frag);
  }
  function showLoadingText(container) {
    if ($("[data-loading-text]", container)) return;
    container.prepend(el("p", {
      class: "empty-state",
      "data-loading-text": "",
      style: "margin-bottom:10px",
      text: "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0631\u06CC\u0627\u0641\u062A \u0622\u062E\u0631\u06CC\u0646 \u0642\u06CC\u0645\u062A\u200C\u0647\u0627..."
    }));
  }
  function hideLoadingText(container) {
    $("[data-loading-text]", container)?.remove();
  }

  // assets/js/sections/market.js
  function makeMatcher(query) {
    const q = normalizeText(query);
    if (!q) return null;
    const terms = q.split(" ").filter(Boolean);
    return (item) => {
      const fields = faDigitsKeys(item);
      return terms.every((term) => fields.some((f) => f.includes(term)));
    };
  }
  var SORTERS = {
    default: () => 0,
    alpha: (a, b) => normalizeText(a.fa_name).localeCompare(normalizeText(b.fa_name), "fa"),
    "price-desc": (a, b) => (b.toman ?? -1) - (a.toman ?? -1),
    "price-asc": (a, b) => (a.toman ?? Infinity) - (b.toman ?? Infinity),
    gain: (a, b) => (b.ch.h24 ?? -Infinity) - (a.ch.h24 ?? -Infinity),
    lose: (a, b) => (a.ch.h24 ?? Infinity) - (b.ch.h24 ?? Infinity),
    updated: (a, b) => (Date.parse(b.last_updated_at) || 0) - (Date.parse(a.last_updated_at) || 0)
  };
  var toFaLen = (n) => new Intl.NumberFormat("fa-IR").format(n);
  function applyFilterSort(items, { q = "", sort = "default", reverse = false } = {}) {
    const match = makeMatcher(q);
    const list = match ? items.filter(match) : items.slice();
    const sorter = SORTERS[sort] ?? SORTERS.default;
    if (sorter !== SORTERS.default) list.sort(sorter);
    if (reverse) list.reverse();
    return list;
  }
  function resolveHighlight(spec, data) {
    const pool = data[spec.group] ?? [];
    if (!pool.length) return null;
    const bySlug = spec.slugs.map((s) => pool.find((i) => normalizeText(i.slug) === normalizeText(s))).find(Boolean);
    if (bySlug) return bySlug;
    const names = spec.names.map((n) => normalizeText(n));
    const byName = pool.find((item) => names.includes(normalizeText(item.fa_name)) || names.includes(normalizeText(item.fa_symbol)));
    if (byName) return byName;
    return null;
  }
  function initHighlight() {
    const grid = $("#highlightGrid");
    if (!grid) return { render() {
    } };
    const list = createKeyedList(grid, {
      key: (item) => item.key,
      create: (item) => createPriceCard(item)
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
        const items = HIGHLIGHT_SPEC.map((spec) => resolveHighlight(spec, data)).filter(Boolean).map((item) => ({ ...item, key: `hl:${item.key}`, fa_name: item.fa_name }));
        const unique = items.filter((item, i) => items.findIndex((x) => x.id === item.id && x.group === item.group) === i);
        hideLoadingText(grid.parentElement);
        grid.setAttribute("aria-busy", "false");
        hasData = unique.length > 0;
        if (!unique.length) {
          list.clear();
          grid.replaceChildren(el("p", {
            class: "empty-state",
            style: "grid-column:1/-1",
            text: "\u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u0646\u0631\u062E \u0627\u0635\u0644\u06CC \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A."
          }));
          return;
        }
        if ($(".empty-state", grid)) grid.replaceChildren();
        list.render(unique);
      }
    };
  }
  function initGold() {
    const grid = $("#goldGrid");
    const countEl = $("#goldCount");
    if (!grid) return { render() {
    }, showSkeleton() {
    } };
    const list = createKeyedList(grid, { key: (i) => i.key, create: (i) => createPriceCard(i) });
    return {
      showSkeleton() {
        skeletonCards(4, grid);
        showLoadingText(grid.parentElement);
      },
      render() {
        const items = store.state.data.gold ?? [];
        hideLoadingText(grid.parentElement);
        grid.setAttribute("aria-busy", "false");
        setText(countEl, items.length ? `${toFaLen(items.length)} \u0645\u0648\u0631\u062F` : "");
        list.render(items);
      }
    };
  }
  function initCoins() {
    const grid = $("#coinsGrid");
    const countEl = $("#coinsCount");
    const emptyEl = $('[data-empty="coins"]');
    if (!grid) return { render() {
    }, showSkeleton() {
    } };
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
        grid.setAttribute("aria-busy", "false");
        setText(countEl, all.length ? `${toFaLen(items.length)} \u0627\u0632 ${toFaLen(all.length)} \u0645\u0648\u0631\u062F` : "");
        if (emptyEl) emptyEl.hidden = items.length > 0 || all.length === 0;
        list.render(items);
      }
    };
  }
  function initFiat() {
    const body = $("#fiatBody");
    const countEl = $("#fiatCount");
    const footEl = $("#fiatFootCount");
    const emptyEl = $('[data-empty="fiat"]');
    if (!body) return { render() {
    }, showSkeleton() {
    }, focus() {
    } };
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
        body.querySelectorAll(".skel-row").forEach((n) => n.remove());
        body.parentElement.setAttribute("aria-busy", "false");
        setText(countEl, all.length ? `${toFaLen(items.length)} \u0627\u0632 ${toFaLen(all.length)} \u0627\u0631\u0632` : "");
        setText(footEl, items.length ? `\u0646\u0645\u0627\u06CC\u0634 ${toFaLen(items.length)} \u0627\u0631\u0632 \u2014 \u0642\u06CC\u0645\u062A\u200C\u0647\u0627 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0627\u0632 \u0645\u0646\u0628\u0639 \u0628\u0627\u0632\u0627\u0631` : "");
        if (emptyEl) emptyEl.hidden = items.length > 0 || all.length === 0;
        list.render(items);
      },
      /** اسکرول به یک آیتم مشخص در جدول */
      focus(key) {
        const row = body.querySelector(`tr[data-k="${CSS.escape(key)}"]`);
        if (!row) return false;
        row.scrollIntoView({ block: "center", behavior: "smooth" });
        row.classList.add("is-highlight");
        setTimeout(() => row.classList.remove("is-highlight"), 1800);
        return true;
      }
    };
  }
  function bindControls(section, onChange) {
    const search = $(`[data-filter-search="${section}"]`);
    const sort = $(`[data-filter-sort="${section}"]`);
    search?.addEventListener("input", (e) => {
      store.state.filters[section].q = e.target.value;
      onChange();
    });
    search?.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        search.value = "";
        store.state.filters[section].q = "";
        onChange();
      }
    });
    sort?.addEventListener("change", (e) => {
      store.state.filters[section].sort = e.target.value;
      store.state.filters[section].reverse = false;
      onChange();
    });
    if (section === "fiat") {
      $$("#fiatTable th[data-sortable]").forEach((th) => {
        const mode = th.dataset.sortable;
        if (mode === "none") return;
        th.querySelector(".th-sort")?.addEventListener("click", () => {
          const filters = store.state.filters.fiat;
          if (filters.sort === mode) {
            filters.reverse = !filters.reverse;
          } else {
            filters.sort = mode;
            filters.reverse = false;
          }
          $$("#fiatTable th").forEach((other) => other.removeAttribute("aria-sort"));
          th.setAttribute("aria-sort", filters.reverse ? "ascending" : "descending");
          onChange();
        });
      });
    }
  }
  var coinsSection = null;
  var fiatSection = null;
  function initMarketSections() {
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
    bindControls("coins", () => coins.render());
    bindControls("fiat", () => fiat.render());
    on("data", () => {
      highlight.render();
      gold.render();
      coins.render();
      fiat.render();
    });
    on("unit", () => {
      highlight.render();
      gold.render();
      coins.render();
      fiat.render();
    });
    return {
      highlight,
      gold,
      coins,
      fiat,
      renderAll() {
        highlight.render();
        gold.render();
        coins.render();
        fiat.render();
      }
    };
  }
  function setFilterQuery(section, query) {
    if (!store.state.filters[section]) return;
    store.state.filters[section].q = query ?? "";
    const input = $(`[data-filter-search="${section}"]`);
    if (input) input.value = store.state.filters[section].q;
    if (section === "coins") coinsSection?.render();
    if (section === "fiat") fiatSection?.render();
  }

  // assets/js/sections/calculator.js
  var DEFAULT_AMOUNT = "10";
  function initCalculator() {
    const form = $("#calcForm");
    const amountInput = $("#calcAmount");
    const assetInput = $("#calcAssetInput");
    const combo = $("#calcCombo");
    const menu = $("#calcAssetList");
    const toggleBtn = $("#calcComboToggle");
    const metaEl = $("#calcAssetMeta");
    const resultEl = $("#calcResult");
    const resultUnitEl = $("#calcResultUnit");
    const summaryEl = $("#calcSummary");
    const breakdownEl = $("#calcBreakdown");
    const resetBtn = $("#calcReset");
    const swapBtn = $("#calcSwap");
    if (!form || !amountInput || !assetInput) return { update() {
    } };
    let selectedKey = null;
    let cursor = -1;
    let openItems = [];
    function findItem(key) {
      if (!key) return null;
      return [...store.state.data.fiats, ...store.state.data.coins, ...store.state.data.gold].find((i) => i.key === key) ?? null;
    }
    function ensureSelection() {
      if (findItem(selectedKey)) return;
      const fiats = store.state.data.fiats;
      const preferred = fiats.find((i) => normalizeText(i.slug).includes("dollar")) ?? fiats.find((i) => normalizeText(i.symbol) === "usd") ?? fiats[0];
      const fallback = preferred ?? store.state.data.coins[0] ?? store.state.data.gold[0] ?? null;
      if (!fallback) return;
      selectedKey = fallback.key;
      store.state.calcKey = fallback.key;
      setAssetInputText(fallback);
      calculate();
    }
    function setAssetInputText(item) {
      assetInput.value = item ? [item.fa_name, item.symbol].filter(Boolean).join(" \xB7 ") : "";
    }
    function calculate() {
      const item = findItem(selectedKey);
      const amount = parseNumber(amountInput.value);
      const factor = unitFactor();
      if (!item) {
        setText(resultEl, "\u2014");
        setText(resultUnitEl, unitLabel());
        setText(metaEl, "\u0646\u0631\u062E \u0648\u0627\u062D\u062F: \u2014");
        summaryEl.replaceChildren();
        breakdownEl.replaceChildren();
        return;
      }
      const unitPrice = item.toman === null ? null : item.toman * factor;
      setText(metaEl, `\u0646\u0631\u062E \u0648\u0627\u062D\u062F: ${unitPrice === null ? "\u2014" : fa(unitPrice)} ${unitLabel()}`);
      if (!Number.isFinite(amount) || amount <= 0) {
        setText(resultEl, "\u2014");
        setText(resultUnitEl, unitLabel());
        summaryEl.replaceChildren();
        breakdownEl.replaceChildren();
        return;
      }
      const total = unitPrice === null ? NaN : amount * unitPrice;
      setText(resultEl, Number.isFinite(total) ? fa(total) : "\u2014");
      setText(resultUnitEl, unitLabel());
      const amountText = fa(amount, Number.isInteger(amount) ? 0 : void 0);
      summaryEl.replaceChildren(
        el("b", { text: amountText }),
        el("span", { text: item.fa_name }),
        el("span", { class: "op", text: "\xD7" }),
        el("b", { text: unitPrice === null ? "\u2014" : fa(unitPrice) }),
        el("span", { text: unitLabel() }),
        el("span", { class: "op", text: "=" }),
        el("b", { text: Number.isFinite(total) ? fa(total) : "\u2014" }),
        el("span", { text: unitLabel() })
      );
      const delta = item.ch.h24 === null ? NaN : deltaFromPercent(item.toman, item.ch.h24) * factor;
      const dir = directionOf(item.ch.h24);
      const rows = [
        ["\u0646\u0631\u062E \u0648\u0627\u062D\u062F", unitPrice === null ? "\u2014" : `${fa(unitPrice)} ${unitLabel()}`],
        ["\u062A\u063A\u06CC\u06CC\u0631 \u06F2\u06F4 \u0633\u0627\u0639\u062A\u0647", `${dir > 0 ? "\u2191" : dir < 0 ? "\u2193" : "\u2014"} ${formatPercent(item.ch.h24)}`],
        ["\u0645\u0642\u062F\u0627\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u06F2\u06F4 \u0633\u0627\u0639\u062A\u0647", Number.isFinite(delta) ? `${formatDelta(delta)} ${unitLabel()}` : "\u2014"],
        ["\u0622\u062E\u0631\u06CC\u0646 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC", formatTime(item.last_updated_at)]
      ];
      breakdownEl.replaceChildren(
        ...rows.map(([label, value]) => el("li", {}, [el("span", { text: label }), el("b", { text: value })]))
      );
    }
    function filterItems(query) {
      const q = normalizeText(query);
      const all = [
        ...store.state.data.fiats,
        ...store.state.data.coins,
        ...store.state.data.gold
      ];
      if (!q) return all.slice(0, 60);
      return all.filter((item) => faDigitsKeys(item).some((f) => f.includes(q))).slice(0, 60);
    }
    function buildMenu() {
      const factor = unitFactor();
      openItems = filterItems(assetInput.dataset.query || "");
      cursor = openItems.findIndex((i) => i.key === selectedKey);
      if (!openItems.length) {
        menu.replaceChildren(el("p", { class: "sr-empty", text: "\u0645\u0648\u0631\u062F\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F." }));
        return;
      }
      const frag = document.createDocumentFragment();
      let lastGroup = null;
      openItems.forEach((item, index) => {
        if (item.group !== lastGroup) {
          lastGroup = item.group;
          frag.append(el("p", { class: "sr-group", text: groupLabel(item.group) }));
        }
        const price = item.toman === null ? null : item.toman * factor;
        frag.append(el("button", {
          type: "button",
          class: `combo-item${index === cursor ? " is-cursor" : ""}`,
          role: "option",
          "aria-selected": item.key === selectedKey,
          dataset: { index: String(index), key: item.key },
          on: { click: () => selectItem(item) }
        }, [
          makeLogo(item, "sm"),
          el("span", { class: "combo-item-body" }, [
            el("span", { class: "combo-item-name", text: item.fa_name }),
            el("span", { class: "combo-item-sym", text: [item.symbol, item.fa_symbol].filter(Boolean).join(" \xB7 ") })
          ]),
          el("span", { class: "combo-item-price", text: price === null ? "\u2014" : `${fa(price)} ${unitLabel()}` })
        ]));
      });
      menu.replaceChildren(frag);
    }
    function groupLabel(group) {
      return group === "fiats" ? "\u0627\u0631\u0632\u0647\u0627" : group === "coins" ? "\u0645\u0633\u06A9\u0648\u06A9\u0627\u062A" : "\u0637\u0644\u0627";
    }
    function openMenu() {
      menu.hidden = false;
      assetInput.setAttribute("aria-expanded", "true");
      buildMenu();
    }
    function closeMenu() {
      menu.hidden = true;
      assetInput.setAttribute("aria-expanded", "false");
    }
    function selectItem(item) {
      selectedKey = item.key;
      store.state.calcKey = item.key;
      setAssetInputText(item);
      assetInput.dataset.query = "";
      closeMenu();
      calculate();
    }
    assetInput.addEventListener("focus", () => {
      assetInput.dataset.query = assetInput.value;
      openMenu();
    });
    assetInput.addEventListener("input", () => {
      assetInput.dataset.query = assetInput.value;
      if (menu.hidden) menu.hidden = false;
      buildMenu();
    });
    assetInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (menu.hidden) {
          openMenu();
          return;
        }
        if (!openItems.length) return;
        cursor = (cursor + (e.key === "ArrowDown" ? 1 : -1) + openItems.length) % openItems.length;
        buildMenu();
        menu.querySelector(".combo-item.is-cursor")?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        if (menu.hidden) {
          openMenu();
          return;
        }
        const picked = openItems[cursor];
        if (picked) {
          e.preventDefault();
          selectItem(picked);
        }
      } else if (e.key === "Escape") {
        if (!menu.hidden) {
          e.stopPropagation();
          closeMenu();
        } else {
          const item = findItem(selectedKey);
          setAssetInputText(item);
        }
      }
    });
    toggleBtn?.addEventListener("click", () => {
      if (menu.hidden) {
        assetInput.dataset.query = "";
        openMenu();
        assetInput.focus();
      } else {
        closeMenu();
      }
    });
    document.addEventListener("click", (e) => {
      if (!menu.hidden && !combo.contains(e.target)) closeMenu();
    });
    amountInput.addEventListener("input", calculate);
    amountInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") e.preventDefault();
    });
    resetBtn?.addEventListener("click", () => {
      amountInput.value = DEFAULT_AMOUNT;
      setUnit("toman");
      assetInput.value = "";
      const fiats = store.state.data.fiats;
      const dollar = fiats.find((i) => normalizeText(i.symbol) === "usd") ?? fiats[0];
      if (dollar) selectItem(dollar);
      else calculate();
    });
    swapBtn?.addEventListener("click", () => {
      setUnit(store.state.unit === "toman" ? "rial" : "toman");
    });
    form.addEventListener("submit", (e) => e.preventDefault());
    on("unit", () => {
      swapBtn && setText(swapBtn, store.state.unit === "toman" ? "\u062A\u0628\u062F\u06CC\u0644 \u0628\u0647 \u0631\u06CC\u0627\u0644" : "\u062A\u0628\u062F\u06CC\u0644 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646");
      if (!menu.hidden) buildMenu();
      calculate();
    });
    on("data", () => {
      ensureSelection();
      if (!menu.hidden) buildMenu();
    });
    amountInput.value = DEFAULT_AMOUNT;
    ensureSelection();
    swapBtn && setText(swapBtn, store.state.unit === "toman" ? "\u062A\u0628\u062F\u06CC\u0644 \u0628\u0647 \u0631\u06CC\u0627\u0644" : "\u062A\u0628\u062F\u06CC\u0644 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646");
    calculate();
    return { update: calculate, focus: () => scrollIntoViewSafe(assetInput) };
  }
  function scrollIntoViewSafe(node) {
    node?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  // assets/js/search.js
  var MAX_RESULTS = 12;
  var GROUP_ORDER = ["fiats", "coins", "gold"];
  function initSearch() {
    const input = $("#globalSearch");
    const panel = $("#searchResults");
    const clearBtn = $("#searchClear");
    if (!input || !panel) return;
    let results = [];
    let cursor = -1;
    const close = () => {
      panel.hidden = true;
      input.setAttribute("aria-expanded", "false");
      cursor = -1;
    };
    const open = () => {
      panel.hidden = false;
      input.setAttribute("aria-expanded", "true");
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
      const scored = allItems(store.state.data).map((item) => ({ item, s: score(item, q) })).filter((x) => x.s >= 0).sort((a, b) => a.s - b.s || (b.item.toman ?? 0) - (a.item.toman ?? 0));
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
          el("p", { class: "sr-empty", text: `\u0646\u062A\u06CC\u062C\u0647\u200C\u0627\u06CC \u0628\u0631\u0627\u06CC \xAB${input.value.trim()}\xBB \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F.` })
        );
        open();
        return;
      }
      const frag = document.createDocumentFragment();
      let lastGroup = null;
      results.forEach((item, index) => {
        if (item.group !== lastGroup) {
          lastGroup = item.group;
          frag.append(el("p", { class: "sr-group", text: groupLabel(item.group) }));
        }
        const price = item.toman === null ? null : item.toman * factor;
        frag.append(el("button", {
          type: "button",
          class: `sr-item${index === cursor ? " is-cursor" : ""}`,
          role: "option",
          "aria-selected": "false",
          dataset: { index: String(index), key: item.key },
          on: { click: () => choose(item) }
        }, [
          makeLogo(item, "sm"),
          el("span", { class: "sr-item-body" }, [
            el("span", { class: "sr-item-name", text: item.fa_name }),
            el("span", { class: "sr-item-meta", text: [item.symbol, item.fa_symbol].filter(Boolean).join(" \xB7 ") })
          ]),
          el("span", { class: "sr-item-price", text: price === null ? "\u2014" : fa(price) })
        ]));
      });
      frag.append(el("p", { class: "sr-hint", text: "\u0628\u0631\u0627\u06CC \u0631\u0641\u062A\u0646 \u0628\u0647 \u0628\u062E\u0634 \u0645\u0631\u0628\u0648\u0637\u0647\u060C \u0631\u0648\u06CC \u0646\u062A\u06CC\u062C\u0647 \u06A9\u0644\u06CC\u06A9 \u06A9\u0646\u06CC\u062F (\u2191 \u2193 \u0628\u0631\u0627\u06CC \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC\u060C Enter \u0628\u0631\u0627\u06CC \u0627\u0646\u062A\u062E\u0627\u0628)" }));
      panel.replaceChildren(frag);
      open();
    }
    function groupLabel(group) {
      return group === "fiats" ? "\u0627\u0631\u0632\u0647\u0627" : group === "coins" ? "\u0645\u0633\u06A9\u0648\u06A9\u0627\u062A" : "\u0637\u0644\u0627";
    }
    function choose(item) {
      close();
      input.blur();
      if (item.group === "fiats") {
        setFilterQuery("fiat", item.symbol || item.fa_symbol || item.fa_name);
        scrollToId(GROUPS.fiats.anchor);
        highlightAfterRender("#fiatBody", item.key);
      } else if (item.group === "coins") {
        setFilterQuery("coins", item.symbol || item.fa_symbol || item.fa_name);
        scrollToId(GROUPS.coins.anchor);
        highlightAfterRender("#coinsGrid", item.key);
      } else {
        scrollToId(GROUPS.gold.anchor);
        highlightAfterRender("#goldGrid", item.key);
      }
    }
    function highlightAfterRender(containerSelector, key) {
      requestAnimationFrame(() => {
        const node = $(containerSelector)?.querySelector(`[data-k="${CSS.escape(key)}"]`);
        if (!node) return;
        const target = node.tagName === "TR" ? node : node.querySelector(".card-price") ?? node;
        node.scrollIntoView({ block: "center", behavior: "smooth" });
        node.classList.add("is-highlight");
        setTimeout(() => node.classList.remove("is-highlight"), 1800);
        void target;
      });
    }
    const run = debounce((value) => render(value), 130);
    input.addEventListener("input", (e) => run(e.target.value));
    input.addEventListener("focus", () => {
      if (input.value.trim()) render(input.value);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!panel.hidden) close();
        else {
          input.value = "";
          clearBtn.hidden = true;
          close();
        }
        return;
      }
      if (panel.hidden || !results.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        cursor = (cursor + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
        panel.querySelectorAll(".sr-item").forEach((node, i) => {
          node.classList.toggle("is-cursor", i === cursor);
        });
        panel.querySelector(".sr-item.is-cursor")?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        const picked = results[cursor];
        if (picked) choose(picked);
      }
    });
    clearBtn?.addEventListener("click", () => {
      input.value = "";
      clearBtn.hidden = true;
      close();
      input.focus();
    });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !input.closest(".search-box")?.contains(e.target)) close();
    });
    on("unit", () => {
      if (!panel.hidden && input.value.trim()) render(input.value);
    });
    return { close };
  }

  // assets/js/app.js
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const label = theme === "dark" ? "\u062D\u0627\u0644\u062A \u062A\u06CC\u0631\u0647" : "\u062D\u0627\u0644\u062A \u0631\u0648\u0634\u0646";
    $$("[data-theme-label]").forEach((node) => setText(node, label));
    document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute("content", theme === "dark" ? "#0A100E" : "#F7F4EC");
  }
  function syncUnitControls() {
    const unit = store.state.unit;
    $$("[data-unit-group] .seg-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.unit === unit));
    });
    $$("[data-unit-label]").forEach((node) => setText(node, unitLabel()));
  }
  function initThemeAndUnit() {
    applyTheme(store.state.theme);
    syncUnitControls();
    $$("[data-theme-toggle]").forEach((btn) => btn.addEventListener("click", toggleTheme));
    $$("[data-unit-group]").forEach((group) => {
      group.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (btn) setUnit(btn.dataset.unit);
      });
    });
    on("theme", applyTheme);
    on("unit", () => {
      syncUnitControls();
      renderUpdatedLabels();
    });
  }
  function initNav() {
    const nav = $("#mainNav");
    const burger = $("#burgerBtn");
    const backdrop = $("#navBackdrop");
    const setOpen = (open) => {
      nav?.classList.toggle("is-open", open);
      burger?.setAttribute("aria-expanded", String(open));
      if (backdrop) backdrop.hidden = !open;
      document.body.classList.toggle("nav-open", open);
    };
    burger?.addEventListener("click", () => setOpen(!nav?.classList.contains("is-open")));
    backdrop?.addEventListener("click", () => setOpen(false));
    nav?.addEventListener("click", (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      e.preventDefault();
      const id = link.getAttribute("href").slice(1);
      setOpen(false);
      scrollToId(id);
      history.replaceState(null, "", `#${id}`);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) setOpen(false);
    });
    const links = /* @__PURE__ */ new Map();
    $$(".nav-link").forEach((link) => links.set(link.getAttribute("href").slice(1), link));
    const sections = ["top", "gold", "coins", "fiat", "calculator"].map((id) => document.getElementById(id)).filter(Boolean);
    if ("IntersectionObserver" in window && sections.length) {
      const observer = new IntersectionObserver((entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        $$(".nav-link").forEach((l) => l.classList.remove("is-active"));
        links.get(visible.target.id)?.classList.add("is-active");
      }, { rootMargin: "-72px 0px -55% 0px", threshold: [0.05, 0.25, 0.6] });
      sections.forEach((s) => observer.observe(s));
    }
  }
  var STATUS_TEXT = {
    connecting: "\u062F\u0631 \u062D\u0627\u0644 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0628\u0627\u0632\u0627\u0631\u2026",
    online: "\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0628\u0627\u0632\u0627\u0631 \u0641\u0639\u0627\u0644",
    offline: "\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0645\u0646\u0628\u0639 \u0642\u06CC\u0645\u062A \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u06CC\u0633\u062A"
  };
  function renderStatus() {
    const pill = $("#statusPill");
    const text = $("#statusText");
    const { status } = store.state;
    if (pill) pill.dataset.state = status;
    setText(text, STATUS_TEXT[status] ?? STATUS_TEXT.connecting);
  }
  function renderUpdatedLabels() {
    const { updatedAt, sourceUpdatedAt, fromCache } = store.state;
    if (!updatedAt) {
      setText($("#statusUpdated"), "\u0622\u062E\u0631\u06CC\u0646 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC: \u2014");
      setText($("#heroUpdated"), "\u0622\u062E\u0631\u06CC\u0646 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC: \u2014");
      setText($("#footerUpdated"), "\u2014");
      return;
    }
    const stamp = sourceUpdatedAt ?? updatedAt;
    const time = formatTime(stamp);
    const relative = formatRelative(stamp);
    setText($("#statusUpdated"), `\u0622\u062E\u0631\u06CC\u0646 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC: ${time}${fromCache ? " \u2014 \u0627\u0632 \u062D\u0627\u0641\u0638\u0647 \u0645\u0648\u0642\u062A" : ""}`);
    setText($("#heroUpdated"), `\u0622\u062E\u0631\u06CC\u0646 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC: ${time} (${relative})`);
    setText($("#footerUpdated"), `${time} \u2014 ${relative}`);
  }
  function renderError(error) {
    const alert = $("#errorAlert");
    const textEl = $("#errorText");
    const subEl = $("#errorSub");
    if (!alert) return;
    if (!error) {
      alert.hidden = true;
      return;
    }
    alert.hidden = false;
    setText(textEl, "\u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0642\u06CC\u0645\u062A\u200C\u0647\u0627 \u0628\u0627 \u0645\u0634\u06A9\u0644 \u0645\u0648\u0627\u062C\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0627\u062A\u0635\u0627\u0644 \u0645\u062C\u062F\u062F\u0627\u064B \u0628\u0631\u0631\u0633\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F.");
    const { updatedAt } = store.state;
    if (updatedAt) {
      subEl.hidden = false;
      setText(subEl, `\u0622\u062E\u0631\u06CC\u0646 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0645\u0648\u0641\u0642: ${formatTime(updatedAt)} \u2014 \u0646\u0645\u0627\u06CC\u0634 \u0622\u062E\u0631\u06CC\u0646 \u062F\u0627\u062F\u0647 \u0645\u0639\u062A\u0628\u0631`);
    } else {
      subEl.hidden = true;
    }
    console.warn("[\u0635\u0631\u0627\u0641\u06CC \u06A9\u0627\u0648\u0647] \u062E\u0637\u0627\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u062F\u0627\u062F\u0647:", error?.message ?? error);
  }
  function initStatusUI() {
    renderStatus();
    on("status", ({ status, error }) => {
      renderStatus();
      renderError(status === "offline" ? error : null);
    });
    setInterval(renderUpdatedLabels, 3e4);
  }
  function initRefreshLoop() {
    const btn = $("#refreshBtn");
    let timer = null;
    let failures = 0;
    let lastRequestAt = 0;
    let running = false;
    const delay = () => Math.min(
      CONFIG.retryBaseMs * 2 ** Math.min(failures, 2),
      CONFIG.retryMaxMs
    );
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(refresh, failures === 0 ? CONFIG.refreshMs : delay());
    }
    function respectMinInterval() {
      const wait = CONFIG.minIntervalMs - (Date.now() - lastRequestAt);
      return wait > 0 ? new Promise((r) => setTimeout(r, wait)) : Promise.resolve();
    }
    async function refresh({ force = false } = {}) {
      if (running) return;
      running = true;
      if (btn) {
        btn.classList.add("is-loading");
        btn.disabled = true;
      }
      setStatus("connecting");
      try {
        await respectMinInterval();
        lastRequestAt = Date.now();
        const payload = await fetchMarket({ force });
        const total = payload.gold.length + payload.coins.length + payload.fiats.length;
        if (!total) throw new Error("\u0647\u06CC\u0686 \u062F\u0627\u062F\u0647\u200C\u0627\u06CC \u0627\u0632 \u0645\u0646\u0627\u0628\u0639 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F");
        failures = 0;
        setData(payload, { at: Date.now(), fromCache: false });
        setStatus("online");
        renderUpdatedLabels();
      } catch (error) {
        failures += 1;
        setStatus("offline", error);
      } finally {
        running = false;
        if (btn) {
          btn.classList.remove("is-loading");
          btn.disabled = false;
        }
        schedule();
      }
    }
    btn?.addEventListener("click", () => {
      invalidateCache();
      failures = 0;
      refresh({ force: true });
    });
    $("#errorRetry")?.addEventListener("click", () => {
      invalidateCache();
      failures = 0;
      refresh({ force: true });
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        const stale = Date.now() - lastRequestAt > CONFIG.refreshMs;
        if (stale) refresh();
        else schedule();
      } else {
        clearTimeout(timer);
      }
    });
    window.addEventListener("offline", () => clearTimeout(timer));
    window.addEventListener("online", () => {
      invalidateCache();
      refresh({ force: true });
    });
    return { refresh, schedule };
  }
  function boot() {
    window.__kavehBooted = true;
    setText($("#year"), new Intl.NumberFormat("fa-IR", { useGrouping: false }).format((/* @__PURE__ */ new Date()).getFullYear()));
    initThemeAndUnit();
    initNav();
    initStatusUI();
    const loop = initRefreshLoop();
    initMarketSections();
    initCalculator();
    initSearch();
    const snapshot = loadSnapshot();
    if (snapshot) {
      setData(snapshot.data, { at: snapshot.at, fromCache: true });
      renderUpdatedLabels();
      setStatus("connecting");
    }
    loop.refresh({ force: true });
    on("data", () => {
      renderUpdatedLabels();
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  window.kaveh = { store, emit, config: CONFIG };
})();
