import { json, clean, esc, PHONE_RE, readBody, notifyAdmins } from "../lib/shared.mjs";

export default async req => {
  if (req.method !== "POST") return json({ ok: false, error: "Ruxsat etilmagan" }, 405);
  const b = await readBody(req) || {};
  const name = clean(b.name, 80), phone = clean(b.phone, 30), q = clean(b.question, 1000);
  if (name.length < 2 || !PHONE_RE.test(phone) || q.length < 3) return json({ ok: false, error: "Barcha maydonlarni to'ldiring" }, 400);
  const text = `👩‍⚕️ <b>Farmatsevt konsultatsiyasi</b>\n\n👤 ${esc(name)}\n📞 ${esc(phone)}\n🎯 Kim uchun: ${esc(clean(b.who, 60))}\n\n❓ ${esc(q)}`;
  return json({ ok: true, telegram: await notifyAdmins(text) });
};

export const config = { path: "/api/consult" };
