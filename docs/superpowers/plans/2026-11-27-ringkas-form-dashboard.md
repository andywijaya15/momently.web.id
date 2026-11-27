# Ringkas Form Dashboard Pengantin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Meringkas form input pengantin di dashboard menjadi ~9 field inti dengan auto-fill panggilan/slug/tanggal, starter bersih bebas kebocoran data demo, bagian opsional yang bisa dilipat/dihapus hingga 0 item, serta penyesuaian babak opsional di `InvitationPlayer`.

**Architecture:** Pisahkan logika murni derivasi panggilan & slug ke `src/lib/couple-autofill.ts` agar teruji mandiri. Perbarui `InvitationPlayer.tsx` & `RpgDioramaCanvas.tsx` agar menyembunyikan babak opsional kosong (`Acara`/`Kisah`/`Amplop`) dan aman terhadap string kosong dari starter bersih. Terakhir sederhanakan form & state tracking di `DashboardPage.tsx` (+ CSS di `src/styles.css`) dengan tetap mempertahankan kontrak label aksesibel dan perilaku sesi/401/409 yang sudah ada.

**Tech Stack:** TypeScript, React 19, Hono, Vite 6, Vitest 3 (`npm test`).

**Spec:** `docs/superpowers/specs/2026-11-27-ringkas-form-dashboard-design.md`

## Global Constraints

- Urutan tampil pasangan di semua tempat adalah **Mempelai Wanita dulu, lalu Mempelai Pria** (`bride` lalu `groom`).
- Pertahankan label aksesibel inti agar tes regresi yang ada tetap kompatibel: `"Nama panggilan mempelai wanita"`, `"Nama panggilan mempelai pria"`, `"Alamat undangan"`, tab `"Tema"`, `"Acara"`, `"Kisah & kado"`, `"Tamu"`.
- `Galeri` di `InvitationPlayer` tetap tampil walau `gallery_photos` kosong (menampilkan `"Belum ada foto yang dibagikan pada album ini."`).
- Jika user sudah mengedit field konten sebelum login/daftar ke akun kosong, edit lokal tersebut tetap dipertahankan; hanya data demo yang **belum disentuh** yang diganti starter bersih saat masuk ke akun baru.
- `api.ts` wajib mengizinkan `end_time` kosong (`""`) bila field tersebut memang dikirim kosong oleh form.

## Review Focus

- **Kebocoran data demo ke akun baru:** user mendaftar langsung dari Mode coba (atau hanya klik pilihan preset Tema lalu daftar) — `groom_name`, `bride_name`, `love_stories`, `gift_accounts`, dan `events` harus memakai starter bersih, bukan `"Raka Pratama"`, `"@rakapratama"`, atau rekening BCA demo.
- **Auto-fill tidak menimpa edit manual:** jika user sudah mengetik panggilan atau slug sendiri (atau memuat undangan tersimpan yang sudah punya panggilan/slug), mengubah nama lengkap tidak boleh menimpa panggilan/slug yang sudah diedit manual.
- **Preservasi test existing `dashboard.test.tsx:300-333`:** user hanya mengubah `"Nama panggilan mempelai pria"` menjadi `"Bagas"` di Mode coba lalu daftar ke akun kosong — nilai `"Bagas"` tetap terjaga dan `"Alamat undangan"` (`slug`) tetap `""` karena user belum mengedit slug dan `bride_name`/`groom_name` tidak diedit.
- **Babak kosong di `InvitationPlayer`:** saat `events = []`, `love_stories = []`, atau `gift_accounts = []`, tombol side nav/dock terkait tidak muncul dan klik `Lanjut babak ▸` melewati babak kosong tanpa membuka layar kosong atau crash.
- **Kontrol dinamis tanpa sisa orphan:** menghapus satu-satunya `gift_accounts` tetap aman; menambah/menghapus `events` (minimal 1 untuk tombol hapus, atau aman jika 0) tidak merusak `sort_order` atau `key` React.

---

### Task 1: Helper Auto-fill (`couple-autofill.ts`) & Simpan `end_time` Kosong di API

**Files:**
- Create: `src/lib/couple-autofill.ts`
- Modify: `src/server/api.ts:65-72`
- Create: `tests/couple-autofill.test.ts`
- Modify: `tests/api.test.ts`

**Interfaces:**
- Consumes: `normalizeSlug`, `validateSlug` dari `src/server/slug.ts`
- Produces:
  - `export function deriveNickname(fullName: string): string`
  - `export function deriveCoupleSlug(brideNickname: string, groomNickname: string): string`

- [ ] **Step 1: Tulis test gagal di `tests/couple-autofill.test.ts` dan `tests/api.test.ts`**

Buat `tests/couple-autofill.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { deriveCoupleSlug, deriveNickname } from "../src/lib/couple-autofill";

describe("couple-autofill helpers", () => {
  it("extracts clean first-word nickname from full names with titles or punctuation", () => {
    expect(deriveNickname("Lidia Tri Wulansari")).toBe("Lidia");
    expect(deriveNickname("  Andy Wijaya, S.T. ")).toBe("Andy");
    expect(deriveNickname("Dr. Siti Aminah")).toBe("Siti");
    expect(deriveNickname("Hj. Rina")).toBe("Rina");
    expect(deriveNickname("")).toBe("");
    expect(deriveNickname("   ")).toBe("");
  });

  it("derives valid bride-first slug only when both nicknames produce a valid slug", () => {
    expect(deriveCoupleSlug("Lidia", "Andy")).toBe("lidia-andy");
    expect(deriveCoupleSlug("Siti Aisyah", "Budi")).toBe("siti-aisyah-budi");
    expect(deriveCoupleSlug("Lidia", "")).toBe("");
    expect(deriveCoupleSlug("", "Andy")).toBe("");
    expect(deriveCoupleSlug("A", "B")).toBe("a-b"); // 3 chars valid
  });
});
```

Dan di `tests/api.test.ts`, tambahkan assertion pada test `persists child arrays on POST /api/invitations...` (atau satu `it` kecil baru) untuk memastikan `events` dengan `end_time: ""` disimpan sebagai `""` (bukan `"11:00 WIB"`), serta `love_stories: []` dan `gift_accounts: []` tetap tersimpan sebagai `[]`.

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `npx vitest run tests/couple-autofill.test.ts tests/api.test.ts`
Expected: FAIL (`src/lib/couple-autofill` belum ada dan `end_time: ""` di `api.ts` masih fallback ke `"11:00 WIB"`).

- [ ] **Step 3: Implementasikan `src/lib/couple-autofill.ts` dan perbaiki `end_time` di `src/server/api.ts`**

Di `src/lib/couple-autofill.ts`:
- `deriveNickname(fullName: string): string`: trim, lewati gelar depan umum (`dr.`, `drg.`, `prof.`, `ir.`, `h.`, `hj.`, `kh.`, `drs.`, `dra.`, `apt.`, `ns.`, `ust.`, `bpk.`, `ibu` — case-insensitive), ambil token pertama sebelum spasi/koma, bersihkan tanda baca non-alfanumerik di awal/akhir, batasi 60 karakter.
- `deriveCoupleSlug(brideNickname: string, groomNickname: string): string`: bila salah satu trim-nya kosong kembalikan `""`; gabungkan `${bride}-${groom}`, panggil `normalizeSlug`, dan kembalikan hasil bila `validateSlug(candidate).valid` (jika tidak valid, kembalikan `""`).

Di `src/server/api.ts:68`:
Ubah `stripHtmlTags(e.end_time || "11:00 WIB", 40)` menjadi `stripHtmlTags(e.end_time !== undefined ? e.end_time : "11:00 WIB", 40)`.

- [ ] **Step 4: Jalankan test untuk memastikan lulus**

Run: `npx vitest run tests/couple-autofill.test.ts tests/api.test.ts`
Expected: PASS (semua test di kedua file lulus).

- [ ] **Step 5: Commit Task 1**

```bash
git add src/lib/couple-autofill.ts src/server/api.ts tests/couple-autofill.test.ts tests/api.test.ts
git commit -m "feat(dashboard): add couple autofill helpers and allow blank event end_time"
```

---

### Task 2: Sembunyikan Babak Opsional Kosong & Fallback Nama di `InvitationPlayer` dan `RpgDioramaCanvas`

**Files:**
- Modify: `src/components/rpg/InvitationPlayer.tsx:245-305,710-944`
- Modify: `src/components/rpg/RpgDioramaCanvas.tsx:28-45`
- Modify: `tests/player.test.tsx`

**Interfaces:**
- Consumes: `InvitationBundle` dari `src/types.ts`, `DOCK_ITEMS` dari `src/components/rpg/InvitationPlayer.tsx`
- Produces:
  - `export function getVisibleDockItems(bundle: InvitationBundle)` (atau helper sejenis di `InvitationPlayer.tsx`) yang memfilter `Acara` (`events.length > 0`), `Kisah` (`love_stories.length > 0`), dan `Amplop` (`gift_accounts.length > 0 || Boolean(gift_accounts[0]?.shipping_address)` — yaitu `gift_accounts.length > 0`).
  - Fallback nama bersih `"Mempelai Wanita"` / `"Mempelai Pria"` di sampul, HUD, dan dialog chapter 0–1 saat nickname kosong, serta menyembunyikan `<p className="rpg-quote">` saat `opening_quote` kosong.

- [ ] **Step 1: Tambahkan test gagal di `tests/player.test.tsx`**

Tambahkan test baru di `tests/player.test.tsx` untuk dua skenario:
1. **Babak opsional kosong disembunyikan & dilewati `Lanjut babak ▸`:** render `InvitationPlayer` dengan `events: []`, `love_stories: []`, `gift_accounts: []`, `opening_quote: ""`. Buka undangan → pastikan tombol nav `"Acara"`, `"Kisah"`, dan `"Amplop"` tidak ada (`queryByRole("button", { name: ... }) === null`), tombol `"Mempelai"`, `"Galeri"`, `"RSVP"` tetap ada. Klik `"Lanjut babak ▸"` dari Babak 1 (`Mempelai`): langsung masuk Babak 4 (`FOTOGRAFER & BARISTA`), klik lagi masuk Babak 5 (`MEJA BUKU TAMU`), klik lagi kembali ke Babak 1 (`MC ACARA`), dan di modal `Mempelai` tidak muncul elemen `.rpg-quote` kosong.
2. **Fallback nama kosong:** render `InvitationPlayer` dengan `bride_nickname: ""`, `groom_nickname: ""`, `bride_name: ""`, `groom_name: ""`. Pastikan heading sampul `h1` menampilkan `"Mempelai Wanita & Mempelai Pria"` (bukan `" & "`).

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `npx vitest run tests/player.test.tsx`
Expected: FAIL (tombol `Acara`/`Kisah`/`Amplop` masih muncul saat kosong dan heading menampilkan `" & "`).

- [ ] **Step 3: Implementasikan di `src/components/rpg/InvitationPlayer.tsx` dan `src/components/rpg/RpgDioramaCanvas.tsx`**

Di `InvitationPlayer.tsx`:
- Tambah `getVisibleDockItems(bundle: InvitationBundle)`: filter `DOCK_ITEMS` dengan aturan:
  - `item.chapter === 2`: `bundle.events.length > 0`
  - `item.chapter === 3`: `bundle.love_stories.length > 0`
  - `item.chapter === 6`: `bundle.gift_accounts.length > 0`
  - selain itu (`1`, `4`, `5`): `true`.
- Gunakan `visibleDockItems` untuk merender nav di mode `compact` maupun `public`.
- Update `nextChapter()`: ambil daftar nomor chapter dari `visibleDockItems` (`const chapters = visibleDockItems.map((d) => d.chapter);`); temukan `idx = chapters.indexOf(prev)`, lalu pindah ke `chapters[(idx + 1) % chapters.length]` (fallback `1`).
- Pada mode `compact`, jika `chapter > 0` dan `chapter` tidak lagi ada di `visibleDockItems`, tampilkan konten bab `1` di `.rpg-bottom-sheet`.
- Gunakan `brideDisplay = inv.bride_nickname.trim() || "Mempelai Wanita"` dan `groomDisplay = inv.groom_nickname.trim() || "Mempelai Pria"` di semua HUD/cover.
- Pada `detailChapter === 1`: render `<p className="rpg-quote">` hanya jika `inv.opening_quote.trim().length > 0`, dan gunakan fallback `inv.bride_name.trim() || brideDisplay` / `inv.groom_name.trim() || groomDisplay`.

Di `RpgDioramaCanvas.tsx`:
- Pada `CHAPTER_DIALOGS[0]` dan `[1]`, gunakan `b.invitation.bride_nickname.trim() || "Mempelai Wanita"` dan `b.invitation.groom_nickname.trim() || "Mempelai Pria"`.

- [ ] **Step 4: Jalankan test untuk memastikan lulus**

Run: `npx vitest run tests/player.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/components/rpg/InvitationPlayer.tsx src/components/rpg/RpgDioramaCanvas.tsx tests/player.test.tsx
git commit -m "feat(player): hide empty optional chapters and add blank-name fallbacks"
```

---

### Task 3: Ringkas Form `DashboardPage.tsx`, Starter Bersih, Auto-fill, & CSS

**Files:**
- Modify: `src/pages/DashboardPage.tsx`
- Modify: `src/styles.css`
- Modify: `tests/dashboard.test.tsx`

**Interfaces:**
- Consumes: `deriveNickname`, `deriveCoupleSlug` dari `src/lib/couple-autofill.ts`, `createBlankStarterBundle` di `src/pages/DashboardPage.tsx`
- Produces:
  - Starter bersih `createBlankStarterBundle()` (tanpa nama/IG/orang tua/kisah/rekening demo, hanya 1 acara kosong dengan tanggal default `"2026-12-20"`).
  - Pelacakan `hasEditedContentRef` agar akun baru mendapat starter bersih kecuali user memang sudah mengedit field konten sebelum daftar; pilihan preset `Tema` (`venue_bg`, `attire_style`, `companion_pet`, `music_theme`) & `slug` yang sempat diubah sebelum daftar tetap terbawa ke starter bersih.
  - Tab `Acara` ringkas (wanita dulu → pria, hanya nama lengkap + panggilan terlihat; tombol toggle `aria-expanded` **`+ Tambah orang tua & detail`** untuk orang tua, IG, dress code; tanggal pernikahan sinkron ke acara; daftar acara dinamis dengan `+ Tambah acara` & `Hapus`).
  - Tab `Kisah & kado` ringkas (kutipan opsional, daftar kisah cinta dinamis `+ Tambah kisah` / `Hapus` boleh 0, daftar rekening dinamis `+ Tambah rekening` / `Hapus` boleh 0, input opsional `Alamat kirim kado fisik`).
  - Tombol `"Mulai dari kosong"` di tab `Acara` saat `bundleSourceRef.current === "demo"` / belum punya saved ID.

- [ ] **Step 1: Tulis test gagal baru di `tests/dashboard.test.tsx`**

Tambahkan test yang memverifikasi perilaku baru (tanpa mengubah tes yang sudah ada kecuali yang memang terdampak):
1. **Starter bersih saat akun baru daftar dari Mode coba (hanya pilih Tema tanpa edit isi):** daftar akun baru dengan `invitations: []` → panggilan/nama mempelai kosong (`""`), slug kosong (`""`), jumlah acara = 1 (`events.length === 1`), kisah = 0, rekening = 0 — tidak ada `"Raka Pratama"` atau rekening `"8291049211"` yang terbawa.
2. **Auto-fill panggilan, slug, & tanggal acara + menghormati edit manual:** di starter bersih, isi `Nama lengkap mempelai wanita` = `"Lidia Tri Wulansari"` dan `Nama lengkap mempelai pria` = `"Andy Wijaya, S.T."` → `Nama panggilan mempelai wanita` otomatis `"Lidia"`, `Nama panggilan mempelai pria` otomatis `"Andy"`, `Alamat undangan` otomatis `"lidia-andy"`. Kemudian edit manual `Alamat undangan` menjadi `"lidia-andy-2026"`, lalu ubah lagi `Nama lengkap mempelai wanita` → `Alamat undangan` tetap `"lidia-andy-2026"` (tidak tertimpa). Ubah tanggal pernikahan ke `"2027-01-15"` → payload `POST` membawa `events[0].event_date === "2027-01-15"`.
3. **Lipat detail opsional & tambah/hapus acara, kisah, rekening:** pastikan di tab `Acara`, field orang tua tidak langsung muncul sebelum klik tombol `"Tambah orang tua & detail"`; klik tombol itu → input orang tua & dress code muncul. Di tab `Acara`, klik `"Tambah acara"` → muncul acara ke-2, lalu `"Hapus"` mengembalikannya jadi 1. Di tab `Kisah & kado`, tambah & hapus kisah cinta dan rekening hingga 0 item, lalu simpan/cek payload `love_stories: []` dan `gift_accounts: []`.

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `npx vitest run tests/dashboard.test.tsx`
Expected: FAIL (starter akun baru masih membawa data demo, auto-fill dan tombol tambah/hapus/toggle belum ada).

- [ ] **Step 3: Implementasikan perubahan di `src/pages/DashboardPage.tsx` dan `src/styles.css`**

Detail di `src/pages/DashboardPage.tsx`:
1. **`createBlankStarterBundle()`:** kembalikan bundle dengan `groom_name: ""`, `groom_nickname: ""`, `groom_parents: ""`, `groom_instagram: ""`, `groom_photo_url: null`, `bride_name: ""`, `bride_nickname: ""`, `bride_parents: ""`, `bride_instagram: ""`, `bride_photo_url: null`, `opening_quote: ""`, `dress_code: ""`, `livestream_url: null`, `shuttle_info: null`, `slug: ""`, `status: "draft"`, `wedding_date: "2026-12-20"`, `events: [{ id: "evt-new-1", invitation_id: "", title: "Akad / Pemberkatan", event_date: "2026-12-20", start_time: "09:00 WIB", end_time: "", venue_name: "", address: "", map_url: "", sort_order: 0 }]`, `love_stories: []`, `gallery_photos: []`, `gift_accounts: []`, `guests: []`, `rsvps: []`.
2. **State & refs pelacakan:**
   - `showOptionalCoupleDetails` (`useState(false)`), plus state `shippingAddress` atau baca/tulis ke `gift_accounts[0]?.shipping_address` (ketika ada minimal 1 rekening; jika rekening 0, simpan sementara di state `draftShippingAddress` sehingga jika user menambah rekening sesudahnya nilainya ikut terbawa).
   - `hasEditedContentRef = useRef(false)` (di-set `true` ketika user mengubah field teks mempelai, acara, kisah, kado, kutipan, tanggal, atau klik tambah/hapus acara/kisah/kado — **bukan** saat sekadar mengganti pilihan preset Tema `venue_bg`/`attire_style`/`companion_pet`/`music_theme`).
   - `brideNickTouchedRef`, `groomNickTouchedRef`, `slugTouchedRef` (semua reset ke `false` pada `createBlankStarterBundle` / `handleResetToBlank`, dan set ke `true` saat akun tersimpan dimuat bila field terkait non-kosong, atau saat user mengetik langsung ke input panggilan/slug).
   - Pada `loadUserInvitation` cabang akun belum punya undangan (`!first?.id`) saat `bundleSourceRef.current === "demo"`:
     - Jika `!hasEditedContentRef.current`: ganti `bundle` dengan `createBlankStarterBundle()` sambil mempertahankan preset `Tema` (`venue_bg`, `attire_style`, `companion_pet`, `music_theme`) dan `slug` (hanya jika `hasEditedSlugRef.current` bernilai `true`).
     - Jika `hasEditedContentRef.current`: pertahankan `prev` seperti perilaku yang diuji di `tests/dashboard.test.tsx:300-328` (dan set `slug: hasEditedSlugRef.current ? prev.invitation.slug : ""`).
3. **Auto-fill di handler `Acara`:**
   - Ubah `bride_name` → jika `!brideNickTouchedRef.current`, hitung `nextNick = deriveNickname(val)`. Jika `nextNick` dan `groom_nickname` menghasilkan `deriveCoupleSlug` valid dan `!slugTouchedRef.current` dan `bundleSourceRef.current !== "demo"` (atau `hasEditedContentRef.current` dari blank, cek: aturan paling jelas adalah auto-fill slug berjalan setiap kali `bride_name` atau `groom_name` diubah dan `!slugTouchedRef.current` dan `!savedMeta` dan `inv.slug === "" || autoGeneratedSlugRef.current === inv.slug` — dengan menyimpan `lastAutoSlugRef.current`, aman baik untuk starter kosong maupun Mode coba!).
   - Ubah `groom_name` → analog dengan `bride_name`.
   - Ubah `bride_nickname` / `groom_nickname` secara manual → tandai `*NickTouchedRef.current = true`; jika `bride_name`/`groom_name` sudah disentuh atau `lastAutoSlugRef` aktif dan `!slugTouchedRef.current`, jangan ubah slug bila user tidak mengubah nama lengkap jika itu bisa mengganggu `tests/dashboard.test.tsx:302` (catatan: di `tests/dashboard.test.tsx:302`, user hanya memanggil `fireEvent.change(getByLabelText("Nama panggilan mempelai pria"), { target: { value: "Bagas" } })` lalu daftar ke akun kosong dan test memeriksa `expect(slugInput.value).toBe("")`! Jadi hanya trigger auto-fill slug saat `bride_name` atau `groom_name` berubah, atau saat `inv.slug` sudah pernah di-auto-fill sebelumnya!).
   - Ubah `wedding_date` → sinkronkan `ev.event_date = nextDate` untuk semua event yang `ev.event_date === prevWeddingDate || !ev.event_date`.
4. **Layout Tab 2 (`Acara`):**
   - Baris atas (opsional/demo): jika `!savedMeta`, tampilkan bar singkat atau tombol sekunder `"Mulai dari kosong"` di samping heading atau bagian atas Tab `Acara` untuk mengosongkan isi contoh.
   - Urutan Mempelai: **Mempelai Wanita** (`id="dash-bride-name"`, `aria-label="Nama panggilan mempelai wanita"`) dulu, baru **Mempelai Pria** (`id="dash-groom-name"`, `aria-label="Nama panggilan mempelai pria"`).
   - Tanggal pernikahan (`id="dash-wedding-date"`).
   - Toggle button `type="button"` `aria-expanded={showOptionalCoupleDetails}`: `showOptionalCoupleDetails ? "Sembunyikan orang tua & detail" : "+ Tambah orang tua & detail"` — saat terbuka merender orang tua wanita, IG wanita, orang tua pria, IG pria, dan dress code.
   - Rangkaian acara: tiap kartu event menampilkan nama acara, jam mulai, jam selesai (opsional), nama tempat, tautan Google Maps, alamat, serta tombol `"Hapus acara"` (bila `bundle.events.length > 1`). Di bawah daftar event, tombol `"+ Tambah acara"`.
5. **Layout Tab 3 (`Kisah & kado`):**
   - Kutipan pembuka (`id="dash-opening-quote"`).
   - Kisah cinta: tombol `"+ Tambah kisah"` + daftar row dinamis dengan tombol `"Hapus kisah"` (dan pesan kosong singkat bila 0 item).
   - Rekening amplop digital: tombol `"+ Tambah rekening"` + daftar row dinamis dengan tombol `"Hapus rekening"`, serta input `"Alamat kirim kado fisik (opsional)"` (dan pesan kosong singkat bila 0 rekening).
6. **Styling (`src/styles.css`):**
   - Tambah style bersih untuk `.dashboard-section-header`, `.dashboard-toggle-btn`, `.dashboard-card-head`, `.dashboard-btn-link-danger`, `.dashboard-empty-note` agar rapi di desktop & mobile (`<= 640px`, tanpa horizontal overflow, `min-height: 44px` pada tombol interaktif).

- [ ] **Step 4: Jalankan seluruh test suite, typecheck, dan build**

Run: `npx tsc --noEmit && npm test && npm run build`
Expected: TypeScript 0 error, seluruh test file PASS, dan `vite build` sukses.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/pages/DashboardPage.tsx src/styles.css tests/dashboard.test.tsx
git commit -m "feat(dashboard): simplify form inputs, add autofill, and prevent demo data leaks"
```
