import { PRODUCTS, STATUS, json, store, clean, PHONE_RE, now, readBody, notifyAdmins, orderText, statusKeyboard } from "../lib/shared.mjs";

const PAYMENT = { cash: "Naqd", card: "Karta orqali (kuryerga)", click: "Click / Payme" };

export default async (req, context) => {
  // Buyurtma holatini ko'rish: GET /api/order/SH-XXXXXX
  if (req.method === "GET") {
    const id = String(context.params?.id || "").toUpperCase();
    if (!/^SH-[A-Z0-9]{6}$/.test(id)) return json({ ok: false, error: "Buyurtma topilmadi" }, 404);
    const o = await store("orders").get(id, { type: "json" });
    if (!o) return json({ ok: false, error: "Buyurtma topilmadi" }, 404);
    return json({ ok: true, order: {
      id: o.id, status: o.status, statusLabel: STATUS[o.status], total: o.total, created: o.created,
      history: o.history || [], items: o.items.map(i => ({ name: i.name, qty: i.qty })) } });
  }
  if (req.method !== "POST") return json({ ok: false, error: "Ruxsat etilmagan" }, 405);

  const b = await readBody(req);
  if (!b) return json({ ok: false, error: "Noto'g'ri so'rov" }, 400);
  const name = clean(b.name, 80), phone = clean(b.phone, 30), address = clean(b.address, 300);
  const delivery = b.delivery === "pickup" ? "pickup" : "delivery";
  if (name.length < 2 || !PHONE_RE.test(phone)) return json({ ok: false, error: "Ism va telefon raqamini to'g'ri kiriting" }, 400);
  if (delivery === "delivery" && address.length < 5) return json({ ok: false, error: "Manzilni kiriting" }, 400);

  const items = [];
  for (const it of (Array.isArray(b.items) ? b.items : []).slice(0, 50)) {
    const p = PRODUCTS[it?.id];
    const qty = Number.parseInt(it?.qty, 10);
    // Narx har doim serverdagi katalogdan olinadi
    if (p && qty > 0 && qty <= 20) items.push({ id: p.id, name: p.name, price: p.price, qty, rx: p.rx });
  }
  if (!items.length) return json({ ok: false, error: "Savat bo'sh" }, 400);

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = delivery === "pickup" || subtotal >= 150000 ? 0 : 15000;
  const t = now();
  const order = {
    id: "SH-" + crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase(),
    name, phone, delivery, address, payment: PAYMENT[b.payment] || "Naqd", comment: clean(b.comment, 500),
    items, subtotal, shipping, total: subtotal + shipping, status: "new", created: t,
    history: [{ status: "new", at: t }],
  };
  await store("orders").setJSON(order.id, order);
  const sent = await notifyAdmins(orderText(order), statusKeyboard(order.id));
  return json({ ok: true, orderId: order.id, total: order.total, telegram: sent });
};

export const config = { path: ["/api/order", "/api/order/:id"] };
