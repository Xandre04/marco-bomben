"""Palette del sito calcolata con il rapporto aureo a partire dal rosa di Marco.

Regola: si parte dal colore principale (rosa #ff2e88, in HSB).
- accento: tinta girata di 137,5 gradi (angolo aureo), luminosità x 0,618
- chiari e scuri: stessa tinta del rosa, saturazione e luminosità
  scalate per potenze di 0,382 e 0,618.
Lancia `python3 strumenti/palette-aurea.py` e copia i valori nel :root
di index.html, giochi.html e 404.html.
"""
import colorsys

A, G = 0.382, 0.618
h, s, v = colorsys.rgb_to_hsv(0xFF / 255, 0x2E / 255, 0x88 / 255)


def hsb(hue, sat, bri):
    r, g, b = colorsys.hsv_to_rgb(hue % 1, sat, bri)
    return "#%02x%02x%02x" % tuple(round(x * 255) for x in (r, g, b))


def lum(c):
    c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


def contrasto(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + .05) / (lb + .05)


P = {
    "pink":     hsb(h, s, v),                      # principale
    "accent":   hsb(h - 137.5 / 360, s, v * G),    # angolo aureo
    "pinkdark": hsb(h, s, A * G),                  # testo sul rosa
    "wall":     hsb(h, s * A**4, 1 - A**4),        # fondo chiaro
    "rule":     hsb(h, s * A**3, 1 - A**2),        # filetti
    "soft":     hsb(h, s * A**3, 1 - A * G),
    "mute":     hsb(h, s * A**2, G),               # testo secondario sullo scuro
    "grey":     hsb(h, s * A**2, A),               # testo secondario sul chiaro
    "ash":      hsb(h, s * A**2, A * G),
    "line":     hsb(h, s * A**2, A**2),            # filetti sullo scuro
    "deep":     hsb(h, s * A**2, A**2 * G),
    "dark":     hsb(h, s * A**2, A**3),            # fondo scuro e inchiostro
}
P["ink"] = P["dark"]

if __name__ == "__main__":
    print(";".join(f"--{k}:{c}" for k, c in P.items()) + ";")
    for a, b in [("grey", "wall"), ("ink", "wall"), ("mute", "dark"), ("pink", "dark"), ("pinkdark", "pink"), ("accent", "wall")]:
        print(f"contrasto {a}/{b}: {contrasto(P[a], P[b]):.1f}")
