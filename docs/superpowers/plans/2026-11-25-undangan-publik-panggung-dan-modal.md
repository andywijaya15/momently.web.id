# Rencana Antigravity — undangan publik Momently dengan panggung penuh dan menu samping

## Hasil yang ingin dilihat tamu

Saat tamu membuka undangan, ballroom, pasangan, dan nama tamu langsung terlihat. Setelah menekan **Buka Undangan**, sampul menghilang dan tamu tetap berada di tempat yang sama. Enam kotak kecil di sisi panggung mengantar tamu ke detail. Menekan **Acara** membuka jadwal di atas ballroom. Menutupnya mengembalikan tamu ke ballroom. Menekan **Galeri** membuka album; satu ketukan pada thumbnail memperbesar foto yang dipilih.

**Interpretasi desain.** “Animasi sampai bawah” berarti area dunia animasi mengisi tinggi layar HP sampai tepi bawah. Di desktop, dunia melebar sampai tepi kiri dan kanan. Perubahan ini tentang ukuran dan komposisi panggung. Durasi animasi dan jumlah babak tetap mengikuti player. “Kotak di samping” berarti tombol menu bergambar, masing-masing dengan satu label yang terbaca. Rancangan berlaku untuk template undangan publik semua pasangan, dengan Andy & Lidia sebagai referensi visual.

## Kondisi awal yang sudah diperiksa

- Pada halaman publik Andy & Lidia, venue yang tampil adalah `venue_art_deco_ballroom`. Di viewport 1920 × 903, canvas hanya sekitar 518 × 432 px. Panel konten di kanannya memakai sekitar 534 px. Galeri menampilkan empat thumbnail. Setelah foto diklik, elemen `.rpg-lightbox` muncul dalam alur halaman (`position: static`), tanpa tombol tutup. Escape tidak menutupnya. [Undangan referensi](https://lidia-andy.momently.web.id/)
- `src/pages/PublicInvitationPage.tsx` memuat bundle menurut slug, nama tamu dari `?to=`, opsi preview, dan callback RSVP. Wrapper luar menambah padding. `src/components/rpg/InvitationPlayer.tsx` dipakai oleh halaman publik **dan** preview `compact` dalam dashboard. Player sudah memuat sampul, musik, enam detail, album, riwayat RSVP, dan peti hadiah.
- `src/components/rpg/RpgDioramaCanvas.tsx` menggambar venue, pasangan, pet, kru per babak, dan efek di dunia logis 240 × 200 dengan framebuffer tetap 960 × 800. Dialog narator juga digambar ke bagian bawah canvas. Di `src/styles.css`, viewport memakai rasio 6:5 dan desktop memakai kolom tetap 520 px. Mengubah tinggi CSS saja akan mendistorsi gambar.

## Bentuk layar dan penempatan kontrol

```text
HP potret, sesudah sampul dibuka        Desktop lanskap, sesudah sampul dibuka
┌──────────────────────────────┐       ┌─────────────────────────────────────────────────┐
│ Nama pasangan        Musik   │       │ Nama pasangan                             Musik │
│                              │       │                                                 │
│ [Mempelai]          [Galeri] │       │ [Mempelai]       venue dan dekorasi     [Galeri] │
│ [Acara]   pasangan    [RSVP] │       │ [Acara]          pasangan dan pet        [RSVP] │
│ [Kisah]   dan pet   [Amplop] │       │ [Kisah]                                [Amplop] │
│                              │       │                                                 │
│ lantai dan dekorasi venue    │       │        narasi pendek       Lanjut babak         │
│ narasi pendek   Lanjut babak │       └─────────────────────────────────────────────────┘
└──────────────────────────────┘
```

- **Panggung.** Satu area dari tepi ke tepi. Di Ballroom, tonjolkan lantai, pelaminan, dan pasangan di tengah. Pada HP, gunakan kedalaman lantai untuk meneruskan gambar ke bawah. Pada desktop, beri ruang pada dekorasi dan kru di sisi kiri dan kanan. Ambil venue, busana, pet, nama, tanggal, musik, dan detail dari bundle. Ketiga lapisan visual adalah latar venue, sprite/efek, lalu kontrol HTML.
- **Kotak samping.** Kiri dari atas ke bawah: Mempelai, Acara, Kisah. Kanan: Galeri, RSVP, Amplop. Pakai `DOCK_ITEMS` sebagai sumber keenam tombol, ikon dari katalog, dan aset bingkai/tombol yang sudah ada. Susun memakai CSS Grid dengan urutan DOM yang dapat diprediksi. Label selalu terlihat; target sentuh minimal 44 × 44 px. Di HP kecil, kecilkan hiasan dan jarak antarkotak terlebih dahulu. Sisakan koridor di tengah agar pasangan terlihat. Jika layar mendatar sangat pendek, izinkan area kontrol bergulir atau menata ulang kotaknya dalam sisi yang sama.
- **Sampul.** Nama pasangan, tanggal, nama tamu, dan tombol buka tetap dapat dibaca di atas venue. Setelah sampul dibuka, pindahkan nama pasangan dan kontrol musik ke tepi atas. Dialog narasi pendek dan tombol **Lanjut babak** di bawah. Gunakan bingkai `frame_dialog` dan ukuran huruf HTML yang tetap terbaca saat layar berubah.
- **Modal detail.** Pada desktop, panel perkamen berjudul di tengah dengan dunia tetap tampak di sekelilingnya. Pada HP, panel muncul dari bawah, setinggi isi sampai batas ruang tersedia. Bagian isi bisa digulir. Judul dan **Tutup** tetap mudah dijangkau. Saat memperbesar foto, foto mengambil ruang utama dengan latar gelap dan caption terbaca.

## Urutan implementasi

### 1. Pisahkan panggung publik dari preview editor

- [ ] Periksa `git status --short`. Kerjakan di atas working tree saat ini dan pertahankan pekerjaan landing yang sudah ada. Fokus pada player undangan, stylesheet terkait, dan tes player. Gunakan React, TypeScript, CSS, serta katalog aset yang sudah terpasang.
- [ ] Di `PublicInvitationPage.tsx`, ganti wrapper berpading pada jalur sukses dengan kelas halaman undangan publik. Di `InvitationPlayer.tsx`, beri pembeda eksplisit antara player publik dan `compact` dengan prop yang sudah ada. Ganti shell publik dua kolom/panel bawah dengan satu panggung. Scope aturan viewport penuh ke publik. Pertahankan ukuran preview editor di dalam kolom dashboard dan perilaku pemuatan, error, deep link `/u/:slug`, subdomain, serta `?to=` dan `?preview=1`.
- [ ] Atur panggung publik relatif, lebar kontainer penuh, dan tinggi mengikuti viewport dinamis (`100dvh` dengan fallback). Aset mengisi sampai tepi, sedangkan kontrol menghormati `env(safe-area-inset-*)`. Hindari padding global pada `body` dan aturan fullscreen yang turut membesarkan dashboard. Gunakan layout normal yang tetap dapat digulir bila zoom teks atau keyboard HP menyisakan ruang terlalu pendek untuk kontrol.

### 2. Buat komposisi animasi potret dan lanskap

- [ ] Di `RpgDioramaCanvas.tsx`, pertahankan sistem sprite dan koordinat babak. Beri renderer mode presentasi publik/compact, dengan compact sebagai perilaku lama. Ukur **area panggung** menggunakan `ResizeObserver` dan baca ukuran awal saat mount. Hitung ulang area gambar saat resize/rotasi tanpa mereset babak, membuka kembali sampul, atau memulai musik ulang.
- [ ] Gambar framebuffer mengikuti rasio panggung aktual. Gunakan skala seragam untuk sumbu X/Y, ukuran internal yang terukur pada layar ber-DPR tinggi, `imageSmoothingEnabled = false` setelah perubahan ukuran, dan `image-rendering: pixelated`. Pakai satu transform untuk venue dan sprite yang berdiri di atasnya. Uji posisi kaki serta batas kepala pada setiap komposisi. Sisakan area aman di tengah bagi pasangan dan pet serta ruang untuk dua kolom tombol.
- [ ] Untuk memanfaatkan aset utuh, komposisikan venue asli di sekitar titik pijak. Jika skala seragam menyisakan area tambahan, teruskan **permukaan yang cocok** dengan tile/dekorasi dari `assets/catalog.json`. Untuk Ballroom coba `tile_marble`, `tile_carpet_red`, `brass_floor_lantern`, atau `orchid_planter`. Inspeksi dulu sambungan warna/perspektif; pilih sedikit aset yang cocok. Untuk latar lain gunakan crop pada area aman atau perpanjangan permukaan sesuai venue. Hindari meregangkan gambar, mengulang satu ballroom penuh, atau mengisi tepian dengan versi blur. Pastikan lantai dan efek benar-benar mencapai bagian bawah HP dan kedua sisi desktop.
- [ ] Pindahkan narasi yang sekarang dilukis di koordinat tetap canvas ke overlay HTML untuk **mode publik**. Gunakan satu sumber teks narator untuk kedua mode agar tidak tampil dua kali. Render ikon, teks, tombol dan dialog dengan HTML semantik. Pertahankan animasi kru per babak, pet, avatar RSVP, dan efek peti hadiah. Pada reduced motion, tampilkan pose stabil dan gambar ulang setelah aset selesai dimuat. Bersihkan observer serta `requestAnimationFrame` ketika player dilepas. Buka/tutup modal tidak boleh membuat loop animasi tambahan.

### 3. Pindahkan enam menu dan buka detail di satu modal

- [ ] Di `InvitationPlayer.tsx`, bedakan **babak yang sedang digambar** dari **detail yang sedang terbuka**. Contoh bentuk state: `chapter` tetap 0–6, `openDetail` berisi nomor 1–6 atau `null`, dan `selectedPhotoId` berisi ID foto atau `null`. Cover → **Buka Undangan** memulai babak 1 dan musik sesuai alur yang sudah ada. Tamu melihat panggung dahulu. Klik kotak samping menyetel babak dan membuka detailnya. Tutup kembali ke adegan babak itu. **Lanjut babak** mengganti adegan/narasi, berputar dari 6 ke 1, tanpa memaksa modal terbuka. Menu samping mulai aktif sesudah tamu membuka sampul.
- [ ] Gunakan kembali isi keenam detail yang sudah ada. Bila perlu, ekstrak satu komponen konten bersama supaya mode publik dan compact membaca JSX yang sama. Player publik menaruhnya di dialog. Preview compact tetap muat di editor dan bisa mengakses semua babak. Hindari memasang formulir RSVP atau daftar foto yang sama dua kali dalam DOM.

  | Kotak | Isi dan interaksi yang harus tetap berfungsi |
  | --- | --- |
  | Mempelai | Foto atau sprite pengganti, nama lengkap, orang tua, Instagram bila ada, dan kutipan. |
  | Acara | Seluruh acara, waktu, alamat, tombol Maps, serta dress code, aksesibilitas, shuttle, dan livestream jika tersedia. Pertahankan sanitasi URL. |
  | Kisah | Periode, judul, dan cerita sesuai urutan dalam bundle. |
  | Galeri | Thumbnail, caption, dan tampilan foto besar sebagaimana langkah 4. |
  | RSVP | Nama tamu, kehadiran, jumlah orang, avatar, ucapan, status kirim, error, feed, dan kemunculan avatar di adegan. Simpan draf di player ketika modal ditutup; cegah submit ganda saat permintaan masih berjalan. |
  | Amplop | Data rekening dan alamat kado bila ada. Aksi salin memberi status sesuai hasil clipboard dan mempertahankan efek peti hadiah yang sudah ada. |

- [ ] Gunakan satu elemen native `<dialog>` untuk detail publik, dibuka dengan `showModal()`. Hubungkan judul dengan `aria-labelledby`. Sediakan tombol **Tutup**, dukung Escape dan klik backdrop. Klik isi, input, atau foto tidak boleh menutup modal. Sinkronkan peristiwa `cancel`/`close` dengan state React, cegah pemanggilan `showModal()` ganda, dan kembalikan fokus ke tombol pembuka. Saat modal aktif, fokus keyboard tetap di dalam dan gulir hanya berlaku pada isinya. Pulihkan gulir saat ditutup/unmount. Pertahankan posisi adegan serta status audio sepanjang alur.

### 4. Perbaiki galeri sampai foto benar-benar terbuka

- [ ] Ganti `lightboxUrl` dan `div.rpg-lightbox` lama. Klik **Galeri** membuka grid. Klik thumbnail mengganti isi **dialog yang sama** menjadi foto besar berdasarkan `GalleryPhotoItem.id`; URL yang sama pada dua entri tetap dapat dibedakan. Pertahankan urutan `bundle.gallery_photos`. Di preview compact, thumbnail juga harus membuka foto dalam dialog yang berfungsi.
- [ ] Foto memakai `object-fit: contain` agar gambar potret maupun lanskap terlihat utuh. Tampilkan caption dan posisi, misalnya “2 dari 4”. Tambahkan tombol **Sebelumnya**, **Berikutnya**, **Kembali ke galeri**, dan **Tutup**. Di foto pertama/terakhir, nonaktifkan arah yang sudah di batas; satu foto cukup tanpa navigasi antar-foto. Foto tanpa caption mendapat nama aksesibel seperti “Foto 2 dari 4”. Jika gambar gagal dimuat, tamu tetap bisa pindah atau kembali.
- [ ] Tetapkan hierarki keluar: Escape dari foto besar kembali ke grid dan memulihkan fokus ke thumbnail terpilih; Escape dari grid menutup modal dan mengembalikan fokus ke tombol **Galeri**. Tombol **Tutup** menutup dialog langsung. Di compact, kembali ke grid berarti menutup dialog foto dan kembali ke thumbnail pada panel editor. Untuk album kosong, tampilkan satu kalimat dan tombol tutup berfungsi. Pastikan membuka album berikutnya tidak menampilkan foto lama.

### 5. Verifikasi dan bukti untuk review

- [ ] Perbarui `tests/player.test.tsx`. Tes lama mengharapkan info mempelai langsung terbuka sesudah sampul. Uji alur baru: sampul → panggung tanpa modal → masing-masing dari enam menu membuka dialog yang benar → tutup. Pertahankan pemeriksaan Maps, efek peti, dan demo. Tambahkan tes galeri untuk ID/caption yang benar, foto pertama/terakhir, kembali, dan album kosong; RSVP untuk draf, kirim sukses/error, serta tidak terkirim dua kali; compact untuk ukuran terkurung dan akses konten. Jika jsdom memerlukan shim kecil untuk API dialog, batasi pada tes. Verifikasi fokus native dan posisi visual di browser.
- [ ] Gunakan `npm run dev` dengan database lokal untuk uji interaksi. Gunakan `/u/raka-nadya?to=Budi` untuk alur lengkap. Siapkan bundle lokal dengan `venue_art_deco_ballroom` dan empat foto memakai seed/fixture lokal sebagai padanan visual Andy & Lidia. Pakai URL publik sebagai referensi baca. Verifikasi perubahan pada venue kedua dan pada venue lain secara singkat untuk menangkap lantai yang tidak cocok. Seluruh konten tetap mengikuti undangan yang sedang dibuka.

  | Ukuran/kondisi | Yang harus terlihat dan bisa dilakukan |
  | --- | --- |
  | 390 × 844 dan 320 × 568 | Dunia animasi memenuhi layar sampai bawah. Kotak di kiri/kanan bisa diketuk tanpa menutup wajah kedua mempelai. Buka detail panjang dan capai tombol tutup dengan keyboard layar aktif. |
  | 844 × 390 dan tablet 768 × 1024 | Putar perangkat saat modal terbuka. Pilihan foto, babak, dan draf RSVP tetap ada; tombol tutup serta kolom input bisa dijangkau. |
  | 1440 × 900 dan 1920 × 903 | Panggung melebar sampai kedua tepi. Pasangan utuh dan proporsional; tidak ada panel detail permanen atau area kosong bekas kolom kanan. |
  | Galeri dan keyboard | Dari tiap sisi panggung, Tab/Enter membuka menu. Fokus terkurung di dialog. Coba foto potret/lanskap, caption panjang, Escape dua tingkat, tutup langsung, serta foto dengan URL rusak. |
  | Data dan audio | Nama panjang lewat `?to=`, musik setelah interaksi, toggle audio, tombol lanjut, RSVP sukses/gagal pada DB lokal, serta salin rekening. Uji satu kali dengan reduced motion. |
  | Preview dashboard | Lebar preview mengikuti kolom editor. Mengoperasikan formulir editor, mengubah venue, dan membuka preview tetap berfungsi. Cek landing publik di `/` secara singkat. |

- [ ] Jalankan `npm test`, `npx tsc --noEmit`, dan `npm run build`. Serahkan ringkasan perubahan dan bukti dari build lokal: HP dan desktop saat panggung terbuka, modal Acara, album, dan foto yang diperbesar. Tambahkan rekaman pendek atau dua frame berbeda yang memperlihatkan animasi pada panggung penuh. Cantumkan pemeriksaan yang belum terverifikasi. Deploy berada di luar tugas ini.
