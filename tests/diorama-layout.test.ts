import { describe, it, expect } from "vitest";
import {
  QUEST_MAP_BOUNDS,
  QUEST_MAP_PINS,
  QUEST_MAP_WAYPOINTS,
  buildChapterSceneSprites,
  buildQuestMapSceneSprites,
  findNearestQuestZone,
  getActiveQuestZones,
  getChapterCoupleTargetY,
  getQuestMapRoute,
  pickWalkDirection,
  resolveCoupleSprite,
  samplePolylineAtDistance,
  stepFreeRoamPosition,
  type QuestMapDestination,
  type SceneSprite,
} from "../src/components/rpg/RpgDioramaCanvas";
import { DEMO_BUNDLE } from "../src/db/seed";
import { getAssetMeta, hasAsset } from "../src/lib/assets";
import type { VenueBgKey } from "../src/types";

function getBox(s: SceneSprite) {
  const m = getAssetMeta(s.name);
  const w = m.width / m.scale;
  const h = m.height / m.scale;
  return { name: s.name, x1: s.x, y1: s.y, x2: s.x + w, y2: s.y + h };
}

function overlaps(a: ReturnType<typeof getBox>, b: ReturnType<typeof getBox>) {
  return (
    Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 0 &&
    Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 0
  );
}

describe("RpgDioramaCanvas scene layout & Y-sorting", () => {
  const worstCaseRsvps = [
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_man_batik" },
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_man_batik" },
    { avatar_key: "guest_wheelchair" },
    { avatar_key: "guest_bridesmaid" }, // ke-7 harus diabaikan (maks 6)
  ];

  it("has zero actor-actor overlaps across all chapters, attires, pets, music themes, chest states, and modes", () => {
    const modes = ["public", "compact"] as const;
    const venues: VenueBgKey[] = ["venue_art_deco_ballroom", "venue_pendopo_courtyard"];
    const attires = ["adat", "modern"] as const;
    const pets = [
      "pet_bunny_ringbearer",
      "pet_cat_flowercrown",
      "pet_bird_loveletter",
      "pet_cloud_spirit",
    ];
    const musics = ["romantis", "gamelan"];
    const walkDirs = ["walk_down", "walk_up"] as const;

    for (const mode of modes) {
      for (const venueBg of venues) {
        for (let chapter = 0; chapter <= 6; chapter++) {
          for (const attireStyle of attires) {
            for (const companionPet of pets) {
              for (const musicTheme of musics) {
                for (const isChestOpen of [false, true]) {
                  for (const walkDir of walkDirs) {
                    const coupleY = getChapterCoupleTargetY(chapter);
                    const sprites = buildChapterSceneSprites({
                      mode,
                      venueBg,
                      attireStyle,
                      companionPet,
                      musicTheme,
                      chapter,
                      coupleY,
                      walkDir,
                      coupleFrame: 0,
                      petFrame: 0,
                      isChestOpen,
                      rsvps: worstCaseRsvps,
                      minLogicalX: mode === "public" ? -80 : 0,
                      maxLogicalX: mode === "public" ? 320 : 240,
                      maxLogicalY: 200,
                      tick: 0,
                      reduced: true,
                    });

                    const actors = sprites.filter((s) => s.layer === "actor");
                    const boxes = actors.map(getBox);

                    for (let i = 0; i < boxes.length; i++) {
                      if (chapter >= 1) {
                        expect(
                          boxes[i].y2,
                          `compact dialog clip ch=${chapter} ${boxes[i].name}`
                        ).toBeLessThanOrEqual(150);
                      }
                      for (let j = i + 1; j < boxes.length; j++) {
                        expect(
                          overlaps(boxes[i], boxes[j]),
                          `overlap ch=${chapter} ${mode} ${venueBg} ${attireStyle} ${companionPet} ${musicTheme} chest=${isChestOpen}: ${boxes[i].name} vs ${boxes[j].name}`
                        ).toBe(false);
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  it("emits floor first, actors sorted by feet Y (y + h), and overlays last", () => {
    const sprites = buildChapterSceneSprites({
      mode: "public",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 5,
      coupleY: getChapterCoupleTargetY(5),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: true,
      rsvps: worstCaseRsvps,
      minLogicalX: -80,
      maxLogicalX: 320,
      maxLogicalY: 200,
      tick: 15, // sin(15/10) ≈ +0.997 (uji bob positif)
      reduced: false,
    });

    const layerOrder = { floor: 0, actor: 1, overlay: 2 };
    for (let i = 1; i < sprites.length; i++) {
      expect(layerOrder[sprites[i].layer]).toBeGreaterThanOrEqual(
        layerOrder[sprites[i - 1].layer]
      );
    }

    const actorFeet = sprites
      .filter((s) => s.layer === "actor")
      .map((s) => getBox(s).y2);
    for (let i = 1; i < actorFeet.length; i++) {
      expect(actorFeet[i]).toBeGreaterThanOrEqual(actorFeet[i - 1]);
    }

    // Couple emote_heart tidak boleh menimpa kepala mempelai saat bob maksimum
    const coupleHeart = sprites.find(
      (s) => s.layer === "overlay" && s.name === "emote_heart" && s.x === 112
    )!;
    const groom = sprites.find((s) => s.name === "groom_modern_walk_down")!;
    const bride = sprites.find((s) => s.name === "bride_modern_walk_down")!;
    expect(overlaps(getBox(coupleHeart), getBox(groom))).toBe(false);
    expect(overlaps(getBox(coupleHeart), getBox(bride))).toBe(false);
  });

  it("places ballroom orchid_planter only in wide wings independently per side and never duplicates in chapter 3 main stage", () => {
    // Kamera asimetris Babak 0 desktop: kiri lebar (-130), kanan sempit (250)
    const ch0Asym = buildChapterSceneSprites({
      mode: "public",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 0,
      coupleY: getChapterCoupleTargetY(0),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: false,
      rsvps: [],
      minLogicalX: -130,
      maxLogicalX: 250,
      maxLogicalY: 200,
      tick: 0,
      reduced: true,
    });
    const ch0Planters = ch0Asym.filter((s) => s.name === "orchid_planter");
    expect(ch0Planters.map((p) => p.x)).toEqual([-46]);

    // Babak 3: tepat 1 orchid_planter di dalam panggung utama (0..240)
    const ch3 = buildChapterSceneSprites({
      mode: "public",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 3,
      coupleY: getChapterCoupleTargetY(3),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: false,
      rsvps: [],
      minLogicalX: -80,
      maxLogicalX: 320,
      maxLogicalY: 200,
      tick: 0,
      reduced: true,
    });
    const mainStagePlanters = ch3.filter(
      (s) => s.name === "orchid_planter" && s.x >= 0 && s.x < 240
    );
    expect(mainStagePlanters).toHaveLength(1);
    expect(mainStagePlanters[0]).toMatchObject({ x: 182, y: 112 });

    // Mode compact tidak menambahkan dekorasi ekstra ballroom
    const compactBallroom = buildChapterSceneSprites({
      mode: "compact",
      venueBg: "venue_art_deco_ballroom",
      attireStyle: "modern",
      companionPet: "pet_bird_loveletter",
      musicTheme: "romantis",
      chapter: 1,
      coupleY: getChapterCoupleTargetY(1),
      walkDir: "walk_down",
      coupleFrame: 0,
      petFrame: 0,
      isChestOpen: false,
      rsvps: [],
      minLogicalX: 0,
      maxLogicalX: 240,
      maxLogicalY: 200,
      tick: 0,
      reduced: true,
    });
    expect(compactBallroom.some((s) => s.name === "tile_carpet_red")).toBe(false);
    expect(compactBallroom.some((s) => s.name === "brass_floor_lantern")).toBe(false);
  });

  it("checks catalog presence with hasAsset, picks 4-way walk directions, and preserves adat attire if side-walk were missing", () => {
    expect(hasAsset("quest_map_pendopo")).toBe(true);
    expect(hasAsset("groom_modern_walk_right")).toBe(true);
    expect(hasAsset("bride_modern_walk_right")).toBe(true);
    expect(hasAsset("groom_adat_walk_right")).toBe(true);
    expect(hasAsset("bride_adat_walk_right")).toBe(true);
    expect(hasAsset("non_existent_sprite_xyz")).toBe(false);

    expect(pickWalkDirection(24, -10)).toBe("walk_right");
    expect(pickWalkDirection(-18, 6)).toBe("walk_left");
    expect(pickWalkDirection(4, -20)).toBe("walk_up");
    expect(pickWalkDirection(10, -10)).toBe("walk_up");
    expect(pickWalkDirection(-3, 15)).toBe("walk_down");
    expect(pickWalkDirection(0, 0)).toBe("walk_down");

    expect(resolveCoupleSprite("groom", "modern", "walk_right")).toEqual({
      name: "groom_modern_walk_right",
      flip: false,
    });
    expect(resolveCoupleSprite("bride", "modern", "walk_left")).toEqual({
      name: "bride_modern_walk_right",
      flip: true,
    });
    expect(resolveCoupleSprite("groom", "adat", "walk_right")).toEqual({
      name: "groom_adat_walk_right",
      flip: false,
    });
    expect(resolveCoupleSprite("bride", "adat", "walk_left")).toEqual({
      name: "bride_adat_walk_right",
      flip: true,
    });

    // Fallback when side-walk sheet is unavailable: keep adat attire (never substitute modern tuxedo)
    expect(resolveCoupleSprite("groom", "adat", "walk_left", () => false)).toEqual({
      name: "groom_adat_walk_down",
      flip: false,
    });
    expect(resolveCoupleSprite("bride", "adat", "walk_right", () => false)).toEqual({
      name: "bride_adat_walk_down",
      flip: false,
    });
  });

  it("builds Quest Map sprites with exact feet alignment, side-walk interpolation, reduced-motion arrival snap, and clean empty states", () => {
    // Empty RSVPs & no gift accounts -> zero fake guests and zero gift chest
    const emptyMap = buildQuestMapSceneSprites({
      attireStyle: "adat",
      companionPet: "pet_bunny_ringbearer",
      mapDestination: "pendopo",
      walkDistance: 0,
      tick: 27,
      reduced: true,
      isChestOpen: false,
      hasGiftAccounts: false,
      rsvps: [{ avatar_key: "guest_man_batik", is_hidden: 1 }],
    });

    expect(emptyMap.some((s) => s.name.startsWith("guest_"))).toBe(false);
    expect(emptyMap.some((s) => s.name.startsWith("gift_chest_"))).toBe(false);

    // Reduced motion snaps straight to final Pendopo waypoint [120, 91] in idle walk_down frame 0
    const pendopoEnd = QUEST_MAP_WAYPOINTS[QUEST_MAP_WAYPOINTS.length - 1];
    const groomArrived = emptyMap.find((s) => s.name === "groom_adat_walk_down")!;
    const brideArrived = emptyMap.find((s) => s.name === "bride_adat_walk_down")!;
    expect(groomArrived.frame).toBe(0);
    expect(groomArrived.flip).toBe(false);
    expect(getBox(groomArrived).y2).toBeCloseTo(pendopoEnd[1], 5);
    expect(getBox(brideArrived).y2).toBeCloseTo(pendopoEnd[1], 5);

    // Active motion along bridge segment [132, 147] -> [112, 139] (dx = -20, dy = -8 -> walk_left => walk_right + flip: true)
    const bridgeSeg: ReadonlyArray<readonly [number, number]> = [
      [132, 147],
      [112, 139],
    ];
    const walkingLeft = buildQuestMapSceneSprites({
      attireStyle: "modern",
      companionPet: "pet_cat_flowercrown",
      mapDestination: "pendopo",
      waypoints: bridgeSeg,
      walkDistance: 10,
      tick: 18, // floor(18/9) % 4 === 2
      reduced: false,
      isChestOpen: true,
      hasGiftAccounts: true,
      rsvps: worstCaseRsvps,
    });
    const groomLeft = walkingLeft.find((s) => s.name === "groom_modern_walk_right")!;
    const brideLeft = walkingLeft.find((s) => s.name === "bride_modern_walk_right")!;
    expect(groomLeft.flip).toBe(true);
    expect(brideLeft.flip).toBe(true);
    expect(groomLeft.frame).toBe(2);
    expect(walkingLeft.some((s) => s.name === "gift_chest_open")).toBe(true);
    expect(walkingLeft.some((s) => s.name === "fx_sparkle")).toBe(true);
    expect(walkingLeft.filter((s) => s.name.startsWith("guest_"))).toHaveLength(6);

    // Verify zero actor-actor overlaps and feet Y-sorting at all 3 Quest Map destinations
    const destinations: QuestMapDestination[] = ["pendopo", "wishes", "gift"];
    for (const mapDestination of destinations) {
      for (const attireStyle of ["adat", "modern"] as const) {
        const route = getQuestMapRoute(mapDestination);
        const total = samplePolylineAtDistance(route, Number.POSITIVE_INFINITY).totalLength;
        expect(total).toBeGreaterThan(50);

        for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
          const sprites = buildQuestMapSceneSprites({
            attireStyle,
            companionPet: "pet_bunny_ringbearer",
            mapDestination,
            walkDistance: total * ratio,
            tick: 9,
            reduced: ratio === 1,
            isChestOpen: true,
            hasGiftAccounts: true,
            rsvps: worstCaseRsvps,
          });

          const actors = sprites.filter((s) => s.layer === "actor");
          const boxes = actors.map(getBox);
          for (let i = 1; i < boxes.length; i++) {
            expect(boxes[i].y2).toBeGreaterThanOrEqual(boxes[i - 1].y2);
          }
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              expect(
                overlaps(boxes[i], boxes[j]),
                `quest map overlap dest=${mapDestination} ratio=${ratio} ${attireStyle}: ${boxes[i].name} vs ${boxes[j].name}`
              ).toBe(false);
            }
          }
        }
      }
    }

    expect(QUEST_MAP_PINS).toEqual({
      pendopo: [120, 56],
      wishes: [48, 218],
      gift: [200, 218],
    });
  });

  describe("Quest Map free-roam movement, river obstacle & proximity zones", () => {
    it("clamps free-roam movement to map bounds, blocks river crossing outside the floral bridge, and detects nearest active zone", () => {
      // 1. Normal step right
      const stepRight = stepFreeRoamPosition({ x: 120, y: 260 }, { dx: 1, dy: 0 }, 12);
      expect(stepRight).toEqual({ x: 132, y: 260, walkDir: "walk_right", moving: true });

      // 2. Clamps at QUEST_MAP_BOUNDS
      const clampedLeft = stepFreeRoamPosition({ x: 30, y: 260 }, { dx: -1, dy: 0 }, 20);
      expect(clampedLeft.x).toBe(QUEST_MAP_BOUNDS.minX);

      // 3. Blocks stepping into river stream (y=158) outside bridge (x=60), but allows on bridge (x=140)
      const blockedRiver = stepFreeRoamPosition({ x: 60, y: 180 }, { dx: 0, dy: -1 }, 22);
      expect(blockedRiver.y).toBeGreaterThanOrEqual(176);
      const bridgeCross = stepFreeRoamPosition({ x: 140, y: 180 }, { dx: 0, dy: -1 }, 22);
      expect(bridgeCross.y).toBe(158);

      // 4. Active zones respect empty events / empty gift_accounts
      const fullZones = getActiveQuestZones(DEMO_BUNDLE);
      expect(fullZones.map((z) => z.id)).toEqual(["pendopo", "couple", "wishes", "gift"]);

      const minimalZones = getActiveQuestZones({
        ...DEMO_BUNDLE,
        events: [],
        gift_accounts: [],
      });
      expect(minimalZones.map((z) => z.id)).toEqual(["couple", "wishes"]);

      // 5. Proximity detection finds pendopo near (120, 91) and null when far away
      expect(findNearestQuestZone({ x: 120, y: 92 }, fullZones)?.id).toBe("pendopo");
      expect(findNearestQuestZone({ x: 48, y: 218 }, fullZones)?.id).toBe("wishes");
      expect(findNearestQuestZone({ x: 120, y: 304 }, fullZones)).toBeNull();
    });

    it("renders couple at manualPos when provided to buildQuestMapSceneSprites", () => {
      const sprites = buildQuestMapSceneSprites({
        attireStyle: "modern",
        companionPet: "pet_bunny_ringbearer",
        mapDestination: "pendopo",
        walkDistance: 0,
        manualPos: { x: 140, y: 165, walkDir: "walk_left", moving: true },
        tick: 9,
        reduced: false,
        isChestOpen: false,
        hasGiftAccounts: true,
        rsvps: [],
      });
      const groom = sprites.find((s) => s.name === "groom_modern_walk_right")!;
      const bride = sprites.find((s) => s.name === "bride_modern_walk_right")!;
      expect(groom.flip).toBe(true);
      expect(bride.flip).toBe(true);
      expect(groom.frame).toBe(1);
    });
  });
});
