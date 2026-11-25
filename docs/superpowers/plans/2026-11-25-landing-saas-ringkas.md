# Rencana implementasi landing page SaaS Momently

**Tujuan.** Dalam layar pertama, calon pengguna memahami bahwa Momently adalah layanan untuk membuat undangan pernikahan pixel-art, bisa mencoba tiga latar, dan tahu cara mulai membuat undangan. Dalam satu kali gulir, mereka bisa membaca manfaat untuk tamunya.

**Cara memakai dokumen ini.** Berikan dokumen ini ke model yang memiliki akses ke repo. Kerjakan daftar centang secara berurutan. Spesifikasi untuk perubahan ini ada di bawah. [Desain landing lama](../specs/2026-11-25-landing-world-design.md) menjelaskan asal komponen dan aset. Bagian tentang tiga peta dan konfigurator panjang di desain lama sudah digantikan oleh rencana ini.

## Bukti awal dan ukuran keberhasilan

Pengukuran Browser MCP pada landing publik tanggal 25 November 2026, saat dibuka dari atas. Posisi dihitung dalam piksel CSS. Kolom posisi menunjukkan awal bagian pemilih tema saat ini.

| Viewport | Tinggi halaman lama | Posisi pemilih tema | Target tinggi halaman baru* |
| --- | ---: | ---: | ---: |
| Desktop 1920 × 903 | 4.872 px (5,4 layar) | 3.287 px | ≤ 1.806 px (2 layar) |
| Simulasi HP 390 × 844 | 5.746 px (6,8 layar) | 3.072 px | ≤ 2.110 px (2,5 layar) |

Pada desktop, tiga peta berturut-turut memakai sekitar 2.384 px. Menghapus pengulangan ini lebih berdampak daripada mengecilkan font atau jarak antartombol. *Angka target adalah usulan untuk zoom 100% dengan ukuran font bawaan. Pada zoom tinggi atau layar pendek, beri ruang agar konten tetap bisa dibaca dan digulir.*

## Bentuk halaman yang akan dibangun

| Urutan | Isi dan perilaku |
| --- | --- |
| Header | Merek Momently di kiri dan tombol **Buat Undangan** di kanan. Gunakan header tipis dalam alur dokumen agar area atas hero tetap terlihat. |
| Hero | Satu diorama danau dengan pasangan dan pendamping. Kotak dialog menampilkan H1 **Buat undangan pernikahan pixel-art kalian**. Satu kalimat pendukung berbunyi “Pilih latarnya, bagikan undangannya, dan ajak tamu menjelajahi hari pernikahan kalian.” Tampilkan **Buat Undangan** sebagai aksi utama dan **Lihat Demo** sebagai aksi kedua. Judul terbaca penuh saat halaman dibuka. |
| Pilihan di hero | Letakkan label **Coba latar** dengan tiga tombol **Danau**, **Pendopo**, **Pantai** di dekat diorama. Ketiganya terlihat pada layar pertama di dua viewport acuan. Pengunjung mengetuk satu pilihan dan melihat latar berubah di tempat. |
| Manfaat | H2 **Yang bisa dilakukan tamu**. Tiga uraian pendek, disusun mendatar di desktop dan vertikal di HP. **Jadwal dan lokasi** — “Lihat waktu acara dan buka lokasinya di Google Maps.” **Konfirmasi hadir** — “Kirim kabar kehadiran lewat undangan.” **Buku tamu** — “Tinggalkan ucapan dan doa untuk pasangan.” Akhiri bagian ini dengan tombol **Buat Undangan**. |
| Footer | Nama produk dan keterangan singkat dalam satu baris jika muat. |

Pertahankan warna dan tipografi proyek, bingkai dialog, dan tekstur pixel-art. Pakai kontras tertinggi untuk tombol utama. Di desktop, beri ruang agar pasangan, teks, dan pilihan latar terbaca bersamaan. Di HP, pisahkan posisi sprite dari area teks dan biarkan tombol membungkus. Potong tinggi melalui pengurangan bagian halaman. Hindari tinggi tetap, teks terpotong, area gulir bersarang, atau carousel sebagai cara mengejar target.

**Batas fitur.** Pilihan latar di landing adalah pratinjau lokal. Tombol **Buat Undangan** membuka alur dashboard yang sudah tersedia, termasuk layar masuk jika diperlukan. **Lihat Demo** membuka undangan contoh Raka & Nadya. Delapan venue, busana, dan pendamping tetap tersedia di editor. Pekerjaan hanya mencakup landing dan tes yang terkait. Harga, autentikasi, database, aset baru, dan deploy berada di luar lingkup.

## Peta kode untuk pelaksana

| Berkas | Peran dalam perubahan |
| --- | --- |
| `src/pages/LandingPage.tsx` | Tempat utama perubahan struktur, teks, state venue, dan tombol. Pertahankan antarmuka `LandingPage({ onNavigate })`. |
| `src/components/landing/WorldScene.tsx` | Gunakan kembali pembuat diorama. Prop `venue` menentukan gambar dan atribut `data-venue`. Komponen ini sudah menggambar ketiga sprite. |
| `src/components/landing/RpgDialogBox.tsx` | Gunakan kembali bingkai hero dengan `speaker="Momently"`, `asHeading`, dan `speedMs={0}`. Komponen sudah menyediakan teks judul lengkap untuk pembaca layar. |
| `src/styles.css` | Ubah aturan landing di bawah komentar `LANDING WORLD`. Kelas seperti `.preset-pill` dan `.rpg-quest-pill` juga dipakai oleh halaman lain. Batasi aturan baru pada landing. |
| `tests/app.test.tsx` | Pisahkan ekspektasi hero baru dari ekspektasi lama untuk player dan kartu thumbnail. Pertahankan kasus router/domain. |
| `tests/landing.test.tsx`, `src/components/landing/useActiveScene.ts` | Pertahankan tes dialog dan gambar. Tinjau tes observer dan hook setelah penghapusan tiga peta. |
| `src/App.tsx`, `src/lib/assets.ts`, `src/pages/DashboardPage.tsx`, `src/components/rpg/InvitationPlayer.tsx` | Rujukan untuk navigasi, kunci venue, pilihan editor, dan fitur tamu. |

## 1. Ganti perjalanan tiga peta dengan satu hero interaktif

- [ ] Jalankan `npm test -- tests/app.test.tsx tests/landing.test.tsx` untuk mendapatkan kondisi awal. Saat rencana ditulis, 7 tes lulus. jsdom mencetak peringatan canvas karena player lama terpasang di landing.
- [ ] Perbarui kasus landing di `tests/app.test.tsx` sebelum mengubah halaman. Render `LandingPage` dengan callback navigasi yang bisa diperiksa. Uji satu H1 sesuai teks di tabel, satu `.world-scene`, dan satu grup bernama **Coba latar** dengan tiga tombol. Jalankan tes terfokus dan pastikan susunan lama gagal pada ekspektasi baru.
- [ ] Di `LandingPage.tsx`, gunakan satu state bertipe `VenueBgKey`. Tetapkan pasangan label dan nilai berikut. Nilai awal landing adalah Danau. Seed lokal saat ini memakai Pendopo, jadi tentukan nilai awal di landing. Ambil busana dan pendamping dari nilai demo yang sudah dipakai.

  | Tombol | Nilai `venue` |
  | --- | --- |
  | Danau | `venue_moonlit_lake_dock` |
  | Pendopo | `venue_pendopo_courtyard` |
  | Pantai | `venue_beach_ceremony` |

- [ ] Render satu `WorldScene` dengan venue terpilih. Setiap pilihan memakai `button type="button"` dengan `aria-pressed` dan indikator visual yang jelas. Pertahankan `id="coba"` pada grup agar tautan lama `/#coba` tetap menemukan pemilih. Gunakan aset lewat mekanisme `getAssetMeta` yang sudah disediakan `WorldScene`.
- [ ] Pasang teks dan tombol sesuai tabel. Panggil `onNavigate("/dashboard")` dan `onNavigate("/u/raka-nadya")` melalui tombol masing-masing. Klik latar hanya memanggil setter venue. Hapus `JOURNEY_SCENES`, pemanggilan observer, konfigurator delapan venue, pilihan busana/pet, `previewBundle`, dan mount `InvitationPlayer` dari landing.
- [ ] Uji urutan Danau → Pantai → Pendopo → Danau. Setelah setiap klik, cocokkan `data-venue` pada hero dengan kunci di tabel, periksa tepat satu tombol berstatus ditekan, dan pastikan callback navigasi belum terpanggil. Uji kedua tujuan CTA dalam lingkup hero dengan `within(...)` agar duplikat tombol di header/footer tidak menyamarkan kesalahan.
- [ ] Jalankan kembali tes terfokus. Referensi lama ke `.rpg-player-shell` di tes landing harus sudah diganti dengan pemeriksaan hero. Tes untuk player undangan publik tetap berlaku.

## 2. Ringkas konten dan tata letak responsif

- [ ] Tambahkan tes untuk H2, ketiga manfaat, serta aksi **Buat Undangan** di bagian manfaat. Periksa target navigasinya. Jalankan tes dan lihat kegagalannya sebelum menambahkan bagian tersebut.
- [ ] Implementasikan manfaat dan footer sesuai tabel. Gabungkan ajakan terakhir ke bagian manfaat. Hilangkan panel penutup lama yang mengulang demo. Gunakan elemen semantik yang ada di HTML, satu `main`, serta heading secara berurutan.
- [ ] Sesuaikan CSS hero dan header. Tinjau `.world-scene` yang semula memiliki `min-height: 100dvh` dengan header mengambang, dan `.world-scene-step` yang memakai `88dvh`. Jaga ketajaman sprite, kontras teks pada tiga venue, fokus keyboard yang terlihat, target sentuh sekitar 44 px, dan perilaku `prefers-reduced-motion`. Saat animasi bob dimatikan, pastikan sprite tetap berada di posisi tengah yang benar.
- [ ] Cari pemakai `useActiveScene`, `sceneRef`, dan selector khusus peta/picker dengan `rg -n 'useActiveScene|sceneRef|world-scene-step|world-journey-track|world-try-|venue-thumb-' src tests`. Jika hook hanya tersisa di tesnya, hapus hook, `SceneProbe`, dan tes observer tersebut dalam perubahan yang sama. Bersihkan prop serta CSS yang kehilangan semua pemakai. Pertahankan pengujian sprite, reduced motion, dan akses pembaca layar.
- [ ] Jalankan `npm test -- tests/app.test.tsx tests/landing.test.tsx tests/player.test.tsx`. Pastikan landing baru dan player publik sama-sama lulus.

## 3. Verifikasi di aplikasi yang dirender

- [ ] Jalankan `npm test`, `npx tsc --noEmit`, dan `npm run build`. Ketiganya harus berhasil. Build Vite sendiri belum memeriksa seluruh tipe TypeScript.
- [ ] Jalankan `npm run dev` dan buka URL lokal dari output Vite. Pakai konfigurasi pengembangan dengan database lokal untuk pengujian demo. Buka halaman dari posisi paling atas pada ukuran **1920 × 903** dan **390 × 844**, zoom 100%. Tunggu font dan gambar selesai dimuat.
- [ ] Tempel cuplikan berikut di konsol Chrome pada setiap ukuran. Untuk Browser MCP, kirim fungsi di dalam kurung ke perintah `eval`. Simpan hasil di laporan akhir pelaksana. `pilihanTerlihat` harus bernilai `true`, jumlah layar memenuhi target tabel, dan `overflowX` bernilai `false`.

  ```js
  (() => {
    const root = document.documentElement;
    const pilihan = [...document.querySelectorAll('#coba button')];
    return {
      viewport: [innerWidth, innerHeight],
      tinggi: root.scrollHeight,
      layar: root.scrollHeight / innerHeight,
      pilihanTerlihat: pilihan.length === 3 && pilihan.every(button => {
        const rect = button.getBoundingClientRect();
        return rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight;
      }),
      overflowX: root.scrollWidth > root.clientWidth
    };
  })()
  ```

- [ ] Periksa secara visual bahwa CTA dan ketiga tombol latar terlihat utuh sejak awal. Coba ketiganya tanpa menggulir. Gambar harus benar-benar berganti, sprite tidak tertutup teks, fokus tetap di tombol, dan posisi halaman tidak meloncat. Gulir satu tinggi viewport. Bagian manfaat harus sudah terjangkau.
- [ ] Coba lebar 320 px dan zoom 200% untuk teks panjang. Semua tombol tetap dapat dijangkau walaupun halaman bertambah tinggi. Uji Tab, Enter/Space pada pemilih, dan emulasi reduced motion. Cek juga bahwa `/#coba` membuka pemilih. Lakukan pemeriksaan visual karena CSS `overflow-x: hidden` bisa menyembunyikan elemen terpotong walau angka overflow tampak baik.
- [ ] Buka **Lihat Demo**, pastikan undangan Raka & Nadya dapat dibuka. Gunakan tombol Kembali, lalu **Buat Undangan** dan pastikan alur dashboard terbuka. Periksa halaman demo dan layar awal dashboard untuk mendeteksi perubahan CSS bersama. Jalankan pengujian ini di lingkungan lokal.
- [ ] Laporkan file yang berubah, hasil tes/build, tinggi dan jumlah layar sebelum–sesudah, serta satu tangkapan layar hero untuk setiap ukuran acuan. Nyatakan pemeriksaan yang belum berjalan jika ada.
