# Perbaikan potongan karakter dan celah latar hero Momently

**Tujuan.** Ilustrasi Danau, Pendopo, dan Pantai menutup seluruh hero, termasuk saat teks membungkus. Kedua mempelai dan kelinci terlihat utuh di atas permukaan venue, dari HP kecil sampai monitor ultrawide.

**Mulai dari working tree terbaru.** Saat rencana ini ditulis, perbaikan pijakan dan fokus ada sebagai perubahan lokal di atas commit `2e307af`. Periksa `git status --short` dan `git diff` sebelum mengedit. Prasyaratnya adalah `.world-scene-stage` di `WorldScene.tsx` sudah memuat gambar latar dan ketiga sprite, serta tombol dialog sudah punya garis fokus burgundy. Jika memakai clone yang hanya berisi commit tersebut, salin perubahan lokal sebelumnya dulu. [Rencana pijakan dan fokus](2026-11-25-fix-pijakan-dan-fokus-hero.md)

## Reproduksi sebelum mengedit

| Viewport | Gejala pada versi yang direview |
| --- | --- |
| 3440 × 1440 | Bagian atas sprite pengantin perempuan berada sekitar 112 px di atas hero. Tinggi sprite terus bertambah mengikuti lebar ilustrasi, sedangkan kaki berada 355 px dari atas. |
| 1920 × 903 | Ada celah sekitar 20 px di kiri dan kanan. `100cqw` mengacu pada lebar konten hero setelah padding horizontal. |
| 390 × 844 | Latar Danau dan Pendopo berhenti sekitar 35 px sebelum tepi bawah. Tinggi ilustrasi 980 px dengan posisi atas −275 px hanya menutup sampai 705 px, sementara hero setinggi 740 px. |
| 320 × 568 | Celah bawah pada Danau sekitar 73 px ketika teks dan tombol membungkus. |

Ukuran halaman terakhir yang terukur adalah 1.231 px pada desktop acuan dan 1.392 px pada HP 390 × 844. Pertahankan batas dari [rencana landing ringkas](2026-11-25-landing-saas-ringkas.md).

## 1. Hitung potongan latar dari area hero yang sebenarnya

- [ ] Di `src/components/landing/WorldScene.tsx`, tambahkan satu pembungkus dekoratif untuk `.world-scene-stage`. Tempatkan pembungkus sejajar dengan vignette dan overlay. Jadikan pembungkus `aria-hidden`, `pointer-events: none`, `position: absolute; inset: 0`, dan `container-type: size`. Dialog serta pemilih venue tetap berada dalam alur dokumen dan menentukan tinggi hero. Pindahkan tanggung jawab sebagai query container dari hero ke pembungkus. Dengan begitu, unit `cqw` dan `cqh` pada stage mengacu pada seluruh area yang harus tertutup.
- [ ] Di `src/styles.css`, ganti perhitungan lebar dan offset lama dengan satu perhitungan tinggi stage. Pertahankan rasio aset **6:5**, rata tengah horizontal, dan satu bidang yang sama bagi gambar serta sprite. Definisikan `f` sebagai fraksi tinggi gambar untuk kaki pasangan (Danau/Pendopo 0,61 dan Pantai 0,56). Definisikan `a` sebagai jarak kaki dari atas hero (355 px di desktop dan 323 px di HP). Gunakan pecahan desimal bertitik dalam CSS.
- [ ] Hitung **H**, tinggi ilustrasi, sebagai nilai terbesar dari empat panjang di bawah. Ini bisa ditulis memakai custom properties, `max()` dan `calc()`. Semua pengali atau pembagi berupa angka tanpa satuan.

  | Batas bawah untuk H | Alasan |
  | --- | --- |
  | 1.000 px desktop atau 980 px untuk lebar ≤ 767 px | Mempertahankan skala awal venue pada layar sempit. |
  | Lebar pembungkus × 5 / 6 | Lebar gambar mencakup seluruh hero. |
  | a / f | Tepi atas gambar mencapai atau melewati tepi atas hero. |
  | (tinggi pembungkus − a) / (1 − f) | Tepi bawah gambar mencapai atau melewati tepi bawah hero. |

  Terapkan tinggi **H**, lebar **H × 6 / 5**, dan posisi atas **a − f × H**. Hapus aturan mobile lama untuk tinggi 980 px dan offset −275/−226 px yang bisa menimpa perhitungan baru. Pakai padding hero yang ada untuk dialog. Dengan pendekatan ini, pemotongan gambar mengikuti tinggi konten ketika teks membungkus.

## 2. Batasi skala karakter tanpa menggeser titik pijaknya

- [ ] Untuk tinggi sprite, gunakan nilai terkecil antara ukuran persentase saat ini dan batas piksel. Titik awal yang sudah dicoba di browser adalah mempelai pria `min(15.5%, 245px)`, mempelai perempuan `min(16.5%, 260px)`, dan kelinci `min(9.5%, 150px)`. Dengan kaki di 355 px, batas 260 px menyisakan sekitar 95 px di atas kepala pada ultrawide.
- [ ] Pakai variabel fraksi **f** yang sama untuk `top` kedua mempelai. Untuk kaki kelinci, gunakan **f × 100% + min(5%, 75px)** terhadap tinggi stage. Ini menjaga kelinci sedikit di depan pasangan tanpa membuatnya masuk ke dialog saat lebar layar bertambah. Pertahankan `translate(-50%, -100%)` dan periksa pijakan di setiap venue.
- [ ] Periksa `tests/landing.test.tsx`. Tes yang sudah ada memeriksa `data-venue`, gambar pada stage, dan ketiga sprite di dalamnya. Pertahankan cakupan itu. Perubahan ini menyangkut geometri CSS sehingga bukti utama ada di browser. Gunakan komponen dan aset yang ada.

## 3. Verifikasi hasil

- [ ] Buka aplikasi lokal. Uji **Danau, Pendopo, dan Pantai** pada 320 × 568, 390 × 844, 767 × 900, 768 × 900, 1920 × 903, dan 3440 × 1440. Bandingkan kedua sisi breakpoint 767–768 px. Tunggu font dan gambar selesai dimuat sebelum mencatat hasil.
- [ ] Jalankan cuplikan ini dari konsol browser untuk setiap kombinasi. Toleransi 1 px hanya untuk pembulatan subpiksel. Ketiga kondisi boolean harus bernilai `true`.

  ```js
  (() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const hero = box('.world-scene');
    const stage = box('.world-scene-stage');
    const dialog = box('.rpg-dialog-box');
    const sprites = [...document.querySelectorAll('.world-sprite')]
      .map(el => el.getBoundingClientRect());
    return {
      latarPenuh: stage.left <= hero.left + 1 && stage.right >= hero.right - 1 &&
        stage.top <= hero.top + 1 && stage.bottom >= hero.bottom - 1,
      karakterUtuh: sprites.length === 3 && sprites.every(r =>
        r.top >= hero.top - 1 && r.left >= hero.left - 1 &&
        r.right <= hero.right + 1 && r.bottom <= hero.bottom + 1),
      karakterDiAtasDialog: sprites.every(r => r.bottom <= dialog.top + 1),
      tinggiHalaman: document.documentElement.scrollHeight
    };
  })()
  ```

- [ ] Lihat sendiri papan dermaga, pelataran, dan pasir di bawah kaki. Periksa keempat tepi hero serta jarak kepala dan kelinci dari dialog. Ulangi satu lintasan dengan reduced motion. Di 1920 × 903 dan 390 × 844, kedua CTA dan tiga pilihan venue harus terlihat di layar pertama. Batas tinggi halaman berturut-turut 1.806 px dan 2.110 px. Di 320 × 568, tombol boleh dicapai dengan menggulir.
- [ ] Gunakan Tab untuk memeriksa garis fokus burgundy di dialog. Coba pergantian venue, buka **Lihat Demo** ke `/u/raka-nadya`, lalu kembali dan buka **Buat Undangan** ke `/dashboard`. Jalankan `npm test`, `npx tsc --noEmit`, dan `npm run build`.
- [ ] Laporkan hasil matriks viewport × venue, tinggi halaman acuan, dan hasil pengujian. Sertakan screenshot sesudah perbaikan yang memperlihatkan **seluruh hero** di ultrawide, desktop biasa, dan HP, sehingga kepala serta tepi latar bisa diperiksa. Seluruh pekerjaan dan pengujian dilakukan di lokal.
