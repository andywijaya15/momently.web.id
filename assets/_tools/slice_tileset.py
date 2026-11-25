"""Slice the 5x5 tileset sheet into 32x32 HD pixel-art tiles (exported at 64x64, scale=4)."""
import json, colorsys
from pathlib import Path
import numpy as np
from PIL import Image
import process_gen as pg

ROOT = Path(__file__).resolve().parent.parent
src = np.array(Image.open(ROOT / "_gen/tileset_wedding.jpg").convert("RGB"))
H, W = src.shape[:2]
pitch = W / 5
TILE_HD = 16 * pg.HD_DENSITY  # 32x32 real pixel density per tile!

def soften_grass(im):
    a = np.array(im).astype(float) / 255
    out = a.copy()
    for y in range(a.shape[0]):
        for x in range(a.shape[1]):
            r, g, b = a[y, x, :3]
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            if 0.18 < h < 0.45 and s > 0.4:
                h = h + 0.03
                s = s * 0.72
                v = min(1.0, v * 0.95 + 0.04)
                out[y, x, :3] = colorsys.hsv_to_rgb(h, s, v)
    return Image.fromarray((out * 255).astype(np.uint8))

def tile(r, c, w=1, h=1, inset=6, grass=False):
    y0, x0 = int(r * pitch) + inset, int(c * pitch) + inset
    y1, x1 = int((r + h) * pitch) - inset, int((c + w) * pitch) - inset
    block = src[y0:y1, x0:x1]
    im = Image.fromarray(block).resize((TILE_HD * w, TILE_HD * h), Image.Resampling.BOX).convert("RGBA")
    if grass:
        im = soften_grass(im)
    return pg.quantize(im, 36)

def obj(r, c, w, h):
    y0, x0 = int(r * pitch), int(c * pitch)
    y1, x1 = min(H, int((r + h) * pitch)), min(W, int((c + w) * pitch))
    block = src[y0:y1, x0:x1]
    m = ~pg.magenta_mask(block)
    ys, xs = np.where(m)
    block, m = block[ys.min():ys.max() + 1, xs.min():xs.max() + 1], m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    small = Image.fromarray(pg.downsample(np.dstack([block, (m * 255).astype(np.uint8)]), 8), "RGBA")
    small = soften_grass(small.crop(small.getbbox()))
    return pg.quantize(small, 36)

T = {
    "tile_grass_a": (tile(0, 0, grass=True), "Rumput A"),
    "tile_grass_b": (tile(0, 1, grass=True), "Rumput B"),
    "tile_grass_c": (tile(0, 2, grass=True), "Rumput C"),
    "tile_grass_flowers": (tile(0, 3, grass=True), "Rumput bunga putih-pink"),
    "tile_marble": (tile(4, 0), "Lantai marmer putih"),
    "tile_rose_aisle": (tile(4, 1), "Karpet putih kelopak mawar"),
    "tile_water": (tile(4, 2), "Air kolam"),
    "tile_stone_path": (tile(4, 3), "Jalan batu taman"),
    "tile_carpet_red": (tile(1, 3), "Karpet merah list emas (lurus)"),
}
sand = Image.new("RGBA", (TILE_HD * 3, TILE_HD * 3))
for r in range(3):
    for c in range(3):
        sand.paste(tile(1 + r, c, grass=True), (c * TILE_HD, r * TILE_HD))
T["tileset_sand_autotile"] = (sand, "Autotile jalan pasir 3×3 (sudut, tepi, tengah)")
T["obj_bush"] = (obj(4.0, 4.0, 0.5, 1), "Semak bulat")
T["obj_hedge"] = (obj(3.5, 4.5, 0.5, 1.5), "Pagar tanaman tinggi")

entries = [pg.export("tiles", n, [im], d) for n, (im, d) in T.items()]
cat = ROOT / "catalog.json"
old = json.loads(cat.read_text()) if cat.exists() else []
name_map = {x["name"]: x for x in entries}
updated = [name_map.pop(e["name"], e) for e in old] + list(name_map.values())
cat.write_text(json.dumps(updated, indent=2))
print({n: (e["width"], e["height"]) for n, e in zip(T.keys(), entries)})
