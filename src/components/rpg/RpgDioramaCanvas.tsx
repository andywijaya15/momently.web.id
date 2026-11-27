import React, { useEffect, useRef } from "react";
import { getAssetMeta, hasAsset } from "../../lib/assets";
import type { InvitationBundle, VenueBgKey } from "../../types";

export const QUEST_MAP_LOGICAL_W = 240;
export const QUEST_MAP_LOGICAL_H = 320;

export const QUEST_MAP_WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [120, 304],
  [120, 260],
  [121, 228],
  [147, 204],
  [160, 192],
  [162, 180],
  [152, 166],
  [135, 147],
  [108, 139],
  [86, 138],
  [84, 123],
  [102, 112],
  [118, 102],
  [120, 91],
];

export type QuestMapDestination = "pendopo" | "wishes" | "gift";

export const QUEST_MAP_PINS: Record<
  QuestMapDestination,
  readonly [number, number]
> = {
  pendopo: [120, 56],
  wishes: [48, 218],
  gift: [200, 218],
};

export const QUEST_MAP_BOUNDS = {
  minX: 28,
  maxX: 212,
  minY: 84,
  maxY: 308,
} as const;

export type WalkDirection = "walk_down" | "walk_up" | "walk_right" | "walk_left";

export type QuestZoneId = QuestMapDestination | "couple";

export interface QuestMapZone {
  id: QuestZoneId;
  chapter: number;
  label: string;
  actionLabel: string;
  x: number;
  y: number;
  radius: number;
}

export interface FreeRoamState {
  x: number;
  y: number;
  walkDir: WalkDirection;
  moving: boolean;
}

export function getActiveQuestZones(bundle: InvitationBundle): QuestMapZone[] {
  const zones: QuestMapZone[] = [];
  if (bundle.events.length > 0) {
    zones.push({
      id: "pendopo",
      chapter: 2,
      label: "AREA: PENDOPO AKAD",
      actionLabel: "Lihat Jadwal & Lokasi",
      x: 120,
      y: 94,
      radius: 34,
    });
  }
  zones.push({
    id: "couple",
    chapter: 1,
    label: "AREA: JEMBATAN BUNGA",
    actionLabel: "Profil Mempelai",
    x: 136,
    y: 152,
    radius: 28,
  });
  zones.push({
    id: "wishes",
    chapter: 5,
    label: "AREA: TAMAN DOA & RSVP",
    actionLabel: "Konfirmasi Hadir (RSVP)",
    x: 78,
    y: 222,
    radius: 42,
  });
  if (bundle.gift_accounts.length > 0) {
    zones.push({
      id: "gift",
      chapter: 6,
      label: "AREA: PETI TANDA KASIH",
      actionLabel: "Buka Amplop Digital",
      x: 168,
      y: 216,
      radius: 40,
    });
  }
  return zones;
}

export function stepFreeRoamPosition(
  current: { x: number; y: number; walkDir?: WalkDirection },
  input: { dx: number; dy: number },
  stepSize = 1.6
): FreeRoamState {
  if (input.dx === 0 && input.dy === 0) {
    return {
      x: current.x,
      y: current.y,
      walkDir: current.walkDir ?? "walk_down",
      moving: false,
    };
  }
  const len = Math.hypot(input.dx, input.dy);
  const ux = input.dx / len;
  const uy = input.dy / len;
  let nx = Math.max(QUEST_MAP_BOUNDS.minX, Math.min(QUEST_MAP_BOUNDS.maxX, current.x + ux * stepSize));
  let ny = Math.max(QUEST_MAP_BOUNDS.minY, Math.min(QUEST_MAP_BOUNDS.maxY, current.y + uy * stepSize));

  // Keep character out of river water (y 140..176) outside the floral footbridge (x 112..166)
  if (ny > 140 && ny < 176 && (nx < 112 || nx > 166)) {
    if (current.y >= 176) {
      ny = 176;
    } else if (current.y <= 140) {
      ny = 140;
    } else if (current.x >= 112 && current.x <= 166) {
      nx = Math.max(112, Math.min(166, nx));
    }
  }

  return {
    x: Math.round(nx * 100) / 100,
    y: Math.round(ny * 100) / 100,
    walkDir: pickWalkDirection(input.dx, input.dy),
    moving: true,
  };
}

export function findNearestQuestZone(
  pos: { x: number; y: number },
  zones: ReadonlyArray<QuestMapZone>
): QuestMapZone | null {
  let best: QuestMapZone | null = null;
  let bestDist = Infinity;
  for (const z of zones) {
    const dist = Math.hypot(pos.x - z.x, pos.y - z.y);
    if (dist <= z.radius && dist < bestDist) {
      best = z;
      bestDist = dist;
    }
  }
  return best;
}

export function pickWalkDirection(dx: number, dy: number): WalkDirection {
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? "walk_right" : "walk_left";
  }
  return dy < 0 ? "walk_up" : "walk_down";
}

export function resolveCoupleSprite(
  role: "groom" | "bride",
  attireStyle: "adat" | "modern",
  walkDir: WalkDirection,
  assetCheck: (name: string) => boolean = hasAsset
): { name: string; flip: boolean } {
  if (walkDir === "walk_right" || walkDir === "walk_left") {
    const sideName = `${role}_${attireStyle}_walk_right`;
    if (assetCheck(sideName)) {
      return { name: sideName, flip: walkDir === "walk_left" };
    }
    return { name: `${role}_${attireStyle}_walk_down`, flip: false };
  }
  return { name: `${role}_${attireStyle}_${walkDir}`, flip: false };
}

export interface RpgDioramaCanvasProps {
  bundle: InvitationBundle;
  chapter: number; // 0..6
  isChestOpen: boolean;
  guestName: string;
  mode?: "public" | "compact";
  sceneMode?: "map" | "venue";
  mapDestination?: QuestMapDestination;
  manualPos?: FreeRoamState | null;
  dpadVector?: { dx: number; dy: number };
  onManualPosChange?: (pos: FreeRoamState) => void;
  onProximityZoneChange?: (zone: QuestMapZone | null) => void;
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
    text: (b, g) => {
      const bride = b.invitation.bride_nickname.trim() || "Mempelai Wanita";
      const groom = b.invitation.groom_nickname.trim() || "Mempelai Pria";
      return `Selamat datang ${g}! Ketuk Buka Undangan untuk memasuki dunia pernikahan ${bride} & ${groom}.`;
    },
  },
  1: {
    speaker: "MC ACARA",
    text: (b) => {
      const bride = b.invitation.bride_nickname.trim() || "Mempelai Wanita";
      const groom = b.invitation.groom_nickname.trim() || "Mempelai Pria";
      return `Hadirin sekalian, mari sambut kedua mempelai: ${bride} & ${groom} di pelaminan!`;
    },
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
  coupleX?: number;
  coupleY: number;
  walkDir: WalkDirection;
  coupleFrame: number;
  petFrame: number;
  isChestOpen: boolean;
  rsvps: ReadonlyArray<{ avatar_key?: string | null; is_hidden?: number }>;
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
    coupleX = 111,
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
    rsvps
      .filter((r) => !r.is_hidden)
      .slice(0, RSVP_GUEST_SLOTS.length)
      .forEach((r, idx) => {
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

  const groomSpr = resolveCoupleSprite("groom", attireStyle, walkDir);
  const brideSpr = resolveCoupleSprite("bride", attireStyle, walkDir);

  actors.push(
    {
      name: groomSpr.name,
      flip: groomSpr.flip,
      x: coupleX - 11,
      y: coupleY,
      frame: coupleFrame,
      layer: "actor",
    },
    {
      name: brideSpr.name,
      flip: brideSpr.flip,
      x: coupleX + 11,
      y: coupleY,
      frame: coupleFrame,
      layer: "actor",
    },
    {
      name: companionPet || "pet_bunny_ringbearer",
      x: coupleX,
      y: coupleY + 36,
      frame: petFrame,
      layer: "actor",
    }
  );

  overlays.push({
    name: "emote_heart",
    x: coupleX + 1,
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

const QUEST_MAP_GUEST_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [24, 204],
  [48, 204],
  [72, 204],
  [26, 240],
  [50, 240],
  [74, 240],
];

function getQuestMapBranch(
  destination: QuestMapDestination
): ReadonlyArray<readonly [number, number]> {
  if (destination === "wishes") {
    return [QUEST_MAP_WAYPOINTS[2], [107, 228]];
  }
  if (destination === "gift") {
    return [QUEST_MAP_WAYPOINTS[2], QUEST_MAP_WAYPOINTS[3], [145, 214]];
  }
  return QUEST_MAP_WAYPOINTS.slice(2);
}

export function getQuestMapRoute(
  destination: QuestMapDestination
): ReadonlyArray<readonly [number, number]> {
  if (destination === "pendopo") return QUEST_MAP_WAYPOINTS;
  return [
    QUEST_MAP_WAYPOINTS[0],
    QUEST_MAP_WAYPOINTS[1],
    ...getQuestMapBranch(destination),
  ];
}

function buildQuestMapReroute(
  fromX: number,
  fromY: number,
  destination: QuestMapDestination
): ReadonlyArray<readonly [number, number]> {
  const pts: Array<readonly [number, number]> = [[fromX, fromY]];
  if (fromY < 204) {
    // Walk back down the northern winding path & bridge to the junction at [121, 228]
    const northBack = QUEST_MAP_WAYPOINTS.slice(3)
      .filter(([, py]) => py > fromY + 1)
      .reverse();
    pts.push(...northBack);
  }
  for (const node of getQuestMapBranch(destination)) {
    const prev = pts[pts.length - 1];
    if (Math.hypot(node[0] - prev[0], node[1] - prev[1]) > 1) {
      pts.push(node);
    }
  }
  return pts.length >= 2 ? pts : [pts[0], pts[0]];
}

export function samplePolylineAtDistance(
  points: ReadonlyArray<readonly [number, number]>,
  distance: number
): {
  x: number;
  y: number;
  dx: number;
  dy: number;
  arrived: boolean;
  totalLength: number;
} {
  if (points.length === 0) {
    return { x: 120, y: 91, dx: 0, dy: 1, arrived: true, totalLength: 0 };
  }
  if (points.length === 1) {
    return {
      x: points[0][0],
      y: points[0][1],
      dx: 0,
      dy: 1,
      arrived: true,
      totalLength: 0,
    };
  }

  let totalLength = 0;
  const segs: Array<{
    x0: number;
    y0: number;
    dx: number;
    dy: number;
    len: number;
  }> = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      segs.push({ x0, y0, dx, dy, len });
      totalLength += len;
    }
  }

  if (segs.length === 0) {
    const last = points[points.length - 1];
    return { x: last[0], y: last[1], dx: 0, dy: 1, arrived: true, totalLength: 0 };
  }

  if (!Number.isFinite(distance) || distance >= totalLength) {
    const lastPt = points[points.length - 1];
    const lastSeg = segs[segs.length - 1];
    return {
      x: lastPt[0],
      y: lastPt[1],
      dx: lastSeg.dx,
      dy: lastSeg.dy,
      arrived: true,
      totalLength,
    };
  }

  if (distance <= 0) {
    const firstSeg = segs[0];
    return {
      x: firstSeg.x0,
      y: firstSeg.y0,
      dx: firstSeg.dx,
      dy: firstSeg.dy,
      arrived: false,
      totalLength,
    };
  }

  let rem = distance;
  for (const seg of segs) {
    if (rem <= seg.len) {
      const t = rem / seg.len;
      return {
        x: seg.x0 + seg.dx * t,
        y: seg.y0 + seg.dy * t,
        dx: seg.dx,
        dy: seg.dy,
        arrived: false,
        totalLength,
      };
    }
    rem -= seg.len;
  }

  const lastPt = points[points.length - 1];
  const lastSeg = segs[segs.length - 1];
  return {
    x: lastPt[0],
    y: lastPt[1],
    dx: lastSeg.dx,
    dy: lastSeg.dy,
    arrived: true,
    totalLength,
  };
}

function placeActorByFeet(
  name: string,
  footX: number,
  footY: number,
  extra?: { frame?: number; flip?: boolean }
): SceneSprite {
  const meta = getAssetMeta(name);
  const w = meta.width / meta.scale;
  const h = meta.height / meta.scale;
  return {
    name,
    x: footX - w / 2,
    y: footY - h,
    layer: "actor",
    ...extra,
  };
}

export interface BuildQuestMapSceneSpritesParams {
  attireStyle: "adat" | "modern";
  companionPet: string;
  mapDestination: QuestMapDestination;
  waypoints?: ReadonlyArray<readonly [number, number]>;
  walkDistance: number;
  manualPos?: FreeRoamState | null;
  tick: number;
  reduced: boolean;
  isChestOpen: boolean;
  hasGiftAccounts: boolean;
  rsvps: ReadonlyArray<{ avatar_key?: string | null; is_hidden?: number }>;
}

/** Builds all Quest Map sprites (guests, gift chest, walking/arrived couple, pet, emotes) Y-sorted by feet. */
export function buildQuestMapSceneSprites(
  params: BuildQuestMapSceneSpritesParams
): SceneSprite[] {
  const {
    attireStyle,
    companionPet,
    mapDestination,
    waypoints,
    walkDistance,
    manualPos,
    tick,
    reduced,
    isChestOpen,
    hasGiftAccounts,
    rsvps,
  } = params;

  const actors: SceneSprite[] = [];
  const overlays: SceneSprite[] = [];

  const visibleRsvps = rsvps.filter((r) => !r.is_hidden);
  visibleRsvps.slice(0, QUEST_MAP_GUEST_SLOTS.length).forEach((r, idx) => {
    const [gx, gy] = QUEST_MAP_GUEST_SLOTS[idx];
    const guestSprite = placeActorByFeet(r.avatar_key || "guest_man_batik", gx, gy);
    actors.push(guestSprite);
    const bob = reduced ? 0 : Math.sin(tick / 12 + idx) * 1.5;
    const emoteMeta = getAssetMeta("emote_heart");
    const emoteW = emoteMeta.width / emoteMeta.scale;
    overlays.push({
      name: idx % 2 === 0 ? "emote_heart" : "emote_smile",
      x: gx - emoteW / 2,
      y: guestSprite.y - 18 + bob,
      layer: "overlay",
    });
  });

  if (hasGiftAccounts) {
    const chestFootX = QUEST_MAP_PINS.gift[0] + 4;
    const chestFootY = QUEST_MAP_PINS.gift[1] + 6;
    const chestSprite = placeActorByFeet(
      isChestOpen ? "gift_chest_open" : "gift_chest_closed",
      chestFootX,
      chestFootY
    );
    actors.push(chestSprite);
    if (isChestOpen) {
      overlays.push(
        { name: "fx_sparkle", x: chestFootX + 2, y: chestSprite.y - 8, layer: "overlay" },
        { name: "fx_confetti", x: chestFootX - 8, y: chestSprite.y - 12, layer: "overlay" }
      );
    }
  }

  let sampleX: number;
  let sampleY: number;
  let isWalking: boolean;
  let walkDir: WalkDirection;

  if (manualPos) {
    sampleX = manualPos.x;
    sampleY = manualPos.y;
    isWalking = manualPos.moving && !reduced;
    walkDir = isWalking ? manualPos.walkDir : "walk_down";
  } else {
    const route = waypoints ?? getQuestMapRoute(mapDestination);
    const sample = reduced
      ? samplePolylineAtDistance(route, Number.POSITIVE_INFINITY)
      : samplePolylineAtDistance(route, walkDistance);
    sampleX = sample.x;
    sampleY = sample.y;
    isWalking = !reduced && !sample.arrived;
    walkDir = isWalking ? pickWalkDirection(sample.dx, sample.dy) : "walk_down";
  }
  const coupleFrame = isWalking ? Math.floor(tick / 9) % 4 : 0;
  const petFrame = reduced ? 0 : Math.floor(tick / 14) % 2;

  const groomResolved = resolveCoupleSprite("groom", attireStyle, walkDir);
  const brideResolved = resolveCoupleSprite("bride", attireStyle, walkDir);

  const groomActor = placeActorByFeet(
    groomResolved.name,
    sampleX - 10,
    sampleY,
    { frame: coupleFrame, flip: groomResolved.flip }
  );
  const brideActor = placeActorByFeet(
    brideResolved.name,
    sampleX + 10,
    sampleY,
    { frame: coupleFrame, flip: brideResolved.flip }
  );

  const petFootX = sampleY > 294 ? sampleX + 32 : sampleX;
  const petFootY = sampleY > 294 ? sampleY : sampleY + 25;
  const petActor = placeActorByFeet(
    companionPet || "pet_bunny_ringbearer",
    petFootX,
    petFootY,
    { frame: petFrame }
  );

  actors.push(groomActor, brideActor, petActor);

  const heartMeta = getAssetMeta("emote_heart");
  const heartW = heartMeta.width / heartMeta.scale;
  overlays.push({
    name: "emote_heart",
    x: sampleX - heartW / 2,
    y: Math.min(groomActor.y, brideActor.y) - 19 + (reduced ? 0 : Math.sin(tick / 10) * 1.5),
    layer: "overlay",
  });

  const feetY = (sprite: SceneSprite) => {
    const meta = getAssetMeta(sprite.name);
    return sprite.y + meta.height / meta.scale;
  };
  actors.sort((a, b) => feetY(a) - feetY(b));

  return [...actors, ...overlays];
}

export const RpgDioramaCanvas: React.FC<RpgDioramaCanvasProps> = ({
  bundle,
  chapter,
  isChestOpen,
  guestName,
  mode = "compact",
  sceneMode = "venue",
  mapDestination = "pendopo",
  manualPos = null,
  dpadVector = { dx: 0, dy: 0 },
  onManualPosChange,
  onProximityZoneChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const redrawRef = useRef<(() => void) | null>(null);
  const manualPosRef = useRef<FreeRoamState | null>(manualPos);
  const dpadVectorRef = useRef<{ dx: number; dy: number }>(dpadVector);
  const onManualPosChangeRef = useRef(onManualPosChange);
  const onProximityZoneChangeRef = useRef(onProximityZoneChange);
  manualPosRef.current = manualPos;
  dpadVectorRef.current = dpadVector;
  onManualPosChangeRef.current = onManualPosChange;
  onProximityZoneChangeRef.current = onProximityZoneChange;

  const sizeRef = useRef<{ cssW: number; cssH: number; dpr: number }>({
    cssW: 960,
    cssH: 800,
    dpr: 1,
  });
  const animStateRef = useRef({
    tick: 0,
    coupleY: getChapterCoupleTargetY(0),
    cameraXRatio: 0.66,
    wasInMap: false,
    lastMapDest: "pendopo" as QuestMapDestination,
    lastZoneId: null as QuestZoneId | null,
    lastManualFoot: null as { x: number; y: number } | null,
    mapRoute: QUEST_MAP_WAYPOINTS as ReadonlyArray<readonly [number, number]>,
    mapDist: 0,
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
    const isMap = sceneMode === "map";
    const state = animStateRef.current;

    if (chapter === 0) {
      state.wasInMap = false;
      state.mapDist = 0;
    }

    let lastQmapKey = "";
    const setQmapOverlayVars = (
      qx: string,
      qy: string,
      qw: string,
      qh: string
    ) => {
      const nextKey = `${qx}|${qy}|${qw}|${qh}`;
      if (nextKey === lastQmapKey) return;
      lastQmapKey = nextKey;
      const targets = [
        canvas.parentElement,
        canvas.closest<HTMLElement>(".rpg-public-stage-shell"),
      ];
      for (const el of targets) {
        if (!el) continue;
        el.style.setProperty("--qmap-x", qx);
        el.style.setProperty("--qmap-y", qy);
        el.style.setProperty("--qmap-w", qw);
        el.style.setProperty("--qmap-h", qh);
      }
    };

    if (isMap && mode === "compact") {
      setQmapOverlayVars("0%", "0%", "100%", "100%");
    }

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const S = 4; // 960x800 (venue) or 960x1280 (map) framebuffer at 4x logical
    const reduced = prefersReducedMotion();
    let animId = 0;
    let disposed = false;

    const syncCanvasDimensions = () => {
      if (mode === "compact") {
        const compactW = 960;
        const compactH = isMap ? 1280 : 800;
        if (canvas.width !== compactW || canvas.height !== compactH) {
          canvas.width = compactW;
          canvas.height = compactH;
        }
        sizeRef.current = { cssW: compactW, cssH: compactH, dpr: 1 };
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
      let maxLogicalX = QUEST_MAP_LOGICAL_W;
      let minLogicalY = 0;
      let maxLogicalY = isMap ? QUEST_MAP_LOGICAL_H : 200;

      if (isMap) {
        if (mode === "compact") {
          setQmapOverlayVars("0%", "0%", "100%", "100%");
        } else {
          const isPortrait = cssW < cssH;
          const topSafe = cssH < 560 ? 74 : cssW <= 560 ? 112 : 102;
          const botSafe = cssH < 560 ? 118 : cssW <= 640 ? 204 : 138;
          const availH = Math.max(220, cssH - topSafe - botSafe);
          const uniformCssScale = isPortrait
            ? Math.min(cssW / 208, availH / QUEST_MAP_LOGICAL_H)
            : Math.min(cssW / QUEST_MAP_LOGICAL_W, availH / QUEST_MAP_LOGICAL_H);
          const mapCssW = QUEST_MAP_LOGICAL_W * uniformCssScale;
          const mapCssH = QUEST_MAP_LOGICAL_H * uniformCssScale;
          const originCssX = (cssW - mapCssW) / 2;
          const originCssY = topSafe + (availH - mapCssH) / 2;
          scalePxPerLogical = uniformCssScale * dpr;
          const devW = cssW * dpr;
          const devH = cssH * dpr;
          originDevX = originCssX * dpr;
          originDevY = originCssY * dpr;
          minLogicalX = -originDevX / scalePxPerLogical;
          maxLogicalX = (devW - originDevX) / scalePxPerLogical;
          minLogicalY = -originDevY / scalePxPerLogical;
          maxLogicalY = (devH - originDevY) / scalePxPerLogical;
          setQmapOverlayVars(
            `${(originCssX / cssW) * 100}%`,
            `${(originCssY / cssH) * 100}%`,
            `${(mapCssW / cssW) * 100}%`,
            `${(mapCssH / cssH) * 100}%`
          );
        }
      } else if (mode === "public") {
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

      if (isMap) {
        const mapImg = ensureImg("quest_map_pendopo");
        if (mode === "compact") {
          spr("quest_map_pendopo", 0, 0);
        } else if (mapImg && mapImg.naturalWidth) {
          const mainX = Math.round(originDevX);
          const mainY = Math.round(originDevY);
          const mainW = Math.round(QUEST_MAP_LOGICAL_W * scalePxPerLogical);
          const mainH = Math.round(QUEST_MAP_LOGICAL_H * scalePxPerLogical);

          ctx.drawImage(
            mapImg,
            0,
            0,
            mapImg.naturalWidth,
            mapImg.naturalHeight,
            mainX,
            mainY,
            mainW,
            mainH
          );

          const wingSrcW = 240;
          const wingLogW = wingSrcW / 4;
          const wingPixW = Math.max(16, Math.round(wingLogW * scalePxPerLogical));

          const drawStripAcrossSpan = (
            srcY: number,
            srcH: number,
            dstY: number,
            dstH: number,
            flipY: boolean
          ) => {
            const blit = (
              sx: number,
              sw: number,
              dx: number,
              dw: number,
              flipX: boolean
            ) => {
              ctx.save();
              ctx.translate(flipX ? dx + dw : dx, flipY ? dstY + dstH : dstY);
              ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
              ctx.drawImage(mapImg, sx, srcY, sw, srcH, 0, 0, dw, dstH);
              ctx.restore();
            };

            blit(0, mapImg.naturalWidth, mainX, mainW, false);

            let lx = 0;
            let lIter = 0;
            while (lx > minLogicalX) {
              const dx = Math.round(originDevX + (lx - wingLogW) * scalePxPerLogical);
              blit(0, wingSrcW, dx, wingPixW + 2, lIter % 2 === 0);
              lx -= wingLogW;
              lIter++;
            }

            let rx = QUEST_MAP_LOGICAL_W;
            let rIter = 0;
            while (rx < maxLogicalX) {
              const dx = Math.round(originDevX + rx * scalePxPerLogical) - 1;
              blit(
                mapImg.naturalWidth - wingSrcW,
                wingSrcW,
                dx,
                wingPixW + 2,
                rIter % 2 === 0
              );
              rx += wingLogW;
              rIter++;
            }
          };

          // Side wings along main vertical span
          let lx = 0;
          let leftIter = 0;
          while (lx > minLogicalX) {
            const drawX = Math.round(originDevX + (lx - wingLogW) * scalePxPerLogical);
            ctx.save();
            if (leftIter % 2 === 0) {
              ctx.translate(drawX + wingPixW + 2, mainY);
              ctx.scale(-1, 1);
              ctx.drawImage(mapImg, 0, 0, wingSrcW, mapImg.naturalHeight, 0, 0, wingPixW + 2, mainH);
            } else {
              ctx.drawImage(mapImg, 0, 0, wingSrcW, mapImg.naturalHeight, drawX, mainY, wingPixW + 2, mainH);
            }
            ctx.restore();
            lx -= wingLogW;
            leftIter++;
          }

          let rx = QUEST_MAP_LOGICAL_W;
          let rightIter = 0;
          while (rx < maxLogicalX) {
            const drawX = Math.round(originDevX + rx * scalePxPerLogical) - 1;
            ctx.save();
            if (rightIter % 2 === 0) {
              ctx.translate(drawX + wingPixW + 2, mainY);
              ctx.scale(-1, 1);
              ctx.drawImage(
                mapImg,
                mapImg.naturalWidth - wingSrcW,
                0,
                wingSrcW,
                mapImg.naturalHeight,
                0,
                0,
                wingPixW + 2,
                mainH
              );
            } else {
              ctx.drawImage(
                mapImg,
                mapImg.naturalWidth - wingSrcW,
                0,
                wingSrcW,
                mapImg.naturalHeight,
                drawX,
                mainY,
                wingPixW + 2,
                mainH
              );
            }
            ctx.restore();
            rx += wingLogW;
            rightIter++;
          }

          // Top golden sky extension
          if (minLogicalY < 0 && originDevY > 0) {
            const topSrcH = 96;
            const topLogH = topSrcH / 4;
            const topPixH = Math.max(12, Math.round(topLogH * scalePxPerLogical));
            let ty = 0;
            let tRow = 0;
            while (ty > minLogicalY) {
              const dstY = Math.round(originDevY + (ty - topLogH) * scalePxPerLogical);
              drawStripAcrossSpan(0, topSrcH, dstY, topPixH + 2, tRow % 2 === 0);
              ty -= topLogH;
              tRow++;
            }
          }

          // Bottom entrance path & garden extension
          if (maxLogicalY > QUEST_MAP_LOGICAL_H) {
            const botSrcH = 144;
            const botSrcY = mapImg.naturalHeight - botSrcH;
            const botLogH = botSrcH / 4;
            const botPixH = Math.max(12, Math.round(botLogH * scalePxPerLogical));
            let by = QUEST_MAP_LOGICAL_H;
            let bRow = 0;
            while (by < maxLogicalY) {
              const dstY = Math.round(originDevY + by * scalePxPerLogical) - 1;
              drawStripAcrossSpan(botSrcY, botSrcH, dstY, botPixH + 2, bRow % 2 === 0);
              by += botLogH;
              bRow++;
            }
          }
        }

        if (!reduced) {
          state.tick++;
        }
        const tick = reduced ? 0 : state.tick;

        if (!state.wasInMap) {
          state.wasInMap = true;
          state.lastMapDest = mapDestination;
          state.mapRoute = getQuestMapRoute(mapDestination);
          state.mapDist = 0;
          state.lastManualFoot = null;
        } else if (manualPosRef.current) {
          state.lastManualFoot = {
            x: manualPosRef.current.x,
            y: manualPosRef.current.y,
          };
        } else if (state.lastManualFoot || state.lastMapDest !== mapDestination) {
          const origin =
            state.lastManualFoot ??
            samplePolylineAtDistance(state.mapRoute, state.mapDist);
          state.lastManualFoot = null;
          state.lastMapDest = mapDestination;
          state.mapRoute = buildQuestMapReroute(origin.x, origin.y, mapDestination);
          state.mapDist = 0;
        }

        const vec = dpadVectorRef.current;
        if (!reduced && (vec.dx !== 0 || vec.dy !== 0)) {
          const curAuto = samplePolylineAtDistance(state.mapRoute, state.mapDist);
          const base = manualPosRef.current ?? {
            x: curAuto.x,
            y: curAuto.y,
            walkDir: pickWalkDirection(vec.dx, vec.dy),
            moving: true,
          };
          const nextManual = stepFreeRoamPosition(base, vec, 1.45);
          manualPosRef.current = nextManual;
          onManualPosChangeRef.current?.(nextManual);
        } else if (!manualPosRef.current && !reduced) {
          const cur = samplePolylineAtDistance(state.mapRoute, state.mapDist);
          if (!cur.arrived) {
            state.mapDist = Math.min(cur.totalLength, state.mapDist + 0.85);
          }
        }

        const activeZones = getActiveQuestZones(bundle);
        const curFoot = manualPosRef.current
          ? { x: manualPosRef.current.x, y: manualPosRef.current.y }
          : samplePolylineAtDistance(state.mapRoute, reduced ? Number.POSITIVE_INFINITY : state.mapDist);
        const nearestZone = findNearestQuestZone(curFoot, activeZones);
        const nextZoneId = nearestZone?.id ?? null;
        if (nextZoneId !== state.lastZoneId) {
          state.lastZoneId = nextZoneId;
          onProximityZoneChangeRef.current?.(nearestZone);
        }

        const mapSprites = buildQuestMapSceneSprites({
          attireStyle: style,
          companionPet: inv.companion_pet || "pet_bunny_ringbearer",
          mapDestination,
          waypoints: state.mapRoute,
          walkDistance: state.mapDist,
          manualPos: manualPosRef.current,
          tick,
          reduced,
          isChestOpen,
          hasGiftAccounts: bundle.gift_accounts.length > 0,
          rsvps: bundle.rsvps,
        });

        for (const item of mapSprites) {
          spr(item.name, item.x, item.y, item.frame ?? 0, item.flip ?? false);
        }

        const petalLimitY = Math.max(QUEST_MAP_LOGICAL_H, maxLogicalY);
        const petalSpanW = Math.max(QUEST_MAP_LOGICAL_W, maxLogicalX - minLogicalX);
        state.petals.forEach((p, idx) => {
          if (!reduced) {
            p.y += p.v;
            p.p += 0.04;
            if (p.y > petalLimitY) {
              p.y = minLogicalY - 8;
              p.x = minLogicalX + ((idx * 47 + tick) % petalSpanW);
            }
          }
          const px =
            mode === "public"
              ? minLogicalX + (((p.x - minLogicalX) % petalSpanW + petalSpanW) % petalSpanW)
              : p.x;
          spr(
            p.p % 6 < 3 ? "fx_petal" : "fx_heart",
            px + (reduced ? 0 : Math.sin(p.p) * 4),
            p.y
          );
        });
        return;
      }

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
      }

      if (!reduced) {
        state.tick++;
      }
      const tick = reduced ? 0 : state.tick;

      // Chapter-Specific Characters & Courtyard Props
      const walkFrame = reduced ? 0 : Math.floor(tick / 9);
      const petFrame = reduced ? 0 : Math.floor(tick / 14);
      const targetY = getChapterCoupleTargetY(chapter);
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

    redrawRef.current = scheduleSingleDraw;
    runLoop();

    return () => {
      disposed = true;
      redrawRef.current = null;
      if (animId) cancelAnimationFrame(animId);
      ro?.disconnect();
    };
  }, [bundle, chapter, isChestOpen, guestName, mode, sceneMode, mapDestination]);

  useEffect(() => {
    if (prefersReducedMotion()) {
      redrawRef.current?.();
    }
  }, [manualPos]);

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
