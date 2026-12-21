"""Costruisce la mascotte in 3D da zero e la esporta in js/mascotte.glb.

  pip install bpy shapely scikit-image pillow
  python3 strumenti/mascotte/mascotte.py [--bozza] [--blend file.blend] [--out file.glb]

- forme.py: il disegno (linee, celle di colore) ricalcato sulla statuina originale.
- Corpo e tela: solidi smussati. Le linee nere sono geometria in rilievo, non texture: restano nitide da vicino.
- Braccia, mani e gambe: superfici implicite (capsule fuse tra loro), normali calcolate dalla formula.
- La texture contiene solo colori e ombre (occlusione), cotta con Cycles.
Nodi usati da js/mascotte.js: braccio_saluto, ciuffo, gamba_sx, gamba_dx, occhio_* (con dentro bulbo_*, pupilla_*, palpebra_*).
Assi: qui si lavora in x, y alto, z verso chi guarda; Blender vuole (x, -z, y).
"""
import json, os, struct, sys, tempfile
import numpy as np
import bpy
from mathutils.geometry import delaunay_2d_cdt
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon, Point
from shapely import contains_xy, distance, points
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve

QUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, QUI)
import forme as F

ROOT = os.path.dirname(os.path.dirname(QUI))
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
BOZZA = '--bozza' in sys.argv
OUT = arg('--out', os.path.join(ROOT, 'js', 'mascotte.glb'))
BLEND = arg('--blend', None)
LATO = 1024 if BOZZA else 2048
CAMPIONI = 16 if BOZZA else 96
TMP = tempfile.mkdtemp()

# profondita'
ZF, ZB = .20, -.28          # corpo
ZP = ZF + .075              # tela davanti
LINEA = .016                # rilievo delle linee

bpy.ops.wm.read_factory_settings(use_empty=True)
scena = bpy.context.scene


# ================================================================== geometria
def polys(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-5]


def anello(coords, passo, ccw):
    r = Polygon(coords).simplify(.0005).exterior
    q = np.array(r.segmentize(passo).coords)[:-1]
    keep = np.linalg.norm(q - np.roll(q, 1, 0), axis=1) > 4e-4
    q = q[keep]
    if r.is_ccw != ccw:
        q = q[::-1]
    e = np.roll(q, -1, 0) - q
    l = np.linalg.norm(e, axis=1, keepdims=True)
    e = e / l
    n = np.stack([e[:, 1], -e[:, 0]], 1)
    lp = np.roll(l, 1, 0)
    m = n * lp + np.roll(n, 1, 0) * l      # pesa di piu' il lato corto: normali buone sugli archi
    m /= np.linalg.norm(m, axis=1, keepdims=True)
    return q, m


giro = []            # posizione lungo il contorno di ogni vertice dell'ultimo solido (serve a stendere i fianchi)


def solido(g, z0, z1, b, passo=.05, giri=4, retro=True, tondo=True):
    """Estrude una forma piana con spigoli smussati a quarto di cerchio."""
    V, N, T = [], [], []; giro.clear()
    for p in polys(F.soft(g, b * 1.02) if tondo else g):
        rings = [anello(p.exterior.coords, passo, True)] + [anello(h.coords, passo, False) for h in p.interiors if Polygon(h).area > 2e-5]
        prof = [(b * (1 - np.cos(a)), z1 - b + b * np.sin(a), np.cos(a), np.sin(a)) for a in np.linspace(0, np.pi / 2, giri + 1)]
        low = [(b * (1 - np.cos(a)), z0 + b - b * np.sin(a), np.cos(a), -np.sin(a)) for a in np.linspace(0, np.pi / 2, giri + 1)][::-1] if retro else [(0, z0, 1, 0)]
        righe = low + prof
        capF, capB, ed = [], [], []
        for q, m in rings:
            n, base = len(q), len(V)
            per = np.r_[0, np.cumsum(np.linalg.norm(np.roll(q, -1, 0) - q, axis=1))]; giro.extend(list(per[:-1]) * len(righe))
            for d, z, c, s in righe:
                V += [(*(q[i] - m[i] * d), z) for i in range(n)]
                N += [(*(m[i] * c), s) for i in range(n)]
            for k in range(len(righe) - 1):
                for i in range(n):
                    a, bb = base + k * n + i, base + k * n + (i + 1) % n
                    T += [(a, bb, bb + n), (a, bb + n, a + n)]
            top = base + (len(righe) - 1) * n
            s0 = len(capF)
            capF += list(range(top, top + n)); capB += list(range(base, base + n))
            ed += [(s0 + i, s0 + (i + 1) % n) for i in range(n)]
        pts = [Vector(V[i][:2]) for i in capF]
        vv, _, ff, ov, _, _ = delaunay_2d_cdt(pts, ed, [], 0, 1e-7)
        for f in ff:
            c = np.mean([vv[i] for i in f], 0)
            if not _dentro(c, rings, pts):
                continue
            o = [ov[i][0] if ov[i] else None for i in f]
            if None in o or len(set(o)) < 3:
                continue
            a, b2, c2 = [np.array(V[capF[i]][:2]) for i in o]
            if np.cross(np.r_[b2 - a, 0], np.r_[c2 - a, 0])[2] < 0:
                o = o[::-1]
            T.append(tuple(capF[i] for i in o))
            if retro:
                T.append(tuple(capB[i] for i in o[::-1]))
    return np.array(V, float), np.array(N, float), np.array(T, int)


def _dentro(c, rings, pts):
    k, dentro = 0, False
    for q, _ in rings:
        r = np.array([pts[k + i] for i in range(len(q))]); k += len(q)
        x1, y1 = r.T; x2, y2 = np.roll(r, -1, 0).T
        s = (y1 > c[1]) != (y2 > c[1])
        with np.errstate(divide='ignore', invalid='ignore'):
            dentro ^= bool(np.count_nonzero(s & (c[0] < (x2 - x1) * (c[1] - y1) / (y2 - y1) + x1)) % 2)
    return dentro


def gonfio(g, z, h, passo=.022):
    """Cuscinetto: la forma di una membrana gonfiata (laplaciano costante, bordo fermo), poi radice per un fianco tondo."""
    V, N, T = [], [], []
    for p in polys(g):
        p = p.simplify(.0006); s = .004
        x0, y0, x1, y1 = p.buffer(3 * s).bounds
        gx, gy = np.meshgrid(np.arange(x0, x1, s), np.arange(y0, y1, s))
        dentro = contains_xy(p, gx, gy); k = -np.ones(dentro.shape, int); k[dentro] = np.arange(dentro.sum())
        n = dentro.sum(); A = lil_matrix((n, n)); A.setdiag(4)
        for a, b in ((k[:, :-1], k[:, 1:]), (k[:-1], k[1:])):
            m = (a >= 0) & (b >= 0); A[a[m], b[m]] = -1; A[b[m], a[m]] = -1
        u = np.zeros(dentro.shape); u[dentro] = spsolve(A.tocsc(), np.ones(n)); u /= u.max()
        leggi = lambda f, xy: map_coordinates(f, [(xy[:, 1] - y0) / s, (xy[:, 0] - x0) / s], order=1, mode='nearest')
        q = np.array(p.exterior.segmentize(passo).coords)[:-1]
        hx, hy = np.meshgrid(np.arange(x0, x1, passo), np.arange(y0, y1, passo * .87)); hx[1::2] += passo / 2
        c = np.stack([hx.ravel(), hy.ravel()], 1); c = c[contains_xy(p.buffer(-.024), c[:, 0], c[:, 1])]
        for d in (.004, .012):      # anelli fitti vicino al bordo, dove la curva e' piu' ripida
            for r in polys(p.buffer(-d)):
                c = np.vstack([np.array(r.exterior.segmentize(passo).coords)[:-1], c])
        al = np.vstack([q, c]); nq = len(q)
        vv, _, ff, *_ = delaunay_2d_cdt([Vector(a) for a in al], [(i, (i + 1) % nq) for i in range(nq)], [], 1, 1e-7)
        xy = np.array([tuple(v) for v in vv])
        uu = np.clip(leggi(u, xy), 0, 1); bordo = distance(points(xy), p.exterior) < 1e-5; uu[bordo] = 0
        dy, dx = np.gradient(gaussian_filter(u, 1), s)
        f = h / (2 * np.sqrt(np.maximum(uu, .06)))
        nn = np.stack([-f * leggi(dx, xy), -f * leggi(dy, xy), np.ones(len(xy))], 1)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        o = len(V)
        V += [(*a, z + h * b) for a, b in zip(xy, np.sqrt(uu))]; N += [tuple(a) for a in nn]
        for t in ff:
            a, b, c3 = xy[list(t)][:3]
            T.append(tuple(o + i for i in (t if np.cross(np.r_[b - a, 0], np.r_[c3 - a, 0])[2] > 0 else t[::-1])))
    return np.array(V), np.array(N), np.array(T)


# ------------------------------------------------------------------ superfici implicite
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def caps(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def ell(p, c, r):
    r = np.array(r, float); q = (p - np.array(c, float))
    k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / r ** 2, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def tubo(p, pts, r):
    """Tubo a raggio variabile lungo una curva."""
    q = np.array(F.spline(pts, 6)); rr = np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(r)), r)
    d = None
    for i in range(len(q) - 1):
        e = caps(p, q[i], q[i + 1], rr[i], rr[i + 1])
        d = e if d is None else smin(d, e, .02)
    return d


def pelle(f, lo, hi, h):
    """Superficie zero di f a maglia uniforme (l'ombra sui vertici resta morbida), con le normali del gradiente."""
    h = max(h, .024) if BOZZA else h
    ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    V, T, _, _ = marching_cubes(np.stack([f(s) for s in g]), 0, spacing=(h,) * 3)
    V = V + np.array(lo)

    def gr(V):
        n = np.stack([f(V + d) - f(V - d) for d in np.eye(3) * .003], -1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    for _ in range(2):
        V = V - gr(V) * f(V)[:, None] * .9
    # salda i vertici quasi coincidenti: via i triangoli a scheggia
    k = cKDTree(V); rid = np.arange(len(V))
    for a, b in sorted(map(tuple, k.query_pairs(h * .3))):
        if rid[a] == a and rid[b] == b: rid[b] = a
    T = rid[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    u, inv = np.unique(T, return_inverse=True); V = V[u]; T = inv.reshape(-1, 3); N = gr(V)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    if np.mean(np.sum(np.cross(b - a, c - a) * N[T[:, 0]], 1) > 0) < .5:
        T = T[:, ::-1]
    return V, N, T


p3 = lambda x, y, z: (*F.P(x, y), z)
SPALLA = p3(278, 676, -.03)
POLSO = p3(172, 520, .06)


def f_manica(p):
    d = tubo(p, [p3(330, 660, -.04), SPALLA, p3(200, 672, 0), p3(166, 608, .04), POLSO], [.125, .13, .148, .150, .142])
    a = np.array(POLSO); n = a - np.array(p3(166, 608, .04)); n /= np.linalg.norm(n)
    taglio = (p - a) @ n - .012
    return -smin(-d, -taglio, .022)          # polsino tagliato e arrotondato


def f_mano(p):
    d = ell(p, p3(166, 470, .075), (.158, .142, .098))
    d = smin(d, caps(p, p3(172, 545, .055), p3(168, 490, .07), .112, .112), .05)
    d = smin(d, ell(p, p3(205, 478, .115), (.075, .098, .075)), .03)     # base del pollice
    d = smin(d, ell(p, p3(126, 482, .112), (.062, .088, .062)), .035)    # bordo della mano
    dita = [(p3(112, 452, .08), p3(68, 420, .09), .050, .043),
            (p3(128, 424, .075), p3(100, 361, .085), .052, .047),
            (p3(163, 412, .075), p3(153, 343, .085), .054, .050),
            (p3(203, 420, .075), p3(216, 344, .085), .055, .050),
            (p3(214, 468, .09), p3(262, 414, .115), .064, .050)]
    dd = None
    for a, b, r0, r1 in dita:
        e = caps(p, a, b, r0, r1)
        dd = e if dd is None else smin(dd, e, .012)
    return smin(d, dd, .032)


def f_presa(p):
    d = tubo(p, [p3(760, 690, -.05), p3(835, 692, -.04), p3(902, 748, -.01), p3(934, 842, .05), p3(916, 912, .12), p3(885, 948, .165)],
             [.120, .128, .140, .134, .120, .112])
    m = ell(p, p3(868, 962, .20), (.125, .125, .095))
    m = smin(m, caps(p, p3(900, 925, .15), p3(872, 965, .19), .105, .10), .05)
    dita = [([p3(866, 912, .235), p3(822, 912, .300), p3(787, 938, .287)], .058, .050),
            ([p3(868, 950, .240), p3(836, 970, .305), p3(804, 990, .287)], .057, .050),
            ([p3(884, 982, .225), p3(864, 1002, .270), p3(840, 1019, .255)], .052, .046),
            ([p3(906, 990, .19), p3(894, 1010, .225), p3(876, 1022, .215)], .046, .041)]
    dd = None
    for q, r0, r1 in dita:
        e = tubo(p, q, [r0, r1])
        dd = e if dd is None else smin(dd, e, .018)
    m = smin(m, dd, .028)
    # pollice, dietro lo spigolo
    return smin(d, m, .06)


def f_gamba(sx):
    if sx:
        top, cav, tal, pun, lat = p3(405, 930, -.05), p3(404, 1130, -.05), p3(440, 1262, -.04), p3(300, 1268, .23), 1
    else:
        top, cav, tal, pun, lat = p3(668, 960, -.05), p3(672, 1130, -.05), p3(645, 1262, -.04), p3(785, 1272, .23), -1

    def f(p):
        d = tubo(p, [top, p3((top[0] + cav[0]) / 2 * F.K + F.X0, 1040, -.05), cav], [.172, .176, .192])
        s = smin(ell(p, tal, (.205, .195, .235)), ell(p, pun, (.225, .205, .265)), .16)
        s = smin(s, ell(p, [(a + b) / 2 for a, b in zip(tal, pun)], (.24, .20, .25)), .10)
        d = smin(d, s, .085)
        return -smin(-d, (p[..., 1] - .0), .055)     # suola piatta col bordo tondo
    return f


# ================================================================== oggetti
materiali = {}


def mat(nome, rgb=None, rough=.4, **k):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    if rgb:
        b.inputs['Base Color'].default_value = (*lin(rgb), 1)
    for a, v in k.items():
        b.inputs[a.replace('_', ' ')].default_value = v
    materiali[nome] = m
    return m


def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))


dipinta = mat('dipinta', None, .5)      # corpo e tela: colori e ombre nella texture
vinile = mat('vinile', None, .5)        # braccia, gambe, palpebre: colori e ombre sui vertici
nero = mat('nero', '#120d12', .3, Coat_Weight=.6, Coat_Roughness=.15)
bianco = mat('bianco', '#f7f3ee', .28, Coat_Weight=.6, Coat_Roughness=.1)


def oggetto(nome, pezzi, perno=(0, 0, 0), padre=None):
    """pezzi: [(V, N, T, materiale, colore)] ; colore = ('img', chiave) o (alto, basso, y0, y1)."""
    V = np.vstack([p[0] for p in pezzi]) - np.array(perno)
    N = np.vstack([p[1] for p in pezzi]); off = np.cumsum([0] + [len(p[0]) for p in pezzi])
    T = np.vstack([p[2] + o for p, o in zip(pezzi, off)])
    bl = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
    me = bpy.data.meshes.new(nome); me.from_pydata(bl(V).tolist(), [], T.tolist())
    me.polygons.foreach_set('use_smooth', [True] * len(T))
    mats = []
    idx = []
    for p in pezzi:
        if p[3] not in mats:
            mats.append(p[3]); me.materials.append(p[3])
        idx += [mats.index(p[3])] * len(p[2])
    me.polygons.foreach_set('material_index', idx)
    # colore di partenza per vertice (letto solo dalla cottura)
    col = np.ones((len(V), 4))
    for p, o in zip(pezzi, off):
        c = p[4] if len(p) > 4 else None
        if c is None:
            continue
        P = p[0]
        if c[0] == 'img':
            im, (x0, y1, s) = immagini[c[1]]
            px = np.clip(((P[:, 0] - x0) * s).astype(int), 0, im.shape[1] - 1); py = np.clip(((y1 - P[:, 1]) * s).astype(int), 0, im.shape[0] - 1)
            col[o:o + len(P), :3] = im[py, px]
        else:
            t = np.clip((P[:, 1] - c[3]) / (c[2] - c[3]), 0, 1)[:, None]
            t = t * t * (3 - 2 * t)
            col[o:o + len(P), :3] = np.array(lin(c[0])) * t + np.array(lin(c[1])) * (1 - t)
    a = me.color_attributes.new('base', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', col.ravel())
    # coordinate piane per proiettare il disegno
    uv = me.uv_layers.new(name='piana'); W = V + np.array(perno)
    li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li)
    ch = next((p[4][1] for p in pezzi if len(p) > 4 and p[4] and p[4][0] == 'img'), None)
    if ch:
        im, (x0, y1, s) = immagini[ch]
        quv = np.stack([(W[:, 0] - x0) * s / im.shape[1], 1 - (y1 - W[:, 1]) * s / im.shape[0]], 1)
        uv.data.foreach_set('uv', quv[li].ravel())
    ob = bpy.data.objects.new(nome, me); scena.collection.objects.link(ob)
    x, y, z = perno; ob.location = (x, -z, y)
    if padre:
        ob.parent = padre
    ob['_n'] = 1
    normali[nome] = bl(N)
    return ob


normali, immagini = {}, {}


def dipinto(chiave, celle, g):
    """Le celle di colore del disegno, con sfumature e una grana leggera da tela."""
    x0, y0, x1, y1 = g.buffer(.06).bounds; s = 700
    w, h = int((x1 - x0) * s), int((y1 - y0) * s)
    X, Y = np.meshgrid(x0 + (np.arange(w) + .5) / s, y1 - (np.arange(h) + .5) / s)
    out = np.zeros((h, w, 3))
    for f, c0, c1, asse, (a, b) in celle:
        m = Image.new('L', (w, h)); d = ImageDraw.Draw(m)
        for p in polys(f):
            d.polygon([((x - x0) * s, (y1 - y) * s) for x, y in p.exterior.coords], fill=255)
        t = np.clip(((X if asse == 'x' else Y) - a) / (b - a), 0, 1)
        if asse == 'x':
            t = np.clip(t + (Y - 1.5) * -.12, 0, 1)
            c0, c1 = c0, c1
        t = (t * t * (3 - 2 * t))[..., None]
        out = np.where(np.array(m)[..., None] > 127, np.array(lin(c0)) * (1 - t) + np.array(lin(c1)) * t, out)
    rng = np.random.default_rng(3)
    macchie = np.array(Image.fromarray((rng.random((h // 60 + 2, w // 60 + 2)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC)) / 255 - .5
    out = np.clip(out * (1 + .07 * macchie[..., None]), 0, 1)
    immagini[chiave] = (out, (x0, y1, s))


def sfera(c, r, z, fino=np.pi / 2, n=32, m=12):
    """Calotta di ellissoide schiacciata sul piano z (per gli occhi)."""
    V, N, T = [], [], []
    for i in range(m + 1):
        a = fino * i / m
        for j in range(n):
            b = 2 * np.pi * j / n
            u = np.array([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)])
            V.append(u * r + [*c, z]); N.append(u / r / np.linalg.norm(u / r))
    for i in range(m):
        for j in range(n):
            a, b, k, l = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n
            T += ([(a, k, l)] if i == 0 else [(a, k, l), (a, l, b)])
    return np.array(V), np.array(N), np.array(T)


def ciambella(c, ri, ro, z, h, n=64, m=10):
    """Anello nero tondo attorno all'occhio."""
    V, N, T = [], [], []
    for i in range(m + 1):
        a = np.pi * i / m
        for j in range(n):
            b = 2 * np.pi * j / n; cs = np.array([np.cos(b), np.sin(b)])
            med, sp = (np.array(ri) + ro) / 2, (np.array(ro) - ri) / 2
            q = cs * (med + sp * np.cos(a)); V.append((*(q + c), z + h * np.sin(a) ** .8))
            nn = np.array([*(cs * np.cos(a) / sp.mean()), np.sin(a) / h]); N.append(nn / np.linalg.norm(nn))
    for i in range(m):
        for j in range(n):
            a, b, k, l = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n
            T += [(a, b, l), (a, l, k)]
    return np.array(V), np.array(N), np.array(T)


dipinto('corpo', F.celle_corpo, F.corpo)
dipinto('panno', F.celle_panno, F.panno)

corpo = oggetto('corpo', [(*solido(F.corpo, ZB, ZF, .030, giri=5), dipinta, ('img', 'corpo'))]); giro_corpo = list(giro)
panno = oggetto('tela', [(*solido(F.panno, ZF - .02, ZP, .014, retro=False), dipinta, ('img', 'panno'))]); giro_panno = list(giro)
linee = oggetto('linee', [
    (*solido(F.cornice, ZF - .055, ZF + LINEA, .007, giri=3), nero),
    (*solido(F.linee_corpo, ZB + .02, ZF + LINEA - .001, .0055, giri=3), nero),
    (*solido(F.linee_panno, ZF - .02, ZP + LINEA, .0055, giri=3, retro=False), nero)])
rilievi = oggetto('rilievi', [(*gonfio(g, ZP - .001, h, .035 if BOZZA else .022), dipinta, (a, b, g.bounds[3], g.bounds[1])) for g, h, a, b in F.gonfi])
ROSA, ROSA2, ACQUA, ACQUA2 = '#f18bb0', '#e2688f', '#74c6be', '#4d9f9f'
manica = oggetto('braccio_saluto', [
    (*pelle(f_manica, (-.98, 1.0, -.25), (-.30, 1.75, .26), .021), vinile, (ACQUA, ACQUA2, 1.75, 1.15)),
    (*pelle(f_mano, (-1.02, 1.5, -.12), (-.48, 2.10, .27), .0125), vinile, ('#f389b4', '#e9709c', 2.0, 1.55))], SPALLA)
presa = oggetto('braccio_presa', [(*pelle(f_presa, (.30, .58, -.25), (.95, 1.55, .42), .0115), vinile, (ROSA, ROSA2, 1.45, .65))])
gsx = oggetto('gamba_sx', [(*pelle(f_gamba(1), (-.75, -.03, -.34), (.05, .86, .56), .025), vinile, (ACQUA2, ACQUA, .75, .30))], p3(405, 960, -.05))
gdx = oggetto('gamba_dx', [(*pelle(f_gamba(0), (-.05, -.03, -.34), (.78, .80, .56), .025), vinile, (ROSA2, ROSA, .75, .30))], p3(668, 990, -.05))
pc = p3(815, 325, ZF - .02)
ciuffo = oggetto('ciuffo', [(*solido(F.ciuffo_nero, ZF - .055, ZF + .045, .0058, giri=3), nero),
                            (*solido(F.foglia.buffer(.004), ZF - .035, ZF + .025, .010, giri=3), bianco)], pc)

for nome, o in F.occhi.items():
    lato = nome.split('_')[1]; c = np.array(o['c']); rx, ry = o['bianco']; h = o['h']
    z = ZF + (.012 if lato == 'grande' else -.002)
    radice = oggetto(nome, [(*ciambella(c, np.array(o['bianco']) * .96, np.array(o['anello']), ZF - .01, z - ZF + .062), nero)], (*c, z))
    # dentro "bulbo" tutto e' una sfera di raggio 1 schiacciata: pupilla e palpebra girano e restano aderenti
    bulbo = bpy.data.objects.new('bulbo_' + lato, None); scena.collection.objects.link(bulbo); bulbo.parent = radice
    bulbo.scale = (rx, h, ry)
    oggetto('sclera_' + lato, [(*sfera((0, 0), np.array([1., 1, 1]), 0, n=48), bianco)], padre=bulbo)
    # pupilla: calotta sulla sfera, gia' corretta per risultare tonda
    ax, ay = o['r'] / rx, o['r'] / ry
    pz = []
    n, m = 40, 8

    def disco(ax, ay, R, cx=0, cy=0):
        V, T = [], []
        for i in range(m + 1):
            for j in range(n):
                b = 2 * np.pi * j / n; x, y = cx + ax * i / m * np.cos(b), cy + ay * i / m * np.sin(b)
                V.append((x, y, np.sqrt(max(0, 1 - x * x - y * y))))
        for i in range(m):
            for j in range(n):
                a, b, k, l = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n
                T += ([(a, k, l)] if i == 0 else [(a, k, l), (a, l, b)])
        V = np.array(V); return V * R, V, np.array(T)
    pz.append((*disco(ax, ay, 1.012), nero))
    if o['luce']:
        lx, ly, lr = o['luce']; pz.append((*disco(ax * lr, ay * lr, 1.022, ax * lx * 1.6, ay * ly * 1.6), bianco))
    pup = oggetto('pupilla_' + lato, pz, padre=bulbo)
    d = (np.array(o['pup']) - c) / (rx, ry)
    pup['sguardo'] = [float(d[0]), float(d[1])]
    # palpebra: mezza sfera, a riposo nascosta dietro
    V, N, T = sfera((0, 0), np.array([1.035] * 3), 0, n=40)
    pal = oggetto('palpebra_' + lato, [(V, N, T, vinile, ('#ef8cc4', '#ea7fba', 1, -1))], padre=bulbo)
    pal['chiusa'] = 1

# ================================================================== uv e cottura
bpy.context.view_layer.update()
tutti = [o for o in scena.objects if o.type == 'MESH']
for o in tutti:
    o.data.normals_split_custom_set_from_vertices(normali[o.name].tolist())
usa = lambda m: [o for o in tutti if m.name in [k.name for k in o.data.materials]]
con_img, con_vert = usa(dipinta), usa(vinile)
palpebre = [o for o in con_vert if o.name.startswith('palpebra')]


def scegli(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def stendi(o, contorno=None, isola=0):
    """Fronte e retro in piano, i fianchi come una striscia tagliata a pezzi: poche isole grandi, niente schegge."""
    me = o.data; W = np.array([v.co[:] for v in me.vertices]); uv = me.uv_layers.new(name='UVMap'); me.uv_layers.active = uv
    if contorno is not None:
        per = max(contorno) + 1e-6
    for t in me.polygons:
        i = list(t.vertices); nz = -t.normal[1]
        if contorno is None or abs(nz) > .5:
            q = W[i][:, [0, 2]] * [1 if nz > 0 else -1, 1]; k = 0 if nz > 0 else 1
        else:
            c = np.array([contorno[a] for a in i])
            if np.ptp(c) > per / 2: c = np.where(c < per / 2, c + per, c)
            k = 2 + int(np.mean(c) // .85); q = np.stack([c, -W[i][:, 1]], 1)
        for l, a in zip(t.loop_indices, q):
            uv.data[l].uv = (a[0] + 10 * k, a[1] + isola)


stendi(corpo, giro_corpo); stendi(panno, giro_panno, 10); stendi(rilievi, None, 20)
scegli(con_img)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=.006, scale=True)
bpy.ops.object.mode_set(mode='OBJECT')
tex = bpy.data.images.new('mascotte_colore', LATO, LATO)


def ombra(m):
    """Colore di partenza con l'occlusione: l'ombra scurisce e satura (colore ^ (2 - ao)), non ingrigisce."""
    nt = m.node_tree; nd, lk = nt.nodes, nt.links; prima = set(nd)
    ao = nd.new('ShaderNodeAmbientOcclusion'); ao.samples = 1; ao.inputs['Distance'].default_value = .38
    inv = nd.new('ShaderNodeMath'); inv.operation = 'MULTIPLY_ADD'; inv.inputs[1].default_value = -.7; inv.inputs[2].default_value = 1.7
    gam = nd.new('ShaderNodeGamma'); mul = nd.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; em = nd.new('ShaderNodeEmission')
    sc = nd.new('ShaderNodeMapRange'); sc.inputs[3].default_value = .55; sc.inputs[4].default_value = 1
    lk.new(ao.outputs['AO'], inv.inputs[0]); lk.new(inv.outputs[0], gam.inputs[1]); lk.new(ao.outputs['AO'], sc.inputs[0])
    lk.new(gam.outputs[0], mul.inputs[0]); lk.new(sc.outputs[0], mul.inputs['Scale']); lk.new(mul.outputs[0], em.inputs[0])
    lk.new(em.outputs[0], nd['Material Output'].inputs[0])
    base = nd.new('ShaderNodeVertexColor'); base.layer_name = 'base'
    dis = nd.new('ShaderNodeTexImage'); dis.extension = 'EXTEND'; un = nd.new('ShaderNodeUVMap'); un.uv_map = 'piana'; lk.new(un.outputs[0], dis.inputs[0])
    entra = lambda img: (setattr(dis, 'image', img), lk.new(dis.outputs[0], gam.inputs[0])) if img else lk.new(base.outputs[0], gam.inputs[0])

    def fine():
        for n in set(nd) - prima: nd.remove(n)
        lk.new(nd['Principled BSDF'].outputs[0], nd['Material Output'].inputs[0])
    return entra, fine


bersaglio = dipinta.node_tree.nodes.new('ShaderNodeTexImage'); bersaglio.image = tex
uvn = dipinta.node_tree.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UVMap'; dipinta.node_tree.links.new(uvn.outputs[0], bersaglio.inputs[0])
dipinta.node_tree.nodes.active = bersaglio
scena.render.engine = 'CYCLES'; scena.cycles.device = 'CPU'; scena.cycles.samples = CAMPIONI
scena.render.bake.margin = 10; scena.render.bake.use_clear = False
for o in palpebre:
    o.hide_render = True        # chiuse coprirebbero gli occhi: niente ombra da loro
entra, fine = ombra(dipinta)
for obs, k in (([corpo], 'corpo'), ([panno], 'panno'), ([rilievi], None)):
    img = None
    if k:
        a = immagini[k][0]; img = bpy.data.images.new('d_' + k, a.shape[1], a.shape[0], float_buffer=True); img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(np.concatenate([a[::-1], np.ones((*a.shape[:2], 1))], 2).astype('f4').ravel())
    entra(img); scegli(obs); bpy.ops.object.bake(type='EMIT')
fine()
entra, fine = ombra(vinile); entra(None)
scena.cycles.samples = CAMPIONI * 5
arti = [o for o in con_vert if o not in palpebre]
for o in con_vert:
    a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    b = np.empty(len(a.data) * 4, 'f4'); o.data.color_attributes['base'].data.foreach_get('color', b); a.data.foreach_set('color', b)
    o.data.color_attributes.active_color = a
for o in arti:
    scegli([o]); bpy.ops.object.bake(type='EMIT', target='VERTEX_COLORS')
    # la cottura sui vertici lascia qualche punto scuro: mediana sui vicini, poi due passate morbide
    me = o.data; n = len(me.vertices); d = me.color_attributes['Color'].data
    c = np.empty(n * 4, 'f4'); d.foreach_get('color', c); c = c.reshape(-1, 4)
    e = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', e); e = np.vstack([e.reshape(-1, 2), e.reshape(-1, 2)[:, ::-1]])
    vic = np.split(e[np.argsort(e[:, 0], kind='stable')][:, 1], np.cumsum(np.bincount(e[:, 0], minlength=n))[:-1])
    for _ in range(2):
        c = np.array([np.median(c[np.r_[i, v]], 0) for i, v in enumerate(vic)], 'f4')
    for _ in range(2):
        c = np.array([(c[i] + c[v].mean(0)) / 2 if len(v) else c[i] for i, v in enumerate(vic)], 'f4')
    d.foreach_set('color', c.ravel())
fine()
for o in palpebre:
    o.hide_render = False
buf = np.empty(LATO * LATO * 4, 'f4'); tex.pixels.foreach_get(buf)
img = Image.fromarray((np.clip(buf.reshape(LATO, LATO, 4)[::-1, :, :3], 0, 1) * 255 + .5).astype('uint8')).filter(ImageFilter.MedianFilter(3))
jpg = os.path.join(TMP, 'colore.jpg'); img.save(jpg, quality=88, subsampling=0)
dipinta.node_tree.links.new(bersaglio.outputs[0], dipinta.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
vc = vinile.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; vinile.node_tree.links.new(vc.outputs[0], vinile.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
tex.filepath_raw = jpg; tex.source = 'FILE'; tex.filepath = jpg; tex.reload()

# ================================================================== glb compatto
# scritto a mano: posizioni a 16 bit e normali a 8 (KHR_mesh_quantization, letta da three.js senza decoder)
nodi, mesh, acc, bv, bins = [], [], [], [], bytearray()
nomi_mat = [dipinta.name, vinile.name, nero.name, bianco.name]


def vista(b, target=None, passo=None):
    while len(bins) % 4: bins.append(0)
    v = dict(buffer=0, byteOffset=len(bins), byteLength=len(b))
    if target: v['target'] = target
    if passo: v['byteStride'] = passo
    bins.extend(b); bv.append(v); return len(bv) - 1


def scrivi(o):
    """Una mesh per oggetto; i vertici sono quantizzati nel cubo che la contiene (scala sul nodo figlio)."""
    me = o.data; me.calc_loop_triangles(); L = len(me.loops)
    vi = np.empty(L, int); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]
    no = normali[o.name][vi]
    gl = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    P, N = gl(co), gl(no)
    uv = np.zeros((L, 2))
    if 'UVMap' in me.uv_layers:
        u = np.empty(L * 2); me.uv_layers['UVMap'].data.foreach_get('uv', u); uv = u.reshape(-1, 2) * [1, -1] + [0, 1]
    tr = np.array([t.loops[:] for t in me.loop_triangles]); mi = np.array([t.material_index for t in me.loop_triangles])
    cv = np.zeros((L, 4), '<u2')
    if 'Color' in me.color_attributes:
        c = np.empty(len(me.vertices) * 4, 'f4'); me.color_attributes['Color'].data.foreach_get('color', c); cv = np.round(np.clip(c.reshape(-1, 4), 0, 1) * 65535).astype('<u2')[vi]; cv[:, 3] = 65535
    cen = (P.max(0) + P.min(0)) / 2; mez = float((P.max(0) - P.min(0)).max() / 2)
    q = np.round((P - cen) / mez * 32767).astype('<i2'); nn = np.round(N / np.linalg.norm(N, axis=1, keepdims=True) * 127).astype('i1'); qu = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')
    prims = []
    for k, m in enumerate(me.materials):
        t = tr[mi == k]
        if not len(t): continue
        tx, vx = m.name == dipinta.name, m.name == vinile.name
        rec = np.zeros(L, dtype=[('p', '<i2', 4), ('n', 'i1', 4)] + [('t', '<u2', 2)] * tx + [('c', '<u2', 4)] * vx)
        rec['p'][:, :3] = q; rec['n'][:, :3] = nn
        if tx: rec['t'] = qu
        if vx: rec['c'] = cv
        usati = np.unique(t); ru, inv_ = np.unique(rec[usati], return_inverse=True)
        mp = np.zeros(L, int); mp[usati] = inv_; ix = mp[t]
        # ordine dei vertici per prima apparizione: file piu' comprimibile, cache migliore
        _, first = np.unique(ix.ravel(), return_index=True); ordv = ix.ravel()[np.sort(first)]; rk = np.empty(len(ru), int); rk[ordv] = np.arange(len(ordv)); ru = ru[ordv]; ix = rk[ix]
        b = vista(ru.tobytes(), 34962, ru.dtype.itemsize); n = len(ru)
        i0 = len(acc)
        acc.append(dict(bufferView=b, byteOffset=0, componentType=5122, normalized=True, count=n, type='VEC3',
                        min=ru['p'][:, :3].min(0).tolist(), max=ru['p'][:, :3].max(0).tolist()))
        acc.append(dict(bufferView=b, byteOffset=8, componentType=5120, normalized=True, count=n, type='VEC3'))
        at = dict(POSITION=i0, NORMAL=i0 + 1)
        if tx:
            acc.append(dict(bufferView=b, byteOffset=12, componentType=5123, normalized=True, count=n, type='VEC2')); at['TEXCOORD_0'] = i0 + 2
        if vx:
            acc.append(dict(bufferView=b, byteOffset=12, componentType=5123, normalized=True, count=n, type='VEC4')); at['COLOR_0'] = i0 + 2
        corto = n < 65536
        acc.append(dict(bufferView=vista(ix.astype('<u2' if corto else '<u4').tobytes(), 34963), componentType=5123 if corto else 5125, count=ix.size, type='SCALAR'))
        prims.append(dict(attributes=at, indices=len(acc) - 1, material=nomi_mat.index(m.name)))
    mesh.append(dict(name=o.name, primitives=prims))
    return len(mesh) - 1, cen.tolist(), mez, len(tr)


tot = 0


def nodo(o):
    global tot
    n = dict(name=o.name); i = len(nodi); nodi.append(n); figli = []
    x, y, z = o.location
    if any(o.location): n['translation'] = [x, z, -y]
    if o.type == 'EMPTY': n['scale'] = [o.scale[0], o.scale[2], o.scale[1]]
    if 'sguardo' in o: n['extras'] = dict(sguardo=list(o['sguardo']))
    if o.type == 'MESH':
        m, cen, mez, t = scrivi(o); tot += t
        nodi.append(dict(name=o.name + '_forma', mesh=m, translation=cen, scale=[mez] * 3)); figli.append(len(nodi) - 1)
    figli += [nodo(c) for c in sorted(o.children, key=lambda c: c.name)]
    if figli: n['children'] = figli
    return i


radici = [nodo(o) for o in sorted(scena.objects, key=lambda o: o.name) if not o.parent]
iv = vista(open(jpg, 'rb').read())
g = dict(asset=dict(version='2.0', generator='strumenti/mascotte/mascotte.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'],
         scene=0, scenes=[dict(nodes=radici)], nodes=nodi, meshes=mesh, accessors=acc, bufferViews=bv,
         images=[dict(bufferView=iv, mimeType='image/jpeg', name='mascotte_colore')], samplers=[dict(magFilter=9729, minFilter=9987)], textures=[dict(source=0, sampler=0)],
         materials=[dict(name='dipinta', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.5)),
                    dict(name='vinile', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.5)),
                    dict(name='nero', pbrMetallicRoughness=dict(baseColorFactor=[*map(float, lin('#120d12')), 1], metallicFactor=0, roughnessFactor=.3)),
                    dict(name='bianco', pbrMetallicRoughness=dict(baseColorFactor=[*map(float, lin('#f7f3ee')), 1], metallicFactor=0, roughnessFactor=.28))])
while len(bins) % 4: bins.append(0)
g['buffers'] = [dict(byteLength=len(bins))]
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
with open(OUT, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(bins)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(bins), b'BIN\0') + bins)
print('scritto', OUT, os.path.getsize(OUT) // 1024, 'KB', tot, 'triangoli;', {m['name']: sum(acc[p['indices']]['count'] // 3 for p in m['primitives']) for m in mesh})
if BLEND:
    for o in scena.objects:       # a riposo: pupille al loro posto, palpebre aperte
        if 'sguardo' in o:
            x, y = o['sguardo']; o.rotation_euler = (np.arcsin(-y), 0, np.arcsin(x))
        if 'chiusa' in o:
            o.rotation_euler = (np.pi, 0, 0)
    tex.pack(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(BLEND), compress=True)
