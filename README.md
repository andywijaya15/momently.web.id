# Momently — Platform Undangan Digital Eksklusif

Momently adalah platform Software-as-a-Service (SaaS) undangan pernikahan dan acara digital modern berarsitektur serverless, dibangun di atas ekosistem **Cloudflare Workers**, **Hono**, **Cloudflare D1 (SQLite)**, dan **Cloudflare R2 Object Storage**.

Platform ini dirancang khusus dengan performa tinggi, isolasi domain berbasis subdomain (`{slug}.momently.web.id`), proteksi keamanan ketat (anti-XSS, host-only auth session cookies, rate-limiting, CSP), serta sistem manajemen template dinamis (CMS Admin).

---

## 🚀 Fitur Utama

1. **Subdomain Routing & Anti-Squatting**
   - Setiap undangan aktif memiliki subdomain unik: `{slug}.momently.web.id`.
   - Routing dinamis antara Landing Page (`momently.web.id`), Dashboard Aplikasi (`app.momently.web.id`), CMS Admin (`/admin`), dan Undangan Publik.
   - Proteksi nama subdomain terlarang (*reserved keywords* & *banned words*).
   - Pelepasan otomatis (*slug release*) untuk undangan paket gratis yang kedaluwarsa > 30 hari.

2. **Diferensiasi Paket (Free vs Paid)**
   - **Paket Free:** Masa aktif 14 hari, maksimal 1 undangan aktif per akun, maksimal 3 foto galeri, 20 RSVP, watermark Momently.
   - **Paket Paid:** Masa aktif 365 hari (1 tahun), kuota hingga 20 foto galeri, RSVP tanpa batas, bebas watermark, fitur musik latar, amplop digital (rekening bank & QRIS), dan ekspor data tamu ke format CSV.

3. **Autentikasi & Keamanan Tingkat Tinggi**
   - Hash kata sandi berbasis algoritma **Argon2id**.
   - Sesi berbasis token SHA-256 tersimpan di database dengan **Host-Only Cookie** (`HttpOnly`, `SameSite=Lax`, `Secure`), mencegah kebocoran sesi ke subdomain publik.
   - Verifikasi email wajib sebelum mempublikasikan undangan ke publik.
   - Proteksi XSS (Cross-Site Scripting) penuh dengan sanitasi dan *HTML-entity escaping* pada seluruh parameter (`?to=`, pesan doa restu, data mempelai).
   - Keamanan HTTP Headers: Content Security Policy (CSP), Strict-Transport-Security (HSTS), X-Content-Type-Options, X-Frame-Options, Referrer-Policy.

4. **CMS & Manajemen Template Dinamis**
   - Antarmuka Admin di `/admin` dengan guard role administrator.
   - CRUD Template: nama, deskripsi, layout, kategori acara, urutan, tier premium.
   - Form editor `config_json`: palet warna, tipografi, preset animasi, dan aktivasi seksi undangan.
   - Upload aset dan thumbnail template langsung ke Cloudflare R2 bucket (`templates/{id}/...`).
   - Proteksi integritas: template yang telah digunakan undangan tidak dapat dihapus permanen, melainkan dinonaktifkan (`is_active = 0`).

5. **Manajemen Tamu, RSVP & Statistik**
   - Halaman khusus buku tamu dan statistik di `/dashboard/invitations/:id/rsvps`.
   - Perhitungan metrik real-time: Total Views, Hadir, Tidak Hadir, Ragu-ragu, dan estimasi total pax.
   - Moderasi ucapan: sembunyikan (*hide*) atau hapus pesan doa restu yang tidak pantas dari halaman publik.
   - Ekspor rekap konfirmasi tamu ke file CSV (khusus paket Paid).

6. **Cron Jobs & Kebijakan Retensi**
   - Scheduled cron berjalan harian (`0 0 * * *`).
   - Auto-expire undangan yang melewati batas `expires_at`.
   - Pelepasan slug gratis setelah 30 hari kedaluwarsa.
   - Pembersihan data RSVP otomatis 90 hari setelah undangan kedaluwarsa (*Data Retention Policy*).

---

## Aset pixel art

[Katalog aset utama](assets/catalog.json) memuat koleksi pixel art Momently. PNG, spritesheet, dan sumber Aseprite memakai skala 4× dengan interpolasi nearest-neighbor. Katalog mencatat ukuran ekspor dalam piksel. Bagi lebar dan tinggi dengan nilai `scale` untuk mendapatkan ukuran dalam koordinat adegan. Untuk melihat semua aset, jalankan `python3 assets/_tools/build_preview.py` lalu buka `dist/preview-aset.html`.

## 🛠️ Prasyarat & Stack Teknologi

- **Node.js**: v18.0.0 atau lebih baru (disarankan v20+)
- **Cloudflare Wrangler CLI**: v3.0+ atau v4.0+
- **Database**: Cloudflare D1 (SQLite)
- **Object Storage**: Cloudflare R2
- **Framework**: Hono v4 (TypeScript)

---

## 💻 Panduan Menjalankan di Lokal (Development)

### 1. Kloning & Instalasi Dependensi
```bash
git clone <url-repo>
cd undangan-digital
npm install
```

### 2. Eksekusi Migrasi Database D1 Lokal
Terapkan skema awal dan data seed ke database D1 lokal:
```bash
npx wrangler d1 execute DB --local --file=./migrations/0001_initial_schema.sql
npx wrangler d1 execute DB --local --file=./migrations/0002_seed_data.sql
npx wrangler d1 execute DB --local --file=./migrations/0003_auth_tables.sql
npx wrangler d1 execute DB --local --file=./migrations/0004_invitation_enhancements.sql
npx wrangler d1 execute DB --local --file=./migrations/0005_webhook_logs.sql
```

### 3. Konfigurasi Environment & Secrets
Buat file `.dev.vars` untuk pengujian lokal:
```env
ENVIRONMENT=development
ADMIN_EMAILS=admin@momently.web.id,andykevonata@gmail.com
APP_URL=http://localhost:8787
MIDTRANS_SERVER_KEY=mock_server_key
MIDTRANS_CLIENT_KEY=mock_client_key
MIDTRANS_IS_PRODUCTION=false
```

### 4. Menjalankan Server Lokal
```bash
npm run dev
```
Aplikasi akan berjalan di `http://localhost:8787`.

- **Landing Page**: `http://localhost:8787/`
- **Masuk dengan Google (OAuth)**: `http://localhost:8787/auth/google`
- **Dashboard Pengguna**: `http://localhost:8787/dashboard`
- **Panel Admin CMS**: `http://localhost:8787/admin`
- **Syarat & Ketentuan**: `http://localhost:8787/terms`
- **Kebijakan Privasi**: `http://localhost:8787/privacy`

---

## 🧪 Menjalankan Pengujian Otomatis

Seluruh modul dan fase telah dilengkapi dengan automated test suite:

```bash
# Uji Autentikasi, Argon2id, Session Cookie, Admin Bootstrap
./scripts/test-auth.sh

# Uji Dashboard, Slug Realtime, Limit Kuota Foto, Guest Link Generator
./scripts/test-dashboard.sh

# Uji Host Routing & Subdomain ({slug}.momently.web.id, app, landing)
./scripts/test-host-routing.sh

# Uji Halaman Publik Undangan, Template Engine, RSVP & XSS Protection
./scripts/test-public-invitation.sh

# Uji Fase 6: Paket, Expiry, Limitasi Free & Cron Jobs
./scripts/test-phase-6.sh

# Uji Fase 7: Pembayaran & Webhook Idempotent
./scripts/test-phase-7.sh

# Uji Fase 8: CMS Template, Versioning & Moderasi
./scripts/test-phase-8.sh

# Uji Fase 9: Buku Tamu, Moderasi Ucapan, Statistik & Ekspor CSV
./scripts/test-phase-9.sh

# Uji Fase 10: Ownership Audit, Retensi 90 Hari, dan End-to-End Smoke Test
./scripts/test-phase-10.sh

# Pengecekan Type Safety TypeScript
npm run typecheck
```

---

## 🌐 Konfigurasi Cloudflare & Deployment Produksi

### 1. Buat Database D1 & Bucket R2 di Cloudflare
```bash
# Buat database D1
npx wrangler d1 create momently-db

# Buat bucket R2
npx wrangler r2 bucket create momently-bucket
```
Salin `database_id` yang dihasilkan ke dalam konfigurasi `wrangler.toml`.

### 2. Jalankan Migrasi di Produksi (Remote)
```bash
npx wrangler d1 execute DB --remote --file=./migrations/0001_initial_schema.sql
npx wrangler d1 execute DB --remote --file=./migrations/0002_seed_data.sql
npx wrangler d1 execute DB --remote --file=./migrations/0003_auth_tables.sql
npx wrangler d1 execute DB --remote --file=./migrations/0004_invitation_enhancements.sql
npx wrangler d1 execute DB --remote --file=./migrations/0005_webhook_logs.sql
```

### 3. Masukkan Production Secrets
```bash
npx wrangler secret put ADMIN_EMAILS
npx wrangler secret put MIDTRANS_SERVER_KEY
npx wrangler secret put MIDTRANS_CLIENT_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

### 4. Konfigurasi DNS di Cloudflare Dashboard
1. **Wildcard DNS**: Tambahkan DNS Record tipe `A` dengan nama `*` mengarah ke dummy IP Cloudflare `192.0.2.1` dengan proxy aktif (`Proxied / Orange Cloud`).
2. **Subdomain App**: Tambahkan DNS Record tipe `A` dengan nama `app` mengarah ke `192.0.2.1` (`Proxied`).
3. **CDN Bucket R2**: Hubungkan Custom Domain `cdn.momently.web.id` ke bucket R2 `momently-bucket` pada menu R2 bucket settings.

### 5. Deploy ke Cloudflare Workers
```bash
npm run deploy
```

---

## 📄 Lisensi
Hak cipta dilindungi undang-undang &copy; 2026 Momently.
