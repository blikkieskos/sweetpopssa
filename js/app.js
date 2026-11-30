/* =====================================================================
   Sweet Pops SA — site behaviour
   Plain JavaScript, no libraries, no build step.
   Settings, prices and flavours live in js/config.js.
   ===================================================================== */
(() => {
  "use strict";

  const CFG = window.SWEETPOPS || {};
  const BIZ = CFG.business || {};
  const ORDERING = CFG.ordering || {};
  // The treat list: starts as config.js, replaced by the admin page's data/catalog.json once it loads
  const PRODUCTS = Array.isArray(CFG.products) ? CFG.products.slice() : [];
  let CATEGORIES = Array.isArray(CFG.categories) ? CFG.categories : [];
  const CURRENCY = CFG.currency || "R";
  const NAME = BIZ.name || "Sweet Pops SA";
  const WA = String(BIZ.whatsapp || "").replace(/\D/g, "");
  const EMAIL = String(BIZ.email || "").trim();
  const byId = new Map(PRODUCTS.map(p => [p.id, p]));

  const TINTS = {
    "oreo-dark": "#FCE3EC", "oreo-white": "#FFF1CF", "oreo-pink": "#FDE0EC",
    "bark-classic": "#F7E8DA", "bark-nut": "#FFF0D3", "bark-fruit": "#FCE3E6",
    "minibars": "#FFF1CF",
    "pop-flower": "#E2F0FB", "pop-heart": "#E2F0FB", "pop-monster": "#E2F0FB",
    "pop-choc": "#FCE3EC", "oreo-holly": "#E5F5E7", "pretzel": "#FFF0D3",
    "reindeer": "#FDE6E6", "nutbar": "#FCE3EC", "giftbox": "#F6EADB", "happybox": "#FFF1CF"
  };

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3z"/><path d="M8 11h8M8 14h5"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    insta: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1.1" class="fill"/></svg>',
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2.2 4.4 5 4.7"/></svg>',
    box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM3 7h18v3H3zM12 7v14M12 7c-1.6-2.8-5.2-3.2-5.2-1.2S10.4 7 12 7zm0 0c1.6-2.8 5.2-3.2 5.2-1.2S13.6 7 12 7z"/></svg>'
  };

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const hasPrice = p => typeof p.price === "number" && isFinite(p.price) && p.price > 0;
  // Stock from the admin page: inStock false or qty 0 = out of stock; qty null = not counted
  const isOut = p => p.inStock === false || p.qty === 0;
  const counted = p => typeof p.qty === "number";
  const maxQty = p => (counted(p) ? Math.min(p.qty, 999) : 999);
  const LOW_STOCK = 5;
  const money = n => CURRENCY + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const tint = p => TINTS[p.art] || "#FFF2F7";
  const artSVG = name => `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><use href="#art-${esc(name)}"></use></svg>`;
  // A real photo when one is set in config.js, otherwise the drawing
  const PV = CFG.photoVersion ? "?v=" + encodeURIComponent(CFG.photoVersion) : "";
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const DATA_BASE = (CFG.stock && CFG.stock.base) || "";
  // Photos uploaded on the admin page live on GitHub Pages; the rest ship with the site
  const photoUrl = path => (!LOCAL && DATA_BASE && /^images\/uploads\//.test(path) ? DATA_BASE + path : path) + PV;
  const media = (p, alt) => p.photo
    ? `<img src="${esc(photoUrl(p.photo))}" alt="${alt ? esc(p.name) : ""}" loading="lazy" decoding="async">`
    : artSVG(p.art || "pop-choc");
  const plural = (n, one, many) => (n === 1 ? one : many);

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable — fine */ }
    }
  };
  const KEY_BOX = "sweetpops.box.v1";
  const KEY_FORM = "sweetpops.form.v1";

  /* ---------- box state ---------- */
  // Unknown treats are kept until the treat list has loaded (they may be new ones)
  let box = cleanBox(store.get(KEY_BOX, {}), true);
  let filter = "all";
  let shownSlots = 0;
  let lastMessage = "";

  function cleanBox(raw, keepUnknown) {
    const out = {};
    if (raw && typeof raw === "object") {
      for (const [id, q] of Object.entries(raw)) {
        const n = Math.floor(Number(q));
        if ((keepUnknown || byId.has(id)) && n > 0) out[id] = clamp(n, 1, 999);
      }
    }
    return out;
  }
  const count = () => Object.values(box).reduce((a, b) => a + b, 0);
  const lines = () => PRODUCTS.filter(p => box[p.id] && !isOut(p)).map(p => ({ p, qty: box[p.id] }));

  /* ---------- treats, stock & prices from the admin page ---------- */
  // data/catalog.json (the whole treat list) wins; before Mom's first save there is only
  // data/stock.json (stock & prices for the config.js treats). Each read waits at most 2.5 s;
  // if nothing can be read the site simply uses js/config.js.
  function fetchJSON(path, url) {
    // Local preview (python http.server) reads the copy in this folder
    if (path && LOCAL) url = path;
    if (!url || !window.fetch) return Promise.resolve(null);
    const ctl = window.AbortController ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 2500);
    const done = v => { clearTimeout(timer); return v; };
    return fetch(url + (url.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now(), { cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(r => (r.ok ? r.json() : null))
      .then(done, () => done(null));
  }
  function loadStock() {
    const S = CFG.stock || {};
    const catalogUrl = S.base && S.catalogPath ? S.base + S.catalogPath : "";
    return fetchJSON(S.catalogPath, catalogUrl).then(cat => {
      if (applyCatalog(cat)) return true;
      return fetchJSON(S.path, S.url).then(applyStock);
    });
  }

  // Only well-formed treats get through (the file is edited by the admin page)
  function cleanProduct(o) {
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !/^[a-z0-9-]{1,60}$/.test(o.id)) return null;
    if (typeof o.name !== "string" || !o.name.trim()) return null;
    const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const p = {
      id: o.id, name: str(o.name, 80), category: str(o.category, 40), badge: str(o.badge, 24),
      description: str(o.description, 600), unit: str(o.unit, 24), art: str(o.art, 30),
      includes: Array.isArray(o.includes) ? o.includes.filter(i => typeof i === "string" && i.trim()).slice(0, 20).map(i => i.trim().slice(0, 80)) : [],
      price: typeof o.price === "number" && isFinite(o.price) && o.price > 0 && o.price < 100000 ? Math.round(o.price * 100) / 100 : null,
      inStock: o.inStock !== false,
      qty: Number.isInteger(o.qty) && o.qty >= 0 && o.qty < 100000 ? o.qty : null,
      hidden: o.hidden === true
    };
    if (typeof o.photo === "string" && /^images\/[\w\/.-]+\.(jpe?g|png|webp)$/i.test(o.photo) && o.photo.indexOf("..") < 0) p.photo = o.photo;
    return p;
  }
  function applyCatalog(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.products)) return false;
    const list = data.products.map(cleanProduct).filter(p => p && !p.hidden);  // may be empty: everything hidden
    PRODUCTS.length = 0;
    byId.clear();
    list.forEach(p => { if (!byId.has(p.id)) { PRODUCTS.push(p); byId.set(p.id, p); } });
    const cats = Array.isArray(data.categories)
      ? data.categories.filter(c => c && typeof c.id === "string" && typeof c.label === "string" && c.id !== "all")
      : [];
    if (cats.length) {
      const all = (CFG.categories || []).find(c => c.id === "all") || { id: "all", label: "All treats" };
      CATEGORIES = [all].concat(cats.map(c => ({ id: c.id.slice(0, 40), label: c.label.slice(0, 40) })));
    }
    return true;
  }
  function applyStock(data) {
    const items = data && typeof data === "object" ? data.items : null;
    if (!items || typeof items !== "object") return false;
    Object.keys(items).forEach(id => {
      const p = byId.get(id), s = items[id];
      if (!p || !s || typeof s !== "object") return;
      if (typeof s.inStock === "boolean") p.inStock = s.inStock;
      if (s.price === null) p.price = null;
      else if (typeof s.price === "number" && isFinite(s.price) && s.price > 0 && s.price < 100000) p.price = Math.round(s.price * 100) / 100;
      if (s.qty === null) p.qty = null;
      else if (Number.isInteger(s.qty) && s.qty >= 0 && s.qty < 100000) p.qty = s.qty;
    });
    return true;
  }
  // The customer's saved box is matched to today's stock: sold-out treats are
  // taken out and quantities are cut down to what's left.
  function fitBoxToStock() {
    const gone = [], cut = [];
    PRODUCTS.forEach(p => {
      if (!box[p.id]) return;
      if (isOut(p)) { delete box[p.id]; gone.push(p); }
      else if (box[p.id] > maxQty(p)) { box[p.id] = maxQty(p); cut.push(p); }
    });
    if (!gone.length && !cut.length) return;
    store.set(KEY_BOX, box);
    if (gone.length && cut.length) toast("Some treats sold out or are running low, so your box was updated");
    else if (gone.length) toast(gone.length === 1
      ? `${gone[0].name} is out of stock, so it was taken out of your box`
      : `${gone.length} treats are out of stock, so they were taken out of your box`);
    else toast(cut.length === 1
      ? `Only ${cut[0].qty} ${cut[0].name} left, so your box was updated`
      : "Some treats are running low, so your box was updated");
  }
  function totals() {
    let total = 0, unpriced = 0;
    lines().forEach(({ p, qty }) => { if (hasPrice(p)) total += p.price * qty; else unpriced++; });
    return { total, unpriced, flavours: lines().length };
  }

  function setQty(id, qty, scope) {
    const p = byId.get(id);
    if (!p) return;
    const before = box[id] || 0;
    qty = clamp(Math.floor(Number(qty) || 0), 0, 999);
    if (isOut(p) && qty > before) {
      toast(`Sorry, ${p.name} is out of stock right now`);
      keepFocus(() => refreshControls(id));
      return;
    }
    const capped = qty > maxQty(p) && qty > before;
    if (capped) qty = Math.max(before, maxQty(p));
    if (qty > 0) box[id] = qty; else delete box[id];
    store.set(KEY_BOX, box);
    keepFocus(() => { refreshControls(id); renderBox(); });
    if (capped) toast(`Sorry, there ${p.qty === 1 ? "is" : "are"} only ${p.qty} ${p.name} left`);
    else if (scope === "card") {
      if (qty > before) { toast(`${before ? "Another" : "Added"} ${p.name} ${before ? "added" : "to your box"}`, true); bump(); }
      else if (qty === 0 && before) toast(`Removed ${p.name}`);
    }
    if (qty !== before) hideDone();
  }

  // Re-focus the equivalent control after a re-render (keyboard friendly).
  function keepFocus(fn) {
    const a = document.activeElement;
    const key = a && a.dataset && a.dataset.act ? { act: a.dataset.act, id: a.dataset.id, scope: a.dataset.scope } : null;
    fn();
    if (!key) return;
    const sel = `[data-scope="${key.scope}"][data-id="${key.id}"]`;
    const el = $(`${sel}[data-act="${key.act}"]`) || $(`${sel}[data-act="inc"]`) || (key.scope === "line" ? $("#box-list [data-act]") || $("#box-empty a") : null);
    if (el) el.focus({ preventScroll: true });
  }

  /* ---------- flavour cards ---------- */
  function priceHTML(p) {
    if (!hasPrice(p)) return `<span class="price ask">Price on request</span>`;
    return `<span class="price">${money(p.price)}${p.unit ? `<small>${esc(p.unit)}</small>` : ""}</span>`;
  }
  function stepperHTML(p, scope) {
    const q = box[p.id] || 0;
    const n = esc(p.name);
    return `<div class="stepper" role="group" aria-label="${n} quantity">
      <button type="button" data-act="dec" data-id="${esc(p.id)}" data-scope="${scope}" aria-label="One less ${n}">${ICONS.minus}</button>
      <input type="number" inputmode="numeric" min="0" max="${maxQty(p)}" value="${q}" data-act="qty" data-id="${esc(p.id)}" data-scope="${scope}" aria-label="How many ${n}">
      <button type="button" data-act="inc" data-id="${esc(p.id)}" data-scope="${scope}" aria-label="One more ${n}">${ICONS.plus}</button>
    </div>`;
  }
  function controlsHTML(p) {
    if (isOut(p)) return `<span class="out-note">Out of stock<small>Back soon</small></span>`;
    if (box[p.id]) return stepperHTML(p, "card");
    return `<button type="button" class="btn btn-sm" data-act="inc" data-id="${esc(p.id)}" data-scope="card">${ICONS.plus}<span>Add to box</span></button>`;
  }
  function cardHTML(p) {
    const badgeClass = /new/i.test(p.badge) ? " badge-new" : /christmas/i.test(p.badge) ? " badge-xmas" : /mix/i.test(p.badge) ? " badge-blue" : "";
    const badge = p.badge ? `<span class="badge${badgeClass}">${esc(p.badge)}</span>` : "";
    const includes = Array.isArray(p.includes) && p.includes.length
      ? `<p class="includes-title">Includes:</p><ul class="includes">${p.includes.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`
      : "";
    const out = isOut(p) ? `<span class="out-tag">Out of stock</span>`
      : counted(p) && p.qty <= LOW_STOCK ? `<span class="out-tag low-tag">Only ${p.qty} left</span>` : "";
    return `<article class="card reveal${isOut(p) ? " is-out" : ""}" data-cat="${esc(p.category)}" data-id="${esc(p.id)}">
      <div class="card-art${p.photo ? " has-photo" : ""}" style="--tint:${tint(p)}">${media(p, true)}${badge}${out}</div>
      <div class="card-body"><h3>${esc(p.name)}</h3><p>${esc(p.description)}</p>${includes}</div>
      <div class="card-foot">${priceHTML(p)}<div class="ctl" data-ctl="${esc(p.id)}">${controlsHTML(p)}</div></div>
    </article>`;
  }
  function renderCards() {
    $("#flavour-grid").innerHTML = PRODUCTS.map(cardHTML).join("") ||
      `<p class="grid-empty">New treats are on their way. Message us on WhatsApp to hear what's available!</p>`;
    $$("#flavour-grid .card").forEach(card => { card.hidden = filter !== "all" && card.dataset.cat !== filter; });
  }
  function refreshControls(id) {
    const p = byId.get(id);
    const slot = $(`[data-ctl="${id}"]`);
    if (p && slot) slot.innerHTML = controlsHTML(p);
  }

  function renderFilters() {
    const cats = CATEGORIES.filter(c => c.id === "all" || PRODUCTS.some(p => p.category === c.id));
    if (!cats.some(c => c.id === filter)) filter = "all";
    const wrap = $("#filters");
    wrap.hidden = cats.length < 3;
    wrap.innerHTML = cats.map(c => `<button type="button" class="chip" data-filter="${esc(c.id)}" aria-pressed="${c.id === filter}">${esc(c.label)}</button>`).join("");
  }
  $("#filters").addEventListener("click", e => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    filter = b.dataset.filter;
    $$("#filters .chip").forEach(c => c.setAttribute("aria-pressed", String(c === b)));
    $$("#flavour-grid .card").forEach(card => { card.hidden = filter !== "all" && card.dataset.cat !== filter; });
  });

  /* ---------- treat box ---------- */
  function renderBox() {
    const n = count();
    $$("[data-count]").forEach(el => { el.textContent = n; });
    $$("[data-count-word]").forEach(el => { el.textContent = plural(n, "treat", "treats"); });

    // Box picture: one little treat per item, up to 24 spaces.
    const MAX = 24;
    const units = [];
    lines().forEach(({ p, qty }) => { for (let i = 0; i < qty && units.length < MAX; i++) units.push(p); });
    const overflow = n > MAX ? n - (MAX - 1) : 0;
    const shown = overflow ? units.slice(0, MAX - 1) : units;
    let html = shown.map((p, i) => `<div class="slot filled${i >= shownSlots ? " new" : ""}${p.photo ? " has-photo" : ""}" style="--tint:${tint(p)}" title="${esc(p.name)}">${media(p)}</div>`).join("");
    if (overflow) html += `<div class="slot more">+${overflow}</div>`;
    const used = shown.length + (overflow ? 1 : 0);
    const totalSlots = Math.max(12, Math.ceil(used / 6) * 6);
    for (let i = used; i < totalSlots; i++) html += `<div class="slot"></div>`;
    $("#box-tray").innerHTML = html;
    shownSlots = shown.length;

    // List of what's in the box
    $("#box-list").innerHTML = lines().map(({ p, qty }) => {
      const sub = hasPrice(p)
        ? `${money(p.price)}${p.unit ? " " + esc(p.unit) : ""} · ${money(p.price * qty)}`
        : "Price on request";
      return `<li class="box-line">
        <span class="thumb${p.photo ? " has-photo" : ""}" style="--tint:${tint(p)}">${media(p)}</span>
        <span class="line-name">${esc(p.name)}<small>${sub}</small></span>
        ${stepperHTML(p, "line")}
        <button type="button" class="remove" data-act="remove" data-id="${esc(p.id)}" data-scope="line" aria-label="Remove ${esc(p.name)} from your box">${ICONS.close}</button>
      </li>`;
    }).join("");

    const t = totals();
    let summary = "";
    if (n) {
      summary += `<span><span class="big">${n}</span> ${plural(n, "treat", "treats")} · ${t.flavours} ${plural(t.flavours, "flavour", "flavours")}</span>`;
      if (t.total > 0) summary += `<span class="total"><small>${t.unpriced ? "Priced items" : "Estimated total"}</small>${money(t.total)}</span>`;
      const note = t.total <= 0
        ? "We'll send you the price for your box when we confirm your order."
        : t.unpriced
          ? "Some treats are priced on request — we'll confirm your final total."
          : "We'll confirm your final total when we reply.";
      summary += `<span class="note">${note}</span>`;
    }
    $("#box-summary").innerHTML = summary;

    $("#box-empty").hidden = n > 0;
    $("#box-list").hidden = n === 0;
    $("#clear-box").hidden = n === 0;
    updateMobileBar();
  }

  function bump() {
    const b = $("#box-btn");
    b.classList.remove("bump");
    void b.offsetWidth;
    b.classList.add("bump");
  }

  /* ---------- clicks & typing on any quantity control ---------- */
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-act]");
    if (!el || el.tagName === "INPUT") return;
    const { act, id, scope } = el.dataset;
    if (act === "inc") setQty(id, (box[id] || 0) + 1, scope);
    else if (act === "dec") setQty(id, (box[id] || 0) - 1, scope);
    else if (act === "remove") setQty(id, 0, scope);
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.matches && el.matches('input[data-act="qty"]')) setQty(el.dataset.id, parseInt(el.value, 10) || 0, el.dataset.scope);
  });
  document.addEventListener("keydown", e => {
    const el = e.target;
    if (e.key === "Enter" && el.matches && el.matches('input[data-act="qty"]')) { e.preventDefault(); el.blur(); }
  });

  $("#clear-box").addEventListener("click", () => {
    if (!count()) return;
    if (!window.confirm("Empty your treat box?")) return;
    box = {};
    store.set(KEY_BOX, box);
    PRODUCTS.forEach(p => refreshControls(p.id));
    renderBox();
    hideDone();
  });

  /* ---------- order form ---------- */
  const form = $("#order-form");
  const fields = { name: $("#f-name"), phone: $("#f-phone"), date: $("#f-date"), address: $("#f-address"), notes: $("#f-notes") };

  function setupForm() {
    // Earliest date = today (local time)
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    fields.date.min = today;

    if (ORDERING.delivery === false) $("#method-field").hidden = true;

    // Restore what the customer typed last time (this browser only)
    const saved = store.get(KEY_FORM, {});
    ["name", "phone", "address", "notes"].forEach(k => { if (typeof saved[k] === "string") fields[k].value = saved[k]; });
    if (typeof saved.date === "string" && saved.date >= today) fields.date.value = saved.date;
    if (saved.method === "Delivery" && ORDERING.delivery !== false) form.querySelector('input[value="Delivery"]').checked = true;
    syncMethod();

    form.addEventListener("input", () => {
      store.set(KEY_FORM, { ...readForm() });
      const err = $("#form-error");
      if (err.textContent) validate(readForm(), true);
    });
    form.addEventListener("change", e => { if (e.target.name === "method") syncMethod(); });

    // Buttons depend on which contact details are set in config.js
    if (!WA) {
      $("#send-label").textContent = "Copy my order";
      $("#send-btn").classList.remove("btn-wa");
      $("#send-btn svg").remove();
      $("#copy-btn").hidden = true;
    }
    if (EMAIL) $("#email-btn").hidden = false;
    if (ORDERING.note) $("#order-fine").textContent = ORDERING.note + " " + $("#order-fine").textContent;

    form.addEventListener("submit", e => {
      e.preventDefault();
      const data = readForm();
      if (!validate(data)) return;
      const msg = buildMessage(data);
      lastMessage = msg;
      if (WA) {
        const url = `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;
        window.open(url, "_blank", "noopener");
        showDone("whatsapp", url);
      } else {
        copyText(msg).then(ok => showDone(ok ? "copied" : "copy-failed"));
      }
    });

    $("#copy-btn").addEventListener("click", () => {
      const data = readForm();
      if (!validate(data)) return;
      lastMessage = buildMessage(data);
      copyText(lastMessage).then(ok => toast(ok ? "Order copied — paste it into a message to us" : "Couldn't copy automatically, sorry"));
    });

    $("#email-btn").addEventListener("click", () => {
      const data = readForm();
      if (!validate(data)) return;
      const msg = buildMessage(data);
      const subject = `Treat box order – ${data.name}`;
      window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg)}`;
      showDone("email");
    });

    $("#done-edit").addEventListener("click", hideDone);
    $("#done-new").addEventListener("click", () => {
      box = {};
      store.set(KEY_BOX, box);
      fields.date.value = "";
      fields.notes.value = "";
      store.set(KEY_FORM, readForm());
      PRODUCTS.forEach(p => refreshControls(p.id));
      renderBox();
      hideDone();
      document.getElementById("flavours").scrollIntoView({ behavior: "smooth" });
    });
  }

  function syncMethod() {
    const delivery = form.querySelector('input[name="method"]:checked').value === "Delivery";
    $("#address-field").hidden = !delivery;
  }

  function readForm() {
    const methodEl = form.querySelector('input[name="method"]:checked');
    return {
      name: fields.name.value.trim(),
      phone: fields.phone.value.trim(),
      date: fields.date.value,
      method: ORDERING.delivery === false ? "Collection" : (methodEl ? methodEl.value : "Collection"),
      address: fields.address.value.trim(),
      notes: fields.notes.value.trim()
    };
  }

  function validate(d, quiet) {
    const problems = [];
    const mark = (el, bad) => el.setAttribute("aria-invalid", bad ? "true" : "false");
    const phoneDigits = d.phone.replace(/\D/g, "");
    mark(fields.name, !d.name);
    mark(fields.phone, phoneDigits.length < 9);
    mark(fields.address, d.method === "Delivery" && !d.address);
    if (!count()) problems.push("Your box is empty — add some treats first.");
    if (!d.name) problems.push("Please add your name.");
    if (phoneDigits.length < 9) problems.push("Please add a cell number we can reach you on.");
    if (d.method === "Delivery" && !d.address) problems.push("Please add your delivery address or area.");
    $("#form-error").textContent = problems[0] || "";
    if (problems.length && !quiet) {
      const first = $('#order-form [aria-invalid="true"]');
      if (!count()) document.getElementById("box").scrollIntoView({ behavior: "smooth" });
      else if (first) first.focus();
    }
    return problems.length === 0;
  }

  function prettyDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T12:00:00");
    if (isNaN(d)) return iso;
    return d.toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  }

  function buildMessage(d) {
    const out = [];
    out.push(`Hi ${NAME}! 🍭 I'd like to order a treat box:`);
    out.push("");
    lines().forEach(({ p, qty }) => {
      out.push(`• ${qty} × ${p.name}${hasPrice(p) ? ` (${money(p.price * qty)})` : ""}`);
    });
    out.push("");
    out.push(`Total treats: ${count()}`);
    const t = totals();
    if (t.total > 0) out.push(t.unpriced ? `Priced items: ${money(t.total)} (+ items priced on request)` : `Estimated total: ${money(t.total)}`);
    out.push("");
    out.push(`Name: ${d.name}`);
    out.push(`Cell: ${d.phone}`);
    if (d.date) out.push(`Needed by: ${prettyDate(d.date)}`);
    out.push(d.method === "Delivery" ? `Delivery to: ${d.address}` : "Collection");
    if (d.notes) out.push(`Notes: ${d.notes}`);
    return out.join("\n");
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function showDone(kind, url) {
    const texts = {
      whatsapp: ["Almost done!", "WhatsApp has opened with your order filled in — just press send there. We'll reply to confirm everything."],
      email: ["Almost done!", "Your email app has opened with your order filled in — just press send. We'll reply to confirm everything."],
      copied: ["Order copied!", "Your order is copied. Paste it into a WhatsApp or SMS to us and we'll confirm everything."],
      "copy-failed": ["Here's your order", ""]
    };
    const [title, text] = texts[kind] || texts.copied;
    $("#done-title").textContent = title;
    const p = $("#done-text");
    if (kind === "copy-failed") {
      p.innerHTML = `Copy the text below and send it to us:<textarea class="input" rows="8" readonly style="margin-top:12px">${esc(lastMessage)}</textarea>`;
    } else {
      p.textContent = text;
    }
    const again = $("#done-again");
    again.hidden = kind !== "whatsapp";
    if (url) again.href = url;
    $("#order-fields").hidden = true;
    $("#order-done").hidden = false;
  }
  function hideDone() {
    $("#order-fields").hidden = false;
    $("#order-done").hidden = true;
  }

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(text, withLink) {
    const t = $("#toast");
    t.innerHTML = `<span>${esc(text)}</span>${withLink ? '<a href="#box">View box</a>' : ""}`;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  $("#toast").addEventListener("click", e => { if (e.target.closest("a")) $("#toast").classList.remove("show"); });

  /* ---------- mobile "review your box" bar ---------- */
  let boxInView = false;
  function updateMobileBar() {
    const bar = $("#mobile-bar");
    const show = count() > 0 && !boxInView;
    bar.classList.toggle("show", show);
    bar.setAttribute("aria-hidden", String(!show));
    bar.tabIndex = show ? 0 : -1;
  }

  /* ---------- content from config ---------- */
  function renderHeroTreats() {
    const arts = ["pop-flower", "oreo-holly", "giftbox", "pop-monster", "pretzel"];
    $("#hero-treats").innerHTML = arts.map(a => `<span class="bubble">${artSVG(a)}</span>`).join("");
  }

  function renderAbout() {
    const paras = Array.isArray(CFG.about) ? CFG.about : [];
    $("#about-text").innerHTML = paras.map(t => `<p>${esc(t)}</p>`).join("");
  }

  function renderGallery() {
    const photos = (Array.isArray(CFG.gallery) ? CFG.gallery : []).filter(g => g && g.src);
    if (!photos.length) {
      $$("[data-gallery-link]").forEach(a => a.remove());
      return;
    }
    $("#gallery").hidden = false;
    $("#gallery-grid").innerHTML = photos.map(g =>
      `<figure class="reveal"><img src="${esc(g.src + PV)}" alt="${esc(g.caption || "Sweet Pops SA treats")}" loading="lazy">${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ""}</figure>`
    ).join("");
  }

  function localNumber(intl) {
    // 27821234567 -> 082 123 4567 (South African mobile numbers)
    if (/^27\d{9}$/.test(intl)) { const n = "0" + intl.slice(2); return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`; }
    return "+" + intl;
  }

  function renderContact() {
    const items = [];
    const waText = BIZ.showNumber === false ? "Chat to us on WhatsApp" : (BIZ.phoneDisplay || localNumber(WA));
    if (WA) items.push({ href: `https://wa.me/${WA}`, ic: ICONS.chat, title: "WhatsApp", text: waText, ext: true });
    if (EMAIL) items.push({ href: `mailto:${EMAIL}`, ic: ICONS.mail, title: "Email", text: EMAIL });
    if (BIZ.area) items.push({ ic: ICONS.pin, title: "Based in", text: BIZ.area });
    if (BIZ.instagram) items.push({ href: BIZ.instagram, ic: ICONS.insta, title: "Instagram", text: handle(BIZ.instagram), ext: true });
    if (BIZ.facebook) items.push({ href: BIZ.facebook, ic: ICONS.fb, title: "Facebook", text: handle(BIZ.facebook), ext: true });
    if (BIZ.tiktok) items.push({ href: BIZ.tiktok, ic: ICONS.tiktok, title: "TikTok", text: handle(BIZ.tiktok), ext: true });
    if (!items.length) items.push({ href: "#box", ic: ICONS.box, title: "Order online", text: "Build your treat box and send it to us." });

    $("#contact-grid").innerHTML = items.map(i => {
      const inner = `<span class="ic">${i.ic}</span><span><strong>${esc(i.title)}</strong><span>${esc(i.text)}</span></span>`;
      if (!i.href) return `<div class="contact-card reveal">${inner}</div>`;
      const ext = i.ext ? ' target="_blank" rel="noopener"' : "";
      return `<a class="contact-card reveal" href="${esc(i.href)}"${ext}>${inner}</a>`;
    }).join("");

    $("#year").textContent = new Date().getFullYear();
    if (BIZ.area) $("#footer-area").textContent = " · " + BIZ.area;
  }
  function handle(url) {
    const m = String(url).replace(/\/+$/, "").match(/([^/]+)$/);
    return m ? (m[1].startsWith("@") ? m[1] : "@" + m[1]) : url;
  }

  /* ---------- header: shadow, mobile menu, active link ---------- */
  function setupHeader() {
    const header = $("#header");
    const menuBtn = $("#menu-btn");
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const closeMenu = () => { header.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); menuBtn.setAttribute("aria-label", "Open menu"); };
    menuBtn.addEventListener("click", () => {
      const open = !header.classList.contains("open");
      header.classList.toggle("open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    $$("#main-nav a").forEach(a => a.addEventListener("click", closeMenu));
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
    document.addEventListener("click", e => { if (!header.contains(e.target)) closeMenu(); });

    if (!("IntersectionObserver" in window)) return;
    const links = new Map($$("#main-nav a[data-nav]").map(a => [a.dataset.nav, a]));
    const spy = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        links.forEach(a => a.classList.remove("active"));
        const id = en.target.id === "how" ? "box" : en.target.id;
        const link = links.get(id);
        if (link) link.classList.add("active");
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    ["top", "flavours", "box", "how", "gallery", "about", "contact"].forEach(id => { const s = document.getElementById(id); if (s) spy.observe(s); });

    const boxObs = new IntersectionObserver(entries => {
      boxInView = entries[0].isIntersecting;
      updateMobileBar();
    }, { rootMargin: "0px 0px -20% 0px" });
    boxObs.observe(document.getElementById("box"));
  }

  // Hero chips like "Candy Pops from R15" follow the current prices
  function renderFromPrices() {
    $$("[data-from]").forEach(el => {
      const prices = PRODUCTS.filter(p => p.category === el.dataset.from && hasPrice(p)).map(p => p.price);
      if (prices.length) el.textContent = `${el.dataset.label} from ${money(Math.min.apply(null, prices))}`;
    });
  }

  function setupReveal(els) {
    if (!("IntersectionObserver" in window)) { els.forEach(el => el.classList.add("in")); return; }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(el => io.observe(el));
  }

  /* ---------- go ---------- */
  renderHeroTreats();
  renderFilters();
  renderAbout();
  renderGallery();
  renderContact();
  renderBox();
  setupForm();
  setupHeader();
  setupReveal($$(".reveal"));

  // The treat cards wait (briefly) for today's stock & prices from the admin page
  loadStock().then(() => {
    box = cleanBox(box);          // now that the treat list is known, forget treats that no longer exist
    store.set(KEY_BOX, box);
    fitBoxToStock();
    renderFilters();
    renderCards();
    renderFromPrices();
    renderBox();
    setupReveal($$("#flavour-grid .reveal"));
  });

  if (!WA && !EMAIL) console.warn("Sweet Pops SA: no WhatsApp number or email set in js/config.js — customers can only copy their order.");
})();
