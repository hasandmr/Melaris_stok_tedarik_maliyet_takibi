# Melaris Halı — Tedarik, Depo, Stok ve Maliyet Yönetimi

Web tabanlı yönetim paneli (Next.js, TypeScript, Tailwind, shadcn/ui, Supabase).

## Özellikler

- Giriş / kayıt başvurusu (her zaman **pending**; otomatik admin yok)
- Yönetici paneli: kullanıcı davet, onay/red, şifre sıfırlama, admin yetkisi verme/kaldırma, pasife alma, silme
- Şifre Değiştir: her kullanıcı kendi şifresini değiştirebilir (`/sifre`)
- Ödemeler: TL veya USD (elle girilen kur); kalan borç = alış − ödeme TL karşılığı (Panel / Hesap Özeti)
- USD için Supabase’te `20260330120000_supplier_payments_currency.sql` migration’ını çalıştırın
- Birincil yönetici (`mcdnms27@gmail.com`) düşürülemez / silinemez
- Tedarikçiler, ürünler, stok hareketleri, Excel içe aktarım
- Raporlar: günlük / aylık (günlere göre accordion), filtreler, Excel ve PDF
- Tedarik paneli: Satın Alma (kalem başına müşteri ad soyad), katalog grid/sepet, toplu sipariş, hesap özeti, iade takip, stok takibi
- Siparişlerim: kim adına (ad soyad) görünümü; admin Kayıt Düzelt’te ad soyad düzenleme
- İade takip: e-ticaret iadeleri (kargo, müşteri, ebat, onay/tamamlandı renkleri)
- Stok takibi: depo satış stoku (ürün adı / ebat / adet, seri filtre, çok sütunlu görünüm)
- Hatalı Ürün Takip: platform / müşteri / şikayet / çıkış-geliş; kırmızı + üstü çizili = operasyon tamam (`20260330130000_faulty_product_tracking.sql`)
- Kalite bazlı m² fiyat güncelleme (ürün yönetimi)
- Melaris logo ve kurumsal zeytin yeşili palet (`#84903C`) — turuncu tema yok
- TR arayüz, ₺, tarihler `GG.AA.YYYY`, saat dilimi `Europe/Istanbul`

## Yerel çalıştırma

```bash
npm install
cp .env.example .env.local
# Supabase URL, anon key ve service_role key değerlerini doldurun
npm run dev
```

Varsayılan geliştirme adresi: [http://127.0.0.1:3457](http://127.0.0.1:3457)

Kimlik doğrulama yalnızca Supabase Auth ile yapılır; kodda sabit demo şifre yoktur.

### Supabase kurulumu

1. Supabase projesi oluşturun.
2. SQL Editor’de migration dosyalarını sırayla çalıştırın (`supabase/migrations/`).
3. Özellikle `20260324240000_no_auto_admin_on_signup.sql` (veya `20260324250000_…`) canlıda uygulansın: kayıtta otomatik admin olmamalı.
4. `.env.local` içine URL, anon key ve **yalnızca sunucuda** `SUPABASE_SERVICE_ROLE_KEY` ekleyin.
5. Authentication → providers: e-posta açık olsun.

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
