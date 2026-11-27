# Fix Diorama Sprite Overlap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hilangkan penumpukan visual sprite di canvas `RpgDioramaCanvas` (terutama pada `venue_art_deco_ballroom` seperti di `https://lidia-andy.momently.web.id/`) dengan memisahkan dekorasi ballroom ke area tepi/wing, merapikan koordinat seluruh babak (0–6), dan menambahkan Y-sorting 2.5D berbasis posisi kaki sprite.

**Architecture:** Ekstrak penyusunan daftar sprite panggung menjadi fungsi murni yang diekspor (`getChapterCoupleTargetY` dan `buildChapterSceneSprites`) di dalam `src/components/rpg/RpgDioramaCanvas.tsx`. Setiap sprite diberi `layer` (`"floor" | "actor" | "overlay"`): lantai digambar lebih dulu, semua aktor/prop diurutkan berdasarkan `y + height / scale` (stabil), lalu emote/VFX digambar di atasnya. Karena fungsi murni ini hanya membaca ukuran dari `getAssetMeta`, seluruh kombinasi babak/venue/attire/pet/tamu dapat diuji secara deterministik lewat Vitest tanpa mock canvas.

**Tech Stack:** TypeScript, React 19, HTML5 Canvas 2D, Vite 6, Vitest 3 (`npm test`).

## Global Constraints

- Pertahankan semua kode layout di `src/components/rpg/RpgDioramaCanvas.tsx` (tidak perlu membuat file abstraksi tambahan selain file test baru).
- Mode `"compact"` (`960x800` / ruang logis `240x200`) tidak boleh merender dekorasi khusus ballroom (`tile_carpet_red`, lantern, wing planter), sama seperti perilaku sebelumnya.
- Pada babak `1..6`, setiap sprite `layer: "actor"` di ruang utama harus memiliki `y + height / scale <= 150` agar tidak tertutup kotak dialog narator mode `"compact"` (mulai di `y = 150`).
- Jangan mengubah API props `RpgDioramaCanvasProps`, `CHAPTER_DIALOGS`, `getChapterDialog`, atau `formatIndonesianDate`.
- Gunakan ukuran asli sprite dari `getAssetMeta(name)` (`w = meta.width / meta.scale`, `h = meta.height / meta.scale`); jangan hardcode ukuran sprite di dalam `RpgDioramaCanvas.tsx`.

## Review Focus

- **Kombinasi worst-case avatar tamu (Babak 5–6):** tamu dengan avatar terlebar (`guest_wheelchair`, lebar 20) dan tertinggi (`guest_man_batik`, tinggi 34) pada semua 6 slot RSVP tidak boleh saling menimpa atau menabrak `guestbook_desk`, `angpao_box`, `gift_chest_*`, maupun mempelai.
- **Animasi berjalan (`walk_up` / `walk_down`) & pet tertinggi:** saat `coupleY` berpindah antar babak dan menggunakan `groom_*_walk_up` / `bride_*_walk_up` dengan `pet_bunny_ringbearer` (tinggi 23), pet dan `emote_heart` (bahkan pada bob maksimum `+1.5`) tidak boleh menimpa mempelai.
- **Kamera asimetris di Babak 0 desktop (`cameraXRatio = 0.66`):** `orchid_planter` wing kiri dan kanan harus dicek masing-masing (`minLogicalX < -46` untuk kiri, `maxLogicalX > 286` untuk kanan) agar planter kanan tidak terpotong saat viewport kanan sempit.
- **Duplikasi `orchid_planter` di Babak 3 pada `venue_art_deco_ballroom`:** di dalam panggung utama `0..240`, hanya boleh ada satu `orchid_planter` (milik Babak 3 di `(182, 112)`); planter ballroom hanya boleh muncul di wing luar (`x < 0` atau `x >= 240`).
- **Tema musik `"gamelan"` & peti terbuka (`isChestOpen = true`):** `gamelan_gong` (36×36, lebih lebar dari `vintage_gramophone` 29×35) di Babak 2 dan `gift_chest_open` (26×30, lebih besar dari `gift_chest_closed` 23×23) di Babak 5–6 tidak boleh menabrak sprite sekitarnya.

---

### Task 1: Ekstrak `getChapterCoupleTargetY` dan `buildChapterSceneSprites` + Uji Tabrakan & Y-Sort

**Files:**
- Modify: `src/components/rpg/RpgDioramaCanvas.tsx:88-105`
- Create: `tests/diorama-layout.test.ts`

**Interfaces:**
- Consumes: `getAssetMeta` dari `src/lib/assets.ts`, `VenueBgKey` dari `src/types.ts`
- Produces (dieksport dari `src/components/rpg/RpgDioramaCanvas.tsx`):
  - `export type SceneSpriteLayer = "floor" | "actor" | "overlay";`
  - `export interface SceneSprite { name: string; x: number; y: number; frame?: number; flip?: boolean; layer: SceneSpriteLayer; }`
  - `export interface BuildChapterSceneSpritesParams { mode: "public" | "compact"; venueBg: VenueBgKey; attireStyle: "adat" | "modern"; companionPet: string; musicTheme: string; chapter: number; coupleY: number; walkDir: "walk_down" | "walk_up"; coupleFrame: number; petFrame: number; isChestOpen: boolean; rsvps: ReadonlyArray<{ avatar_key?: string | null }>; minLogicalX: number; maxLogicalX: number; maxLogicalY: number; tick: number; reduced: boolean; }`
  - `export function getChapterCoupleTargetY(chapter: number): number`
  - `export function buildChapterSceneSprites(params: BuildChapterSceneSpritesParams): SceneSprite[]`

- [ ] **Step 1: Buat file test gagal `tests/diorama-layout.test.ts`**

Tulis test yang memverifikasi seluruh aturan layout, bebas tabrakan, batas tinggi compact, wing kamera asimetris, dan urutan layer/Y-sorting:

```ts
import { describe, it, expect } from "vitest";
import {
  buildChapterSceneSprites,
  getChapterCoupleTargetY,
  type SceneSprite,
} from "../src/components/rpg/RpgDioramaCanvas";
import { getAssetMeta } from "../src/lib/assets";
import type { VenueBgKey } from "../src/types";

function getBox(s: SceneSprite) {
  const m = getAssetMeta(s.name);
  const w = m.width / m.scale;
  const h = m.height / m.scale;
  return { name: s.name, x1: s.x, y1: s.y, x2: s.x + w, y2: s.y + h };
}

function overlaps(a: ReturnType<typeof getBox>, b: ReturnType<typeof getBox>) {
  return Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 0 &&
    Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 0;
}

describe("RpgDioramaCanvas scene layout & Y-sorting", () => {
  const worstCaseRsvps = [
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_man_batik" },
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_man_batik" },
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_bridesmaid" }, // ke-7 harus diabaikan (maks 6)
  ];

  it("has zero actor-actor overlaps across all chapters, attires, pets, music themes, chest states, and modes", () => {
    const modes = ["public", "compact"] as const;
    const venues: VenueBgKey[] = ["venue_art_deco_ballroom", "venue_pendopo_courtyard"];
    const attires = ["adat", "modern"] as const;
    const pets = [
      "pet_bunny_ringbearer",
      "pet_cat_flowercrown",
      "pet_bird_loveletter",
      "pet_cloud_spirit",
    ];
    const musics = ["romantis", "gamelan"];
    const walkDirs = ["walk_down", "walk_up"] as const;

    for (const mode of modes) {
      for (const venueBg of venues) {
        for (let chapter = 0; chapter <= 6; chapter++) {
          for (const attireStyle of attires) {
            for (const companionPet of pets) {
              for (const musicTheme of musics) {
                for (const isChestOpen of [false, true]) {
                  for (const walkDir of walkDirs) {
                    const coupleY = getChapterCoupleTargetY(chapter);
                    const sprites = buildChapterSceneSprites({
                      mode,
                      venueBg,
                      attireStyle,
                      companionPet,
                      musicTheme,
                      chapter,
                      coupleY,
                      walkDir,
                      coupleFrame: 0,
                      petFrame: 0,
                      isChestOpen,
                      rsvps: worstCaseRsvps,
                      minLogicalX: mode === "public" ? -80 : 0,
                      maxLogicalX: mode === "public" ? 320 : 240,
                      maxLogicalY: 200,
                      tick: 0,
                      reduced: true,
                    });

                    const actors = sprites.filter((s) => s.layer === "actor");
                    const boxes = actors.map(getBox);

                    for (let i = 0; i < boxes.length; i++) {
                      if (chapter >= 1) {
                        expect(
                          boxes[i].y2,
                          `compact dialog clip ch=${chapter} ${boxes[i].name}`
                        ).toBeLessThanOrEqual(150);
                      }
                      for (let j = i + 1; j < boxes.length; j++) {
                        expect(
                          overlaps(boxes[i], boxes[j]),
                          `overlap ch=${chapter} ${mode} ${venueBg} ${attireStyle} ${companionPet} ${musicTheme} chest=${isChestOpen}: ${boxes[i].name} vs ${boxes[j].name}`
                        ).toBe(false);
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  it("emits floor first, actors sorted by feet Y (y + h), and overlays last", () => {
    const sprites = buildChapterSceneSprites({
      mode: "public",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 5,
      coupleY: getChapterCoupleTargetY(5),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: true,
      rsvps: worstCaseRsvps,
      minLogicalX: -80,
      maxLogicalX: 320,
      maxLogicalY: 200,
      tick: 15, // sin(15/10) ≈ +0.997 (uji bob positif)
      reduced: false,
    });

    const layerOrder = { floor: 0, actor: 1, overlay: 2 };
    for (let i = 1; i < sprites.length; i++) {
      expect(layerOrder[sprites[i].layer]).toBeGreaterThanOrEqual(
        layerOrder[sprites[i - 1].layer]
      );
    }

    const actorFeet = sprites
      .filter((s) => s.layer === "actor")
      .map((s) => getBox(s).y2);
    for (let i = 1; i < actorFeet.length; i++) {
      expect(actorFeet[i]).toBeGreaterThanOrEqual(actorFeet[i - 1]);
    }

    // Couple emote_heart tidak boleh menimpa kepala mempelai saat bob maksimum
    const coupleHeart = sprites.find(
      (s) => s.layer === "overlay" && s.name === "emote_heart" && s.x === 112
    )!;
    const groom = sprites.find((s) => s.name === "groom_modern_walk_down")!;
    const bride = sprites.find((s) => s.name === "bride_modern_walk_down")!;
    expect(overlaps(getBox(coupleHeart), getBox(groom))).toBe(false);
    expect(overlaps(getBox(coupleHeart), getBox(bride))).toBe(false);
  });

  it("places ballroom orchid_planter only in wide wings independently per side and never duplicates in chapter 3 main stage", () => {
    // Kamera asimetris Babak 0 desktop: kiri lebar (-130), kanan sempit (250)
    const ch0Asym = buildChapterSceneSprites({
      mode: "public",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 0,
      coupleY: getChapterCoupleTargetY(0),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: false,
      rsvps: [],
      minLogicalX: -130,
      maxLogicalX: 250,
      maxLogicalY: 200,
      tick: 0,
      reduced: true,
    });
    const ch0Planters = ch0Asym.filter((s) => s.name === "orchid_planter");
    expect(ch0Planters.map((p) => p.x)).toEqual([-46]);

    // Babak 3: tepat 1 orchid_planter di dalam panggung utama (0..240)
    const ch3 = buildChapterSceneSprites({
      mode: "public",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 3,
      coupleY: getChapterCoupleTargetY(3),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: false,
      rsvps: [],
      minLogicalX: -80,
      maxLogicalX: 320,
      maxLogicalY: 200,
      tick: 0,
      reduced: true,
    });
    const mainStagePlanters = ch3.filter(
      (s) => s.name === "orchid_planter" && s.x >= 0 && s.x < 240
    );
    expect(mainStagePlanters).toHaveLength(1);
    expect(mainStagePlanters[0]).toMatchObject({ x: 182, y: 112 });

    // Mode compact tidak menambahkan dekorasi ekstra ballroom
    const compactBallroom = buildChapterSceneSprites({
      mode: "compact",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 1,
      coupleY: getChapterCoupleTargetY(1),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: false,
      rsvps: [],
      minLogicalX: 0,
      maxLogicalX: 240,
      maxLogicalY: 200,
      tick: 0,
      reduced: true,
    });
    expect(compactBallroom.some((s) => s.name === "tile_carpet_red")).toBe(false);
    expect(compactBallroom.some((s) => s.name === "brass_floor_lantern")).toBe(false);
  });
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `npx vitest run tests/diorama-layout.test.ts`
Expected: FAIL (`buildChapterSceneSprites` / `getChapterCoupleTargetY` belum diekspor dari `RpgDioramaCanvas.tsx`).

- [ ] **Step 3: Implementasikan `getChapterCoupleTargetY` dan `buildChapterSceneSprites` di `src/components/rpg/RpgDioramaCanvas.tsx`**

Tambahkan tipe dan dua fungsi ekspor tersebut tepat di bawah `getFloorExtensionBand` (sekitar baris 105) dengan koordinat terverifikasi berikut:

- **`getChapterCoupleTargetY(chapter: number): number`**:
  - `0 -> 102`, `1 -> 88`, `2 -> 90`, `3 -> 90`, `4 -> 91`, selain itu (`5`, `6`) `-> 91`.
- **Dekorasi khusus `venue_art_deco_ballroom`** (hanya jika `params.mode === "public" && params.venueBg === "venue_art_deco_ballroom"`):
  - `layer: "floor"`: loop `for (let cy = 112; cy < params.maxLogicalY; cy += 16)` -> `{ name: "tile_carpet_red", x: 112, y: cy, layer: "floor" }`.
  - `layer: "actor"`:
    - `brass_floor_lantern` di `(4, 108)` dan `(224, 108)` (di luar zona prop `18..222`).
    - Jika `params.minLogicalX < -46`: `orchid_planter` di `(-46, 118)`.
    - Jika `params.maxLogicalX > 286`: `orchid_planter` di `(250, 118)`.
- **Sprite per babak (`layer: "actor"` kecuali disebut `"overlay"`)**:
  - **Babak `0` atau `1`:**
    - `crew_emcee` `(28, 104)`, `rose_pillar` `(54, 102)`, `guest_grandma_kebaya` `(76, 78)`, `guest_grandpa_peci` `(152, 77)`, `rose_pillar` `(174, 102)`, `crew_usher` `(196, 108)`.
  - **Babak `2`:**
    - `wooden_aisle_bench` `(30, 76)`, `wooden_aisle_bench` `(162, 76)`, `seating_chart_easel` `(26, 110)`, `crew_coordinator_hijab` `(60, 110)`,
    - `musicTheme === "gamelan" ? "gamelan_gong" : "vintage_gramophone"` di `(154, 108)`,
    - `musicTheme === "gamelan" ? "musician_angklung" : "musician_violin"` di `(196, 110)`.
  - **Babak `3`:**
    - `rattan_lounge_chair` `(24, 102)`, `vintage_gramophone` `(62, 107)`, `crew_singer_kebaya` `(154, 105)`, `orchid_planter` `(182, 112)`.
  - **Babak `4`:**
    - `crew_chef` `(22, 106)`, `cake_3tier` `(48, 108)`, `crew_photographer` `(78, 104)`, `crew_videographer` `(150, 74)`, `tea_cart` `(154, 114)`, `crew_barista` `(198, 110)`.
  - **Babak `5` atau `6`:**
    - `crew_usher` `(24, 72)`, `guestbook_desk` `(22, 112)`, `angpao_box` `(158, 116)`, `isChestOpen ? "gift_chest_open" : "gift_chest_closed"` di `(190, 110)`.
    - Jika `isChestOpen`: `overlay` `fx_sparkle` `(198, 100)` dan `fx_confetti` `(188, 96)`.
    - Maks 6 entri dari `params.rsvps.slice(0, 6)` ke `slots`:
      `[[56, 112], [78, 116], [60, 72], [150, 72], [176, 72], [200, 72]]`.
      Masing-masing menambah `actor` `{ name: r.avatar_key || "guest_man_batik", x: gx, y: gy, layer: "actor" }` dan `overlay` `{ name: idx % 2 === 0 ? "emote_heart" : "emote_smile", x: gx + 2, y: gy - 16 + bob, layer: "overlay" }` dengan `bob = reduced ? 0 : Math.sin(tick / 12 + idx) * 1.5`.
- **Mempelai, pet, dan hati (semua babak):**
  - `actor`: `groom_${attireStyle}_${walkDir}` `(100, coupleY, frame: coupleFrame)`, `bride_${attireStyle}_${walkDir}` `(122, coupleY, frame: coupleFrame)`, `companionPet || "pet_bunny_ringbearer"` `(111, coupleY + 36, frame: petFrame)`.
  - `overlay`: `emote_heart` `(112, coupleY - 19 + (reduced ? 0 : Math.sin(tick / 10) * 1.5))`.
- **Pengurutan hasil sebelum `return`:**
  - `actors` diurutkan dengan `Array.prototype.sort` (stabil di ES2019+) berdasarkan `feetY(s) = s.y + meta.height / meta.scale` (`const meta = getAssetMeta(s.name)`).
  - Kembalikan `[...floors, ...sortedActors, ...overlays]`.

- [ ] **Step 4: Jalankan test untuk memastikan lulus**

Run: `npx vitest run tests/diorama-layout.test.ts`
Expected: PASS (semua 3 test lulus, 0 gagal).

- [ ] **Step 5: Commit Task 1**

```bash
git add src/components/rpg/RpgDioramaCanvas.tsx tests/diorama-layout.test.ts
git commit -m "feat(diorama): extract Y-sorted non-overlapping scene layout helper"
```

---

### Task 2: Sambungkan `drawScene` ke `buildChapterSceneSprites` dan Hapus Blok Sprite Inline Lama

**Files:**
- Modify: `src/components/rpg/RpgDioramaCanvas.tsx:120-125,453-570`

**Interfaces:**
- Consumes: `getChapterCoupleTargetY` dan `buildChapterSceneSprites` dari Task 1 di file yang sama.
- Produces: Rendering canvas di `RpgDioramaCanvas` memakai satu sumber kebenaran `buildChapterSceneSprites` tanpa blok dekorasi/babak duplikat.

- [ ] **Step 1: Update nilai awal `animStateRef.current.coupleY` dan ganti blok gambar inline di `drawScene`**

Di `src/components/rpg/RpgDioramaCanvas.tsx`:
1. Ubah `coupleY: 110` di `animStateRef` (baris ~122) menjadi `coupleY: getChapterCoupleTargetY(0)` (`102`).
2. Hapus blok inline `if (inv.venue_bg === "venue_art_deco_ballroom") { ... }` di dalam cabang `else if (bgImg && bgImg.naturalWidth)` (sekitar baris 453–466).
3. Ganti perhitungan `targetY` (sekitar baris 477–488) dengan `const targetY = getChapterCoupleTargetY(chapter);`.
4. Ganti seluruh blok `if (chapter === 0 || chapter === 1) { ... }` hingga `spr("emote_heart", ...)` (sekitar baris 500–568) dengan:

```ts
const sceneSprites = buildChapterSceneSprites({
  mode,
  venueBg: inv.venue_bg,
  attireStyle: style,
  companionPet: inv.companion_pet || "pet_bunny_ringbearer",
  musicTheme: inv.music_theme,
  chapter,
  coupleY,
  walkDir,
  coupleFrame: cFrame,
  petFrame,
  isChestOpen,
  rsvps: bundle.rsvps,
  minLogicalX,
  maxLogicalX,
  maxLogicalY,
  tick,
  reduced,
});

for (const item of sceneSprites) {
  spr(item.name, item.x, item.y, item.frame ?? 0, item.flip ?? false);
}
```

*(Biarkan logika falling petals dan kotak dialog compact di bawahnya tetap apa adanya.)*

- [ ] **Step 2: Jalankan seluruh test suite dan production build**

Run: `npm test && npm run build`
Expected: Semua file test (`api`, `app`, `dashboard`, `db`, `diorama-layout`, `landing`, `player`) PASS dan `vite build` selesai tanpa error TypeScript/bundle.

- [ ] **Step 3: Commit Task 2**

```bash
git add src/components/rpg/RpgDioramaCanvas.tsx
git commit -m "fix(diorama): render scene via Y-sorted layout and move ballroom planters to wings"
```

---

### Task 3: Verifikasi Visual di Browser (Desktop & Mobile)

**Files:**
- Tidak ada perubahan kode (kecuali ada temuan visual minor).

- [ ] **Step 1: Jalankan dev server lokal dan buka preview undangan ballroom**

Run: `npm run dev` (jalankan di background atau terminal terpisah, lalu buka undangan dengan `venue_art_deco_ballroom`, atau buka halaman `/dashboard` -> pilih venue `Grand Art Deco Ballroom` untuk cek mode `"compact"` juga).

- [ ] **Step 2: Periksa babak 0–6 pada 2 ukuran layar**

Cek visual di:
1. **Desktop (`1440×800` atau `1568×783`):**
   - Babak 0 & 1: `crew_emcee` dan `crew_usher` berdiri bersih di lantai marmer (tidak masuk pot anggrek); `orchid_planter` hanya tampak di wing kiri/kanan luar.
   - Babak 2: `seating_chart_easel` & `crew_coordinator_hijab` terpisah jelas; `vintage_gramophone` & `musician_violin` tidak saling menimpa.
   - Babak 3: hanya ada 1 `orchid_planter` di kanan panggung utama, terpisah dari `crew_singer_kebaya`.
   - Babak 4: `crew_chef`, `cake_3tier`, `crew_photographer`, `crew_videographer`, `tea_cart`, `crew_barista` semua terbaca utuh tanpa saling menimpa.
   - Babak 5 & 6: `guestbook_desk`, `angpao_box`, `gift_chest`, dan hingga 6 tamu RSVP tidak saling bertumpuk.
2. **Mobile portrait (`390×844`):**
   - Mempelai, pet, dan prop tengah-samping tetap proporsional dan tidak tertutup HUD/narator bawah.

- [ ] **Step 3: (Opsional, hanya atas persetujuan user) Deploy ke produksi**

Run: `npm run deploy`
Expected: `vite build && wrangler deploy` sukses, lalu cek ulang `https://lidia-andy.momently.web.id/` untuk memastikan perubahan sudah live.
