# Design: Ringkas Form Dashboard Pengantin (Opsi A)

**Tanggal:** 2026-11-27
**Status:** Disetujui user (`gas A`)

## Masalah & Tujuan

Saat ini editor di `DashboardPage.tsx` membuka 39 kotak input sekaligus di 3 tab awal, seluruhnya terisi data contoh `Raka & Nadya`, dan tidak menyediakan cara menghapus acara ke-2, kisah cinta, atau rekening contoh. Akibatnya pengantin baru kewalahan mengisi, harus mengetik ulang panggilan & slug, serta berisiko menerbitkan data contoh (rekening BCA, IG, atau acara demo) secara tidak sengaja.

Tujuan perubahan ini:
1. Mengurangi input terbuka awal menjadi ~9 input inti di alur pembuatan undangan.
2. Menghilangkan kebocoran data demo `Raka & Nadya` saat user mendaftar/membuat undangan baru.
3. Menyediakan auto-fill cerdas (panggilan dari nama lengkap, slug dari panggilan, tanggal acara dari tanggal pernikahan) yang menghormati edit manual.
4. Membuat acara tambahan, detail orang tua/IG/dress code, kisah cinta, dan amplop digital bersifat opsional (bisa dilipat/ditambah/dihapus hingga 0 item), sekaligus menyembunyikan babak opsional yang kosong di `InvitationPlayer`.

## Pendekatan (Approaches)

- **Opsi A (Dipilih): 9 Input Inti + Auto-fill + Bagian Opsional di 4 Tab yang Ada.**
  Mempertahankan 4 tab (`Tema`, `Acara`, `Kisah & kado`, `Tamu`) dan seluruh alur simpan/terbit/WA, sambil melipat field sekunder, mengosongkan starter akun baru, dan menjadikan acara tambahan, kisah, serta rekening dinamis.
- **Opsi B (Ditolak): Form Kilat 1 Halaman + Pengaturan Lanjutan.**
  Menenggelamkan tab `Tamu & Kirim WhatsApp` dan membongkar struktur layout dashboard yang sudah teruji.
- **Opsi C (Ditolak): Wizard Satu Pertanyaan per Layar.**
  Menambah komponen baru dan memperlambat pengantin saat hanya ingin merevisi jadwal atau rekening.

## Rancangan Teknis

1. **Auto-fill Helper (`src/lib/couple-autofill.ts`)**:
   - `deriveNickname(fullName)`: ambil kata pertama sebelum spasi/koma, bersihkan tanda baca tepi, maks 60 karakter.
   - `deriveCoupleSlug(brideNick, groomNick)`: jika keduanya non-kosong, gabungkan `${bride}-${groom}` dan normalkan via `normalizeSlug`.
2. **Starter Bersih & Anti-Bocor Demo (`src/pages/DashboardPage.tsx`, `src/server/api.ts`)**:
   - `createBlankStarterBundle()` menghasilkan field teks kosong, 1 acara awal (`Akad / Pemberkatan`), `love_stories: []`, `gift_accounts: []`, `guests: []`, `rsvps: []`.
   - Saat login/daftar ke akun kosong: jika user belum mengedit konten (hanya mencoba preset `Tema` atau langsung daftar), gunakan `createBlankStarterBundle()` (pertahankan pilihan preset `Tema` & `slug` bila diedit); jika user sudah mengedit field konten sebelum daftar, pertahankan edit lokal tersebut agar draf coba tidak hilang.
   - Tambah aksi sekunder `"Mulai dari kosong"` di tab `Acara` untuk membersihkan contoh secara eksplisit sebelum login/simpan.
   - `src/server/api.ts`: jika `end_time` dikirim sebagai string kosong `""`, jangan menimpanya dengan `"11:00 WIB"`.
3. **Form Ringkas di `DashboardPage.tsx` & `src/styles.css`**:
   - Tab `Acara`: tampilkan **Wanita dulu, lalu Pria** (hanya nama lengkap + panggilan di luar), tanggal pernikahan, dan 1+ kartu acara dinamis (tombol `+ Tambah acara` dan `Hapus` bila > 1). Orang tua, Instagram, dan dress code dilipat di balik tombol toggle `+ Tambah orang tua & detail`.
   - Tab `Kisah & kado`: kutipan pembuka opsional, daftar kisah cinta dinamis (`+ Tambah kisah`, `Hapus`, boleh 0), daftar rekening dinamis (`+ Tambah rekening`, `Hapus`, boleh 0), serta input opsional alamat kirim kado fisik.
4. **Babak Opsional di `InvitationPlayer.tsx` & Fallback di `RpgDioramaCanvas.tsx`**:
   - `InvitationPlayer` menyembunyikan menu & lompatan `Lanjut babak` untuk `Acara` (bila `events.length === 0`), `Kisah` (bila `love_stories.length === 0`), dan `Amplop` (bila `gift_accounts.length === 0` dan tidak ada alamat kirim kado). `Galeri` tetap tampil (mempertahankan empty-state `"Belum ada foto"`).
   - `InvitationPlayer` dan `RpgDioramaCanvas` memakai fallback nama bersih (`"Mempelai Wanita"` / `"Mempelai Pria"`) saat nickname masih kosong, dan tidak merender kotak kutipan bila `opening_quote` kosong.
