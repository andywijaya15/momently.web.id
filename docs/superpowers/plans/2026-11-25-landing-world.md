# Landing "Masuk Langsung ke Dunianya" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the momently.web.id landing page with a full-screen pixel-art diorama, a 3-scene scroll journey, and a "Coba Sendiri" section with a venue thumbnail picker.

**Architecture:** Three small, focused landing components (`WorldScene`, `RpgDialogBox`, `useActiveScene`) in `src/components/landing/`, assembled by `LandingPage.tsx`. Pure CSS + `<img>` sprites, without a canvas loop; `InvitationPlayer` is reused only in the "Coba Sendiri" section.

**Tech Stack:** React 19, TypeScript, Vite, plain CSS, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-25-landing-world-design.md`

## Global Constraints
- No new dependencies.
- All pixel art uses `image-rendering: pixelated`.
- Respect `prefers-reduced-motion: reduce` (typewriter instant, bob animation off).
- CTA: `▶ Lihat Demo` → `onNavigate("/u/raka-nadya")`, `Buat Undangan` → `onNavigate("/dashboard")`.
- Assets only via `getAssetMeta(name)` from `src/lib/assets.ts`.
- No horizontal scroll at 360px width.

## Review Focus
1. Browsers/jsdom without `IntersectionObserver` → page still renders, scene 0 active (test in Task 1).
2. `prefers-reduced-motion` → full text appears immediately, no typewriter (test in Task 2).
3. Screen readers → full dialog text is always available even while the typewriter is running (test in Task 2).
4. Switching the venue in "Coba Sendiri" → the preview player follows the selected venue (test in Task 3).
5. 360px-wide phones → no horizontal scroll, CTA visible in the first viewport (visual check in Task 4).

---

### Task 1: `useActiveScene` + `WorldScene`

**Files:**
- Create: `src/components/landing/useActiveScene.ts`
- Create: `src/components/landing/WorldScene.tsx`
- Test: `tests/landing.test.tsx`

**Interfaces:**
- Produces: `useActiveScene(count: number): { activeIndex: number; registerScene: (index: number) => (el: HTMLElement | null) => void }`
- Produces: `WorldScene(props: { venue: VenueBgKey; attire: AttireStyle; pet: CompanionPetKey; active?: boolean; children?: React.ReactNode })` renders `<section className="world-scene" data-venue={venue}>` with background `getAssetMeta(venue).png`, the groom/bride `walk_down` sprites, the pet, then `children`.

- [ ] **Step 1: Write failing tests** in `tests/landing.test.tsx` (`// @vitest-environment jsdom`):
  - `WorldScene` with `venue="venue_beach_ceremony"` → `container.querySelector('.world-scene')` has `style.backgroundImage` containing `venue_beach_ceremony.png`, and renders 3 `img.world-sprite`.
  - A test component calling `useActiveScene(3)` while `window.IntersectionObserver` is `undefined` renders `activeIndex === 0` without throwing.
- [ ] **Step 2:** `npx vitest run tests/landing.test.tsx` → FAIL (module not found).
- [ ] **Step 3: Implement** both files. `useActiveScene` creates a single `IntersectionObserver` (threshold `0.55`) when `typeof IntersectionObserver !== "undefined"`, setting `activeIndex` from the `data-scene-index` of the most-visible entry, and disconnects on unmount.
- [ ] **Step 4:** `npx vitest run tests/landing.test.tsx` → PASS.
- [ ] **Step 5: Commit** `feat(landing): add WorldScene and useActiveScene`.

### Task 2: `RpgDialogBox`

**Files:**
- Create: `src/components/landing/RpgDialogBox.tsx`
- Test: `tests/landing.test.tsx`

**Interfaces:**
- Produces: `RpgDialogBox(props: { speaker: string; text: string; children?: React.ReactNode; speedMs?: number })`. Renders `<div className="rpg-dialog-box">` with the speaker, `<p aria-hidden="true" className="rpg-dialog-typed">` (typed text), `<span className="sr-only">{text}</span>`, then `children` (CTA buttons).

- [ ] **Step 1: Write failing tests:**
  - With `window.matchMedia` mocked to `matches: true` for `(prefers-reduced-motion: reduce)` → `.rpg-dialog-typed` has `textContent === text` right after render.
  - Without the reduced-motion mock (fake timers) → `.sr-only` contains the full text immediately, and `.rpg-dialog-typed` is shorter than `text` before the timers run.
- [ ] **Step 2:** run tests → FAIL.
- [ ] **Step 3: Implement.** Default `speedMs = 28`; interval adds 1 character at a time; cleared on unmount / when `text` changes; guard `typeof window.matchMedia === "function"`.
- [ ] **Step 4:** run tests → PASS.
- [ ] **Step 5: Commit** `feat(landing): add typewriter RpgDialogBox`.

### Task 3: Rewrite `LandingPage.tsx`

**Files:**
- Modify: `src/pages/LandingPage.tsx` (whole file)
- Modify: `tests/app.test.tsx` (landing test)

**Interfaces:**
- Consumes: `WorldScene`, `RpgDialogBox`, `useActiveScene` (Tasks 1–2), `InvitationPlayer`, `DEMO_BUNDLE`, `VENUE_OPTIONS`, `ATTIRE_OPTIONS`, `PET_OPTIONS`.
- `LandingPageProps` stays `{ onNavigate: (path: string) => void }`.

Page structure:
1. Floating HUD navbar (logo `icon_rings` + "MOMENTLY", button `Buat Undangan`).
2. Hero `WorldScene venue_pendopo_courtyard` (`min-height: 100dvh`) + `RpgDialogBox speaker="MOMENTLY"` text `"Undangan pernikahan yang bisa dijelajahi tamu. Ajak mereka masuk ke dunia pernikahanmu."` + buttons `▶ Lihat Demo` and `Buat Undangan`.
3. Journey: 3 `WorldScene` sections (`venue_pendopo_courtyard`, `venue_beach_ceremony`, `venue_art_deco_ballroom`), each with its own dialog box: 6-babak story walk; RSVP guests appear as characters; 8 venues + adat/modern attire + pet.
4. Section `#coba` "Coba Sendiri": a grid of 8 venue cards (thumbnail `background-image` + label, `aria-pressed`), attire & pet toggles, and on the right `<InvitationPlayer compact bundle={previewBundle} guestName="Budi & Partner" />`.
5. Closing CTA + footer `© Momently`.

- [ ] **Step 1: Update the landing test** in `tests/app.test.tsx`:
  - `getByRole("heading", { level: 1 })` contains `/bisa dijelajahi/i`.
  - Clicking `getByRole("button", { name: /Lihat Demo/i })` (the first one) → `onNavigate` called with `"/u/raka-nadya"`.
  - Clicking `getByRole("button", { name: /Tepi Pantai Tropis/i })` → it gets `aria-pressed="true"`, and the preview `.world-scene`/player shows the beach venue (assert `getAllByText(/Raka & Nadya/i).length > 0` and that button's `aria-pressed`).
- [ ] **Step 2:** `npx vitest run tests/app.test.tsx` → FAIL.
- [ ] **Step 3: Implement** the new `LandingPage.tsx` according to the structure above. `<h1>` holds the headline (visually inside the dialog box).
- [ ] **Step 4:** `npx vitest run` → all PASS.
- [ ] **Step 5: Commit** `feat(landing): rebuild landing as explorable pixel world`.

### Task 4: Styles, visual check, deploy

**Files:**
- Modify: `src/styles.css` (add a `/* LANDING WORLD */` block; remove `.hero-grid`/`.hero-title` if no longer used)

- [ ] **Step 1: Add CSS:** `.world-scene` (`position: relative; min-height: 100dvh; background-size: cover; background-position: center top; image-rendering: pixelated`), `.world-sprite` (absolute, `width` in `calc` based on the 4× scale, `@keyframes world-bob`), `.rpg-dialog-box` (`border: 24px solid transparent; border-image: url(/assets/ui/frame_dialog.png) 32 fill / 24px stretch; image-rendering: pixelated`), `.sr-only`, `.venue-card-grid` (2 columns on mobile, 4 at ≥ 920px), `@media (prefers-reduced-motion: reduce)` turning animations off.
- [ ] **Step 2:** `npx vitest run && npx tsc --noEmit && npm run build` → all pass.
- [ ] **Step 3: Visual check** via `browsermcp` on `npm run dev`: screenshots of the hero, journey scenes 2 & 3, and `#coba` on desktop; then `eval` `document.documentElement.scrollWidth <= window.innerWidth` with a 360px viewport (resize/emulate) → `true`, and the hero CTA is visible without scrolling.
- [ ] **Step 4: Commit** `style(landing): pixel world layout and dialog frame`, then `git push origin main && npm run deploy`, and check `https://momently.web.id` via `browsermcp`.
