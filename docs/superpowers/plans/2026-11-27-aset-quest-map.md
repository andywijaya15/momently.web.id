# Aset Quest Map Momently: rencana dan serah terima

**Tujuan:** menghadirkan pengalaman Quest Map vertikal interaktif beserta pasangan modern & adat yang berjalan menyamping menyusuri rute janur, jembatan bunga, taman doa, peti tanda kasih, hingga pendopo akad.

**Brief:** referensi lokal `/home/aoi2/Downloads/yuvite2Dpromo.mp4` menunjukkan peta, perjalanan pasangan ke area akad, ucapan tamu dan hadiah. Ilustrasi orisinal bertema pernikahan Indonesia memakai janur, jembatan bunga, dan pendopo serta menggunakan kembali avatar tamu, emote, dan peti hadiah Momently.

**Format:** mengikuti `assets/catalog.json` dan eksportir `assets/_tools/process_gen.py` + `assets/_tools/build_quest_assets.py`. Katalog menyimpan ukuran piksel **ekspor per frame**; ukuran di dunia permainan = ukuran ekspor dibagi `scale` (4). Aplikasi membaca katalog lewat `src/lib/assets.ts` (`getAssetMeta`, `hasAsset`). Tidak ada dependensi runtime baru.

## Checklist batch pertama (Aset & Kalibrasi)

- [x] Periksa katalog: 110 entri awal, 8 latar venue, pengantin modern/adat sudah punya `walk_up` dan `walk_down`; `icon_map` bukan gambar peta.
- [x] Ekspor `quest_map_pendopo` ke `assets/backgrounds/` sebagai peta tanpa teks atau karakter, berukuran 960 × 1280 (240 × 320 di dunia permainan).
- [x] Ekspor `groom_modern_walk_right`, `bride_modern_walk_right`, `groom_adat_walk_right`, dan `bride_adat_walk_right` ke `assets/characters/`. Empat frame per tokoh, 150 ms per frame, urutan kiri ke kanan. Untuk jalan ke kiri, cerminkan satu frame saat menggambar (`flip = true`).
- [x] Daftarkan kelima nama di katalog (total **115** entri unik) dan simpan sumber `.aseprite` di `assets/aseprite/`. Sprite animasi memiliki PNG diam, `_sheet.png` horizontal, dan `_sheet.json`.
- [x] Periksa ukuran, transparansi, empat pose unik, kesamaan PNG diam dengan frame pertama, dan kecocokan antara ekspor dan katalog. [Lihat animasi di atas peta](preview-quest-pendopo.gif).

## Integrasi interaktif Quest Map (Langkah 1–3)

- [x] Kalibrasi koordinat dunia `240 × 320`: rute jalan kaki pasangan `[[120, 304], [120, 260], [121, 228], [147, 204], [160, 192], [162, 180], [152, 166], [135, 147], [108, 139], [86, 138], [84, 123], [102, 112], [118, 102], [120, 91]]` (cabang `wishes` ke `[107, 228]`, cabang `gift` ke `[145, 214]`, jarak kaki pasangan `±10` unit sehingga 100% tetap di atas jalan batu & jembatan bunga) dan pin `{'pendopo': [120, 56], 'wishes': [48, 218], 'gift': [200, 218]}`.
- [x] **1. Peta ke akad (`src/components/rpg/InvitationPlayer.tsx`, `src/styles.css`).** Setelah `Buka undangan`, panggung beralih ke `sceneMode = "map"` (tersedia tombol tukar `🏛 Pelaminan` / `🗺 Peta Quest` di HUD publik & pratinjau compact). Pin HTML selaras 1:1 dengan koordinat `240 × 320` lewat variabel CSS `--qmap-x/y/w/h`, dapat difokuskan lewat keyboard, tinggi sentuh minimal 44 px, memulihkan fokus saat modal ditutup, dan menyembunyikan pin acara bila `bundle.events` kosong.
- [x] **2. Gerak pasangan (`src/components/rpg/RpgDioramaCanvas.tsx`).** `pickWalkDirection` dan `resolveCoupleSprite` memilih sheet samping (`walk_right`, dicerminkan untuk `walk_left`) saat gerak horizontal dominan, mempertahankan busana adat bila sheet samping tidak tersedia (tidak pernah diganti tuksedo), dan langsung menempatkan pasangan pada pose tiba (`frame: 0`, `walk_down`) saat `prefers-reduced-motion` aktif.
- [x] **3. Adegan tamu dan hadiah.** Menampilkan maksimal 6 avatar RSVP aktif (`!is_hidden`) beserta balon ucapan asli di area `wishes` (nol avatar & nol balon palsu bila belum ada ucapan), serta peti tertutup/terbuka + pin `Amplop & Kado` hanya saat `bundle.gift_accounts.length > 0`.
- [x] **4. Verifikasi akhir aset, tata letak mobile/desktop, dan build produksi.** Diverifikasi lewat `npm test` (8 berkas uji, 43/43 lulus), `npx tsc --noEmit` (0 galat), `npm run build` (`vite build` sukses), uji respons HTTP lokal Vite (`200 OK` pada `/u/raka-nadya`, `/dashboard`, dan `/assets/backgrounds/quest_map_pendopo.png`), serta komposit pembuktian piksel deterministik mobile `390 × 844` & pratinjau compact `440 px` (`/tmp/verify_mobile_quest_map.png` + `preview-quest-pendopo.gif`): keempat sprite `walk_right` memiliki 0 piksel fringe magenta & telapak kaki menapak penuh, rute jalan batu terkalibrasi 100% bebas injak rumput/air pada ketiga tujuan (`pendopo`, `wishes`, `gift`), serta kamera safe-band, dock bawah mobile Quest Map, dan spanduk compact memiliki 0 tumpang-tindih UI pada viewport `390×844`, `390×720`, `375×667`, `360×740`, `844×390`, `1280×800`, dan `440 px` compact.
