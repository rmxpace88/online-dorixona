# Shifo+ — premium onlayn dorixona

## Ishga tushirish
```bash
cd "/Users/stu01/online dorixona "
python3 server.py
```
Brauzerda oching: http://localhost:8000 (qo'shimcha kutubxona o'rnatish shart emas).

## Telegram botni ulash (bir marta)
1. Telegramda **@ddorixona_bot** ni oching.
2. `/admin <parol>` deb yozing (parol `.env` faylidagi `ADMIN_PASSWORD`).
3. Shundan keyin barcha buyurtmalar, retsept rasmlari va savollar sizga keladi.

Botdagi buyruqlar: `/orders` (oxirgi 10 ta buyurtma), `/stats` (statistika).
Buyurtma ostidagi tugmalar (✅ Qabul, 🚚 Yo'lda, 📦 Yetkazildi, ❌ Bekor) holatni o'zgartiradi, mijoz esa holatni saytda ko'radi.

## Fayllar
- `server.py`: backend va Telegram bot
- `.env`: bot tokeni va admin paroli (**hech kimga bermang**)
- `public/products.json`: mahsulotlar (narx, yosh, jins, retsept). Shu yerda tahrirlang.
- `data/orders.json`: buyurtmalar (avtomatik yaratiladi)

Yosh kodlari: `baby` 0–3, `kid` 4–12, `teen` 13–17, `adult` 18–59, `senior` 60+.
Jins: `all`, `female`, `male`.

## Birinchi sozlash (GitHub'dan yuklab olgandan keyin)
```bash
cp .env.example .env      # keyin .env ichiga bot tokeni va parolni yozing
python3 server.py
```

Fon olib tashlovchi dasturni kompilyatsiya qilish (macOS):
```bash
swiftc -O tools/removebg.swift -o tools/removebg
```

## Netlify'ga joylash
Netlify'da `server.py` ishlamaydi. U yerda backend `netlify/functions/` papkasidagi funksiyalar bilan ishlaydi, buyurtmalar esa Netlify Blobs omborida saqlanadi.

1. app.netlify.com → **Add new site → Import an existing project → GitHub** → `online-dorixona` reposini tanlang (sozlamalar `netlify.toml` dan avtomatik olinadi) → **Deploy**.
2. **Site configuration → Environment variables** bo'limiga qo'shing: `BOT_TOKEN`, `ADMIN_PASSWORD`, `ADMIN_CHAT_IDS` (masalan `8154578144`). Keyin **Deploys → Trigger deploy**.
3. Botni saytga ulash uchun brauzerda bir marta oching: `https://SAYTINGIZ.netlify.app/api/telegram?setup=ADMIN_PASSWORD`

Webhook o'rnatilgach, lokal `server.py` botni avtomatik ishlatmaydi (Telegram bot faqat bitta joyda ishlay oladi).
