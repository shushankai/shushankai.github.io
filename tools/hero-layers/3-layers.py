"""Slice the painting into parallax layers from its depth map.

Layers keep the painting's own aspect ratio; final framing is CSS
(object-fit/object-position), so re-framing never needs a regenerate.
"""
import numpy as np, pathlib, os
from PIL import Image, ImageFilter
from scipy import ndimage

SP = pathlib.Path(os.environ['SPDIR'])
OUT = pathlib.Path('public/hero/wanderer')
OUT.mkdir(parents=True, exist_ok=True)

SRC = os.environ.get('HERO_SRC', 'art-source/wp13251524-wanderer-above-the-sea-of-fog-wallpapers.jpg')
src = Image.open(SRC).convert('RGB')
rgb = np.asarray(src)
depth = np.load(SP / 'depth.npy')
subject = np.load(SP / 'subject.npy').astype(np.float32) / 255.0

H, W = depth.shape
# The source is already landscape, so layers are simply the source's own frame —
# no side extension, and the hero crops almost nothing.
CANVAS_W = W
CANVAS_H = H

# Band edges picked off this source's depth percentiles (1-depth.py prints them).
# The sky sits on a broad plateau near 0.102; fog runs to ~0.4 and the summit
# rock past 0.64. Re-pick these whenever the source image changes.
BANDS = [
    ('01-sky',       -0.01, 0.115, 0.03),
    ('02-peaks',      0.115, 0.215, 0.09),
    ('03-fog',        0.215, 0.400, 0.18),
    ('04-rock-far',   0.400, 0.640, 0.30),
    ('05-rock-near',  0.640, 1.01,  0.48),
]
FIGURE_DEPTH = 0.55

figure = subject > 0.5
# Bands must not double-print the figure; it ships as its own layer.
def band_mask(lo, hi):
    m = (depth >= lo) & (depth < hi)
    return m & ~figure

def feather(mask, radius):
    """Soft alpha from a boolean mask, so cut edges don't alias."""
    a = Image.fromarray((mask * 255).astype('uint8'))
    return a.filter(ImageFilter.GaussianBlur(radius))

def nearest_fill(image, holes):
    """Fill `holes` with the nearest kept pixel — a cheap inpaint so the base
    layer has something plausible behind whatever parallaxes away from it."""
    if not holes.any():
        return image
    _, (iy, ix) = ndimage.distance_transform_edt(holes, return_indices=True)
    return image[iy, ix]

def save(name, rgb_arr, alpha_img, extend=False):
    out = Image.fromarray(rgb_arr).convert('RGBA')
    out.putalpha(alpha_img)
    out.save(OUT / f'{name}.webp', quality=86, method=6)
    a = np.asarray(out)[:, :, 3]
    print(f'{name:14} {out.size} opaque {100*(a>128).mean():5.1f}%  '
          f'{(OUT / (name + ".webp")).stat().st_size/1024:6.0f} KB')

# The base carries the whole painting so parallax can never open a hole. Only
# the figure is inpainted out of it — filling the entire foreground smeared the
# nearest-pixel fill over a quarter of the canvas, and the bands that sit on top
# hide the mild ghosting that leaving the rock in causes.
hole = ndimage.binary_dilation(figure, iterations=6)
base_rgb = nearest_fill(rgb, hole)
# The nearest-pixel fill leaves radial streaks. The figure stands against fog,
# so blurring just that patch turns the scar into plausible haze.
soft = np.asarray(Image.fromarray(base_rgb).filter(ImageFilter.GaussianBlur(28)))
blend = ndimage.gaussian_filter(hole.astype(np.float32), 12)[:, :, None]
base_rgb = (base_rgb * (1 - blend) + soft * blend).astype('uint8')
save('01-sky', base_rgb, Image.fromarray(np.full((H, W), 255, 'uint8')), extend=True)

for name, lo, hi, _depth in BANDS[1:]:
    m = band_mask(lo, hi)
    save(name, rgb, feather(m, 2.5))

save('06-figure', rgb, feather(figure, 1.6))
print('\ncanvas %dx%d (aspect %.3f)' % (CANVAS_W, CANVAS_H, CANVAS_W/CANVAS_H))
