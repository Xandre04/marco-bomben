"""Una pagina per ogni opera, con la sua anteprima per WhatsApp, Instagram e Google.

Legge le sette tele dalla riga `const works=[` di index.html e scrive:
  opere/<titolo>/index.html   pagina con titolo, descrizione e immagine dell'opera; chi la apre va subito alla tela nel sito
  img/og/<titolo>.jpg         anteprima 1200 x 630 (la tela su fondo scuro, con titolo e firma)
  sitemap.xml, robots.txt     per i motori di ricerca

Se cambi titoli, misure o immagini delle sette tele, rifallo:
  pip install pillow fonttools brotli
  python3 strumenti/genera-condivisione.py
"""
import html, io, json, os, re, unicodedata
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

SITO = 'https://mbomben.com'
QUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROMANI = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6, 'VII': 7}


def opere():
    src = open(os.path.join(QUI, 'index.html'), encoding='utf-8').read()
    blocco = re.search(r'const works=\[(.*?)\];', src, re.S).group(1)
    out = []
    for riga in re.findall(r'\{(.*?)\}(?=,\s*\{|\s*$)', blocco.strip(), re.S):
        campo = lambda k: (re.search(k + r':"([^"]*)"', riga) or [None, None])[1]
        cm = re.search(r'cm:\[(\d+),(\d+)\]', riga)
        out.append({'t': campo('t'), 'm': campo('m'), 'p': campo('p'), 'alt': campo('alt'), 'x': campo('x'),
                    'cm': [int(cm[1]), int(cm[2])] if cm else None, 'round': 'round:1' in riga})
    return out


def slug(t):
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def font(peso):
    # il font del sito (variabile) fissato al peso voluto
    f = TTFont(os.path.join(QUI, 'fonts', 'bricolage-latin.woff2'))
    f.flavor = None
    from fontTools.varLib.instancer import instantiateVariableFont
    f = instantiateVariableFont(f, {'wght': peso, 'opsz': 96, 'wdth': 100})
    b = io.BytesIO(); f.save(b); return b.getvalue()


def misura(w):
    return f"{w['cm'][0]} cm di diametro" if w['round'] else f"{w['cm'][0]} × {w['cm'][1]} cm"


def anteprima(n, w, f800, f400, dove):
    W, H, M = 1200, 630, 48
    im = Image.new('RGB', (W, H), (14, 13, 13))
    tela = Image.open(os.path.join(QUI, 'img', f"opera{n}-grande.{w['x']}")).convert('RGBA')
    lato = H - 2 * M
    tela.thumbnail((620, lato), Image.LANCZOS)
    if w['round']:  # la tela tonda resta tonda
        maschera = Image.new('L', tela.size, 0)
        ImageDraw.Draw(maschera).ellipse((0, 0, tela.width - 1, tela.height - 1), fill=255)
        tela.putalpha(maschera)
    im.paste(tela, (M, (H - tela.height) // 2), tela)
    d = ImageDraw.Draw(im)
    x = M + tela.width + 52
    largo = W - x - M
    rosa, chiaro, grigio = (255, 46, 136), (241, 233, 236), (158, 139, 147)
    d.text((x, 150), 'MARCO BOMBEN', font=ImageFont.truetype(io.BytesIO(f800), 26), fill=rosa)
    # titolo: il più grande che entra, al massimo su due righe
    for corpo in range(76, 30, -2):
        ft = ImageFont.truetype(io.BytesIO(f800), corpo)
        parole, righe, r = w['t'].split(), [], ''
        for p in parole:
            prova = (r + ' ' + p).strip()
            if d.textlength(prova, font=ft) <= largo: r = prova
            else: righe.append(r); r = p
        righe.append(r)
        if len(righe) <= 2 and all(d.textlength(r, font=ft) <= largo for r in righe): break
    y = 196
    for r in righe:
        d.text((x, y), r, font=ft, fill=chiaro); y += int(corpo * 1.05)
    fm = ImageFont.truetype(io.BytesIO(f400), 28)
    y += 22
    for r in (w['m'], misura(w)):
        d.text((x, y), r, font=fm, fill=grigio); y += 40
    d.text((x, H - M - 30), 'mbomben.com', font=ImageFont.truetype(io.BytesIO(f400), 26), fill=chiaro)
    im.save(dove, 'JPEG', quality=86, progressive=True)


PAGINA = '''<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{titolo} · Marco Bomben</title>
<meta name="description" content="{descr}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#ff2e88">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Marco Bomben">
<meta property="og:title" content="{titolo} · Marco Bomben">
<meta property="og:description" content="{descr}">
<meta property="og:image" content="{img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{alt}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld}</script>
<meta http-equiv="refresh" content="0; url=/#opera-{n}">
<script>location.replace('/#opera-{n}')</script>
<style>html{{background:#0e0d0d;color:#f1e9ec;font:400 1.125rem/1.6 system-ui,sans-serif}}body{{max-width:36rem;margin:12vh auto;padding:0 24px}}img{{max-width:100%;height:auto}}a{{color:#ff2e88}}</style>
</head>
<body>
<!-- generata da strumenti/genera-condivisione.py: chi la apre va subito alla tela nel sito; serve per l'anteprima nei messaggi e per Google -->
<img src="/img/opera{n}-grande.{x}" alt="{alt}">
<h1>{titolo}</h1>
<p>{tecnica}, {misura}. {p}</p>
<p><a href="/#opera-{n}">Guardala sul sito di Marco Bomben</a></p>
</body>
</html>
'''


def main():
    f800, f400 = font(800), font(400)
    os.makedirs(os.path.join(QUI, 'img', 'og'), exist_ok=True)
    urls = [SITO + '/', SITO + '/giochi.html']
    for n, w in enumerate(opere(), 1):
        s = slug(w['t'])
        anteprima(n, w, f800, f400, os.path.join(QUI, 'img', 'og', s + '.jpg'))
        url = f'{SITO}/opere/{s}/'
        descr = f"{w['t']} di Marco Bomben: {w['m'].lower()}, {misura(w)}. {w['p']}"
        ld = {'@context': 'https://schema.org', '@type': 'VisualArtwork', 'name': w['t'], 'url': url,
              'image': f"{SITO}/img/opera{n}-grande.{w['x']}", 'description': w['p'], 'artMedium': w['m'],
              'artform': 'Pittura', 'width': {'@type': 'Distance', 'name': f"{w['cm'][0]} cm"},
              'height': {'@type': 'Distance', 'name': f"{w['cm'][1]} cm"},
              'creator': {'@type': 'Person', 'name': 'Marco Bomben', 'url': SITO + '/'}}
        e = lambda v: html.escape(v, quote=True)
        cartella = os.path.join(QUI, 'opere', s); os.makedirs(cartella, exist_ok=True)
        with open(os.path.join(cartella, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(PAGINA.format(titolo=e(w['t']), descr=e(descr), url=url, img=f'{SITO}/img/og/{s}.jpg',
                                  alt=e(w['alt']), n=n, x=w['x'], tecnica=e(w['m']), misura=e(misura(w)), p=e(w['p']),
                                  ld=json.dumps(ld, ensure_ascii=False).replace('</', '<\\/')))
        urls.append(url)
        print(n, s)
    with open(os.path.join(QUI, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        f.writelines(f'  <url><loc>{u}</loc></url>\n' for u in urls)
        f.write('</urlset>\n')
    with open(os.path.join(QUI, 'robots.txt'), 'w', encoding='utf-8') as f:
        f.write(f'User-agent: *\nAllow: /\n\nSitemap: {SITO}/sitemap.xml\n')


if __name__ == '__main__':
    main()
