"""Slice AI-generated pixel-art sheets (magenta bg) into clean native-res assets.

Usage: python3 process_gen.py <input.jpg|png> <category> <name1,name2,...> [--grid RxC] [--scale N]
Objects are found as connected components, ordered top-to-bottom then left-to-right.
--grid RxC treats the components as animation frames: R rows (animations) x C frames.
"""
import sys, json, struct, zlib
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
EXPORT_SCALE = 4


def magenta_mask(arr):
    r, g, b = arr[..., 0].astype(int), arr[..., 1].astype(int), arr[..., 2].astype(int)
    # magenta = high R, high B, low G (tolerant to JPEG noise)
    return (r > 170) & (b > 170) & (g < 110)


def detect_scale(crop_rgb, mask):
    """Estimate the upscale factor from horizontal/vertical color run lengths."""
    q = (crop_rgb // 24).astype(np.int32)
    key = q[..., 0] * 10000 + q[..., 1] * 100 + q[..., 2]
    runs = []
    for line, m in list(zip(key, mask)) + list(zip(key.T, mask.T)):
        start = 0
        for i in range(1, len(line) + 1):
            if i == len(line) or line[i] != line[start] or m[i] != m[start]:
                if m[start] and 2 <= i - start <= 40:
                    runs.append(i - start)
                start = i
    if not runs:
        return 1
    best, best_score = 1, -1
    for s in range(3, 21):
        score = sum(1 for r in runs if abs(r / s - round(r / s)) < 0.18 and round(r / s) >= 1) / len(runs)
        score *= 1 + 0.02 * s  # prefer larger blocks when tie
        if score > best_score:
            best, best_score = s, score
    return best


def downsample(crop_rgba, s):
    h, w = crop_rgba.shape[:2]
    nh, nw = max(1, round(h / s)), max(1, round(w / s))
    out = np.zeros((nh, nw, 4), np.uint8)
    for y in range(nh):
        for x in range(nw):
            y0, y1 = int(y * h / nh), int((y + 1) * h / nh)
            x0, x1 = int(x * w / nw), int((x + 1) * w / nw)
            block = crop_rgba[y0:y1, x0:x1]
            a = block[..., 3] > 0
            if a.mean() < 0.5:
                continue
            # median of opaque pixels kills JPEG ringing
            out[y, x, :3] = np.median(block[a][:, :3], axis=0)
            out[y, x, 3] = 255
    return out


def quantize(img, colors=32):
    rgb = img.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = Image.merge("RGBA", (*rgb.split(), img.getchannel("A")))
    return out


def save_aseprite(frames, path, duration=150, layer="Layer"):
    w, h = frames[0].size
    def s(t):
        b = t.encode(); return struct.pack("<H", len(b)) + b
    def chunk(t, d):
        return struct.pack("<IH", len(d) + 6, t) + d
    fb = []
    for i, im in enumerate(frames):
        cs = []
        if i == 0:
            cs.append(chunk(0x2007, struct.pack("<HHII8s", 1, 0, 0, 0, b"\0" * 8)))
            cs.append(chunk(0x2004, struct.pack("<HHHHHHB3s", 3, 0, 0, 0, 0, 0, 255, b"\0" * 3) + s(layer)))
        cel = struct.pack("<HhhBHh5sHH", 0, 0, 0, 255, 2, 0, b"\0" * 5, w, h) + zlib.compress(im.convert("RGBA").tobytes())
        cs.append(chunk(0x2005, cel))
        body = b"".join(cs)
        fb.append(struct.pack("<IHHH2sI", len(body) + 16, 0xF1FA, len(cs), duration, b"\0\0", len(cs)) + body)
    data = b"".join(fb)
    hdr = struct.pack("<IHHHHHIHIIB3sHBBhhHH84s", 128 + len(data), 0xA5E0, len(frames), w, h, 32, 1,
                      duration, 0, 0, 0, b"\0\0\0", 0, 1, 1, 0, 0, 16 * EXPORT_SCALE, 16 * EXPORT_SCALE, b"\0" * 84)
    path.write_bytes(hdr + data)


def export(category, name, frames, desc):
    out = ROOT / category
    out.mkdir(parents=True, exist_ok=True)
    (ROOT / "aseprite").mkdir(exist_ok=True)
    w = max(f.width for f in frames); h = max(f.height for f in frames)
    # bottom-center align frames on a common canvas so animation doesn't jitter
    norm = []
    for f in frames:
        c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        c.paste(f, ((w - f.width) // 2, h - f.height))
        norm.append(c.resize((w * EXPORT_SCALE, h * EXPORT_SCALE), Image.Resampling.NEAREST))
    w, h = norm[0].size
    norm[0].save(out / f"{name}.png")
    entry = {"category": category, "name": name, "width": w, "height": h, "frames": len(norm), "scale": EXPORT_SCALE,
             "png": f"{category}/{name}.png", "sheet": f"{category}/{name}.png",
             "aseprite": f"aseprite/{name}.aseprite", "desc": desc}
    if len(norm) > 1:
        sheet = Image.new("RGBA", (w * len(norm), h), (0, 0, 0, 0))
        fr = {}
        for i, f in enumerate(norm):
            sheet.paste(f, (i * w, 0))
            fr[f"{name} {i}.aseprite"] = {"frame": {"x": i * w, "y": 0, "w": w, "h": h}, "duration": 150}
        sheet.save(out / f"{name}_sheet.png")
        (out / f"{name}_sheet.json").write_text(json.dumps({"frames": fr, "meta": {
            "app": "https://www.aseprite.org/", "image": f"{name}_sheet.png", "format": "RGBA8888",
            "size": {"w": w * len(norm), "h": h}, "scale": "1"}}, indent=2))
        entry["sheet"] = f"{category}/{name}_sheet.png"
    save_aseprite(norm, ROOT / "aseprite" / f"{name}.aseprite", layer=name)
    return entry


def extract_cells(path, rows, cols, scale, min_area=150):
    """Split the sheet into an even rows x cols grid; one object per non-empty cell."""
    arr = np.array(Image.open(path).convert("RGB"))
    fg = ndimage.binary_opening(~magenta_mask(arr), iterations=1)
    H, W = fg.shape
    out = []
    for r in range(rows):
        for c in range(cols):
            ys, ye = r * H // rows, (r + 1) * H // rows
            xs, xe = c * W // cols, (c + 1) * W // cols
            m = fg[ys:ye, xs:xe]
            if m.sum() < min_area:
                continue
            # keep the largest blob plus anything close to it (drops stray JPEG specks)
            lab, n = ndimage.label(ndimage.binary_dilation(m, iterations=4))
            sizes = ndimage.sum(m, lab, range(1, n + 1))
            keep = (lab == (int(np.argmax(sizes)) + 1)) & m
            yy, xx = np.where(keep)
            sl = (slice(ys + yy.min(), ys + yy.max() + 1), slice(xs + xx.min(), xs + xx.max() + 1))
            mm = keep[yy.min():yy.max() + 1, xx.min():xx.max() + 1]
            rgba = np.dstack([arr[sl], (mm * 255).astype(np.uint8)])
            small = Image.fromarray(downsample(rgba, scale), "RGBA")
            if small.getbbox():
                out.append(quantize(small.crop(small.getbbox())))
    return out


def extract(path, min_area=150, force_scale=None):
    arr = np.array(Image.open(path).convert("RGB"))
    fg = ~magenta_mask(arr)
    fg = ndimage.binary_opening(fg, iterations=1)
    # merge pieces of the same object (e.g. sparkle next to ring) with a small dilation
    lab, n = ndimage.label(ndimage.binary_dilation(fg, iterations=6))
    objs = []
    for sl in ndimage.find_objects(lab):
        m = fg[sl]
        if m.sum() < min_area:
            continue
        objs.append((sl, m))
    # sort into rows: top-to-bottom bands, then left-to-right
    objs.sort(key=lambda o: o[0][0].start)
    rows, cur = [], []
    for o in objs:
        if cur and o[0][0].start > max(c[0][0].stop for c in cur) - 10:
            rows.append(cur); cur = []
        cur.append(o)
    if cur: rows.append(cur)
    ordered = [o for r in rows for o in sorted(r, key=lambda o: o[0][1].start)]
    results = []
    scales = [force_scale or detect_scale(arr[sl], m) for sl, m in ordered]
    common = force_scale or int(np.median(scales))
    for (sl, m) in ordered:
        rgba = np.dstack([arr[sl], (m * 255).astype(np.uint8)])
        small = Image.fromarray(downsample(rgba, common), "RGBA")
        bbox = small.getbbox()
        if bbox:
            small = small.crop(bbox)
        results.append(quantize(small))
    return results, common, [len(r) for r in rows]


if __name__ == "__main__":
    src, category, names = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
    grid = None; scale = None; descs = {}; cells = None; take = None
    for i, a in enumerate(sys.argv):
        if a == "--grid": grid = tuple(map(int, sys.argv[i + 1].split("x")))
        if a == "--cells": cells = tuple(map(int, sys.argv[i + 1].split("x")))
        if a == "--scale": scale = float(sys.argv[i + 1])
        if a == "--take": take = [int(x) for x in sys.argv[i + 1].split(",")]
        if a == "--desc": descs = json.loads(sys.argv[i + 1])
    if cells:
        imgs = extract_cells(src, *cells, scale)
        print(f"{src}: {len(imgs)} objects, scale={scale}, sizes={[im.size for im in imgs]}")
    else:
        imgs, s, row_sizes = extract(src, force_scale=scale)
        print(f"{src}: {len(imgs)} objects, scale={s}, rows={row_sizes}, sizes={[im.size for im in imgs]}")
    if take:
        imgs = [imgs[i] for i in take]
    entries = []
    if grid:
        r, c = grid
        assert len(imgs) == r * c, f"expected {r*c} objects, got {len(imgs)}"
        for i, n in enumerate(names):
            entries.append(export(category, n, imgs[i * c:(i + 1) * c], descs.get(n, n)))
    elif len(names) == 1 and len(imgs) > 1:
        entries.append(export(category, names[0], imgs, descs.get(names[0], names[0])))
    else:
        assert len(imgs) == len(names), f"expected {len(names)} objects, got {len(imgs)}"
        for im, n in zip(imgs, names):
            entries.append(export(category, n, [im], descs.get(n, n)))
    cat = ROOT / "catalog.json"
    old = json.loads(cat.read_text()) if cat.exists() else []
    keep = [e for e in old if e["name"] not in {x["name"] for x in entries}]
    cat.write_text(json.dumps(keep + entries, indent=2))
