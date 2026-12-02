"""python3 tools/process_assets.py <face|cell|cutout> <in.png> <out.webp> [--ground "L C H"]: a generated character
image made ready for the app (docs/design/system/assets.md).

`generate_image` gives either a clear ground (asked for a transparent background, PNG with alpha) or a white page.
What is drawn is told apart from the ground first: on a clear ground by its alpha; on a white page by a flood fill from
the edges that takes the white floor and its soft shadow away. Then:

- `face`: the big face of an emotion (`emotion-N.webp`). The pastel circle is found, cut out round, put on 256x256
  with a 3px white edge around it (a die-cut sticker on paper); the corners stay clear.
- `cell`: the face of a small circle (`emotion-cell-N.webp`, a calendar cell and a row of a list): the same round cut
  at 96x96 with no white edge, the pastel running to the rim as the eight before it do.
- `cutout`: a character with no circle (`ttottungi-*.webp`): the alpha grown by 3px into a white edge, 256px tall.

`--ground "L C H"` (OKLCH, a face or a cell): the pastel circle is moved to that colour before it is cut, its shading
and the soft edge where it meets the outline kept. The tile token of the emotion (`--emotion-N`) is this ground mixed
52:48 with white, so a face and its tile are told apart from the other faces by the same hue.

The rim of a cut is white or the face's own colour fading out (straight alpha): nothing dark is mixed into it.

Needs Pillow, numpy and scipy.
"""

import argparse

import numpy as np
from PIL import Image
from scipy import ndimage

EDGE = 3  # px of the white die-cut edge, at the output size
SUPER = 4  # supersampling of a round mask, for a smooth rim
GROUND_SEED = 0.04  # OKLab distance from the ground's colour that is surely ground
GROUND_REACH = 0.08  # how far the ground's own shading may stray, joined to the sure ground

_LMS = np.array(
    [
        [0.4122214708, 0.5363325363, 0.0514459929],
        [0.2119034982, 0.6806995451, 0.1073969566],
        [0.0883024619, 0.2817188376, 0.6299787005],
    ]
)
_LAB = np.array(
    [
        [0.2104542553, 0.7936177850, -0.0040720468],
        [1.9779984951, -2.4285922050, 0.4505937099],
        [0.0259040371, 0.7827717662, -0.8086757660],
    ]
)


def to_oklab(rgb: np.ndarray) -> np.ndarray:
    c = rgb / 255.0
    linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return np.cbrt(linear @ _LMS.T) @ _LAB.T


def from_oklab(lab: np.ndarray) -> np.ndarray:
    linear = np.clip(((lab @ np.linalg.inv(_LAB).T) ** 3) @ np.linalg.inv(_LMS).T, 0, 1)
    return np.where(linear <= 0.0031308, 12.92 * linear, 1.055 * linear ** (1 / 2.4) - 0.055) * 255


def oklch(l: float, c: float, h: float) -> np.ndarray:
    return np.array([l, c * np.cos(np.radians(h)), c * np.sin(np.radians(h))])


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


def regrounded(rgb: np.ndarray, circle: tuple[float, float, float], target: np.ndarray) -> np.ndarray:
    """The circle's pastel ground moved to `target` (OKLab). The ground's colour is read on the upper rim of the
    circle, where the head never reaches; the ground is what is near that colour and joined to it. A pixel where the
    ground meets the outline is a mix of the two: only the ground's share of it moves."""
    cx, cy, radius = circle
    h, w = rgb.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot(x - cx, y - cy) / radius
    lab = to_oklab(rgb.astype(float))
    rim = (r > 0.9) & (r < 0.97) & (y < cy)
    ground = np.median(lab[rim], axis=0)
    near = np.linalg.norm(lab - ground, axis=2)
    labels, _ = ndimage.label((near < GROUND_REACH) & (r < 1))
    seeds = np.unique(labels[rim & (near < GROUND_SEED)])
    inside = np.isin(labels, seeds[seeds != 0])
    # the soft edge: two pixels round the ground, unmixed against the nearest colour that is not ground
    edge = ndimage.binary_dilation(inside, iterations=2) & ~inside
    other = ~ndimage.binary_dilation(inside, iterations=3)
    _, (oy, ox) = ndimage.distance_transform_edt(~other, return_indices=True)
    o = lab[oy, ox]
    span = ground - o
    share = np.clip(((lab - o) * span).sum(axis=2) / np.maximum((span * span).sum(axis=2), 1e-9), 0, 1)
    weight = np.where(inside, 1.0, np.where(edge, share, 0.0))
    return np.clip(np.rint(from_oklab(lab + weight[..., None] * (target - ground))), 0, 255).astype(np.uint8)


def round_mask(size: int, radius: float) -> Image.Image:
    """An anti-aliased disc of `radius` centred on a `size` square, as an L image."""
    big = size * SUPER
    y, x = np.mgrid[0:big, 0:big]
    centre = big / 2 - 0.5
    inside = ((x - centre) ** 2 + (y - centre) ** 2) <= (radius * SUPER) ** 2
    return Image.fromarray((inside * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)


def round_cut(source: Image.Image, drawn: np.ndarray, size: int, edge: int, ground: np.ndarray | None) -> Image.Image:
    rgb = np.asarray(source.convert("RGB"))
    # the white rim the image drew round its circle is not the circle: the pastel starts where the white ends
    cx, cy, radius = circle_of(drawn & (rgb.min(axis=2) <= 236))
    if ground is not None:
        source = Image.fromarray(regrounded(rgb, (cx, cy, radius), ground))
    inner = radius * 0.98  # the rim's anti-aliasing stays outside
    box = (cx - inner, cy - inner, cx + inner, cy + inner)
    disc = size / 2 - edge
    face = source.convert("RGB").resize((round(disc * 2), round(disc * 2)), Image.LANCZOS, box=box)
    # colour and coverage are kept apart (straight alpha): the colour first, then the round alpha. Pasting through a
    # mask onto a clear (0, 0, 0, 0) square mixes its black into every pixel of the rim, a dark ring round the circle.
    if edge == 0:
        out = face
        out.putalpha(round_mask(size, disc))
        return out
    out = Image.new("RGB", (size, size), (255, 255, 255))
    at = round((size - face.width) / 2)
    out.paste(face, (at, at), round_mask(face.width, disc))
    out.putalpha(round_mask(size, size / 2))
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
    parser = argparse.ArgumentParser(usage=__doc__)
    parser.add_argument("kind", choices=("face", "cell", "cutout"))
    parser.add_argument("src")
    parser.add_argument("dst")
    parser.add_argument("--ground", help='"L C H" in OKLCH: the colour the pastel circle is moved to')
    args = parser.parse_args()
    if args.ground is not None and args.kind == "cutout":
        raise SystemExit("--ground is for a face or a cell: a cutout has no circle")
    ground = None if args.ground is None else oklch(*(float(v) for v in args.ground.split()))
    image = Image.open(args.src).convert("RGBA")
    alpha = np.asarray(image)[..., 3]
    border = np.concatenate([alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]])
    # the colours are read over white: a drawing on a clear ground may be a hair short of opaque (253)
    source = Image.alpha_composite(Image.new("RGBA", image.size, (255, 255, 255, 255)), image)
    clear_ground = (border == 0).mean() > 0.5
    drawn = alpha > 127 if clear_ground else ~floor_mask(np.asarray(source.convert("RGB")))
    out = (
        round_cut(source, drawn, 256, EDGE, ground)
        if args.kind == "face"
        else round_cut(source, drawn, 96, 0, ground)
        if args.kind == "cell"
        else cutout(source, drawn, 256)
    )
    out.save(args.dst, "WEBP", quality=82, method=6)


if __name__ == "__main__":
    main()
