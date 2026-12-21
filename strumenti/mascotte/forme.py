"""Il disegno della mascotte in vettoriale, ricalcato sulla statuina originale (1024 x 1536 px).

Le misure sono prese su due ingrandimenti 2x della foto: A parte da (220, 200), B da (220, 600).
Qui si passa alle unita' del modello: x verso destra, y verso l'alto, piedi a y = 0.
"""
import numpy as np
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely import affinity

K = 516.0            # pixel della foto per unita'
X0, Y0 = 540.0, 1358.0


def P(x, y):
    return ((x - X0) / K, (Y0 - y) / K)


def A(*pts):
    return [P(220 + x / 2, 200 + y / 2) for x, y in pts]


def B(*pts):
    return [P(220 + x / 2, 600 + y / 2) for x, y in pts]


U = 1 / (2 * K)      # un pixel degli ingrandimenti


def spline(pts, n=14, closed=False):
    """Catmull-Rom centripeta: passa per tutti i punti senza anelli."""
    p = np.array(pts, float)
    p = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        t0 = 0
        t1 = t0 + max(1e-6, np.linalg.norm(b - a)) ** .5
        t2 = t1 + max(1e-6, np.linalg.norm(c - b)) ** .5
        t3 = t2 + max(1e-6, np.linalg.norm(d - c)) ** .5
        for t in np.linspace(t1, t2, n, endpoint=False):
            a1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b
            a2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c
            a3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    if not closed:
        out.append(p[-2])
    return [tuple(q) for q in out]


def stroke(pts, w, curve=True):
    """Pennellata a spessore variabile. w: spessore (o lista) in pixel degli ingrandimenti."""
    w = np.atleast_1d(np.array(w, float))
    q = np.array(spline(pts) if curve and len(pts) > 2 else pts)
    if len(q) < 12:
        q = np.array([q[0] + (q[-1] - q[0]) * t for t in np.linspace(0, 1, 12)]) if len(q) == 2 else \
            np.array(LineString(q).segmentize(.02).coords)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    r = np.interp(s / s[-1], np.linspace(0, 1, len(w)), w) * U / 2
    parts = []
    for i in range(len(q) - 1):
        parts.append(unary_union([Point(q[i]).buffer(r[i], 10), Point(q[i + 1]).buffer(r[i + 1], 10)]).convex_hull)
    return unary_union(parts)


def ellipse(c, rx, ry, rot=0):
    e = affinity.scale(Point(c).buffer(1, 32), rx * U, ry * U)
    return affinity.rotate(e, rot, origin=c)


def soft(poly, r):
    """Arrotonda gli spigoli, sporgenti e rientranti."""
    g = poly.buffer(-r, 12).buffer(2 * r, 12).buffer(-r, 12)
    return g


# ------------------------------------------------------------------ corpo
corpo = soft(Polygon([P(347, 217), P(560, 268), P(725, 306), P(978, 341), P(932, 655), P(836, 648), P(800, 1049), P(224, 957)]), .022)

panno_top = A((1254, 343), (1090, 436), (880, 532), (690, 590), (540, 602), (420, 585), (345, 556))
panno = soft(Polygon(spline(panno_top) + B((174, 606), (1050, 656))), .012)

far = corpo.buffer(.05)
fr_in = A((302, 124), (600, 187), (760, 214), (870, 221), (985, 209))
frame = Polygon(A((985, 206), (800, 120), (255, -20), (150, 0)) + B((-20, 280), (68, 272), (118, 236)) + fr_in[:1] + spline(fr_in[0:])[1:])
head_band = Polygon(A((1484, 284), (1600, 260), (1500, 916), (1100, 893), (1100, 873), (1393, 869)))
# la cornice gira appena sul fianco; le linee sottili invece avvolgono tutto lo spessore, come su una tela dipinta ai bordi
cornice = unary_union([frame, head_band, stroke(A((1165, 238), (1290, 256), (1500, 288)), [16, 20, 26])]).intersection(corpo.buffer(.007))
linee_corpo = unary_union([
    stroke(A((60, 392), (240, 400), (280, 400), (330, 425)), 16),
    stroke(A((30, 752), (320, 794)), 16),
    stroke(B((20, 166), (290, 180)), 15),
    stroke(B((50, 278), (150, 240), (290, 188)), [22, 17, 15]),
    stroke(B((30, 400), (62, 500), (110, 595), (175, 680), (250, 742), (400, 815)), [16, 24, 28, 30, 30, 24]),
    stroke(B((312, 684), (333, 690), (333, 712), (306, 718), (280, 698), (272, 662), (292, 636), (340, 630), (420, 658), (540, 724), (690, 795), (850, 846), (1000, 872), (1200, 874)),
           [18, 13, 13, 14, 14, 15, 17, 19, 22, 25, 27, 28, 30]),
    stroke(B((1000, 384), (1186, 394)), 28, False), stroke(B((1186, 394), (1152, 744)), 30, False),
    stroke(B((1160, 744), (876, 744)), 17, False), stroke(B((876, 744), (888, 600)), 17, False),
    Polygon(B((1030, 612), (1170, 616), (1155, 748), (1040, 744))),
]).intersection(corpo.buffer(.007))

# celle di colore: (forma, colore in alto a sinistra, colore in basso a destra). La prima e' il fondo.
celle_corpo = [
    (far, '#cf8fd2', '#ef7fbb', 'x', (-.42, .05)),
    (Polygon(A((100, 400), (340, 415), (330, 800), (100, 765))), '#cc8fd4', '#d98fcb', 'y', (1.3, 1.65)),
    (Polygon(A((60, 768), (330, 795), (320, 990), (60, 970))), '#f0559f', '#ee66a8', 'y', (1.2, 1.4)),
    (Polygon(B((0, 172), (300, 180), (290, 190), (150, 240), (0, 300))), '#f3cbb9', '#f3cbb9', 'x', (0, 1)),
    (Polygon(B((-60, 320), (68, 272), (150, 240), (320, 178), (900, 500), (1250, 640), (1250, 1000), (-60, 1000))), '#ad70d2', '#cb68b6', 'x', (-.5, .45)),
    (Polygon(B((30, 400), (62, 500), (110, 595), (175, 680), (250, 742), (400, 815), (400, 1000), (-90, 1000), (-90, 400))), '#ef9f9d', '#ee9a9f', 'x', (0, 1)),
    (Polygon(B((880, 380), (1186, 394), (1152, 744), (876, 744))), '#ef5fa2', '#ee4f9b', 'y', (.75, 1.1)),
]

# ------------------------------------------------------------------ tela davanti
occhiello = Polygon(spline(A((1219, 401), (1085, 471), (880, 563), (690, 622), (540, 631), (385, 592))) + B((243, 545), (1015, 616), (1050, 380), (1086, 120)) + A((1118, 822), (1172, 575)))
labbro_giu = B((345, 368), (400, 440), (470, 492), (560, 517), (680, 520), (800, 498), (915, 440), (1005, 352), (1062, 235), (1096, 110), (1106, 28))
labbro = Polygon(spline(labbro_giu) + B((900, 126), (640, 262)))
petalo_sx = A((1072, 566), (985, 640), (905, 725), (884, 800), (902, 960))
petalo_dx = A((1072, 566), (1096, 680), (1106, 850))
petalo = Polygon(spline(petalo_sx) + spline(petalo_dx)[::-1])
ling_sx = A((676, 760), (600, 800), (538, 890), (504, 985), (489, 1080), (484, 1150))
ling_dx = A((676, 760), (650, 830), (642, 920)) + B((644, 160), (655, 262))
lingua = Polygon(spline(ling_sx) + spline(ling_dx)[::-1])
linee_panno = unary_union([
    panno.buffer(.02).difference(occhiello),
    stroke(labbro_giu, [18, 24, 27, 28, 30, 32, 34, 34, 32, 28]),
    stroke(B((345, 368), (640, 262), (900, 126), (1150, 6)), [18, 24, 26, 28]),
    unary_union([
        stroke(petalo_sx, [13, 15, 16, 16, 16]), stroke(petalo_dx, [13, 15, 15]),
        stroke(ling_sx, [13, 16, 16, 16, 16]), stroke(ling_dx, [13, 15, 16, 16]),
        stroke(B((644, 170), (812, 64)), 16), stroke(B((812, 64), (846, 170)), 16),
        stroke(A((1200, 548), (1092, 640)), 15), stroke(B((474, 480), (474, 590)), 21),
    ]).difference(labbro),
    ellipse(A((727, 700))[0], 20, 52, -1), ellipse(A((805, 690))[0], 21, 52, -2),
]).intersection(panno.buffer(.006))
celle_panno = [
    (panno.buffer(.05), '#f4cdbf', '#f2c6b4', 'y', (.95, 1.5)),
    (Polygon(A((1250, 510), (1092, 640), (1106, 870), (1250, 870))), '#4fb9b1', '#45b0a9', 'y', (1.2, 1.5)),
    (Polygon(B((640, 170), (812, 64), (860, 200), (640, 280))), '#4fb9b1', '#57bdb4', 'y', (1.1, 1.3)),
    (Polygon(B((474, 440), (800, 440), (1100, 200), (1100, 720), (474, 720))), '#6fd0c4', '#5cc4ba', 'x', (0, .5)),
]
# pezzi gonfi: (forma, altezza, colore alto, colore basso)
gonfi = [
    (labbro.intersection(occhiello.buffer(.003)), .040, '#f25aa8', '#ef3f97'),
    (petalo.difference(labbro.buffer(.004)), .028, '#f47cba', '#ee4b9c'),
    (lingua.difference(labbro.buffer(.004)), .020, '#dc8fd4', '#cf84cf'),
]

# ------------------------------------------------------------------ ciuffo
foglia = Polygon(spline(A((768, 106), (880, 62), (980, 50), (1056, 74), (1094, 118), (1088, 170))) + spline(A((1088, 170), (1000, 152), (880, 130), (768, 106)))[1:-1])
ciuffo_nero = unary_union([
    Polygon(spline(A((728, 108), (800, 70), (885, 40), (975, 30), (1062, 52), (1120, 98), (1130, 150), (1092, 208), (1005, 246), (900, 258), (818, 257)))
            + spline(A((818, 243), (900, 237), (960, 224), (1030, 206), (1066, 182)))[1:] + spline(A((1066, 182), (980, 165), (880, 146), (736, 119)))[1:]),
    stroke(A((1096, 176), (1120, 205), (1160, 232), (1205, 242), (1236, 232), (1242, 214), (1230, 205)), [24, 17, 15, 14, 14, 15, 20]),
]).difference(foglia.buffer(-.004))

# occhi: centro, semiassi del bianco e dell'anello, pupilla (centro, raggio), luce
occhi = {
    'occhio_grande': dict(c=A((466, 408))[0], bianco=(146 * U, 177 * U), anello=(168 * U, 198 * U), pup=A((502, 402))[0], r=86 * U, luce=None, h=.105),
    'occhio_lato': dict(c=A((1300, 628))[0], bianco=(97 * U, 110 * U), anello=(111 * U, 124 * U), pup=A((1270, 600))[0], r=46 * U, luce=(-.18, .30, .2), h=.075),
}
