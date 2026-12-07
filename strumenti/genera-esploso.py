"""Vista esplosa: scompone Opera I in tre strati di colore.

  fondo.jpg  le campiture di colore, con i neri e i graffi tolti e ricuciti
  forme.webp le forme nere, trasparenti intorno
  segni.webp graffi, colature e schizzi chiari, trasparenti intorno

Sovrapposti nell'ordine ridanno la foto della tela. Serve: pip install opencv-python-headless pillow
Uso: python3 strumenti/genera-esploso.py
"""
import cv2, numpy as np
from PIL import Image
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src, out = root / 'img/opera1-grande.jpg', root / 'img/esploso'
out.mkdir(exist_ok=True)

im = cv2.imread(str(src)); h, w = im.shape[:2]
k = np.ones((3, 3), np.uint8)

# forme nere: tutto ciò che è molto scuro
L = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)[..., 0]
dark = cv2.morphologyEx((L < 70).astype(np.uint8), cv2.MORPH_OPEN, k)

# segni: dove il colore stacca dal suo intorno (graffi, colature, schizzi)
diff = np.abs(im.astype(np.int16) - cv2.medianBlur(im, 21).astype(np.int16)).max(2)
det = cv2.morphologyEx(((diff > 40) & (dark == 0)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))

# fondo: si toglie quello che sta sopra e si ricuce il colore (a bassa risoluzione, così resta morbido)
hole = cv2.dilate(np.maximum(dark, det), k, iterations=2)
s = 4
small = cv2.resize(im, (w // s, h // s), interpolation=cv2.INTER_AREA)
hs = cv2.dilate((cv2.resize(hole.astype(np.float32), (w // s, h // s), interpolation=cv2.INTER_AREA) > 0).astype(np.uint8), k)
fill = cv2.GaussianBlur(cv2.inpaint(small, hs * 255, 9, cv2.INPAINT_TELEA), (0, 0), 1.5)
up = cv2.resize(fill, (w, h), interpolation=cv2.INTER_CUBIC)
m = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.2)[..., None]
fondo = (im * (1 - m) + up * m).astype(np.uint8)
Image.fromarray(cv2.cvtColor(fondo, cv2.COLOR_BGR2RGB)).save(out / 'fondo.jpg', quality=82, optimize=True, progressive=True)

rgb = cv2.cvtColor(im, cv2.COLOR_BGR2RGB)
for mask, name in ((dark, 'forme'), (det, 'segni')):
    a = np.clip(cv2.GaussianBlur(mask.astype(np.float32), (0, 0), .7) * 1.6, 0, 1)
    Image.fromarray(np.dstack([rgb, (a * 255).astype(np.uint8)]), 'RGBA').save(out / f'{name}.webp', quality=82, method=6)
print('ok', w, h)
