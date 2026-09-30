# TODOS — Momently (untuk opencode)

Acuan utama: **PRD Momently v2** (Bagian 2 routing, 4 paket, 5 pembayaran, 7 fitur, 9 ERD). Jika todo ini bertentangan dengan PRD, PRD yang menang.

## Aturan untuk agent

- Stack: Cloudflare Workers + Hono (TypeScript), D1, R2, Cron Triggers, Turnstile. Tidak ada PHP/Laravel.
- Kerjakan berurutan per fase. Centang `[x]` setelah selesai dan lolos cek "Selesai jika".
- Semua `id` TEXT (`crypto.randomUUID()`), waktu ISO string, enum dengan `CHECK`.
- Semua query memakai prepared statement (`.bind()`), tidak ada string concatenation SQL.
- Setiap endpoint dashboard wajib cek kepemilikan (`user_id`); `/admin/*` wajib `role = admin` di server.
- Semua input tamu di-escape sebelum dirender.
- Rahasia (API key gateway, `ADMIN_EMAILS`, Turnstile secret, Google OAuth) lewat `wrangler secret`, bukan di kode.
- Jangan menambah fitur di luar PRD (custom domain milik user tidak ada di scope).

---

## Fase 0 — Setup

- [x] Inisialisasi proyek Hono + TypeScript + Wrangler
- [x] `wrangler.toml`: binding D1 (`DB`), R2 (`BUCKET`), cron trigger harian, route `*.momently.web.id/*`
- [x] Struktur folder: `src/routes`, `src/lib`, `src/views`, `src/db`, `migrations/`
- [x] Env typing (`Bindings`) dan file `.dev.vars.example`
- [x] Middleware dasar: error handler, security headers, logger
- [x] Script `dev`, `deploy`, `migrate` di `package.json`

**Selesai jika:** `wrangler dev` jalan dan `GET /health` mengembalikan 200.

## Fase 1 — Database

- [x] Migration semua tabel sesuai ERD: `users`, `sessions`, `templates`, `settings`, `invitations`, `guests`, `rsvps`, `gallery_photos`, `gift_accounts`, `transactions`, `invitation_views`
- [x] Constraint: `invitations.slug` UNIQUE, FK, `CHECK` untuk enum (`plan`, `status`, `attendance`, `role`, dll), index pada `invitations(user_id)`, `invitations(status, expires_at)`, `rsvps(invitation_id)`
- [x] `invitation_views` primary key gabungan `(invitation_id, view_date)`
- [x] Seed `settings`: harga upgrade, batas free/paid (RSVP, foto, draft), masa aktif (14 hari / 12 bulan), reserved words, kata terlarang
- [x] Seed 1 layout dasar + 3 template tema (elegan, rustic, minimalis)
- [x] Helper DB: `getSetting(key)` dengan cache singkat

**Selesai jika:** migration jalan bersih di D1 lokal dan seed terisi.

## Fase 2 — Auth

- [x] Register email + password, hash PBKDF2 (Web Crypto), iterasi diuji agar muat limit CPU Worker
- [x] Login, logout, session server-side (tabel `sessions`), simpan hash token; cookie `HttpOnly`, `Secure`, `SameSite=Lax`, **host-only** di `app.momently.web.id`
- [x] Verifikasi email (token sekali pakai + kirim email lewat layanan email pilihan)
- [x] Google OAuth (email dianggap terverifikasi)
- [x] Turnstile di form register/login
- [x] Blok domain email disposable; rate limit register per IP per hari
- [x] Bootstrap admin: jika email ada di `ADMIN_EMAILS` **dan** terverifikasi → `role = admin`
- [x] Middleware `requireAuth`, `requireVerified`, `requireAdmin`

**Selesai jika:** user bisa register → verifikasi → login; email di `ADMIN_EMAILS` otomatis jadi admin; cookie tidak terkirim ke `{slug}.momently.web.id`.

## Fase 3 — Routing Host

- [x] Middleware host: `momently.web.id` → landing, `app.` → dashboard/API, host lain → cari slug
- [x] Daftar reserved hosts/slug dari `settings` (`www`, `app`, `api`, `admin`, `cdn`, `mail`, dll)
- [x] Slug tidak ditemukan / `draft` / `expired` / `suspended` → halaman yang sesuai (404 atau "undangan telah berakhir")

**Selesai jika:** tiap host diarahkan ke handler yang benar (uji dengan header `Host`).

## Fase 4 — Dashboard Undangan

- [x] Daftar undangan milik user + status + sisa masa aktif
- [x] Buat undangan: pilih template, form data acara, simpan sebagai `draft`
- [x] Batas draft per akun (dari `settings`, default 5)
- [x] Slug: input bebas, cek unik real-time, validasi format (lowercase, huruf/angka/strip, 3–40), blok reserved dan kata terlarang
- [x] Aturan ganti slug: bebas saat `draft`, setelah publish maks 1x
- [x] Edit isi: love story, lokasi + link Maps, `settings_json` (warna/toggle section)
- [x] Upload foto galeri dan musik via presigned URL ke R2 (validasi tipe dan ukuran, batas sesuai paket, kompres di client)
- [x] Gift accounts (rekening/QRIS) — hanya paid
- [x] Daftar tamu (`guests`) + generator link `?to=Nama`
- [x] Preview memakai renderer yang sama dengan halaman publik
- [x] Publish / unpublish, hapus (soft delete `deleted_at`)

**Selesai jika:** user bisa membuat draft lengkap, upload foto, atur slug, dan melihat preview identik dengan halaman publik.

## Fase 5 — Halaman Undangan Publik

- [x] Renderer SSR (Hono JSX): layout dasar dirender dari `templates.config_json` + `invitations.settings_json`, warna/font lewat CSS variables
- [x] Section: cover "Buka Undangan" (trigger musik), mempelai/acara, countdown, love story, galeri, RSVP + ucapan, amplop digital (paid)
- [x] Nama tamu dari `?to=` (di-escape)
- [x] Form RSVP + ucapan: Turnstile + rate limit per IP + batas jumlah RSVP untuk free
- [x] Daftar ucapan (tanpa yang `is_hidden`)
- [x] Watermark untuk plan `free`
- [x] Counter view harian ke `invitation_views` (tulis ringan, jangan tiap request ke D1 jika bisa dibatch)
- [x] Cache halaman via Cache API; purge saat undangan diedit/publish
- [x] Media diambil langsung dari R2 (domain `cdn.momently.web.id`), bukan lewat Worker
- [x] Mobile-first, font dibatasi 2–3 dengan `font-display: swap`

**Selesai jika:** `slug.momently.web.id?to=Budi` tampil benar di HP, RSVP tersimpan, dan input berisi `<script>` tidak dieksekusi.

## Fase 6 — Paket, Batas, dan Expiry

- [x] Helper `getLimits(plan)` dari `settings`
- [x] Enforce publish free: maks 1 undangan free aktif per akun; user belum verifikasi email tidak boleh publish
- [x] Publish set `status=active`, `published_at`, `expires_at` (14 hari free / 12 bulan paid)
- [x] Enforce fitur terkunci untuk free (musik, amplop, export CSV, foto > batas, RSVP > batas)
- [x] Cron harian: `active` yang lewat `expires_at` → `expired`
- [x] Cron: lepaskan slug undangan free `expired` setelah 30 hari
- [x] Perpanjangan undangan `expired` lewat transaksi `perpanjang`

**Selesai jika:** uji manual dengan `expires_at` dimajukan; cron mengubah status dan halaman publik menampilkan pesan berakhir.

## Fase 7 — Pembayaran

- [x] Integrasi Midtrans atau Xendit (pilih satu; kredensial via secret)
- [x] Endpoint upgrade: buat transaksi `pending` + order di gateway, kembalikan URL/token pembayaran
- [x] Webhook: verifikasi signature, **idempotent** (cek `provider_ref` dan status), set `success` + `paid_at`, ubah undangan ke `plan=paid`, hitung ulang `expires_at`
- [x] Tangani `failed` dan `expired`
- [x] Halaman riwayat transaksi user
- [x] Log webhook untuk debugging

**Selesai jika:** pembayaran sandbox mengaktifkan plan paid; webhook yang dikirim dua kali tidak memproses ulang.

## Fase 8 — Admin dan CMS Template

- [x] Layout admin di `/admin` (guard `requireAdmin`)
- [x] CRUD template: nama, deskripsi, kategori, urutan, `is_premium`, `is_active`, duplikat
- [x] Upload thumbnail dan aset ke R2 (`templates/{id}/...`, nama file dengan hash)
- [x] Editor `config_json` berbasis form: palet warna, font, background/ornamen, section aktif dan urutan, preset animasi
- [x] Preview live dengan data contoh
- [x] Template yang sudah dipakai: tidak bisa dihapus, hanya dinonaktifkan; naikkan `version` saat edit
- [x] Halaman settings: harga, batas paket, masa aktif, reserved words, kata terlarang
- [x] Daftar user, undangan, transaksi; aksi suspend/aktifkan undangan; kelola admin

**Selesai jika:** admin membuat template baru dari CMS lalu template itu bisa dipilih dan tampil di undangan tanpa deploy ulang.

## Fase 9 — Manajemen Tamu dan Statistik

- [x] Halaman RSVP dan ucapan per undangan, moderasi (sembunyikan/hapus)
- [x] Statistik: total dilihat, hadir, tidak hadir, ragu
- [x] Export CSV (paid)

**Selesai jika:** angka statistik cocok dengan data RSVP dan view.

## Fase 10 — Hardening dan Rilis

- [x] Audit ownership di semua endpoint (user A tidak bisa akses data user B)
- [x] Security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`), CSRF untuk request state-changing
- [x] Halaman Syarat Layanan dan Kebijakan Privasi
- [x] Kebijakan retensi: hapus data RSVP 90 hari setelah `expired` (cron)
- [x] Test utama: auth, slug validation, publish limit, webhook idempotency, XSS
- [x] Setup DNS: wildcard `*` A `192.0.2.1` Proxied, `app`, `cdn` (R2 public bucket)
- [x] Deploy produksi dan smoke test end-to-end (register → buat → publish → RSVP → upgrade)

**Selesai jika:** alur end-to-end berjalan di domain produksi.

---

## Definition of Done (keseluruhan)

- Semua fase tercentang dan lolos "Selesai jika".
- Tidak ada rahasia di repo.
- README berisi cara setup lokal, migrasi, secret yang dibutuhkan, dan cara deploy.
