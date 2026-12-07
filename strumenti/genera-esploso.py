"""Vista esplosa: scompone Opera V nei suoi strati, nell'ordine in cui Marco li dipinge.

  pieno.webp    le bolle di colore pieno, prima di tutto
  sfumatura.webp lo spray che sopra sfuma ogni bolla dal chiaro allo scuro
  nero.webp     il nero che riempie lo spazio fra le bolle e le ritaglia
  linee.webp    i dettagli: linee gialle, magenta e azzurre lungo i bordi
  riflessi.webp i dettagli: riflessi bianchi che rendono le bolle lucide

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
def save(img, alpha, name, q=80):
    Image.fromarray(np.dstack([rgb(img), (np.clip(alpha, 0, 1) * 255).astype(np.uint8)]), 'RGBA').save(out / f'{name}.webp', quality=q, method=6)

# bolle: dipinte per prime sulla tela, un po' più larghe di come restano; il nero poi le ritaglia
forme = fill(im, ((gl > .15) | (ln > 0)).astype(np.uint8), s=3, r=7)
outside = (1 - cv2.erode(blob, K(15))).astype(np.uint8)
s3 = 3
small = cv2.resize(forme, (w // s3, h // s3), interpolation=cv2.INTER_AREA)
os_ = (cv2.resize(outside.astype(np.float32), (w // s3, h // s3), interpolation=cv2.INTER_AREA) > .05).astype(np.uint8)
grown = cv2.resize(cv2.inpaint(small, os_ * 255, 12, cv2.INPAINT_TELEA), (w, h), interpolation=cv2.INTER_CUBIC)
bolle = np.where(outside[..., None] == 0, forme, grown)
reach = cv2.GaussianBlur(cv2.dilate(blob, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45))).astype(np.float32), (0, 0), 6)
ra = np.clip((reach - .3) * 2.2, 0, 1)
# ogni bolla parte da un colore pieno: il tono medio della bolla, steso uniforme
n, lab = cv2.connectedComponents(cv2.erode(blob, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (91, 91))), connectivity=4)  # eroso: le bolle che si toccano restano separate
_, near = cv2.distanceTransformWithLabels((lab == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(lab > 0)
idx = np.zeros(near.max() + 1, np.int32); idx[near[ys, xs]] = lab[ys, xs]
own = np.where(lab > 0, lab, idx[near])
flat = np.zeros_like(bolle)
bh = cv2.cvtColor(bolle, cv2.COLOR_BGR2HSV)
for i in range(1, n):
    m = lab == i
    sv, vv = bh[..., 1][m], bh[..., 2][m]
    sat = (sv > np.percentile(sv, 40)) & (vv > np.percentile(vv, 55))  # il tono pieno, non le ombre
    flat[own == i] = np.median(bolle[m][sat], axis=0)
save(flat, ra, 'pieno')
# sopra, la sfumatura: quanto la bolla si allontana dal suo colore pieno
d = np.abs(bolle.astype(np.float32) - flat).max(2)
sa = np.clip(d / 70, 0, 1)
sf = np.clip(flat + (bolle.astype(np.float32) - flat) / np.maximum(sa, .05)[..., None], 0, 255).astype(np.uint8)
save(sf, sa * ra, 'sfumatura', 60)
# il nero: tutto quello che sta fra le bolle; dove resta bianco si vede la tela sotto
canvas = cv2.morphologyEx(((V > 165) & (S < 60) & (blob == 0)).astype(np.uint8), cv2.MORPH_OPEN, K(3))
save(im, np.clip(1 - cv2.GaussianBlur((blob | canvas).astype(np.float32), (0, 0), .9) * 1.3, 0, 1), 'nero')
# dettagli: le linee di luce e i riflessi
save(im, lnf, 'linee')
white = np.full_like(im, 255)
save(np.where(gl[..., None] > 0, im, white), gl * 1.15, 'riflessi')
print('ok', w, h)
