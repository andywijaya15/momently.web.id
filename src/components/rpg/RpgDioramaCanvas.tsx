import React, { useEffect, useRef } from "react";
import { getAssetMeta } from "../../lib/assets";
import type { InvitationBundle } from "../../types";

export interface RpgDioramaCanvasProps {
  bundle: InvitationBundle;
  chapter: number; // 0..6
  isChestOpen: boolean;
  guestName: string;
}

const CHAPTER_DIALOGS: Record<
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
      `Rangkaian acara dilaksanakan pada ${b.invitation.wedding_date}. Cek jadwal & lokasi Google Maps di panel detail!`,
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

export const RpgDioramaCanvas: React.FC<RpgDioramaCanvasProps> = ({
  bundle,
  chapter,
  isChestOpen,
  guestName,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const animStateRef = useRef({
    tick: 0,
    coupleY: 112,
    petals: Array.from({ length: 14 }, (_, i) => ({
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

    ctx.imageSmoothingEnabled = false;
    const S = 4; // 960x800 framebuffer for 240x200 logical world (100% uncut Aseprite background)
    let animId = 0;
    const state = animStateRef.current;

    function ensureImg(name: string): HTMLImageElement | null {
      const meta = getAssetMeta(name);
      const cached = imagesRef.current.get(meta.sheet);
      if (cached) return cached.complete ? cached : null;
      if (typeof Image === "undefined") return null;
      const im = new Image();
      im.src = meta.sheet;
      imagesRef.current.set(meta.sheet, im);
      return null;
    }

    function spr(
      name: string,
      X: number,
      Y: number,
      frameIdx = 0,
      flip = false
    ) {
      if (!ctx) return;
      const meta = getAssetMeta(name);
      const im = ensureImg(name);
      if (!im || !im.naturalWidth) return;
      const f = frameIdx % Math.max(1, meta.frames);
      const w = meta.width / meta.scale;
      const h = meta.height / meta.scale;
      ctx.save();
      if (flip) {
        ctx.translate((X + w) * S, Y * S);
        ctx.scale(-1, 1);
        ctx.drawImage(
          im,
          f * meta.width,
          0,
          meta.width,
          meta.height,
          0,
          0,
          w * S,
          h * S
        );
      } else {
        ctx.drawImage(
          im,
          f * meta.width,
          0,
          meta.width,
          meta.height,
          Math.round(X * S),
          Math.round(Y * S),
          w * S,
          h * S
        );
      }
      ctx.restore();
    }

    const renderFrame = () => {
      if (!ctx) return;
      state.tick++;
      const tick = state.tick;
      ctx.clearRect(0, 0, 960, 800);

      const inv = bundle.invitation;
      const style = inv.attire_style === "modern" ? "modern" : "adat";

      // 1. 100% Pure Uncut 960x800 (240x200 logical) Aseprite HD Venue Background
      spr(inv.venue_bg, 0, 0);

      // 2. Chapter-Specific Characters & Courtyard Props in the uncut courtyard (y=72..136)
      const walkFrame = Math.floor(tick / 9);
      const petFrame = Math.floor(tick / 14);
      const targetY =
        chapter === 0
          ? 110
          : chapter === 1
          ? 76
          : chapter === 2
          ? 88
          : chapter === 3
          ? 94
          : chapter === 4
          ? 96
          : 96;
      const dy = targetY - state.coupleY;
      state.coupleY += dy * 0.08;
      const coupleY = state.coupleY;
      const isMoving = Math.abs(dy) > 1.2;
      const walkDir = isMoving && dy < 0 ? "walk_up" : "walk_down";
      const cFrame = isMoving ? walkFrame : 0;

      if (chapter === 0 || chapter === 1) {
        // Chapter 1: Parents flanking stage steps, Rose Pillars, MC & Usher
        spr("guest_grandma_kebaya", 72, 72);
        spr("guest_grandpa_peci", 152, 70);
        spr("rose_pillar", 62, 98);
        spr("rose_pillar", 166, 98);
        spr("crew_emcee", 40, 96);
        spr("crew_usher", 182, 108);
      } else if (chapter === 2) {
        // Chapter 2: Musicians, Benches & Coordinator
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
        // Chapter 3: Romantic Courtyard Lounge, Gramophone, Orchid Planter & Singer
        spr("rattan_lounge_chair", 42, 98);
        spr("vintage_gramophone", 64, 112);
        spr("orchid_planter", 168, 114);
        spr("crew_singer_kebaya", 166, 94);
      } else if (chapter === 4) {
        // Chapter 4: Prewedding Photographer, Videographer, 3-Tier Cake & Barista
        spr("cake_3tier", 44, 92);
        spr("crew_chef", 30, 106);
        spr("crew_photographer", 74, 104);
        spr("crew_videographer", 150, 104);
        spr("tea_cart", 172, 114);
        spr("crew_barista", 188, 98);
      } else if (chapter === 5 || chapter === 6) {
        // Chapter 5 & 6: Guestbook Desk, Royal Gift Chest, Angpao Box & RSVP Guests
        spr("guestbook_desk", 34, 104);
        spr("crew_usher", 42, 84);
        spr("angpao_box", 156, 116);
        spr(
          isChestOpen ? "gift_chest_open" : "gift_chest_closed",
          178,
          112
        );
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
          spr(
            idx % 2 === 0 ? "emote_heart" : "emote_smile",
            gx + 2,
            gy - 14 + Math.sin(tick / 12 + idx) * 1.5
          );
        });
      }

      // 3. Draw Groom, Bride & Companion Pet in center of the courtyard
      spr(`groom_${style}_${walkDir}`, 101, coupleY, cFrame);
      spr(`bride_${style}_${walkDir}`, 121, coupleY, cFrame);
      spr(
        inv.companion_pet || "pet_bunny_ringbearer",
        111,
        coupleY + 26,
        petFrame
      );
      spr(
        "emote_heart",
        113,
        coupleY - 14 + Math.sin(tick / 10) * 1.5
      );

      // 4. Falling Rose Petals & Sparkles
      state.petals.forEach((p) => {
        p.y += p.v;
        p.p += 0.04;
        if (p.y > 152) {
          p.y = -8;
          p.x = (p.x + 47) % 240;
        }
        spr(
          p.p % 6 < 3 ? "fx_petal" : "fx_heart",
          p.x + Math.sin(p.p) * 4,
          p.y
        );
      });

      // 5. RPG Dialog Frame at bottom of canvas (3-slice crisp pixel corners at x=10, y=150, w=220, h=44)
      const dlg = CHAPTER_DIALOGS[chapter] || CHAPTER_DIALOGS[1];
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
      const words = dlg.text(bundle, guestName).split(/\s+/);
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

      if (tick % 30 < 18) {
        spr("arrow_next", 212, 180);
      }

      animId = requestAnimationFrame(renderFrame);
    };

    renderFrame();
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [bundle, chapter, isChestOpen, guestName]);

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
