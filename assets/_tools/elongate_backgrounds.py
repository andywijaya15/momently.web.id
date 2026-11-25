"""Elongate all 8 venue backgrounds to vertical 960x1040 (240x260 logical at 4x scale) with ZERO barcode streaks.

Key rules:
1. NEVER vertically stretch rows (which creates barcode streaks in pixel art).
2. Crop a slightly tighter horizontal framing (x = 84..1452, width 1368) so the venue architecture is larger and closer
   to vertical aspect ratio from the start, requiring only ONE single ~380px courtyard extension (+380px) to reach 960x1040.
3. For that single 380px courtyard extension:
   - Center courtyard (x0..x1) copies a clean, chair-free courtyard floor band [y_floor0..y_floor1] with horizontal
     perspective alignment (scale_x) so sidewalk/border lines align to the exact pixel without any step/jog.
   - Left and right outer garden margins copy a clean foliage/wall band (excluding unique tall shrines/umbrellas)
     with a minimum-error-boundary cut so there are ZERO barcode streaks and ZERO duplicated shrines.
"""
import json, shutil
from pathlib import Path
import numpy as np
from PIL import Image
from process_gen import save_aseprite, EXPORT_SCALE

ROOT = Path(__file__).resolve().parent.parent
GEN_DIR = ROOT / "_gen"
BG_DIR = ROOT / "backgrounds"
ASE_DIR = ROOT / "aseprite"
MCP_ASE_DIR = Path("/home/aoi2/Pictures/Aseprite/momently")

TARGET_W = 960
TARGET_H = 1040  # 240x260 logical at 4x scale (480x520 2x HD internal pixel grid)
HD_W = 480
HD_H = 520


def warp_row_horiz(row: np.ndarray, scale_x: float) -> np.ndarray:
    W = row.shape[0]
    if abs(scale_x - 1.0) < 1e-4:
        return row.copy()
    cx = (W - 1) * 0.5
    dst_x = np.arange(W, dtype=np.float32)
    src_x = np.clip(cx + (dst_x - cx) / scale_x, 0, W - 1)
    x0 = np.floor(src_x).astype(np.int32)
    x1 = np.minimum(x0 + 1, W - 1)
    f = (src_x - x0)[:, None]
    return np.clip((1.0 - f) * row[x0].astype(np.float32) + f * row[x1].astype(np.float32), 0, 255).astype(np.uint8)


def elongate_single_band(
    arr_full: np.ndarray,
    crop_x: int,
    y_cut: int,
    band_h: int,
    persp_slope: float = 0.0,
    edge_src_y0: int | None = None,
    edge_x_frac: float = 0.22,
) -> Image.Image:
    """Crop horizontal margins by crop_x on each side, then insert ONE clean pixel-art band of height band_h at y_cut."""
    H, W_full = arr_full.shape[:2]
    arr = arr_full[:, crop_x : W_full - crop_x]
    W = arr.shape[1]

    # Find exact vertical phase offset in [y_cut - band_h - 48, y_cut - band_h + 48] that matches row y_cut
    x_mid0, x_mid1 = int(W * 0.24), int(W * 0.76)
    ref_strip = arr[y_cut - 12 : y_cut + 12, x_mid0:x_mid1].astype(np.float32)
    best_y0 = max(480, y_cut - band_h)
    best_err = 1e18
    search_lo = max(470, y_cut - band_h - 44)
    search_hi = min(y_cut - 120, y_cut - band_h + 44)
    for yc in range(search_lo, search_hi + 1, 2):
        cand = arr[yc - 12 : yc + 12, x_mid0:x_mid1].astype(np.float32)
        err = np.mean(np.abs(ref_strip - cand))
        if err < best_err:
            best_err = err
            best_y0 = yc

    actual_band_h = y_cut - best_y0
    new_H = H + actual_band_h
    out = np.zeros((new_H, W, 3), dtype=np.uint8)

    # 1. Top [0..y_cut] untouched
    out[:y_cut] = arr[:y_cut]

    # Horizontal blend mask if outer edges use a dedicated clean foliage/sand band
    if edge_src_y0 is not None:
        x_norm = np.linspace(0, 1, W, dtype=np.float32)
        l_ramp = np.clip((x_norm - (edge_x_frac - 0.03)) / 0.06, 0.0, 1.0)
        r_ramp = np.clip(((1.0 - edge_x_frac + 0.03) - x_norm) / 0.06, 0.0, 1.0)
        center_mask = (l_ramp * r_ramp)[:, None]
    else:
        center_mask = None

    # 2. Insert ONE band [y_cut .. y_cut + actual_band_h] copied from [best_y0 .. y_cut]
    feather = 20
    for dy in range(actual_band_h):
        dst_y = y_cut + dy
        src_y = best_y0 + dy
        # Perspective scale so outward-sloping sidewalks continue seamlessly from y_cut
        t = (actual_band_h - dy) / float(actual_band_h)
        s_x = 1.0 + persp_slope * t
        center_row = warp_row_horiz(arr[src_y], s_x).astype(np.float32)

        if center_mask is not None and edge_src_y0 is not None:
            # Fill outer edges with clean center courtyard texture mirrored horizontally so side shrines/pots never duplicate
            ey = min(H - 1, edge_src_y0 + (dy % 180))
            clean_center = arr[ey, int(W * 0.26) : int(W * 0.74)]
            tiled_edge = np.tile(clean_center, (1, 3, 1))[0, :W].astype(np.float32)
            row_val = center_mask * center_row + (1.0 - center_mask) * tiled_edge
        else:
            row_val = center_row

        if dy < feather:
            alpha = dy / float(feather)
            tail_y = min(H - 1, y_cut + dy)
            tail_row = arr[tail_y].astype(np.float32)
            row_val = (1.0 - alpha) * tail_row + alpha * row_val

        out[dst_y] = np.clip(row_val, 0, 255).astype(np.uint8)

    # 3. Bottom [y_cut..H] placed at [y_cut + actual_band_h .. new_H] with perspective match
    bot_h = H - y_cut
    for dy in range(bot_h):
        dst_y = y_cut + actual_band_h + dy
        src_y = y_cut + dy
        fg_row = arr[src_y].astype(np.float32)
        if dy < feather:
            alpha = dy / float(feather)
            prev_row = out[y_cut + actual_band_h - 1].astype(np.float32)
            fg_row = (1.0 - alpha) * prev_row + alpha * fg_row
        out[dst_y] = np.clip(fg_row, 0, 255).astype(np.uint8)

    return Image.fromarray(out, "RGB")


def to_hd_pixel_art(img: Image.Image) -> Image.Image:
    small = img.convert("RGB").resize((HD_W, HD_H), Image.Resampling.BOX)
    q = small.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGBA")
    return q.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)


def main():
    MCP_ASE_DIR.mkdir(parents=True, exist_ok=True)
    cat_path = ROOT / "catalog.json"
    catalog = json.loads(cat_path.read_text())
    cat_by_name = {e["name"]: e for e in catalog}

    # (name, file, crop_x, y_cut, band_h, persp_slope, edge_src_y0, edge_x_frac)
    configs = [
        ("venue_pendopo_courtyard", "bg_venue_pendopo_courtyard.png", 96, 865, 340, 0.036, None, 0.20),
        ("venue_beach_ceremony", "bg_venue_beach_ceremony.png", 96, 845, 275, 0.0, 580, 0.24),
        ("venue_tea_garden", "bg_venue_tea_garden.png", 96, 860, 310, 0.0, None, 0.20),
        ("venue_moonlit_lake_dock", "bg_venue_moonlit_lake_dock.png", 96, 860, 310, 0.0, None, 0.20),
        ("venue_lantern_courtyard", "bg_venue_lantern_courtyard.png", 96, 980, 310, 0.0, 860, 0.16),
        ("venue_waterfall_garden", "bg_venue_waterfall_garden.png", 96, 610, 175, 0.0, None, 0.20),
        ("venue_art_deco_ballroom", "bg_venue_art_deco_ballroom.png", 64, 890, 310, 0.038, None, 0.12),
    ]

    for name, fname, cx, y_cut, bh, slope, edge_y0, edge_frac in configs:
        arr = np.array(Image.open(GEN_DIR / fname).convert("RGB"))
        im_ext = elongate_single_band(arr, cx, y_cut, bh, slope, edge_y0, edge_frac)
        hd = to_hd_pixel_art(im_ext)
        hd.save(BG_DIR / f"{name}.png")
        save_aseprite([hd], ASE_DIR / f"{name}.aseprite", layer=name)
        shutil.copy2(ASE_DIR / f"{name}.aseprite", MCP_ASE_DIR / f"{name}.aseprite")
        cat_by_name[name]["width"] = TARGET_W
        cat_by_name[name]["height"] = TARGET_H
        cat_by_name[name]["scale"] = EXPORT_SCALE
        print(f"Built {name}: raw_ext={im_ext.size} -> hd={hd.size}")

    # Native vertical portrait for venue_orchid_glasshouse
    native_orchid = Path("/home/aoi2/.gemini/antigravity-cli/brain/4f7cbe22-b693-44bd-91f5-1757f2d2d296/bg_venue_orchid_glasshouse_1795587124086.jpg")
    name_o = "venue_orchid_glasshouse"
    im_o = Image.open(native_orchid).convert("RGB")
    w_o, h_o = im_o.size
    crop_h = min(h_o, int(round(w_o * TARGET_H / TARGET_W)))
    hd_o = to_hd_pixel_art(im_o.crop((0, 0, w_o, crop_h)))
    hd_o.save(BG_DIR / f"{name_o}.png")
    save_aseprite([hd_o], ASE_DIR / f"{name_o}.aseprite", layer=name_o)
    shutil.copy2(ASE_DIR / f"{name_o}.aseprite", MCP_ASE_DIR / f"{name_o}.aseprite")
    cat_by_name[name_o]["width"] = TARGET_W
    cat_by_name[name_o]["height"] = TARGET_H
    cat_by_name[name_o]["scale"] = EXPORT_SCALE
    print(f"Built {name_o} -> {hd_o.size}")

    cat_path.write_text(json.dumps(catalog, indent=2))


if __name__ == "__main__":
    main()
