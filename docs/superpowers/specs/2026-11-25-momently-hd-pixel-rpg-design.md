# Momently — 2.5D HD Pixel-Art RPG Digital Wedding Invitation Design

**Date:** 2026-11-25
**Status:** Draft (Pending User Approval)
**Repository:** `/home/aoi2/DEV/project/undangan-digital` (`momently.web.id`)

---

## 1. Intent and Why

The previous version of Momently felt overly generic—a flat putty-beige corporate layout that looked like a standard SaaS form rather than a memorable celebration.

Momently is being rebuilt from scratch around a single, unmistakable identity: **an interactive 2.5D GBA/HD-Pixel RPG Digital Wedding Invitation**, powered by our **110-pack 100% original HD Pixel-Art Asset Library** (`assets/catalog.json`) and **Turso DB (libSQL)**.

When a guest opens `{slug}.momently.web.id?to=Nama+Tamu`, they step into a living pixel-art Indonesian/modern wedding diorama (complete with animated couple walk cycles in Modern Tuxedo/Gown or Javanese Adat Beskap/Kebaya-Siger, companion pets, janur kuning, pelaminan stage, gamelan/angklung/violin musicians, falling rose petals, and RPG dialog boxes)—while keeping every critical wedding detail (schedule, Google Maps, gallery, RSVP, and digital envelope) effortlessly accessible to older relatives with a single thumb scroll or tap.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **Guided Story-Walk + Quick Icon Bar Invitation Experience (Option 1):**
   - A `960×1280` (`240×320` logical world coordinates at `4×` scale with `2×` HD pixel density) 2.5D layered canvas stage paired with a synchronized **Bottom Wedding Detail Sheet** and a persistent **6-Icon Quick Navigation Dock**.
   - Guests can advance smoothly by scrolling, tapping `Lanjut ▶` (`arrow_next`), or tapping any of the 6 bottom menu icons (`icon_rings`, `icon_calendar`, `icon_story`, `icon_camera`, `icon_rsvp`, `icon_gift`).
2. **Turso DB Backend (`@libsql/client/web`):**
   - Replace Cloudflare D1 with Turso DB (`TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`), with local SQLite file fallback (`file:local.db`) for zero-config local development.
3. **4-Step Couple Builder Dashboard (`app.momently.web.id` / `/dashboard`):**
   - Let couples create, preview live on the RPG canvas, and publish an invitation in under 5 minutes without manual tile-painting:
     1. *World & Character Preset* (8 `venue_*` backgrounds, `modern` vs `adat` couple attire, 4 `pet_*` companions, music/entertainment theme).
     2. *Couple Profile & Events* (Groom & Bride details, parents, Instagram, multi-event Akad & Resepsi schedule, Google Maps URL, dress code, accessibility/shuttle/livestream info).
     3. *Love Story, Prewedding Gallery & Digital Envelope* (timeline milestones, photo URLs/uploads, bank accounts/QRIS, physical gift address).
     4. *Guest List & WhatsApp Share Generator* (`?to=Nama+Tamu` personalized links + RSVP moderation).
4. **Interactive Landing Page (`momently.web.id`):**
   - Lead immediately with a live, playable mini-invitation preview in the hero section where visitors can toggle between *Modern* and *Adat Jawa* and switch across the 8 venue backgrounds.

### Non-Goals
- **No user-owned custom domains** (only `{slug}.momently.web.id` in production and `/u/{slug}` path routing for local dev / direct links).
- **No manual tile-by-tile map editor** for end-users; scenes are composed automatically from the couple's chosen preset (`venue_*`, `attire_style`, `companion_pet`, `music_theme`).
- **No copyrighted franchise assets** (zero Pokémon/Nintendo sprites or names).

### Anti-Goals
- **Generic SaaS/corporate look:** The 2.5D pixel diorama must never be reduced to a tiny decorative badge on a plain text page.
- **Confusing older guests:** Guests must never be forced to solve a maze or hunt for buildings just to find the wedding address, time, or RSVP form.

---

## 3. Constraints

- **Database:** Turso DB (libSQL over HTTP/WebSockets via `@libsql/client/web`), using parameterized prepared statements for all queries.
- **Asset Library:** The 110 committed asset packs in `assets/` (`assets/catalog.json`, `scale: 4`: `backgrounds/`, `characters/`, `props/`, `tiles/`, `ui/`, `aseprite/`).
- **Host & Path Routing:**
  - `momently.web.id` / `www.momently.web.id` ➔ Marketing Landing Page with live demo.
  - `app.momently.web.id` (and `/dashboard/*`, `/auth/*`, `/api/*` in local dev) ➔ Auth, Couple Builder Dashboard, and API.
  - `{slug}.momently.web.id` (and `/u/{slug}` in local dev or direct path access) ➔ Public RPG Wedding Invitation.
- **Security:** Escape all user/guest text on render (XSS prevention), PBKDF2/Web Crypto password hashing, HTTP-only session cookies, and rate limiting on public RSVP submissions.

---

## 4. Approaches Considered

| Approach | Description | Trade-offs | Decision |
|---|---|---|---|
| **1. Guided Story-Walk + Quick Icon Bar** | Scrolling or tapping `Next ▶` moves the camera and walks the couple through 6 staged chapters in the 2.5D pixel venue while syncing the RPG dialog box and bottom detail card; a 6-icon dock allows instant jumping. | Gives the full charm of an indie RPG cutscene while remaining 100% intuitive for older relatives using one thumb. | **Chosen by user** |
| **2. Free-Roam Playable RPG** | Guests pick a guest avatar and manually walk around a tilemap with a virtual D-Pad to interact with buildings and NPCs. | Fun for gamers, but high friction for older guests who just want the event time and Google Maps link. | Rejected as primary flow |
| **3. 8-Venue Static Carousel Slides** | 6 static cards that swipe left/right like Instagram stories, each showing a different background. | Easy to build, but loses the continuous walking journey and living world feel. | Rejected |

---

## 5. Detailed Design

### 5.1 Public Invitation Flow: The 6-Chapter Guided Story-Walk

The invitation screen on mobile (`max-width: 480px` centered frame on desktop, full viewport on mobile) consists of three coordinated zones:
1. **Top HUD Bar:** Couple title, personalized guest badge (`👤 Tamu: {?to}`), and audio toggle (`icon_music` ON/OFF).
2. **2.5D HD Pixel Diorama Viewport (`960×1280` internal canvas, `240×320` logical coordinates):**
   - **Layer 1 — Venue Backdrop (`parallax 0.25x`):** Selected `venue_*` background (`venue_pendopo_courtyard`, `venue_beach_ceremony`, `venue_tea_garden`, `venue_moonlit_lake_dock`, `venue_orchid_glasshouse`, `venue_lantern_courtyard`, `venue_waterfall_garden`, or `venue_art_deco_ballroom`) + tiled floor extension (`tile_grass_*`, `tile_stone_path`, `tile_marble`, `tile_carpet_red`, or `tile_rose_aisle`).
   - **Layer 2 — Venue Stage & Props (`parallax 0.65x`):** `wedding_hall`, `pelaminan_stage`, `janur_kuning`, `rose_arch`, `floral_footbridge`, `wooden_aisle_bench`, `seating_chart_easel`, `cake_3tier`, `buffet_table`, `dining_table`, `tea_cart`, `photo_booth`, `guestbook_desk`, `angpao_box`, `gift_chest_closed`/`gift_chest_open`, `batik_favor_table`, `gamelan_gong`, `angklung_rack`, `vintage_gramophone`, `rattan_lounge_chair`, `woven_parasol`, `orchid_planter`, `brass_floor_lantern`, `string_light_lamp`, `rose_pillar`, `wedding_suitcases`.
   - **Layer 3 — Y-Sorted Characters & Companions (`parallax 1.0x`):**
     - Couple sprites (`groom_modern_walk_down/up` + `bride_modern_walk_down/up` OR `groom_adat_walk_down/up` + `bride_adat_walk_down/up`) that animate their 4-frame walk cycle during chapter transitions and idle at the chapter's focal point.
     - Chosen companion (`pet_bunny_ringbearer`, `pet_cat_flowercrown`, `pet_bird_loveletter`, or `pet_cloud_spirit`) playing its 2-frame bounce alongside the couple.
     - Contextual crew, musicians, and guests (`crew_usher`, `crew_emcee`, `crew_photographer`, `crew_videographer`, `crew_coordinator_hijab`, `crew_chef`, `crew_barista`, `crew_florist`, `crew_singer_kebaya`, `musician_angklung`, `musician_violin`, `guest_*`) with floating `emote_*` bubbles.
   - **Layer 4 — Particles & RPG Dialog Box (`parallax 1.2x` / HUD):**
     - Continuous gentle particle system (`fx_petal`, `fx_heart`, `fx_sparkle`, and burst `fx_confetti` on RSVP/Gift actions).
     - `frame_dialog` + `frame_nametag` + blinking `arrow_next` at the bottom of the canvas showing the active NPC/couple dialogue for the current chapter.
3. **Synchronized Bottom Detail Sheet + 6-Icon Dock:**
   - **6-Icon Dock:**
     1. `icon_rings` — **Mempelai** (Chapter 1)
     2. `icon_calendar` — **Acara & Lokasi** (Chapter 2)
     3. `icon_story` — **Kisah Cinta** (Chapter 3)
     4. `icon_camera` — **Galeri** (Chapter 4)
     5. `icon_rsvp` — **RSVP & Ucapan** (Chapter 5)
     6. `icon_gift` — **Amplop Digital** (Chapter 6)

#### Chapter-by-Chapter Breakdown

| Chapter | Canvas Camera & Sprites | RPG Dialog (`frame_dialog`) | Bottom Detail Sheet Content |
|---|---|---|---|
| **0. Cover Overlay** | Full canvas preview with falling `fx_petal` behind translucent dark-gold vignette | — | Couple names, wedding date, guest pass (`Kepada Yth: {?to}`), `icon_envelope`, and `button_normal` **"▶ BUKA UNDANGAN"** |
| **1. Mempelai (`icon_rings`)** | Camera pans from `janur_kuning` & `crew_usher` up the aisle to `pelaminan_stage` where Groom, Bride, parents (`guest_grandma_kebaya`, `guest_grandpa_peci`), and `pet_*` stand | `MC ACARA` (`crew_emcee`): *"Hadirin, mari sambut kedua mempelai di pelaminan!"* | Opening quote/prayer, Groom & Bride cards (pixel avatar + optional real photo, full name, parents' names, `@instagram` link) |
| **2. Acara & Maps (`icon_calendar`)** | Camera focuses on `wedding_hall` / ceremony stage, `gamelan_gong` / `musician_violin`, `wooden_aisle_bench`, and `seating_chart_easel` | `KOORDINATOR` (`crew_coordinator_hijab`): *"Catat jadwal & lokasi acaranya ya!"* | Live Countdown (Hari/Jam/Menit/Detik), multi-event cards (Akad & Resepsi date, time, venue, address), info badges (`icon_dress_code`, `icon_accessibility`, `icon_shuttle`, `icon_livestream`), **"🗺️ Buka Google Maps"** & **"📅 +Kalender"** buttons |
| **3. Kisah Cinta (`icon_story`)** | Couple walks across `floral_footbridge` with `pet_bird_loveletter`, `rattan_lounge_chair`, `woven_parasol`, and `vintage_gramophone` | `MEMPELAI`: *"Perjalanan yang membawa kami hingga ke hari bahagia ini..."* | Vertical timeline of Love Story entries (period/year, title, story text) |
| **4. Galeri & Jamuan (`icon_camera`)** | Camera pans to `photo_booth`, `crew_photographer`, `crew_videographer`, `cake_3tier`, `buffet_table`, `tea_cart`, and `crew_barista` | `FOTOGRAFER` (`crew_photographer`): *"Lihat momen-momen terbaik kedua mempelai di galeri!"* | Responsive photo gallery grid with tap-to-open fullscreen lightbox |
| **5. RSVP & Ucapan (`icon_rsvp`)** | Camera focuses on `guestbook_desk`, `crew_usher`, and gathering `guest_*` NPCs with floating `emote_heart` / `emote_smile` bubbles | `PENERIMA TAMU` (`crew_usher`): *"Silakan isi konfirmasi kehadiran & doa restu di buku tamu!"* | RSVP form (Guest name prefilled from `?to=`, attendance `Hadir`/`Tidak Hadir`/`Ragu`, pax count, guest avatar picker from `guest_*`, wish message) + live scrollable wish feed. Submitting bursts `fx_confetti` and spawns the guest's chosen `guest_*` sprite on screen! |
| **6. Amplop Digital (`icon_gift`)** | Camera focuses on `angpao_box`, `gift_chest_closed`, and `batik_favor_table` | `MEMPELAI`: *"Doa restu Anda adalah karunia terindah bagi kami."* | Bank / E-Wallet cards with one-tap **"📋 Salin Rekening"** (triggers `gift_chest_closed` ➔ `gift_chest_open` animation + `fx_sparkle`), QRIS modal image, and physical gift shipping address |

---

### 5.2 Turso DB Schema (`src/db/schema.sql`)

All IDs are UUID strings (`crypto.randomUUID()`), timestamps are ISO-8601 strings (`new Date().toISOString()`).

```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  venue_bg TEXT NOT NULL DEFAULT 'venue_pendopo_courtyard',
  attire_style TEXT NOT NULL DEFAULT 'adat' CHECK (attire_style IN ('modern', 'adat')),
  companion_pet TEXT NOT NULL DEFAULT 'pet_bunny_ringbearer',
  music_theme TEXT NOT NULL DEFAULT 'gamelan' CHECK (music_theme IN ('gamelan', 'romantis', 'custom')),
  music_url TEXT,
  groom_name TEXT NOT NULL,
  groom_nickname TEXT NOT NULL,
  groom_parents TEXT,
  groom_instagram TEXT,
  groom_photo_url TEXT,
  bride_name TEXT NOT NULL,
  bride_nickname TEXT NOT NULL,
  bride_parents TEXT,
  bride_instagram TEXT,
  bride_photo_url TEXT,
  wedding_date TEXT NOT NULL,
  opening_quote TEXT,
  dress_code TEXT,
  livestream_url TEXT,
  shuttle_info TEXT,
  wheelchair_accessible INTEGER NOT NULL DEFAULT 1,
  views_count INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invitations_user_id ON invitations(user_id);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT,
  venue_name TEXT NOT NULL,
  address TEXT,
  map_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_events_invitation_id ON events(invitation_id);

CREATE TABLE IF NOT EXISTS love_stories (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  title TEXT NOT NULL,
  story TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS gallery_photos (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS gift_accounts (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_holder TEXT NOT NULL,
  qris_url TEXT,
  shipping_address TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  group_name TEXT,
  guest_code TEXT,
  opened_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guests_invitation_id ON guests(invitation_id);

CREATE TABLE IF NOT EXISTS rsvps (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  attendance TEXT NOT NULL CHECK (attendance IN ('hadir', 'tidak_hadir', 'ragu')),
  pax INTEGER NOT NULL DEFAULT 1,
  message TEXT,
  avatar_key TEXT NOT NULL DEFAULT 'guest_man_batik',
  is_hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rsvps_invitation_id ON rsvps(invitation_id);
```

---

### 5.3 Technical Stack & Implementation Choices

The user specified **React**, **Turso DB**, the **110-pack HD Pixel-Art Asset Library**, and **Option 1 (Guided Story-Walk + Quick Icon Bar)**:

1. **Frontend Framework (User Choice):** **React + TypeScript (Vite SPA/SSR)** with clean modular `.tsx` components:
   - `<RpgDioramaCanvas />` (2.5D parallax canvas engine rendering the 110 HD assets, particles, and walk cycles)
   - `<RpgDialogBox />` & `<QuickIconDock />` (RPG HUD synchronized with chapter state)
   - `<InvitationPlayer />` (shared between the public invitation page, the landing page hero demo, and the live preview pane inside the 4-step Couple Builder Dashboard so edits reflect instantaneously at 0ms latency!)
2. **Backend API & Runtime (Builder's Call):** Lightweight **Hono TypeScript API (`/api/*`)** running alongside the React build (deployable to Cloudflare Workers/Pages for `momently.web.id` and `*.momently.web.id`, and runnable locally with Vite + Wrangler/Node).
3. **Static Asset Delivery (Builder's Call):** Serve `/assets/*` directly as static assets so the 110 PNG sprite sheets load with zero server CPU overhead and edge caching.
4. **Database Client (User Choice — Turso DB):** `@libsql/client/web` connecting to **Turso DB** (`TURSO_DATABASE_URL` with `TURSO_AUTH_TOKEN`), with automatic schema initialization and seed script (`npm run db:migrate` & `npm run db:seed` which seeds the demo invitation `raka-nadya`).
5. **Built-in Web Audio Synth BGM (Builder's Call):** Include two built-in procedural music-box melodies in the React audio hook (`gamelan` pentatonic Pelog melody and `romantis` warm music-box canon) so invitations have charming audio out-of-the-box even if the couple doesn't upload an MP3.
6. **Visual Theme for Landing Page & Dashboard (Builder's Call):** Deep midnight slate (`#121521`) with warm parchment cards (`#f9f3e3`), royal gold accents (`#f3c969`), and burgundy trim (`#7a1f2b`)—directly matching the pixel palette of `frame_dialog.png` and `button_normal.png`.
