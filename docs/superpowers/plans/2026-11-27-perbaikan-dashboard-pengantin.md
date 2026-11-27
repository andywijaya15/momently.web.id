# Rencana implementasi dashboard pengantin Momently

**Pelaksana** — Gemini Hydrogen. Kerjakan kotak centang secara berurutan dari root repo. Setiap tahap punya hasil yang bisa diperiksa sendiri.

**Tujuan** — Pengantin bisa mengedit, melihat hasil, menyimpan draf, menerbitkan undangan, dan mengirim tautan ke tamu dari HP maupun desktop. Pertahankan identitas pixel-art pada pratinjau. Di editor, bedakan tombol berdasarkan fungsinya.

**Dasar desain** — Pada audit dengan data demo dan sesi login simulasi, tab Tamu menghasilkan halaman selebar 430 px pada viewport 390 px. Pada tab Tema di ukuran yang sama, pratinjau mulai sekitar 1.226 px dari atas dan deretan tab setinggi 74 px. Pada desktop 1440 px, editor dan pratinjau sudah berdampingan. Gunakan tiga pengamatan ini sebagai pembanding.

## Peta kerja

| Berkas | Tanggung jawab |
| --- | --- |
| `src/pages/DashboardPage.tsx` | Susunan halaman, empat bagian editor, sesi, penyimpanan, status undangan, dan aksi per tamu. Pertahankan `buildPublicInvitationUrl` sebagai pembuat tautan. |
| `src/styles.css` | Aturan dashboard, termasuk header, grid, pilihan, panel HP, dan daftar tamu. Beri pembungkus khusus dashboard agar perubahan gaya tidak merembet ke halaman lain. |
| `tests/dashboard.test.tsx` (baru) | Uji interaksi dashboard memakai Vitest, jsdom dan React Testing Library seperti di `tests/app.test.tsx`. Mock respons fetch. Untuk tes editor, player boleh diganti komponen uji yang menampilkan nilai dari prop `bundle`. |
| `src/server/api.ts`, `src/types.ts`, `src/db/seed.ts` | Rujukan kontrak data dan status. Endpoint dan skema yang ada sudah mendukung alur ini. |
| `src/components/rpg/InvitationPlayer.tsx`, `tests/player.test.tsx`, `tests/api.test.ts`, `tests/app.test.tsx` | Rujukan dan tes regresi untuk player compact, akses draf, tautan personal, dan rute publik. |

Pakai React, TypeScript, CSS, dan dependensi yang sudah terpasang. Pekerjaan berpusat di dashboard. Landing page, desain undangan publik, migrasi database, dan deployment berada di luar lingkup.

## 1. Perbaiki tab Tamu di HP

- [ ] Reproduksi di `/dashboard`, tab keempat, pada 390 × 844. Catat ukuran sebenarnya dengan `document.documentElement.scrollWidth` dan `window.innerWidth`. Ulangi dengan tautan undangan panjang dan nama seperti “Bapak Andi & Ibu Ratna beserta keluarga”.
- [ ] Pindahkan gaya inline baris tamu ke kelas CSS. Di HP, letakkan **nama** di kiri dan **⋯** di kanan pada baris pertama, tautan yang bisa membungkus pada baris kedua, lalu **Kirim WhatsApp** di bawah. Di desktop, tombol kirim boleh rata kanan. Terapkan `min-width: 0` pada anak grid/flex yang perlu menyusut dan `overflow-wrap: anywhere` pada tautan. Perbaiki sumber overflow, termasuk baris input tambah tamu dan RSVP jika ikut melebar.
- [ ] Pertahankan **Tambah** di dekat input nama. Pindahkan **Hapus tamu** ke aksi **⋯** dengan nama aksesibel, misalnya “Opsi untuk Andi”. Gunakan kontrol native atau tombol disclosure yang bisa dibuka dengan keyboard. Satu klik pada ⋯ hanya membuka pilihan. Memilih Hapus hanya mengubah daftar lokal sampai pengguna menyimpan. Moderasi RSVP tetap memakai alur tersendiri.
- [ ] Tambahkan tes dengan dua tamu. Buka opsi tamu kedua melalui nama aksesibelnya, hapus, lalu periksa bahwa tamu pertama tetap ada. Untuk tautan WhatsApp, pastikan pesan memuat URL dengan parameter `to` yang setelah didekode berisi nama lengkap, termasuk karakter `&`.
- [ ] **Lulus bila** halaman 360 dan 390 px tidak bergeser horizontal, semua aksi terlihat dan dapat ditekan, serta pengguna bisa membedakan kirim dan hapus sebelum menekannya. Periksa ukuran di browser sungguhan karena jsdom tidak menghitung tata letak.

## 2. Bedakan navigasi, pilihan, dan aksi utama

- [ ] Susun header desktop dengan identitas studio dan status undangan di kiri, aksi publikasi di kanan. Jadikan akses akun dan **Keluar** aksi sekunder. Untuk status terbit, gunakan **Lihat undangan** sebagai tautan sekunder. Urutan dan ketersediaan tombol mengikuti tabel di tahap 3.
- [ ] Ubah label empat bagian menjadi **Tema**, **Acara**, **Kisah & kado**, dan **Tamu**. Pertahankan isi dan urutan tiap bagian. Tandai bagian aktif dengan garis bawah dan penanda aksesibel, misalnya `aria-current="step"` pada satu tombol. Pastikan nama mempelai dan detail acara tetap mudah ditemukan di bagian Acara.
- [ ] Untuk busana, venue, hewan, dan musik, gunakan tombol pilihan dengan centang serta `aria-pressed`. Sisakan warna emas solid untuk aksi utama. Gunakan tampilan sekunder untuk Tambah, Kirim WhatsApp, dan Simpan draf. Beri gaya fokus keyboard yang terlihat. Targetkan area tekan sedikitnya 44 × 44 px untuk kontrol utama di HP.
- [ ] Ganti istilah internal dengan bahasa pengantin. Contoh: **Alamat undangan** untuk slug, **Pratinjau** untuk live preview, **Tautan untuk tamu** untuk generator link. Pesan status menjelaskan hasil tindakan pengguna.
- [ ] **Lulus bila** perpindahan bagian menjaga isian, pilihan aktif terbaca tanpa mengandalkan warna, dan deretan tab di 390 px cukup satu baris. Uji keyboard dari tab Tema sampai ke salah satu pilihan venue.

## 3. Pisahkan Simpan draf, Terbitkan, dan Perbarui

Gunakan kondisi berikut sebagai acuan implementasi dan tes. Yang dimaksud “tersimpan” adalah hasil pemuatan undangan akun atau respons penyimpanan yang sukses.

| Kondisi | Tindakan yang tersedia | Hasil |
| --- | --- | --- |
| Belum login | Edit, Pratinjau, Masuk/Daftar untuk menyimpan | Pengguna bisa mencoba editor. Aksi akun tidak mengirim permintaan simpan atau terbit. |
| Login, undangan baru | Simpan draf di akhir formulir atau Terbitkan undangan di header | Satu `POST /api/invitations` dengan status `draft` atau `published` sesuai tombol. |
| Draf milik akun | Simpan draf atau Terbitkan undangan | Satu `PUT /api/invitations/:id` membawa semua perubahan terbaru, termasuk saat langsung menekan Terbitkan. |
| Undangan sudah terbit | Perbarui undangan, Lihat undangan, Kirim WhatsApp per tamu | Perbarui mengirim `PUT` dengan status `published`. Tautan publik menggunakan slug terakhir yang berhasil tersimpan. |

- [ ] Ganti `handleSaveAndPublish` dengan satu handler yang menerima status tujuan. Pakai kembali payload saat ini, termasuk `events`, `love_stories`, `gallery_photos`, `gift_accounts`, dan `guests`. Endpoint khusus `/:id/publish` hanya mengubah status. Pengiriman isi dan status dalam satu permintaan mencegah pengguna menerbitkan versi sebelum edit terakhir.
- [ ] Pisahkan data yang sedang diedit dari identitas/status terakhir yang tersimpan. `DEMO_BUNDLE` sendiri berstatus `published` dan slug `raka-nadya` sudah dipakai. Bagi akun baru, tampilkan field alamat undangan kosong dengan contoh sebagai placeholder dan pertahankan edit lokal saat login ke akun kosong. Setelah login ke akun yang sudah punya undangan, muat data milik akun itu. Saat data akun sedang dimuat atau pemuatan gagal, cegah tombol simpan membuat undangan baru dari contoh secara keliru.
- [ ] Setelah respons sukses, gunakan ID, status, dan slug dari server. Tampilkan **Draf tersimpan**, **Undangan terbit**, atau **Undangan diperbarui** dekat area aksi, dengan pengumuman status untuk pembaca layar. Saat draf, tampilkan petunjuk **Terbitkan undangan untuk membagikan tautan** di tab Tamu. Saat undangan sudah terbit tetapi slug baru masih diketik, pertahankan tautan publik lama sampai pembaruan sukses. Buka tautan publik tanpa kehilangan halaman editor.
- [ ] Selama permintaan berjalan, cegah klik ganda dan edit yang bisa tertimpa respons. Saat 401, bantu pengguna masuk kembali. Saat 409, arahkan pengguna ke field alamat, pertahankan isian, dan tampilkan pesan bahwa alamat sudah dipakai. Saat jaringan gagal, pertahankan isian dan sediakan kesempatan mencoba lagi. Saat logout, kosongkan identitas undangan tersimpan dan tautan milik akun sebelumnya.
- [ ] Uji tabel di atas dengan mock fetch. Periksa metode, URL, status, dan isi terbaru di payload. Tambahkan regresi untuk draf pertama lalu terbit memakai ID yang sama, edit slug sebelum dan sesudah respons sukses, klik ganda saat respons tertunda, serta kegagalan 409. Gunakan tes API yang ada untuk memeriksa bahwa draf mendapat 404 jika dibuka publik.
- [ ] **Lulus bila** login dengan akun uji baru → simpan draf → muat ulang → ubah satu isian → terbitkan → buka sebagai pengunjung menampilkan isian terbaru. Perbarui undangan yang sama sekali lagi dan pastikan tetap terbit. Gunakan slug unik di database pengujian.

## 4. Dekatkan pratinjau ke editor di HP

- [ ] Pakai breakpoint `980px` yang sudah dipakai `.builder-grid`. Di atasnya tampilkan editor di kiri dan satu `InvitationPlayer compact` di kanan. Pada 980 px ke bawah, sediakan sakelar **Edit | Pratinjau** yang tetap terjangkau ketika formulir panjang digulir. Letakkan sakelar di atas panel aktif, dengan latar solid dan ruang yang cukup agar kontrol tidak menutupi input.
- [ ] Mulai di Edit. Saat pengguna membuka Pratinjau, tampilkan player dari `bundle` yang sedang diedit, termasuk perubahan yang belum disimpan. Saat kembali ke Edit, pulihkan bagian aktif, isi field, dan posisi gulir sebelum perpindahan. Panel yang tersembunyi tidak ikut urutan fokus keyboard. Pastikan hanya ada satu player saat ukuran layar berubah.
- [ ] Uji alur Tema → ubah venue → Pratinjau → Edit. Di browser, ulangi setelah menggulir ke bagian bawah formulir dan setelah membuka keyboard HP. Ubah lebar viewport dari 390 ke 1440 px ketika Pratinjau aktif dan periksa kedua kolom muncul.
- [ ] **Lulus bila** pada HP hasil edit bisa dilihat dengan satu ketukan tanpa menggulir melewati formulir. Di desktop, pengguna langsung melihat perubahan di panel kanan.

## 5. Verifikasi sebelum serah terima

Dari root repo, jalankan perintah berikut. Baseline saat rencana ditulis adalah 16 tes lulus dalam 5 berkas dan pemeriksaan TypeScript lulus. jsdom mengeluarkan pesan tentang Canvas pada tes player yang sudah ada.

```sh
npm test -- tests/dashboard.test.tsx
npm test
npx tsc --noEmit
npm run build
```

- [ ] Uji dengan server dev dan **database lokal sementara**. Contoh di Bash: `TURSO_DATABASE_URL="file:$(mktemp /tmp/momently-dashboard-XXXXXX.db)" npm run dev`. Buka `/dashboard`. Pakai akun dan nama tamu uji.
- [ ] Periksa keempat tab pada 360 × 800, 390 × 844, 980 × 800, dan 1440 × 900. Pada tiap tab, `document.documentElement.scrollWidth <= window.innerWidth`. Coba tanpa login, dengan draf, dan dengan undangan terbit. Uji kirim WhatsApp sampai pemeriksaan tujuan tautan tanpa mengirim pesan.
- [ ] Periksa tab order, fokus setelah buka/tutup aksi tamu, status saat simpan gagal, dan label tombol ketika permintaan sedang diproses. Pastikan fokus dan aksi publikasi tidak tertutup sakelar HP.
- [ ] Laporkan berkas yang berubah, hasil perintah, serta ukuran layar dan alur yang benar-benar diuji. Sertakan tangkapan layar tab Tamu di HP dan editor dua kolom di desktop jika browser tersedia. Tandai verifikasi yang belum dijalankan.
