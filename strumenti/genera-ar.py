"""Genera i modelli AR delle tele: ar/operaN.glb (Android, Scene Viewer) e ar/operaN.usdz (iPhone, Quick Look).

Ogni tela è un telaio spesso 3,5 cm: davanti l'immagine, sui lati il bordo dell'immagine che "gira" come su una tela
vera, dietro tela grezza. Il retro sta a z=0 e la faccia guarda +Z, così si appoggia al muro. Misure in metri.

Uso:  pip install usd-core pillow  &&  python3 strumenti/genera-ar.py
Le misure (cm) stanno in TELE qui sotto e vanno tenute uguali a `cm` in index.html.
"""
import io, json, math, os, struct, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'ar')
DEPTH = 0.035  # spessore del telaio
EDGE = 0.008   # quanta immagine (in UV) finisce sui lati
BACK = (0.86, 0.82, 0.75)  # tela grezza

# n, file, cm [larghezza, altezza] (indicative finché Marco non manda le vere), ritaglio [su,destra,giù,sinistra], tonda
TELE = [
    dict(n=1, src='opera1-grande.jpg', cm=[100, 76], cr=[0, .012, 0, 0]),
    dict(n=2, src='opera2-grande.jpg', cm=[100, 96], cr=[0, .012, 0, 0]),
    dict(n=3, src='opera3-grande.jpg', cm=[140, 71]),
    dict(n=4, src='opera4-grande.webp', cm=[80, 80], round=True),
    dict(n=5, src='opera5-grande.jpg', cm=[100, 100], cr=[0, 0, .016, 0]),
    dict(n=6, src='opera6-grande.jpg', cm=[100, 100]),
    dict(n=7, src='opera7-grande.jpg', cm=[100, 100]),
]


def texture(t):
    im = Image.open(os.path.join(ROOT, 'img', t['src'])).convert('RGB')
    w, h = im.size
    ct, cr, cb, cl = t.get('cr', [0, 0, 0, 0])
    im = im.crop((round(cl * w), round(ct * h), round(w - cr * w), round(h - cb * h)))
    if max(im.size) > 2048:
        im.thumbnail((2048, 2048), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=88, optimize=True, progressive=False)
    return b.getvalue()


def box(W, H):
    """Due gruppi: 'front' (davanti + lati, con l'immagine) e 'back' (retro grezzo). Vertici non condivisi tra facce."""
    x0, x1, y0, y1, z0, z1 = -W / 2, W / 2, -H / 2, H / 2, 0.0, DEPTH
    e = EDGE
    front = []  # (pos, normal, uv) a quadrilateri, in senso antiorario visti da fuori
    # uv: v=0 in alto (convenzione glTF)
    front.append(([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1), [(0, 1), (1, 1), (1, 0), (0, 0)]))
    front.append(([(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], (1, 0, 0), [(1 - e, 1), (1, 1), (1, 0), (1 - e, 0)]))
    front.append(([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0), [(0, 1), (e, 1), (e, 0), (0, 0)]))
    front.append(([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], (0, 1, 0), [(0, e), (1, e), (1, 0), (0, 0)]))
    front.append(([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0), [(0, 1), (1, 1), (1, 1 - e), (0, 1 - e)]))
    back = [([(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], (0, 0, -1), [(0, 0)] * 4)]
    return quads(front), quads(back)


def disc(R, seg=128):
    z0, z1, e = 0.0, DEPTH, EDGE
    P, N, UV, I = [], [], [], []
    # faccia: ventaglio
    P.append((0, 0, z1)); N.append((0, 0, 1)); UV.append((.5, .5))
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg; c, s = math.cos(a), math.sin(a)
        P.append((R * c, R * s, z1)); N.append((0, 0, 1)); UV.append((.5 + .5 * c, .5 - .5 * s))
    for k in range(seg):
        I += [0, 1 + k, 2 + k]
    # bordo: anello del colore del bordo
    b = len(P)
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg; c, s = math.cos(a), math.sin(a)
        uv = (.5 + .5 * (1 - e) * c, .5 - .5 * (1 - e) * s)
        P += [(R * c, R * s, z1), (R * c, R * s, z0)]; N += [(c, s, 0)] * 2; UV += [uv, (.5 + .5 * c, .5 - .5 * s)]
    for k in range(seg):
        a, bb, c2, d = b + 2 * k, b + 2 * k + 1, b + 2 * k + 2, b + 2 * k + 3
        I += [a, bb, d, a, d, c2]
    front = (P, N, UV, I)
    P2, N2, UV2, I2 = [(0, 0, z0)], [(0, 0, -1)], [(0, 0)], []
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg
        P2.append((R * math.cos(a), R * math.sin(a), z0)); N2.append((0, 0, -1)); UV2.append((0, 0))
    for k in range(seg):
        I2 += [0, 2 + k, 1 + k]
    return front, (P2, N2, UV2, I2)


def quads(qs):
    P, N, UV, I = [], [], [], []
    for pts, n, uv in qs:
        b = len(P)
        P += pts; N += [n] * 4; UV += uv
        I += [b, b + 1, b + 2, b, b + 2, b + 3]
    return P, N, UV, I


# ───────── glTF binario ─────────
def glb(parts, jpg, path):
    bin_, views, accs = bytearray(), [], []

    def add(data, target=None):
        while len(bin_) % 4: bin_.append(0)
        views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(data), **({'target': target} if target else {})))
        bin_.extend(data)
        return len(views) - 1

    def acc(vals, typ, comp=5126, target=34962):
        flat = [c for v in vals for c in (v if isinstance(v, tuple) else (v,))]
        fmt = 'f' if comp == 5126 else 'I'
        v = add(struct.pack('<%d%s' % (len(flat), fmt), *flat), target)
        a = dict(bufferView=v, componentType=comp, count=len(vals), type=typ)
        if typ == 'VEC3':
            a['min'] = [min(p[i] for p in vals) for i in range(3)]; a['max'] = [max(p[i] for p in vals) for i in range(3)]
        accs.append(a)
        return len(accs) - 1

    prims = []
    for mat, (P, N, UV, I) in enumerate(parts):
        prims.append(dict(attributes=dict(POSITION=acc(P, 'VEC3'), NORMAL=acc(N, 'VEC3'), TEXCOORD_0=acc(UV, 'VEC2')),
                          indices=acc(I, 'SCALAR', 5125, 34963), material=mat))
    img = add(jpg)
    g = dict(asset=dict(version='2.0', generator='marco-bomben genera-ar.py'), scene=0, scenes=[dict(nodes=[0])],
             nodes=[dict(mesh=0, name='Tela')], meshes=[dict(primitives=prims)],
             materials=[dict(name='Dipinto', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.8)),
                        dict(name='Retro', pbrMetallicRoughness=dict(baseColorFactor=[*BACK, 1], metallicFactor=0, roughnessFactor=1))],
             textures=[dict(source=0, sampler=0)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
             images=[dict(bufferView=img, mimeType='image/jpeg')],
             accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(bin_))])
    while len(bin_) % 4: bin_.append(0)
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))


# ───────── USDZ per Quick Look ─────────
def usdz(parts, jpg, path, title):
    from pxr import Usd, UsdGeom, UsdShade, Sdf, Gf, Vt, UsdUtils
    tmp = os.path.join(OUT, '_tmp'); os.makedirs(tmp, exist_ok=True)
    tex = os.path.join(tmp, 'dipinto.jpg'); open(tex, 'wb').write(jpg)
    usdc = os.path.join(tmp, 'tela.usdc')
    st = Usd.Stage.CreateNew(usdc)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y); UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, '/Tela'); st.SetDefaultPrim(root.GetPrim())
    rp = root.GetPrim()
    # Quick Look: appendila a un piano verticale (il muro)
    rp.SetMetadata('apiSchemas', Sdf.TokenListOp.Create(prependedItems=['Preliminary_AnchoringAPI']))
    rp.CreateAttribute('preliminary:anchoring:type', Sdf.ValueTypeNames.Token, custom=False, variability=Sdf.VariabilityUniform).Set('plane')
    rp.CreateAttribute('preliminary:planeAnchoring:alignment', Sdf.ValueTypeNames.Token, custom=False, variability=Sdf.VariabilityUniform).Set('vertical')
    rp.SetAssetInfoByKey('name', title)

    def material(name, textured):
        m = UsdShade.Material.Define(st, f'/Tela/Materiali/{name}')
        sh = UsdShade.Shader.Define(st, f'/Tela/Materiali/{name}/PBR'); sh.CreateIdAttr('UsdPreviewSurface')
        sh.CreateInput('metallic', Sdf.ValueTypeNames.Float).Set(0.0)
        sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(.8 if textured else 1.0)
        if textured:
            rd = UsdShade.Shader.Define(st, f'/Tela/Materiali/{name}/uv'); rd.CreateIdAttr('UsdPrimvarReader_float2')
            rd.CreateInput('varname', Sdf.ValueTypeNames.String).Set('st')
            tx = UsdShade.Shader.Define(st, f'/Tela/Materiali/{name}/tex'); tx.CreateIdAttr('UsdUVTexture')
            tx.CreateInput('file', Sdf.ValueTypeNames.Asset).Set('dipinto.jpg')
            tx.CreateInput('sourceColorSpace', Sdf.ValueTypeNames.Token).Set('sRGB')
            tx.CreateInput('wrapS', Sdf.ValueTypeNames.Token).Set('clamp'); tx.CreateInput('wrapT', Sdf.ValueTypeNames.Token).Set('clamp')
            tx.CreateInput('st', Sdf.ValueTypeNames.Float2).ConnectToSource(rd.ConnectableAPI(), 'result')
            sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).ConnectToSource(tx.ConnectableAPI(), 'rgb')
        else:
            sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*BACK))
        m.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
        return m

    UsdGeom.Scope.Define(st, '/Tela/Materiali')
    mats = [material('Dipinto', True), material('Retro', False)]
    for k, (P, N, UV, I) in enumerate(parts):
        mesh = UsdGeom.Mesh.Define(st, f'/Tela/{"Davanti" if k == 0 else "Retro"}')
        mesh.CreatePointsAttr(Vt.Vec3fArray([Gf.Vec3f(*p) for p in P]))
        mesh.CreateFaceVertexCountsAttr(Vt.IntArray([3] * (len(I) // 3)))
        mesh.CreateFaceVertexIndicesAttr(Vt.IntArray(I))
        mesh.CreateSubdivisionSchemeAttr('none')
        mesh.CreateNormalsAttr(Vt.Vec3fArray([Gf.Vec3f(*n) for n in N])); mesh.SetNormalsInterpolation('vertex')
        pv = UsdGeom.PrimvarsAPI(mesh).CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex)
        pv.Set(Vt.Vec2fArray([Gf.Vec2f(u, 1 - v) for u, v in UV]))  # USD: v=0 in basso
        mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*[min(p[i] for p in P) for i in range(3)]), Gf.Vec3f(*[max(p[i] for p in P) for i in range(3)])]))
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mats[k])
    st.GetRootLayer().Save()
    if os.path.exists(path): os.remove(path)
    ok = UsdUtils.CreateNewARKitUsdzPackage(Sdf.AssetPath(usdc), path)
    for f in os.listdir(tmp): os.remove(os.path.join(tmp, f))
    os.rmdir(tmp)
    if not ok: sys.exit('usdz non creato: ' + path)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for t in TELE:
        W, H = t['cm'][0] / 100, t['cm'][1] / 100
        parts = disc(W / 2) if t.get('round') else box(W, H)
        jpg = texture(t)
        glb(parts, jpg, os.path.join(OUT, f"opera{t['n']}.glb"))
        usdz(parts, jpg, os.path.join(OUT, f"opera{t['n']}.usdz"), f"Marco Bomben, Opera {t['n']}")
        print(t['n'], t['cm'], 'ok', os.path.getsize(os.path.join(OUT, f"opera{t['n']}.glb")) // 1024, 'KB')
