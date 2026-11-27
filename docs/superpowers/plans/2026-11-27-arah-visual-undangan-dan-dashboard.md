# Rencana Gemini Hydrogen — tampilan undangan dan dashboard Momently

**Hasil yang dicari.** Tamu yang membuka tautan langsung melihat siapa yang menikah, di mana suasananya, dan untuk siapa undangannya. Pengantin yang membuka editor langsung mengenali undangan yang sedang ia kerjakan dan bisa memilih suasana pernikahan lewat gambar.

**Titik mulai.** Kerjakan di atas working tree saat ini. Redesign dashboard pertama dan tesnya sudah ada, sebagian masih belum di-commit. Baca `git status --short` sebelum menyunting. Rencana ini mencakup undangan publik dan dashboard, termasuk tiga regresi yang ditemukan saat memeriksa dashboard. Landing page, perubahan skema/API, dan deployment berada di luar pekerjaan ini.

## Apa yang terlihat sekarang

Lihat [perbandingan tampilan awal desktop dan HP](2026-11-27-tampilan-awal-momently.webp). Ini tangkapan browser pada 1440 × 900 dan 390 × 844, dengan demo Pendopo dan data akun simulasi untuk tampilan editor.

| Layar | Temuan | Keputusan desain |
| --- | --- | --- |
| Sampul publik | Kartu muncul 14 px dari tepi atas pada kedua ukuran. Di desktop lebarnya hanya 440 px. Di HP kartu menutup pasangan, sedangkan bagian bawah didominasi lantai gelap. | Di desktop, letakkan nama dan tombol di sepertiga kiri, pasangan di kanan. Di HP, susun venue dan pasangan di atas, isi undangan di bawah. |
| Panggung setelah dibuka | Desktop sudah menampilkan pendopo dengan baik. Di HP, pasangan berkumpul di bagian atas, enam tombol mengapit area tengah, lalu ada bidang lantai panjang sebelum narasi. | Atur kamera potret agar pasangan, pet, dan pelaminan menjadi pusat adegan. Pertahankan akses satu ketuk ke enam menu. |
| Detail acara | Dalam satu panel ada “Jadwal Acara & Lokasi”, “BABAK II”, dan “Rangkaian Acara” sebelum tamu sampai ke waktu dan tempat. | Pakai satu judul panel, kemudian nama acara, waktu, tempat, dan tombol peta. |
| Dashboard | Delapan venue tampil sebagai tombol teks dengan bentuk yang sama seperti pilihan busana dan musik. Di HP, studio, akun, aksi publikasi, sakelar tampilan, dan tab mendahului pilihan visual pertama. | Jadikan foto pixel-art tiap venue sebagai pilihan utama di tab Tema. Ringkaskan header dan gunakan nama pasangan sebagai judul pekerjaan. |

## Arah visual bersama

Pakai suasana pendopo pada senja hari sebagai acuan warna antarmuka. Venue yang dipilih pasangan tetap menentukan gambar, termasuk pantai terang dan danau malam. Gunakan warna yang sudah tersedia di `src/styles.css`: biru malam `#121521` untuk meja kerja dan latar teks di atas gambar, perkamen `#F9F3E3` dengan tinta `#2C1E16` untuk detail undangan, emas `#F3C969` untuk aksi utama, dan merah marun `#7A1F2B` untuk aksen. Batasi bingkai emas pada pilihan aktif atau satu elemen penting per area.

Gunakan Cormorant Garamond untuk nama pasangan dan judul undangan, Plus Jakarta Sans untuk tanggal, nama tamu, label, dan input. Pakai font pixel pada identitas studio atau nama narator yang pendek. Ambil seluruh gambar venue dari katalog lokal. Tidak perlu ilustrasi baru, font baru, atau pustaka UI.

## Tahap 1 — Buat sampul yang terasa personal

**Berkas** — `src/components/rpg/InvitationPlayer.tsx`, `src/styles.css`, dan bila perlu jalur `mode === "public"` di `src/components/rpg/RpgDioramaCanvas.tsx`.

- [ ] Di sampul publik, susun informasi dalam urutan **Undangan pernikahan → nama pasangan → tanggal → Kepada [nama tamu] → Buka undangan**. Ambil dari bundle dan `?to=`. Tampilkan tanggal seperti **20 Desember 2026** menggunakan `Intl.DateTimeFormat("id-ID")` dengan tanggal kalender yang tidak bergeser karena zona waktu. Lepaskan badge “Wedding Invitation Quest” dan bingkai terpisah di sekeliling nama tamu. Satu tombol utama sudah cukup.
- [ ] **Desktop.** Buat satu komposisi penuh. Letakkan blok teks selebar sekitar 32–40% di kiri, rata kiri, secara vertikal dekat tengah. Geser fokus kamera sampul ke area kanan supaya kepala dan pakaian kedua mempelai terlihat. Gelapkan area belakang teks secara lokal. Di sisi pasangan, tekstur atap, bunga, dan sprite harus masih tajam. Titik awal ukuran nama 56–76 px.
- [ ] **HP.** Tempatkan wajah dan tubuh pasangan di area atas-tengah. Susun nama sekitar 38–48 px, tanggal, penerima, dan tombol di bawah ilustrasi. Beri ruang minimal 16 px di tepi dan safe area di bawah tombol. Pada 390 × 844 dengan nama demo, pasangan dan tombol buka harus terlihat bersamaan. Untuk nama panjang, zoom teks, atau layar pendek, izinkan gulir vertikal agar seluruh isi tetap dapat dibaca.
- [ ] Pastikan aturan sampul publik menang atas deklarasi bersama `.rpg-cover-overlay` yang muncul lebih akhir di stylesheet. Bedakan sampul publik dan `compact` dengan selector yang jelas. Gunakan kembali handler pembuka dan musik yang ada. Di preview editor, selaraskan tipografi, tanggal, dan urutan isi dalam ukuran panelnya.
- [ ] **Lulus bila** nama pasangan merupakan teks yang paling menonjol, penerima personal terbaca, tombol dapat ditekan dengan keyboard, dan wajah kedua mempelai terlihat di sampul HP maupun desktop. Uji setidaknya Pendopo, Pantai, dan Danau Malam.

## Tahap 2 — Rapikan kamera, tombol panggung, dan isi undangan

**Berkas** — `src/components/rpg/RpgDioramaCanvas.tsx`, `src/components/rpg/InvitationPlayer.tsx`, `src/styles.css`, `tests/player.test.tsx`.

- [ ] Mulai dari kamera publik di `drawScene`. Atur skala dan origin khusus potret. Pada 390 × 844, arahkan pusat pasangan ke kisaran 42–52% tinggi layar di babak Mempelai, dengan pelaminan terlihat di belakang dan pet tetap di atas narasi. Kurangi luas lantai berulang yang tampak. Di desktop, pertahankan bentang venue; setelah sampul dibuka, kembalikan pasangan ke tengah. Gunakan satu skala seragam agar sprite tidak gepeng. Periksa transisi babak dan rotasi layar.
- [ ] Pertahankan pola tiga menu di kiri dan tiga di kanan dari `DOCK_ITEMS`. Ringankan bayangan dan bingkai tiap tombol, pertahankan ikon serta label yang selalu terlihat. Di HP beri target minimal 44 × 44 px dan sisakan jalur tengah untuk kedua mempelai. Kecilkan hiasan narator agar teks percakapan dan **Lanjut babak** mendapat ruang. Hormati preferensi gerakan terbatas.
- [ ] Pada detail **Acara**, pakai judul dialog sebagai judul utama. Tampilkan tiap acara dengan nama, tanggal yang mudah dibaca, jam mulai–selesai, venue, alamat, lalu **Buka Google Maps**. Rapikan pengulangan judul juga pada Kisah dan Galeri. Pada panel perkamen, beri tautan warna tinta/marun dengan kontras yang cukup. Pertahankan judul yang dibutuhkan oleh konten compact, karena pemanggil itu menampilkan isi di luar dialog publik.
- [ ] Di HP pertahankan panel detail yang muncul dari bawah; di desktop pertahankan dialog di tengah. Judul dan **Tutup** mudah dijangkau saat isi digulir. Uji keenam menu, Escape dua tingkat di Galeri, RSVP yang sedang diisi, serta Salin Rekening. Tes yang ada sudah menguji banyak alur ini; tambahkan kasus untuk tanggal dan nama tamu panjang.

## Tahap 3 — Jadikan dashboard tempat memilih dan menyunting undangan

**Berkas** — `src/pages/DashboardPage.tsx`, `src/styles.css`, `tests/dashboard.test.tsx`. Sumber visual ada di `src/lib/assets.ts`, terutama `VENUE_OPTIONS` dan `getAssetMeta`.

- [ ] **Header.** Tampilkan nama panggilan pasangan sebagai judul dinamis dan status persisten di sebelahnya. Jika nama belum diisi gunakan **Undangan saya**. Di mode coba, tandai status contoh dengan jelas. Tempatkan identitas studio lebih kecil di atas atau di kiri judul. Di desktop, letakkan **Terbitkan/Perbarui undangan** di kanan, dengan akses akun yang ringkas. Di HP, tampilkan identitas dan status pada baris pertama, lalu aksi utama. Simpan email dan Keluar dalam kontrol akun berlabel. Formulir Masuk/Daftar tetap dapat dijangkau pada mode coba.
- [ ] **Isi pertama tab Tema.** Mulai dengan **Lokasi dan suasana**. Ganti delapan tombol nama venue dengan tombol bergambar dari `getAssetMeta(v.key).png`. Pakai dua kolom pada HP dan tiga jika lebar kolom editor memadai. Pakai gambar berasio sekitar 16:9, nama venue di bawah gambar, serta centang dan `aria-pressed` untuk pilihan aktif. Gunakan nama opsi sebagai accessible name dan `alt=""` untuk gambar dekoratif di dalam tombol. Jika PNG gagal, nama dan tombol tetap berfungsi.
- [ ] **Urutan berikutnya.** Letakkan busana, pendamping, dan musik setelah venue. Gunakan kontrol sederhana dengan tinggi konsisten. Taruh **Alamat undangan** setelah pilihan visual. Pertahankan kemampuan memindah tab dan fokus ke input alamat ketika nilai wajib kosong atau server mengembalikan 409. Label field tetap terlihat setelah input terisi.
- [ ] **Desktop.** Jaga editor di kiri dan satu preview di kanan. Sejajarkan bagian atas preview dengan awal area kerja. Beri label singkat **Pratinjau undangan**. Jika membuat preview mengikuti gulir, lakukan hanya ketika tinggi panel cukup untuk dijangkau seluruhnya. Pada layar laptop pendek, pengguna harus tetap bisa mencapai Galeri dan tombol bawah lewat gulir biasa.
- [ ] **HP.** Pertahankan sakelar **Edit | Pratinjau**, empat tab, posisi gulir, dan hanya satu player. Pada 390 × 844 dengan akun login, targetkan sedikitnya dua pilihan venue beserta nama sudah terlihat sebelum gulir pertama. Dengan nama akun panjang, prioritaskan judul, aksi utama, dan akses akun. Pada tab Tamu pertahankan susunan nama, tautan terbungkus, Kirim WhatsApp, serta Hapus tamu di menu ⋯. Tampilkan hasil simpan dekat aksi yang ditekan agar pengguna HP melihat umpan balik.
- [ ] **Lulus bila** pengguna dapat memilih Pantai dari gambarnya, melihat satu centang berpindah, melihat Pantai di pratinjau, lalu kembali mengedit tanpa kehilangan isi. Ulangi di 390 dan 1440 px. Untuk empat tab, periksa halaman tetap selebar viewport pada 360 px.

## Tahap 4 — Tutup tiga regresi dashboard yang sudah direproduksi

Kerjakan dengan data uji lokal. Tambahkan kasus di `tests/dashboard.test.tsx` sebelum mengubah `DashboardPage.tsx`; jalankan tes baru untuk memastikan tiap kasus menangkap kegagalan lama.

| Skenario | Perilaku yang harus dibuktikan |
| --- | --- |
| Respons simpan atau muat tertunda, lalu pengguna keluar atau berganti akun | Batalkan permintaan lama atau abaikan hasilnya menurut identitas sesi. Setelah logout, respons lama tidak boleh mengisi editor, mengganti status, atau menampilkan data/tamu milik akun sebelumnya. |
| Edit undangan tersimpan, respons simpan 401, lalu login ulang | Pertahankan perubahan lokal untuk akun **dan ID undangan yang sama** sehingga pengguna dapat mencoba simpan lagi. Jika akun berbeda, tampilkan milik akun baru. Saat login ke akun kosong, data privat akun lama tidak terbawa. |
| Mode coba, draf, dan undangan yang sudah terbit | **Kirim WhatsApp** dan **Lihat undangan** hanya aktif untuk undangan milik akun yang sudah terbit, menggunakan slug terakhir yang berhasil disimpan. Pindahkan tes encoding `&` ke fixture akun terbit dan uji bahwa mode coba/draf tidak memiliki tautan kirim. |

## Verifikasi dan bukti untuk pemilik proyek

- [ ] Jalankan `npm test -- tests/player.test.tsx tests/dashboard.test.tsx`, `npm test`, `npx tsc --noEmit`, dan `npm run build`. Laporkan hasil aktual. Pertahankan perlindungan tes yang sudah ada, termasuk penanganan foto rusak dan akses publik ke draf.
- [ ] Untuk pemeriksaan manual, jalankan Vite dengan database sementara, misalnya `TURSO_DATABASE_URL="file:$(mktemp /tmp/momently-visual-XXXXXX.db)" npm run dev`. Buka `/u/raka-nadya?to=Andi%20dan%20Ratna` serta `/dashboard`. Gunakan akun uji, data simulasi, atau venue akun uji untuk membandingkan Pendopo, Pantai, dan Danau Malam. Hindari mengubah undangan pengguna.
- [ ] Ambil gambar sebelum/sesudah pada ukuran dan keadaan yang sama. Minimal: sampul, panggung babak pertama, panel Acara, dan tab Tema pada **390 × 844** serta **1440 × 900**. Pastikan font dan gambar sudah selesai dimuat. Sertakan satu hasil nama panjang di **360 × 800** dan cek pergantian panel di batas dashboard **980/981 px**. Cek landscape **844 × 390**, fokus keyboard, zoom teks, dan gerakan terbatas. Uji kontras teks biasa minimal 4,5:1 termasuk link pada perkamen.
- [ ] Saat menyerahkan hasil, lampirkan gambar berdampingan, berkas yang berubah, status tes/build, dan hal yang belum sempat diuji. Untuk setiap layar, jelaskan satu perubahan yang dapat dilihat pengguna pada perbandingan itu.
