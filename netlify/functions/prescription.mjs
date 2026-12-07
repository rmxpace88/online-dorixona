import { json, clean, esc, PHONE_RE, readBody, notifyAdmins } from "../lib/shared.mjs";

export default async req => {
  if (req.method !== "POST") return json({ ok: false, error: "Ruxsat etilmagan" }, 405);
  const b = await readBody(req) || {};
  const name = clean(b.name, 80), phone = clean(b.phone, 30);
  if (name.length < 2 || !PHONE_RE.test(phone)) return json({ ok: false, error: "Ism va telefonni kiriting" }, 400);
  let bytes;
  try { bytes = Buffer.from(String(b.image || "").split(",").pop(), "base64"); } catch { bytes = null; }
  const isJpg = bytes && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!bytes?.length || bytes.length > 4.5 * 1024 * 1024 || !(isJpg || isPng))
    return json({ ok: false, error: "Faqat JPG yoki PNG rasm" }, 400);
  const caption = `🧾 <b>Retsept yuborildi</b>\n\n👤 ${esc(name)}\n📞 ${esc(phone)}\n💬 ${esc(clean(b.comment, 500))}`;
  const sent = await notifyAdmins(caption, null, { bytes, name: isPng ? "retsept.png" : "retsept.jpg" });
  return json({ ok: true, telegram: sent });
};

export const config = { path: "/api/prescription" };
