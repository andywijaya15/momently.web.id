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
      `Rangkaian acara dilaksanakan pada ${b.invitation.wedding_date}. Cek jadwal & lokasi Google Maps di bawah ya!`,
  },
  3: {
    speaker: "MEMPELAI",
    text: () =>
      `Di pelataran ini, kami mengenang setiap langkah perjalanan cinta yang menyatukan hati kami berdua.`,
  },
  4: {
    speaker: "FOTOGRAFER & BARISTA",
    text: () =>
      `Silakan nikmati hidangan hangat sambil melihat galeri foto momen bahagia kami di bawah!`,
  },
  5: {
    speaker: "MEJA BUKU TAMU",
    text: (_, g) =>
      `Halo ${g}, pilih karakter avatarmu dan tuliskan konfirmasi kehadiran serta doa restu di bawah ya!`,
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
    coupleY: 96,
    petals: Array.from({ length: 14 }, (_, i) => ({
      x: (i * 37) % 240,
      y: (i * 29) % 140,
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
    const S = 4; // 960x680 framebuffer for 240x170 logical world (240x160 pure venue + dialog apron)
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
      ctx.fillStyle = "#121521";
      ctx.fillRect(0, 0, 960, 680);

      const inv = bundle.invitation;
      const style = inv.attire_style === "modern" ? "modern" : "adat";

      // 1. Pure Single-Piece HD Venue Background (240x160 logical -> 960x640 HD)
      // No artificial floor tile grid or overlapping buildings!
      spr(inv.venue_bg, 0, 0);

      // 2. Chapter-Specific Characters & Courtyard Props placed harmoniously on the venue's native courtyard (y=62..108)
      const walkFrame = Math.floor(tick / 9);
      const petFrame = Math.floor(tick / 14);
      const targetY =
        chapter === 0
          ? 88
          : chapter === 1
          ? 68
          : chapter === 2
          ? 76
          : chapter === 3
          ? 80
          : chapter === 4
          ? 82
          : 84;
      const dy = targetY - state.coupleY;
      state.coupleY += dy * 0.08;
      const coupleY = state.coupleY;
      const isMoving = Math.abs(dy) > 1.2;
      const walkDir = isMoving && dy < 0 ? "walk_up" : "walk_down";
      const cFrame = isMoving ? walkFrame : 0;

      if (chapter === 0 || chapter === 1) {
        // Chapter 1: Parents flanking the venue stage steps, MC & Usher in courtyard
        spr("guest_grandma_kebaya", 76, 66);
        spr("guest_grandpa_peci", 148, 64);
        spr("crew_emcee", 44, 86);
        spr("crew_usher", 180, 92);
      } else if (chapter === 2) {
        // Chapter 2: Musicians & Coordinator in the venue courtyard flanks
        spr("seating_chart_easel", 42, 92);
        spr("crew_coordinator_hijab", 58, 86);
        spr(
          inv.music_theme === "gamelan" ? "gamelan_gong" : "vintage_gramophone",
          162,
          82
        );
        spr(
          inv.music_theme === "gamelan" ? "musician_angklung" : "musician_violin",
          182,
          86
        );
      } else if (chapter === 3) {
        // Chapter 3: Romantic Courtyard Lounge & Singer
        spr("rattan_lounge_chair", 44, 88);
        spr("vintage_gramophone", 64, 92);
        spr("crew_singer_kebaya", 168, 86);
      } else if (chapter === 4) {
        // Chapter 4: Prewedding Photographer, Videographer, 3-Tier Cake & Barista on courtyard flanks
        spr("cake_3tier", 46, 78);
        spr("crew_chef", 32, 84);
        spr("crew_photographer", 74, 88);
        spr("crew_videographer", 150, 88);
        spr("tea_cart", 174, 92);
        spr("crew_barista", 190, 84);
      } else if (chapter === 5 || chapter === 6) {
        // Chapter 5 & 6: Guestbook Desk on left flank, Royal Gift Chest & Angpao Box on right flank, Guests in courtyard
        spr("guestbook_desk", 34, 88);
        spr("crew_usher", 42, 68);
        spr("angpao_box", 158, 96);
        spr(
          isChestOpen ? "gift_chest_open" : "gift_chest_closed",
          178,
          92
        );
        if (isChestOpen) {
          spr("fx_sparkle", 184, 80);
          spr("fx_confetti", 174, 76);
        }
        const rsvpList = bundle.rsvps.slice(0, 6);
        const slots = [
          [66, 94],
          [82, 100],
          [142, 100],
          [56, 74],
          [162, 72],
          [154, 94],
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

      // 3. Draw Groom, Bride & Companion Pet in center of the venue's native courtyard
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
        if (p.y > 125) {
          p.y = -8;
          p.x = (p.x + 47) % 240;
        }
        spr(
          p.p % 6 < 3 ? "fx_petal" : "fx_heart",
          p.x + Math.sin(p.p) * 4,
          p.y
        );
      });

      // 5. RPG Dialog Frame at bottom apron of canvas (3-slice crisp pixel corners at x=8, y=124, w=224, h=44)
      const dlg = CHAPTER_DIALOGS[chapter] || CHAPTER_DIALOGS[1];
      const dlgImg = ensureImg("frame_dialog");
      if (dlgImg && dlgImg.naturalWidth) {
        const capSrc = 64;
        const capDst = 16 * S;
        const midSrc = dlgImg.naturalWidth - capSrc * 2;
        const midDst = (224 - 32) * S;
        const hSrc = dlgImg.naturalHeight;
        const hDst = 44 * S;
        ctx.drawImage(dlgImg, 0, 0, capSrc, hSrc, 8 * S, 124 * S, capDst, hDst);
        ctx.drawImage(dlgImg, capSrc, 0, midSrc, hSrc, 24 * S, 124 * S, midDst, hDst);
        ctx.drawImage(
          dlgImg,
          dlgImg.naturalWidth - capSrc,
          0,
          capSrc,
          hSrc,
          216 * S,
          124 * S,
          capDst,
          hDst
        );
      } else {
        spr("frame_dialog", 52, 124);
      }
      ctx.save();
      ctx.font = `${5.8 * S}px "Press Start 2P", monospace`;
      ctx.fillStyle = "#7a1f2b";
      ctx.fillText(dlg.speaker, 20 * S, 136 * S);
      ctx.font = `600 ${6.8 * S}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = "#2d2016";
      const words = dlg.text(bundle, guestName).split(/\s+/);
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        const next = cur ? `${cur} ${w}` : w;
        if (next.length > 52 && lines.length < 2) {
          lines.push(cur);
          cur = w;
        } else {
          cur = next;
        }
      }
      if (cur) lines.push(cur);
      lines.slice(0, 2).forEach((ln, idx) => {
        ctx?.fillText(ln, 20 * S, (147 + idx * 9) * S);
      });
      ctx.restore();

      if (tick % 30 < 18) {
        spr("arrow_next", 214, 154);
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
      height={680}
      className="rpg-diorama-canvas"
      aria-label="2.5D RPG Wedding Diorama"
    />
  );
};
