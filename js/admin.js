/* =====================================================================
   Sweet Pops SA — admin page: treats, photos, stock & prices
   ---------------------------------------------------------------------
   Mom manages the whole treat list here: add, edit, hide or delete treats,
   upload photos, set prices, quantities and In stock / Out of stock.
   "Save changes" writes data/catalog.json (and any new photos into
   images/uploads/) to the website's GitHub repo through the GitHub API;
   GitHub Pages republishes it about a minute later and the website
   (js/app.js) reads it on every visit. Before the first save, the list
   starts from js/config.js plus data/stock.json.

   PASSWORD LOCK
   Saving needs a GitHub fine-grained token ("website key") with
   Contents: Read and write on the sweetpopssa repo only. The key is
   never stored in plain text in the repo: it is encrypted in the browser
   with the admin password (PBKDF2-SHA256 600k rounds -> AES-256-GCM) and
   the locked copy is saved as data/admin-key.json. Typing the password
   unlocks the key on this phone; it is only ever sent to api.github.com.
   ===================================================================== */
(() => {
  "use strict";

  const CFG = window.SWEETPOPS || {};
  const S = CFG.stock || {};
  const CURRENCY = CFG.currency || "R";
  const PV = CFG.photoVersion ? "?v=" + encodeURIComponent(CFG.photoVersion) : "";
  const BRANCH = S.branch || "main";
  const API_BASE = `https://api.github.com/repos/${S.repo}/contents/`;
  const DATA_BASE = S.base || "";
  const CATALOG_PATH = S.catalogPath || "data/catalog.json";
  const STOCK_PATH = S.path;
  const LOCK_PATH = S.lockPath || "data/admin-key.json";
  const LOCK_URL = S.lockUrl || "";
  const SESSION = "sweetpops.admin.session.v2";   // { t: key, s: lock stamp } on this phone after unlocking
  const OLD_KEY = "sweetpops.admin.key.v1";       // plain key from before the password lock
  const ITERATIONS = 600000;
  const MIN_PW = 8;
  const LOW = 5;
  const MAX_SIDE = 1200;                          // uploaded photos are scaled down to this
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  const TINTS = {
    "oreo-dark": "#FCE3EC", "oreo-white": "#FFF1CF", "oreo-pink": "#FDE0EC",
    "bark-classic": "#F7E8DA", "bark-nut": "#FFF0D3", "bark-fruit": "#FCE3E6", "minibars": "#FFF1CF",
    "pop-flower": "#E2F0FB", "pop-heart": "#E2F0FB", "pop-monster": "#E2F0FB",
    "pop-choc": "#FCE3EC", "oreo-holly": "#E5F5E7", "pretzel": "#FFF0D3",
    "reindeer": "#FDE6E6", "nutbar": "#FCE3EC", "giftbox": "#F6EADB", "happybox": "#FFF1CF"
  };

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const validPrice = n => typeof n === "number" && isFinite(n) && n > 0 && n < 100000;
  const validQty = n => Number.isInteger(n) && n >= 0 && n <= 9999;
  const money = n => CURRENCY + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const priceText = n => (validPrice(n) ? (Number.isInteger(n) ? String(n) : n.toFixed(2)) : "");
  const qtyText = n => (validQty(n) ? String(n) : "");
  const clone = o => JSON.parse(JSON.stringify(o));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const slugify = s => String(s).toLowerCase().replace(/&/g, " and ").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

  // UTF-8 text <-> base64 (the GitHub API sends and receives file content as base64)
  function toBase64(text) { return bytesToB64(new TextEncoder().encode(text)); }
  function fromBase64(b64) { return new TextDecoder().decode(b64ToBytes(b64)); }
  function bytesToB64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    const bin = atob(String(b64).replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  // "R 12,50" / "12.5" / "" -> 12.5 / null.  undefined = not a price.
  function parsePrice(text) {
    const t = String(text).replace(/r/ig, "").replace(/\s/g, "").replace(",", ".");
    if (t === "") return null;
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
    const n = Math.round(parseFloat(t) * 100) / 100;
    return n > 0 && n < 100000 ? n : undefined;
  }
  // "12" -> 12, "" -> null (not counting).  undefined = not a number.
  function parseQty(text) {
    const t = String(text).replace(/\s/g, "");
    if (t === "") return null;
    return /^\d{1,4}$/.test(t) ? parseInt(t, 10) : undefined;
  }

  /* ---------- storage on this phone ---------- */
  function stores() {
    const out = [];
    try { out.push(window.sessionStorage); } catch (e) { /* blocked */ }
    try { out.push(window.localStorage); } catch (e) { /* blocked */ }
    return out.filter(Boolean);
  }
  const session = {
    get() {
      for (const st of stores()) {
        try { const o = JSON.parse(st.getItem(SESSION) || "null"); if (o && o.t) return o; } catch (e) { /* ignore */ }
      }
      return null;
    },
    set(o, remember) {
      let ok = false;
      try { (remember ? localStorage : sessionStorage).setItem(SESSION, JSON.stringify(o)); ok = true; } catch (e) { /* storage blocked */ }
      try { (remember ? sessionStorage : localStorage).removeItem(SESSION); } catch (e) { /* ignore */ }
      return ok;
    },
    clear() { stores().forEach(st => { try { st.removeItem(SESSION); } catch (e) { /* ignore */ } }); }
  };
  const oldKey = {
    get() { try { return localStorage.getItem(OLD_KEY) || ""; } catch (e) { return ""; } },
    clear() { try { localStorage.removeItem(OLD_KEY); } catch (e) { /* ignore */ } }
  };

  /* ---------- password lock (Web Crypto) ---------- */
  async function deriveKey(password, salt, iterations) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function lockKey(websiteKey, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await deriveKey(password, salt, ITERATIONS);
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(websiteKey)));
    return {
      v: 1, kdf: "PBKDF2-SHA256", cipher: "AES-256-GCM", iterations: ITERATIONS,
      salt: bytesToB64(salt), iv: bytesToB64(iv), data: bytesToB64(data),
      updated: new Date().toISOString()
    };
  }
  // Throws if the password is wrong (AES-GCM refuses to decrypt)
  async function unlockKey(lockFile, password) {
    const k = await deriveKey(password, b64ToBytes(lockFile.salt), lockFile.iterations);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(lockFile.iv) }, k, b64ToBytes(lockFile.data));
    return new TextDecoder().decode(plain);
  }
  function validLock(o) {
    const ok = o && typeof o === "object" && o.v === 1 &&
      typeof o.salt === "string" && typeof o.iv === "string" && typeof o.data === "string" &&
      Number.isInteger(o.iterations) && o.iterations >= 100000 && o.iterations <= 5000000;
    return ok ? o : null;
  }

  /* ---------- the treat list (catalog) ---------- */
  // One treat, always with the same fields in the same order (so changes can be compared)
  function normProduct(o) {
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !/^[a-z0-9-]{1,60}$/.test(o.id)) return null;
    const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const name = str(o.name, 80);
    if (!name) return null;
    const photo = typeof o.photo === "string" && /^images\/[\w\/.-]+\.(jpe?g|png|webp)$/i.test(o.photo) && o.photo.indexOf("..") < 0 ? o.photo : "";
    const p = {
      id: o.id,
      name,
      category: str(o.category, 40) || "other",
      badge: str(o.badge, 24),
      description: str(o.description, 600),
      includes: Array.isArray(o.includes) ? o.includes.filter(i => typeof i === "string" && i.trim()).slice(0, 20).map(i => i.trim().slice(0, 80)) : [],
      unit: str(o.unit, 24),
      price: validPrice(o.price) ? Math.round(o.price * 100) / 100 : null,
      photo,
      art: str(o.art, 30),
      inStock: o.inStock !== false,
      qty: validQty(o.qty) ? o.qty : null,
      hidden: o.hidden === true
    };
    if (p.qty === 0) p.inStock = false;
    return p;
  }
  function catLabel(id) {
    const c = (CFG.categories || []).find(x => x.id === id);
    return c ? c.label : id;
  }
  function ensureCats(cat) {
    cat.products.forEach(p => {
      if (!cat.categories.some(c => c.id === p.category)) cat.categories.push({ id: p.category, label: catLabel(p.category) });
    });
    return cat;
  }
  function normCatalog(data) {
    const seen = new Set();
    const products = (data && Array.isArray(data.products) ? data.products : [])
      .map(normProduct).filter(p => p && !seen.has(p.id) && seen.add(p.id));
    const categories = (data && Array.isArray(data.categories) ? data.categories : [])
      .filter(c => c && typeof c.id === "string" && typeof c.label === "string" && c.id !== "all")
      .map(c => ({ id: c.id.slice(0, 40), label: c.label.trim().slice(0, 40) }));
    return ensureCats({ categories, products });
  }
  // Before the first save: the treats from js/config.js with the stock & prices from data/stock.json
  function fromConfig(stockData) {
    const items = (stockData && stockData.items) || {};
    const products = (CFG.products || []).map(p => {
      const s = items[p.id] || {};
      return normProduct(Object.assign({}, p, {
        inStock: typeof s.inStock === "boolean" ? s.inStock : true,
        price: s.price === null ? null : validPrice(s.price) ? s.price : p.price,
        qty: validQty(s.qty) ? s.qty : null
      }));
    }).filter(Boolean);
    const categories = (CFG.categories || []).filter(c => c.id !== "all").map(c => ({ id: c.id, label: c.label }));
    return ensureCats({ categories, products });
  }

  /* ---------- state ---------- */
  let token = "";       // the website key, after unlocking
  let lock = null;      // data/admin-key.json (locked key), null before first setup
  let saved = { categories: [], products: [] };    // what the website shows now
  let current = { categories: [], products: [] };  // what is on screen
  let catalogSha = null;   // version of data/catalog.json on GitHub (null = not created yet)
  let updatedAt = null;
  let busy = false;
  let setupMode = "first";   // first | change | replace | reset (forgot password)
  const pending = new Map();   // photo path -> base64 JPEG, not uploaded yet
  const previews = new Map();  // photo path -> data: URL, so new photos show before GitHub publishes them
  let editing = null;          // the treat open in the editor

  const find = id => current.products.find(p => p.id === id);
  const isOut = p => !p.inStock || p.qty === 0;

  function diff() {
    const before = new Map(saved.products.map(p => [p.id, p]));
    const now = new Map(current.products.map(p => [p.id, p]));
    const added = current.products.filter(p => !before.has(p.id));
    const removed = saved.products.filter(p => !now.has(p.id));
    const edited = current.products.filter(p => before.has(p.id) && JSON.stringify(p) !== JSON.stringify(before.get(p.id)));
    const order = list => list.filter(p => before.has(p.id) && now.has(p.id)).map(p => p.id).join(",");
    const moved = order(saved.products) !== order(current.products);
    let count = added.length + removed.length + edited.length + (moved ? 1 : 0);
    if (!count && JSON.stringify(saved.categories) !== JSON.stringify(current.categories)) count = 1;
    return { added, removed, edited, moved, count, before };
  }
  const rowChanged = (id, d) => d.added.some(p => p.id === id) || d.edited.some(p => p.id === id);

  /* ---------- GitHub ---------- */
  function gh(method, path, key, body) {
    const headers = { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    if (key) headers.Authorization = "Bearer " + key;
    if (body) headers["Content-Type"] = "application/json";
    const url = API_BASE + path + (method === "GET" ? "?ref=" + encodeURIComponent(BRANCH) : "");
    return fetch(url, { method, headers, cache: "no-store", body: body ? JSON.stringify(body) : undefined });
  }
  // Resolves { ok, status, data, sha }
  async function readFile(path, key) {
    const r = await gh("GET", path, key);
    if (r.status !== 200) return { ok: false, status: r.status };
    const j = await r.json();
    let data = null;
    try { data = JSON.parse(fromBase64(j.content)); } catch (e) { data = null; }
    return { ok: true, status: 200, data, sha: j.sha };
  }
  async function writeFile(path, key, obj, message, fileSha) {
    const body = v => Object.assign({ message, content: toBase64(JSON.stringify(obj, null, 2) + "\n"), branch: BRANCH }, v ? { sha: v } : {});
    let r = await gh("PUT", path, key, body(fileSha));
    if (r.status === 409 || r.status === 422) {
      // The file changed somewhere else since this page loaded: get its new version and try once more
      const res = await readFile(path, key);
      r = await gh("PUT", path, key, body(res.ok ? res.sha : null));
    }
    return r;
  }
  // The published copy of a file (no key needed; can be a minute behind)
  async function readPublished(path, url) {
    const r = await fetch((LOCAL ? path : url) + "?t=" + Date.now(), { cache: "no-store" });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("published " + r.status);
    return r.json();
  }
  // The locked key: straight from the repo when possible (always fresh), else the published copy
  async function readLock() {
    try {
      const res = await readFile(LOCK_PATH, "");
      if (res.ok) return validLock(res.data);
      if (res.status === 404) return null;
    } catch (e) { /* GitHub busy or offline: try the published copy */ }
    return validLock(await readPublished(LOCK_PATH, LOCK_URL));
  }

  function problemText(status, settingUp) {
    if (status === 401) return settingUp
      ? "GitHub didn't accept that key. Check that you copied all of it (it starts with github_pat_)."
      : "The website key has expired or was removed. Mike needs to make a new one and use \"Replace website key\".";
    if (status === 403 || status === 404) return "This website key isn't allowed to change the Sweet Pops website. It needs \"Contents: Read and write\" on the sweetpopssa repository.";
    if (status === 0) return "Couldn't reach the internet. Check your connection and try again.";
    return `Something went wrong talking to GitHub (error ${status}). Please try again in a minute.`;
  }

  /* ---------- screens ---------- */
  function showView(name) {
    $("#lock").hidden = name !== "lock";
    $("#setup").hidden = name !== "setup";
    $("#product").hidden = name !== "product";
    $("#editor").hidden = name !== "editor";
    $("#bar").hidden = name !== "editor";
  }
  function setStatus(text) { $("#status").textContent = text; }

  function showLock(msg) {
    showView("lock");
    setStatus("Locked");
    $("#lock-msg").textContent = msg || "";
    $("#lock-pw").value = "";
    setTimeout(() => $("#lock-pw").focus({ preventScroll: true }), 50);
  }

  function showSetup(mode, why) {
    setupMode = mode;
    const hasOldKey = mode === "first" && !!oldKey.get();
    const titles = { first: "Set up the admin page", change: "Change the admin password", replace: "Replace the website key", reset: "Forgot password?" };
    const reasons = {
      first: hasOldKey
        ? "This phone already has the website key. Choose an admin password to lock this page."
        : "One-time setup (Mike): paste the GitHub website key and choose an admin password. After this, the page only opens with the password.",
      change: "Choose a new admin password. Other phones will need the new password next time.",
      replace: "Paste the new GitHub website key and type the admin password (you can keep the same one).",
      reset: "No problem: paste the GitHub website key (Mike has it, or can make a new one) and choose a new password. Other phones will need the new password."
    };
    $("#setup-title").textContent = titles[mode];
    $("#setup-why").textContent = why || reasons[mode];
    $("#key-field").hidden = mode === "change" || hasOldKey;
    $("#setup-cancel").hidden = !token && !(mode === "reset" && lock);
    $("#setup-btn").textContent = mode === "change" ? "Change password" : mode === "reset" ? "Set new password" : "Save";
    $("#setup-msg").textContent = "";
    ["#key-input", "#pw1", "#pw2"].forEach(s => { $(s).value = ""; });
    showView("setup");
    setStatus(mode === "first" ? "Not set up yet" : mode === "reset" ? "Locked" : titles[mode]);
    setTimeout(() => ($("#key-field").hidden ? $("#pw1") : $("#key-input")).focus({ preventScroll: true }), 50);
  }

  async function openEditor() {
    showView("editor");
    setStatus("Loading your treats…");
    let cat = null;
    updatedAt = null;
    try {
      const res = await readFile(CATALOG_PATH, token);
      if (res.status === 401) { keyExpired(); return; }
      if (res.ok) {
        catalogSha = res.sha;
        if (res.data && Array.isArray(res.data.products)) cat = normCatalog(res.data);
        updatedAt = res.data && res.data.updated ? new Date(res.data.updated) : null;
      } else if (res.status === 404) {
        catalogSha = null;
      } else {
        toast(problemText(res.status), 7000);
        cat = await publishedFallback();
      }
      if (!cat) {
        // No treat list saved yet: start from config.js + the stock file
        const st = await readFile(STOCK_PATH, token);
        if (st.status === 401) { keyExpired(); return; }
        cat = fromConfig(st.ok ? st.data : null);
        updatedAt = st.ok && st.data && st.data.updated ? new Date(st.data.updated) : updatedAt;
      }
    } catch (e) {
      toast(problemText(0), 6000);
      cat = await publishedFallback();
    }
    saved = cat;
    current = clone(saved);
    pending.clear();
    render();
    showStatus();
  }
  async function publishedFallback() {
    const c = await readPublished(CATALOG_PATH, DATA_BASE + CATALOG_PATH).catch(() => null);
    if (c && Array.isArray(c.products)) return normCatalog(c);
    return fromConfig(await readPublished(STOCK_PATH, S.url).catch(() => null));
  }
  function keyExpired() {
    token = "";
    session.clear();
    showSetup("replace", problemText(401));
  }

  /* ---------- pictures ---------- */
  function photoSrc(path) {
    if (previews.has(path)) return previews.get(path);
    return (!LOCAL && DATA_BASE && /^images\/uploads\//.test(path) ? DATA_BASE + path : path) + PV;
  }
  function media(p) {
    if (p.photo) return `<img src="${esc(photoSrc(p.photo))}" alt="" loading="lazy" decoding="async">`;
    return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><use href="#art-${esc(p.art || "pop-choc")}"></use></svg>`;
  }

  // Phone photos are big: turn them into a ~1200px JPEG (about 100–300 KB)
  async function prepareImage(file) {
    if (!file || (file.type && !/^image\//.test(file.type))) throw new Error("not an image");
    let src = null, w = 0, h = 0, cleanup = () => {};
    try {
      src = await createImageBitmap(file, { imageOrientation: "from-image" });
      w = src.width; h = src.height;
      cleanup = () => { if (src.close) src.close(); };
    } catch (e) {
      const url = URL.createObjectURL(file);
      src = await new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = url; });
      w = src.naturalWidth; h = src.naturalHeight;
      cleanup = () => URL.revokeObjectURL(url);
    }
    if (!w || !h) { cleanup(); throw new Error("empty image"); }
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const cw = Math.round(w * scale), ch = Math.round(h * scale);
    const canvas = document.createElement("canvas");
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, cw, ch);
    cleanup();
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    return { dataUrl, b64, kb: Math.round(b64.length * 3 / 4 / 1024) };
  }

  /* ---------- the list ---------- */
  function rowHTML(p, d) {
    const n = esc(p.name);
    const id = esc(p.id);
    const classes = ["a-row", isOut(p) ? "is-out" : "", p.hidden ? "is-hidden" : "", rowChanged(p.id, d) ? "changed" : ""].filter(Boolean).join(" ");
    return `<div class="${classes}" data-id="${id}">
      <span class="a-pic" style="--tint:${TINTS[p.art] || "#FFF2F7"}">${media(p)}</span>
      <div class="a-info">
        <div class="a-name-line">
          <strong class="a-name">${n}</strong>
          <button type="button" class="a-edit-btn" data-edit="${id}" aria-label="Edit ${n}">✏️ Edit</button>
        </div>
        ${p.hidden ? `<span class="a-tag">Hidden from the website</span>` : ""}
        <div class="a-fields">
          <label class="a-price">
            <span class="cur">${esc(CURRENCY)}</span>
            <input class="input" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
              data-price="${id}" value="${priceText(p.price)}" placeholder="ask" aria-label="Price of ${n} in rand (empty = price on request)">
            ${p.unit ? `<span class="unit">${esc(p.unit)}</span>` : ""}
          </label>
          <label class="a-qty">
            <span class="q">Qty</span>
            <input class="input" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" maxlength="4"
              data-qty="${id}" value="${qtyText(p.qty)}" placeholder="–" aria-label="How many ${n} you have (empty = not counting)">
          </label>
        </div>
      </div>
      <button type="button" class="a-switch" role="switch" data-toggle="${id}" aria-checked="${p.inStock}" aria-label="${n} in stock">
        <span class="track"><span class="knob"></span></span>
        <span class="lbl">${p.inStock ? "In stock" : "Out of stock"}</span>
      </button>
    </div>`;
  }

  function groups() {
    const order = current.categories.map(c => c.id);
    current.products.forEach(p => { if (order.indexOf(p.category) < 0) order.push(p.category); });
    return order.map(id => ({
      id,
      label: (current.categories.find(c => c.id === id) || { label: catLabel(id) }).label,
      items: current.products.filter(p => p.category === id)
    })).filter(g => g.items.length);
  }

  function render() {
    const d = diff();
    $("#list").innerHTML = groups().map(g => {
      const label = esc(g.label);
      return `<section class="a-group" aria-label="${label}">
        <h2>${label} <small>${g.items.length} ${g.items.length === 1 ? "treat" : "treats"}</small></h2>
        <div class="a-rows">${g.items.map(p => rowHTML(p, d)).join("")}</div>
      </section>`;
    }).join("") || `<p class="a-empty">No treats yet. Tap <b>Add a new treat</b> to start.</p>`;
    refreshAll();
  }

  function refreshRow(id, d) {
    const row = $(`.a-row[data-id="${id}"]`);
    const p = find(id);
    if (!row || !p) return;
    row.classList.toggle("is-out", isOut(p));
    row.classList.toggle("changed", rowChanged(id, d));
    const sw = $(".a-switch", row);
    sw.setAttribute("aria-checked", String(p.inStock));
    $(".lbl", sw).textContent = p.inStock ? "In stock" : "Out of stock";
    $("[data-qty]", row).classList.toggle("low", typeof p.qty === "number" && p.qty > 0 && p.qty <= LOW);
  }
  function refreshAll() {
    const d = diff();
    current.products.forEach(p => refreshRow(p.id, d));
    const bad = $$("#list [data-price][aria-invalid='true'], #list [data-qty][aria-invalid='true']").length;
    $("#bar").classList.toggle("dirty", d.count > 0 || bad > 0);
    $("#changes").textContent = bad
      ? "Please fix the box in red"
      : d.count ? `${d.count} ${d.count === 1 ? "change" : "changes"} not saved yet` : "No changes yet";
    $("#save-btn").disabled = busy || d.count === 0 || bad > 0;
  }

  function showStatus() {
    const when = updatedAt && !isNaN(updatedAt)
      ? updatedAt.toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : "";
    setStatus(when ? `Last saved ${when}` : "Ready");
  }

  /* ---------- quick edits in the list ---------- */
  document.addEventListener("click", e => {
    const edit = e.target.closest("[data-edit]");
    if (edit) { openProduct(edit.dataset.edit); return; }
    const sw = e.target.closest("[data-toggle]");
    if (!sw) return;
    const id = sw.dataset.toggle;
    const p = find(id);
    if (!p) return;
    p.inStock = !p.inStock;
    if (p.inStock && p.qty === 0) {
      // Back in stock with a count of 0: stop counting until a new number is typed
      p.qty = null;
      const q = $(`[data-qty="${id}"]`);
      if (q) { q.value = ""; q.setAttribute("aria-invalid", "false"); }
    }
    refreshAll();
  });

  document.addEventListener("input", e => {
    const el = e.target;
    if (!el.matches || !el.closest("#list")) return;
    if (el.matches("[data-price]")) {
      const p = find(el.dataset.price);
      const v = parsePrice(el.value);
      el.setAttribute("aria-invalid", v === undefined ? "true" : "false");
      if (p && v !== undefined) p.price = v;
      refreshAll();
    } else if (el.matches("[data-qty]")) {
      const p = find(el.dataset.qty);
      const v = parseQty(el.value);
      el.setAttribute("aria-invalid", v === undefined ? "true" : "false");
      if (p && v !== undefined) {
        p.qty = v;
        if (v === 0) p.inStock = false;        // none left = out of stock
        else if (v > 0) p.inStock = true;      // a new count = back in stock
      }
      refreshAll();
    }
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (!el.matches || !el.closest("#list") || el.getAttribute("aria-invalid") === "true") return;
    const p = find(el.dataset.price || el.dataset.qty);
    if (!p) return;
    if (el.matches("[data-price]")) el.value = priceText(p.price); // tidy "R 85,00" -> "85"
    if (el.matches("[data-qty]")) el.value = qtyText(p.qty);       // "007" -> "7"
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.matches && e.target.matches("#list [data-price], #list [data-qty]")) { e.preventDefault(); e.target.blur(); }
  });

  window.addEventListener("beforeunload", e => {
    if (token && !busy && (diff().count || pending.size)) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- add / edit one treat ---------- */
  function uniqueId(base) {
    const taken = new Set(current.products.concat(saved.products).map(p => p.id));
    let id = base || "treat", n = 2;
    while (taken.has(id)) id = `${base || "treat"}-${n++}`;
    return id;
  }
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"); }

  function fillCategories(selected) {
    const sel = $("#edit-cat");
    sel.innerHTML = current.categories.map(c => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join("") +
      `<option value="__new">＋ New group…</option>`;
    sel.value = current.categories.some(c => c.id === selected) ? selected : (current.categories[0] ? current.categories[0].id : "__new");
    $("#edit-newcat").hidden = sel.value !== "__new";
  }
  // Positions within the chosen group; the treat's own spot is pre-selected
  function fillPositions() {
    const cat = $("#edit-cat").value;
    const others = current.products.filter(p => p.category === cat && p.id !== editing.id);
    const opts = [];
    for (let i = 0; i <= others.length; i++) {
      const label = i === 0 ? `1st (top)${others.length ? "" : ""}` : i === others.length ? `${ordinal(i + 1)} (last)` : ordinal(i + 1);
      opts.push(`<option value="${i}">${others.length ? label : "Only treat in this group"}</option>`);
    }
    const sel = $("#edit-pos");
    sel.innerHTML = opts.join("");
    let pos = others.length;  // new or moved: at the end
    if (editing.id && editing.originalCategory === cat) {
      const inCat = current.products.filter(p => p.category === cat);
      const idx = inCat.findIndex(p => p.id === editing.id);
      if (idx >= 0) pos = idx;
    }
    sel.value = String(pos);
  }
  function showEditPhoto() {
    const d = editing.draft;
    const pic = $("#edit-pic");
    pic.style.setProperty("--tint", TINTS[d.art] || "#FFF2F7");
    if (editing.newImage) pic.innerHTML = `<img src="${editing.newImage.dataUrl}" alt="">`;
    else pic.innerHTML = media(d);
    $("#edit-nophoto").hidden = !editing.newImage && !d.photo;
    $("#edit-file-label").textContent = editing.newImage || d.photo ? "Change photo" : "Choose a photo";
  }

  function openProduct(id) {
    const p = id ? find(id) : null;
    if (id && !p) return;
    editing = {
      id: p ? p.id : null,
      originalCategory: p ? p.category : null,
      draft: p ? clone(p) : normProduct({ id: "new", name: "New treat", category: (current.categories[0] || {}).id || "other", unit: "each" }),
      newImage: null
    };
    if (!p) editing.draft.name = "";
    const d = editing.draft;
    $("#edit-title").textContent = p ? `Edit: ${p.name}` : "Add a new treat";
    $("#edit-name").value = d.name;
    fillCategories(d.category);
    $("#edit-newcat").value = "";
    fillPositions();
    $("#edit-price").value = priceText(d.price);
    $("#edit-price").setAttribute("aria-invalid", "false");
    $("#edit-unit").value = d.unit;
    $("#edit-badge").value = d.badge;
    $("#edit-desc").value = d.description;
    $("#edit-incl").value = d.includes.join("\n");
    $("#edit-hidden").checked = d.hidden;
    $("#edit-delete").hidden = !p;
    $("#edit-msg").textContent = "";
    $("#edit-photo-msg").textContent = "A clear, bright photo works best. It's made smaller automatically.";
    $("#edit-file").value = "";
    showEditPhoto();
    showView("product");
    window.scrollTo(0, 0);
    if (!p) setTimeout(() => $("#edit-name").focus({ preventScroll: true }), 50);
  }
  function closeProduct(scrollToId) {
    editing = null;
    showView("editor");
    render();
    const row = scrollToId && $(`.a-row[data-id="${scrollToId}"]`);
    if (row) {
      row.scrollIntoView({ block: "center" });
      row.classList.add("flash");
      setTimeout(() => row.classList.remove("flash"), 1600);
    }
  }

  $("#add-treat").addEventListener("click", () => openProduct(null));
  $("#add-treat-2").addEventListener("click", () => openProduct(null));
  $("#edit-cat").addEventListener("change", () => {
    $("#edit-newcat").hidden = $("#edit-cat").value !== "__new";
    if ($("#edit-cat").value === "__new") $("#edit-newcat").focus();
    fillPositions();
  });
  $("#edit-price").addEventListener("input", e => {
    e.target.setAttribute("aria-invalid", parsePrice(e.target.value) === undefined ? "true" : "false");
  });

  $("#edit-file").addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    if (!file || !editing) return;
    const msg = $("#edit-photo-msg");
    msg.textContent = "Getting the photo ready…";
    try {
      editing.newImage = await prepareImage(file);
      msg.textContent = `Photo ready (${editing.newImage.kb} KB). It goes online when you save.`;
    } catch (err) {
      msg.textContent = "Sorry, that photo couldn't be opened. Please try another one (JPG or PNG).";
    }
    e.target.value = "";
    showEditPhoto();
  });
  $("#edit-nophoto").addEventListener("click", () => {
    if (!editing) return;
    editing.newImage = null;
    editing.draft.photo = "";
    $("#edit-photo-msg").textContent = "No photo: the website will show a drawing instead.";
    showEditPhoto();
  });

  $("#edit-form").addEventListener("submit", e => {
    e.preventDefault();
    if (!editing) return;
    const msg = $("#edit-msg");
    const name = $("#edit-name").value.trim();
    if (!name) { msg.textContent = "Please give the treat a name."; $("#edit-name").focus(); return; }
    const price = parsePrice($("#edit-price").value);
    if (price === undefined) { msg.textContent = "Please check the price (just the number, e.g. 25 or 12.50)."; $("#edit-price").focus(); return; }
    let category = $("#edit-cat").value;
    if (category === "__new") {
      const label = $("#edit-newcat").value.trim();
      if (!label) { msg.textContent = "Please type a name for the new group."; $("#edit-newcat").focus(); return; }
      const existing = current.categories.find(c => c.label.toLowerCase() === label.toLowerCase());
      if (existing) category = existing.id;
      else {
        let id = slugify(label) || "group", n = 2;
        while (id === "all" || current.categories.some(c => c.id === id)) id = `${slugify(label) || "group"}-${n++}`;
        current.categories.push({ id, label: label.slice(0, 40) });
        category = id;
      }
    }
    const isNew = !editing.id;
    const id = editing.id || uniqueId(slugify(name));
    let photo = editing.draft.photo;
    if (editing.newImage) {
      photo = `images/uploads/${id}-${Date.now().toString(36)}.jpg`;
      pending.set(photo, editing.newImage.b64);
      previews.set(photo, editing.newImage.dataUrl);
    }
    const product = normProduct(Object.assign({}, editing.draft, {
      id, name, category, price, photo,
      unit: $("#edit-unit").value,
      badge: $("#edit-badge").value,
      description: $("#edit-desc").value,
      includes: $("#edit-incl").value.split(/\r?\n/),
      hidden: $("#edit-hidden").checked
    }));
    // Put it in the chosen spot within its group
    const pos = parseInt($("#edit-pos").value, 10) || 0;
    const rest = current.products.filter(p => p.id !== id);
    const sameCat = rest.filter(p => p.category === category);
    let at;
    if (!sameCat.length) at = rest.length;
    else if (pos >= sameCat.length) at = rest.indexOf(sameCat[sameCat.length - 1]) + 1;
    else at = rest.indexOf(sameCat[pos]);
    rest.splice(at, 0, product);
    current.products = rest;
    closeProduct(id);
    toast(isNew ? `${name} added. Press Save changes to put it on the website.` : "Changes kept. Press Save changes to put them on the website.", 4500);
  });
  $("#edit-cancel").addEventListener("click", () => closeProduct(editing && editing.id));
  $("#edit-delete").addEventListener("click", () => {
    if (!editing || !editing.id) return;
    const p = find(editing.id);
    if (!p || !window.confirm(`Delete "${p.name}"? It disappears from the website when you save. (To keep it for later, tick "Hide" instead.)`)) return;
    current.products = current.products.filter(x => x.id !== p.id);
    closeProduct(null);
    toast(`${p.name} deleted. Press Save changes to update the website.`, 4500);
  });

  /* ---------- save ---------- */
  function commitMessage(d) {
    const names = list => list.map(p => p.name).join(", ");
    const parts = [];
    if (d.added.length) parts.push("added " + names(d.added));
    if (d.removed.length) parts.push("removed " + names(d.removed));
    d.edited.forEach(p => {
      const a = d.before.get(p.id);
      const bits = [];
      if (a.inStock !== p.inStock) bits.push(p.inStock ? "in stock" : "out of stock");
      if (a.qty !== p.qty) bits.push(p.qty === null ? "not counting" : `${p.qty} left`);
      if (a.price !== p.price) bits.push(validPrice(p.price) ? money(p.price) : "price on request");
      const other = Object.keys(p).some(k => ["inStock", "qty", "price"].indexOf(k) < 0 && JSON.stringify(a[k]) !== JSON.stringify(p[k]));
      if (other) bits.push("details");
      parts.push(`${p.name}: ${bits.join(", ")}`);
    });
    if (d.moved) parts.push("new order");
    const msg = "Treats: " + (parts.join("; ") || "groups updated");
    return msg.length > 300 ? msg.slice(0, 297) + "…" : msg;
  }

  async function save() {
    const d = diff();
    if (busy || !d.count) return;
    const bad = $("#list [data-price][aria-invalid='true'], #list [data-qty][aria-invalid='true']");
    if (bad) { bad.focus(); toast("Please fix the box in red first"); return; }
    if (!token) { showLock("Please unlock again to save."); return; }

    busy = true;
    $("#save-btn").textContent = "Saving…";
    refreshAll();
    try {
      // 1. New photos first, so the treat list never points at a missing picture
      const used = new Map(current.products.filter(p => p.photo).map(p => [p.photo, p]));
      for (const [path, b64] of Array.from(pending)) {
        const p = used.get(path);
        if (!p) { pending.delete(path); continue; }
        setStatus(`Uploading the photo of ${p.name}…`);
        const r = await gh("PUT", path, token, { message: `Photo: ${p.name}`, content: b64, branch: BRANCH });
        if (r.status === 401) { keyExpired(); return; }
        if (!r.ok && r.status !== 422) { toast(problemText(r.status), 7000); showStatus(); return; }  // 422 = already uploaded
        pending.delete(path);
      }
      // 2. The treat list
      setStatus("Saving your treats…");
      const usedCats = new Set(current.products.map(p => p.category));
      current.categories = current.categories.filter(c => usedCats.has(c.id));
      const file = { v: 1, updated: new Date().toISOString(), categories: clone(current.categories), products: clone(current.products) };
      const r = await writeFile(CATALOG_PATH, token, file, commitMessage(d), catalogSha);
      if (r.ok) {
        const j = await r.json();
        catalogSha = j && j.content ? j.content.sha : catalogSha;
        saved = clone(current);
        updatedAt = new Date(file.updated);
        render();
        showStatus();
        toast("Saved! The website will show it in about a minute.");
      } else if (r.status === 401) {
        keyExpired();
      } else {
        toast(problemText(r.status), 7000);
        showStatus();
      }
    } catch (e) {
      toast(problemText(0), 6000);
      showStatus();
    } finally {
      busy = false;
      $("#save-btn").textContent = "Save changes";
      if (!$("#editor").hidden) refreshAll();
    }
  }
  $("#save-btn").addEventListener("click", save);

  /* ---------- unlock with the password ---------- */
  $("#lock-form").addEventListener("submit", async e => {
    e.preventDefault();
    const pw = $("#lock-pw").value;
    const msg = $("#lock-msg");
    const btn = $("#lock-btn");
    if (!pw) { msg.textContent = "Please type the password."; return; }
    if (!lock) { showSetup("first"); return; }
    msg.textContent = "";
    btn.disabled = true;
    btn.textContent = "Checking…";
    let key = "";
    try { key = await unlockKey(lock, pw); } catch (err) { key = ""; }
    btn.disabled = false;
    btn.textContent = "Unlock";
    if (!key) {
      msg.textContent = "That password isn't right. Please try again.";
      $("#lock-pw").select();
      return;
    }
    token = key;
    $("#lock-pw").value = "";
    session.set({ t: key, s: lock.updated }, $("#remember").checked);
    await openEditor();
  });

  /* ---------- setup / change password / replace key ---------- */
  $("#setup-form").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("#setup-msg");
    const btn = $("#setup-btn");
    const label = btn.textContent;
    const needKey = !$("#key-field").hidden;
    const key = needKey ? $("#key-input").value.trim() : (setupMode === "first" ? oldKey.get() : token);
    const pw1 = $("#pw1").value, pw2 = $("#pw2").value;
    if (needKey && !key) { msg.textContent = "Please paste the website key."; return; }
    if (needKey && (/\s/.test(key) || key.length < 20)) { msg.textContent = "That doesn't look like a whole key. Please copy and paste it again."; return; }
    if (!key) { msg.textContent = "Please unlock first."; return; }
    if (pw1.length < MIN_PW) { msg.textContent = `Please choose a password of at least ${MIN_PW} characters.`; return; }
    if (pw1 !== pw2) { msg.textContent = "The two passwords aren't the same. Please type them again."; return; }

    msg.textContent = "";
    btn.disabled = true;
    btn.textContent = "Saving…";
    try {
      // 1. The key must work with the website's files
      const check = await readFile(STOCK_PATH, key);
      if (!check.ok && check.status !== 404) { msg.textContent = problemText(check.status, true); return; }
      // 2. Lock it with the password and keep the locked copy in the repo
      const newLock = await lockKey(key, pw1);
      const existing = await readFile(LOCK_PATH, key);
      const commit = { first: "Admin page: password set", change: "Admin page: password changed", replace: "Admin page: website key replaced", reset: "Admin page: password reset" }[setupMode];
      const r = await writeFile(LOCK_PATH, key, newLock, commit, existing.ok ? existing.sha : null);
      if (!r.ok) { msg.textContent = problemText(r.status, true); return; }
      lock = newLock;
      token = key;
      session.set({ t: key, s: newLock.updated }, true);
      oldKey.clear();
      ["#key-input", "#pw1", "#pw2"].forEach(s => { $(s).value = ""; });
      toast(setupMode === "change" || setupMode === "reset" ? "New password saved ✓" : "All set! The admin page now opens with your password.", 5000);
      await openEditor();
    } catch (err) {
      msg.textContent = problemText(0);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
  $("#setup-cancel").addEventListener("click", () => { if (token) openEditor(); else showLock(); });

  $("#forgot").addEventListener("click", () => showSetup("reset"));
  $("#change-pw").addEventListener("click", () => showSetup("change"));
  $("#replace-key").addEventListener("click", () => showSetup("replace"));
  $("#sign-out").addEventListener("click", () => {
    if ((diff().count || pending.size) && !window.confirm("You have changes that aren't saved. Lock anyway?")) return;
    token = "";
    catalogSha = null;
    pending.clear();
    session.clear();
    showLock();
    toast("Locked");
  });

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(text, ms) {
    const t = $("#toast");
    t.innerHTML = `<span>${esc(text)}</span>`;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms || 3200);
  }

  /* ---------- the logo & treat drawings live in index.html's SVG sprite ---------- */
  function loadSprite() {
    return fetch("index.html").then(r => r.text()).then(html => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const svg = doc.querySelector("svg.sprite");
      if (svg) document.body.insertBefore(document.importNode(svg, true), document.body.firstChild);
    }).catch(() => { /* drawings just stay blank */ });
  }

  /* ---------- go ---------- */
  async function start() {
    if (!S.repo || !STOCK_PATH) { setStatus("Stock settings are missing in js/config.js"); return; }
    if (!window.crypto || !crypto.subtle) { setStatus("This browser is too old for the admin page — please use Chrome or Safari."); return; }
    try {
      lock = await readLock();
    } catch (e) {
      setStatus("Couldn't load — check your internet and refresh the page.");
      return;
    }
    if (!lock) { showSetup("first"); return; }
    oldKey.clear();   // the password replaces the old per-phone key
    const s = session.get();
    if (s && s.s === lock.updated) { token = s.t; await openEditor(); return; }
    session.clear();  // password changed since this phone unlocked
    showLock();
  }

  loadSprite();
  start();
})();
