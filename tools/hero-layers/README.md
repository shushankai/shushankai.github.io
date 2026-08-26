# Hero layer pipeline

Regenerates `public/hero/wanderer/*.webp` — the parallax layers behind the
landing hero — from the source painting. Only needed to re-tune the depth band
thresholds or swap the artwork; the generated layers are committed, so a normal
build never runs this.

The source painting is **not** committed (`art-source/` is gitignored). It is
Caspar David Friedrich, *Wanderer above the Sea of Fog* (1818), public domain,
from Wikimedia Commons:

```sh
mkdir -p art-source
curl -L -o art-source/wanderer-source.jpg \
  https://upload.wikimedia.org/wikipedia/commons/b/b9/Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg
```

## Setup

Needs a throwaway virtualenv — do not install these into a working env, torch
alone is most of a gigabyte.

```sh
python3 -m venv /tmp/cutout-venv
/tmp/cutout-venv/bin/pip install torch transformers rembg onnxruntime pillow numpy scipy
```

## Run

`1` and `2` must be separate processes: torch and onnxruntime each link their
own libomp and abort if loaded together.

```sh
export SPDIR=/tmp/hero-work && mkdir -p $SPDIR
KMP_DUPLICATE_LIB_OK=TRUE /tmp/cutout-venv/bin/python tools/hero-layers/1-depth.py
KMP_DUPLICATE_LIB_OK=TRUE /tmp/cutout-venv/bin/python tools/hero-layers/2-subject.py
/tmp/cutout-venv/bin/python tools/hero-layers/3-layers.py
```

| Step | Model | Produces |
|---|---|---|
| `1-depth.py` | Depth-Anything-V2-Small | depth map + the percentiles the band edges are picked from |
| `2-subject.py` | rembg / U²-Net | the figure's alpha matte |
| `3-layers.py` | — | the six `.webp` layers |

`3-layers.py` holds the band edges in `BANDS`. Layers keep the painting's
portrait aspect; framing is `object-position` in `home.css`, so re-cropping the
hero never needs a regenerate.
