# Perbaikan pijakan karakter dan fokus keyboard pada hero Momently

**Hasil yang dituju.** Pasangan dan kelinci berdiri di permukaan yang masuk akal saat pengunjung mengganti latar atau ukuran layar. Pengguna keyboard bisa melihat tombol hero yang sedang mendapat fokus.

**Titik awal.** Review dilakukan pada commit `2e307af`. Landing sudah ringkas dan tombol berfungsi. Tinggi halaman lokal saat review adalah 1.231 px di desktop 1920 × 903 dan 1.352 px di simulasi HP 390 × 844. [Rencana redesign sebelumnya](2026-11-25-landing-saas-ringkas.md) memuat alur produk dan batas tinggi halaman. Tugas ini hanya menyentuh dua temuan visual dari review.

## 1. Tempatkan kaki karakter pada permukaan latar

**Penyebab.** Di `src/styles.css`, gambar venue memakai `background-size: cover` dan `background-position: center top`. Tinggi dan pemotongan gambar berubah mengikuti viewport. Pada saat yang sama, `.world-sprite-groom`, `.world-sprite-bride`, dan `.world-sprite-pet` memakai jarak tetap dari atas hero. Akibatnya, di latar Danau karakter terlihat di langit. Menggeser semua karakter ke bawah beberapa piksel hanya mengoreksi satu komposisi.

- [ ] Jalankan aplikasi lokal, buka landing dari atas, dan ambil gambar awal di 1920 × 903 dan 390 × 844. Klik Danau, Pendopo, dan Pantai. Perhatikan garis kaki yang terlihat pada gambar sprite, batas permukaan, dan posisi kotak dialog.
- [ ] Di `src/components/landing/WorldScene.tsx` dan bagian landing di `src/styles.css`, beri gambar venue dan ketiga sprite satu bidang koordinat mengikuti rasio aset **960 × 800**. Salah satu implementasi CSS yang disarankan adalah menaruh latar dan sprite dalam satu lapisan dekoratif berasio 6:5 yang menutupi area ilustrasi. Potong lapisan tersebut sebagai satu kesatuan. Pertahankan teks dialog dan tombol pada lapisan HTML tersendiri. Gunakan `data-venue` yang sudah ada untuk variasi posisi antarvenue jika diperlukan.
- [ ] Tempatkan titik pijak dalam persen terhadap **gambar utuh**. Kaitkan bagian bawah sprite dengan titik itu, misalnya menggunakan `translate(-50%, -100%)`. Sesuaikan dengan kaki yang terlihat jika PNG punya margin transparan. Periksa juga transform di keyframes `world-bob` dan aturan reduced motion agar keduanya memakai titik pijak yang sama. Untuk animasi diam yang mengangkat seluruh karakter dari lantai, pilihan paling sederhana adalah menghilangkan gerak vertikal tersebut pada adegan ini.
- [ ] Kalibrasikan pada aset berikut. Titik awal yang bisa dicoba untuk pasangan adalah sekitar tengah gambar secara horizontal dan 60–65% dari atas gambar utuh. Ini perkiraan dari aset, bukan nilai kelulusan. Beri celah antar-pasangan dan taruh kelinci sedikit di depan mereka. Atur potongan gambar bila permukaan tersebut berada di belakang dialog.

  | Pilihan | Aset di `assets/backgrounds/` | Bukti visual yang dicari |
  | --- | --- | --- |
  | Danau | `venue_moonlit_lake_dock.png` | Kedua pasang kaki dan kaki kelinci menyentuh papan kayu di depan pagar dermaga. |
  | Pendopo | `venue_pendopo_courtyard.png` | Ketiganya berdiri di pelataran bermotif di depan tangga pendopo. |
  | Pantai | `venue_beach_ceremony.png` | Ketiganya berdiri di pasir pada lorong di antara kursi, di depan gapura. |

- [ ] Pertahankan aset dari `getAssetMeta`, ketajaman pixel-art, dan akses ke kontrol di hero. Bila elemen pembawa gambar latar berpindah, sesuaikan assertion terkait di `tests/landing.test.tsx`. Pertahankan pemeriksaan venue, aset yang dimuat, dan tiga sprite. Tes jsdom memeriksa struktur. Pemeriksaan pijakan dilakukan di browser.

## 2. Perjelas fokus keyboard di dalam dialog

- [ ] Di `src/styles.css`, cari aturan gabungan `button:focus-visible` untuk header, adegan, dan manfaat. Garis emas `#fde047` di sekitar tombol dialog hanya memiliki kontras sekitar **1,18:1** dengan krem tengah bingkai `#faf3d6`.
- [ ] Tambahkan satu override sesudah aturan tersebut, khusus untuk `.world-scene .rpg-dialog-box button:focus-visible`, dengan `outline-color: var(--burgundy)`. Lebar 3 px dan offset 2 px dari aturan yang ada sudah cukup. Burgundy proyek `#7a1f2b` menghasilkan sekitar **9,16:1** terhadap krem. Tombol pemilih latar dan tombol pada panel gelap tetap memakai indikator emas.
- [ ] Navigasikan halaman via Tab dan Shift+Tab. Periksa kedua tombol **Buat Undangan** dan **Lihat Demo** dalam dialog. Seluruh garis fokus terlihat di semua sisi, dan perpindahan ke tombol **Danau**, **Pendopo**, **Pantai** terlihat jelas. Uji Enter atau Space untuk mengganti latar dan pastikan fokus tetap di pilihan yang ditekan.

## 3. Kriteria selesai dan bukti penyerahan

| Pemeriksaan | Kriteria lulus |
| --- | --- |
| Tiga venue × dua viewport acuan | Di keenam kombinasi, kaki terlihat menyentuh permukaan pada tabel. Kepala, kaki, dan kelinci terlihat utuh serta bebas dari tumpang tindih dialog. |
| Ukuran antara dan layar sempit | Ubah lebar melewati breakpoint 767–768 px. Coba juga 320 × 568. Pijakan tetap masuk akal, tombol bisa dijangkau, dan halaman bisa digulir secara alami. |
| Animasi | Periksa kondisi normal dan `prefers-reduced-motion: reduce`. Posisi istirahat sama dan pergantian venue tidak membuat karakter meloncat ke langit atau menggeser halaman. |
| Kepadatan landing | Pada dua viewport acuan, kedua CTA hero dan ketiga pilihan latar utuh di layar pertama. Tinggi total maksimal 1.806 px di desktop dan 2.110 px di HP pada zoom 100%. |
| Fungsi | Urutan Danau → Pantai → Pendopo → Danau mengganti aset yang terlihat. **Lihat Demo** menuju `/u/raka-nadya`. **Buat Undangan** menuju `/dashboard`. |
| Verifikasi proyek | Jalankan `npm test`, `npx tsc --noEmit`, dan `npm run build`. Ketiganya lulus. |

**Laporan pelaksana.** Cantumkan file yang berubah, hasil tes dan build, tinggi halaman akhir pada dua viewport, serta bukti enam kombinasi venue/viewport. Dua lembar gambar yang masing-masing memuat tiga venue sudah cukup. Sertakan minimal satu gambar saat tombol dialog mendapat fokus melalui keyboard. Sebutkan pemeriksaan yang belum bisa dijalankan. Seluruh implementasi dan verifikasi dikerjakan di lokal.
