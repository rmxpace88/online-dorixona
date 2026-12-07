#!/usr/bin/env python3
"""
Shifo+ onlayn dorixona — backend server.
Faqat Python standart kutubxonasi ishlatiladi (pip install shart emas).

Ishga tushirish:  python3 server.py
Sayt:             http://localhost:8000
"""
import base64
import html
import json
import os
import re
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE = Path(__file__).resolve().parent
PUBLIC = BASE / "public"
DATA = BASE / "data"
DATA.mkdir(exist_ok=True)
ORDERS_FILE = DATA / "orders.json"
ADMINS_FILE = DATA / "admins.json"
LOCK = threading.Lock()


# ---------------------------------------------------------------- config
def load_env():
    env_path = BASE / ".env"
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())


load_env()
BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
SITE_URL = os.environ.get("SITE_URL", "http://localhost:8000")
PORT = int(os.environ.get("PORT", "8000"))
BOT_USERNAME = ""
TG_API = f"https://api.telegram.org/bot{BOT_TOKEN}"


def make_ssl_context():
    """Standart sertifikatlar + macOS keychain sertifikatlari (proksi/filtrli tarmoqlar uchun)."""
    ctx = ssl.create_default_context()
    if sys.platform == "darwin":
        try:
            pem = subprocess.run(
                ["security", "find-certificate", "-a", "-p", "/Library/Keychains/System.keychain",
                 "/System/Library/Keychains/SystemRootCertificates.keychain"],
                capture_output=True, text=True, timeout=10).stdout
            if pem:
                ctx.load_verify_locations(cadata=pem)
        except Exception as ex:  # noqa: BLE001
            print(f"[ssl] keychain o'qilmadi: {ex}")
    return ctx


SSL_CTX = make_ssl_context()

PRODUCTS = {p["id"]: p for p in json.loads((PUBLIC / "products.json").read_text(encoding="utf-8"))}

STATUS_LABELS = {
    "new": "🆕 Yangi",
    "accepted": "✅ Qabul qilindi",
    "delivering": "🚚 Yo'lda",
    "done": "📦 Yetkazildi",
    "cancelled": "❌ Bekor qilindi",
}


# ---------------------------------------------------------------- storage
def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def write_json(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def get_admins():
    ids = set(read_json(ADMINS_FILE, []))
    for x in os.environ.get("ADMIN_CHAT_IDS", "").split(","):
        if x.strip().lstrip("-").isdigit():
            ids.add(int(x.strip()))
    return sorted(ids)


def add_admin(chat_id):
    with LOCK:
        ids = set(read_json(ADMINS_FILE, []))
        ids.add(chat_id)
        write_json(ADMINS_FILE, sorted(ids))


# ---------------------------------------------------------------- telegram
def tg(method, payload=None, timeout=15):
    if not BOT_TOKEN:
        return None
    data = json.dumps(payload or {}).encode()
    req = urllib.request.Request(f"{TG_API}/{method}", data=data,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        print(f"[telegram] {method} xato: {e.code} {e.read()[:300]!r}")
    except Exception as e:  # noqa: BLE001
        print(f"[telegram] {method} xato: {e}")
    return None


def tg_photo(chat_id, photo_bytes, filename, caption):
    boundary = uuid.uuid4().hex
    parts = []
    for name, value in (("chat_id", str(chat_id)), ("caption", caption), ("parse_mode", "HTML")):
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="{filename}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n".encode() + photo_bytes + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request(f"{TG_API}/sendPhoto", data=b"".join(parts),
                                 headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    try:
        with urllib.request.urlopen(req, timeout=30, context=SSL_CTX) as r:
            return json.loads(r.read())
    except Exception as e:  # noqa: BLE001
        print(f"[telegram] sendPhoto xato: {e}")
    return None


def notify_admins(text, markup=None, photo=None):
    admins = get_admins()
    if not admins:
        print("[telegram] Admin yo'q! Botga '/admin <parol>' deb yozing.")
        return False
    ok = False
    for cid in admins:
        if photo:
            res = tg_photo(cid, photo[0], photo[1], text[:1024])
        else:
            payload = {"chat_id": cid, "text": text, "parse_mode": "HTML",
                       "disable_web_page_preview": True}
            if markup:
                payload["reply_markup"] = markup
            res = tg("sendMessage", payload)
        ok = ok or bool(res and res.get("ok"))
    return ok


def status_keyboard(order_id):
    return {"inline_keyboard": [
        [{"text": "✅ Qabul", "callback_data": f"st:{order_id}:accepted"},
         {"text": "🚚 Yo'lda", "callback_data": f"st:{order_id}:delivering"}],
        [{"text": "📦 Yetkazildi", "callback_data": f"st:{order_id}:done"},
         {"text": "❌ Bekor", "callback_data": f"st:{order_id}:cancelled"}],
    ]}


def e(s):
    return html.escape(str(s or ""))


def fmt_sum(n):
    return f"{int(n):,}".replace(",", " ") + " so'm"


def order_text(o):
    lines = [
        f"🛒 <b>Yangi buyurtma #{o['id']}</b>",
        f"Holat: {STATUS_LABELS.get(o['status'], o['status'])}",
        "",
        f"👤 <b>{e(o['name'])}</b>",
        f"📞 {e(o['phone'])}",
        f"🚚 {'Yetkazib berish' if o['delivery'] == 'delivery' else 'Dorixonadan olib ketish'}",
    ]
    if o["delivery"] == "delivery":
        lines.append(f"📍 {e(o['address'])}")
    lines.append(f"💳 To'lov: {e(o['payment'])}")
    if o.get("comment"):
        lines.append(f"💬 {e(o['comment'])}")
    lines += ["", "<b>Mahsulotlar:</b>"]
    for it in o["items"]:
        rx = " 🧾Rx" if it.get("rx") else ""
        lines.append(f"• {e(it['name'])}{rx} × {it['qty']} = {fmt_sum(it['price'] * it['qty'])}")
    lines += ["", f"Mahsulotlar: {fmt_sum(o['subtotal'])}",
              f"Yetkazish: {fmt_sum(o['shipping'])}",
              f"💰 <b>Jami: {fmt_sum(o['total'])}</b>",
              f"🕒 {o['created']}"]
    if any(it.get("rx") for it in o["items"]):
        lines.append("\n⚠️ <i>Retseptli dori bor — retseptni tekshiring!</i>")
    return "\n".join(lines)


def handle_update(u):
    if "callback_query" in u:
        cq = u["callback_query"]
        chat_id = cq["message"]["chat"]["id"]
        data = cq.get("data", "")
        if chat_id not in get_admins() or not data.startswith("st:"):
            tg("answerCallbackQuery", {"callback_query_id": cq["id"], "text": "Ruxsat yo'q"})
            return
        _, oid, st = data.split(":", 2)
        with LOCK:
            orders = read_json(ORDERS_FILE, [])
            order = next((o for o in orders if o["id"] == oid), None)
            if order and st in STATUS_LABELS:
                order["status"] = st
                order.setdefault("history", []).append(
                    {"status": st, "at": datetime.now().strftime("%Y-%m-%d %H:%M")})
                write_json(ORDERS_FILE, orders)
        if order:
            tg("editMessageText", {"chat_id": chat_id, "message_id": cq["message"]["message_id"],
                                   "text": order_text(order), "parse_mode": "HTML",
                                   "reply_markup": status_keyboard(oid)})
        tg("answerCallbackQuery", {"callback_query_id": cq["id"],
                                   "text": STATUS_LABELS.get(st, "OK") if order else "Topilmadi"})
        return

    msg = u.get("message") or {}
    text = (msg.get("text") or "").strip()
    chat_id = msg.get("chat", {}).get("id")
    if not chat_id:
        return

    if text.startswith("/admin"):
        pw = text[len("/admin"):].strip()
        if ADMIN_PASSWORD and pw == ADMIN_PASSWORD:
            add_admin(chat_id)
            tg("sendMessage", {"chat_id": chat_id, "parse_mode": "HTML",
                               "text": "✅ Siz admin sifatida ro'yxatdan o'tdingiz.\n"
                                       "Endi barcha buyurtmalar, konsultatsiya va retseptlar shu yerga keladi.\n\n"
                                       "Buyruqlar:\n/orders — oxirgi 10 ta buyurtma\n/stats — statistika"})
        else:
            tg("sendMessage", {"chat_id": chat_id, "text": "❌ Parol noto'g'ri."})
    elif text == "/orders" and chat_id in get_admins():
        orders = read_json(ORDERS_FILE, [])[-10:]
        if not orders:
            tg("sendMessage", {"chat_id": chat_id, "text": "Hozircha buyurtma yo'q."})
        for o in orders:
            tg("sendMessage", {"chat_id": chat_id, "text": order_text(o), "parse_mode": "HTML",
                               "reply_markup": status_keyboard(o["id"])})
    elif text == "/stats" and chat_id in get_admins():
        orders = read_json(ORDERS_FILE, [])
        today = datetime.now().strftime("%Y-%m-%d")
        t_orders = [o for o in orders if o["created"].startswith(today)]
        tg("sendMessage", {"chat_id": chat_id, "parse_mode": "HTML", "text":
            f"📊 <b>Statistika</b>\n\nBugun: {len(t_orders)} ta buyurtma, "
            f"{fmt_sum(sum(o['total'] for o in t_orders if o['status'] != 'cancelled'))}\n"
            f"Jami: {len(orders)} ta buyurtma, "
            f"{fmt_sum(sum(o['total'] for o in orders if o['status'] != 'cancelled'))}"})
    elif text.startswith("/start"):
        tg("sendMessage", {"chat_id": chat_id, "parse_mode": "HTML", "text":
            "💊 <b>Shifo+ onlayn dorixonasiga xush kelibsiz!</b>\n\n"
            "Dori-darmonlarni saytimiz orqali buyurtma qiling — tez yetkazib beramiz.\n"
            f"🌐 Sayt: {SITE_URL}\n📞 Call-markaz: +998 71 200-00-00\n\n"
            "Buyurtma holatini bilish uchun buyurtma raqamini yuboring (masalan: <code>SH-1A2B3C</code>)."})
    elif re.fullmatch(r"SH-[A-Z0-9]{6}", text.upper()):
        o = next((o for o in read_json(ORDERS_FILE, []) if o["id"] == text.upper()), None)
        tg("sendMessage", {"chat_id": chat_id, "text":
            f"Buyurtma #{o['id']}: {STATUS_LABELS.get(o['status'])}\nJami: {fmt_sum(o['total'])}"
            if o else "Bunday buyurtma topilmadi."})


def bot_polling():
    if not BOT_TOKEN:
        print("[telegram] BOT_TOKEN yo'q — bot o'chiq.")
        return
    global BOT_USERNAME
    me = tg("getMe")
    if me and me.get("ok"):
        BOT_USERNAME = me["result"]["username"]
        print(f"[telegram] Bot ulandi: @{BOT_USERNAME}")
    info = tg("getWebhookInfo") or {}
    if info.get("result", {}).get("url"):
        print(f"[telegram] Webhook o'rnatilgan ({info['result']['url']}): bot Netlify'da ishlaydi, lokal polling o'chiq.")
        return
    offset = 0
    while True:
        res = tg("getUpdates", {"offset": offset, "timeout": 30,
                                "allowed_updates": ["message", "callback_query"]}, timeout=40)
        if not res or not res.get("ok"):
            time.sleep(5)
            continue
        for u in res["result"]:
            offset = u["update_id"] + 1
            try:
                handle_update(u)
            except Exception as ex:  # noqa: BLE001
                print(f"[telegram] update xato: {ex}")


# ---------------------------------------------------------------- http
RATE = {}


def rate_limited(ip, limit=10, window=60):
    now = time.time()
    hits = [t for t in RATE.get(ip, []) if now - t < window]
    hits.append(now)
    RATE[ip] = hits
    return len(hits) > limit


PHONE_RE = re.compile(r"^\+?998[\s\-]?\(?\d{2}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}$")


def clean(s, n=300):
    return str(s or "").strip()[:n]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(PUBLIC), **kw)

    def log_message(self, fmt, *args):
        pass

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_body(self, max_len=8 * 1024 * 1024):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > max_len:
            return None
        try:
            return json.loads(self.rfile.read(n))
        except json.JSONDecodeError:
            return None

    def do_GET(self):
        if self.path == "/api/bot":
            return self.send_json(200, {"username": BOT_USERNAME})
        m = re.fullmatch(r"/api/order/(sh-[a-z0-9]{6})", self.path.split("?")[0], re.IGNORECASE)
        if m:
            o = next((o for o in read_json(ORDERS_FILE, []) if o["id"] == m.group(1).upper()), None)
            if not o:
                return self.send_json(404, {"ok": False, "error": "Buyurtma topilmadi"})
            return self.send_json(200, {"ok": True, "order": {
                "id": o["id"], "status": o["status"], "statusLabel": STATUS_LABELS[o["status"]],
                "total": o["total"], "created": o["created"], "history": o.get("history", []),
                "items": [{"name": i["name"], "qty": i["qty"]} for i in o["items"]]}})
        if self.path.startswith("/data") or self.path.startswith("/.env"):
            return self.send_error(404)
        return super().do_GET()

    def do_POST(self):
        ip = self.client_address[0]
        if rate_limited(ip):
            return self.send_json(429, {"ok": False, "error": "Juda ko'p so'rov. Birozdan so'ng urinib ko'ring."})
        body = self.read_body()
        if body is None:
            return self.send_json(400, {"ok": False, "error": "Noto'g'ri so'rov"})
        route = {"/api/order": self.api_order, "/api/consult": self.api_consult,
                 "/api/prescription": self.api_prescription, "/api/notify": self.api_notify}
        fn = route.get(self.path)
        if not fn:
            return self.send_json(404, {"ok": False, "error": "Topilmadi"})
        return fn(body)

    # --- buyurtma
    def api_order(self, b):
        name, phone = clean(b.get("name"), 80), clean(b.get("phone"), 30)
        delivery = "pickup" if b.get("delivery") == "pickup" else "delivery"
        address = clean(b.get("address"), 300)
        if len(name) < 2 or not PHONE_RE.match(phone):
            return self.send_json(400, {"ok": False, "error": "Ism va telefon raqamini to'g'ri kiriting"})
        if delivery == "delivery" and len(address) < 5:
            return self.send_json(400, {"ok": False, "error": "Manzilni kiriting"})
        items = []
        for it in (b.get("items") or [])[:50]:
            p = PRODUCTS.get(it.get("id"))
            qty = int(it.get("qty") or 0) if str(it.get("qty", "")).isdigit() else 0
            if p and 0 < qty <= 20:
                # Narx har doim serverdagi katalogdan olinadi (brauzerdagi narxga ishonilmaydi)
                items.append({"id": p["id"], "name": p["name"], "price": p["price"], "qty": qty, "rx": p["rx"]})
        if not items:
            return self.send_json(400, {"ok": False, "error": "Savat bo'sh"})
        subtotal = sum(i["price"] * i["qty"] for i in items)
        shipping = 0 if delivery == "pickup" or subtotal >= 150000 else 15000
        order = {
            "id": "SH-" + uuid.uuid4().hex[:6].upper(),
            "name": name, "phone": phone, "delivery": delivery, "address": address,
            "payment": {"cash": "Naqd", "card": "Karta orqali (kuryerga)", "click": "Click / Payme"}
                .get(b.get("payment"), "Naqd"),
            "comment": clean(b.get("comment"), 500),
            "items": items, "subtotal": subtotal, "shipping": shipping, "total": subtotal + shipping,
            "status": "new", "created": datetime.now().strftime("%Y-%m-%d %H:%M"),
            "history": [{"status": "new", "at": datetime.now().strftime("%Y-%m-%d %H:%M")}],
        }
        with LOCK:
            orders = read_json(ORDERS_FILE, [])
            orders.append(order)
            write_json(ORDERS_FILE, orders)
        sent = notify_admins(order_text(order), status_keyboard(order["id"]))
        self.send_json(200, {"ok": True, "orderId": order["id"], "total": order["total"], "telegram": sent})

    # --- farmatsevt konsultatsiyasi
    def api_consult(self, b):
        name, phone, q = clean(b.get("name"), 80), clean(b.get("phone"), 30), clean(b.get("question"), 1000)
        if len(name) < 2 or not PHONE_RE.match(phone) or len(q) < 3:
            return self.send_json(400, {"ok": False, "error": "Barcha maydonlarni to'ldiring"})
        text = (f"👩‍⚕️ <b>Farmatsevt konsultatsiyasi</b>\n\n👤 {e(name)}\n📞 {e(phone)}\n"
                f"🎯 Kim uchun: {e(clean(b.get('who'), 60))}\n\n❓ {e(q)}")
        self.send_json(200, {"ok": True, "telegram": notify_admins(text)})

    # --- retsept rasmi
    def api_prescription(self, b):
        name, phone = clean(b.get("name"), 80), clean(b.get("phone"), 30)
        if len(name) < 2 or not PHONE_RE.match(phone):
            return self.send_json(400, {"ok": False, "error": "Ism va telefonni kiriting"})
        try:
            raw = base64.b64decode(str(b.get("image", "")).split(",", 1)[-1], validate=True)
        except Exception:  # noqa: BLE001
            return self.send_json(400, {"ok": False, "error": "Rasm o'qilmadi"})
        if not raw or len(raw) > 6 * 1024 * 1024 or not (raw[:3] == b"\xff\xd8\xff" or raw[:8] == b"\x89PNG\r\n\x1a\n"):
            return self.send_json(400, {"ok": False, "error": "Faqat JPG yoki PNG, 6 MB gacha"})
        caption = (f"🧾 <b>Retsept yuborildi</b>\n\n👤 {e(name)}\n📞 {e(phone)}\n"
                   f"💬 {e(clean(b.get('comment'), 500))}")
        ext = "png" if raw[:4] == b"\x89PNG" else "jpg"
        self.send_json(200, {"ok": True, "telegram": notify_admins(caption, photo=(raw, f"retsept.{ext}"))})

    # --- "Kelganda xabar bering"
    def api_notify(self, b):
        p = PRODUCTS.get(b.get("id"))
        phone = clean(b.get("phone"), 30)
        if not p or not PHONE_RE.match(phone):
            return self.send_json(400, {"ok": False, "error": "Telefon raqamini to'g'ri kiriting"})
        text = f"🔔 <b>Mahsulot so'raldi</b>\n\n💊 {e(p['name'])} (omborda yo'q)\n📞 {e(phone)}"
        self.send_json(200, {"ok": True, "telegram": notify_admins(text)})


if __name__ == "__main__":
    sys.stdout.reconfigure(line_buffering=True)
    threading.Thread(target=bot_polling, daemon=True).start()
    print(f"Shifo+ dorixona: http://localhost:{PORT}")
    if not get_admins():
        print(f"⚠️  Telegramda botga  /admin {ADMIN_PASSWORD}  deb yozing — buyurtmalar sizga keladi.")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
