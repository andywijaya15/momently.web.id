# Landing Page "Masuk Langsung ke Dunianya": Design

## Intent
The current landing page (`src/pages/LandingPage.tsx`) looks like a generic dark SaaS template: the pixel art, which is the main selling point, only appears as a small box on the right, the preview is clipped, and 14 equal-weight pills make the page noisy. The new landing should make visitors feel they are stepping into the wedding world from the first second, so they immediately see how Momently differs from regular invitations.

## Goals
- **Full-screen hero:** a full-bleed venue diorama with the couple and their pet animated on top, plus an RPG dialog box carrying the headline and 2 CTAs.
- **Scroll journey:** 3 scenes (Pendopo → Pantai → Art Deco Ballroom). The background switches as the visitor scrolls, and each scene has a dialog box with one selling point.
- **"Coba Sendiri" section:** the live `InvitationPlayer` with a picker of 8 venue thumbnail cards (replacing the text pills), plus a small toggle for attire & pet.
- **Closing CTA + footer.**
- Comfortable on 9:18–9:21 phones and on desktop.

## Non-goals
- No changes to the Dashboard, public invitation pages, API, or DB.
- No pricing page / multi-language for now.

## Anti-goals (fails even if it technically works)
- Blurry pixel art (must be `image-rendering: pixelated`).
- Heavy animation that makes the page janky on mid-range phones, or ignores `prefers-reduced-motion`.
- A clipped preview / horizontal scroll on mobile.

## Constraints
- React 19 + plain CSS (`src/styles.css`), **no new dependencies**.
- Use the existing assets via `getAssetMeta()` (`src/lib/assets.ts`); venue backgrounds are 960×800.
- Keep the existing color tokens (`--gold`, `--burgundy`, `--parchment`, fonts Press Start 2P / Cormorant / Plus Jakarta Sans).
- CTA routes stay the same: `/u/raka-nadya` (demo) and `/dashboard` (create).

## Approaches
1. **Masuk langsung ke dunianya (chosen):** full-screen diorama + scroll journey. Strongest "wow" factor and fits the product.
2. Pixel-art paper invitation: elegant and safe, but the pixel art becomes a minor accent again.
3. Theme gallery: practical but looks like a regular template store.

The user picked option 1.

## The decided how
- Scene background = CSS `background-image` of a venue PNG (`cover`, `center top`, pixelated). Characters are `<img>` sprites positioned absolutely, with a light CSS bob animation (no canvas loop on the landing page).
- The dialog box uses `frame_dialog.png` as a CSS `border-image` (crisp 9-slice). The text has a typewriter effect, shows instantly under reduced motion, and the full text is always available to screen readers.
- The active scene is detected via `IntersectionObserver`; when it is unavailable (old browsers/jsdom) it falls back to scene 0 without crashing.

## Left to the builder
Exact copy for each scene, sprite placement per scene, transition details.
