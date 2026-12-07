// Telegram webhook: bot xabarlari va tugmalari shu yerga keladi.
// Bir martalik sozlash: https://SAYT.netlify.app/api/telegram?setup=ADMIN_PASSWORD
import {
  env, json, tg, store, esc, fmt, now, STATUS, getAdmins, addAdmin, orderText, statusKeyboard, allOrders, webhookSecret,
} from "../lib/shared.mjs";

export default async req => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const pw = env("ADMIN_PASSWORD");
    if (!pw || url.searchParams.get("setup") !== pw) return json({ ok: false, error: "Ruxsat yo'q" }, 403);
    const hook = `${url.origin}/api/telegram`;
    const r = await tg("setWebhook", {
      url: hook, secret_token: await webhookSecret(), allowed_updates: ["message", "callback_query"], drop_pending_updates: false,
    });
    return json({ ok: !!r?.ok, webhook: hook, telegram: r?.description });
  }

  if (req.headers.get("x-telegram-bot-api-secret-token") !== await webhookSecret())
    return new Response("forbidden", { status: 403 });

  try {
    await handle(await req.json(), url.origin);
  } catch (e) {
    console.log("update xato:", e.message);
  }
  // Telegram har doim 200 olishi kerak, aks holda qayta-qayta yuboradi
  return new Response("ok");
};

async function handle(u, origin) {
  const admins = await getAdmins();

  if (u.callback_query) {
    const cq = u.callback_query;
    const chatId = cq.message.chat.id;
    const [, id, st] = String(cq.data || "").split(":");
    if (!admins.includes(chatId) || !STATUS[st]) {
      return tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Ruxsat yo'q" });
    }
    const s = store("orders");
    const o = await s.get(id, { type: "json" });
    if (o) {
      o.status = st;
      (o.history ||= []).push({ status: st, at: now() });
      await s.setJSON(id, o);
      await tg("editMessageText", {
        chat_id: chatId, message_id: cq.message.message_id, text: orderText(o), parse_mode: "HTML", reply_markup: statusKeyboard(id),
      });
    }
    return tg("answerCallbackQuery", { callback_query_id: cq.id, text: o ? STATUS[st] : "Topilmadi" });
  }

  const msg = u.message || {};
  const text = String(msg.text || "").trim();
  const chatId = msg.chat?.id;
  if (!chatId) return;
  const send = (t, extra = {}) => tg("sendMessage", { chat_id: chatId, text: t, parse_mode: "HTML", ...extra });

  if (text.startsWith("/admin")) {
    const pw = env("ADMIN_PASSWORD");
    if (pw && text.slice(6).trim() === pw) {
      await addAdmin(chatId);
      return send("✅ Siz admin sifatida ro'yxatdan o'tdingiz.\nBuyurtmalar, retseptlar va savollar shu yerga keladi.\n\n/orders: oxirgi 10 ta buyurtma\n/stats: statistika");
    }
    return send("❌ Parol noto'g'ri.");
  }

  if (text === "/orders" && admins.includes(chatId)) {
    const list = (await allOrders()).slice(-10);
    if (!list.length) return send("Hozircha buyurtma yo'q.");
    for (const o of list) await send(orderText(o), { reply_markup: statusKeyboard(o.id) });
    return;
  }

  if (text === "/stats" && admins.includes(chatId)) {
    const list = await allOrders();
    const today = now().slice(0, 10);
    const sum = arr => fmt(arr.filter(o => o.status !== "cancelled").reduce((s, o) => s + o.total, 0));
    const t = list.filter(o => o.created.startsWith(today));
    return send(`📊 <b>Statistika</b>\n\nBugun: ${t.length} ta buyurtma, ${sum(t)}\nJami: ${list.length} ta buyurtma, ${sum(list)}`);
  }

  if (text.startsWith("/start")) {
    return send(`💊 <b>Shifo+ onlayn dorixonasiga xush kelibsiz!</b>\n\nDori-darmonlarni saytimiz orqali buyurtma qiling, tez yetkazib beramiz.\n🌐 Sayt: ${esc(origin)}\n📞 Call-markaz: +998 71 200-00-00\n\nBuyurtma holatini bilish uchun buyurtma raqamini yuboring (masalan: <code>SH-1A2B3C</code>).`);
  }

  if (/^SH-[A-Z0-9]{6}$/i.test(text)) {
    const o = await store("orders").get(text.toUpperCase(), { type: "json" });
    return send(o ? `Buyurtma #${o.id}: ${STATUS[o.status]}\nJami: ${fmt(o.total)}` : "Bunday buyurtma topilmadi.");
  }
}

export const config = { path: "/api/telegram" };
