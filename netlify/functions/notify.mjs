import { json, clean, esc, PHONE_RE, PRODUCTS, readBody, notifyAdmins } from "../lib/shared.mjs";

export default async req => {
  if (req.method !== "POST") return json({ ok: false, error: "Ruxsat etilmagan" }, 405);
  const b = await readBody(req) || {};
  const p = PRODUCTS[b.id], phone = clean(b.phone, 30);
  if (!p || !PHONE_RE.test(phone)) return json({ ok: false, error: "Telefon raqamini to'g'ri kiriting" }, 400);
  const text = `🔔 <b>Mahsulot so'raldi</b>\n\n💊 ${esc(p.name)} (omborda yo'q)\n📞 ${esc(phone)}`;
  return json({ ok: true, telegram: await notifyAdmins(text) });
};

export const config = { path: "/api/notify" };
