"""Slice the 5x5 tileset sheet (≈205px pitch, magenta gutters) into 16x16 tiles."""
from pathlib import Path
import numpy as np
from PIL import Image
import process_gen as pg

ROOT = Path(__file__).resolve().parent.parent
src = np.array(Image.open(ROOT / "_gen/tileset_wedding.jpg").convert("RGB"))
H, W = src.shape[:2]
pitch = W / 5

def tile(r, c, w=1, h=1, inset=6):
    y0, x0 = int(r * pitch) + inset, int(c * pitch) + inset
    y1, x1 = int((r + h) * pitch) - inset, int((c + w) * pitch) - inset
    block = src[y0:y1, x0:x1]
    im = Image.fromarray(block).resize((16 * w, 16 * h), Image.Resampling.BOX)
    return pg.quantize(im.convert("RGBA"), 24)

def obj(r, c, w, h):
    """Freestanding object on magenta (bush/hedge): keep alpha."""
    y0, x0 = int(r * pitch), int(c * pitch)
    y1, x1 = min(H, int((r + h) * pitch)), min(W, int((c + w) * pitch))
    block = src[y0:y1, x0:x1]
    m = ~pg.magenta_mask(block)
    ys, xs = np.where(m)
    block, m = block[ys.min():ys.max() + 1, xs.min():xs.max() + 1], m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    small = Image.fromarray(pg.downsample(np.dstack([block, (m * 255).astype(np.uint8)]), 8), "RGBA")
    return pg.quantize(small.crop(small.getbbox()), 24)

T = {
    "tile_grass_a": (tile(0, 0), "16×16 Rumput A"),
    "tile_grass_b": (tile(0, 1), "16×16 Rumput B"),
    "tile_grass_c": (tile(0, 2), "16×16 Rumput C"),
    "tile_grass_flowers": (tile(0, 3), "16×16 Rumput bunga putih-pink"),
    "tile_marble": (tile(4, 0), "16×16 Lantai marmer putih"),
    "tile_rose_aisle": (tile(4, 1), "16×16 Karpet putih kelopak mawar"),
    "tile_water": (tile(4, 2), "16×16 Air kolam"),
    "tile_stone_path": (tile(4, 3), "16×16 Jalan batu taman"),
    "tile_carpet_red": (tile(1, 3), "16×16 Karpet merah list emas (lurus)"),
}
# 3x3 sand autotile: rows 1-3, cols 0-2 -> one 48x48 sheet (Tiled/Aseprite-friendly)
sand = Image.new("RGBA", (48, 48))
for r in range(3):
    for c in range(3):
        sand.paste(tile(1 + r, c), (c * 16, r * 16))
T["tileset_sand_autotile"] = (sand, "48×48 Autotile jalan pasir 3×3 (sudut, tepi, tengah)")
T["obj_bush"] = (obj(4.0, 4.0, 0.5, 1), "Semak bulat")
T["obj_hedge"] = (obj(3.5, 4.5, 0.5, 1.5), "Pagar tanaman tinggi")

entries = [pg.export("v2_tiles", n, [im], d) for n, (im, d) in T.items()]
import json
cat = ROOT / "catalog_v2.json"
old = json.loads(cat.read_text()) if cat.exists() else []
names = {e["name"] for e in entries}
cat.write_text(json.dumps([e for e in old if e["name"] not in names] + entries, indent=2))
print({n: im.size for n, (im, _) in T.items()})
