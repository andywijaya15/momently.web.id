"""Render calibrated Quest Map preview GIF and coordinate verification overlay."""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT_GIF = ROOT.parent / "docs" / "superpowers" / "plans" / "preview-quest-pendopo.gif"

# Calibrated logical coordinates in 240x320 space (ground point where feet touch the path)
WAYPOINTS: list[list[int]] = [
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
]

PINS: dict[str, list[int]] = {
    "pendopo": [120, 56],
    "wishes": [48, 218],
    "gift": [200, 218],
}


def load_sheet_frames(rel_path: str, n_frames: int) -> list[Image.Image]:
    sheet = Image.open(ROOT / rel_path).convert("RGBA")
    fw = sheet.width // n_frames
    fh = sheet.height
    return [sheet.crop((i * fw, 0, (i + 1) * fw, fh)) for i in range(n_frames)]


def sample_polyline(points: list[list[int]], step_logical: float = 4.2) -> list[tuple[float, float, float, float]]:
    """Sample (x, y, dx, dy) uniformly along the waypoint polyline."""
    samples: list[tuple[float, float, float, float]] = []
    carry = 0.0
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        dx, dy = float(x1 - x0), float(y1 - y0)
        seg_len = math.hypot(dx, dy)
        if seg_len == 0:
            continue
        dist = carry
        while dist <= seg_len:
            t = dist / seg_len
            samples.append((x0 + dx * t, y0 + dy * t, dx, dy))
            dist += step_logical
        carry = dist - seg_len
    fx, fy = points[-1]
    ldx, ldy = float(points[-1][0] - points[-2][0]), float(points[-1][1] - points[-2][1])
    if not samples or math.hypot(samples[-1][0] - fx, samples[-1][1] - fy) > 0.5:
        samples.append((float(fx), float(fy), ldx, ldy))
    return samples


def paste_ground_centered(canvas: Image.Image, sprite: Image.Image, gx: float, gy: float, scale: int = 4) -> None:
    px = int(round(gx * scale - sprite.width / 2.0))
    py = int(round(gy * scale - sprite.height))
    canvas.alpha_composite(sprite, (px, py))


def render_calibration_overlay(bg_4x: Image.Image) -> None:
    """Render /tmp/quest_map_calibrated_check.png with waypoints, pins, 6 guests, and gift chest."""
    canvas = bg_4x.copy()
    chest = Image.open(ROOT / "props" / "gift_chest_open.png").convert("RGBA")
    # Scale chest slightly to fit garden scale cleanly or native 4x (26x30 logical)
    paste_ground_centered(canvas, chest, PINS["gift"][0], PINS["gift"][1] + 6)

    guest_names = [
        "guest_man_batik",
        "guest_woman_dress",
        "guest_bridesmaid",
        "guest_best_man",
        "guest_elder_hijab",
        "guest_grandpa_peci",
    ]
    wx, wy = PINS["wishes"]
    guest_offsets = [(-22, -4), (-4, -6), (16, -3), (-16, 12), (4, 13), (24, 11)]
    for gname, (ox, oy) in sorted(zip(guest_names, guest_offsets), key=lambda t: t[1][1]):
        gim = Image.open(ROOT / "characters" / f"{gname}.png").convert("RGBA")
        paste_ground_centered(canvas, gim, wx + ox, wy + oy)

    d = ImageDraw.Draw(canvas)
    pts_4x = [(x * 4, y * 4) for x, y in WAYPOINTS]
    d.line(pts_4x, fill=(255, 60, 60, 235), width=4)
    for idx, (x, y) in enumerate(WAYPOINTS):
        px, py = x * 4, y * 4
        d.ellipse((px - 7, py - 7, px + 7, py + 7), fill=(255, 230, 60, 255), outline=(30, 20, 20, 255), width=2)
        d.rectangle((px + 9, py - 8, px + 68, py + 6), fill=(0, 0, 0, 200))
        d.text((px + 11, py - 7), f"{idx}:({x},{y})", fill=(255, 245, 140, 255))

    for pname, (x, y) in PINS.items():
        px, py = x * 4, y * 4
        d.ellipse((px - 12, py - 12, px + 12, py + 12), fill=(60, 220, 255, 255), outline=(15, 25, 45, 255), width=3)
        d.rectangle((px - 46, py - 28, px + 48, py - 14), fill=(15, 25, 45, 225))
        d.text((px - 42, py - 27), f"{pname} ({x},{y})", fill=(120, 250, 255, 255))

    canvas.save("/tmp/quest_map_calibrated_check.png")


def main() -> None:
    if OUT_GIF.exists():
        old_gif = Image.open(OUT_GIF)
        print(f"Previous GIF: size={old_gif.size}, frames={getattr(old_gif, 'n_frames', 1)}")

    bg_4x = Image.open(ROOT / "backgrounds" / "quest_map_pendopo.png").convert("RGBA")
    render_calibration_overlay(bg_4x)

    groom_right = load_sheet_frames("characters/groom_modern_walk_right_sheet.png", 4)
    bride_right = load_sheet_frames("characters/bride_modern_walk_right_sheet.png", 4)
    groom_left = [ImageOps.mirror(f) for f in groom_right]
    bride_left = [ImageOps.mirror(f) for f in bride_right]
    groom_up = load_sheet_frames("characters/groom_modern_walk_up_sheet.png", 4)
    bride_up = load_sheet_frames("characters/bride_modern_walk_up_sheet.png", 4)
    heart = Image.open(ROOT / "ui" / "emote_heart.png").convert("RGBA")

    samples = sample_polyline(WAYPOINTS, step_logical=4.4)
    # Append arrival hold frames at the Pendopo entrance steps facing up
    fx, fy = float(WAYPOINTS[-1][0]), float(WAYPOINTS[-1][1])
    hold_count = 8
    total_steps = len(samples) + hold_count

    gif_frames: list[Image.Image] = []
    # Export GIF at crisp 480x640 (exact 2x HD pixel grid, 1:1 with native HD art)
    OUT_W, OUT_H = 480, 640

    for i in range(total_steps):
        frame_canvas = bg_4x.copy()
        if i < len(samples):
            cx, cy, dx, dy = samples[i]
            walk_phase = (i // 2) % 4
            steep_vertical = abs(dy) >= 1.35 * abs(dx)
        else:
            cx, cy, dx, dy = fx, fy, 0.0, -10.0
            walk_phase = 0
            steep_vertical = True

        if steep_vertical:
            g_spr = groom_up[walk_phase]
            b_spr = bride_up[walk_phase]
            actors = [
                (cy, g_spr, cx - 5.5),
                (cy, b_spr, cx + 5.5),
            ]
        else:
            going_left = dx < 0
            g_spr = (groom_left if going_left else groom_right)[walk_phase]
            b_spr = (bride_left if going_left else bride_right)[walk_phase]
            actors = [
                (cy - 0.5, g_spr, cx - 4.5),
                (cy + 0.5, b_spr, cx + 4.5),
            ]

        for gy, spr, gx in sorted(actors, key=lambda item: item[0]):
            paste_ground_centered(frame_canvas, spr, gx, gy)

        heart_bob = 1.5 * math.sin(i * 0.45)
        paste_ground_centered(frame_canvas, heart, cx, cy - 35.0 + heart_bob)

        hd_frame = frame_canvas.resize((OUT_W, OUT_H), Image.Resampling.NEAREST).convert("RGB")
        gif_frames.append(
            hd_frame.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        )

    OUT_GIF.parent.mkdir(parents=True, exist_ok=True)
    durations = [95] * len(samples) + [130] * hold_count
    gif_frames[0].save(
        OUT_GIF,
        save_all=True,
        append_images=gif_frames[1:],
        duration=durations,
        loop=0,
        optimize=True,
    )
    print(f"Rendered {OUT_GIF} ({OUT_W}x{OUT_H}, {len(gif_frames)} frames, {OUT_GIF.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
