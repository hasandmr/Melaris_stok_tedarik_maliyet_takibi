# Melaris Halı — Tedarik, Depo, Stok ve Maliyet Yönetimi

Web tabanlı yönetim paneli (Next.js, TypeScript, Tailwind, shadcn/ui, Supabase).

## Özellikler (Aşama 2)

- Giriş / kayıt başvurusu / onay bekleyen kullanıcı akışı
- Rol: yönetici ve standart kullanıcı (RLS + uygulama kontrolleri)
- Panel iskeleti: dashboard, tedarikçiler, ürünler, stok, raporlar, kullanıcılar, denetim
- Melaris logo ve kurumsal zeytin yeşili palet (`#84903C`)
- Veritabanı migration: `profiles`, `suppliers`, `products`, `stock_movements`, `price_history`, `audit_logs`
- Seed tedarikçiler: Puffony, Emka, Valery, Konfor, Caretta, Yasin Kaplan

Ürün Excel aktarımı (1.597 aday) Aşama 3’te yönetici onayıyla yapılacak.

## Yerel çalıştırma

```bash
npm install
cp .env.example .env.local
# Supabase bilgilerini doldurun VEYA boş bırakıp örnek veri modunu kullanın
npm run dev
```

Varsayılan geliştirme adresi: [http://127.0.0.1:3457](http://127.0.0.1:3457)

### Örnek veri modu (Supabase yokken)

`NEXT_PUBLIC_SUPABASE_URL` tanımlı değilse uygulama örnek moda düşer:

| E-posta | Şifre | Rol |
|---------|-------|-----|
| admin@melaris.local | admin123 | Yönetici |
| kullanici@melaris.local | user123 | Standart |
| bekleyen@melaris.local | pending123 | Onay bekleyen |

### Supabase kurulumu

1. Supabase projesi oluşturun.
2. SQL Editor’de `supabase/migrations/20260324120000_init.sql` dosyasını çalıştırın.
3. `.env.local` içine URL, anon key ve **yalnızca sunucuda** `SUPABASE_SERVICE_ROLE_KEY` ekleyin.
4. Authentication → providers: e-posta açık olsun.

`service_role` anahtarını asla istemci koduna veya `NEXT_PUBLIC_` değişkenine koymayın.

## İş kuralları (kilitli)

- Ürün adı = Excel **Stok Kodu** (ölçü dahil; varyant tablosu yok)
- Alış fiyatı = **Total Fiyat** (halının tamamı); **Birim Fiyat** = ₺/m² bilgi
- m² ve Kalite Adı bilgi alanları
- Negatif stok: çıkış tamamen engelli
- Standart kullanıcı stok türleri: giriş / çıkış / iade
- TR arayüz, ₺, tarihler `GG.AA.YYYY`, saat dilimi `Europe/Istanbul`

## Deploy

- Hosting hedefi: Vercel + özel domain (ör. melarishalib2b.com)
- Ortam değişkenlerini Vercel project settings’e ekleyin

## Scriptler

- `npm run dev` — geliştirme sunucusu (port 3457)
- `npm run build` — üretim derlemesi
- `npm run start` — üretim sunucusu
- `npm run lint` — ESLint
