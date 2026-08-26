import numpy as np, pathlib, os
from PIL import Image
from transformers import pipeline

SRC = os.environ.get('HERO_SRC', 'art-source/wp13251524-wanderer-above-the-sea-of-fog-wallpapers.jpg')
OUT = pathlib.Path(os.environ['SPDIR'])
img = Image.open(SRC).convert('RGB')
print('source', img.size)

pipe = pipeline('depth-estimation', model='depth-anything/Depth-Anything-V2-Small-hf')
d = np.asarray(pipe(img)['depth'], dtype=np.float32)
d = (d - d.min()) / max(1e-6, d.max() - d.min())   # 0 = far, 1 = near
np.save(OUT / 'depth.npy', d)
Image.fromarray((d*255).astype('uint8')).resize((581,745), Image.LANCZOS).save(OUT / 'depth-preview.png')
print('depth', d.shape)
print('percentiles:', {q: round(float(np.percentile(d,q)),3) for q in (0,10,25,40,55,70,85,95,100)})
