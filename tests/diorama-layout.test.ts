import { describe, it, expect } from "vitest";
import {
  buildChapterSceneSprites,
  getChapterCoupleTargetY,
  type SceneSprite,
} from "../src/components/rpg/RpgDioramaCanvas";
import { getAssetMeta } from "../src/lib/assets";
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
});
