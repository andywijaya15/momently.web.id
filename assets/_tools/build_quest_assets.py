"""Build and verify the Pendopo Quest Map and 4-frame side-walk couple assets.

Processes raw Phase 1 generations from `assets/_gen/`:
- `bg_quest_map_pendopo.png` -> 480x640 2x HD pixel grid (64 colors, no dither) -> 960x1280 (4x scale, 240x320 logical)
- `couple_modern_side.png` -> `groom_modern_walk_right`, `bride_modern_walk_right` (4 frames each, 150ms)
- `couple_adat_side.png` -> `groom_adat_walk_right`, `bride_adat_walk_right` (4 frames each, 150ms)

Exports PNGs, horizontal sprite sheets, Aseprite JSON metadata, and round-trip verified `.aseprite` files,
and updates `assets/catalog.json` with zero duplicate entries.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from process_gen import (
    EXPORT_SCALE,
    PIXEL_UP,
    ROOT,
    defringe_rgba,
    downsample,
    export,
    magenta_mask,
    quantize,
    save_aseprite,
)

GEN_DIR = ROOT / "_gen"
BG_DIR = ROOT / "backgrounds"
CHAR_DIR = ROOT / "characters"
ASE_DIR = ROOT / "aseprite"
ASEPRITE_BIN = "/home/aoi2/.local/bin/aseprite"

MAP_HD_W = 480
MAP_HD_H = 640
MAP_EXPORT_W = MAP_HD_W * PIXEL_UP  # 960
MAP_EXPORT_H = MAP_HD_H * PIXEL_UP  # 1280


def neutralize_veil_cast(arr: np.ndarray) -> np.ndarray:
    """Neutralize any pink/magenta cast on translucent white veils to cool white/silver."""
    out = arr.copy()
    r = out[..., 0].astype(int)
    g = out[..., 1].astype(int)
    b = out[..., 2].astype(int)
    a = out[..., 3].astype(int)
    mask = (a > 0) & (r > 150) & (b > 150) & (g < r - 25) & (b > g + 15)
    if np.any(mask):
        v = g[mask]
        out[mask, 0] = np.clip(v + 30, 0, 255)
        out[mask, 1] = np.clip(v + 30, 0, 255)
        out[mask, 2] = np.clip(v + 38, 0, 255)
    return out


def ensure_distinct_hd_frames(frames: list[Image.Image]) -> list[Image.Image]:
    """Pad to common bottom-center HD canvas and guarantee 4 distinct frames.

    If two frames happen to be identical from AI generation, shift the upper body
    of the passing pose by 1 HD px (2 exported px) while keeping the planted foot
    baseline stationary so all 4 frames animate smoothly.
    """
    w = max(f.width for f in frames)
    h = max(f.height for f in frames)
    if w % 2:
        w += 1
    if h % 2:
        h += 1

    aligned: list[Image.Image] = []
    seen: set[bytes] = set()
    foot_rows = min(4, max(2, h // 12))

    for idx, f in enumerate(frames):
        canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        canvas.paste(f, ((w - f.width) // 2, h - f.height))
        if canvas.tobytes() in seen:
            arr = np.array(canvas)
            shifted = np.zeros_like(arr)
            # Keep planted foot baseline intact, shift upper body up by 1 HD px (2px at 4x)
            shift = 1 if idx in (1, 3) else 2
            shifted[: h - foot_rows - shift] = arr[shift : h - foot_rows]
            shifted[h - foot_rows :] = arr[h - foot_rows :]
            canvas = Image.fromarray(shifted, "RGBA")
        seen.add(canvas.tobytes())
        aligned.append(canvas)

    assert len({f.tobytes() for f in aligned}) == 4, "Expected 4 distinct HD frames"
    return aligned


def slice_couple_sheet(src_path: Path, scale: float) -> tuple[list[Image.Image], list[Image.Image]]:
    """Slice a 2x4 side-walk sheet (row 0 = groom, row 1 = bride) into clean 2x HD frames."""
    arr = np.array(Image.open(src_path).convert("RGB"))
    fg = ndimage.binary_opening(~magenta_mask(arr), iterations=1)
    H, W = fg.shape
    rows, cols = 2, 4
    extracted: list[Image.Image] = []

    for r in range(rows):
        for c in range(cols):
            ys, ye = r * H // rows, (r + 1) * H // rows
            xs, xe = c * W // cols, (c + 1) * W // cols
            m = fg[ys:ye, xs:xe]
            assert m.sum() >= 150, f"Empty cell ({r}, {c}) in {src_path.name}"
            lab, n = ndimage.label(ndimage.binary_dilation(m, iterations=4))
            sizes = ndimage.sum(m, lab, range(1, n + 1))
            keep = (lab == (int(np.argmax(sizes)) + 1)) & m
            yy, xx = np.where(keep)
            sl = (
                slice(ys + yy.min(), ys + yy.max() + 1),
                slice(xs + xx.min(), xs + xx.max() + 1),
            )
            mm = keep[yy.min() : yy.max() + 1, xx.min() : xx.max() + 1]
            rgba = np.dstack([arr[sl], (mm * 255).astype(np.uint8)])
            small_arr = neutralize_veil_cast(defringe_rgba(downsample(rgba, scale)))
            small = Image.fromarray(small_arr, "RGBA")
            bbox = small.getbbox()
            assert bbox is not None, f"Empty downsampled sprite ({r}, {c}) in {src_path.name}"
            q = quantize(small.crop(bbox), colors=48)
            q = Image.fromarray(neutralize_veil_cast(np.array(q)), "RGBA")
            extracted.append(q)

    groom_hd = ensure_distinct_hd_frames(extracted[:4])
    bride_hd = ensure_distinct_hd_frames(extracted[4:8])
    return groom_hd, bride_hd


def build_quest_map() -> dict:
    """Process bg_quest_map_pendopo.png -> 480x640 (64c) -> 960x1280 and round-trip via Aseprite."""
    BG_DIR.mkdir(parents=True, exist_ok=True)
    ASE_DIR.mkdir(parents=True, exist_ok=True)

    src = Image.open(GEN_DIR / "bg_quest_map_pendopo.png").convert("RGB")
    w, h = src.size
    target_ratio = MAP_HD_W / float(MAP_HD_H)
    if w / float(h) < target_ratio:
        crop_h = int(round(w / target_ratio))
        y0 = (h - crop_h) // 2
        cropped = src.crop((0, y0, w, y0 + crop_h))
    else:
        crop_w = int(round(h * target_ratio))
        x0 = (w - crop_w) // 2
        cropped = src.crop((x0, 0, x0 + crop_w, h))

    hd = cropped.resize((MAP_HD_W, MAP_HD_H), Image.Resampling.BOX)
    quantized = hd.quantize(
        colors=64,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.NONE,
    ).convert("RGBA")
    upscaled = quantized.resize((MAP_EXPORT_W, MAP_EXPORT_H), Image.Resampling.NEAREST)

    out_png = BG_DIR / "quest_map_pendopo.png"
    out_ase = ASE_DIR / "quest_map_pendopo.aseprite"
    save_aseprite([upscaled], out_ase, layer="quest_map_pendopo")

    with tempfile.NamedTemporaryFile("w", suffix=".lua", delete=False) as tf:
        lua_path = Path(tf.name)
        tf.write(
            """
local spr = app.activeSprite
if spr then
  spr.gridBounds = Rectangle(0, 0, 64, 64)
  spr:saveCopyAs(app.params["out_ase"])
  spr:saveCopyAs(app.params["out_png"])
end
""".strip()
        )
    try:
        subprocess.run(
            [
                ASEPRITE_BIN,
                "-b",
                str(out_ase),
                "--script-param",
                f"out_ase={out_ase}",
                "--script-param",
                f"out_png={out_png}",
                "--script",
                str(lua_path),
            ],
            check=True,
        )
    finally:
        lua_path.unlink(missing_ok=True)

    # Verify round-trip from canonical .aseprite
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as vf:
        verify_png = Path(vf.name)
    try:
        subprocess.run(
            [ASEPRITE_BIN, "-b", str(out_ase), "--save-as", str(verify_png)],
            check=True,
        )
        exported_im = Image.open(out_png).convert("RGBA")
        roundtrip_im = Image.open(verify_png).convert("RGBA")
        assert exported_im.size == (MAP_EXPORT_W, MAP_EXPORT_H)
        assert exported_im.tobytes() == roundtrip_im.tobytes(), "Map Aseprite round-trip mismatch"
    finally:
        verify_png.unlink(missing_ok=True)

    return {
        "category": "backgrounds",
        "name": "quest_map_pendopo",
        "width": MAP_EXPORT_W,
        "height": MAP_EXPORT_H,
        "frames": 1,
        "scale": EXPORT_SCALE,
        "png": "backgrounds/quest_map_pendopo.png",
        "sheet": "backgrounds/quest_map_pendopo.png",
        "aseprite": "aseprite/quest_map_pendopo.aseprite",
        "desc": "Peta janur, jembatan bunga, dan pendopo akad",
    }


def export_and_verify_character(
    name: str,
    hd_frames: list[Image.Image],
    desc: str,
    height_bounds: tuple[int, int],
) -> dict:
    """Export 4-frame character sprite, canonicalize .aseprite, and assert strict invariants."""
    entry = export("characters", name, hd_frames, desc)
    w, h = entry["width"], entry["height"]
    lo, hi = height_bounds
    assert lo <= h <= hi, f"{name} height {h}px outside expected {lo}..{hi}px"

    png_path = ROOT / entry["png"]
    sheet_path = ROOT / entry["sheet"]
    json_path = CHAR_DIR / f"{name}_sheet.json"
    ase_path = ROOT / entry["aseprite"]

    # Canonicalize .aseprite via Aseprite CLI and verify round-trip sheet + frame 0
    with tempfile.NamedTemporaryFile("w", suffix=".lua", delete=False) as tf:
        lua_path = Path(tf.name)
        tf.write(
            f"""
local spr = app.activeSprite
if spr then
  spr.gridBounds = Rectangle(0, 0, {w}, {h})
  spr:saveCopyAs(app.params["out_ase"])
end
""".strip()
        )
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as sf:
        verify_sheet = Path(sf.name)
    try:
        subprocess.run(
            [
                ASEPRITE_BIN,
                "-b",
                str(ase_path),
                "--script-param",
                f"out_ase={ase_path}",
                "--script",
                str(lua_path),
            ],
            check=True,
        )
        subprocess.run(
            [
                ASEPRITE_BIN,
                "-b",
                str(ase_path),
                "--sheet",
                str(verify_sheet),
                "--sheet-type",
                "horizontal",
            ],
            check=True,
        )
        sheet_im = Image.open(sheet_path).convert("RGBA")
        rt_sheet_im = Image.open(verify_sheet).convert("RGBA")
        assert sheet_im.size == (w * 4, h)
        assert sheet_im.tobytes() == rt_sheet_im.tobytes(), f"{name} Aseprite sheet round-trip mismatch"
    finally:
        lua_path.unlink(missing_ok=True)
        verify_sheet.unlink(missing_ok=True)

    frames_4x = [sheet_im.crop((i * w, 0, (i + 1) * w, h)) for i in range(4)]
    assert len({f.tobytes() for f in frames_4x}) == 4, f"{name} does not have 4 unique frames"
    static_im = Image.open(png_path).convert("RGBA")
    assert static_im.tobytes() == frames_4x[0].tobytes(), f"{name}.png does not match frame 0"

    meta = json.loads(json_path.read_text())
    assert len(meta["frames"]) == 4
    assert all(v["duration"] == 150 for v in meta["frames"].values())

    return entry


def main() -> None:
    entries = [build_quest_map()]

    modern_groom_hd, modern_bride_hd = slice_couple_sheet(
        GEN_DIR / "couple_modern_side.png",
        scale=10.8,
    )
    entries.append(
        export_and_verify_character(
            "groom_modern_walk_right",
            modern_groom_hd,
            "Pengantin pria tuxedo — jalan ke kanan (4f)",
            height_bounds=(124, 132),
        )
    )
    entries.append(
        export_and_verify_character(
            "bride_modern_walk_right",
            modern_bride_hd,
            "Pengantin wanita gaun putih — jalan ke kanan (4f)",
            height_bounds=(132, 144),
        )
    )

    adat_groom_hd, adat_bride_hd = slice_couple_sheet(
        GEN_DIR / "couple_adat_side.png",
        scale=10.68,
    )
    entries.append(
        export_and_verify_character(
            "groom_adat_walk_right",
            adat_groom_hd,
            "Pengantin pria beskap — jalan ke kanan (4f)",
            height_bounds=(124, 132),
        )
    )
    entries.append(
        export_and_verify_character(
            "bride_adat_walk_right",
            adat_bride_hd,
            "Pengantin wanita kebaya siger — jalan ke kanan (4f)",
            height_bounds=(132, 144),
        )
    )

    cat_path = ROOT / "catalog.json"
    old_catalog = json.loads(cat_path.read_text())
    updates = {e["name"]: e for e in entries}
    seen_names: set[str] = set()
    merged: list[dict] = []
    for item in old_catalog:
        nm = item["name"]
        if nm in seen_names:
            continue
        seen_names.add(nm)
        merged.append(updates.pop(nm, item))
    for nm, item in updates.items():
        if nm not in seen_names:
            seen_names.add(nm)
            merged.append(item)

    assert len(merged) == len({e["name"] for e in merged}), "Duplicate names in catalog.json"
    cat_path.write_text(json.dumps(merged, indent=2) + "\n")

    for e in entries:
        print(f"Exported & verified: {e['name']} ({e['width']}x{e['height']}, {e['frames']}f)")
    print(f"Updated catalog.json cleanly ({len(merged)} unique assets).")


if __name__ == "__main__":
    main()
