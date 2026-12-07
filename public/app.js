/* Shifo+ — premium onlayn dorixona */
const AGES = [
  { id: "baby",   em: "👶", name: "Chaqaloqlar", range: "0–3 yosh" },
  { id: "kid",    em: "🧒", name: "Bolalar",     range: "4–12 yosh" },
  { id: "teen",   em: "🧑", name: "O'smirlar",   range: "13–17 yosh" },
  { id: "adult",  em: "🧑‍💼", name: "Kattalar",   range: "18–59 yosh" },
  { id: "senior", em: "👴", name: "Keksalar",    range: "60+ yosh" },
];
const AGE_SHORT = { baby: "0–3", kid: "4–12", teen: "13–17", adult: "18–59", senior: "60+" };
const CATS = [
  { id: "all", name: "Barchasi", em: "✦" },
  { id: "pain", name: "Og'riq va isitma", em: "🌡️" },
  { id: "cold", name: "Shamollash", em: "🤧" },
  { id: "vitamins", name: "Vitaminlar", em: "🍊" },
  { id: "women", name: "Ayollar salomatligi", em: "🌸" },
  { id: "men", name: "Erkaklar salomatligi", em: "🛡️" },
  { id: "baby", name: "Ona va bola", em: "🍼" },
  { id: "allergy", name: "Allergiya", em: "🌼" },
  { id: "stomach", name: "Oshqozon-ichak", em: "🫃" },
  { id: "heart", name: "Yurak va qon bosimi", em: "❤️" },
  { id: "skin", name: "Teri parvarishi", em: "✨" },
  { id: "eye", name: "Ko'z", em: "👁️" },
  { id: "antibiotic", name: "Antibiotiklar", em: "🧾" },
  { id: "devices", name: "Tibbiy jihozlar", em: "🩺" },
];
// Belgilar bo'yicha qidiruv (simptom → kategoriya)
const SYMPTOMS = {
  isitma: "pain", "bosh og'rig'i": "pain", "og'riq": "pain", tish: "pain", hayz: "women",
  "yo'tal": "cold", tumov: "cold", tomoq: "cold", burun: "cold", gripp: "cold",
  qichishish: "allergy", allergiya: "allergy", diareya: "stomach", "ich ketish": "stomach",
  "jig'ildon": "stomach", qorin: "stomach", bosim: "heart", yurak: "heart", charchoq: "vitamins",
  immunitet: "vitamins", husnbuzar: "skin", akne: "skin", quyosh: "skin", "ko'z": "eye", qand: "devices",
};
const FREE_SHIP = 150000, SHIP = 15000;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = n => n.toLocaleString("ru-RU").replace(/,/g, " ") + " so'm";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Mahsulot rasmi (yuklanmasa emoji ko'rsatiladi)
const pic = (p, cls = "") => p.img
  ? `<img class="pimg ${cls}" src="${p.img}" alt="${esc(p.name)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'emo',textContent:'${p.icon}'}))">`
  : `<span class="emo">${p.icon}</span>`;
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

let PRODUCTS = [];
const byId = id => PRODUCTS.find(p => p.id === id);
const state = {
  ages: new Set(), gender: "any", cat: "all", q: "", min: null, max: null,
  noRx: false, stock: false, sale: false, sort: "pop",
};
let cart = store.get("cart", {});
let favs = new Set(store.get("favs", []));
let drawerMode = "cart";

/* ---------- init ---------- */
fetch("products.json").then(r => r.json()).then(data => {
  PRODUCTS = data;
  renderAges(); renderChips(); renderAgeFilters(); render(); updateBadges();
  const hash = new URLSearchParams(location.search);
  if (hash.get("track")) openTrack(hash.get("track"));
});

window.addEventListener("scroll", () => $("#header").classList.toggle("scrolled", scrollY > 10), { passive: true });

/* ---------- toast ---------- */
let toastT;
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg; t.classList.toggle("err", err); t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800);
}

/* ---------- categories ---------- */
function matchesExcept(p, skip) {
  if (skip !== "age" && state.ages.size && !p.ages.some(a => state.ages.has(a))) return false;
  if (skip !== "gender" && state.gender !== "any" && p.gender !== state.gender) return false;
  return true;
}
function renderAges() {
  $("#ageGrid").innerHTML = AGES.map(a => {
    const n = PRODUCTS.filter(p => p.ages.includes(a.id) && matchesExcept(p, "age")).length;
    return `<button class="age-card ${state.ages.has(a.id) && state.ages.size === 1 ? "active" : ""}" data-age="${a.id}">
      <span class="cnt">${n} ta</span><span class="em">${a.em}</span><b>${a.name}</b><small>${a.range}</small></button>`;
  }).join("");
}
$("#ageGrid").addEventListener("click", e => {
  const b = e.target.closest("[data-age]"); if (!b) return;
  const id = b.dataset.age;
  const only = state.ages.size === 1 && state.ages.has(id);
  state.ages = only ? new Set() : new Set([id]);
  syncAll(); if (!only) $("#catalog").scrollIntoView();
});
$$(".gender-card").forEach(b => b.addEventListener("click", () => {
  state.gender = state.gender === b.dataset.gender ? "any" : b.dataset.gender;
  syncAll(); if (state.gender !== "any") $("#catalog").scrollIntoView();
}));
$$("[data-gender-link]").forEach(a => a.addEventListener("click", () => { state.gender = a.dataset.genderLink; syncAll(); }));
$$(".footer [data-age]").forEach(a => a.addEventListener("click", () => { state.ages = new Set([a.dataset.age]); syncAll(); }));

function renderChips() {
  $("#catChips").innerHTML = CATS.map(c =>
    `<button class="chip ${state.cat === c.id ? "active" : ""}" data-cat="${c.id}">${c.em} ${c.name}</button>`).join("");
}
$("#catChips").addEventListener("click", e => {
  const b = e.target.closest("[data-cat]"); if (!b) return;
  state.cat = b.dataset.cat; syncAll();
});
function renderAgeFilters() {
  $("#fAges").innerHTML = AGES.map(a => {
    const n = PRODUCTS.filter(p => p.ages.includes(a.id)).length;
    return `<label class="check"><input type="checkbox" value="${a.id}" ${state.ages.has(a.id) ? "checked" : ""}><span>${a.em} ${a.name}</span><small>${n}</small></label>`;
  }).join("");
}
$("#fAges").addEventListener("change", e => {
  e.target.checked ? state.ages.add(e.target.value) : state.ages.delete(e.target.value);
  syncAll();
});
$$("input[name=gender]").forEach(r => r.addEventListener("change", () => { state.gender = r.value; syncAll(); }));
$("#pMin").addEventListener("input", e => { state.min = +e.target.value || null; render(); });
$("#pMax").addEventListener("input", e => { state.max = +e.target.value || null; render(); });
$("#fNoRx").addEventListener("change", e => { state.noRx = e.target.checked; render(); });
$("#fStock").addEventListener("change", e => { state.stock = e.target.checked; render(); });
$("#fSale").addEventListener("change", e => { state.sale = e.target.checked; render(); });
$("#sortSelect").addEventListener("change", e => { state.sort = e.target.value; render(); });
$("#resetFilters").addEventListener("click", resetFilters);
$("#filterToggle").addEventListener("click", () => { $("#filters").classList.add("open"); $("#overlay").classList.add("show"); });
$("#applyFilters").addEventListener("click", closeAll);

function resetFilters() {
  Object.assign(state, { ages: new Set(), gender: "any", cat: "all", q: "", min: null, max: null, noRx: false, stock: false, sale: false });
  $("#pMin").value = $("#pMax").value = ""; $("#searchInput").value = "";
  ["#fNoRx", "#fStock", "#fSale"].forEach(s => $(s).checked = false);
  syncAll();
}
function syncAll() {
  $$("input[name=gender]").forEach(r => r.checked = r.value === state.gender);
  $$(".gender-card").forEach(b => b.classList.toggle("active", b.dataset.gender === state.gender));
  renderAges(); renderChips(); renderAgeFilters(); render();
}

/* ---------- filter + render ---------- */
function filtered() {
  const q = state.q.trim().toLowerCase();
  const symCat = Object.entries(SYMPTOMS).find(([k]) => q && (k.includes(q) || q.includes(k)))?.[1];
  let list = PRODUCTS.filter(p => {
    if (!matchesExcept(p)) return false;
    if (state.cat !== "all" && p.cat !== state.cat) return false;
    if (state.min && p.price < state.min) return false;
    if (state.max && p.price > state.max) return false;
    if (state.noRx && p.rx) return false;
    if (state.stock && !p.stock) return false;
    if (state.sale && !p.old) return false;
    if (q) {
      const hay = (p.name + " " + p.desc + " " + p.form).toLowerCase();
      if (!hay.includes(q) && p.cat !== symCat) return false;
    }
    return true;
  });
  const s = state.sort;
  if (s === "cheap") list.sort((a, b) => a.price - b.price);
  if (s === "exp") list.sort((a, b) => b.price - a.price);
  if (s === "sale") list.sort((a, b) => (b.old ? (b.old - b.price) / b.old : 0) - (a.old ? (a.old - a.price) / a.old : 0));
  if (s === "pop") list.sort((a, b) => (b.stock > 0) - (a.stock > 0));
  return list;
}

function ageLabel(p) {
  if (p.ages.length === 5) return `<span>Barcha yoshlar</span>`;
  return p.ages.map(a => `<span>${AGE_SHORT[a]}</span>`).join("");
}
function buyControls(p) {
  if (!p.stock) return `<button class="add notify" data-notify="${p.id}">🔔 Kelganda xabar</button>`;
  const q = cart[p.id];
  if (q) return `<div class="qty"><button data-dec="${p.id}">−</button><span>${q}</span><button data-inc="${p.id}">+</button></div>`;
  return `<button class="add" data-add="${p.id}">+ Savatga</button>`;
}
function tagsHtml(p) {
  let t = "";
  if (p.old) t += `<span class="tag sale">−${Math.round((1 - p.price / p.old) * 100)}%</span>`;
  if (p.rx) t += `<span class="tag rx">Retsept bilan</span>`;
  if (p.gender === "female") t += `<span class="tag f">♀ Ayollar</span>`;
  if (p.gender === "male") t += `<span class="tag m">♂ Erkaklar</span>`;
  return t;
}
function cardHtml(p, i) {
  return `<article class="card" style="animation-delay:${Math.min(i, 12) * 30}ms">
    <div class="card-img" data-open="${p.id}">${pic(p)}<div class="tags">${tagsHtml(p)}</div></div>
    <button class="fav ${favs.has(p.id) ? "on" : ""}" data-fav="${p.id}" aria-label="Sevimli"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>
    <div class="card-body">
      <span class="card-form">${esc(p.form)}</span>
      <h3 class="card-name" data-open="${p.id}">${esc(p.name)}</h3>
      <div class="age-pills">${ageLabel(p)}</div>
      ${p.stock ? "" : `<div class="out">Omborda qolmagan</div>`}
      <div class="card-foot">
        <div class="price"><b>${fmt(p.price)}</b>${p.old ? `<s>${fmt(p.old)}</s>` : ""}</div>
        <div class="buy" data-buy="${p.id}">${buyControls(p)}</div>
      </div>
    </div></article>`;
}
function render() {
  const list = filtered();
  $("#productGrid").innerHTML = list.map(cardHtml).join("");
  $("#emptyState").hidden = list.length > 0;
  // active filter pills
  const pills = [];
  state.ages.forEach(a => pills.push([AGES.find(x => x.id === a).name, () => state.ages.delete(a)]));
  if (state.gender !== "any") pills.push([state.gender === "female" ? "♀ Ayollar" : "♂ Erkaklar", () => state.gender = "any"]);
  if (state.cat !== "all") pills.push([CATS.find(c => c.id === state.cat).name, () => state.cat = "all"]);
  if (state.q) pills.push([`"${state.q}"`, () => { state.q = ""; $("#searchInput").value = ""; }]);
  $("#activeFilters").innerHTML = pills.map((p, i) => `<span class="af">${esc(p[0])}<button data-pill="${i}">✕</button></span>`).join("")
    + (pills.length ? `<span class="af" style="background:none">${list.length} ta mahsulot</span>` : "");
  $("#activeFilters").onclick = e => { const b = e.target.closest("[data-pill]"); if (b) { pills[+b.dataset.pill][1](); syncAll(); } };
}
function refreshBuy(id) {
  $$(`[data-buy="${id}"]`).forEach(el => el.innerHTML = buyControls(byId(id)));
}

/* ---------- cart & favs ---------- */
function setQty(id, q) {
  const p = byId(id);
  q = Math.max(0, Math.min(q, Math.min(20, p.stock)));
  if (q) cart[id] = q; else delete cart[id];
  store.set("cart", cart); refreshBuy(id); updateBadges();
  if ($("#cartDrawer").classList.contains("open")) renderDrawer();
}
function toggleFav(id) {
  favs.has(id) ? favs.delete(id) : favs.add(id);
  store.set("favs", [...favs]); updateBadges();
  $$(`[data-fav="${id}"]`).forEach(b => b.classList.toggle("on", favs.has(id)));
  toast(favs.has(id) ? "Sevimlilarga qo'shildi ♥" : "Sevimlilardan olib tashlandi");
  if ($("#cartDrawer").classList.contains("open") && drawerMode === "fav") renderDrawer();
}
function updateBadges() {
  const n = Object.values(cart).reduce((a, b) => a + b, 0);
  const cc = $("#cartCount"), fc = $("#favCount");
  if (+cc.textContent !== n) { cc.classList.remove("bump"); void cc.offsetWidth; cc.classList.add("bump"); }
  cc.textContent = n; fc.textContent = favs.size;
  cc.style.display = n ? "" : "none"; fc.style.display = favs.size ? "" : "none";
}
function cartTotals() {
  const items = Object.entries(cart).map(([id, qty]) => ({ p: byId(id), qty })).filter(x => x.p);
  const sub = items.reduce((s, x) => s + x.p.price * x.qty, 0);
  return { items, sub };
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-add],[data-inc],[data-dec],[data-fav],[data-open],[data-notify],[data-rm],[data-close]");
  if (!t) return;
  const d = t.dataset;
  if (d.add) { setQty(d.add, 1); toast("Savatga qo'shildi ✓"); }
  else if (d.inc) setQty(d.inc, (cart[d.inc] || 0) + 1);
  else if (d.dec) setQty(d.dec, (cart[d.dec] || 0) - 1);
  else if (d.rm) setQty(d.rm, 0);
  else if (d.fav) toggleFav(d.fav);
  else if (d.open) openProduct(d.open);
  else if (d.notify) openNotify(d.notify);
  else if ("close" in d) closeAll();
});

/* ---------- drawer ---------- */
function openDrawer(mode) {
  drawerMode = mode; renderDrawer();
  $("#cartDrawer").classList.add("open"); $("#overlay").classList.add("show");
}
function closeAll() {
  $("#cartDrawer").classList.remove("open"); $("#filters").classList.remove("open");
  $("#overlay").classList.remove("show"); $("#modal").classList.remove("show");
}
$("#cartBtn").addEventListener("click", () => openDrawer("cart"));
$("#favBtn").addEventListener("click", () => openDrawer("fav"));
$("#overlay").addEventListener("click", closeAll);
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeAll(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeAll(); });

function renderDrawer() {
  const body = $("#drawerBody"), foot = $("#drawerFoot");
  if (drawerMode === "fav") {
    $("#drawerTitle").textContent = "Sevimlilar";
    const list = [...favs].map(byId).filter(Boolean);
    body.innerHTML = list.length ? list.map(p => `
      <div class="line-item"><div class="ic">${pic(p)}</div>
        <div class="info"><b data-open="${p.id}" style="cursor:pointer">${esc(p.name)}</b><small>${esc(p.form)}</small><div class="lp">${fmt(p.price)}</div></div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px"><div data-buy="${p.id}">${buyControls(p)}</div><button class="rm" data-fav="${p.id}">O'chirish</button></div>
      </div>`).join("") : `<div class="drawer-empty"><div>🤍</div><b>Sevimlilar bo'sh</b><p>Mahsulotdagi ♥ belgisini bosing</p></div>`;
    foot.innerHTML = list.length ? `<button class="btn btn-dark w100" id="toCart">Savatni ko'rish</button>` : "";
    const tc = $("#toCart"); if (tc) tc.onclick = () => openDrawer("cart");
    return;
  }
  $("#drawerTitle").textContent = "Savat";
  const { items, sub } = cartTotals();
  if (!items.length) {
    body.innerHTML = `<div class="drawer-empty"><div>🛒</div><b>Savat bo'sh</b><p>Katalogdan kerakli dorilarni tanlang</p></div>`;
    foot.innerHTML = `<button class="btn btn-gold w100" data-close onclick="location.hash='catalog'">Katalogga o'tish</button>`;
    return;
  }
  body.innerHTML = items.map(({ p, qty }) => `
    <div class="line-item"><div class="ic">${pic(p)}</div>
      <div class="info"><b>${esc(p.name)}</b><small>${esc(p.form)}${p.rx ? " · 🧾 retsept" : ""}</small><div class="lp">${fmt(p.price * qty)}</div></div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <div class="qty"><button data-dec="${p.id}">−</button><span>${qty}</span><button data-inc="${p.id}">+</button></div>
        <button class="rm" data-rm="${p.id}">O'chirish</button></div>
    </div>`).join("")
    + (items.some(x => x.p.rx) ? `<div class="rx-note">🧾 <span>Savatda retseptli dori bor. Retsept rasmini yuboring yoki kuryerga ko'rsating.</span></div>` : "");
  const left = Math.max(0, FREE_SHIP - sub);
  const ship = left ? SHIP : 0;
  foot.innerHTML = `
    <div class="progress">${left ? `Bepul yetkazish uchun yana <b>${fmt(left)}</b>` : "🎉 Sizga yetkazib berish bepul!"}
      <div class="bar"><i style="width:${Math.min(100, sub / FREE_SHIP * 100)}%"></i></div></div>
    <div class="sum-row"><span>Mahsulotlar</span><span>${fmt(sub)}</span></div>
    <div class="sum-row"><span>Yetkazish</span><span>${ship ? fmt(ship) : "Bepul"}</span></div>
    <div class="sum-row total"><span>Jami</span><span>${fmt(sub + ship)}</span></div>
    <button class="btn btn-gold w100" id="checkoutBtn">Rasmiylashtirish →</button>`;
  $("#checkoutBtn").onclick = openCheckout;
}

/* ---------- modal helpers ---------- */
function openModal(html) {
  $("#modalBox").innerHTML = `<button class="x" data-close>✕</button>` + html;
  $("#cartDrawer").classList.remove("open"); $("#overlay").classList.remove("show");
  $("#modal").classList.add("show");
}

function openProduct(id) {
  const p = byId(id);
  const ages = p.ages.map(a => AGES.find(x => x.id === a)).map(a => `<span>${a.em} ${a.name} (${a.range})</span>`).join("");
  const cat = CATS.find(c => c.id === p.cat);
  openModal(`<div class="pd">
    <div class="pd-img">${pic(p)}</div>
    <div class="pd-info">
      <span class="eyebrow">${cat.em} ${cat.name}</span>
      <h3>${esc(p.name)}</h3>
      <p>${esc(p.desc)}</p>
      <h5>Kim uchun</h5>
      <div class="pd-meta">${ages}<span>${p.gender === "female" ? "♀ Ayollar" : p.gender === "male" ? "♂ Erkaklar" : "⚥ Barcha uchun"}</span></div>
      <h5>Qo'llanilishi</h5><p>${esc(p.usage)}</p>
      <h5>Shakli</h5><p>${esc(p.form)} · ${p.stock ? `Omborda: ${p.stock} dona` : "Omborda yo'q"}</p>
      ${p.rx ? `<div class="rx-note">🧾 <span>Bu dori faqat shifokor retsepti bilan beriladi.</span></div>` : ""}
      <div class="pd-buy">
        <div class="price"><b>${fmt(p.price)}</b>${p.old ? `<s>${fmt(p.old)}</s>` : ""}</div>
        <div data-buy="${p.id}">${buyControls(p)}</div>
      </div>
      <p class="warn">Qo'llashdan oldin yo'riqnoma bilan tanishing va shifokor bilan maslahatlashing.</p>
    </div></div>`);
}

/* ---------- API ---------- */
async function api(url, body) {
  const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  let j = {};
  try { j = await r.json(); } catch { /* server javob bermadi */ }
  if (!r.ok || !j.ok) throw new Error(j.error || "Server bilan aloqa yo'q. Keyinroq urinib ko'ring.");
  return j;
}
const PHONE_RE = /^\+998 \d{2} \d{3} \d{2} \d{2}$/;
function maskPhone(input) {
  input.addEventListener("focus", () => { if (!input.value) input.value = "+998 "; });
  input.addEventListener("input", () => {
    let d = input.value.replace(/\D/g, "");
    if (!d.startsWith("998")) d = "998" + d;
    d = d.slice(0, 12);
    const p = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
    input.value = "+" + p.join(" ");
  });
}
function validate(form) {
  let ok = true;
  $$("[required]", form).forEach(i => {
    const bad = i.classList.contains("phone") ? !PHONE_RE.test(i.value) : i.value.trim().length < 2;
    i.classList.toggle("invalid", bad); if (bad) ok = false;
  });
  if (!ok) toast("Maydonlarni to'g'ri to'ldiring", true);
  return ok;
}
const profile = () => store.get("profile", {});
function prefill(form) {
  const pr = profile();
  if (form.name && pr.name && "value" in form.name) form.name.value = pr.name;
  if (form.phone && pr.phone) form.phone.value = pr.phone;
  if (form.address && pr.address) form.address.value = pr.address;
}
$$(".phone").forEach(maskPhone);
$$("#rxForm, #consultForm").forEach(prefill);

/* ---------- checkout ---------- */
function openCheckout() {
  const { items, sub } = cartTotals();
  if (!items.length) return;
  openModal(`<div class="m-pad">
    <h3>Buyurtmani rasmiylashtirish</h3><p>${items.length} xil mahsulot · ${fmt(sub)}</p>
    <form class="form" id="orderForm">
      <div class="form-row"><input name="name" placeholder="Ism familiya" required><input name="phone" class="phone" placeholder="+998 90 123 45 67" required></div>
      <span class="lbl">Qabul qilish usuli</span>
      <div class="seg"><label><input type="radio" name="delivery" value="delivery" checked><span>🚚 Yetkazib berish</span></label><label><input type="radio" name="delivery" value="pickup"><span>🏪 Olib ketish</span></label></div>
      <textarea name="address" rows="2" placeholder="Manzil: tuman, ko'cha, uy, xonadon" required></textarea>
      <span class="lbl">To'lov usuli</span>
      <div class="pay"><label><input type="radio" name="payment" value="cash" checked><span>💵 Naqd</span></label><label><input type="radio" name="payment" value="card"><span>💳 Karta</span></label><label><input type="radio" name="payment" value="click"><span>📱 Click / Payme</span></label></div>
      <textarea name="comment" rows="2" placeholder="Izoh: domofon, qulay vaqt… (ixtiyoriy)"></textarea>
      <div class="sum-row total" id="coTotal"></div>
      <button class="btn btn-gold w100" type="submit">Buyurtma berish</button>
    </form></div>`);
  const f = $("#orderForm");
  maskPhone(f.phone); prefill(f);
  const upd = () => {
    const pickup = f.delivery.value === "pickup";
    f.address.style.display = pickup ? "none" : ""; f.address.required = !pickup;
    const ship = pickup || sub >= FREE_SHIP ? 0 : SHIP;
    $("#coTotal").innerHTML = `<span>Jami</span><span>${fmt(sub + ship)}</span>`;
  };
  $$("input[name=delivery]", f).forEach(r => r.onchange = upd); upd();
  f.onsubmit = async e => {
    e.preventDefault(); if (!validate(f)) return;
    const btn = $("button[type=submit]", f); btn.disabled = true; btn.textContent = "Yuborilmoqda…";
    const data = Object.fromEntries(new FormData(f));
    try {
      const r = await api("/api/order", { ...data, items: items.map(x => ({ id: x.p.id, qty: x.qty })) });
      store.set("profile", { name: data.name, phone: data.phone, address: data.address });
      const my = store.get("myOrders", []); my.unshift(r.orderId); store.set("myOrders", my.slice(0, 10));
      cart = {}; store.set("cart", cart); updateBadges(); render();
      openModal(`<div class="success"><div class="ok">✓</div><h3>Rahmat, buyurtma qabul qilindi!</h3>
        <p>Farmatsevtimiz tez orada ${esc(data.phone)} raqamiga qo'ng'iroq qiladi.<br>Buyurtma raqamingiz:</p>
        <div class="order-id" title="Nusxa olish" onclick="navigator.clipboard?.writeText('${r.orderId}');toast('Nusxa olindi')">${r.orderId}</div>
        <div><button class="btn btn-dark" onclick="openTrack('${r.orderId}')">Holatini kuzatish</button></div></div>`);
    } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = "Buyurtma berish"; }
  };
}

/* ---------- tracking ---------- */
const FLOW = [["new", "Buyurtma qabul qilindi"], ["accepted", "Farmatsevt tasdiqladi"], ["delivering", "Kuryer yo'lda"], ["done", "Yetkazildi"]];
function openTrack(prefillId = "") {
  const mine = store.get("myOrders", []);
  openModal(`<div class="m-pad"><h3>Buyurtmani kuzatish</h3><p>Buyurtma raqamini kiriting (masalan, SH-1A2B3C)</p>
    <form class="form" id="trackForm"><div class="form-row" style="grid-template-columns:1fr auto">
      <input name="id" placeholder="SH-XXXXXX" value="${esc(prefillId)}" required style="text-transform:uppercase">
      <button class="btn btn-dark" type="submit">Tekshirish</button></div></form>
    ${mine.length ? `<div class="pd-meta" style="margin-top:12px">${mine.map(id => `<span style="cursor:pointer" data-tid="${id}">${id}</span>`).join("")}</div>` : ""}
    <div id="trackResult"></div></div>`);
  const f = $("#trackForm");
  $$("[data-tid]").forEach(s => s.onclick = () => { f.id.value = s.dataset.tid; f.requestSubmit(); });
  f.onsubmit = async e => {
    e.preventDefault();
    const id = f.id.value.trim().toUpperCase();
    try {
      const { order: o } = await api("/api/order/" + encodeURIComponent(id));
      const idx = FLOW.findIndex(x => x[0] === o.status);
      const steps = o.status === "cancelled"
        ? `<li class="done cancel">Buyurtma bekor qilindi</li>`
        : FLOW.map((s, i) => `<li class="${i <= idx ? "done" : ""}">${s[1]}</li>`).join("");
      $("#trackResult").innerHTML = `<div class="panel soft" style="padding:24px;margin-top:20px">
        <b style="font-size:18px">#${o.id} — ${esc(o.statusLabel)}</b>
        <p style="color:var(--muted);font-size:14px">${o.created} · ${fmt(o.total)}</p>
        <ul class="timeline">${steps}</ul>
        <p style="font-size:13px;color:var(--muted);margin-top:8px">${o.items.map(i => esc(i.name) + " × " + i.qty).join(", ")}</p></div>`;
    } catch (err) { $("#trackResult").innerHTML = `<p style="color:var(--danger);margin-top:16px">${esc(err.message)}</p>`; }
  };
  if (prefillId) f.requestSubmit();
}
$("#trackBtn").addEventListener("click", () => openTrack());
$("#trackLink").addEventListener("click", e => { e.preventDefault(); openTrack(); });
window.openTrack = openTrack; window.toast = toast;

/* ---------- notify when in stock ---------- */
function openNotify(id) {
  const p = byId(id);
  openModal(`<div class="m-pad"><h3>🔔 Kelganda xabar beramiz</h3><p>"${esc(p.name)}" omborga kelishi bilan sizga qo'ng'iroq qilamiz.</p>
    <form class="form" id="notifyForm"><input name="phone" class="phone" placeholder="+998 90 123 45 67" required>
    <button class="btn btn-gold w100">Yuborish</button></form></div>`);
  const f = $("#notifyForm"); maskPhone(f.phone); prefill(f);
  f.onsubmit = async e => {
    e.preventDefault(); if (!validate(f)) return;
    try { await api("/api/notify", { id, phone: f.phone.value }); closeAll(); toast("So'rovingiz qabul qilindi ✓"); }
    catch (err) { toast(err.message, true); }
  };
}

/* ---------- search ---------- */
const sInput = $("#searchInput"), sDrop = $("#searchDrop");
let sTimer;
sInput.addEventListener("input", () => {
  clearTimeout(sTimer);
  sTimer = setTimeout(() => {
    state.q = sInput.value; render();
    if (!state.q.trim()) { sDrop.classList.remove("open"); return; }
    const list = filtered().slice(0, 6);
    sDrop.innerHTML = list.length ? list.map(p => `<div class="sd-item" data-open="${p.id}"><span class="ic">${pic(p)}</span>
      <div><b>${esc(p.name)}</b><small>${esc(p.form)}</small></div><span class="pr">${fmt(p.price)}</span></div>`).join("")
      : `<div class="sd-empty">Topilmadi. <a href="#consult" class="link">Farmatsevtdan so'rang →</a></div>`;
    sDrop.classList.add("open");
  }, 150);
});
sInput.addEventListener("keydown", e => { if (e.key === "Enter") { sDrop.classList.remove("open"); $("#catalog").scrollIntoView(); } });
document.addEventListener("click", e => { if (!e.target.closest(".search")) sDrop.classList.remove("open"); });

/* ---------- prescription upload ---------- */
let rxImage = null;
const rxFile = $("#rxFile"), rxDrop = $("#rxDrop");
function loadRx(file) {
  if (!file || !/image\/(jpeg|png)/.test(file.type)) return toast("Faqat JPG yoki PNG rasm", true);
  const img = new Image();
  img.onload = () => {
    // Rasmni siqib yuboramiz (tezroq yuklanadi)
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = img.width * k; c.height = img.height * k;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    rxImage = c.toDataURL("image/jpeg", 0.85);
    $("#rxPreview").src = rxImage; $("#rxPreview").hidden = false; $("#rxDropIn").hidden = true;
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
}
rxFile.addEventListener("change", () => loadRx(rxFile.files[0]));
["dragover", "dragenter"].forEach(ev => rxDrop.addEventListener(ev, e => { e.preventDefault(); rxDrop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => rxDrop.addEventListener(ev, () => rxDrop.classList.remove("over")));
rxDrop.addEventListener("drop", e => { e.preventDefault(); loadRx(e.dataTransfer.files[0]); });
$("#rxForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target;
  if (!rxImage) return toast("Avval retsept rasmini tanlang", true);
  if (!validate(f)) return;
  const btn = $("button", f); btn.disabled = true; btn.textContent = "Yuborilmoqda…";
  try {
    await api("/api/prescription", { name: f.name.value, phone: f.phone.value, comment: f.comment.value, image: rxImage });
    store.set("profile", { ...profile(), name: f.name.value, phone: f.phone.value });
    toast("Retsept yuborildi! Farmatsevt tez orada qo'ng'iroq qiladi ✓");
    f.comment.value = ""; rxImage = null; $("#rxPreview").hidden = true; $("#rxDropIn").hidden = false; rxFile.value = "";
  } catch (err) { toast(err.message, true); }
  btn.disabled = false; btn.textContent = "Retseptni yuborish";
});

/* ---------- consultation ---------- */
$("#consultForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target;
  if (!validate(f)) return;
  const btn = $("button", f); btn.disabled = true;
  try {
    await api("/api/consult", Object.fromEntries(new FormData(f)));
    store.set("profile", { ...profile(), name: f.name.value, phone: f.phone.value });
    toast("Savolingiz yuborildi — farmatsevt javob beradi ✓"); f.question.value = "";
  } catch (err) { toast(err.message, true); }
  btn.disabled = false;
});

/* ---------- dose reminders ---------- */
let reminders = store.get("reminders", []);
function renderReminders() {
  $("#reminderList").innerHTML = reminders.map((r, i) =>
    `<li><b>${esc(r.time)}</b><span>💊 ${esc(r.med)}</span><button data-ri="${i}" aria-label="O'chirish">✕</button></li>`).join("");
}
$("#reminderList").addEventListener("click", e => {
  const b = e.target.closest("[data-ri]"); if (!b) return;
  reminders.splice(+b.dataset.ri, 1); store.set("reminders", reminders); renderReminders();
});
$("#reminderForm").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target;
  reminders.push({ med: f.med.value.trim(), time: f.time.value });
  reminders.sort((a, b) => a.time.localeCompare(b.time));
  store.set("reminders", reminders); renderReminders(); f.reset();
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
  toast("Eslatma qo'shildi ⏰");
});
const fired = new Set();
setInterval(() => {
  const now = new Date(), hm = now.toTimeString().slice(0, 5), key = now.toDateString() + hm;
  reminders.filter(r => r.time === hm && !fired.has(key + r.med)).forEach(r => {
    fired.add(key + r.med);
    const msg = `💊 Dori ichish vaqti: ${r.med}`;
    if ("Notification" in window && Notification.permission === "granted") new Notification("Shifo+ eslatma", { body: msg });
    toast(msg);
  });
}, 20000);
renderReminders();

/* ---------- telegram link ---------- */
fetch("/api/bot").then(r => r.json()).then(j => { if (j.username) $("#tgLink").href = "https://t.me/" + j.username; }).catch(() => {});

/* ---------- rasm mualliflari (CC litsenziya talabi) ---------- */
document.getElementById("creditsLink").addEventListener("click", async e => {
  e.preventDefault();
  const c = await fetch("img/credits.json").then(r => r.json());
  openModal(`<div class="m-pad"><h3>Rasm mualliflari</h3><p>Mahsulot rasmlari Wikimedia Commons'dan erkin litsenziyalar asosida olingan, fonlari oqqa almashtirilgan. Rasmlar mahsulotni tasvirlash uchun.</p>
    <ul class="credits">${Object.entries(c).map(([id, x]) => `<li><b>${esc(byId(id)?.name || id)}</b>: <a href="${esc(x.page)}" target="_blank" rel="noopener">${esc(x.title)}</a>, ${esc(x.author || "noma'lum muallif")}, ${esc(x.license)}</li>`).join("")}</ul></div>`);
});
