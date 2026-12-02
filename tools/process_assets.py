"""python3 tools/process_assets.py <face|cell|cutout> <in.png> <out.webp>: a generated character image made ready for the app (docs/design/system/assets.md).

`generate_image` gives either a clear ground (asked for a transparent background, PNG with alpha) or a white page.
What is drawn is told apart from the ground first: on a clear ground by its alpha; on a white page by a flood fill from
the edges that takes the white floor and its soft shadow away. Then:

- `face`: the big face of an emotion (`emotion-N.webp`). The pastel circle is found, cut out round, put on 256x256
  with a 3px white edge around it (a die-cut sticker on paper); the corners stay clear.
- `cell`: the face of a small circle (`emotion-cell-N.webp`, a calendar cell and a row of a list): the same round cut
  at 96x96 with no white edge, the pastel running to the rim as the eight before it do.
- `cutout`: a character with no circle (`ttottungi-*.webp`): the alpha grown by 3px into a white edge, 256px tall.

Needs Pillow, numpy and scipy.
"""

import sys

import numpy as np
from PIL import Image
from scipy import ndimage

EDGE = 3  # px of the white die-cut edge, at the output size
SUPER = 4  # supersampling of a round mask, for a smooth rim


def floor_mask(rgb: np.ndarray) -> np.ndarray:
    """The white floor and its faint shadow: near-white, grey pixels joined to the image's border. A pale grey circle
    (as light as 226) is not the floor, so the floor starts above it."""
    light = rgb.min(axis=2) > 236
    flat = (rgb.max(axis=2).astype(int) - rgb.min(axis=2)) < 12
    candidate = light & flat
    labels, _ = ndimage.label(candidate)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    return np.isin(labels, border[border != 0])


def circle_of(subject: np.ndarray) -> tuple[float, float, float]:
    """The pastel circle under the face: its centre and radius, from the widest row and column of what is left."""
    if not subject.any():
        raise SystemExit("nothing left after the floor was taken away")
    widths = subject.sum(axis=1)
    heights = subject.sum(axis=0)
    # a prop may stand out above the circle, never as wide as the circle itself: the widest row is its diameter
    r_row = int(np.argmax(widths))
    row_cols = np.flatnonzero(subject[r_row])
    cx = (row_cols[0] + row_cols[-1]) / 2
    radius = (row_cols[-1] - row_cols[0] + 1) / 2
    c_col = int(np.argmax(heights))
    col_rows = np.flatnonzero(subject[:, c_col])
    cy = col_rows[-1] + 1 - radius  # the bottom of the circle is never covered by a prop
    return cx, cy, radius


def round_mask(size: int, radius: float) -> Image.Image:
    """An anti-aliased disc of `radius` centred on a `size` square, as an L image."""
    big = size * SUPER
    y, x = np.mgrid[0:big, 0:big]
    centre = big / 2 - 0.5
    inside = ((x - centre) ** 2 + (y - centre) ** 2) <= (radius * SUPER) ** 2
    return Image.fromarray((inside * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)


def round_cut(source: Image.Image, drawn: np.ndarray, size: int, edge: int) -> Image.Image:
    rgb = np.asarray(source.convert("RGB"))
    # the white rim the image drew round its circle is not the circle: the pastel starts where the white ends
    cx, cy, radius = circle_of(drawn & (rgb.min(axis=2) <= 236))
    inner = radius * 0.98  # the rim's anti-aliasing stays outside
    box = (cx - inner, cy - inner, cx + inner, cy + inner)
    disc = size / 2 - edge
    face = source.convert("RGBA").resize((round(disc * 2), round(disc * 2)), Image.LANCZOS, box=box)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if edge > 0:
        white = Image.new("RGBA", (size, size), (255, 255, 255, 255))
        out.paste(white, (0, 0), round_mask(size, size / 2))
    at = round((size - face.width) / 2)
    face_mask = Image.new("L", (size, size), 0)
    face_mask.paste(round_mask(face.width, disc), (at, at))
    placed = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    placed.paste(face, (at, at))
    out.paste(placed, (0, 0), face_mask)
    return out


def cutout(source: Image.Image, drawn: np.ndarray, height: int) -> Image.Image:
    rgba = np.asarray(source.convert("RGBA")).copy()
    rows = np.flatnonzero(drawn.any(axis=1))
    cols = np.flatnonzero(drawn.any(axis=0))
    rgba[..., 3] = np.where(drawn, 255, 0)
    crop = Image.fromarray(rgba).crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))
    inner = height - 2 * EDGE
    crop = crop.resize((round(crop.width * inner / crop.height), inner), Image.LANCZOS)
    grown = ndimage.binary_dilation(np.pad(np.asarray(crop)[..., 3] > 127, EDGE), iterations=EDGE)
    out = Image.new("RGBA", (crop.width + 2 * EDGE, height), (0, 0, 0, 0))
    out.paste(Image.new("RGBA", out.size, (255, 255, 255, 255)), (0, 0), Image.fromarray((grown * 255).astype(np.uint8)))
    out.alpha_composite(crop, (EDGE, EDGE))
    return out


def main() -> None:
    if len(sys.argv) != 4 or sys.argv[1] not in ("face", "cell", "cutout"):
        raise SystemExit(__doc__)
    kind, src, dst = sys.argv[1:]
    image = Image.open(src).convert("RGBA")
    alpha = np.asarray(image)[..., 3]
    border = np.concatenate([alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]])
    # the colours are read over white: a drawing on a clear ground may be a hair short of opaque (253)
    source = Image.alpha_composite(Image.new("RGBA", image.size, (255, 255, 255, 255)), image)
    clear_ground = (border == 0).mean() > 0.5
    drawn = alpha > 127 if clear_ground else ~floor_mask(np.asarray(source.convert("RGB")))
    out = (
        round_cut(source, drawn, 256, EDGE)
        if kind == "face"
        else round_cut(source, drawn, 96, 0)
        if kind == "cell"
        else cutout(source, drawn, 256)
    )
    out.save(dst, "WEBP", quality=82, method=6)


if __name__ == "__main__":
    main()
