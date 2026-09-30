# Momently — PRD, MVP, dan ERD

## 1. Ringkasan Produk

Momently adalah aplikasi web untuk membuat undangan digital (nikahan, ulang tahun, khitanan, dll). Setiap undangan punya subdomain sendiri, misalnya `budi-ani.momently.web.id`.

**Model bisnis:** bayar per undangan. Setiap akun mendapat **1 undangan gratis dengan batasan**; upgrade per undangan untuk membuka fitur penuh dan masa aktif panjang.

### Stack (100% Cloudflare)

- Workers + Hono (routing, SSR halaman undangan, API)
- D1 (SQLite) untuk database
- R2 untuk foto dan musik
- Cron Triggers untuk auto-expire
- Turnstile untuk anti-bot
- Payment gateway: Midtrans atau Xendit (di luar Cloudflare)

Tidak ada custom domain milik user; hanya subdomain dari domain utama.

## 2. Host dan Routing

| Host | Fungsi |
| --- | --- |
| `momently.web.id` | Landing page |
| `app.momently.web.id` | Dashboard user + API |
| `{slug}.momently.web.id` | Halaman undangan publik |

- Worker di-bind ke `*.momently.web.id/*`. Logika: jika host ada di daftar reserved → dashboard/landing; selain itu → cari slug di D1.
- Wildcard DNS `*` bertipe A ke `192.0.2.1`, status **Proxied**. Universal SSL Free mencakup satu level wildcard.
- Cache halaman publik dengan Cache API agar hemat request D1.
- Media disajikan langsung dari R2 (public bucket), bukan lewat Worker, supaya tidak menghabiskan 100.000 request/hari.

### Aturan slug

- Lowercase, huruf/angka/strip, 3–40 karakter, unik.
- Reserved words: `www`, `app`, `api`, `admin`, `mail`, `static`, `cdn`, `assets`, `docs`, `help`, `support`, `blog`, dan lainnya.
- **Semua paket (free dan paid) bebas menentukan slug sendiri**, dengan cek keunikan real-time.
- Blokir kata terlarang/ofensif selain reserved words.
- Slug bisa diubah bebas saat `draft`. Setelah publish, ganti slug dibatasi (maks 1x) agar link yang sudah disebar tidak rusak.
- Anti-squatting: slug undangan free yang `expired` dilepas kembali setelah 30 hari; batasi jumlah draft per akun (mis. maks 5) agar slug tidak diborong.

## 3. Target Pengguna

- Calon pengantin atau keluarga yang ingin undangan online
- Event organizer kecil yang membuat undangan untuk klien

## 4. Paket dan Harga

| | Free | Paid (per undangan) |
| --- | --- | --- |
| Jumlah | 1 undangan per akun | 1 undangan per pembelian |
| Harga | Rp0 | Fixed, mis. Rp50.000–150.000 |
| Masa aktif | 14 hari sejak publish | 12 bulan sejak publish |
| Slug | Bebas (custom) | Bebas (custom) |
| Watermark | Ya, tidak bisa dihapus | Tidak |
| RSVP/ucapan | Maks 20 | Tanpa batas |
| Foto galeri | Maks 3 | Maks 20 |
| Musik | Tidak | Ya |
| Amplop digital (rekening/QRIS) | Tidak | Ya |
| Export tamu CSV | Tidak | Ya |

Angka batas di atas adalah default; bisa disesuaikan lewat konfigurasi.

Aturan:
- Tidak ada konsep kuota. Setiap undangan punya `plan` (`free`/`paid`) dan `status`.
- Draft tidak dibatasi jumlahnya; **publish** free hanya boleh untuk 1 undangan per akun.
- Upgrade undangan free → paid lewat satu transaksi; masa aktif dihitung ulang dari waktu pembayaran.
- Undangan expired tidak bisa dipublish ulang kecuali diperpanjang (transaksi `perpanjang`).

## 5. Pembayaran

- Gateway: Midtrans atau Xendit (QRIS, VA, e-wallet).
- Alur: user klik **Upgrade** → Worker membuat transaksi `pending` + order di gateway → user membayar → gateway memanggil **webhook** → Worker verifikasi signature → transaksi `success` → undangan diubah ke `plan=paid`, `expires_at` diperbarui.
- Webhook harus idempotent (cek `provider_ref` + status sebelum memproses).
- Halaman riwayat transaksi di dashboard.

## 6. Anti-Abuse (Multi-Akun Free)

Tidak mungkin dicegah total; tujuannya membuat free tidak menarik untuk acara sungguhan.

- Masa aktif 14 hari, watermark, fitur inti terkunci, batas draft per akun.
- Wajib verifikasi email sebelum publish.
- Turnstile di form register dan RSVP.
- Blok domain email disposable.
- Batasi register per IP per hari.
- Google OAuth sebagai opsi login utama.

## 7. MVP — Fitur Utama

### 7.1 Auth dan Akun
- Register/login email + password (PBKDF2 via Web Crypto, iterasi disesuaikan dengan limit CPU Worker) dan Google OAuth.
- Session server-side (tabel `sessions`), cookie **host-only** pada `app.momently.web.id` (jangan set `Domain=.momently.web.id`).
- Verifikasi email.

### 7.2 Membuat Undangan
- Pilih template (3–5 di MVP)
- Isi data acara, lokasi + link Google Maps, love story, galeri, musik, rekening/QRIS (sesuai paket)
- Atur slug (bebas, cek keunikan), preview, publish/unpublish

### 7.3 Halaman Undangan Publik
- Cover dengan nama tamu dari `?to=Budi` (di-escape)
- Detail acara + countdown
- Galeri, musik
- Form RSVP + ucapan (Turnstile + rate limit)
- Amplop digital (paid)

### 7.4 Manajemen Tamu
- Daftar RSVP dan ucapan, moderasi (sembunyikan/hapus)
- Export CSV (paid)
- Statistik: total dilihat, hadir, tidak hadir, ragu

### 7.5 Billing
- Upgrade/perpanjang undangan, riwayat transaksi

### 7.6 Admin dan CMS Template

Panel di `app.momently.web.id/admin` (role `admin`).

**Akun admin awal:** `andykevonata@gmail.com`
- Email admin disimpan sebagai secret/env var (`ADMIN_EMAILS`), bukan hardcode di kode.
- Saat register/login, jika email ada di `ADMIN_EMAILS` **dan** email sudah terverifikasi (Google OAuth otomatis terverifikasi), `users.role` diset `admin`.
- Admin lain ditambah lewat panel admin atau dengan menambah `ADMIN_EMAILS`.
- Semua route `/admin/*` wajib cek `role = admin` di server (bukan hanya menyembunyikan menu).
- Disarankan login admin lewat Google OAuth dan aktifkan 2FA di akun Google.

**Kelola template (CMS)**
- CRUD template: nama, deskripsi, kategori (`event_type`), urutan tampil
- Upload thumbnail dan aset (background, ornamen, font) ke R2
- Atur tampilan lewat form yang menyimpan `config_json`: palet warna, font, background/ornamen, section yang aktif dan urutannya (cover, mempelai, acara, galeri, RSVP, amplop, dll), efek/animasi dari daftar preset
- Preview live dengan data contoh
- Set premium/free, aktif/nonaktif, duplikat template
- Template yang sudah dipakai undangan tidak boleh dihapus, hanya dinonaktifkan; perubahan `config_json` disimpan dengan `version` agar undangan lama tidak rusak

**Pendekatan template:** berbasis konfigurasi. Beberapa layout dasar (dibuat sebagai kode) dirender dari `config_json`, jadi template baru bisa dibuat dari admin tanpa deploy ulang. Layout dasar baru tetap butuh kode.

**Kelola platform**
- Daftar user, undangan, transaksi; nonaktifkan undangan yang melanggar
- Pengaturan tanpa deploy: harga upgrade, batas paket (RSVP, foto, draft), masa aktif, reserved words, kata terlarang (tabel `settings`)

## 8. Fase Lanjutan (Non-MVP)

- Editor template visual drag-and-drop
- Marketplace template dari desainer
- Reminder WhatsApp otomatis
- Undangan multi-bahasa
- Kolaborator pengelola undangan
- Diskon/voucher

## 9. ERD

Catatan D1/SQLite: `id` bertipe TEXT (UUID/ULID), waktu disimpan sebagai ISO string, enum dengan `CHECK`.

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ INVITATIONS : creates
    USERS ||--o{ TRANSACTIONS : makes
    TEMPLATES ||--o{ INVITATIONS : used_by
    INVITATIONS ||--o{ GUESTS : lists
    INVITATIONS ||--o{ RSVPS : receives
    INVITATIONS ||--o{ GALLERY_PHOTOS : has
    INVITATIONS ||--o{ GIFT_ACCOUNTS : has
    INVITATIONS ||--o{ TRANSACTIONS : paid_by
    INVITATIONS ||--o{ INVITATION_VIEWS : tracked_by
    GUESTS ||--o{ RSVPS : may_respond

    USERS {
        text id PK
        text name
        text email
        text password_hash
        text google_id
        text email_verified_at
        text role "user/admin"
        text created_at
    }

    SESSIONS {
        text id PK
        text user_id FK
        text expires_at
        text created_at
    }

    TEMPLATES {
        text id PK
        text name
        text description
        text event_type
        text base_layout "layout dasar (kode)"
        text config_json "warna, font, section, aset"
        text thumbnail_url
        int version
        int is_premium
        int is_active
        int sort_order
        text created_at
        text updated_at
    }

    SETTINGS {
        text key PK
        text value_json
        text updated_at
    }

    INVITATIONS {
        text id PK
        text user_id FK
        text template_id FK
        text slug "unique"
        text event_type "nikah/ultah/khitanan/lainnya"
        text title
        text event_date
        text event_time
        text location_name
        text location_map_url
        text love_story
        text music_url
        text settings_json "warna, font, dll"
        text plan "free/paid"
        text status "draft/active/expired/suspended"
        int view_count
        text published_at
        text expires_at
        text deleted_at
        text created_at
    }

    GUESTS {
        text id PK
        text invitation_id FK
        text guest_name
        text created_at
    }

    RSVPS {
        text id PK
        text invitation_id FK
        text guest_id FK "nullable"
        text guest_name
        text attendance "hadir/tidak_hadir/ragu"
        int total_people
        text message
        int is_hidden
        text created_at
    }

    GALLERY_PHOTOS {
        text id PK
        text invitation_id FK
        text photo_url
        int sort_order
    }

    GIFT_ACCOUNTS {
        text id PK
        text invitation_id FK
        text bank_name
        text account_number
        text account_holder
        text qris_url
    }

    TRANSACTIONS {
        text id PK
        text user_id FK
        text invitation_id FK
        text type "upgrade/perpanjang"
        int amount
        text provider
        text provider_ref
        text status "pending/success/failed/expired"
        text paid_at
        text created_at
    }

    INVITATION_VIEWS {
        text id PK
        text invitation_id FK
        text view_date
        int count
    }
```

Catatan: `GUESTS` adalah daftar tamu yang diundang (sumber `?to=`), opsional. `RSVPS` menyimpan respons dan ucapan, baik dari tamu terdaftar maupun umum.

## 10. Alur Utama

1. User register → verifikasi email → dashboard kosong.
2. **Buat Undangan Baru** → pilih template → isi data → simpan sebagai draft (`status=draft`).
3. Preview → **Publish**. Jika free dan user sudah punya undangan free aktif, tolak dan arahkan ke upgrade. Jika lolos: `status=active`, `expires_at = now + 14 hari`.
4. Tamu buka `slug.momently.web.id?to=Budi` → RSVP + ucapan.
5. Owner melihat RSVP dan statistik di dashboard.
6. Owner klik **Upgrade** → bayar via gateway → webhook mengaktifkan `plan=paid`, `expires_at = now + 12 bulan`, fitur terbuka.
7. Cron harian mengubah undangan yang lewat `expires_at` menjadi `expired`; halaman publik menampilkan pesan "undangan telah berakhir".

## 11. Catatan Teknis

- Escape semua input tamu (nama, ucapan, parameter `to`) untuk mencegah XSS.
- Upload foto dan musik lewat presigned URL ke R2; validasi tipe dan ukuran; kompres/resize di sisi client.
- Rate limit RSVP per IP (D1/KV) + Turnstile.
- Soft delete (`deleted_at`) agar histori transaksi tetap utuh.
- Retensi: data RSVP dihapus 90 hari setelah `expired` (atau sesuai kebijakan privasi).
- Sediakan halaman Syarat Layanan dan Kebijakan Privasi (data tamu dan nomor rekening).

## 12. Kelayakan Cloudflare Free Tier

| Resource | Limit Free | Cukup untuk MVP? |
| --- | --- | --- |
| Workers | 100.000 request/hari, CPU ~10 ms/request | Ya, dengan cache dan media dari R2 |
| D1 | 5 GB, ~5 juta row reads/hari, 100.000 row writes/hari | Ya |
| R2 | 10 GB, tanpa egress fee | Ya untuk tahap awal |
| Cron Triggers | Gratis | Ya |
| Turnstile | Gratis | Ya |
| Wildcard subdomain + SSL | Gratis (satu level) | Ya |

Biaya di luar Cloudflare: domain utama (registrar) dan biaya transaksi payment gateway. Jika trafik naik, upgrade ke Workers Paid (~$5/bulan) tanpa ganti stack.
