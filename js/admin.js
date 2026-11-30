/* =====================================================================
   Sweet Pops SA — admin page: stock, quantities & prices
   ---------------------------------------------------------------------
   Lists every treat from js/config.js with its picture, price, quantity
   and an In stock / Out of stock switch. "Save changes" writes
   data/stock.json to the website's GitHub repo through the GitHub API;
   GitHub Pages republishes it about a minute later and the website
   (js/app.js) reads it on every visit.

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
  const PRODUCTS = Array.isArray(CFG.products) ? CFG.products : [];
  const CURRENCY = CFG.currency || "R";
  const PV = CFG.photoVersion ? "?v=" + encodeURIComponent(CFG.photoVersion) : "";
  const BRANCH = S.branch || "main";
  const API_BASE = `https://api.github.com/repos/${S.repo}/contents/`;
  const STOCK_PATH = S.path;
  const LOCK_PATH = S.lockPath || "data/admin-key.json";
  const LOCK_URL = S.lockUrl || "";
  const SESSION = "sweetpops.admin.session.v2";   // { t: key, s: lock stamp } on this phone after unlocking
  const OLD_KEY = "sweetpops.admin.key.v1";       // plain key from before the password lock
  const ITERATIONS = 600000;
  const MIN_PW = 8;
  const LOW = 5;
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
  const byId = new Map(PRODUCTS.map(p => [p.id, p]));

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

  /* ---------- state ---------- */
  let token = "";       // the website key, after unlocking
  let lock = null;      // data/admin-key.json (locked key), null before first setup
  let saved = {};       // what the website shows now   id -> { inStock, price, qty }
  let current = {};     // what is on screen
  let sha = null;       // version of data/stock.json on GitHub (needed to save)
  let updatedAt = null;
  let busy = false;
  let setupMode = "first";   // first | change | replace | reset (forgot password)

  function defaults() {
    const out = {};
    PRODUCTS.forEach(p => { out[p.id] = { inStock: true, price: validPrice(p.price) ? p.price : null, qty: null }; });
    return out;
  }
  function merge(base, data) {
    const items = data && typeof data === "object" ? data.items : null;
    if (items && typeof items === "object") {
      Object.keys(items).forEach(id => {
        const s = items[id];
        if (!base[id] || !s || typeof s !== "object") return;
        if (typeof s.inStock === "boolean") base[id].inStock = s.inStock;
        if (s.price === null) base[id].price = null;
        else if (validPrice(s.price)) base[id].price = Math.round(s.price * 100) / 100;
        if (s.qty === null) base[id].qty = null;
        else if (validQty(s.qty)) base[id].qty = s.qty;
      });
    }
    Object.keys(base).forEach(id => { if (base[id].qty === 0) base[id].inStock = false; });
    return base;
  }
  const isChanged = id => ["inStock", "price", "qty"].some(k => saved[id][k] !== current[id][k]);
  const changedIds = () => PRODUCTS.map(p => p.id).filter(isChanged);
  const isOut = s => !s.inStock || s.qty === 0;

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
    setStatus("Loading today's stock…");
    let data = null;
    try {
      const res = await readFile(STOCK_PATH, token);
      if (res.ok) { data = res.data; sha = res.sha; }
      else if (res.status === 401) { keyExpired(); return; }
      else if (res.status !== 404) { toast(problemText(res.status), 7000); data = await readPublished(STOCK_PATH, S.url).catch(() => null); }
    } catch (e) {
      toast(problemText(0), 6000);
      data = await readPublished(STOCK_PATH, S.url).catch(() => null);
    }
    saved = merge(defaults(), data);
    current = clone(saved);
    updatedAt = data && data.updated ? new Date(data.updated) : null;
    render();
    showStatus();
  }
  function keyExpired() {
    token = "";
    session.clear();
    showSetup("replace", problemText(401));
  }

  /* ---------- render ---------- */
  function media(p) {
    if (p.photo) return `<img src="${esc(p.photo + PV)}" alt="" loading="lazy" decoding="async">`;
    return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><use href="#art-${esc(p.art)}"></use></svg>`;
  }

  function rowHTML(p) {
    const s = current[p.id];
    const n = esc(p.name);
    const id = esc(p.id);
    return `<div class="a-row${isOut(s) ? " is-out" : ""}" data-id="${id}">
      <span class="a-pic" style="--tint:${TINTS[p.art] || "#FFF2F7"}">${media(p)}</span>
      <div class="a-info">
        <strong class="a-name">${n}</strong>
        <div class="a-fields">
          <label class="a-price">
            <span class="cur">${esc(CURRENCY)}</span>
            <input class="input" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
              data-price="${id}" value="${priceText(s.price)}" placeholder="ask" aria-label="Price of ${n} in rand (empty = price on request)">
            ${p.unit ? `<span class="unit">${esc(p.unit)}</span>` : ""}
          </label>
          <label class="a-qty">
            <span class="q">Qty</span>
            <input class="input" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" maxlength="4"
              data-qty="${id}" value="${qtyText(s.qty)}" placeholder="–" aria-label="How many ${n} you have (empty = not counting)">
          </label>
        </div>
      </div>
      <button type="button" class="a-switch" role="switch" data-toggle="${id}" aria-checked="${s.inStock}" aria-label="${n} in stock">
        <span class="track"><span class="knob"></span></span>
        <span class="lbl">${s.inStock ? "In stock" : "Out of stock"}</span>
      </button>
    </div>`;
  }

  function render() {
    const labels = new Map((CFG.categories || []).map(c => [c.id, c.label]));
    const order = [];
    (CFG.categories || []).forEach(c => { if (c.id !== "all") order.push(c.id); });
    PRODUCTS.forEach(p => { if (order.indexOf(p.category) < 0) order.push(p.category); });

    $("#list").innerHTML = order.map(cat => {
      const items = PRODUCTS.filter(p => p.category === cat);
      if (!items.length) return "";
      const label = esc(labels.get(cat) || cat);
      return `<section class="a-group" aria-label="${label}">
        <h2>${label} <small>${items.length} ${items.length === 1 ? "treat" : "treats"}</small></h2>
        <div class="a-rows">${items.map(rowHTML).join("")}</div>
      </section>`;
    }).join("");
    refreshAll();
  }

  function refreshRow(id) {
    const row = $(`.a-row[data-id="${id}"]`);
    if (!row) return;
    const s = current[id];
    row.classList.toggle("is-out", isOut(s));
    row.classList.toggle("changed", isChanged(id));
    const sw = $(".a-switch", row);
    sw.setAttribute("aria-checked", String(s.inStock));
    $(".lbl", sw).textContent = s.inStock ? "In stock" : "Out of stock";
    const q = $("[data-qty]", row);
    q.classList.toggle("low", typeof s.qty === "number" && s.qty > 0 && s.qty <= LOW);
  }
  function refreshAll() {
    PRODUCTS.forEach(p => refreshRow(p.id));
    const n = changedIds().length;
    const bad = $$("[data-price][aria-invalid='true'], [data-qty][aria-invalid='true']").length;
    $("#bar").classList.toggle("dirty", n > 0 || bad > 0);
    $("#changes").textContent = bad
      ? "Please fix the box in red"
      : n ? `${n} ${n === 1 ? "change" : "changes"} not saved yet` : "No changes yet";
    $("#save-btn").disabled = busy || n === 0 || bad > 0;
  }

  function showStatus() {
    const when = updatedAt && !isNaN(updatedAt)
      ? updatedAt.toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : "";
    setStatus(when ? `Last saved ${when}` : "Ready");
  }

  /* ---------- editing ---------- */
  document.addEventListener("click", e => {
    const sw = e.target.closest("[data-toggle]");
    if (!sw) return;
    const id = sw.dataset.toggle;
    const s = current[id];
    s.inStock = !s.inStock;
    if (s.inStock && s.qty === 0) {
      // Back in stock with a count of 0: stop counting until a new number is typed
      s.qty = null;
      const q = $(`[data-qty="${id}"]`);
      if (q) { q.value = ""; q.setAttribute("aria-invalid", "false"); }
    }
    refreshAll();
  });

  document.addEventListener("input", e => {
    const el = e.target;
    if (!el.matches) return;
    if (el.matches("[data-price]")) {
      const v = parsePrice(el.value);
      el.setAttribute("aria-invalid", v === undefined ? "true" : "false");
      if (v !== undefined) current[el.dataset.price].price = v;
      refreshAll();
    } else if (el.matches("[data-qty]")) {
      const s = current[el.dataset.qty];
      const v = parseQty(el.value);
      el.setAttribute("aria-invalid", v === undefined ? "true" : "false");
      if (v !== undefined) {
        s.qty = v;
        if (v === 0) s.inStock = false;        // none left = out of stock
        else if (v > 0) s.inStock = true;      // a new count = back in stock
      }
      refreshAll();
    }
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (!el.matches || el.getAttribute("aria-invalid") === "true") return;
    if (el.matches("[data-price]")) el.value = priceText(current[el.dataset.price].price); // tidy "R 85,00" -> "85"
    if (el.matches("[data-qty]")) el.value = qtyText(current[el.dataset.qty].qty);       // "007" -> "7"
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.matches && e.target.matches("[data-price], [data-qty]")) { e.preventDefault(); e.target.blur(); }
  });

  window.addEventListener("beforeunload", e => {
    if (token && changedIds().length && !busy) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- save stock ---------- */
  function buildFile() {
    const items = {};
    PRODUCTS.forEach(p => {
      const s = current[p.id];
      items[p.id] = { inStock: s.inStock, price: s.price, qty: s.qty };
    });
    return { updated: new Date().toISOString(), items };
  }
  function commitMessage(ids) {
    const parts = ids.map(id => {
      const p = byId.get(id), a = saved[id], b = current[id];
      const bits = [];
      if (a.inStock !== b.inStock) bits.push(b.inStock ? "in stock" : "out of stock");
      if (a.qty !== b.qty) bits.push(b.qty === null ? "not counting" : `${b.qty} left`);
      if (a.price !== b.price) bits.push(validPrice(b.price) ? money(b.price) : "price on request");
      return `${p.name}: ${bits.join(", ")}`;
    });
    const msg = "Stock & prices: " + parts.join("; ");
    return msg.length > 300 ? `Stock & prices: ${ids.length} treats updated` : msg;
  }

  async function save() {
    const ids = changedIds();
    if (busy || !ids.length) return;
    const bad = $("[data-price][aria-invalid='true'], [data-qty][aria-invalid='true']");
    if (bad) { bad.focus(); toast("Please fix the box in red first"); return; }
    if (!token) { showLock("Please unlock again to save."); return; }

    busy = true;
    $("#save-btn").textContent = "Saving…";
    refreshAll();
    try {
      const file = buildFile();
      const r = await writeFile(STOCK_PATH, token, file, commitMessage(ids), sha);
      if (r.ok) {
        const j = await r.json();
        sha = j && j.content ? j.content.sha : sha;
        saved = clone(current);
        updatedAt = new Date(file.updated);
        showStatus();
        toast("Saved! The website will show it in about a minute.");
      } else if (r.status === 401) {
        keyExpired();
      } else {
        toast(problemText(r.status), 7000);
      }
    } catch (e) {
      toast(problemText(0), 6000);
    } finally {
      busy = false;
      $("#save-btn").textContent = "Save changes";
      refreshAll();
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
    if (changedIds().length && !window.confirm("You have changes that aren't saved. Lock anyway?")) return;
    token = "";
    sha = null;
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
