# Momently — Undangan Pernikahan Digital RPG 2.5D (React + Turso DB)

Platform undangan pernikahan digital bergaya **2.5D HD Pixel-Art RPG** (`momently.web.id`) yang dibangun dengan **React 19 + TypeScript (Vite)**, **Turso DB (`@libsql/client`)**, dan **110 paket aset pixel-art HD original**.

## Fitur Utama

- **6-Chapter Guided Story-Walk + 6-Icon Quick Dock (`<InvitationPlayer />`):**
  Tamu undangan menikmati perjalanan pengantin melewati *Janur Kuning*, *Panggung Pelaminan*, *Gedung Resepsi*, *Jembatan Bunga*, *Photo Booth*, hingga *Meja Buku Tamu & Peti Hadiah* di kanvas `960×1280` (`240×320` skala 4× HD), lengkap dengan kartu detail di bawah layar untuk kemudahan tamu lintas usia.
- **4-Step Couple Builder Dashboard (`/dashboard`):**
  Pilih 8 latar venue HD, busana *Modern* vs *Adat Jawa*, 4 hewan pendamping, dan musik (*Gamelan* vs *Romantis*) dengan *Live Preview* `0ms` di samping form + generator link tamu WhatsApp (`?to=Nama+Tamu`).
- **Turso DB (`libsql://momently-db-andywijaya15.aws-ap-northeast-1.turso.io`):**
  Menyimpan pengguna, sesi, undangan, jadwal acara, kisah cinta, galeri, rekening amplop digital, daftar tamu, dan RSVP/ucapan.

## Aset Pixel Art

[Katalog aset utama](assets/catalog.json) memuat 110 koleksi pixel art HD Momently (`scale: 4` dengan kepadatan piksel internal `2× HD`). Untuk membangun halaman katalog & preview mandiri, jalankan:

```bash
python3 assets/_tools/build_preview.py
```

## Menjalankan Proyek

```bash
# 1. Instal dependensi
npm install

# 2. Inisialisasi skema & seed undangan demo (raka-nadya) ke Turso DB
npm run db:seed

# 3. Jalankan test suite (Vitest)
npm test

# 4. Jalankan server development Vite
npm run dev

# 5. Build untuk produksi
npm run build
```
