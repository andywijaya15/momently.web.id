import React, { useEffect, useRef } from "react";
import { getAssetMeta } from "../../lib/assets";
import type { InvitationBundle, VenueBgKey } from "../../types";

export interface RpgDioramaCanvasProps {
  bundle: InvitationBundle;
  chapter: number; // 0..6
  isChestOpen: boolean;
  guestName: string;
  mode?: "public" | "compact";
}

export function formatIndonesianDate(raw: string): string {
  const trimmed = String(raw || "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number.isNaN(date.getTime())) return trimmed;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export const CHAPTER_DIALOGS: Record<
  number,
  { speaker: string; text: (b: InvitationBundle, guest: string) => string }
> = {
  0: {
    speaker: "PENERIMA TAMU",
    text: (b, g) =>
      `Selamat datang ${g}! Ketuk Buka Undangan untuk memasuki dunia pernikahan ${b.invitation.groom_nickname} & ${b.invitation.bride_nickname}.`,
  },
  1: {
    speaker: "MC ACARA",
    text: (b) =>
      `Hadirin sekalian, mari sambut kedua mempelai: ${b.invitation.groom_nickname} & ${b.invitation.bride_nickname} di pelaminan!`,
  },
  2: {
    speaker: "KOORDINATOR ACARA",
    text: (b) =>
      `Rangkaian acara dilaksanakan pada ${formatIndonesianDate(b.invitation.wedding_date)}. Cek jadwal & lokasi Google Maps di panel detail!`,
  },
  3: {
    speaker: "MEMPELAI",
    text: () =>
      `Di pelataran ini, kami mengenang setiap langkah perjalanan cinta yang menyatukan hati kami berdua.`,
  },
  4: {
    speaker: "FOTOGRAFER & BARISTA",
    text: () =>
      `Silakan nikmati hidangan hangat sambil melihat galeri foto momen bahagia kami!`,
  },
  5: {
    speaker: "MEJA BUKU TAMU",
    text: (_, g) =>
      `Halo ${g}, pilih karakter avatarmu dan tuliskan konfirmasi kehadiran serta doa restu ya!`,
  },
  6: {
    speaker: "ROYAL TREASURY",
    text: () =>
      `Terima kasih atas doa & tanda kasih Anda. Ketuk Salin Rekening untuk membuka Peti Hadiah!`,
  },
};

export function getChapterDialog(
  bundle: InvitationBundle,
  chapter: number,
  guestName: string
): { speaker: string; text: string } {
  const dlg = CHAPTER_DIALOGS[chapter] || CHAPTER_DIALOGS[1];
  return {
    speaker: dlg.speaker,
    text: dlg.text(bundle, guestName),
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)")?.matches);
}

/**
 * Interior floor band (in source PNG pixels of 960x800) used to extend the surface
 * smoothly below y=188 logical without repeating bottom frame borders.
 */
function getFloorExtensionBand(venue: VenueBgKey): { srcY: number; srcH: number } {
  // Always ends at y=720 (cutBottomSrcY) so the first flipped row meets y=720 seamlessly
  switch (venue) {
    case "venue_art_deco_ballroom":
      return { srcY: 468, srcH: 252 };
    case "venue_pendopo_courtyard":
      return { srcY: 440, srcH: 280 };
    case "venue_beach_ceremony":
      return { srcY: 460, srcH: 260 };
    default:
      return { srcY: 480, srcH: 240 };
  }
}

export type SceneSpriteLayer = "floor" | "actor" | "overlay";

export interface SceneSprite {
  name: string;
  x: number;
  y: number;
  frame?: number;
  flip?: boolean;
  layer: SceneSpriteLayer;
}

export interface BuildChapterSceneSpritesParams {
  mode: "public" | "compact";
  venueBg: VenueBgKey;
  attireStyle: "adat" | "modern";
  companionPet: string;
  musicTheme: string;
  chapter: number;
  coupleY: number;
  walkDir: "walk_down" | "walk_up";
  coupleFrame: number;
  petFrame: number;
  isChestOpen: boolean;
  rsvps: ReadonlyArray<{ avatar_key?: string | null }>;
  minLogicalX: number;
  maxLogicalX: number;
  maxLogicalY: number;
  tick: number;
  reduced: boolean;
}

/** Target logical Y for the couple in each chapter so props and compact dialog stay clear. */
export function getChapterCoupleTargetY(chapter: number): number {
  switch (chapter) {
    case 0:
      return 102;
    case 1:
      return 88;
    case 2:
    case 3:
      return 90;
    default:
      return 91;
  }
}

const RSVP_GUEST_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [56, 112],
  [78, 116],
  [60, 72],
  [150, 72],
  [176, 72],
  [200, 72],
];

/** Builds all diorama sprites for the active chapter sorted by floor -> feet Y -> overlay. */
export function buildChapterSceneSprites(
  params: BuildChapterSceneSpritesParams
): SceneSprite[] {
  const floors: SceneSprite[] = [];
  const actors: SceneSprite[] = [];
  const overlays: SceneSprite[] = [];

  const {
    mode,
    venueBg,
    attireStyle,
    companionPet,
    musicTheme,
    chapter,
    coupleY,
    walkDir,
    coupleFrame,
    petFrame,
    isChestOpen,
    rsvps,
    minLogicalX,
    maxLogicalX,
    maxLogicalY,
    tick,
    reduced,
  } = params;

  if (mode === "public" && venueBg === "venue_art_deco_ballroom") {
    for (let cy = 112; cy < maxLogicalY; cy += 16) {
      floors.push({ name: "tile_carpet_red", x: 112, y: cy, layer: "floor" });
    }
    actors.push(
      { name: "brass_floor_lantern", x: 4, y: 108, layer: "actor" },
      { name: "brass_floor_lantern", x: 224, y: 108, layer: "actor" }
    );
    if (minLogicalX < -46) {
      actors.push({ name: "orchid_planter", x: -46, y: 118, layer: "actor" });
    }
    if (maxLogicalX > 286) {
      actors.push({ name: "orchid_planter", x: 250, y: 118, layer: "actor" });
    }
  }

  if (chapter === 0 || chapter === 1) {
    actors.push(
      { name: "crew_emcee", x: 28, y: 104, layer: "actor" },
      { name: "rose_pillar", x: 54, y: 102, layer: "actor" },
      { name: "guest_grandma_kebaya", x: 76, y: 78, layer: "actor" },
      { name: "guest_grandpa_peci", x: 152, y: 77, layer: "actor" },
      { name: "rose_pillar", x: 174, y: 102, layer: "actor" },
      { name: "crew_usher", x: 196, y: 108, layer: "actor" }
    );
  } else if (chapter === 2) {
    actors.push(
      { name: "wooden_aisle_bench", x: 30, y: 76, layer: "actor" },
      { name: "wooden_aisle_bench", x: 162, y: 76, layer: "actor" },
      { name: "seating_chart_easel", x: 26, y: 110, layer: "actor" },
      { name: "crew_coordinator_hijab", x: 60, y: 110, layer: "actor" },
      {
        name: musicTheme === "gamelan" ? "gamelan_gong" : "vintage_gramophone",
        x: 154,
        y: 108,
        layer: "actor",
      },
      {
        name: musicTheme === "gamelan" ? "musician_angklung" : "musician_violin",
        x: 196,
        y: 110,
        layer: "actor",
      }
    );
  } else if (chapter === 3) {
    actors.push(
      { name: "rattan_lounge_chair", x: 24, y: 102, layer: "actor" },
      { name: "vintage_gramophone", x: 62, y: 107, layer: "actor" },
      { name: "crew_singer_kebaya", x: 154, y: 105, layer: "actor" },
      { name: "orchid_planter", x: 182, y: 112, layer: "actor" }
    );
  } else if (chapter === 4) {
    actors.push(
      { name: "crew_chef", x: 22, y: 106, layer: "actor" },
      { name: "cake_3tier", x: 48, y: 108, layer: "actor" },
      { name: "crew_photographer", x: 78, y: 104, layer: "actor" },
      { name: "crew_videographer", x: 150, y: 74, layer: "actor" },
      { name: "tea_cart", x: 154, y: 114, layer: "actor" },
      { name: "crew_barista", x: 198, y: 110, layer: "actor" }
    );
  } else if (chapter === 5 || chapter === 6) {
    actors.push(
      { name: "crew_usher", x: 24, y: 72, layer: "actor" },
      { name: "guestbook_desk", x: 22, y: 112, layer: "actor" },
      { name: "angpao_box", x: 158, y: 116, layer: "actor" },
      {
        name: isChestOpen ? "gift_chest_open" : "gift_chest_closed",
        x: 190,
        y: 110,
        layer: "actor",
      }
    );
    if (isChestOpen) {
      overlays.push(
        { name: "fx_sparkle", x: 198, y: 100, layer: "overlay" },
        { name: "fx_confetti", x: 188, y: 96, layer: "overlay" }
      );
    }
    rsvps.slice(0, RSVP_GUEST_SLOTS.length).forEach((r, idx) => {
      const [gx, gy] = RSVP_GUEST_SLOTS[idx];
      actors.push({
        name: r.avatar_key || "guest_man_batik",
        x: gx,
        y: gy,
        layer: "actor",
      });
      const bob = reduced ? 0 : Math.sin(tick / 12 + idx) * 1.5;
      overlays.push({
        name: idx % 2 === 0 ? "emote_heart" : "emote_smile",
        x: gx + 2,
        y: gy - 16 + bob,
        layer: "overlay",
      });
    });
  }

  actors.push(
    {
      name: `groom_${attireStyle}_${walkDir}`,
      x: 100,
      y: coupleY,
      frame: coupleFrame,
      layer: "actor",
    },
    {
      name: `bride_${attireStyle}_${walkDir}`,
      x: 122,
      y: coupleY,
      frame: coupleFrame,
      layer: "actor",
    },
    {
      name: companionPet || "pet_bunny_ringbearer",
      x: 111,
      y: coupleY + 36,
      frame: petFrame,
      layer: "actor",
    }
  );

  overlays.push({
    name: "emote_heart",
    x: 112,
    y: coupleY - 19 + (reduced ? 0 : Math.sin(tick / 10) * 1.5),
    layer: "overlay",
  });

  const feetY = (sprite: SceneSprite) => {
    const meta = getAssetMeta(sprite.name);
    return sprite.y + meta.height / meta.scale;
  };
  actors.sort((a, b) => feetY(a) - feetY(b));

  return [...floors, ...actors, ...overlays];
}

export const RpgDioramaCanvas: React.FC<RpgDioramaCanvasProps> = ({
  bundle,
  chapter,
  isChestOpen,
  guestName,
  mode = "compact",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const sizeRef = useRef<{ cssW: number; cssH: number; dpr: number }>({
    cssW: 960,
    cssH: 800,
    dpr: 1,
  });
  const animStateRef = useRef({
    tick: 0,
    coupleY: 110,
    cameraXRatio: 0.66,
    petals: Array.from({ length: 16 }, (_, i) => ({
      x: (i * 37) % 240,
      y: (i * 31) % 160,
      v: 0.2 + (i % 4) * 0.08,
      p: i,
    })),
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const S = 4; // 960x800 framebuffer for 240x200 logical world
    const reduced = prefersReducedMotion();
    let animId = 0;
    let disposed = false;
    const state = animStateRef.current;

    const syncCanvasDimensions = () => {
      if (mode === "compact") {
        if (canvas.width !== 960 || canvas.height !== 800) {
          canvas.width = 960;
          canvas.height = 800;
        }
        sizeRef.current = { cssW: 960, cssH: 800, dpr: 1 };
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(240, Math.round(rect.width || canvas.clientWidth || window.innerWidth || 960));
      const cssH = Math.max(240, Math.round(rect.height || canvas.clientHeight || window.innerHeight || 800));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      sizeRef.current = { cssW, cssH, dpr };
    };

    const scheduleSingleDraw = () => {
      if (disposed || animId) return;
      animId = requestAnimationFrame(() => {
        animId = 0;
        if (!disposed) drawScene();
      });
    };

    function ensureImg(name: string): HTMLImageElement | null {
      const meta = getAssetMeta(name);
      const cached = imagesRef.current.get(meta.sheet);
      if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
      if (typeof Image === "undefined") return null;
      const im = new Image();
      im.onload = () => {
        if (reduced && !disposed) scheduleSingleDraw();
      };
      im.src = meta.sheet;
      imagesRef.current.set(meta.sheet, im);
      return null;
    }

    const drawScene = () => {
      if (!ctx || disposed) return;
      syncCanvasDimensions();
      const { cssW, cssH, dpr } = sizeRef.current;

      // Compute uniform world->device scale and origin
      let scalePxPerLogical = S;
      let originDevX = 0;
      let originDevY = 0;
      let minLogicalX = 0;
      let maxLogicalX = 240;
      let minLogicalY = 0;
      let maxLogicalY = 200;

      if (mode === "public") {
        const isPortrait = cssW < cssH;
        const targetXRatio = !isPortrait && chapter === 0 ? 0.66 : 0.5;
        if (reduced) {
          state.cameraXRatio = targetXRatio;
        } else {
          state.cameraXRatio += (targetXRatio - state.cameraXRatio) * 0.16;
        }

        const visibleLogicalW = isPortrait ? (cssW < 520 ? 160 : 196) : 216;
        const portraitHeightDivisor = chapter === 0 ? 340 : 278;
        const uniformCssScale = isPortrait
          ? Math.max(cssW / visibleLogicalW, cssH / portraitHeightDivisor)
          : Math.max(cssH / 192, cssW / 420);
        scalePxPerLogical = uniformCssScale * dpr;

        const devW = cssW * dpr;
        const devH = cssH * dpr;
        originDevX = devW * state.cameraXRatio - 120 * scalePxPerLogical;

        if (isPortrait) {
          if (chapter === 0) {
            originDevY = 0;
          } else {
            // Position couple center (y=108 logical) around 42–46% of portrait height
            const desiredOriginCssY = cssH * 0.43 - 108 * uniformCssScale;
            const clampedCssY = Math.max(
              -12 * uniformCssScale,
              Math.min(cssH * 0.045, desiredOriginCssY)
            );
            originDevY = clampedCssY * dpr;
          }
        } else {
          originDevY = Math.max(-8 * scalePxPerLogical, (devH - 196 * scalePxPerLogical) * 0.15);
        }

        minLogicalX = -originDevX / scalePxPerLogical;
        maxLogicalX = (devW - originDevX) / scalePxPerLogical;
        minLogicalY = -originDevY / scalePxPerLogical;
        maxLogicalY = (devH - originDevY) / scalePxPerLogical;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      const spr = (
        name: string,
        X: number,
        Y: number,
        frameIdx = 0,
        flip = false
      ) => {
        if (!ctx) return;
        const meta = getAssetMeta(name);
        const im = ensureImg(name);
        if (!im || !im.naturalWidth) return;
        const f = frameIdx % Math.max(1, meta.frames);
        const w = meta.width / meta.scale;
        const h = meta.height / meta.scale;
        const dx = Math.round(originDevX + X * scalePxPerLogical);
        const dy = Math.round(originDevY + Y * scalePxPerLogical);
        const dw = Math.round(w * scalePxPerLogical);
        const dh = Math.round(h * scalePxPerLogical);

        ctx.save();
        if (flip) {
          ctx.translate(dx + dw, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(im, f * meta.width, 0, meta.width, meta.height, 0, 0, dw, dh);
        } else {
          ctx.drawImage(im, f * meta.width, 0, meta.width, meta.height, dx, dy, dw, dh);
        }
        ctx.restore();
      };

      const inv = bundle.invitation;
      const style = inv.attire_style === "modern" ? "modern" : "adat";
      const bgImg = ensureImg(inv.venue_bg);

      if (mode === "compact") {
        // 100% uncut 960x800 diorama for compact editor preview
        spr(inv.venue_bg, 0, 0);
      } else if (bgImg && bgImg.naturalWidth) {
        // Public mode: seamless side wings & downward floor extension with uniform scale
        const cutBottomSrcY = 720; // 180 logical, safely above bottom frame border
        const cutBottomLogY = cutBottomSrcY / 4;
        const insetSrcX = 8; // skip 2px outer border so wings join without a dark seam
        const insetLogX = insetSrcX / 4;
        const innerSrcW = bgImg.naturalWidth - insetSrcX * 2;
        const innerLogW = innerSrcW / 4;
        const mainH = Math.round(cutBottomLogY * scalePxPerLogical);
        const mainW = Math.round(innerLogW * scalePxPerLogical);
        const mainX = Math.round(originDevX + insetLogX * scalePxPerLogical);
        const mainY = Math.round(originDevY);

        // Center venue up to interior floor edge
        ctx.drawImage(
          bgImg,
          insetSrcX,
          0,
          innerSrcW,
          cutBottomSrcY,
          mainX,
          mainY,
          mainW,
          mainH
        );

        // Mirror-extend interior side strips outward when viewport is wider than center
        const wingSrcW = 216; // 54 logical units
        const wingLogW = wingSrcW / 4;
        const wingPixW = Math.round(wingLogW * scalePxPerLogical);

        let lx = insetLogX;
        let leftIter = 0;
        while (lx > minLogicalX) {
          const drawX = Math.round(originDevX + (lx - wingLogW) * scalePxPerLogical);
          ctx.save();
          if (leftIter % 2 === 0) {
            ctx.translate(drawX + wingPixW, mainY);
            ctx.scale(-1, 1);
            ctx.drawImage(bgImg, insetSrcX, 0, wingSrcW, cutBottomSrcY, 0, 0, wingPixW + 1, mainH);
          } else {
            ctx.drawImage(bgImg, insetSrcX, 0, wingSrcW, cutBottomSrcY, drawX, mainY, wingPixW + 1, mainH);
          }
          ctx.restore();
          lx -= wingLogW;
          leftIter++;
        }

        let rx = 240 - insetLogX;
        let rightIter = 0;
        while (rx < maxLogicalX) {
          const drawX = Math.round(originDevX + rx * scalePxPerLogical);
          ctx.save();
          if (rightIter % 2 === 0) {
            ctx.translate(drawX + wingPixW, mainY);
            ctx.scale(-1, 1);
            ctx.drawImage(
              bgImg,
              bgImg.naturalWidth - insetSrcX - wingSrcW,
              0,
              wingSrcW,
              cutBottomSrcY,
              0,
              0,
              wingPixW + 1,
              mainH
            );
          } else {
            ctx.drawImage(
              bgImg,
              bgImg.naturalWidth - insetSrcX - wingSrcW,
              0,
              wingSrcW,
              cutBottomSrcY,
              drawX,
              mainY,
              wingPixW + 1,
              mainH
            );
          }
          ctx.restore();
          rx += wingLogW;
          rightIter++;
        }

        // Extend surface downward below cutBottomLogY across full horizontal span
        if (maxLogicalY > cutBottomLogY) {
          const band = getFloorExtensionBand(inv.venue_bg);
          const bandLogH = band.srcH / 4;
          const bandPixH = Math.max(16, Math.round(bandLogH * scalePxPerLogical));
          const tileLogW = 120;
          const tilePixW = Math.round(tileLogW * scalePxPerLogical);
          const spanStartLogX = Math.floor(minLogicalX / tileLogW) * tileLogW;
          const spanEndLogX = Math.ceil(maxLogicalX / tileLogW) * tileLogW;

          let fy = cutBottomLogY;
          let rowIdx = 0;
          while (fy < maxLogicalY) {
            const drawY = Math.round(originDevY + fy * scalePxPerLogical);
            const flipY = rowIdx % 2 === 0;
            for (let tx = spanStartLogX; tx < spanEndLogX; tx += tileLogW) {
              const drawX = Math.round(originDevX + tx * scalePxPerLogical);
              const flipX = Math.abs(Math.round(tx / tileLogW)) % 2 === 1;
              ctx.save();
              ctx.translate(
                flipX ? drawX + tilePixW : drawX,
                flipY ? drawY + bandPixH : drawY
              );
              ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
              ctx.drawImage(
                bgImg,
                240,
                band.srcY,
                480,
                band.srcH,
                0,
                0,
                tilePixW + 1,
                bandPixH + 1
              );
              ctx.restore();
            }
            fy += bandLogH;
            rowIdx++;
          }
        }

        // Seamless mirrored top canopy/sky fill across active width when originDevY > 0
        if (minLogicalY < 0 && originDevY > 0) {
          const topStripSrcH = 48;
          const topStripPixH = Math.ceil(originDevY) + 2;
          const drawMirroredTop = (x: number, w: number, sx: number, sw: number, flipX: boolean) => {
            ctx.save();
            ctx.translate(flipX ? x + w : x, Math.ceil(originDevY) + 1);
            ctx.scale(flipX ? -1 : 1, -1);
            ctx.drawImage(bgImg, sx, 0, sw, topStripSrcH, 0, 0, w, topStripPixH);
            ctx.restore();
          };
          drawMirroredTop(mainX, mainW, insetSrcX, innerSrcW, false);
          let tlx = insetLogX;
          let tLeft = 0;
          while (tlx > minLogicalX) {
            const dx = Math.round(originDevX + (tlx - wingLogW) * scalePxPerLogical);
            drawMirroredTop(dx, wingPixW + 1, insetSrcX, wingSrcW, tLeft % 2 === 0);
            tlx -= wingLogW;
            tLeft++;
          }
          let trx = 240 - insetLogX;
          let tRight = 0;
          while (trx < maxLogicalX) {
            const dx = Math.round(originDevX + trx * scalePxPerLogical);
            drawMirroredTop(
              dx,
              wingPixW + 1,
              bgImg.naturalWidth - insetSrcX - wingSrcW,
              wingSrcW,
              tRight % 2 === 0
            );
            trx += wingLogW;
            tRight++;
          }
        }

        // Ballroom curated aisle carpet & wing lanterns/planters
        if (inv.venue_bg === "venue_art_deco_ballroom") {
          for (let cy = 112; cy < maxLogicalY; cy += 16) {
            spr("tile_carpet_red", 112, cy);
          }
          spr("brass_floor_lantern", 12, 108);
          spr("brass_floor_lantern", 216, 108);
          spr("orchid_planter", 24, 124);
          spr("orchid_planter", 180, 124);
          if (minLogicalX < -24) {
            spr("brass_floor_lantern", -32, 118);
            spr("brass_floor_lantern", 260, 118);
          }
        }
      }

      if (!reduced) {
        state.tick++;
      }
      const tick = reduced ? 0 : state.tick;

      // Chapter-Specific Characters & Courtyard Props
      const walkFrame = reduced ? 0 : Math.floor(tick / 9);
      const petFrame = reduced ? 0 : Math.floor(tick / 14);
      const targetY =
        chapter === 0
          ? 110
          : chapter === 1
          ? 92
          : chapter === 2
          ? 94
          : chapter === 3
          ? 96
          : chapter === 4
          ? 98
          : 98;
      if (reduced) {
        state.coupleY = targetY;
      } else {
        const dy = targetY - state.coupleY;
        state.coupleY += dy * 0.08;
      }
      const coupleY = state.coupleY;
      const isMoving = !reduced && Math.abs(targetY - state.coupleY) > 1.2;
      const walkDir = isMoving && targetY - state.coupleY < 0 ? "walk_up" : "walk_down";
      const cFrame = isMoving ? walkFrame : 0;

      if (chapter === 0 || chapter === 1) {
        spr("guest_grandma_kebaya", 72, 74);
        spr("guest_grandpa_peci", 152, 72);
        spr("rose_pillar", 62, 98);
        spr("rose_pillar", 166, 98);
        spr("crew_emcee", 40, 96);
        spr("crew_usher", 182, 108);
      } else if (chapter === 2) {
        spr("wooden_aisle_bench", 38, 86);
        spr("wooden_aisle_bench", 158, 86);
        spr("seating_chart_easel", 42, 114);
        spr("crew_coordinator_hijab", 58, 110);
        spr(
          inv.music_theme === "gamelan" ? "gamelan_gong" : "vintage_gramophone",
          160,
          106
        );
        spr(
          inv.music_theme === "gamelan" ? "musician_angklung" : "musician_violin",
          182,
          110
        );
      } else if (chapter === 3) {
        spr("rattan_lounge_chair", 42, 98);
        spr("vintage_gramophone", 64, 112);
        spr("orchid_planter", 168, 114);
        spr("crew_singer_kebaya", 166, 94);
      } else if (chapter === 4) {
        spr("cake_3tier", 44, 92);
        spr("crew_chef", 30, 106);
        spr("crew_photographer", 74, 104);
        spr("crew_videographer", 150, 104);
        spr("tea_cart", 172, 114);
        spr("crew_barista", 188, 98);
      } else if (chapter === 5 || chapter === 6) {
        spr("guestbook_desk", 34, 104);
        spr("crew_usher", 42, 84);
        spr("angpao_box", 156, 116);
        spr(isChestOpen ? "gift_chest_open" : "gift_chest_closed", 178, 112);
        if (isChestOpen) {
          spr("fx_sparkle", 184, 100);
          spr("fx_confetti", 174, 96);
        }
        const rsvpList = bundle.rsvps.slice(0, 6);
        const slots = [
          [60, 116],
          [80, 122],
          [140, 122],
          [66, 94],
          [148, 94],
          [160, 116],
        ];
        rsvpList.forEach((r, idx) => {
          const [gx, gy] = slots[idx % slots.length];
          spr(r.avatar_key || "guest_man_batik", gx, gy);
          const bob = reduced ? 0 : Math.sin(tick / 12 + idx) * 1.5;
          spr(idx % 2 === 0 ? "emote_heart" : "emote_smile", gx + 2, gy - 14 + bob);
        });
      }

      // Groom, Bride & Companion Pet centered at x=101..137
      spr(`groom_${style}_${walkDir}`, 101, coupleY, cFrame);
      spr(`bride_${style}_${walkDir}`, 121, coupleY, cFrame);
      spr(inv.companion_pet || "pet_bunny_ringbearer", 111, coupleY + 26, petFrame);
      spr(
        "emote_heart",
        113,
        coupleY - 14 + (reduced ? 0 : Math.sin(tick / 10) * 1.5)
      );

      // Falling Rose Petals & Sparkles across active world height
      const petalLimitY = mode === "public" ? Math.max(180, maxLogicalY) : 152;
      const petalSpanW = Math.max(240, maxLogicalX - minLogicalX);
      state.petals.forEach((p, idx) => {
        if (!reduced) {
          p.y += p.v;
          p.p += 0.04;
          if (p.y > petalLimitY) {
            p.y = minLogicalY - 8;
            p.x = minLogicalX + ((idx * 47 + tick) % petalSpanW);
          }
        }
        const px = mode === "public"
          ? minLogicalX + (((p.x - minLogicalX) % petalSpanW + petalSpanW) % petalSpanW)
          : p.x;
        spr(
          p.p % 6 < 3 ? "fx_petal" : "fx_heart",
          px + (reduced ? 0 : Math.sin(p.p) * 4),
          p.y
        );
      });

      // Only draw canvas narrator dialog in compact preview mode; public mode renders HTML dialog
      if (mode === "compact") {
        const dlg = getChapterDialog(bundle, chapter, guestName);
        const dlgImg = ensureImg("frame_dialog");
        if (dlgImg && dlgImg.naturalWidth) {
          const capSrc = 64;
          const capDst = 16 * S;
          const midSrc = dlgImg.naturalWidth - capSrc * 2;
          const midDst = (220 - 32) * S;
          const hSrc = dlgImg.naturalHeight;
          const hDst = 44 * S;
          ctx.drawImage(dlgImg, 0, 0, capSrc, hSrc, 10 * S, 150 * S, capDst, hDst);
          ctx.drawImage(dlgImg, capSrc, 0, midSrc, hSrc, 26 * S, 150 * S, midDst, hDst);
          ctx.drawImage(
            dlgImg,
            dlgImg.naturalWidth - capSrc,
            0,
            capSrc,
            hSrc,
            214 * S,
            150 * S,
            capDst,
            hDst
          );
        } else {
          spr("frame_dialog", 52, 150);
        }
        ctx.save();
        ctx.font = `${5.8 * S}px "Press Start 2P", monospace`;
        ctx.fillStyle = "#7a1f2b";
        ctx.fillText(dlg.speaker, 22 * S, 162 * S);
        ctx.font = `600 ${6.8 * S}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = "#2d2016";
        const words = dlg.text.split(/\s+/);
        const lines: string[] = [];
        let cur = "";
        for (const w of words) {
          const next = cur ? `${cur} ${w}` : w;
          if (next.length > 50 && lines.length < 2) {
            lines.push(cur);
            cur = w;
          } else {
            cur = next;
          }
        }
        if (cur) lines.push(cur);
        lines.slice(0, 2).forEach((ln, idx) => {
          ctx?.fillText(ln, 22 * S, (173 + idx * 9) * S);
        });
        ctx.restore();

        if (!reduced && tick % 30 < 18) {
          spr("arrow_next", 212, 180);
        }
      }
    };

    const runLoop = () => {
      if (disposed) return;
      drawScene();
      if (!reduced) {
        animId = requestAnimationFrame(runLoop);
      }
    };

    let ro: ResizeObserver | null = null;
    if (mode === "public" && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        if (reduced) {
          scheduleSingleDraw();
        }
      });
      ro.observe(canvas);
    }

    runLoop();

    return () => {
      disposed = true;
      if (animId) cancelAnimationFrame(animId);
      ro?.disconnect();
    };
  }, [bundle, chapter, isChestOpen, guestName, mode]);

  return (
    <canvas
      ref={canvasRef}
      width={960}
      height={800}
      className="rpg-diorama-canvas"
      aria-label="2.5D RPG Wedding Diorama"
    />
  );
};
