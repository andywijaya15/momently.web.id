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
      `Rangkaian acara dilaksanakan pada ${b.invitation.wedding_date}. Cek lokasi Google Maps di bawah ya!`,
  },
  3: {
    speaker: `${"MEMPELAI"}`,
    text: () =>
      `Di jembatan taman bunga ini, kami mengenang setiap langkah perjalanan cinta yang menyatukan kami.`,
  },
  4: {
    speaker: "FOTOGRAFER & BARISTA",
    text: () =>
      `Silakan nikmati hidangan teh hangat sambil melihat galeri foto prewedding di Photo Booth!`,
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
    coupleY: 180,
    petals: Array.from({ length: 18 }, (_, i) => ({
      x: (i * 37) % 240,
      y: (i * 53) % 320,
      v: 0.25 + (i % 4) * 0.1,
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
    const S = 4; // 960x1280 framebuffer for 240x320 logical world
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
      ctx.clearRect(0, 0, 960, 1280);

      const inv = bundle.invitation;
      const style = inv.attire_style === "modern" ? "modern" : "adat";
      const isIndoor =
        chapter === 1 ||
        chapter === 6 ||
        inv.venue_bg === "venue_art_deco_ballroom";

      // 1. Floor Tiles & Top Venue Backdrop (240x160 top panorama + tiled lower courtyard)
      const floorTile = isIndoor ? "tile_marble" : "tile_grass_a";
      for (let y = 144; y < 320; y += 16) {
        for (let x = 0; x < 240; x += 16) {
          const tileName =
            !isIndoor && (x + y) % 48 === 0 ? "tile_grass_flowers" : floorTile;
          spr(tileName, x, y);
        }
      }
      // Stone path & royal aisle runner down center
      for (let y = 128; y < 320; y += 16) {
        spr("tile_stone_path", 88, y);
        spr("tile_stone_path", 136, y);
        spr(isIndoor ? "tile_rose_aisle" : "tile_carpet_red", 104, y);
        spr(isIndoor ? "tile_rose_aisle" : "tile_carpet_red", 120, y);
      }

      // Draw Venue Background Banner at top (240x160 world coords)
      spr(inv.venue_bg, 0, 0);

      // 2. Chapter-Specific 2.5D Props & Characters
      const walkFrame = Math.floor(tick / 9);
      const petFrame = Math.floor(tick / 14);
      const targetY =
        chapter === 0
          ? 200
          : chapter === 1
          ? 86
          : chapter === 2
          ? 124
          : chapter === 3
          ? 142
          : chapter === 4
          ? 162
          : 174;
      const dy = targetY - state.coupleY;
      state.coupleY += dy * 0.08;
      const coupleY = state.coupleY;
      const isMoving = Math.abs(dy) > 1.5;
      const walkDir = isMoving && dy < 0 ? "walk_up" : "walk_down";
      const cFrame = isMoving ? walkFrame : 0;

      if (chapter === 1 || chapter === 0) {
        // Chapter 1: Pelaminan Stage, Janur Kuning, Parents & Usher
        spr("pelaminan_stage", 56, 18);
        spr("janur_kuning", 64, 118);
        spr("janur_kuning", 156, 118, 0, true);
        spr("rose_pillar", 76, 148);
        spr("rose_pillar", 152, 148);
        spr("guest_grandma_kebaya", 72, 74);
        spr("guest_grandpa_peci", 156, 72);
        spr("crew_emcee", 38, 128);
        spr("crew_usher", 184, 168);
      } else if (chapter === 2) {
        // Chapter 2: Wedding Hall, Gamelan/Violin, Seating Chart & Benches
        spr("wedding_hall", 52, 2);
        spr("janur_kuning", 68, 108);
        spr("janur_kuning", 154, 108, 0, true);
        spr("wooden_aisle_bench", 24, 160);
        spr("wooden_aisle_bench", 172, 160);
        spr("seating_chart_easel", 34, 206);
        spr(
          inv.music_theme === "gamelan" ? "gamelan_gong" : "vintage_gramophone",
          176,
          122
        );
        spr(
          inv.music_theme === "gamelan" ? "musician_angklung" : "musician_violin",
          184,
          168
        );
        spr("crew_coordinator_hijab", 52, 204);
      } else if (chapter === 3) {
        // Chapter 3: Love Story on the Floral Footbridge
        spr("floral_footbridge", 89, 134);
        spr("rose_arch", 105, 96);
        spr("rattan_lounge_chair", 26, 152);
        spr("woven_parasol", 182, 140);
        spr("vintage_gramophone", 34, 212);
        spr("orchid_planter", 178, 212);
        spr("crew_singer_kebaya", 162, 176);
      } else if (chapter === 4) {
        // Chapter 4: Prewedding Photo Booth, 3-Tier Cake, Barista & Buffet
        spr("photo_booth", 106, 98);
        spr("crew_photographer", 74, 124);
        spr("crew_videographer", 148, 124);
        spr("cake_3tier", 34, 138);
        spr("buffet_table", 18, 204);
        spr("crew_chef", 34, 174);
        spr("tea_cart", 174, 198);
        spr("crew_barista", 184, 168);
      } else if (chapter === 5 || chapter === 6) {
        // Chapter 5 & 6: Guestbook Desk, Royal Gift Chest, Angpao Box, Batik Favor Table & Guests
        spr("rose_arch", 105, 86);
        spr("guestbook_desk", 30, 146);
        spr("crew_usher", 38, 118);
        spr("batik_favor_table", 162, 146);
        spr("angpao_box", 156, 204);
        spr(
          isChestOpen ? "gift_chest_open" : "gift_chest_closed",
          184,
          196
        );
        if (isChestOpen) {
          spr("fx_sparkle", 190, 184);
          spr("fx_confetti", 180, 180);
        }
        // Render recent RSVP guest avatars gathered in the courtyard!
        const rsvpList = bundle.rsvps.slice(0, 6);
        const slots = [
          [42, 204],
          [72, 214],
          [148, 214],
          [60, 176],
          [156, 176],
          [88, 224],
        ];
        rsvpList.forEach((r, idx) => {
          const [gx, gy] = slots[idx % slots.length];
          spr(r.avatar_key || "guest_man_batik", gx, gy);
          spr(
            idx % 2 === 0 ? "emote_heart" : "emote_smile",
            gx + 2,
            gy - 16 + Math.sin(tick / 12 + idx) * 2
          );
        });
      }

      // 3. Draw Groom, Bride & Companion Pet
      spr(`groom_${style}_${walkDir}`, 101, coupleY, cFrame);
      spr(`bride_${style}_${walkDir}`, 121, coupleY, cFrame);
      spr(
        inv.companion_pet || "pet_bunny_ringbearer",
        111,
        coupleY + 34,
        petFrame
      );
      spr(
        "emote_heart",
        113,
        coupleY - 16 + Math.sin(tick / 10) * 2
      );

      // 4. Falling Rose Petals & Sparkles
      state.petals.forEach((p) => {
        p.y += p.v;
        p.p += 0.04;
        if (p.y > 265) {
          p.y = -8;
          p.x = (p.x + 47) % 240;
        }
        spr(
          p.p % 6 < 3 ? "fx_petal" : "fx_heart",
          p.x + Math.sin(p.p) * 5,
          p.y
        );
      });

      // 5. RPG Dialog Frame at bottom of canvas (3-slice crisp pixel corners at x=12, y=264, w=216, h=48)
      const dlg = CHAPTER_DIALOGS[chapter] || CHAPTER_DIALOGS[1];
      const dlgImg = ensureImg("frame_dialog");
      if (dlgImg && dlgImg.naturalWidth) {
        const capSrc = 64;
        const capDst = 16 * S;
        const midSrc = dlgImg.naturalWidth - capSrc * 2;
        const midDst = (216 - 32) * S;
        const hSrc = dlgImg.naturalHeight;
        const hDst = 48 * S;
        ctx.drawImage(dlgImg, 0, 0, capSrc, hSrc, 12 * S, 264 * S, capDst, hDst);
        ctx.drawImage(dlgImg, capSrc, 0, midSrc, hSrc, 28 * S, 264 * S, midDst, hDst);
        ctx.drawImage(
          dlgImg,
          dlgImg.naturalWidth - capSrc,
          0,
          capSrc,
          hSrc,
          212 * S,
          264 * S,
          capDst,
          hDst
        );
      } else {
        spr("frame_dialog", 52, 266);
      }
      ctx.save();
      ctx.font = `${6 * S}px "Press Start 2P", monospace`;
      ctx.fillStyle = "#7a1f2b";
      ctx.fillText(dlg.speaker, 24 * S, 277 * S);
      ctx.font = `600 ${7 * S}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = "#2d2016";
      const words = dlg.text(bundle, guestName).split(/\s+/);
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        const next = cur ? `${cur} ${w}` : w;
        if (next.length > 48 && lines.length < 2) {
          lines.push(cur);
          cur = w;
        } else {
          cur = next;
        }
      }
      if (cur) lines.push(cur);
      lines.slice(0, 3).forEach((ln, idx) => {
        ctx?.fillText(ln, 24 * S, (289 + idx * 9.5) * S);
      });
      ctx.restore();

      if (tick % 30 < 18) {
        spr("arrow_next", 210, 298);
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
      height={1280}
      className="rpg-diorama-canvas"
      aria-label="2.5D RPG Wedding Diorama"
    />
  );
};
