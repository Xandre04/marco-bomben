"""Vista esplosa: scompone Opera V in quattro strati di colore.

  fondo.jpg     il nero fra le forme, con le forme tolte
  forme.webp    le forme sfumate, senza riflessi e senza linee di luce
  linee.webp    le linee gialle, magenta e azzurre lungo i bordi
  riflessi.webp i riflessi bianchi che rendono le forme lucide

Sovrapposti nell'ordine ridanno la foto della tela. Serve: pip install opencv-python-headless pillow
Uso: python3 strumenti/genera-esploso.py
"""
import cv2, numpy as np
from PIL import Image
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src, out = root / 'img/opera5-grande.jpg', root / 'img/esploso'
out.mkdir(exist_ok=True)
for f in out.glob('*'): f.unlink()

im = cv2.imread(str(src)); h, w = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); S, V = hsv[..., 1].astype(np.float32), hsv[..., 2].astype(np.float32)
K = lambda n: np.ones((n, n), np.uint8)

# forme: le zone di colore, chiuse col loro inviluppo convesso (le bolle sono convesse), meno il nero
col = (((S > 70) & (V > 60)) | ((S > 110) & (V > 45))).astype(np.uint8)
col = cv2.morphologyEx(cv2.morphologyEx(col, cv2.MORPH_CLOSE, K(9)), cv2.MORPH_OPEN, K(9))
pale = cv2.morphologyEx(((V > 160) & (S < 70)).astype(np.uint8), cv2.MORPH_OPEN, K(9))
hulls = []
for mask, minA in ((col, .004), (pale, .01)):
    blob = np.zeros_like(col); hulls.append(blob)
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask, 8)
    for i in range(1, n):
        if st[i, 4] < minA * w * h: continue
        if hulls[1:] and blob is hulls[1] and hulls[0][lab == i].mean() > .5: continue  # chiaro dentro una forma: è un riflesso
        cs, _ = cv2.findContours((lab == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.fillPoly(blob, [cv2.convexHull(np.vstack(cs))], 1)
dark = cv2.morphologyEx(((V < 45) & (S < 120)).astype(np.uint8), cv2.MORPH_OPEN, K(5))
blob = cv2.morphologyEx((hulls[0] | hulls[1]) & (1 - dark), cv2.MORPH_OPEN, K(7))
bright = cv2.erode(hulls[0] & (1 - hulls[1]), K(3))  # i riflessi stanno nelle forme colorate, non in quella chiara
bf = blob.astype(np.float32)

# riflessi: bianco poco saturo dentro le forme, con bordo morbido
gl = np.clip((V - 175) / 55, 0, 1) * np.clip((85 - S) / 60, 0, 1) * cv2.dilate(bright, K(5)).astype(np.float32)
gl = cv2.GaussianBlur(gl, (0, 0), 1)
# linee di luce: colore pieno che stacca dal suo intorno
diff = np.abs(im.astype(np.int16) - cv2.medianBlur(im, 31).astype(np.int16)).max(2)
ln = ((diff > 40) & (S > 100) & (V > 130) & (blob > 0)).astype(np.uint8)
ln = cv2.morphologyEx(ln, cv2.MORPH_OPEN, K(3))
lnf = np.clip(cv2.GaussianBlur(ln.astype(np.float32), (0, 0), .8) * 1.6, 0, 1)

def fill(img, hole, s=4, r=9):
    small = cv2.resize(img, (w // s, h // s), interpolation=cv2.INTER_AREA)
    hs = cv2.dilate((cv2.resize(hole.astype(np.float32), (w // s, h // s), interpolation=cv2.INTER_AREA) > .05).astype(np.uint8), K(3))
    up = cv2.resize(cv2.GaussianBlur(cv2.inpaint(small, hs * 255, r, cv2.INPAINT_TELEA), (0, 0), 1.5), (w, h), interpolation=cv2.INTER_CUBIC)
    m = np.clip(cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2) * 1.5, 0, 1)[..., None]
    return (img * (1 - m) + up * m).astype(np.uint8)

rgb = lambda a: cv2.cvtColor(a, cv2.COLOR_BGR2RGB)
def save(img, alpha, name):
    Image.fromarray(np.dstack([rgb(img), (np.clip(alpha, 0, 1) * 255).astype(np.uint8)]), 'RGBA').save(out / f'{name}.webp', quality=80, method=6)

# fondo: sotto le forme c'è il nero della tela, con la sua grana
ink = np.median(im[(dark > 0)], axis=0)
grain = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 3, (h, w)).astype(np.float32), (0, 0), 1.2)[..., None]
m = np.clip(cv2.GaussianBlur(cv2.dilate(blob, K(5)).astype(np.float32), (0, 0), 2) * 1.4, 0, 1)[..., None]
fondo = np.clip(im * (1 - m) + (ink + grain) * m, 0, 255).astype(np.uint8)
Image.fromarray(rgb(fondo)).save(out / 'fondo.jpg', quality=80, optimize=True, progressive=True)
# forme: senza riflessi e linee, ricucite dal colore intorno
forme = fill(im, ((gl > .15) | (ln > 0)).astype(np.uint8), s=3, r=7)
save(forme, cv2.GaussianBlur(bf, (0, 0), .8), 'forme')
save(im, lnf, 'linee')
white = np.full_like(im, 255)
save(np.where(gl[..., None] > 0, im, white), gl * 1.15, 'riflessi')
print('ok', w, h)
