# Yuvite-Style Playable 2D RPG Controls, HUD & Dialogue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan kontrol karakter bebas (Virtual D-Pad `▲ ▼ ◄ ►` + keyboard `WASD`/Panah + tombol `A`/`B`), deteksi interaksi berbasis jarak (*proximity zones*), HUD atas bergaya RPG Love-Meter (`LEVEL: MATRIMONY`), dan dialog box RPG berpotret dengan tombol pilihan cepat (`Ⓐ` / `Ⓑ`) agar pengalaman Momently setara dengan demo halaman `https://yuvite.com/undangan-game-2d#video-promo`.

**Architecture:** `RpgDioramaCanvas.tsx` diperluas dengan fungsi murni gerak bebas (`stepFreeRoamPosition` dengan batas peta & penghalang sungai di luar jembatan bunga) serta deteksi zona interaksi terdekat (`getActiveQuestZones`, `findNearestQuestZone`). `InvitationPlayer.tsx` dan `src/styles.css` merender HUD perkamen `LEVEL: MATRIMONY` (potret mempelai kiri-kanan + Love Bar `❤️`), overlay kontrol Virtual D-Pad + tombol `A (ACTION)` & `B (MENU)`, serta kotak dialog RPG berpotret karakter dengan tombol pilihan `Ⓐ` dan `Ⓑ`.

**Tech Stack:** React 19, TypeScript 5.7, HTML5 Canvas 2D, CSS3 Grid/Custom Properties, Vitest + React Testing Library (`jsdom`).

**Spec:** `docs/superpowers/specs/2026-11-27-yuvite-playable-rpg-design.md`

## Global Constraints

- Zero runtime dependencies baru di `package.json`.
- Seluruh 43 tes eksisting di `tests/` wajib tetap lulus (`npm test`) dan `npm run build` (`vite build`) wajib keluar dengan kode `0`.
- Kontrol keyboard (`ArrowUp/Down/Left/Right`, `W/A/S/D`) wajib diabaikan ketika `isModalOpen === true` atau ketika `document.activeElement` adalah `<input>`, `<textarea>`, `<select>`, atau elemen `isContentEditable`.
- Zona `pendopo` (Acara) tidak boleh muncul jika `bundle.events.length === 0`, dan zona `gift` (Amplop) tidak boleh muncul jika `bundle.gift_accounts.length === 0`.
- Saat `prefers-reduced-motion: reduce` aktif, ketukan tombol arah D-Pad maupun perpindahan pin tetap memindahkan koordinat karakter secara instan tanpa loop animasi transisi yang memicu mabuk gerak.
- Jangan menghapus teks, `aria-label`, atau `role` yang sudah diuji oleh `tests/player.test.tsx` (seperti heading mempelai, tombol `Buka undangan`, `Lanjut babak ▸`, `Menu Detail Undangan`, dan pin lokasi peta).

## Review Focus

1. **Mengetik huruf `W`, `A`, `S`, `D` di input Nama/Ucapan RSVP:** handler keyboard global tidak boleh membajak ketikan form atau menggerakkan karakter saat fokus berada di dalam form input/textarea.
2. **Menyeberangi sungai di luar jembatan bunga pada Quest Map:** karakter yang digerakkan dengan D-Pad tidak boleh berjalan di atas air sungai (`y` antara `140..176` di luar koridor jembatan `x` antara `112..166`), tetapi bisa menyeberang dengan lancar lewat jembatan bunga.
3. **Undangan tanpa jadwal acara (`events: []`) atau tanpa rekening hadiah (`gift_accounts: []`):** `getActiveQuestZones` dan tombol `A` / `Ⓑ` tidak boleh membuka modal Acara atau Amplop yang kosong.
4. **Beralih antara D-Pad manual dan klik Pin Lokasi:** setelah tamu menggerakkan karakter dengan D-Pad lalu mengetuk salah satu pin lokasi di peta (mis. `Buku Tamu & Doa`), mode jalan otomatis harus mengambil alih dari posisi terakhir karakter menuju pin yang diketuk.
5. **Tampilan layar HP sempit (`360×740` & `390×844`):** D-Pad di kiri bawah dan tombol `A`/`B` di kanan bawah tidak boleh menutupi kotak dialog RPG atau bar navigasi babak.

---

### Task 1: Mesin Gerak Bebas (Free-Roam), Batas Sungai, dan Deteksi Proximity Zona di Kanvas

**Files:**
- Modify: `src/components/rpg/RpgDioramaCanvas.tsx`
- Test: `tests/diorama-layout.test.ts`

**Interfaces:**
- Consumes: `InvitationBundle` (`src/types.ts`), `QuestMapDestination`, `WalkDirection`, `pickWalkDirection`, `buildQuestMapSceneSprites` (`src/components/rpg/RpgDioramaCanvas.tsx`)
- Produces in `src/components/rpg/RpgDioramaCanvas.tsx`:
  - `export const QUEST_MAP_BOUNDS = { minX: 28, maxX: 212, minY: 84, maxY: 308 } as const;`
  - `export type QuestZoneId = QuestMapDestination | "couple";`
  - `export interface QuestMapZone { id: QuestZoneId; chapter: number; label: string; actionLabel: string; x: number; y: number; radius: number; }`
  - `export interface FreeRoamState { x: number; y: number; walkDir: WalkDirection; moving: boolean; }`
  - `export function getActiveQuestZones(bundle: InvitationBundle): QuestMapZone[]`
  - `export function stepFreeRoamPosition(current: { x: number; y: number; walkDir?: WalkDirection }, input: { dx: number; dy: number }, stepSize?: number): FreeRoamState`
  - `export function findNearestQuestZone(pos: { x: number; y: number }, zones: ReadonlyArray<QuestMapZone>): QuestMapZone | null`
  - Optional props on `RpgDioramaCanvasProps`:
    - `manualPos?: FreeRoamState | null;`
    - `dpadVector?: { dx: number; dy: number };`
    - `onManualPosChange?: (pos: FreeRoamState) => void;`
    - `onProximityZoneChange?: (zone: QuestMapZone | null) => void;`
  - Optional field on `BuildQuestMapSceneSpritesParams`:
    - `manualPos?: FreeRoamState | null;`

- [x] **Step 1: Tulis unit test yang gagal di `tests/diorama-layout.test.ts`**

Tambahkan blok `describe("Quest Map free-roam movement, river obstacle & proximity zones", ...)` di `tests/diorama-layout.test.ts` yang menguji:
```ts
it("clamps free-roam movement to map bounds, blocks river crossing outside the floral bridge, and detects nearest active zone", () => {
  // 1. Normal step right
  const stepRight = stepFreeRoamPosition({ x: 120, y: 260 }, { dx: 1, dy: 0 }, 12);
  expect(stepRight).toEqual({ x: 132, y: 260, walkDir: "walk_right", moving: true });

  // 2. Clamps at QUEST_MAP_BOUNDS
  const clampedLeft = stepFreeRoamPosition({ x: 30, y: 260 }, { dx: -1, dy: 0 }, 20);
  expect(clampedLeft.x).toBe(QUEST_MAP_BOUNDS.minX);

  // 3. Blocks stepping into river stream (y=158) outside bridge (x=60), but allows on bridge (x=140)
  const blockedRiver = stepFreeRoamPosition({ x: 60, y: 180 }, { dx: 0, dy: -1 }, 22);
  expect(blockedRiver.y).toBeGreaterThanOrEqual(176);
  const bridgeCross = stepFreeRoamPosition({ x: 140, y: 180 }, { dx: 0, dy: -1 }, 22);
  expect(bridgeCross.y).toBe(158);

  // 4. Active zones respect empty events / empty gift_accounts
  const fullZones = getActiveQuestZones(DEMO_BUNDLE);
  expect(fullZones.map((z) => z.id)).toEqual(["pendopo", "couple", "wishes", "gift"]);

  const minimalZones = getActiveQuestZones({
    ...DEMO_BUNDLE,
    events: [],
    gift_accounts: [],
  });
  expect(minimalZones.map((z) => z.id)).toEqual(["couple", "wishes"]);

  // 5. Proximity detection finds pendopo near (120, 91) and null when far away
  expect(findNearestQuestZone({ x: 120, y: 92 }, fullZones)?.id).toBe("pendopo");
  expect(findNearestQuestZone({ x: 48, y: 218 }, fullZones)?.id).toBe("wishes");
  expect(findNearestQuestZone({ x: 120, y: 304 }, fullZones)).toBeNull();
});

it("renders couple at manualPos when provided to buildQuestMapSceneSprites", () => {
  const sprites = buildQuestMapSceneSprites({
    attireStyle: "modern",
    companionPet: "pet_bunny_ringbearer",
    mapDestination: "pendopo",
    walkDistance: 0,
    manualPos: { x: 140, y: 165, walkDir: "walk_left", moving: true },
    tick: 9,
    reduced: false,
    isChestOpen: false,
    hasGiftAccounts: true,
    rsvps: [],
  });
  const groom = sprites.find((s) => s.name === "groom_modern_walk_right")!;
  const bride = sprites.find((s) => s.name === "bride_modern_walk_right")!;
  expect(groom.flip).toBe(true);
  expect(bride.flip).toBe(true);
  expect(groom.frame).toBe(1);
});
```

- [x] **Step 2: Jalankan Vitest untuk memastikan tes gagal**

Run: `npx vitest run tests/diorama-layout.test.ts`
Expected: FAIL (`stepFreeRoamPosition is not a function` / belum diekspor).

- [x] **Step 3: Implementasikan fungsi free-roam, batas sungai, dan proximity zona di `src/components/rpg/RpgDioramaCanvas.tsx`**

Implementasikan di `src/components/rpg/RpgDioramaCanvas.tsx`:
- `QUEST_MAP_BOUNDS = { minX: 28, maxX: 212, minY: 84, maxY: 308 } as const`.
- `getActiveQuestZones(bundle: InvitationBundle): QuestMapZone[]`:
  - Jika `bundle.events.length > 0`, masukkan `{ id: "pendopo", chapter: 2, label: "AREA: PENDOPO AKAD", actionLabel: "Lihat Jadwal & Lokasi", x: 120, y: 94, radius: 34 }`.
  - Selalu masukkan `{ id: "couple", chapter: 1, label: "AREA: JEMBATAN BUNGA", actionLabel: "Profil Mempelai", x: 136, y: 152, radius: 28 }`.
  - Selalu masukkan `{ id: "wishes", chapter: 5, label: "AREA: TAMAN DOA & RSVP", actionLabel: "Konfirmasi Hadir (RSVP)", x: 78, y: 222, radius: 42 }`.
  - Jika `bundle.gift_accounts.length > 0`, masukkan `{ id: "gift", chapter: 6, label: "AREA: PETI TANDA KASIH", actionLabel: "Buka Amplop Digital", x: 168, y: 216, radius: 40 }`.
- `stepFreeRoamPosition(current, input, stepSize = 1.6)`:
  - Jika `input.dx === 0 && input.dy === 0`, kembalikan `{ x: current.x, y: current.y, walkDir: current.walkDir ?? "walk_down", moving: false }`.
  - Normalisasi vektor `(dx, dy)` dengan `len = Math.hypot(input.dx, input.dy)` lalu hitung kandidat `nx`, `ny` yang di-clamp ke `QUEST_MAP_BOUNDS`.
  - Cegah masuk ke pita air sungai: pita sungai berada di `y` antara `140` dan `176`; jika `ny > 140 && ny < 176` dan `nx` berada di luar koridor jembatan bunga (`nx < 112 || nx > 166`), tahan `ny` di tepi sungai terdekat (`current.y >= 176 ? 176 : current.y <= 140 ? 140 : ny`).
  - Kembalikan `{ x: Math.round(nx * 100) / 100, y: Math.round(ny * 100) / 100, walkDir: pickWalkDirection(input.dx, input.dy), moving: true }`.
- `findNearestQuestZone(pos, zones)`: cari zona dengan `dist = Math.hypot(pos.x - z.x, pos.y - z.y) <= z.radius` yang memiliki `dist` terkecil.
- Di `buildQuestMapSceneSprites`: jika `params.manualPos` tersedia, gunakan `{ x: manualPos.x, y: manualPos.y }` sebagai posisi kaki pasangan dan `manualPos.moving && !reduced ? manualPos.walkDir : "walk_down"` sebagai arah sprite.
- Di loop `drawScene` pada `RpgDioramaCanvas`: dukung `manualPos` & `dpadVector`, dan panggil `onProximityZoneChange` saat zona terdekat berubah.

- [x] **Step 4: Jalankan tes untuk memastikan lulus**

Run: `npx vitest run tests/diorama-layout.test.ts`
Expected: PASS (semua tes di `diorama-layout.test.ts` hijau).

- [x] **Step 5: Commit Task 1**

```bash
git add src/components/rpg/RpgDioramaCanvas.tsx tests/diorama-layout.test.ts
git commit -m "feat(canvas): add free-roam movement, river bounds, and quest proximity zones"
```

---

### Task 2: Top HUD RPG Love-Meter (`LEVEL: MATRIMONY`) & Dialog Box RPG Berpotret dengan Pilihan `Ⓐ` / `Ⓑ`

**Files:**
- Modify: `src/components/rpg/InvitationPlayer.tsx`
- Modify: `src/styles.css`
- Test: `tests/player.test.tsx`

**Interfaces:**
- Consumes: `QuestMapZone`, `getActiveQuestZones`, `findNearestQuestZone` (`src/components/rpg/RpgDioramaCanvas.tsx`)
- Produces in `src/components/rpg/InvitationPlayer.tsx`:
  - Top HUD baru dengan `.rpg-matrimony-hud`, potret mini mempelai kiri-kanan (`.rpg-hud-portrait`), Love Bar (`.rpg-love-meter`), dan pita `.rpg-level-ribbon` (`LEVEL: MATRIMONY • ...`).
  - Kotak dialog bawah dengan bingkai potret pembicara (`.rpg-narrator-portrait`) dan tombol aksi cepat `.rpg-choice-btn.rpg-choice-a` (`Ⓐ ...`) serta `.rpg-choice-btn.rpg-choice-b` (`Ⓑ ...`).

- [x] **Step 1: Tulis tes yang gagal di `tests/player.test.tsx`**

Tambahkan tes di `tests/player.test.tsx`:
```tsx
it("renders Yuvite-style LEVEL: MATRIMONY love-meter HUD, speaker portrait in RPG dialog, and A/B dialog choices", () => {
  const { container } = render(
    <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi & Keluarga" />
  );
  fireEvent.click(screen.getByRole("button", { name: /Buka undangan/i }));

  // Top HUD shows LEVEL: MATRIMONY ribbon & love meter
  expect(screen.getByText(/LEVEL:\s*MATRIMONY/i)).toBeTruthy();
  expect(container.querySelector(".rpg-love-meter")).not.toBeNull();
  expect(container.querySelectorAll(".rpg-hud-portrait").length).toBe(2);

  // Bottom RPG dialog has speaker portrait frame and A / B quick choice buttons
  expect(container.querySelector(".rpg-narrator-portrait")).not.toBeNull();
  const choiceA = screen.getByRole("button", { name: /Ⓐ/i });
  const choiceB = screen.getByRole("button", { name: /Ⓑ/i });
  expect(choiceA).toBeTruthy();
  expect(choiceB).toBeTruthy();

  // Clicking choice A opens RSVP modal (or active proximity zone)
  const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
  fireEvent.click(choiceA);
  expect(dialog.open).toBe(true);
  fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
  expect(dialog.open).toBe(false);

  // Clicking choice B opens Acara / Denah modal when events exist
  fireEvent.click(choiceB);
  expect(dialog.open).toBe(true);
  expect(within(dialog).getAllByText(/Buka Google Maps/i).length).toBeGreaterThan(0);
});
```

- [x] **Step 2: Jalankan Vitest untuk memastikan tes gagal**

Run: `npx vitest run tests/player.test.tsx`
Expected: FAIL (`Unable to find an element with the text: /LEVEL:\s*MATRIMONY/i`).

- [x] **Step 3: Implementasikan HUD `LEVEL: MATRIMONY` & Dialog RPG Berpotret + Pilihan `Ⓐ`/`Ⓑ` di `src/components/rpg/InvitationPlayer.tsx` dan `src/styles.css`**

- Di `InvitationPlayer.tsx`:
  - Pada `<header className="rpg-public-hud">` (dan `.rpg-hud-top` pada mode `compact`), tambahkan baris Love-Meter HUD:
    - Potret mini mempelai wanita (`inv.bride_photo_url || getAssetMeta(\`bride_${inv.attire_style}_walk_down\`).png`, `className="rpg-hud-portrait"`) di kiri.
    - Bar cinta `.rpg-love-meter` dengan track pink & hijau dan ikon `getAssetMeta("emote_heart").png` di tengah, di bawah judul `{brideDisplay} & {groomDisplay}`.
    - Potret mini mempelai pria (`inv.groom_photo_url || getAssetMeta(\`groom_${inv.attire_style}_walk_down\`).png`, `className="rpg-hud-portrait"`) di kanan.
    - Pita `.rpg-level-ribbon` yang menampilkan `LEVEL: MATRIMONY` beserta nama zona aktif (`activeZone ? \` • ${activeZone.label}\` : ""`).
  - Pada `.rpg-narrator-box`:
    - Tambahkan bingkai potret `.rpg-narrator-portrait` di sebelah kiri `.rpg-narrator-copy` yang menampilkan sprite karakter sesuai babak/zona aktif (`bride_${inv.attire_style}_walk_down`, `crew_emcee`, `crew_coordinator_hijab`, `guest_man_batik`, dll.).
    - Tambahkan baris `.rpg-narrator-choices` dengan:
      - Tombol `Ⓐ`: label `activeZone ? \`Ⓐ ${activeZone.actionLabel}\` : "Ⓐ Konfirmasi Hadir (RSVP)"` → membuka babak `activeZone ? activeZone.chapter : 5`.
      - Tombol `Ⓑ`: jika `bundle.events.length > 0`, label `"Ⓑ Lihat Denah & Acara"` → membuka babak `2`; jika tidak ada jadwal acara, label `"Ⓑ Profil Mempelai"` → membuka babak `1`.
      - Pertahankan tombol `Lanjut babak ▸` sehingga tes siklus babak tetap lulus.
- Di `src/styles.css`:
  - Tambahkan gaya panel perkamen pixel-art untuk `.rpg-love-meter`, `.rpg-hud-portrait`, `.rpg-level-ribbon`, `.rpg-narrator-portrait`, dan `.rpg-choice-btn` (`rpg-choice-a`, `rpg-choice-b`).

- [x] **Step 4: Jalankan tes untuk memastikan lulus**

Run: `npx vitest run tests/player.test.tsx`
Expected: PASS.

- [x] **Step 5: Commit Task 2**

```bash
git add src/components/rpg/InvitationPlayer.tsx src/styles.css tests/player.test.tsx
git commit -m "feat(player): add LEVEL MATRIMONY love-meter HUD and portrait RPG dialogue choices"
```

---

### Task 3: Virtual D-Pad (`▲ ▼ ◄ ►`), Tombol `A (ACTION)` / `B (MENU)`, dan Kontrol Keyboard (`WASD` / Panah)

**Files:**
- Modify: `src/components/rpg/InvitationPlayer.tsx`
- Modify: `src/styles.css`
- Test: `tests/player.test.tsx`

**Interfaces:**
- Consumes: `FreeRoamState`, `QuestMapZone`, `stepFreeRoamPosition`, `getActiveQuestZones`, `findNearestQuestZone`, `QUEST_MAP_WAYPOINTS` (`src/components/rpg/RpgDioramaCanvas.tsx`)
- Produces in `src/components/rpg/InvitationPlayer.tsx`:
  - Virtual D-Pad group (`role="group"`, `aria-label="Kontrol Arah Karakter"`) dengan 4 tombol: `aria-label="Jalan Atas"`, `"Jalan Bawah"`, `"Jalan Kiri"`, `"Jalan Kanan"`.
  - Action pad dengan 2 tombol: `aria-label="Tombol Aksi A"` (`A` / `ACTION`) dan `aria-label="Tombol Menu B"` (`B` / `MENU`).
  - Handler keyboard `ArrowUp/Down/Left/Right` & `W/A/S/D` yang aman terhadap fokus input form dan status modal.

- [x] **Step 1: Tulis tes yang gagal di `tests/player.test.tsx`**

Tambahkan tes di `tests/player.test.tsx`:
```tsx
it("moves couple via Virtual D-Pad and keyboard arrows, triggers proximity zone with Action A, and ignores keys while typing in RSVP inputs", () => {
  const { container } = render(
    <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi" />
  );
  fireEvent.click(screen.getByRole("button", { name: /Buka undangan/i }));

  const dpad = screen.getByRole("group", { name: /Kontrol Arah Karakter/i });
  expect(dpad).toBeTruthy();

  const upBtn = screen.getByRole("button", { name: "Jalan Atas" });
  const leftBtn = screen.getByRole("button", { name: "Jalan Kiri" });
  const rightBtn = screen.getByRole("button", { name: "Jalan Kanan" });
  const downBtn = screen.getByRole("button", { name: "Jalan Bawah" });
  expect(upBtn && leftBtn && rightBtn && downBtn).toBeTruthy();

  // Walk from start (120, 304) toward wishes zone (78, 222) using D-Pad clicks
  for (let i = 0; i < 6; i++) fireEvent.click(upBtn);
  for (let i = 0; i < 3; i++) fireEvent.click(leftBtn);

  // Proximity zone updates to TAMAN DOA & RSVP
  expect(screen.getAllByText(/TAMAN DOA & RSVP/i).length).toBeGreaterThan(0);

  // Pressing Action A button opens the detected proximity zone (chapter 5 RSVP modal)
  const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
  const actionABtn = screen.getByRole("button", { name: /Tombol Aksi A/i });
  fireEvent.click(actionABtn);
  expect(dialog.open).toBe(true);
  expect(within(dialog).getByPlaceholderText(/Tulis ucapan/i)).toBeTruthy();

  // Typing WASD/Arrows inside RSVP textarea must NOT move character or close modal
  const textarea = within(dialog).getByPlaceholderText(/Tulis ucapan/i);
  textarea.focus();
  fireEvent.keyDown(textarea, { key: "w" });
  fireEvent.keyDown(textarea, { key: "a" });
  expect(dialog.open).toBe(true);

  // Close modal, then click a map pin -> resets manual free-roam back to pin destination
  fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
  expect(dialog.open).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: /Amplop & Kado/i }));
  expect(dialog.open).toBe(true);
  expect(within(dialog).getAllByText(/Salin Rekening/i).length).toBeGreaterThan(0);
});
```

- [x] **Step 2: Jalankan Vitest untuk memastikan tes gagal**

Run: `npx vitest run tests/player.test.tsx`
Expected: FAIL (`Unable to find an accessible element with the role "group" and name /Kontrol Arah Karakter/i`).

- [x] **Step 3: Implementasikan Virtual D-Pad, Tombol `A`/`B`, dan Handler Keyboard di `src/components/rpg/InvitationPlayer.tsx` & `src/styles.css`**

- Di `InvitationPlayer.tsx`:
  - Simpan state `manualPos: FreeRoamState | null` (awal `null`) dan `dpadVector: { dx: number; dy: number }` (awal `{ dx: 0, dy: 0 }`).
  - Hitung `activeZones = getActiveQuestZones(liveBundle)` dan `activeZone = manualPos ? findNearestQuestZone(manualPos, activeZones) : null`.
  - Buat helper `handleDpadStep(dx: number, dy: number)` yang mengambil posisi awal `manualPos ?? { x: QUEST_MAP_WAYPOINTS[0][0], y: QUEST_MAP_WAYPOINTS[0][1], walkDir: "walk_up", moving: false }` lalu memanggil `stepFreeRoamPosition(base, { dx, dy }, 14)` dan menyimpan hasilnya ke `setManualPos`.
  - Saat tombol pin lokasi peta diklik (`pendopo`, `wishes`, `gift`) atau `Lanjut babak ▸` ditekan, reset `setManualPos(null)` agar karakter kembali berjalan otomatis ke tujuan tersebut.
  - Render `.rpg-controls-hud` di dalam `.rpg-quest-map-layer` (baik mode publik maupun compact):
    - Kiri bawah: `<div className="rpg-dpad" role="group" aria-label="Kontrol Arah Karakter">` berisi 4 tombol (`Jalan Atas`, `Jalan Kiri`, `Jalan Kanan`, `Jalan Bawah`) dengan `onClick={() => handleDpadStep(dx, dy)}` serta `onPointerDown` / `onPointerUp` / `onPointerCancel` untuk tahan-jalan mulus di layar sentuh.
    - Kanan bawah: `<div className="rpg-ab-pad">` berisi:
      - `<button type="button" className="rpg-ab-btn rpg-btn-a" aria-label="Tombol Aksi A">` (`A` + `ACTION`) → membuka `activeZone ? activeZone.chapter : 5` (`compact ? setChapter(ch) : handleOpenDetail(ch, e.currentTarget)`).
      - `<button type="button" className="rpg-ab-btn rpg-btn-b" aria-label="Tombol Menu B">` (`B` + `MENU`) → membuka `bundle.events.length > 0 ? 2 : 1` (atau kembali ke peta/pelaminan).
  - Pasang `useEffect` listener `keydown` / `keyup` pada `window` ketika `chapter > 0 && activeSceneMode === "map" && !isModalOpen`:
    - Abaikan event jika `e.target` adalah `HTMLInputElement`, `HTMLTextAreaElement`, `HTMLSelectElement`, atau `isContentEditable`.
    - `ArrowUp`/`w`/`W` → `handleDpadStep(0, -1)`
    - `ArrowDown`/`s`/`S` → `handleDpadStep(0, 1)`
    - `ArrowLeft`/`a`/`A` → `handleDpadStep(-1, 0)`
    - `ArrowRight`/`d`/`D` → `handleDpadStep(1, 0)`
- Di `src/styles.css`:
  - Tata letak `.rpg-controls-hud`, `.rpg-dpad` (cross layout 3×3 bergaya tombol krem pixel-art seperti `preview_mobile.jpg`), serta `.rpg-ab-pad` (tombol bulat pixel-art merah muda `A` + hijau toska `B` seperti `preview_mobile.jpg`) di bagian bawah kanvas dengan `pointer-events: auto` pada tombol dan ukuran sentuh ramah jempol (`>= 44px` di publik, proporsional di compact).

- [x] **Step 4: Jalankan seluruh suite tes dan build produksi**

Run: `npm test && npx tsc --noEmit && npm run build`
Expected: PASS (`8/8` test files passed, `0` TypeScript errors, `vite build` exit `0`).

- [x] **Step 5: Commit Task 3**

```bash
git add src/components/rpg/InvitationPlayer.tsx src/styles.css tests/player.test.tsx
git commit -m "feat(controls): add playable virtual D-Pad, A/B action buttons, and keyboard navigation"
```

---

## Cara Menjalankan dengan Gemini Hydrogen

Buka sesi dengan **Gemini Hydrogen** di repo ini, lalu kirimkan prompt berikut:

> **“Baca `docs/superpowers/plans/2026-11-27-yuvite-playable-rpg.md` dan `docs/superpowers/specs/2026-11-27-yuvite-playable-rpg-design.md`. Jalankan Task 1 sampai Task 3 secara berurutan (boleh delegasi ke orchestrator `run_workflow` atau `subagent-driven-development`). Pastikan semua tes di `npm test` dan `npm run build` lulus, periksa tampilan mobile lewat Browser MCP atau render komposit, lalu commit, push, dan `npm run deploy`.”**
