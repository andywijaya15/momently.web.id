# Yuvite-Style Playable 2D RPG Controls, HUD & Dialogue Design

## Intent & Why

Hasil pemeriksaan halaman `https://yuvite.com/undangan-game-2d#video-promo` lewat Browser MCP menunjukkan bahwa pengalaman undangan game 2D Yuvite bukan sekadar animasi jalan otomatis di peta, melainkan **game 2D yang benar-benar bisa dimainkan (live & playable)** di browser HP maupun laptop:

1. **Kontrol Karakter Bebas (Virtual D-Pad `▲ ▼ ◄ ►` + Keyboard `WASD`/Panah + Tombol `A (ACTION)` & `B (MENU)`):** tamu dapat menggerakkan karakter di dunia pernikahan 2D atau tetap mengetuk pin lokasi untuk jalan otomatis.
2. **Interaksi Berbasis Jarak (Proximity Zone Trigger):** saat karakter mendekati zona di peta (Pendopo Akad, Jembatan Mempelai, Taman Doa/RSVP, Peti Amplop), muncul indikator zona dan tombol **`A` (ACTION)** langsung membuka fitur zona tersebut.
3. **Top HUD Bergaya RPG Love-Meter (`LEVEL: MATRIMONY`):** panel perkamen pixel-art di bagian atas layar yang menampilkan nama mempelai & tanggal, potret mini kedua mempelai di kiri-kanan, *Love Bar* pink/hijau dengan ikon `❤️`, serta pita `LEVEL: MATRIMONY • [ZONA]`.
4. **Dialog Box RPG Bawah dengan Potret Karakter & Tombol Pilihan (`Ⓐ` / `Ⓑ`):** kotak dialog RPG memiliki bingkai potret pixel-art pembicara di sisi kiri serta tombol aksi cepat (`Ⓐ Konfirmasi Hadir / Aksi Zona`, `Ⓑ Lihat Denah`) di samping tombol `Lanjut babak ▸`.

## Goals, Non-Goals & Anti-Goals

- **Goals:**
  - Menghadirkan kontrol D-Pad sentuh (`▲ ▼ ◄ ►`), kontrol keyboard (`ArrowKeys` / `WASD`), dan tombol `A (ACTION)` + `B (MENU)` di atas panggung Quest Map.
  - Mendeteksi jarak karakter terhadap 4 zona interaksi (`pendopo`, `couple`, `wishes`, `gift`) beserta batas jalan/sungai agar karakter tidak berjalan di atas air sungai di luar jembatan.
  - Memperbarui Top HUD dengan potret mini mempelai, Love Bar `❤️`, dan pita `LEVEL: MATRIMONY`, serta menambahkan bingkai potret pembicara dan tombol pilihan `Ⓐ` / `Ⓑ` di kotak dialog bawah.
  - Mempertahankan 100% kompatibilitas dengan seluruh 43 tes yang sudah ada.
- **Non-Goals:**
  - Tidak menambahkan engine fisika eksternal (Phaser/PixiJS) atau dependensi npm baru.
  - Tidak menghapus pin lokasi HTML di peta (tamu yang ingin langsung klik pin lokasi tetap bisa melakukannya).
- **Anti-Goals:**
  - Jangan menangkap tombol `WASD` / panah saat fokus pengguna berada di dalam `<input>`, `<textarea>`, atau `<select>` (misalnya saat mengetik form RSVP) atau saat modal `<dialog>` sedang terbuka.
  - Jangan menampilkan zona `pendopo` (Acara) jika `bundle.events` kosong, dan jangan menampilkan zona `gift` (Amplop) jika `bundle.gift_accounts` kosong.

## Approaches Considered

1. **Hybrid Playable Canvas + HTML RPG Controls (Selected):**
   - `RpgDioramaCanvas.tsx` menangani posisi bebas (`manualPos`) saat D-Pad/keyboard ditekan, pembatasan area sungai (`water obstacle`), deteksi zona terdekat (`findNearestQuestZone`), serta kembali ke *auto-walk* saat tamu mengetuk pin lokasi.
   - `InvitationPlayer.tsx` merender D-Pad sentuh (`▲ ▼ ◄ ►`), tombol `A`/`B`, HUD `LEVEL: MATRIMONY` berpotret + Love Bar, serta kotak dialog RPG berpotret + tombol `Ⓐ`/`Ⓑ`.
   - *Trade-off:* 0 dependensi baru, aksesibel untuk pembaca layar dan pengujian jsdom, dan tidak merusak alur klik pin yang sudah ada.
2. **Full Tilemap Collision Engine di Canvas:**
   - Membutuhkan matriks collision 240×320 penuh dan menonaktifkan pin HTML. Terlalu berat untuk undangan web yang juga harus cepat diakses tamu lansia.

## Constraints

- Tidak boleh ada dependensi runtime baru di `package.json`.
- Semua 43 tes yang sudah ada di `tests/` wajib tetap lulus tanpa regresi.
- Tombol D-Pad dan `A`/`B` wajib memiliki ukuran sentuh minimal `44×44 px` di HP dan tidak boleh menutupi kotak dialog RPG atau bar navigasi bawah.
