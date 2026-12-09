"""Colori dominanti delle immagini della parete.

Per ogni miniatura (img/th e img/g/th) conta i pixel saturi per famiglia di colore
e tiene le famiglie che coprono abbastanza superficie. Riscrive in index.html la riga
`const COL=` (colori per immagine) e `const PAL=` (il colore di ogni goccia, preso
dalle tele stesse). Uso: python3 strumenti/colori.py
"""
import glob, json, os, re, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# famiglia: (nome, inizio, fine) in gradi di tinta
# l'arancio chiede più saturazione: pelle, legno e muri beige non contano
FAM = [('r', 'Rosso', 348, 12, .5, .3), ('a', 'Arancio', 12, 40, .62, .5), ('g', 'Giallo', 40, 70, .45, .45),
       ('v', 'Verde', 70, 160, .38, .28), ('t', 'Turchese', 160, 196, .38, .28), ('b', 'Blu', 196, 240, .38, .25),
       ('l', 'Viola', 240, 288, .3, .25), ('p', 'Rosa', 288, 348, .38, .28)]
MIN, TOP = .07, .035   # quota minima per contare; la prima famiglia basta che superi TOP


def hsv(a):
    a = a / 255.
    mx, mn = a.max(-1), a.min(-1)
    d = mx - mn
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.zeros_like(mx)
    m = d > 1e-6
    i = m & (mx == r); h[i] = ((g - b)[i] / d[i]) % 6
    i = m & (mx == g) & (mx != r); h[i] = (b - r)[i] / d[i] + 2
    i = m & (mx == b) & (mx != r) & (mx != g); h[i] = (r - g)[i] / d[i] + 4
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    return h * 60, s, mx


def main():
    fs = sorted(glob.glob(os.path.join(ROOT, 'img/th/*.jpg'))) + sorted(glob.glob(os.path.join(ROOT, 'img/g/th/*.jpg')))
    col, acc = {}, {k: [] for k, *_ in FAM}
    for f in fs:
        im = Image.open(f).convert('RGB'); im.thumbnail((96, 96))
        a = np.asarray(im, dtype=np.float64).reshape(-1, 3)
        h, s, v = hsv(a)
        share = {}
        for k, _, lo, hi, smin, vmin in FAM:
            m = (s > smin) & (v > vmin) & ((h >= lo) | (h < hi) if lo > hi else (h >= lo) & (h < hi))
            share[k] = m.mean()
            if m.sum() > 8:
                # i pixel più vivi di questa famiglia, per il colore della goccia
                w = s[m] * v[m]
                acc[k].append(a[m][w >= np.quantile(w, .7)])
        order = sorted(share, key=share.get, reverse=True)
        keep = [k for k in order if share[k] >= MIN]
        if not keep and share[order[0]] >= TOP:
            keep = [order[0]]
        col[os.path.relpath(f, os.path.join(ROOT, 'img')).replace(os.sep, '/')] = ''.join(keep)
    pal = {}
    for k, *_ in FAM:
        p = np.concatenate(acc[k]) if acc[k] else np.zeros((1, 3))
        pal[k] = '#%02x%02x%02x' % tuple(int(x) for x in np.median(p, 0))
    return col, pal


if __name__ == '__main__':
    col, pal = main()
    names = {k: n for k, n, *_ in FAM}
    for k in pal:
        print(f"{names[k]:9} {pal[k]}  {sum(k in c for c in col.values()):3} immagini")
    print('senza colore:', sum(not c for c in col.values()))
    if "--scrivi" in sys.argv:
        p = os.path.join(ROOT, 'index.html')
        t = open(p, encoding='utf-8').read()
        line = 'const COL=' + json.dumps(col, separators=(',', ':')) + ',PAL=' + json.dumps(
            [[k, names[k], pal[k]] for k in pal], separators=(',', ':'), ensure_ascii=False) + ';'
        if re.search(r'^const COL=.*$', t, re.M):
            t = re.sub(r'^const COL=.*$', lambda _: line, t, count=1, flags=re.M)
            open(p, 'w', encoding='utf-8').write(t)
            print('index.html aggiornato')
        else:
            print(line[:300] + '…')
