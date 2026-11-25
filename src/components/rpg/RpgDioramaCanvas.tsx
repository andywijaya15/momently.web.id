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
    coupleY: 144,
    petals: Array.from({ length: 16 }, (_, i) => ({
      x: (i * 37) % 240,
      y: (i * 41) % 220,
      v: 0.22 + (i % 4) * 0.08,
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
    const S = 4; // 960x1040 framebuffer for 240x260 vertical logical world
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
      ctx.clearRect(0, 0, 960, 1040);

      const inv = bundle.invitation;
      const style = inv.attire_style === "modern" ? "modern" : "adat";

      // 1. Full-Bleed Vertical 960x1040 (240x260 logical) HD Venue Background
      spr(inv.venue_bg, 0, 0);

      // 2. Chapter-Specific Characters & Courtyard Props in the vertical courtyard (y=80..186)
      const walkFrame = Math.floor(tick / 9);
      const petFrame = Math.floor(tick / 14);
      const targetY =
        chapter === 0
          ? 148
          : chapter === 1
          ? 84
          : chapter === 2
          ? 106
          : chapter === 3
          ? 118
          : chapter === 4
          ? 124
          : 122;
      const dy = targetY - state.coupleY;
      state.coupleY += dy * 0.08;
      const coupleY = state.coupleY;
      const isMoving = Math.abs(dy) > 1.2;
      const walkDir = isMoving && dy < 0 ? "walk_up" : "walk_down";
      const cFrame = isMoving ? walkFrame : 0;

      if (chapter === 0 || chapter === 1) {
        // Chapter 1: Parents flanking stage steps, Rose Pillars, MC & Usher in vertical courtyard
        spr("guest_grandma_kebaya", 72, 80);
        spr("guest_grandpa_peci", 152, 78);
        spr("rose_pillar", 64, 122);
        spr("rose_pillar", 164, 122);
        spr("crew_emcee", 42, 114);
        spr("crew_usher", 180, 148);
      } else if (chapter === 2) {
        // Chapter 2: Musicians, Benches & Coordinator along vertical courtyard flanks
        spr("wooden_aisle_bench", 38, 108);
        spr("wooden_aisle_bench", 158, 108);
        spr("seating_chart_easel", 42, 152);
        spr("crew_coordinator_hijab", 60, 148);
        spr(
          inv.music_theme === "gamelan" ? "gamelan_gong" : "vintage_gramophone",
          160,
          144
        );
        spr(
          inv.music_theme === "gamelan" ? "musician_angklung" : "musician_violin",
          182,
          148
        );
      } else if (chapter === 3) {
        // Chapter 3: Romantic Courtyard Lounge, Gramophone, Orchid Planters & Singer
        spr("rattan_lounge_chair", 42, 124);
        spr("vintage_gramophone", 64, 154);
        spr("orchid_planter", 168, 156);
        spr("crew_singer_kebaya", 166, 122);
      } else if (chapter === 4) {
        // Chapter 4: Prewedding Photographer, Videographer, 3-Tier Cake, Buffet & Barista
        spr("cake_3tier", 44, 116);
        spr("crew_chef", 32, 148);
        spr("crew_photographer", 74, 134);
        spr("crew_videographer", 150, 134);
        spr("tea_cart", 172, 152);
        spr("crew_barista", 188, 124);
      } else if (chapter === 5 || chapter === 6) {
        // Chapter 5 & 6: Guestbook Desk on left flank, Royal Gift Chest & Angpao Box on right flank, Guests in courtyard
        spr("guestbook_desk", 34, 126);
        spr("crew_usher", 42, 104);
        spr("batik_favor_table", 158, 116);
        spr("angpao_box", 156, 158);
        spr(
          isChestOpen ? "gift_chest_open" : "gift_chest_closed",
          178,
          154
        );
        if (isChestOpen) {
          spr("fx_sparkle", 184, 142);
          spr("fx_confetti", 174, 138);
        }
        const rsvpList = bundle.rsvps.slice(0, 6);
        const slots = [
          [56, 162],
          [80, 168],
          [140, 168],
          [66, 128],
          [144, 128],
          [108, 174],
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

      // 3. Draw Groom, Bride & Companion Pet in center of the vertical courtyard
      spr(`groom_${style}_${walkDir}`, 101, coupleY, cFrame);
      spr(`bride_${style}_${walkDir}`, 121, coupleY, cFrame);
      spr(
        inv.companion_pet || "pet_bunny_ringbearer",
        111,
        coupleY + 28,
        petFrame
      );
      spr(
        "emote_heart",
        113,
        coupleY - 14 + Math.sin(tick / 10) * 1.5
      );

      // 4. Falling Rose Petals & Sparkles across vertical courtyard
      state.petals.forEach((p) => {
        p.y += p.v;
        p.p += 0.04;
        if (p.y > 205) {
          p.y = -8;
          p.x = (p.x + 47) % 240;
        }
        spr(
          p.p % 6 < 3 ? "fx_petal" : "fx_heart",
          p.x + Math.sin(p.p) * 4,
          p.y
        );
      });

      // 5. RPG Dialog Frame at bottom of vertical canvas (3-slice crisp pixel corners at x=10, y=208, w=220, h=44)
      const dlg = CHAPTER_DIALOGS[chapter] || CHAPTER_DIALOGS[1];
      const dlgImg = ensureImg("frame_dialog");
      if (dlgImg && dlgImg.naturalWidth) {
        const capSrc = 64;
        const capDst = 16 * S;
        const midSrc = dlgImg.naturalWidth - capSrc * 2;
        const midDst = (220 - 32) * S;
        const hSrc = dlgImg.naturalHeight;
        const hDst = 44 * S;
        ctx.drawImage(dlgImg, 0, 0, capSrc, hSrc, 10 * S, 208 * S, capDst, hDst);
        ctx.drawImage(dlgImg, capSrc, 0, midSrc, hSrc, 26 * S, 208 * S, midDst, hDst);
        ctx.drawImage(
          dlgImg,
          dlgImg.naturalWidth - capSrc,
          0,
          capSrc,
          hSrc,
          214 * S,
          208 * S,
          capDst,
          hDst
        );
      } else {
        spr("frame_dialog", 52, 208);
      }
      ctx.save();
      ctx.font = `${5.8 * S}px "Press Start 2P", monospace`;
      ctx.fillStyle = "#7a1f2b";
      ctx.fillText(dlg.speaker, 22 * S, 220 * S);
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
        ctx?.fillText(ln, 22 * S, (231 + idx * 9) * S);
      });
      ctx.restore();

      if (tick % 30 < 18) {
        spr("arrow_next", 212, 238);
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
      height={1040}
      className="rpg-diorama-canvas"
      aria-label="2.5D RPG Wedding Diorama"
    />
  );
};
