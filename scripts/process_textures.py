#!/usr/bin/env python3
"""Post-process AI-generated foliage atlases and tileable PBR textures."""
import math
import os
import sys
from pathlib import Path
from PIL import Image

REPO_TEX_DIR = Path("/home/antigravity/Bear0007k/forest-fortress-3d/src/assets/textures")


def remove_white_bg_and_bleed(src_path: Path, dst_path: Path, size: int = 1024):
    """Key out white background cleanly and dilate RGB edges to eliminate fringes."""
    img = Image.open(src_path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    px = img.load()
    rgba = Image.new("RGBA", (size, size))
    out = rgba.load()

    # Tight alpha keying: aggressively remove bright white/gray halo pixels
    for y in range(size):
        for x in range(size):
            r, g, b = px[x, y]
            mx = max(r, g, b)
            mn = min(r, g, b)
            sat = (mx - mn) / mx if mx > 0 else 0.0
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum > 180 and sat < 0.28:
                a = 0
            elif lum > 145 and sat < 0.24:
                t_lum = max(0.0, min(1.0, (180.0 - lum) / 35.0))
                t_sat = max(0.0, min(1.0, (sat - 0.10) / 0.14))
                a = int(255 * (t_lum * 0.6 + t_sat * 0.4) * 0.72)
                # Blend edge RGB steeply toward deep evergreen (22, 42, 26)
                k = max(0.0, min(1.0, a / 255.0))
                r = int(22 * (1.0 - k) + r * k * 0.65)
                g = int(42 * (1.0 - k) + g * k * 0.72)
                b = int(26 * (1.0 - k) + b * k * 0.65)
            else:
                a = 255
                # Slight edge darkening for bright specular tips
                if lum > 155 and sat < 0.35:
                    r = int(r * 0.65)
                    g = int(g * 0.72)
                    b = int(b * 0.65)
            out[x, y] = (r, g, b, a)

    # Save original alpha mask and bleed RGB from opaque pixels into transparent neighbors (6 passes)
    w, h = size, size
    rgb_buf = [[(out[x, y][0], out[x, y][1], out[x, y][2]) for x in range(w)] for y in range(h)]
    filled = [[out[x, y][3] >= 180 for x in range(w)] for y in range(h)]

    for _ in range(6):
        next_rgb = [row[:] for row in rgb_buf]
        next_filled = [row[:] for row in filled]
        for y in range(h):
            y0 = max(0, y - 1)
            y1 = min(h - 1, y + 1)
            for x in range(w):
                if filled[y][x]:
                    continue
                x0 = max(0, x - 1)
                x1 = min(w - 1, x + 1)
                sr = sg = sb = cnt = 0
                for ny in range(y0, y1 + 1):
                    for nx in range(x0, x1 + 1):
                        if filled[ny][nx]:
                            pr, pg, pb = rgb_buf[ny][nx]
                            sr += pr
                            sg += pg
                            sb += pb
                            cnt += 1
                if cnt > 0:
                    next_rgb[y][x] = (sr // cnt, sg // cnt, sb // cnt)
                    next_filled[y][x] = True
        rgb_buf = next_rgb
        filled = next_filled

    for y in range(h):
        for x in range(w):
            a = out[x, y][3]
            if a == 0 and filled[y][x]:
                r, g, b = rgb_buf[y][x]
                out[x, y] = (r, g, b, 0)
            elif a == 0:
                out[x, y] = (22, 42, 26, 0)

    rgba.save(dst_path, "PNG", optimize=True)
    # Count opaque %
    opaque = sum(1 for y in range(0, h, 4) for x in range(0, w, 4) if out[x, y][3] > 90)
    total = ((h + 3) // 4) * ((w + 3) // 4)
    print(f"Saved {dst_path} ({dst_path.stat().st_size // 1024} KB), opaque ~{100 * opaque / total:.1f}%")


def make_seamless_tile(src_path: Path, dst_path: Path, size: int = 512, quality: int = 84):
    """Resize and apply cosine half-offset cross-blend for seamless tiling."""
    img = Image.open(src_path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    half = size // 2
    # Create shifted copy by half-size in X and Y
    shifted = Image.new("RGB", (size, size))
    shifted.paste(img.crop((0, 0, half, half)), (half, half))
    shifted.paste(img.crop((half, 0, size, half)), (0, half))
    shifted.paste(img.crop((0, half, half, size)), (half, 0))
    shifted.paste(img.crop((half, half, size, size)), (0, 0))

    p_orig = img.load()
    p_shift = shifted.load()
    out = Image.new("RGB", (size, size))
    p_out = out.load()

    # Smooth cosine weight: 1 near center of original, 0 near seams of original
    wx = [0.5 - 0.5 * math.cos(2.0 * math.pi * x / size) for x in range(size)]
    wy = [0.5 - 0.5 * math.cos(2.0 * math.pi * y / size) for y in range(size)]

    for y in range(size):
        fy = wy[y]
        for x in range(size):
            w = (wx[x] * fy)
            # Bias blend so most pixels come cleanly from original, seams blend smoothly
            t = max(0.0, min(1.0, (w - 0.15) / 0.70))
            o = p_orig[x, y]
            s = p_shift[x, y]
            p_out[x, y] = (
                int(o[0] * t + s[0] * (1.0 - t)),
                int(o[1] * t + s[1] * (1.0 - t)),
                int(o[2] * t + s[2] * (1.0 - t)),
            )

    out.save(dst_path, "JPEG", quality=quality, optimize=True)
    print(f"Saved {dst_path} ({dst_path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    REPO_TEX_DIR.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) >= 3:
        pine_src = Path(sys.argv[1])
        bark_src = Path(sys.argv[2])
        if pine_src.exists():
            remove_white_bg_and_bleed(pine_src, REPO_TEX_DIR / "tex_pine_bough_atlas.png", size=768)
        if bark_src.exists():
            make_seamless_tile(bark_src, REPO_TEX_DIR / "tex_bark_pine_tile.jpg", size=512, quality=84)
        for extra_idx, name in [(3, "tex_broadleaf_atlas.png"), (4, "tex_forest_floor_tile.jpg"), (5, "tex_moss_tile.jpg")]:
            if len(sys.argv) > extra_idx:
                p = Path(sys.argv[extra_idx])
                if p.exists():
                    if name.endswith(".png"):
                        remove_white_bg_and_bleed(p, REPO_TEX_DIR / name, size=768)
                    else:
                        make_seamless_tile(p, REPO_TEX_DIR / name, size=512, quality=84)
