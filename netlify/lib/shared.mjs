// Netlify Functions uchun umumiy yordamchi kod
import { getStore } from "@netlify/blobs";
import products from "../../public/products.json";

export const env = k => (globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "");
export const PRODUCTS = Object.fromEntries(products.map(p => [p.id, p]));

export const STATUS = {
  new: "🆕 Yangi",
  accepted: "✅ Qabul qilindi",
  delivering: "🚚 Yo'lda",
  done: "📦 Yetkazildi",
  cancelled: "❌ Bekor qilindi",
};

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8" } });

export const store = name => getStore({ name, consistency: "strong" });

export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const fmt = n => Math.round(n).toLocaleString("en-US").replace(/,/g, " ") + " so'm";
export const clean = (s, n = 300) => String(s ?? "").trim().slice(0, n);
export const PHONE_RE = /^\+?998[\s-]?\(?\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}$/;
// Toshkent vaqti, masalan "2026-12-07 14:30"
export const now = () => new Date().toLocaleString("sv-SE", { timeZone: "Asia/Tashkent" }).slice(0, 16);

export async function readBody(req) {
  try { return await req.json(); } catch { return null; }
}

/* ---------------- Telegram ---------------- */
export async function tg(method, payload = {}) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${env("BOT_TOKEN")}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    });
    const j = await r.json();
    if (!j.ok) console.log(`[telegram] ${method}:`, j.description);
    return j;
  } catch (e) {
    console.log(`[telegram] ${method} xato:`, e.message);
    return null;
  }
}

async function tgPhoto(chatId, bytes, filename, caption) {
  const fd = new FormData();
  fd.append("chat_id", String(chatId));
  fd.append("caption", caption.slice(0, 1024));
  fd.append("parse_mode", "HTML");
  fd.append("photo", new Blob([bytes]), filename);
  try {
    const r = await fetch(`https://api.telegram.org/bot${env("BOT_TOKEN")}/sendPhoto`, { method: "POST", body: fd });
    return await r.json();
  } catch (e) {
    console.log("[telegram] sendPhoto xato:", e.message);
    return null;
  }
}

// Webhook so'rovlari haqiqatan Telegramdan kelganini tekshirish uchun maxfiy kalit (tokendan hosil qilinadi)
export async function webhookSecret() {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("shifo-webhook:" + env("BOT_TOKEN")));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

export async function getAdmins() {
  const ids = new Set((await store("config").get("admins", { type: "json" })) || []);
  for (const x of env("ADMIN_CHAT_IDS").split(",")) if (/^-?\d+$/.test(x.trim())) ids.add(Number(x.trim()));
  return [...ids];
}

export async function addAdmin(id) {
  const s = store("config");
  const ids = new Set((await s.get("admins", { type: "json" })) || []);
  ids.add(id);
  await s.setJSON("admins", [...ids]);
}

export async function notifyAdmins(text, markup, photo) {
  const admins = await getAdmins();
  if (!admins.length) { console.log("Admin yo'q: botga /admin <parol> deb yozing"); return false; }
  const res = await Promise.all(admins.map(id => photo
    ? tgPhoto(id, photo.bytes, photo.name, text)
    : tg("sendMessage", { chat_id: id, text, parse_mode: "HTML", disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) })));
  return res.some(r => r?.ok);
}

export const statusKeyboard = id => ({
  inline_keyboard: [
    [{ text: "✅ Qabul", callback_data: `st:${id}:accepted` }, { text: "🚚 Yo'lda", callback_data: `st:${id}:delivering` }],
    [{ text: "📦 Yetkazildi", callback_data: `st:${id}:done` }, { text: "❌ Bekor", callback_data: `st:${id}:cancelled` }],
  ],
});

export function orderText(o) {
  const L = [
    `🛒 <b>Buyurtma #${o.id}</b>`,
    `Holat: ${STATUS[o.status] || o.status}`,
    "",
    `👤 <b>${esc(o.name)}</b>`,
    `📞 ${esc(o.phone)}`,
    `🚚 ${o.delivery === "delivery" ? "Yetkazib berish" : "Dorixonadan olib ketish"}`,
  ];
  if (o.delivery === "delivery") L.push(`📍 ${esc(o.address)}`);
  L.push(`💳 To'lov: ${esc(o.payment)}`);
  if (o.comment) L.push(`💬 ${esc(o.comment)}`);
  L.push("", "<b>Mahsulotlar:</b>");
  for (const it of o.items) L.push(`• ${esc(it.name)}${it.rx ? " 🧾Rx" : ""} × ${it.qty} = ${fmt(it.price * it.qty)}`);
  L.push("", `Mahsulotlar: ${fmt(o.subtotal)}`, `Yetkazish: ${fmt(o.shipping)}`, `💰 <b>Jami: ${fmt(o.total)}</b>`, `🕒 ${o.created}`);
  if (o.items.some(i => i.rx)) L.push("\n⚠️ <i>Retseptli dori bor — retseptni tekshiring!</i>");
  return L.join("\n");
}

export async function allOrders() {
  const s = store("orders");
  const { blobs } = await s.list();
  const list = await Promise.all(blobs.map(b => s.get(b.key, { type: "json" })));
  return list.filter(Boolean).sort((a, b) => a.created.localeCompare(b.created));
}
