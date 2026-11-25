"""Build 100% clean, 100% UNCUT 960x800 (240x200 logical at 4x scale) venue backgrounds via Aseprite CLI.

Zero splicing, zero cross-fading, zero mirror-flipping:
- Every single pixel from (0, 0) to (960, 800) comes directly from a clean vertical-center framing
  (1228x1024 -> 480x400 2x HD pixel grid -> 960x800 4x export) processed and saved by Aseprite 1.3.18.6 CLI.
"""
import json, shutil, subprocess
from pathlib import Path
from PIL import Image
from process_gen import save_aseprite, EXPORT_SCALE

ROOT = Path(__file__).resolve().parent.parent
GEN_DIR = ROOT / "_gen"
BG_DIR = ROOT / "backgrounds"
ASE_DIR = ROOT / "aseprite"
MCP_ASE_DIR = Path("/home/aoi2/Pictures/Aseprite/momently")
ASEPRITE_BIN = "/home/aoi2/.local/bin/aseprite"

TARGET_W = 960
TARGET_H = 800  # 240x200 logical at 4x scale (480x400 internal 2x HD pixel grid)
HD_W = 480
HD_H = 400


def build_pure_uncut_hd(src_img: Image.Image, is_native_vertical: bool = False) -> Image.Image:
    w, h = src_img.size
    if is_native_vertical:
        crop_h = min(h, int(round(w * (HD_H / float(HD_W)))))
        cropped = src_img.crop((0, 0, w, crop_h))
    else:
        # Keep 100% of original height (h=1024), crop center width (1228px) to 6:5 ratio (480:400)
        crop_w = int(round(h * (HD_W / float(HD_H))))
        x0 = (w - crop_w) // 2
        cropped = src_img.crop((x0, 0, x0 + crop_w, h))

    small = cropped.resize((HD_W, HD_H), Image.Resampling.BOX)
    q = small.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGBA")
    return q.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)


def main():
    MCP_ASE_DIR.mkdir(parents=True, exist_ok=True)
    cat_path = ROOT / "catalog.json"
    catalog = json.loads(cat_path.read_text())
    cat_by_name = {e["name"]: e for e in catalog}

    venues = [
        ("venue_pendopo_courtyard", "bg_venue_pendopo_courtyard.png"),
        ("venue_beach_ceremony", "bg_venue_beach_ceremony.png"),
        ("venue_tea_garden", "bg_venue_tea_garden.png"),
        ("venue_moonlit_lake_dock", "bg_venue_moonlit_lake_dock.png"),
        ("venue_orchid_glasshouse", "bg_venue_orchid_glasshouse.png"),
        ("venue_lantern_courtyard", "bg_venue_lantern_courtyard.png"),
        ("venue_waterfall_garden", "bg_venue_waterfall_garden.png"),
        ("venue_art_deco_ballroom", "bg_venue_art_deco_ballroom.png"),
    ]

    native_orchid = Path("/home/aoi2/.gemini/antigravity-cli/brain/4f7cbe22-b693-44bd-91f5-1757f2d2d296/bg_venue_orchid_glasshouse_1795587124086.jpg")

    lua_script = ROOT / "_tools" / "export_bg_aseprite.lua"
    lua_script.write_text(
        """
local spr = app.activeSprite
if spr then
  spr.gridBounds = Rectangle(0, 0, 64, 64)
  local outPng = app.params["out_png"]
  local outAse = app.params["out_ase"]
  if outAse and outAse ~= "" then
    spr:saveCopyAs(outAse)
  end
  if outPng and outPng ~= "" then
    spr:saveCopyAs(outPng)
  end
end
""".strip()
    )

    for name, fname in venues:
        if name == "venue_orchid_glasshouse" and native_orchid.exists():
            src_img = Image.open(native_orchid).convert("RGB")
            hd = build_pure_uncut_hd(src_img, is_native_vertical=True)
        else:
            src_img = Image.open(GEN_DIR / fname).convert("RGB")
            hd = build_pure_uncut_hd(src_img, is_native_vertical=False)

        out_png = BG_DIR / f"{name}.png"
        out_ase = ASE_DIR / f"{name}.aseprite"
        mcp_ase = MCP_ASE_DIR / f"{name}.aseprite"

        save_aseprite([hd], mcp_ase, layer=name)
        subprocess.run(
            [
                ASEPRITE_BIN,
                "-b",
                str(mcp_ase),
                "--script-param",
                f"out_png={out_png}",
                "--script-param",
                f"out_ase={out_ase}",
                "--script",
                str(lua_script),
            ],
            check=True,
        )
        shutil.copy2(out_ase, mcp_ase)

        cat_by_name[name]["width"] = TARGET_W
        cat_by_name[name]["height"] = TARGET_H
        cat_by_name[name]["scale"] = EXPORT_SCALE
        print(f"Aseprite exported 100% uncut background: {name} -> {hd.size}")

    lua_script.unlink(missing_ok=True)
    cat_path.write_text(json.dumps(catalog, indent=2))
    print("Updated catalog.json to 960x800 for all 8 Aseprite venue backgrounds.")


if __name__ == "__main__":
    main()
