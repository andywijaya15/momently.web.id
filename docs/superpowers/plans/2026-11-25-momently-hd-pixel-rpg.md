# Momently 2.5D HD Pixel-Art RPG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Momently (`momently.web.id`) from scratch as a React + TypeScript + Hono + Turso DB application featuring a 6-chapter 2.5D HD Pixel-Art RPG Wedding Invitation Player (`<InvitationPlayer />`), a 4-step live-preview Couple Builder Dashboard, and an interactive Landing Page powered by the 110-pack HD asset library in `assets/`.

**Architecture:** A single unified TypeScript repository where Hono serves `/api/*` endpoints backed by Turso DB (`@libsql/client/web`) and Vite builds the React frontend (`index.html`, `src/`). The core `<InvitationPlayer />` component renders a `960×1280` (`240×320` logical world at `4×` scale) 2.5D parallax canvas stage synchronized with an RPG dialog box, a 6-icon quick navigation dock, and a bottom wedding detail drawer, and is shared across the Public Invitation page, the Landing Page hero demo, and the Dashboard Builder live preview pane.

**Tech Stack:** React 19, TypeScript, Vite, Hono, Turso DB (`@libsql/client`), Cloudflare Workers (`wrangler.toml` with `[assets]` static directory binding), Vitest + `@testing-library/react` + `jsdom`.

**Spec:** `docs/superpowers/specs/2026-11-25-momently-hd-pixel-rpg-design.md`

## Global Constraints

- Database: Turso DB via `@libsql/client/web` (or `@libsql/client` for local `file:` URLs in dev/test), using parameterized prepared statements for all queries.
- Asset Library: All 110 HD pixel-art packs in `assets/` (`assets/catalog.json`, `scale: 4`: `backgrounds/`, `characters/`, `props/`, `tiles/`, `ui/`, `aseprite/`) served under `/assets/*`.
- No copyrighted franchise characters or Nintendo/Pokémon IP anywhere in code, seed data, or UI copy.
- Public Invitation Flow: 6-Chapter Guided Story-Walk + 6-Icon Quick Dock (`0: Cover`, `1: Mempelai`, `2: Acara & Lokasi`, `3: Kisah Cinta`, `4: Galeri`, `5: RSVP & Ucapan`, `6: Amplop Digital`) on a `960×1280` canvas (`240×320` logical coordinates).
- Host & Path Routing:
  - `momently.web.id` / `www.momently.web.id` (or `/` on localhost) ➔ Landing Page with live demo.
  - `app.momently.web.id` (or `/dashboard*`, `/auth*`, `/api*` on localhost) ➔ Auth, 4-Step Builder Dashboard, and API.
  - `{slug}.momently.web.id` (or `/u/:slug` on any host) ➔ Public RPG Wedding Invitation.
- Visual Palette: Deep midnight slate (`#121521`), warm parchment cards (`#f9f3e3`), royal gold accents (`#f3c969`), and burgundy trim (`#7a1f2b`).

## Review Focus

1. **Unknown or tampered asset preset keys (`venue_bg`, `attire_style`, `companion_pet`, `music_theme`, `avatar_key`)**: Server validation and client asset lookup normalize any unknown key to safe defaults (`venue_pendopo_courtyard`, `adat`, `pet_bunny_ringbearer`, `gamelan`, `guest_man_batik`) instead of crashing or rendering broken image URLs.
2. **XSS / HTML payloads in `?to=` guest name query parameter, RSVP submissions, or invitation text fields**: All guest/couple strings are escaped at API boundary and rendered as React text nodes (never `dangerouslySetInnerHTML`), neutralizing `<script>` tags.
3. **Invalid, reserved, or duplicate slugs**: `validateSlug()` rejects slugs outside `/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/` or in reserved list (`www`, `app`, `api`, `admin`, `assets`, `cdn`, `mail`, `u`, `dashboard`, `auth`, `login`, `register`) with HTTP `400`, and duplicate slugs with HTTP `409`.
4. **Cross-user ownership violation**: Any `PUT /api/invitations/:id`, `POST /api/invitations/:id/publish`, or `DELETE /api/invitations/:id/rsvps/:rsvpId` by a non-owner (and non-admin) returns HTTP `403` without modifying Turso DB.
5. **Unpublished (`draft`) invitation access**: `GET /api/public/invitations/:slug` returns HTTP `404` when `status === 'draft'` unless `?preview=1` is passed by the authenticated owner.

---

### Task 1: Project Scaffolding, Turso DB Client, Schema & Demo Seed (`raka-nadya`)

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `wrangler.toml`
- Create: `src/types.ts`
- Create: `src/db/schema.sql`
- Create: `src/db/client.ts`
- Create: `src/db/seed.ts`
- Test: `tests/db.test.ts`

**Interfaces:**
- Produces:
  - `src/types.ts`:
    - `VenueBgKey` (`'venue_pendopo_courtyard' | 'venue_beach_ceremony' | 'venue_tea_garden' | 'venue_moonlit_lake_dock' | 'venue_orchid_glasshouse' | 'venue_lantern_courtyard' | 'venue_waterfall_garden' | 'venue_art_deco_ballroom'`)
    - `AttireStyle` (`'modern' | 'adat'`)
    - `CompanionPetKey` (`'pet_bunny_ringbearer' | 'pet_cat_flowercrown' | 'pet_bird_loveletter' | 'pet_cloud_spirit'`)
    - `MusicTheme` (`'gamelan' | 'romantis' | 'custom'`)
    - `GuestAvatarKey` (`'guest_man_batik' | 'guest_woman_dress' | 'guest_grandma_kebaya' | 'guest_grandpa_peci' | 'guest_flower_girl' | 'guest_page_boy' | 'guest_bridesmaid' | 'guest_best_man' | 'guest_wheelchair' | 'guest_elder_hijab'`)
    - `InvitationRecord`, `EventItem`, `LoveStoryItem`, `GalleryPhotoItem`, `GiftAccountItem`, `GuestItem`, `RsvpItem`, `InvitationBundle`, `UserRecord`
  - `src/db/client.ts`:
    - `createDbClient(env?: { TURSO_DATABASE_URL?: string; TURSO_AUTH_TOKEN?: string }): Client`
    - `initSchema(db: Client): Promise<void>`
    - `getInvitationBundleBySlug(db: Client, slug: string, includeDraft?: boolean): Promise<InvitationBundle | null>`
    - `getInvitationBundleById(db: Client, id: string): Promise<InvitationBundle | null>`
  - `src/db/seed.ts`:
    - `seedDemoData(db: Client): Promise<{ userId: string; invitationId: string; slug: string }>`

- [ ] **Step 1: Create `package.json`, `tsconfig.json`, `vite.config.ts`, and `wrangler.toml`, then install dependencies**

Create `package.json` with scripts (`dev`, `build`, `test`, `db:seed`, `deploy`) and dependencies (`hono`, `@libsql/client`, `react`, `react-dom`) plus devDependencies (`typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/react`, `@types/react`, `@types/react-dom`, `wrangler`). Run `npm install`.

- [ ] **Step 2: Write the failing Turso DB schema & seed test in `tests/db.test.ts`**

```typescript
import { describe, it, expect } from "vitest";
import { createDbClient, initSchema, getInvitationBundleBySlug } from "../src/db/client";
import { seedDemoData } from "../src/db/seed";

describe("Turso DB schema and demo seed", () => {
  it("initializes all 9 tables and seeds the raka-nadya demo invitation", async () => {
    const db = createDbClient({ TURSO_DATABASE_URL: "file::memory:" });
    await initSchema(db);
    const seeded = await seedDemoData(db);
    expect(seeded.slug).toBe("raka-nadya");

    const bundle = await getInvitationBundleBySlug(db, "raka-nadya");
    expect(bundle).not.toBeNull();
    expect(bundle!.invitation.groom_nickname).toBe("Raka");
    expect(bundle!.invitation.bride_nickname).toBe("Nadya");
    expect(bundle!.invitation.venue_bg).toBe("venue_pendopo_courtyard");
    expect(bundle!.events.length).toBeGreaterThanOrEqual(2);
    expect(bundle!.love_stories.length).toBeGreaterThanOrEqual(3);
    expect(bundle!.gift_accounts.length).toBeGreaterThanOrEqual(1);
    expect(bundle!.rsvps.length).toBeGreaterThanOrEqual(2);
  });
});
```

- [ ] **Step 3: Run `npx vitest run tests/db.test.ts` to verify it fails**

Run: `npx vitest run tests/db.test.ts`
Expected: FAIL with module resolution error for `../src/db/client`.

- [ ] **Step 4: Implement `src/types.ts`, `src/db/schema.sql`, `src/db/client.ts`, and `src/db/seed.ts`**

Implement the exact 9-table SQLite/libSQL schema from Spec Section 5.2 in `src/db/schema.sql`, execute statements in `initSchema(db)`, implement `getInvitationBundleBySlug` & `getInvitationBundleById` in `src/db/client.ts`, and populate the `raka-nadya` demo invitation in `src/db/seed.ts`.

- [ ] **Step 5: Run `npx vitest run tests/db.test.ts` to verify it passes**

Run: `npx vitest run tests/db.test.ts`
Expected: PASS (1 test passed).

- [ ] **Step 6: Commit Task 1**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts wrangler.toml src/types.ts src/db/ tests/db.test.ts
git commit -m "feat(db): inisialisasi project React + Hono dengan skema Turso DB dan seed demo"
```

---

### Task 2: Auth, Slug Validation, Preset Normalization, & Hono REST API (`/api/*`)

**Files:**
- Create: `src/server/slug.ts`
- Create: `src/server/auth.ts`
- Create: `src/server/api.ts`
- Test: `tests/api.test.ts`

**Interfaces:**
- Consumes: `createDbClient`, `initSchema`, `getInvitationBundleBySlug`, `getInvitationBundleById` from `src/db/client.ts`; types from `src/types.ts`.
- Produces:
  - `src/server/slug.ts`:
    - `RESERVED_SLUGS: ReadonlySet<string>`
    - `normalizeSlug(raw: string): string`
    - `validateSlug(slug: string): { valid: boolean; error?: string }`
    - `sanitizePresets(input: Partial<InvitationRecord>): Pick<InvitationRecord, 'venue_bg' | 'attire_style' | 'companion_pet' | 'music_theme'>`
  - `src/server/auth.ts`:
    - `hashPassword(password: string): Promise<string>`
    - `verifyPassword(password: string, stored: string): Promise<boolean>`
    - `createSession(db: Client, userId: string): Promise<string>`
    - `getUserBySessionToken(db: Client, token: string): Promise<UserRecord | null>`
  - `src/server/api.ts`:
    - `createApiApp(db: Client): Hono`

- [ ] **Step 1: Write failing API & security tests in `tests/api.test.ts` covering all 5 Review Focus cases**

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { createDbClient, initSchema } from "../src/db/client";
import { seedDemoData } from "../src/db/seed";
import { createApiApp } from "../src/server/api";

describe("Hono API & Review Focus security checks", () => {
  let app: ReturnType<typeof createApiApp>;

  beforeEach(async () => {
    const db = createDbClient({ TURSO_DATABASE_URL: "file::memory:" });
    await initSchema(db);
    await seedDemoData(db);
    app = createApiApp(db);
  });

  it("rejects reserved or invalid slugs (400) and duplicate slugs (409)", async () => {
    const reg = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@test.id", password: "password123", name: "User A" }),
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get("set-cookie")!;

    const resReserved = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ slug: "dashboard", groom_name: "A", groom_nickname: "A", bride_name: "B", bride_nickname: "B", wedding_date: "2026-12-01" }),
    });
    expect(resReserved.status).toBe(400);

    const resDup = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ slug: "raka-nadya", groom_name: "A", groom_nickname: "A", bride_name: "B", bride_nickname: "B", wedding_date: "2026-12-01" }),
    });
    expect(resDup.status).toBe(409);
  });

  it("normalizes unknown asset presets to safe defaults and blocks cross-user edits (403) and unauthenticated draft access (404)", async () => {
    const regA = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@test.id", password: "password123", name: "User A" }),
    });
    const cookieA = regA.headers.get("set-cookie")!;

    const createRes = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        slug: "bima-citra",
        groom_name: "Bima",
        groom_nickname: "Bima",
        bride_name: "Citra",
        bride_nickname: "Citra",
        wedding_date: "2026-12-12",
        venue_bg: "unknown_hacked_bg",
        attire_style: "invalid_style",
        companion_pet: "pikachu_copyright",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.invitation.venue_bg).toBe("venue_pendopo_courtyard");
    expect(created.invitation.attire_style).toBe("adat");
    expect(created.invitation.companion_pet).toBe("pet_bunny_ringbearer");

    // Draft is hidden from public (404), but visible to owner with ?preview=1 (200)
    const pubDraft = await app.request("/api/public/invitations/bima-citra");
    expect(pubDraft.status).toBe(404);
    const ownerPreview = await app.request("/api/public/invitations/bima-citra?preview=1", {
      headers: { Cookie: cookieA },
    });
    expect(ownerPreview.status).toBe(200);

    // User B cannot modify User A's invitation (403)
    const regB = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "b@test.id", password: "password123", name: "User B" }),
    });
    const cookieB = regB.headers.get("set-cookie")!;
    const hijack = await app.request(`/api/invitations/${created.invitation.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieB },
      body: JSON.stringify({ groom_nickname: "Hacked" }),
    });
    expect(hijack.status).toBe(403);
  });

  it("accepts public RSVP submissions on published invitations and sanitizes avatar_key", async () => {
    const rsvpRes = await app.request("/api/public/invitations/raka-nadya/rsvp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guest_name: "Budi <script>alert(1)</script>",
        attendance: "hadir",
        pax: 2,
        message: "Selamat berbahagia!",
        avatar_key: "non_existent_sprite",
      }),
    });
    expect(rsvpRes.status).toBe(201);
    const body = await rsvpRes.json();
    expect(body.rsvp.avatar_key).toBe("guest_man_batik");
    expect(body.rsvp.guest_name).not.toContain("<script>");
  });
});
```

- [ ] **Step 2: Run `npx vitest run tests/api.test.ts` to verify it fails**

Run: `npx vitest run tests/api.test.ts`
Expected: FAIL with module not found `../src/server/api`.

- [ ] **Step 3: Implement `src/server/slug.ts`, `src/server/auth.ts`, and `src/server/api.ts`**

Implement PBKDF2 SHA-256 Web Crypto password hashing and session cookie `momently_session` in `src/server/auth.ts`, slug validation and preset allowlist normalization in `src/server/slug.ts`, and all `/api/*` endpoints (including HTML tag stripping on text inputs, full bundle updates for events/love_stories/gallery_photos/gift_accounts/guests, publish toggle, and RSVP submission) in `src/server/api.ts`.

- [ ] **Step 4: Run `npx vitest run tests/api.test.ts` to verify it passes**

Run: `npx vitest run tests/api.test.ts`
Expected: PASS (3 tests passed).

- [ ] **Step 5: Commit Task 2**

```bash
git add src/server/ tests/api.test.ts
git commit -m "feat(api): implementasi auth, validasi slug, dan endpoint Hono dengan Turso DB"
```

---

### Task 3: 110-Asset Registry, Procedural Music-Box Synth, & 6-Chapter 2.5D RPG `<InvitationPlayer />`

**Files:**
- Create: `src/lib/assets.ts`
- Create: `src/lib/audio.ts`
- Create: `src/components/rpg/RpgDioramaCanvas.tsx`
- Create: `src/components/rpg/InvitationPlayer.tsx`
- Test: `tests/player.test.tsx`

**Interfaces:**
- Consumes: `InvitationBundle`, `RsvpItem`, `VenueBgKey`, `AttireStyle`, `CompanionPetKey`, `MusicTheme`, `GuestAvatarKey` from `src/types.ts`; `assets/catalog.json`.
- Produces:
  - `src/lib/assets.ts`:
    - `VENUE_OPTIONS: ReadonlyArray<{ key: VenueBgKey; label: string; desc: string }>`
    - `ATTIRE_OPTIONS: ReadonlyArray<{ key: AttireStyle; label: string }>`
    - `PET_OPTIONS: ReadonlyArray<{ key: CompanionPetKey; label: string }>`
    - `GUEST_AVATAR_OPTIONS: ReadonlyArray<{ key: GuestAvatarKey; label: string }>`
    - `getAssetMeta(name: string): { png: string; sheet: string; width: number; height: number; frames: number; scale: number }`
  - `src/lib/audio.ts`:
    - `class MusicBoxController` (`start(theme: MusicTheme, customUrl?: string | null): void`, `stop(): void`, `toggle(theme: MusicTheme, customUrl?: string | null): boolean`)
  - `src/components/rpg/InvitationPlayer.tsx`:
    - `InvitationPlayer({ bundle, guestName, onSubmitRsvp, compact }: InvitationPlayerProps): JSX.Element`

- [ ] **Step 1: Write failing component tests in `tests/player.test.tsx` verifying the 6-chapter Guided Story-Walk, 6-icon dock, cover unlock, RSVP submission, and chest open trigger**

```tsx
// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { InvitationPlayer } from "../src/components/rpg/InvitationPlayer";
import { DEMO_BUNDLE } from "../src/db/seed";

describe("InvitationPlayer 6-Chapter Guided Story-Walk", () => {
  it("renders Cover overlay with guest name, opens Chapter 1 on click, navigates via 6-icon dock, and opens gift chest on copy", async () => {
    const onRsvp = vi.fn().mockResolvedValue(undefined);
    render(<InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi & Keluarga" onSubmitRsvp={onRsvp} />);

    // Cover screen shows guest name & Buka Undangan button
    expect(screen.getByText(/Budi & Keluarga/i)).toBeTruthy();
    const openBtn = screen.getByRole("button", { name: /BUKA UNDANGAN/i });
    fireEvent.click(openBtn);

    // Chapter 1 (Mempelai) active
    expect(screen.getByText(/Raka Pratama/i)).toBeTruthy();
    expect(screen.getByText(/Nadya Kusuma/i)).toBeTruthy();

    // Jump to Chapter 2 (Acara) via Quick Icon Dock
    fireEvent.click(screen.getByRole("button", { name: /Acara/i }));
    expect(screen.getByText(/Buka Google Maps/i)).toBeTruthy();

    // Jump to Chapter 6 (Amplop) and trigger chest open by copying bank account
    fireEvent.click(screen.getByRole("button", { name: /Amplop/i }));
    const copyBtn = screen.getAllByRole("button", { name: /Salin Rekening/i })[0];
    fireEvent.click(copyBtn);
    expect(screen.getByText(/Tersalin!/i)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run `npx vitest run tests/player.test.tsx` to verify it fails**

Run: `npx vitest run tests/player.test.tsx`
Expected: FAIL with module not found `../src/components/rpg/InvitationPlayer`.

- [ ] **Step 3: Implement `src/lib/assets.ts`, `src/lib/audio.ts`, `src/components/rpg/RpgDioramaCanvas.tsx`, and `src/components/rpg/InvitationPlayer.tsx`**

Export `DEMO_BUNDLE` from `src/db/seed.ts` for zero-latency preview/tests; map all 110 HD assets from `assets/catalog.json` in `src/lib/assets.ts`; implement the `960×1280` (`240×320` logical world × `S=4`) 2.5D layered canvas renderer in `src/components/rpg/RpgDioramaCanvas.tsx` (rendering the chosen `venue_*` backdrop, tiles, chapter props, animated couple walk cycles, companion pet bounce, crew/musicians/guests NPCs, emote bubbles, falling petals/sparkles/confetti, and `frame_dialog` box); and implement the 6-chapter `<InvitationPlayer />` with synchronized bottom drawer and 6-icon dock.

- [ ] **Step 4: Run `npx vitest run tests/player.test.tsx` to verify it passes**

Run: `npx vitest run tests/player.test.tsx`
Expected: PASS (1 test passed).

- [ ] **Step 5: Commit Task 3**

```bash
git add src/db/seed.ts src/lib/ src/components/ tests/player.test.tsx
git commit -m "feat(rpg): bangun engine kanvas 2.5D HD pixel art dan InvitationPlayer 6 babak"
```

---

### Task 4: React Pages (Interactive Landing, Public Invitation, 4-Step Builder Dashboard), Worker Entry & Full Build Verification

**Files:**
- Create: `index.html`
- Create: `src/styles.css`
- Create: `src/pages/LandingPage.tsx`
- Create: `src/pages/PublicInvitationPage.tsx`
- Create: `src/pages/DashboardPage.tsx`
- Create: `src/App.tsx`
- Create: `src/main.tsx`
- Create: `src/worker.ts`
- Create: `README.md`
- Test: `tests/app.test.tsx`

**Interfaces:**
- Consumes: `<InvitationPlayer />` from `src/components/rpg/InvitationPlayer.tsx`; `VENUE_OPTIONS`, `ATTIRE_OPTIONS`, `PET_OPTIONS`, `GUEST_AVATAR_OPTIONS` from `src/lib/assets.ts`; `createApiApp` from `src/server/api.ts`; `createDbClient`, `initSchema` from `src/db/client.ts`; `seedDemoData`, `DEMO_BUNDLE` from `src/db/seed.ts`.
- Produces:
  - `src/App.tsx`: Host- and path-aware router (`resolveRoute(hostname, pathname)`).
  - `src/pages/LandingPage.tsx`: Marketing landing page with interactive live `<InvitationPlayer />` hero switcher (8 venues × 2 attire styles × 4 pets).
  - `src/pages/DashboardPage.tsx`: Auth screen + 4-Step Couple Builder with instant side-by-side `<InvitationPlayer />` live preview and WhatsApp guest link generator.
  - `src/pages/PublicInvitationPage.tsx`: Fetches `/api/public/invitations/:slug`, reads `?to=`, and renders fullscreen `<InvitationPlayer />`.
  - `src/worker.ts`: Cloudflare Worker entry point routing `/api/*` to Hono + Turso DB and static assets/SPA fallback for all hosts (`momently.web.id`, `app.momently.web.id`, `{slug}.momently.web.id`).

- [ ] **Step 1: Write failing routing & page integration tests in `tests/app.test.tsx`**

```tsx
// @vitest-environment jsdom
import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { resolveRoute } from "../src/App";
import { LandingPage } from "../src/pages/LandingPage";

describe("Host & Path Router and Interactive Landing Page", () => {
  it("routes momently.web.id to landing, app.momently.web.id to dashboard, and {slug}.momently.web.id or /u/:slug to invitation", () => {
    expect(resolveRoute("momently.web.id", "/")).toEqual({ page: "landing" });
    expect(resolveRoute("app.momently.web.id", "/")).toEqual({ page: "dashboard" });
    expect(resolveRoute("raka-nadya.momently.web.id", "/")).toEqual({ page: "invitation", slug: "raka-nadya" });
    expect(resolveRoute("localhost", "/u/bima-citra")).toEqual({ page: "invitation", slug: "bima-citra" });
    expect(resolveRoute("localhost", "/dashboard")).toEqual({ page: "dashboard" });
  });

  it("renders interactive RPG live preview switcher on LandingPage", () => {
    render(<LandingPage onNavigate={() => {}} />);
    expect(screen.getByText(/Undangan Pernikahan RPG 2.5D/i)).toBeTruthy();
    const adatBtn = screen.getByRole("button", { name: /Adat Jawa/i });
    fireEvent.click(adatBtn);
    expect(screen.getByText(/Raka & Nadya/i)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run `npx vitest run tests/app.test.tsx` to verify it fails**

Run: `npx vitest run tests/app.test.tsx`
Expected: FAIL with module not found `../src/App`.

- [ ] **Step 3: Implement `index.html`, `src/styles.css`, `src/pages/LandingPage.tsx`, `src/pages/PublicInvitationPage.tsx`, `src/pages/DashboardPage.tsx`, `src/App.tsx`, `src/main.tsx`, `src/worker.ts`, and `README.md`**

Implement the RPG Midnight Slate & Warm Parchment CSS theme in `src/styles.css`, the three pages, the host/path router in `src/App.tsx`, the Cloudflare Worker entry in `src/worker.ts` (which auto-initializes schema & demo seed on first request), and update `vite.config.ts` so `/assets/*` and `/api/*` work seamlessly in local dev and production build.

- [ ] **Step 4: Run full test suite and production build verification**

Run: `npx vitest run && npm run build`
Expected: All test suites PASS and `vite build` outputs clean production bundle to `dist/` with `/assets/*` accessible.

- [ ] **Step 5: Commit Task 4**

```bash
git add index.html src/ tests/app.test.tsx README.md vite.config.ts wrangler.toml
git commit -m "feat(app): selesaikan Landing Page interaktif, 4-Step Builder Dashboard, dan halaman undangan RPG"
```
