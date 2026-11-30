"""Regenerate the committed game atlases from the PNG masters. Requires Pillow."""

import json
import math
from pathlib import Path

from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / "src" / "assets"

# Columns describe a padded crop (left, top, right, bottom) and its waist/foot
# pivot (x, floor y). Units are coordinates on the illustrator's reference grid.
# Each grid maps proportionally onto its original full-resolution master.
PLAYER = [
    ("idle", 85, 3, 167, 242, 126.602, 240),
    ("walkA", 303, 7, 456, 238, 370.695, 236),
    ("walkB", 561, 7, 709, 239, 634.321, 237),
    ("carry", 81, 259, 167, 497, 122.343, 495),
    ("carryA", 306, 261, 455, 494, 370.689, 492),
    ("carryB", 565, 261, 709, 495, 634.132, 493),
    ("work", 40, 525, 197, 763, 78.359, 761),
    ("block", 281, 522, 460, 763, 345.980, 761),
    ("climb", 570, 506, 702, 763, 637.710, 761),
]
CHIMP = [
    ("idle", 67, 68, 265, 302, 160.523, 300),
    ("windup", 383, 9, 568, 302, 471.667, 300),
    ("recover", 616, 77, 937, 302, 790.658, 300),
]
MOVEMENT = [
    ("jump", 141, 44, 578, 545, 345, 536),
    ("carryJump", 848, 22, 1240, 604, 1080, 595),
    ("climbB", 1602, 57, 1921, 641, 1789, 632),
]


def read_poses(master, grid, units_per_pixel, regions):
    with Image.open(ASSETS / "masters" / master) as source:
        source = source.convert("RGBA")
        kx, ky = source.width / grid[0], source.height / grid[1]
        for name, left, top, right, bottom, origin_x, floor_y in regions:
            width = (right - left) * units_per_pixel
            height = (bottom - top) * units_per_pixel
            size = (math.ceil(width * 3), math.ceil(height * 3))
            crop = (left * kx, top * ky, right * kx, bottom * ky)
            image = source.resize(size, Image.Resampling.LANCZOS, box=crop)
            x = (left - origin_x) * units_per_pixel
            y = (top - floor_y) * units_per_pixel
            yield name, image, dict(x=round(x, 4), y=round(y, 4),
                                    width=round(width, 4), height=round(height, 4))


def pack(actor, poses):
    # Three poses to a row, with a transparent guard pixel around each crop.
    rows = [poses[i:i + 3] for i in range(0, len(poses), 3)]
    width = max(sum(image.width + 2 for _, image, _ in row) for row in rows)
    height = sum(max(image.height + 2 for _, image, _ in row) for row in rows)
    atlas = Image.new("RGBA", (width, height))
    frames = {}
    top = 1
    for row in rows:
        left = 1
        for name, image, geometry in row:
            atlas.paste(image, (left, top))
            frames[name] = dict(sx=left, sy=top, sw=image.width, sh=image.height, **geometry)
            left += image.width + 2
        top += max(image.height for _, image, _ in row) + 2
    # Preserve the alpha channel exactly; high-quality color holds the ink grain.
    atlas.save(ASSETS / f"{actor}-poses.webp", quality=95, alpha_quality=100, method=6)
    return dict(width=width, height=height, frames=frames)


if __name__ == "__main__":
    player = list(read_poses("player-poses.png", (768, 768), 64 / 235, PLAYER))
    player.extend(read_poses("player-movement.png", (2172, 724), 0.093, MOVEMENT))
    chimp = list(read_poses("chimp-poses.png", (960, 320), 64 / 230, CHIMP))
    layout = {"player": pack("player", player), "chimp": pack("chimp", chimp)}
    (ASSETS / "actor-frames.json").write_text(
        json.dumps(layout, indent=2) + "\n", encoding="utf-8"
    )
