/* =====================================================================
   Sweet Pops SA — admin page: stock & prices
   ---------------------------------------------------------------------
   Lists every treat from js/config.js with its picture, price and an
   In stock / Out of stock switch. "Save changes" writes data/stock.json
   to the website's GitHub repo through the GitHub API, and GitHub Pages
   republishes the site about a minute later. The website (js/app.js)
   reads that file on every visit.

   Saving needs a GitHub fine-grained token ("website key") with
   Contents: Read and write on the sweetpopssa repo only. It is kept in
   this browser's localStorage and is only ever sent to api.github.com.
   ===================================================================== */
(() => {
  "use strict";

  const CFG = window.SWEETPOPS || {};
  const S = CFG.stock || {};
  const PRODUCTS = Array.isArray(CFG.products) ? CFG.products : [];
  const CURRENCY = CFG.currency || "R";
  const PV = CFG.photoVersion ? "?v=" + encodeURIComponent(CFG.photoVersion) : "";
  const BRANCH = S.branch || "main";
  const API_FILE = `https://api.github.com/repos/${S.repo}/contents/${S.path}`;
  const KEY = "sweetpops.admin.key.v1";
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  const TINTS = {
    "oreo-dark": "#FCE3EC", "oreo-white": "#FFF1CF", "oreo-pink": "#FDE0EC",
    "bark-classic": "#F7E8DA", "bark-nut": "#FFF0D3", "bark-fruit": "#FCE3E6", "minibars": "#FFF1CF"
  };

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const validPrice = n => typeof n === "number" && isFinite(n) && n > 0 && n < 100000;
  const money = n => CURRENCY + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const priceText = n => (validPrice(n) ? (Number.isInteger(n) ? String(n) : n.toFixed(2)) : "");
  const clone = o => JSON.parse(JSON.stringify(o));
  const byId = new Map(PRODUCTS.map(p => [p.id, p]));

  const keyStore = {
    get() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } },
    set(v) { try { localStorage.setItem(KEY, v); return localStorage.getItem(KEY) === v; } catch (e) { return false; } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* nothing to remove */ } }
  };

  // UTF-8 safe base64 (the GitHub API sends and receives file content as base64)
  function toBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromBase64(b64) {
    const bin = atob(String(b64).replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // "R 12,50" / "12.5" / "" -> 12.5 / null.  undefined = not a price.
  function parsePrice(text) {
    const t = String(text).replace(/r/ig, "").replace(/\s/g, "").replace(",", ".");
    if (t === "") return null;
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
    const n = Math.round(parseFloat(t) * 100) / 100;
    return n > 0 && n < 100000 ? n : undefined;
  }

  /* ---------- state ---------- */
  let saved = {};    // what the website shows now   id -> { inStock, price }
  let current = {};  // what is on screen            id -> { inStock, price }
  let sha = null;    // version of data/stock.json on GitHub (needed to save)
  let updatedAt = null;
  let busy = false;

  function defaults() {
    const out = {};
    PRODUCTS.forEach(p => { out[p.id] = { inStock: true, price: validPrice(p.price) ? p.price : null }; });
    return out;
  }
  function merge(base, data) {
    const items = data && typeof data === "object" ? data.items : null;
    if (!items || typeof items !== "object") return base;
    Object.keys(items).forEach(id => {
      const s = items[id];
      if (!base[id] || !s || typeof s !== "object") return;
      if (typeof s.inStock === "boolean") base[id].inStock = s.inStock;
      if (s.price === null) base[id].price = null;
      else if (validPrice(s.price)) base[id].price = Math.round(s.price * 100) / 100;
    });
    return base;
  }
  const isChanged = id => saved[id].inStock !== current[id].inStock || saved[id].price !== current[id].price;
  const changedIds = () => PRODUCTS.map(p => p.id).filter(isChanged);

  /* ---------- GitHub ---------- */
  function gh(method, token, body) {
    const headers = {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (body) headers["Content-Type"] = "application/json";
    const url = method === "GET" ? `${API_FILE}?ref=${encodeURIComponent(BRANCH)}` : API_FILE;
    return fetch(url, { method, headers, cache: "no-store", body: body ? JSON.stringify(body) : undefined });
  }

  // Reads the stock file with the key. Resolves { ok, status, data, sha }.
  async function readWithKey(token) {
    const r = await gh("GET", token);
    if (r.status === 200) {
      const j = await r.json();
      let data = null;
      try { data = JSON.parse(fromBase64(j.content)); } catch (e) { data = null; }
      return { ok: true, status: 200, data, sha: j.sha };
    }
    return { ok: false, status: r.status };
  }

  // Reads the public copy (no key needed; can be a minute behind)
  async function readPublic() {
    const url = LOCAL ? S.path : S.url;
    const r = await fetch(url + "?t=" + Date.now(), { cache: "no-store" });
    return r.ok ? r.json() : null;
  }

  function problemText(status) {
    if (status === 401) return "This phone's website key isn't working any more (it may have expired). Please ask Mike for a new key and set it up again.";
    if (status === 403 || status === 404) return "This website key isn't allowed to change the Sweet Pops website. Mike needs to give it \"Contents: Read and write\" on the sweetpopssa repository.";
    if (status === 0) return "Couldn't reach the internet. Check your connection and try again.";
    return `Something went wrong talking to GitHub (error ${status}). Please try again in a minute.`;
  }

  /* ---------- load ---------- */
  async function load() {
    setStatus("Loading today's stock…");
    let data = null, fromKey = false;
    const token = keyStore.get();
    if (token) {
      try {
        const res = await readWithKey(token);
        if (res.ok) { data = res.data; sha = res.sha; fromKey = true; }
        else showSetup(problemText(res.status));
      } catch (e) { /* offline — fall back to the public copy */ }
    }
    if (!fromKey) {
      try { data = await readPublic(); } catch (e) { data = null; }
    }
    saved = merge(defaults(), data);
    current = clone(saved);
    updatedAt = data && data.updated ? new Date(data.updated) : null;
    render();
    showStatus();
  }

  /* ---------- render ---------- */
  function media(p) {
    if (p.photo) return `<img src="${esc(p.photo + PV)}" alt="" loading="lazy" decoding="async">`;
    return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><use href="#art-${esc(p.art)}"></use></svg>`;
  }

  function rowHTML(p) {
    const s = current[p.id];
    const n = esc(p.name);
    return `<div class="a-row${s.inStock ? "" : " is-out"}" data-id="${esc(p.id)}">
      <span class="a-pic" style="--tint:${TINTS[p.art] || "#FFF2F7"}">${media(p)}</span>
      <div class="a-info">
        <strong class="a-name">${n}</strong>
        <label class="a-price">
          <span class="cur">${esc(CURRENCY)}</span>
          <input class="input" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
            data-price="${esc(p.id)}" value="${priceText(s.price)}" placeholder="ask" aria-label="Price of ${n} in rand (empty = price on request)">
          ${p.unit ? `<span class="unit">${esc(p.unit)}</span>` : ""}
        </label>
      </div>
      <button type="button" class="a-switch" role="switch" data-toggle="${esc(p.id)}" aria-checked="${s.inStock}" aria-label="${n} in stock">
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
    row.classList.toggle("is-out", !s.inStock);
    row.classList.toggle("changed", isChanged(id));
    const sw = $(".a-switch", row);
    sw.setAttribute("aria-checked", String(s.inStock));
    $(".lbl", sw).textContent = s.inStock ? "In stock" : "Out of stock";
  }
  function refreshAll() {
    PRODUCTS.forEach(p => refreshRow(p.id));
    const n = changedIds().length;
    const bad = $$("[data-price][aria-invalid='true']").length;
    $("#bar").classList.toggle("dirty", n > 0 || bad > 0);
    $("#changes").textContent = bad
      ? "Please fix the price in red"
      : n ? `${n} ${n === 1 ? "change" : "changes"} not saved yet` : "No changes yet";
    $("#save-btn").disabled = busy || n === 0 || bad > 0;
    const hasKey = !!keyStore.get();
    $("#setup-open").hidden = hasKey;
    $("#key-forget").hidden = !hasKey;
  }

  function setStatus(text, html) {
    const el = $("#status");
    if (html) el.innerHTML = html; else el.textContent = text;
  }
  function showStatus() {
    const when = updatedAt && !isNaN(updatedAt)
      ? updatedAt.toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : "";
    if (!keyStore.get()) setStatus("", `Viewing only. <button type="button" data-setup>Set up this phone to save</button>`);
    else setStatus(when ? `Last saved ${when}` : "Ready");
  }

  /* ---------- editing ---------- */
  document.addEventListener("click", e => {
    const sw = e.target.closest("[data-toggle]");
    if (sw) {
      const id = sw.dataset.toggle;
      current[id].inStock = !current[id].inStock;
      refreshAll();
      return;
    }
    if (e.target.closest("[data-setup]")) showSetup();
  });

  document.addEventListener("input", e => {
    const el = e.target;
    if (!el.matches || !el.matches("[data-price]")) return;
    const v = parsePrice(el.value);
    el.setAttribute("aria-invalid", v === undefined ? "true" : "false");
    if (v !== undefined) current[el.dataset.price].price = v;
    refreshAll();
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.matches && el.matches("[data-price]") && el.getAttribute("aria-invalid") !== "true") {
      el.value = priceText(current[el.dataset.price].price); // tidy "R 85,00" -> "85"
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.matches && e.target.matches("[data-price]")) { e.preventDefault(); e.target.blur(); }
  });

  window.addEventListener("beforeunload", e => {
    if (changedIds().length && !busy) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- save ---------- */
  function buildFile() {
    const items = {};
    PRODUCTS.forEach(p => { items[p.id] = { inStock: current[p.id].inStock, price: current[p.id].price }; });
    return { updated: new Date().toISOString(), items };
  }
  function commitMessage(ids) {
    const parts = ids.map(id => {
      const p = byId.get(id), a = saved[id], b = current[id];
      const bits = [];
      if (a.inStock !== b.inStock) bits.push(b.inStock ? "in stock" : "out of stock");
      if (a.price !== b.price) bits.push(validPrice(b.price) ? money(b.price) : "price on request");
      return `${p.name}: ${bits.join(", ")}`;
    });
    return "Stock & prices: " + parts.join("; ");
  }

  async function save() {
    const ids = changedIds();
    if (busy || !ids.length) return;
    const bad = $("[data-price][aria-invalid='true']");
    if (bad) { bad.focus(); toast("Please fix the price in red first"); return; }
    const token = keyStore.get();
    if (!token) { showSetup(); toast("Set up this phone first, then press Save again"); return; }

    busy = true;
    $("#save-btn").textContent = "Saving…";
    refreshAll();
    try {
      const file = buildFile();
      const send = () => gh("PUT", token, Object.assign({
        message: commitMessage(ids),
        content: toBase64(JSON.stringify(file, null, 2) + "\n"),
        branch: BRANCH
      }, sha ? { sha } : {}));
      let r = await send();
      if (r.status === 409 || r.status === 422) {
        // The file changed somewhere else since this page loaded: get its new version and try once more
        const res = await readWithKey(token);
        if (res.ok) sha = res.sha;
        r = await send();
      }
      if (r.ok) {
        const j = await r.json();
        sha = j && j.content ? j.content.sha : sha;
        saved = clone(current);
        updatedAt = new Date(file.updated);
        showStatus();
        toast("Saved! The website will show it in about a minute.");
      } else {
        if (r.status === 401) showSetup(problemText(401));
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

  /* ---------- one-time setup (website key) ---------- */
  function showSetup(why) {
    const box = $("#setup");
    $("#setup-why").textContent = why || "To save changes, this phone needs the website key from Mike.";
    $("#setup-msg").textContent = "";
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => $("#key-input").focus({ preventScroll: true }), 300);
  }
  function hideSetup() { $("#setup").hidden = true; $("#key-input").value = ""; }

  $("#setup-open").addEventListener("click", () => showSetup());
  $("#key-cancel").addEventListener("click", hideSetup);
  $("#key-input").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#key-save").click(); } });

  $("#key-save").addEventListener("click", async () => {
    const token = $("#key-input").value.trim();
    const msg = $("#setup-msg");
    if (!token) { msg.textContent = "Please paste the key first."; return; }
    if (/\s/.test(token) || token.length < 20) { msg.textContent = "That doesn't look like a whole key. Please copy and paste it again."; return; }
    msg.textContent = "";
    const btn = $("#key-save");
    btn.disabled = true;
    btn.textContent = "Checking…";
    try {
      const res = await readWithKey(token);
      if (!res.ok) { msg.textContent = problemText(res.status); return; }
      if (!keyStore.set(token)) { msg.textContent = "This browser can't remember the key (is it a private / incognito window?)."; return; }
      sha = res.sha;
      if (!changedIds().length) {
        // Nothing edited yet: show the very latest saved values
        saved = merge(defaults(), res.data);
        current = clone(saved);
        updatedAt = res.data && res.data.updated ? new Date(res.data.updated) : updatedAt;
        render();
      }
      hideSetup();
      refreshAll();
      showStatus();
      toast("All set! This phone can now save changes.");
    } catch (e) {
      msg.textContent = problemText(0);
    } finally {
      btn.disabled = false;
      btn.textContent = "Save key";
    }
  });

  $("#key-forget").addEventListener("click", () => {
    if (!window.confirm("Remove the website key from this phone? You'll need the key again to save changes.")) return;
    keyStore.clear();
    sha = null;
    refreshAll();
    showStatus();
    toast("Key removed from this phone");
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
  if (!S.repo || !S.path) {
    setStatus("Stock settings are missing in js/config.js");
    return;
  }
  loadSprite();
  load();
})();
