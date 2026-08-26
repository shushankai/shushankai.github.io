import numpy as np, pathlib, os
from PIL import Image
from rembg import remove, new_session

OUT = pathlib.Path(os.environ['SPDIR'])
SRC = os.environ.get('HERO_SRC', 'art-source/wp13251524-wanderer-above-the-sea-of-fog-wallpapers.jpg')
img = Image.open(SRC).convert('RGB')
cut = remove(img, session=new_session('u2net'))
a = np.asarray(cut)[:, :, 3]
np.save(OUT / 'subject.npy', a)
Image.fromarray(a).resize((581, 745), Image.LANCZOS).save(OUT / 'subject-preview.png')
print('opaque %.1f%%' % (100*(a > 128).mean()))
ys, xs = np.where(a > 128)
if len(ys):
    h, w = a.shape
    print('bbox x %.2f-%.2f  y %.2f-%.2f' % (xs.min()/w, xs.max()/w, ys.min()/h, ys.max()/h))
