// galleria/persone.js
// Visitatori della galleria: silhouette SVG costruite da parametri (nessuna immagine).
// Viste di spalle quando sono ferme davanti a un quadro, di profilo quando camminano.
// Unità del viewBox: centimetri. Piedi in basso al centro.

const NS = 'http://www.w3.org/2000/svg';
const RAD = Math.PI / 180;
const STILE_ID = 'persone-bm-stile';

/* ------------------------------------------------------------------ util */

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(seed) {
  if (typeof seed === 'number' && isFinite(seed)) return (Math.floor(seed) * 2654435761) >>> 0;
  const s = String(seed ?? 'x');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const f2 = (n) => Math.round(n * 100) / 100;

function nodo(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

// Curva chiusa/aperta Catmull-Rom → Bézier. Punti [x, y, angolo?]
function morbido(pts, chiuso = true, t = 1 / 6) {
  const n = pts.length;
  if (n < 2) return '';
  const P = (i) => (chiuso ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`;
  const segs = chiuso ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    let c1x = p1[0] + (p2[0] - p0[0]) * t, c1y = p1[1] + (p2[1] - p0[1]) * t;
    let c2x = p2[0] - (p3[0] - p1[0]) * t, c2y = p2[1] - (p3[1] - p1[1]) * t;
    const sl = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * .42;
    const l1 = Math.hypot(c1x - p1[0], c1y - p1[1]), l2 = Math.hypot(c2x - p2[0], c2y - p2[1]);
    if (l1 > sl) { c1x = p1[0] + (c1x - p1[0]) * sl / l1; c1y = p1[1] + (c1y - p1[1]) * sl / l1; }
    if (l2 > sl) { c2x = p2[0] + (c2x - p2[0]) * sl / l2; c2y = p2[1] + (c2y - p2[1]) * sl / l2; }
    if (p1[2]) { c1x = p1[0]; c1y = p1[1]; }
    if (p2[2]) { c2x = p2[0]; c2y = p2[1]; }
    d += `C${f2(c1x)} ${f2(c1y)} ${f2(c2x)} ${f2(c2y)} ${f2(p2[0])} ${f2(p2[1])}`;
  }
  return chiuso ? d + 'Z' : d;
}

// Forma simmetrica: punti del lato sinistro [dx, y, angolo?] dall'alto al basso.
function simmetrico(cx, lato) {
  const sx = lato.map(([dx, y, c]) => [cx - dx, y, c]);
  const dx = lato.slice().reverse().filter(([d]) => d > 0.001).map(([d, y, c]) => [cx + d, y, c]);
  const out = sx.concat(dx);
  if (lato[0][0] <= 0.001) {/* punto centrale già incluso */}
  return out;
}

// Capsula rastremata da (x0,y0,r0) a (x1,y1,r1)
function capsula(x0, y0, r0, x1, y1, r1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
  if (L < 0.01) {
    const r = Math.max(r0, r1);
    return `M${f2(x0 - r)} ${f2(y0)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(x0 + r)} ${f2(y0)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(x0 - r)} ${f2(y0)}Z`;
  }
  const nx = -dy / L, ny = dx / L;
  return `M${f2(x0 + nx * r0)} ${f2(y0 + ny * r0)}L${f2(x1 + nx * r1)} ${f2(y1 + ny * r1)}` +
    `A${f2(r1)} ${f2(r1)} 0 0 0 ${f2(x1 - nx * r1)} ${f2(y1 - ny * r1)}` +
    `L${f2(x0 - nx * r0)} ${f2(y0 - ny * r0)}A${f2(r0)} ${f2(r0)} 0 0 0 ${f2(x0 + nx * r0)} ${f2(y0 + ny * r0)}Z`;
}

function ellisse(cx, cy, rx, ry) {
  return `M${f2(cx - rx)} ${f2(cy)}A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(cx + rx)} ${f2(cy)}A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(cx - rx)} ${f2(cy)}Z`;
}

// Rettangolo arrotondato ruotato: centro, asse (unitario), lunghezza, larghezza
function rettangoloRuotato(cx, cy, ax, ay, len, wid, rr) {
  const nx = -ay, ny = ax, hl = len / 2, hw = wid / 2;
  const p = (a, b) => [cx + ax * a + nx * b, cy + ay * a + ny * b];
  return morbido([p(-hl, -hw + rr), p(-hl + rr * .3, -hw, 0), p(hl - rr * .3, -hw), p(hl, -hw + rr),
    p(hl, hw - rr), p(hl - rr * .3, hw), p(-hl + rr * .3, hw), p(-hl, hw - rr)], true, 0.08);
}

function pesca(r, pesi) {
  let tot = 0; for (const k in pesi) tot += pesi[k];
  let x = r() * tot;
  for (const k in pesi) { x -= pesi[k]; if (x <= 0) return k; }
  return Object.keys(pesi)[0];
}

// molla critica: movimenti che partono e arrivano morbidi
function molla(o, k, target, dt, w) {
  const v = k + 'V';
  o[v] = o[v] || 0;
  const a = w * w * (target - o[k]) - 2 * w * o[v];
  o[v] += a * dt; o[k] += o[v] * dt;
}

const mqRidotto = (typeof window !== 'undefined' && window.matchMedia)
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

function assicuraStile() {
  if (typeof document === 'undefined' || document.getElementById(STILE_ID)) return;
  const s = document.createElement('style');
  s.id = STILE_ID;
  s.textContent = `
.persona-bm{color:var(--persona-colore,#1b1718);overflow:visible;pointer-events:none}
.persona-bm .p0{fill:currentColor}
.persona-bm .p1{fill:currentColor;fill:color-mix(in srgb,currentColor 91%,#fff)}
.persona-bm .p2{fill:currentColor;fill:color-mix(in srgb,currentColor 86%,#fff)}
.persona-bm .sk{fill:currentColor;fill:color-mix(in srgb,currentColor 90%,#fff)}
.persona-bm .l1{fill:none;stroke:currentColor;stroke:color-mix(in srgb,currentColor 66%,#fff);stroke-linecap:round;stroke-linejoin:round}
.persona-bm .l2{fill:none;stroke:currentColor;stroke:color-mix(in srgb,currentColor 84%,#fff);stroke-linecap:round;stroke-linejoin:round}
.persona-bm .pa{fill:currentColor;stroke:currentColor;stroke:color-mix(in srgb,currentColor 80%,#fff);stroke-linejoin:round}
.persona-bm .sc{fill:color-mix(in srgb,currentColor 22%,#fff)}
`;
  (document.head || document.documentElement).appendChild(s);
}

export function colorePersone(css) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--persona-colore', css || '#1b1718');
}

/* ------------------------------------------------------------- proporzioni */

// frazioni dell'altezza misurate dall'alto (0 = cima della testa, 1 = pianta dei piedi)
function punti(bambino) {
  return bambino
    ? { chin: .17, neck: .196, shoulder: .226, armpit: .28, chest: .305, waist: .42, hip: .5, crotch: .54, knee: .74, ankle: .958 }
    : { chin: .132, neck: .158, shoulder: .19, armpit: .245, chest: .275, waist: .39, hip: .478, crotch: .515, knee: .72, ankle: .958 };
}

/* ---------------------------------------------------------------- tratti */

function generaTratti(r, { altezzaCm, bambino, fem, tipo }) {
  const t = {};
  t.child = !!bambino;
  t.fem = fem ?? r() < 0.52;
  t.build = t.child ? 0.95 + r() * 0.12 : 0.9 + r() * 0.22;
  if (altezzaCm) t.H = altezzaCm;
  else if (t.child) t.H = 110 + r() * 20;
  else t.H = t.fem ? 155 + r() * 22 : 166 + r() * 26;
  t.H = t.child ? clamp(t.H, 95, 140) : clamp(t.H, 140, 200);

  t.hair = t.child
    ? pesca(r, { corti: 4, coda: t.fem ? 4 : 0, lunghi: t.fem ? 3 : 0, cappello: 2, cappuccio: 2 })
    : t.fem
      ? pesca(r, { lunghi: 30, coda: 18, chignon: 15, corti: 14, cappello: 12, cappuccio: 8 })
      : pesca(r, { corti: 50, cappello: 16, cappuccio: 10, coda: 5, calvo: 12, chignon: 3 });
  t.hat = pesca(r, t.fem ? { feltro: 3, berretto: 3, tesa: 3 } : { feltro: 4, berretto: 4, coppola: 3 });
  t.hairLen = r();
  t.bunHigh = r() < 0.5;

  t.top = pesca(r, t.child ? { felpa: 4, giacca: 3, maglione: 2 } : { cappotto: 34, giacca: 30, felpa: 16, maglione: 20 });
  if (t.hair === 'cappuccio') t.top = 'felpa';
  t.coatLong = r() < 0.55;
  t.belt = r() < 0.4;
  t.bottom = t.fem && r() < 0.42 ? 'gonna' : 'pantaloni';
  t.skirtLen = r();
  t.heels = t.fem && !t.child && r() < (t.bottom === 'gonna' ? 0.6 : 0.25);
  t.loose = 0.003 + r() * 0.009;
  t.stance = 0.85 + r() * 0.3;

  t.acc = pesca(r, t.child ? { niente: 3, zaino: 2 } : { niente: 50, borsa: 26, zaino: 16, tote: 8 });
  t.accSide = r() < 0.5 ? -1 : 1;

  t.pose = tipo === 'cammina' ? 'giu'
    : pesca(r, t.child ? { giu: 5, dietro: 1, incrociate: 1 } : { giu: 26, dietro: 20, telefono: 18, incrociate: 16, tasche: 16 });
  if (t.pose === 'tasche' && !(t.top === 'cappotto' || t.top === 'giacca' || t.top === 'felpa')) t.pose = 'giu';
  if (t.pose === 'dietro' && t.acc === 'zaino') t.pose = 'tasche';
  t.phoneSide = r() < 0.75 ? 1 : -1;
  return t;
}

/* ------------------------------------------------------- figura di spalle */

function figuraSchiena(root, tr, cx, base, rng) {
  const u = tr.H, y0 = base - u, L = punti(tr.child);
  const Y = (f) => y0 + f * u;
  const B = tr.build, fem = tr.fem, ch = tr.child;
  const hs = L.chin / 0.132;
  const nHW = (ch ? .03 : fem ? .026 : .031) * u * (.85 + .15 * B);
  const hw = (fem ? .045 : .047) * u * hs * (ch ? .86 : 1);
  const shHW = (ch ? .115 : fem ? .11 : .125) * u * B;
  const waistHW = (ch ? .098 : fem ? .07 : .086) * u * (ch ? B : B * B);
  const hipHW = (ch ? .096 : fem ? .1 : .092) * u * B;
  const cl = ({ cappotto: .017, giacca: .011, felpa: .015, maglione: .007 })[tr.top] * u;
  const sottoCappotto = tr.top === 'cappotto' && tr.coatLong;
  const bare = tr.bottom === 'gonna';

  const gCorpo = nodo('g', null, root);
  const gGambe = nodo('g', null, gCorpo);
  const gSu = nodo('g', null, gCorpo);
  const gTorso = nodo('g', null, gSu);
  const gBraccia = nodo('g', null, gSu);
  const gTesta = nodo('g', null, gSu);

  /* gambe */
  const footX = (ch ? .046 : .05) * u * (.9 + .1 * B) * tr.stance;
  const gambe = [];
  for (const s of [-1, 1]) {
    const g = nodo('g', null, gGambe);
    const fx = cx + s * footX;
    const pts = [];
    const ankY = Y(L.ankle);
    if (bare) {
      pts.push([cx + s * hipHW * .88, Y(L.hip)], [cx + s * hipHW * .84, Y(L.crotch) + .04 * u],
        [fx + s * .034 * u, Y(L.knee) - .045 * u], [fx + s * .027 * u, Y(L.knee)],
        [fx + s * .034 * u, Y(L.knee) + .075 * u], [fx + s * .018 * u, ankY - .012 * u]);
    } else {
      const tw = tr.loose * u;
      pts.push([cx + s * hipHW, Y(L.hip)], [cx + s * (hipHW * .94 + tw * .4), Y(L.crotch) + .05 * u],
        [fx + s * (.034 * u + tw), Y(L.knee)], [fx + s * (.029 * u + tw), ankY - .01 * u]);
    }
    // scarpa
    if (tr.heels) {
      pts.push([fx + s * .018 * u, base - .03 * u], [fx + s * .016 * u, base - .013 * u, 1],
        [fx - s * .014 * u, base - .013 * u, 1], [fx - s * .016 * u, base - .03 * u]);
    } else {
      pts.push([fx + s * .03 * u, base - .022 * u], [fx + s * .029 * u, base, 1],
        [fx - s * .025 * u, base, 1], [fx - s * .027 * u, base - .022 * u]);
    }
    if (bare) {
      pts.push([fx - s * .016 * u, ankY - .012 * u], [fx - s * .028 * u, Y(L.knee) + .07 * u],
        [fx - s * .024 * u, Y(L.knee)], [cx + s * .012 * u, Y(L.crotch) + .03 * u],
        [cx + s * .002 * u, Y(L.crotch)], [cx - s * .01 * u, Y(L.hip)]);
    } else {
      const tw = tr.loose * u;
      pts.push([fx - s * (.026 * u + tw), ankY - .01 * u], [fx - s * (.028 * u + tw), Y(L.knee)],
        [cx + s * .005 * u, Y(L.crotch) + .006 * u, 1], [cx - s * .012 * u, Y(L.hip)]);
    }
    nodo('path', { class: 'p0', d: morbido(pts) }, g);
    if (tr.heels) nodo('path', { class: 'p0', d: capsula(fx, base - .02 * u, .005 * u, fx, base - .002 * u, .004 * u) }, g);
    if (!bare && !sottoCappotto) // piega del pantalone sopra la scarpa
      nodo('path', { class: 'l2', 'stroke-width': f2(.003 * u), d: `M${f2(fx - .022 * u)} ${f2(ankY + .006 * u)}Q${f2(fx)} ${f2(ankY + .012 * u)} ${f2(fx + .024 * u)} ${f2(ankY + .006 * u)}` }, g);
    gambe.push({ g, fx });
  }

  /* gonna */
  if (bare && !sottoCappotto) {
    const hemY = Y(L.knee) + (tr.skirtLen - .45) * .14 * u;
    const fl = (.015 + tr.skirtLen * .04) * u;
    nodo('path', {
      class: 'p0', d: morbido(simmetrico(cx, [[0, Y(L.waist) - .01 * u], [waistHW + .004 * u, Y(L.waist)],
        [hipHW + .008 * u, Y(L.hip) + .01 * u], [hipHW + fl * .96, hemY - .01 * u], [hipHW + fl, hemY, 1], [0, hemY]]))
    }, gTorso);
    nodo('path', { class: 'l2', 'stroke-width': f2(.0025 * u), d: `M${f2(cx - hipHW * .35)} ${f2(Y(L.hip) + .03 * u)}L${f2(cx - hipHW * .5 - fl * .4)} ${f2(hemY - .01 * u)}M${f2(cx + hipHW * .4)} ${f2(Y(L.hip) + .03 * u)}L${f2(cx + hipHW * .55 + fl * .4)} ${f2(hemY - .01 * u)}` }, gTorso);
  }

  /* busto e indumento */
  let hemY, latoBasso;
  const W = waistHW + cl, Hh = hipHW + cl;
  if (tr.top === 'cappotto') {
    hemY = tr.coatLong ? Y(L.knee) + .07 * u : Y(L.crotch) + .07 * u;
    const fl = tr.coatLong ? .03 * u : .012 * u;
    latoBasso = [[W + (tr.belt ? -.004 * u : .006 * u), Y(L.waist)], [Hh + .006 * u, Y(L.hip)], [Hh + fl * .5, Y(L.crotch) + .03 * u],
      [Hh + fl, hemY - .006 * u], [Hh + fl, hemY, 1], [0, hemY]];
  } else if (tr.top === 'giacca') {
    hemY = Y(L.crotch) + .006 * u;
    latoBasso = [[W, Y(L.waist)], [Hh + .002 * u, Y(L.hip)], [Hh + .004 * u, hemY - .006 * u], [Hh + .004 * u, hemY, 1], [0, hemY]];
  } else if (tr.top === 'felpa') {
    hemY = Y(L.hip) + .04 * u;
    latoBasso = [[W + .006 * u, Y(L.waist)], [Hh + .002 * u, Y(L.hip)], [Hh - .002 * u, hemY - .022 * u], [Hh - .01 * u, hemY, 1], [0, hemY]];
  } else {
    hemY = Y(L.hip) + .02 * u;
    latoBasso = [[W, Y(L.waist)], [Hh - .002 * u, Y(L.hip) - .005 * u], [Hh - .006 * u, hemY, 1], [0, hemY]];
  }
  const latoAlto = [
    [0, Y(L.neck) - .004 * u],
    [nHW + .004 * u, Y(L.neck) - .006 * u],
    [nHW + .012 * u, Y(L.neck) + .004 * u],
    [nHW + (shHW - nHW) * .5, Y(L.shoulder) - .006 * u],
    [shHW * .9 + cl * .4, Y(L.shoulder) + .01 * u],
    [shHW + cl * .4, Y(L.shoulder) + .04 * u],
    [shHW * .97 + cl * .3, Y(L.armpit) + .012 * u],
  ];
  const torso = nodo('path', { class: 'p0', d: morbido(simmetrico(cx, latoAlto.concat(latoBasso))) }, gTorso);
  const lw = f2(.0032 * u);
  // dettagli dal contorno
  if (tr.top === 'cappotto') {
    // bavero rialzato
    nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, Y(L.neck) - .022 * u], [nHW + .006 * u, Y(L.neck) - .018 * u], [nHW + .018 * u, Y(L.neck) + .006 * u], [nHW + .03 * u, Y(L.neck) + .02 * u], [0, Y(L.neck) + .03 * u]])) }, gTorso);
    nodo('path', { class: 'l1', 'stroke-width': lw, d: `M${f2(cx - nHW - .03 * u)} ${f2(Y(L.neck) + .02 * u)}Q${f2(cx)} ${f2(Y(L.neck) + .045 * u)} ${f2(cx + nHW + .03 * u)} ${f2(Y(L.neck) + .02 * u)}` }, gTorso);
    nodo('path', { class: 'l1', 'stroke-width': lw, d: `M${f2(cx)} ${f2(hemY)}L${f2(cx)} ${f2(hemY - (tr.coatLong ? .12 : .06) * u)}` }, gTorso);
    if (tr.belt) {
      nodo('path', { class: 'l1', 'stroke-width': lw, d: `M${f2(cx - W + .002 * u)} ${f2(Y(L.waist) - .012 * u)}L${f2(cx + W - .002 * u)} ${f2(Y(L.waist) - .012 * u)}M${f2(cx - W + .002 * u)} ${f2(Y(L.waist) + .012 * u)}L${f2(cx + W - .002 * u)} ${f2(Y(L.waist) + .012 * u)}` }, gTorso);
    } else {
      nodo('path', { class: 'l2', 'stroke-width': lw, d: `M${f2(cx - shHW * .55)} ${f2(Y(L.armpit))}Q${f2(cx - W * .7)} ${f2(Y(L.waist))} ${f2(cx - Hh * .75)} ${f2(hemY - .02 * u)}M${f2(cx + shHW * .55)} ${f2(Y(L.armpit))}Q${f2(cx + W * .7)} ${f2(Y(L.waist))} ${f2(cx + Hh * .75)} ${f2(hemY - .02 * u)}` }, gTorso);
    }
  } else if (tr.top === 'giacca') {
    nodo('path', { class: 'l1', 'stroke-width': lw, d: `M${f2(cx - nHW - .014 * u)} ${f2(Y(L.neck) - .004 * u)}Q${f2(cx)} ${f2(Y(L.neck) + .022 * u)} ${f2(cx + nHW + .014 * u)} ${f2(Y(L.neck) - .004 * u)}M${f2(cx)} ${f2(Y(L.neck) + .02 * u)}L${f2(cx)} ${f2(hemY)}` }, gTorso);
  } else if (tr.top === 'felpa') {
    if (tr.hair !== 'cappuccio') {
      nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, Y(L.neck) - .03 * u], [nHW + .03 * u, Y(L.neck) - .016 * u], [nHW + .045 * u, Y(L.shoulder) + .03 * u], [nHW + .015 * u, Y(L.shoulder) + .07 * u], [0, Y(L.shoulder) + .08 * u]])) }, gTorso);
      nodo('path', { class: 'l1', 'stroke-width': lw, d: morbido(simmetrico(cx, [[0, Y(L.neck) - .03 * u], [nHW + .03 * u, Y(L.neck) - .016 * u], [nHW + .045 * u, Y(L.shoulder) + .03 * u], [nHW + .015 * u, Y(L.shoulder) + .07 * u], [0, Y(L.shoulder) + .08 * u]])) }, gTorso);
    }
    nodo('path', { class: 'l1', 'stroke-width': lw, d: `M${f2(cx - Hh + .006 * u)} ${f2(hemY - .022 * u)}L${f2(cx + Hh - .006 * u)} ${f2(hemY - .022 * u)}` }, gTorso);
  } else {
    nodo('path', { class: 'l2', 'stroke-width': lw, d: `M${f2(cx - Hh + .008 * u)} ${f2(hemY - .014 * u)}L${f2(cx + Hh - .008 * u)} ${f2(hemY - .014 * u)}M${f2(cx - nHW - .01 * u)} ${f2(Y(L.neck) - .002 * u)}Q${f2(cx)} ${f2(Y(L.neck) + .016 * u)} ${f2(cx + nHW + .01 * u)} ${f2(Y(L.neck) - .002 * u)}` }, gTorso);
  }

  /* accessori sul busto */
  if (tr.acc === 'zaino') {
    const t0 = Y(L.shoulder) + .028 * u, b0 = Y(L.waist) + .045 * u, zw = (ch ? .085 : .078) * u;
    nodo('path', { class: 'l1', 'stroke-width': f2(.016 * u), d: `M${f2(cx - zw * .7)} ${f2(t0 + .01 * u)}Q${f2(cx - zw * .9)} ${f2(Y(L.shoulder) - .012 * u)} ${f2(cx - shHW * .78)} ${f2(Y(L.shoulder) - .004 * u)}M${f2(cx + zw * .7)} ${f2(t0 + .01 * u)}Q${f2(cx + zw * .9)} ${f2(Y(L.shoulder) - .012 * u)} ${f2(cx + shHW * .78)} ${f2(Y(L.shoulder) - .004 * u)}` }, gTorso);
    nodo('path', { class: 'p1', d: morbido(simmetrico(cx, [[0, t0 - .004 * u], [zw * .8, t0], [zw, t0 + .04 * u], [zw * 1.02, b0 - .03 * u], [zw * .9, b0, 1], [0, b0 + .002 * u]])) }, gTorso);
    nodo('path', { class: 'l1', 'stroke-width': lw, d: morbido(simmetrico(cx, [[0, b0 - .09 * u], [zw * .62, b0 - .085 * u], [zw * .7, b0 - .02 * u], [0, b0 - .016 * u]])) }, gTorso);
    nodo('path', { class: 'l1', 'stroke-width': f2(.006 * u), d: `M${f2(cx - .02 * u)} ${f2(t0)}Q${f2(cx)} ${f2(t0 - .03 * u)} ${f2(cx + .02 * u)} ${f2(t0)}` }, gTorso);
  } else if (tr.acc === 'borsa') {
    const s = tr.accSide;
    const bx = cx + s * (Hh + .012 * u), by = Y(L.hip) + .012 * u, bw = .1 * u, bh = .075 * u;
    nodo('path', { class: 'l1', 'stroke-width': f2(.007 * u), d: `M${f2(cx - s * (nHW + .03 * u))} ${f2(Y(L.shoulder) - .01 * u)}Q${f2(cx + s * .01 * u)} ${f2(Y(L.waist) - .02 * u)} ${f2(bx - s * .02 * u)} ${f2(by - bh * .5)}` }, gTorso);
    nodo('path', { class: 'p1', d: rettangoloRuotato(bx, by, 1, 0, bw, bh, .012 * u) }, gTorso);
    nodo('path', { class: 'l1', 'stroke-width': lw, d: `M${f2(bx - bw * .46)} ${f2(by - bh * .1)}L${f2(bx + bw * .46)} ${f2(by - bh * .1)}` }, gTorso);
  }

  /* braccia */
  const dims = {
    Lu: (ch ? .16 : .172) * u, Lf: (ch ? .14 : .148) * u, Lh: (ch ? .065 : .07) * u,
    r0: .025 * u + cl * .45, r1: .019 * u + cl * .4, r2: .0145 * u + cl * .4, rh0: .0145 * u, rh1: .0125 * u,
  };
  const spalla = (s) => [cx + s * (shHW - .028 * u), Y(L.shoulder) + .036 * u];
  const POSE = {
    giu: { aU: 4, fu: 1, aF: -3, ff: 1, hv: 1, aH: -6 },
    tasche: { aU: 11, fu: 1, aF: -13, ff: .78, hv: 0, aH: 0 },
    dietro: { aU: 3, fu: .97, aF: -62, ff: .8, hv: 1, aH: -84 },
    incrociate: { aU: 15, fu: .94, aF: -45, ff: .22, hv: 0, aH: 0 },
    tel_su: { aU: 30, fu: .62, aF: -165, ff: .95, hv: .9, aH: -176 },
    tel_giu: { aU: 13, fu: .92, aF: -50, ff: .28, hv: 0, aH: -50 },
  };
  const jitter = (P) => ({ ...P, aU: P.aU + (rng() - .5) * 4, aF: P.aF + (rng() - .5) * 5 });
  const bracci = [-1, 1].map((s) => {
    const g = nodo('g', null, gBraccia);
    const incrocio = tr.pose === 'dietro' || tr.pose === 'incrociate' || (tr.pose === 'telefono' && s === tr.phoneSide);
    // braccia lungo il corpo: stesso colore del busto, separate da un filo di contorno
    // (il contorno sta sotto al riempimento, così le giunture non si vedono)
    const ca = incrocio ? { class: 'p1' } : { class: 'p0' };
    const sotto = incrocio ? null : [0, 1].map(() => nodo('path', { class: 'pa', 'stroke-width': f2(.0045 * u) }, g));
    const b = { s, g, sotto, u: nodo('path', ca, g), f: nodo('path', ca, g), h: nodo('path', { class: 'sk' }, g) };
    if (tr.pose === 'telefono' && s === tr.phoneSide) {
      b.tel = true;
      b.pg = nodo('g', null, g);
      b.pb = nodo('path', { class: 'p0' }, b.pg);
      b.ps = nodo('path', { class: 'sc' }, b.pg);
    }
    b.posa = jitter(POSE[tr.pose === 'telefono' ? 'giu' : tr.pose]);
    return b;
  });
  function disegnaBraccio(b, P) {
    const S = spalla(b.s), s = b.s;
    const d = (a) => [s * Math.sin(a * RAD), Math.cos(a * RAD)];
    const du = d(P.aU), E = [S[0] + du[0] * dims.Lu * P.fu, S[1] + du[1] * dims.Lu * P.fu];
    const df = d(P.aF), Wr = [E[0] + df[0] * dims.Lf * P.ff, E[1] + df[1] * dims.Lf * P.ff];
    b.u.setAttribute('d', capsula(S[0], S[1], dims.r0, E[0], E[1], dims.r1));
    b.f.setAttribute('d', capsula(E[0], E[1], dims.r1 * .97, Wr[0], Wr[1], P.ff < .4 ? dims.r1 * .95 : dims.r2));
    if (b.sotto) { b.sotto[0].setAttribute('d', b.u.getAttribute('d')); b.sotto[1].setAttribute('d', b.f.getAttribute('d')); }
    if (P.hv > .03) {
      const dh = d(P.aH);
      const W0 = [Wr[0] - df[0] * dims.r2 * .8, Wr[1] - df[1] * dims.r2 * .8];
      const Hn = [Wr[0] + dh[0] * dims.Lh * P.hv, Wr[1] + dh[1] * dims.Lh * P.hv];
      b.h.setAttribute('d', capsula(W0[0], W0[1], dims.rh0, Hn[0], Hn[1], dims.rh1));
      b.Hn = Hn; b.dh = dh;
    } else b.h.setAttribute('d', '');
  }
  function disegnaTelefono(b, vis) {
    if (!b.pg) return;
    b.pg.setAttribute('opacity', f2(clamp(vis, 0, 1)));
    if (vis <= 0.01 || !b.Hn) { b.pb.setAttribute('d', ''); b.ps.setAttribute('d', ''); return; }
    const len = .088 * u, wid = .043 * u;
    const c = [b.Hn[0] + b.dh[0] * (len * .5 - .03 * u), b.Hn[1] + b.dh[1] * (len * .5 - .03 * u)];
    // il telefono resta verticale-ish, leggermente inclinato verso la mano
    const ang = Math.atan2(b.dh[1], b.dh[0]) * .35 + (-Math.PI / 2) * .65;
    const ax = Math.cos(ang), ay = Math.sin(ang);
    b.pb.setAttribute('d', rettangoloRuotato(c[0], c[1], ax, ay, len, wid, .007 * u));
    b.ps.setAttribute('d', rettangoloRuotato(c[0], c[1], ax, ay, len - .008 * u, wid - .007 * u, .004 * u));
  }
  // il braccio col telefono va disegnato davanti alla testa? No: dietro la testa sta il telefono
  // ma la mano è accanto alla testa; teniamo l'ordine braccia → testa, e il telefono sopra.
  for (const b of bracci) disegnaBraccio(b, b.posa);

  /* testa */
  const gCollo = nodo('g', null, gTesta);
  nodo('path', { class: 'sk', d: capsula(cx, Y(L.chin) - .03 * u, nHW * .92, cx, Y(L.neck) + .012 * u, nHW) }, gCollo);
  const testaTop = y0;
  const H8 = (f) => testaTop + f * u * hs;
  const cranio = (k = 1, fondo = .122) => morbido(simmetrico(cx, [
    [0, testaTop - .002 * u * k],
    [hw * .7 * k, H8(.01)],
    [hw * k, H8(.045)],
    [hw * .97 * k, H8(.08)],
    [hw * .8 * k, H8(.106)],
    [nHW * .95, H8(fondo)],
    [0, H8(fondo + .004)],
  ]));
  const orecchie = () => {
    for (const s of [-1, 1]) nodo('path', { class: 'sk', d: ellisse(cx + s * hw * .96, H8(.074), .011 * u * hs, .02 * u * hs) }, gTesta);
  };
  let coda = null;
  const lw2 = f2(.0028 * u);
  const hair = tr.hair;
  if (hair === 'corti') {
    if (!tr.fem) {
      orecchie();
      nodo('path', { class: 'p0', d: cranio(1.02) }, gTesta);
      nodo('path', { class: 'l2', 'stroke-width': lw2, d: `M${f2(cx - hw * .55)} ${f2(H8(.112))}Q${f2(cx)} ${f2(H8(.122))} ${f2(cx + hw * .55)} ${f2(H8(.112))}` }, gTesta);
    } else {
      // caschetto
      const bl = .12 + tr.hairLen * .03;
      nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, testaTop - .004 * u], [hw * .75, H8(.008)], [hw * 1.08, H8(.045)], [hw * 1.12, H8(.09)], [hw * 1.08, H8(bl), 1], [hw * .5, H8(bl + .006)], [0, H8(bl + .004)]])) }, gTesta);
      nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - hw * .3)} ${f2(H8(.03))}Q${f2(cx - hw * .5)} ${f2(H8(.08))} ${f2(cx - hw * .45)} ${f2(H8(bl))}M${f2(cx + hw * .35)} ${f2(H8(.04))}Q${f2(cx + hw * .55)} ${f2(H8(.09))} ${f2(cx + hw * .6)} ${f2(H8(bl))}` }, gTesta);
    }
  } else if (hair === 'calvo') {
    orecchie();
    nodo('path', { class: 'sk', d: cranio(1) }, gTesta);
    nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, H8(.07)], [hw * .8, H8(.052)], [hw * 1.0, H8(.07)], [hw * .84, H8(.106)], [nHW * .95, H8(.122)], [0, H8(.126)]])) }, gTesta);
  } else if (hair === 'lunghi') {
    const fondo = Y(L.shoulder) + (.02 + tr.hairLen * .13) * u;
    const lw0 = hw * (1.22 + tr.hairLen * .12);
    const pts = [[0, testaTop - .005 * u], [hw * .76, H8(.008)], [hw * 1.08, H8(.045)], [hw * 1.12, H8(.1)], [lw0 * .95, Y(L.shoulder) - .005 * u], [lw0, fondo - .02 * u]];
    const nc = 5;
    for (let i = 0; i < nc; i++) {
      const k = 1 - (i + .5) / nc;
      pts.push([lw0 * k * .98 + .003 * u, fondo + (i % 2 ? -.012 : .004) * u + (rng() - .5) * .008 * u, i % 2 ? 0 : 1]);
    }
    pts.push([0, fondo - .004 * u]);
    nodo('path', { class: 'p0', d: morbido(simmetrico(cx, pts)) }, gTesta);
    for (const s of [-1, 1]) {
      nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx + s * hw * .2)} ${f2(H8(.03))}Q${f2(cx + s * hw * .75)} ${f2(H8(.1))} ${f2(cx + s * lw0 * .55)} ${f2(fondo - .01 * u)}` }, gTesta);
      nodo('path', { class: 'l2', 'stroke-width': lw2, d: `M${f2(cx + s * hw * .55)} ${f2(H8(.06))}Q${f2(cx + s * hw * 1.05)} ${f2(H8(.14))} ${f2(cx + s * lw0 * .85)} ${f2(fondo - .025 * u)}` }, gTesta);
    }
  } else if (hair === 'coda') {
    nodo('path', { class: 'p0', d: cranio(1.04) }, gTesta);
    nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - hw * .7)} ${f2(H8(.03))}Q${f2(cx - hw * .3)} ${f2(H8(.07))} ${f2(cx)} ${f2(H8(.075))}M${f2(cx + hw * .7)} ${f2(H8(.03))}Q${f2(cx + hw * .3)} ${f2(H8(.07))} ${f2(cx)} ${f2(H8(.075))}` }, gTesta);
    const ty = H8(.07), tl = (.07 + tr.hairLen * .12) * u;
    coda = { g: nodo('g', null, gTesta), x: cx, y: ty };
    nodo('path', { class: 'p0', d: morbido([[cx - .012 * u, ty], [cx - .024 * u, ty + tl * .3], [cx - .016 * u, ty + tl * .75], [cx + .002 * u, ty + tl, 1], [cx + .016 * u, ty + tl * .7], [cx + .022 * u, ty + tl * .3], [cx + .012 * u, ty]]) }, coda.g);
    nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - .004 * u)} ${f2(ty + tl * .15)}Q${f2(cx - .012 * u)} ${f2(ty + tl * .55)} ${f2(cx)} ${f2(ty + tl * .9)}` }, coda.g);
    nodo('path', { class: 'sk', d: ellisse(cx, ty + .002 * u, .014 * u, .006 * u) }, coda.g);
  } else if (hair === 'chignon') {
    nodo('path', { class: 'p0', d: cranio(1.04) }, gTesta);
    const by = tr.bunHigh ? H8(.012) : H8(.098), br = .029 * u * hs;
    nodo('path', { class: 'p0', d: ellisse(cx, by, br * 1.08, br) }, gTesta);
    nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - br * .6)} ${f2(by - br * .2)}Q${f2(cx)} ${f2(by - br * .9)} ${f2(cx + br * .6)} ${f2(by + br * .1)}Q${f2(cx + br * .1)} ${f2(by + br * .6)} ${f2(cx - br * .4)} ${f2(by + br * .3)}` }, gTesta);
    nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - hw * .75)} ${f2(H8(.04))}Q${f2(cx - hw * .4)} ${f2(by + (tr.bunHigh ? .03 * u : -.01 * u))} ${f2(cx - br * .8)} ${f2(by)}M${f2(cx + hw * .75)} ${f2(H8(.04))}Q${f2(cx + hw * .4)} ${f2(by + (tr.bunHigh ? .03 * u : -.01 * u))} ${f2(cx + br * .8)} ${f2(by)}` }, gTesta);
  } else if (hair === 'cappello') {
    if (tr.fem && tr.hairLen > .4) {
      const fondo = Y(L.shoulder) + tr.hairLen * .08 * u;
      nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, H8(.05)], [hw * 1.08, H8(.05)], [hw * 1.15, H8(.12)], [hw * 1.25, fondo - .01 * u], [hw * .9, fondo + .004 * u, 1], [hw * .4, fondo - .006 * u], [0, fondo]])) }, gTesta);
    } else { orecchie(); }
    nodo('path', { class: 'p0', d: cranio(1.02) }, gTesta);
    const hat = tr.hat;
    if (hat === 'berretto') {
      nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, testaTop - .022 * u], [hw * .75, H8(-.008)], [hw * 1.06, H8(.035)], [hw * 1.07, H8(.062), 1], [0, H8(.066)]])) }, gTesta);
      nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - hw * 1.04)} ${f2(H8(.044))}Q${f2(cx)} ${f2(H8(.05))} ${f2(cx + hw * 1.04)} ${f2(H8(.044))}` }, gTesta);
    } else if (hat === 'coppola') {
      nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, testaTop - .01 * u], [hw * .85, H8(.0)], [hw * 1.1, H8(.03)], [hw * 1.08, H8(.05), 1], [0, H8(.052)]])) }, gTesta);
      nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx - hw * .9)} ${f2(H8(.02))}Q${f2(cx)} ${f2(H8(.0))} ${f2(cx + hw * .9)} ${f2(H8(.02))}` }, gTesta);
    } else {
      const tesa = hat === 'tesa' ? 2.05 : 1.62;
      nodo('path', { class: 'p0', d: morbido(simmetrico(cx, [[0, testaTop - .035 * u], [hw * .55, testaTop - .036 * u], [hw * .88, testaTop - .02 * u], [hw * .98, H8(.028)], [hw * tesa, H8(.034)], [hw * tesa * 1.02, H8(.043), 1], [hw * .9, H8(.05)], [0, H8(.05)]])) }, gTesta);
      nodo('path', { class: 'l1', 'stroke-width': f2(.006 * u), d: `M${f2(cx - hw * .97)} ${f2(H8(.022))}Q${f2(cx)} ${f2(H8(.03))} ${f2(cx + hw * .97)} ${f2(H8(.022))}` }, gTesta);
    }
  } else if (hair === 'cappuccio') {
    const pts = [[0, testaTop - .014 * u], [hw * .85, testaTop - .002 * u], [hw * 1.22, H8(.05)], [hw * 1.22, H8(.105)], [nHW + .04 * u, Y(L.neck) + .004 * u], [nHW + .055 * u, Y(L.shoulder) + .01 * u], [nHW + .02 * u, Y(L.shoulder) + .05 * u], [0, Y(L.shoulder) + .055 * u]];
    nodo('path', { class: 'p0', d: morbido(simmetrico(cx, pts)) }, gTesta);
    nodo('path', { class: 'l1', 'stroke-width': lw2, d: `M${f2(cx)} ${f2(testaTop - .01 * u)}Q${f2(cx + .003 * u)} ${f2(H8(.07))} ${f2(cx)} ${f2(Y(L.shoulder) + .045 * u)}` }, gTesta);
    nodo('path', { class: 'l2', 'stroke-width': lw2, d: `M${f2(cx - nHW - .045 * u)} ${f2(Y(L.shoulder) + .01 * u)}Q${f2(cx)} ${f2(Y(L.shoulder) + .07 * u)} ${f2(cx + nHW + .045 * u)} ${f2(Y(L.shoulder) + .01 * u)}` }, gTesta);
  }

  // tote bag: appesa a una spalla, sopra al braccio
  let tote = null;
  if (tr.acc === 'tote') {
    const s = tr.accSide, S = spalla(s);
    tote = nodo('g', null, gSu);
    const bx = S[0] + s * .03 * u, top = Y(L.waist) - .01 * u, bw = .11 * u, bh = .12 * u;
    nodo('path', { class: 'l1', 'stroke-width': f2(.006 * u), d: `M${f2(S[0] - s * .02 * u)} ${f2(S[1] - .03 * u)}L${f2(bx - s * .035 * u)} ${f2(top + .004 * u)}M${f2(S[0] + s * .01 * u)} ${f2(S[1] - .03 * u)}L${f2(bx + s * .03 * u)} ${f2(top + .004 * u)}` }, tote);
    nodo('path', { class: 'p1', d: morbido([[bx - bw / 2, top, 1], [bx + bw / 2, top, 1], [bx + bw / 2 + .006 * u, top + bh, 1], [bx - bw / 2 - .006 * u, top + bh, 1]]) }, tote);
  }

  /* -------- animazione da fermo -------- */
  const st = {
    w: (rng() - .5) * 1.6, wT: 0, tilt: (rng() - .5) * 4, tiltT: 0, ph: rng() < .6 ? 1 : 0, phT: 0,
    nod: 0, nodT: 0,
    next: null,
    bP: 3.6 + rng() * 1.6, bPh: rng() * 6.28, sP: 7 + rng() * 5, sPh: rng() * 6.28, sP2: 11 + rng() * 6,
  };
  st.wT = st.w; st.tiltT = st.tilt; st.phT = st.ph;
  const legLen = (L.ankle - L.hip) * u;
  const telefono = bracci.find((b) => b.tel);

  function evento() {
    const x = rng();
    if (telefono && x < .45) st.phT = st.phT > .5 ? 0 : 1;
    else if (x < .75) st.wT = [-1, -.6, -.2, .3, .7, 1][Math.floor(rng() * 6)];
    else st.tiltT = rng() < .3 ? 0 : (rng() - .5) * 9;
    if (rng() < .25) st.tiltT = (rng() - .5) * 8;
  }

  return function update(t, dt, m, ridotto) {
    if (st.next === null) st.next = t + 1 + rng() * 6;
    if (!ridotto && t >= st.next) { evento(); st.next = t + 2.8 + rng() * 6.5; }
    const passi = Math.max(1, Math.ceil(dt / 0.02)), h = dt / passi;
    for (let i = 0; i < passi; i++) {
      molla(st, 'w', st.wT, h, 1.6);
      molla(st, 'tilt', st.tiltT, h, 1.4);
      molla(st, 'ph', st.phT, h, 2.2);
    }
    const b = Math.sin(t * 2 * Math.PI / st.bP + st.bPh);
    const sway = (Math.sin(t * 2 * Math.PI / st.sP + st.sPh) * .45 + Math.sin(t * 2 * Math.PI / st.sP2 + st.sPh * 1.7) * .25) * m;
    const d = st.w * .011 * u * m;
    const legRot = Math.atan2(d, legLen) / RAD;
    gCorpo.setAttribute('transform', `rotate(${f2(sway)} ${f2(cx)} ${f2(base)})`);
    gambe.forEach((g, i) => {
      // la gamba che porta il peso resta dritta, l'altra si rilassa un poco
      const carico = (i === 0 ? -1 : 1) * st.w;
      const extra = clamp(-carico, 0, 1) * .6 * m;
      g.g.setAttribute('transform', `rotate(${f2(legRot + (i === 0 ? -extra : extra))} ${f2(g.fx)} ${f2(base)})`);
    });
    const hipTilt = -st.w * .9 * m;
    gSu.setAttribute('transform', `translate(${f2(d)} 0) rotate(${f2(hipTilt)} ${f2(cx)} ${f2(Y(L.hip))})`);
    const breath = b * .0016 * u * m;
    gBraccia.setAttribute('transform', `translate(0 ${f2(-breath)})`);
    if (tote) tote.setAttribute('transform', `translate(0 ${f2(-breath)})`);
    torso.setAttribute('transform', `translate(0 ${f2(Y(L.waist))}) scale(1 ${(1 + b * .0045 * m).toFixed(4)}) translate(0 ${f2(-Y(L.waist))})`);
    const chinaTel = telefono ? (1 - st.ph) * 7 : 0;
    const tilt = (st.tilt - st.w * 1.2) * m + (-hipTilt) * .6;
    gTesta.setAttribute('transform', `translate(0 ${f2(-breath + (telefono ? (1 - st.ph) * .007 * u * m : 0))}) rotate(${f2(tilt)} ${f2(cx)} ${f2(Y(L.neck))})`);
    if (chinaTel) {/* la testa che guarda in basso: resa dall'abbassamento */}
    if (coda) coda.g.setAttribute('transform', `rotate(${f2(-sway * 2.5 - tilt * .6)} ${f2(coda.x)} ${f2(coda.y)})`);
    if (telefono) {
      const P = {}, A = POSE.tel_giu, Bp = POSE.tel_su, k = st.ph * st.ph * (3 - 2 * st.ph);
      for (const key in A) P[key] = lerp(A[key], Bp[key], k);
      disegnaBraccio(telefono, P);
      disegnaTelefono(telefono, (k - .55) / .3);
    }
  };
}

/* ------------------------------------------------------ figura di profilo */

const G = (p, c, w) => { const dp = ((p - c + 1.5) % 1) - .5; return Math.exp(-(dp / w) * (dp / w)); };
const gaitHip = (p) => 5 + 17 * Math.cos(2 * Math.PI * p);
const gaitKnee = (p) => 4 + 14 * G(p, .13, .07) + 56 * G(p, .73, .11);
const gaitAnkle = (p) => -5 * G(p, .06, .04) + 9 * G(p, .42, .12) - 18 * G(p, .63, .06) + 5 * G(p, .8, .09);

function figuraProfilo(root, tr, cx, base, rng) {
  const u = tr.H, y0 = base - u, L = punti(tr.child);
  const Y = (f) => y0 + f * u;
  const B = tr.build, fem = tr.fem, ch = tr.child;
  const hs = L.chin / 0.132;
  const thigh = (L.knee - L.hip - .005) * u, shin = (L.ankle - L.knee) * u;
  const cl = ({ cappotto: .016, giacca: .01, felpa: .014, maglione: .006 })[tr.top] * u;
  const bare = tr.bottom === 'gonna';
  const fsc = ch ? .9 : 1;
  const FOOT = tr.heels
    ? [[-.012, -.014], [-.024, .006], [-.026, .02], [-.022, .026, 1], [.02, .03], [.09, .042, 1], [.112, .04], [.106, .03], [.06, .018], [.02, .0], [.012, -.016]]
    : [[-.014, -.014], [-.027, .008], [-.03, .03], [-.025, .042, 1], [.104, .042, 1], [.117, .035], [.11, .024], [.07, .014], [.03, .0], [.016, -.016]];
  const SUOLO = tr.heels ? [[-.022, .042], [.09, .042], [.11, .042]] : [[-.025, .042], [.104, .042], [.117, .04]];

  const gFar = nodo('g', null, root);
  const farArm = { u: nodo('path', { class: 'p0' }, gFar), f: nodo('path', { class: 'p0' }, gFar), h: nodo('path', { class: 'p0' }, gFar) };
  const gamba = (cls) => ({ t: nodo('path', { class: cls }, root), s: nodo('path', { class: cls }, root), f: nodo('path', { class: cls }, root), heel: tr.heels ? nodo('path', { class: cls }, root) : null });
  const legFar = gamba('p2');
  const legNear = gamba('p0');
  const gBusto = nodo('g', null, root);
  const corpo = nodo('path', { class: 'p0' }, gBusto);
  const veste = nodo('path', { class: 'p0' }, gBusto);
  const dettagli = nodo('path', { class: 'l1', 'stroke-width': f2(.003 * u) }, gBusto);
  const gonna = bare ? nodo('path', { class: 'p0' }, gBusto) : null;
  const accessori = nodo('g', null, gBusto);
  const nearArm = { u: nodo('path', { class: 'p1' }, gBusto), f: nodo('path', { class: 'p1' }, gBusto), h: nodo('path', { class: 'sk' }, gBusto) };
  const gTesta = nodo('g', null, gBusto);

  // busto (fisso; si muove col gruppo)
  const bx = (v) => cx + v * u * B;
  const by = (v) => Y(v);
  const tor = [
    [bx(-.022), by(L.neck - .005)], [bx(-.045), by(L.shoulder + .005)], [bx(-.058), by(L.armpit)],
    [bx(fem ? -.044 : -.05), by(L.waist - .02)], [bx(-.046), by(L.waist + .03)], [bx(fem ? -.068 : -.062), by(L.hip + .015)],
    [bx(-.05), by(L.crotch + .01)], [bx(0), by(L.crotch + .005)], [bx(.04), by(L.crotch - .01)],
    [bx(.052), by(L.hip - .02)], [bx(.048), by(L.waist)], [bx(fem ? .074 : .064), by(L.chest + .02)],
    [bx(.055), by(L.shoulder + .01)], [bx(.03), by(L.neck)],
  ];
  corpo.setAttribute('d', morbido(tor));

  // testa di profilo (rivolta a +x)
  const hx = cx + .012 * u, hy = y0;
  const HP = (x, y) => [hx + x * u * hs * (ch ? .9 : 1), hy + y * u * hs];
  nodo('path', { class: 'sk', d: capsula(hx - .006 * u, Y(L.chin) - .02 * u, .026 * u * (ch ? 1.1 : 1), cx + .004 * u, Y(L.neck) + .012 * u, .028 * u * B) }, gTesta);
  nodo('path', {
    class: 'sk', d: morbido([HP(0, 0), HP(.034, .01), HP(.047, .036), HP(.05, .06), HP(.056, .074), HP(.049, .086), HP(.048, .1), HP(.04, .118), HP(.018, .128), HP(-.004, .122),
      HP(-.03, .112), HP(-.05, .088), HP(-.056, .052), HP(-.04, .012)])
  }, gTesta);
  let coda = null;
  const lw = f2(.0028 * u);
  const hair = tr.hair;
  const capelliCorti = () => nodo('path', { class: 'p0', d: morbido([HP(.042, .028), HP(.03, .004), HP(0, -.006), HP(-.042, .01), HP(-.062, .05), HP(-.057, .092), HP(-.034, .116, 1), HP(-.016, .1), HP(-.008, .07), HP(.008, .05), HP(.03, .036)]) }, gTesta);
  if (hair === 'corti' && !fem) capelliCorti();
  else if (hair === 'corti') nodo('path', { class: 'p0', d: morbido([HP(.046, .03), HP(.032, .002), HP(0, -.008), HP(-.046, .01), HP(-.066, .055), HP(-.062, .1), HP(-.05, .14, 1), HP(-.012, .14, 1), HP(-.004, .1), HP(.006, .056), HP(.034, .04)]) }, gTesta);
  else if (hair === 'calvo') nodo('path', { class: 'p0', d: morbido([HP(-.05, .05), HP(-.058, .08), HP(-.04, .112, 1), HP(-.014, .1), HP(-.012, .07), HP(-.03, .056)]) }, gTesta);
  else if (hair === 'lunghi') {
    const fondo = (L.shoulder + .02 + tr.hairLen * .1) / hs;
    nodo('path', { class: 'p0', d: morbido([HP(.046, .03), HP(.032, .0), HP(0, -.01), HP(-.046, .008), HP(-.068, .06), HP(-.072, .12), HP(-.066, fondo - .02), HP(-.05, fondo, 1), HP(-.026, fondo - .01, 1), HP(-.02, .13), HP(-.006, .09), HP(.004, .05), HP(.03, .038)]) }, gTesta);
  } else if (hair === 'coda' || hair === 'chignon') {
    nodo('path', { class: 'p0', d: morbido([HP(.044, .03), HP(.031, .002), HP(0, -.008), HP(-.044, .01), HP(-.062, .05), HP(-.058, .09), HP(-.04, .114, 1), HP(-.016, .1), HP(-.006, .07), HP(.008, .05), HP(.03, .036)]) }, gTesta);
    if (hair === 'chignon') {
      const [px, py] = tr.bunHigh ? HP(-.05, .012) : HP(-.066, .07);
      nodo('path', { class: 'p0', d: ellisse(px, py, .028 * u * hs, .026 * u * hs) }, gTesta);
    } else {
      const [px, py] = HP(-.06, .055);
      coda = { g: nodo('g', null, gTesta), x: px, y: py };
      const tl = (.07 + tr.hairLen * .12) * u;
      nodo('path', { class: 'p0', d: morbido([[px + .006 * u, py - .01 * u], [px - .018 * u, py + .006 * u], [px - .026 * u, py + tl * .5], [px - .012 * u, py + tl, 1], [px - .004 * u, py + tl * .5], [px + .004 * u, py + .014 * u]]) }, coda.g);
      nodo('path', { class: 'sk', d: ellisse(px - .002 * u, py, .006 * u, .011 * u) }, coda.g);
    }
  } else if (hair === 'cappello') {
    capelliCorti();
    if (fem && tr.hairLen > .4) nodo('path', { class: 'p0', d: morbido([HP(-.03, .05), HP(-.064, .06), HP(-.07, .13), HP(-.06, (L.shoulder + .05) / hs, 1), HP(-.03, (L.shoulder + .03) / hs, 1), HP(-.02, .1)]) }, gTesta);
    if (tr.hat === 'berretto') nodo('path', { class: 'p0', d: morbido([HP(.046, .05, 1), HP(.045, .02), HP(.02, -.02), HP(-.03, -.02), HP(-.062, .03), HP(-.066, .07, 1)]) }, gTesta);
    else if (tr.hat === 'coppola') nodo('path', { class: 'p0', d: morbido([HP(.085, .045, 1), HP(.05, .03), HP(.02, -.012), HP(-.04, -.004), HP(-.064, .04), HP(-.06, .056, 1), HP(.05, .046)]) }, gTesta);
    else {
      const t = tr.hat === 'tesa' ? 1.35 : 1;
      nodo('path', { class: 'p0', d: morbido([HP(.04 + .055 * t, .036), HP(.04 + .06 * t, .044, 1), HP(-.06 - .045 * t, .044, 1), HP(-.06 - .04 * t, .036), HP(-.052, .03), HP(-.046, -.03), HP(-.01, -.036), HP(.03, -.03), HP(.04, .028)]) }, gTesta);
    }
  } else if (hair === 'cappuccio') {
    nodo('path', { class: 'p0', d: morbido([HP(.05, .034), HP(.04, .0), HP(0, -.018), HP(-.05, -.002), HP(-.078, .05), HP(-.08, .12), HP(-.07, (L.shoulder + .04) / hs), HP(-.02, (L.shoulder + .01) / hs), HP(.0, .1), HP(.012, .06), HP(.034, .044)]) }, gTesta);
  }

  // indumento (ricalcolato ogni frame per l'orlo che segue le ginocchia)
  function veste_d(kMin, kMax) {
    const c = cl / u;
    let hemY, front, back;
    if (tr.top === 'cappotto') hemY = tr.coatLong ? L.knee + .07 : L.crotch + .07;
    else if (tr.top === 'giacca') hemY = L.crotch + .008;
    else if (tr.top === 'felpa') hemY = L.hip + .04;
    else hemY = L.hip + .02;
    const flare = tr.top === 'cappotto' ? (tr.coatLong ? .03 : .015) : 0;
    front = Math.max(cx + (.06 + c + flare) * u * B, kMax + (tr.top === 'cappotto' && tr.coatLong ? .04 * u : 0));
    back = Math.min(cx - (.068 + c + flare) * u * B, kMin - (tr.top === 'cappotto' && tr.coatLong ? .04 * u : 0));
    const pts = [
      [bx(-.024 - c), by(L.neck - (tr.top === 'cappotto' ? .022 : .006))], [bx(-.05 - c), by(L.shoulder + .006)], [bx(-.062 - c), by(L.armpit)],
      [bx((fem ? -.048 : -.054) - c), by(L.waist)], [bx((fem ? -.07 : -.066) - c), by(Math.min(L.hip + .015, hemY - .01))],
    ];
    if (hemY > L.hip + .03) pts.push([back + .01 * u, by(hemY - .02)]);
    pts.push([back, by(hemY), 1], [front, by(hemY), 1]);
    if (hemY > L.hip + .03) pts.push([front - .008 * u, by(hemY - .03)]);
    pts.push([bx(.056 + c), by(Math.min(L.hip - .02, hemY - .02))], [bx(.052 + c), by(L.waist)], [bx((fem ? .078 : .068) + c), by(L.chest + .02)],
      [bx(.058 + c), by(L.shoulder + .008)], [bx(.034 + c * .5), by(L.neck - (tr.top === 'cappotto' ? .014 : 0))]);
    let det = '';
    if (tr.top === 'cappotto' && tr.belt) det = `M${f2(bx(-.056 - c))} ${f2(by(L.waist))}L${f2(bx(.054 + c))} ${f2(by(L.waist))}`;
    else if (tr.top === 'felpa') det = `M${f2(bx(-.066 - c))} ${f2(by(hemY - .02))}L${f2(bx(.054 + c))} ${f2(by(hemY - .02))}`;
    else if (tr.top === 'cappotto' || tr.top === 'giacca') det = `M${f2(bx(.03))} ${f2(by(L.neck + .01))}Q${f2(bx(.07 + c))} ${f2(by(L.chest))} ${f2(bx(.062 + c))} ${f2(by(L.waist + .01))}`;
    return { d: morbido(pts), det };
  }
  if (tr.hair === 'cappuccio' || tr.top !== 'felpa') {/* niente */}
  else nodo('path', { class: 'p0', d: morbido([[bx(-.02), by(L.neck - .025)], [bx(-.055), by(L.neck - .005)], [bx(-.07), by(L.shoulder + .03)], [bx(-.05), by(L.shoulder + .04)], [bx(-.03), by(L.neck + .01)]]) }, accessori);

  if (tr.acc === 'zaino') {
    nodo('path', { class: 'p1', d: morbido([[bx(-.05), by(L.shoulder + .02)], [bx(-.105), by(L.shoulder + .03)], [bx(-.125), by(L.armpit + .02)], [bx(-.12), by(L.waist + .04), 1], [bx(-.055), by(L.waist + .05), 1]]) }, accessori);
    nodo('path', { class: 'l1', 'stroke-width': f2(.012 * u), d: `M${f2(bx(-.03))} ${f2(by(L.shoulder))}Q${f2(bx(.05))} ${f2(by(L.shoulder + .02))} ${f2(bx(.02))} ${f2(by(L.armpit + .04))}` }, accessori);
  }
  let borsa = null;
  if (tr.acc === 'borsa' || tr.acc === 'tote') {
    nodo('path', { class: 'l1', 'stroke-width': f2(.006 * u), d: tr.acc === 'borsa' ? `M${f2(bx(-.02))} ${f2(by(L.shoulder - .005))}Q${f2(bx(.06))} ${f2(by(L.chest + .04))} ${f2(bx(.02))} ${f2(by(L.hip - .02))}` : `M${f2(bx(.02))} ${f2(by(L.shoulder - .005))}L${f2(bx(.005))} ${f2(by(L.waist))}` }, accessori);
    borsa = nodo('g', null, accessori);
    const [w, h] = tr.acc === 'borsa' ? [.085, .07] : [.1, .12];
    const top = tr.acc === 'borsa' ? L.hip - .025 : L.waist;
    borsa.cx = bx(-.005); borsa.cy = by(top);
    nodo('path', { class: 'p1', d: morbido([[bx(-.005 - w / 2), by(top), 1], [bx(-.005 + w / 2), by(top), 1], [bx(-.002 + w / 2), by(top) + h * u, 1], [bx(-.008 - w / 2), by(top) + h * u, 1]]) }, borsa);
  }

  const dims = {
    Lu: (ch ? .16 : .172) * u, Lf: (ch ? .14 : .148) * u, Lh: (ch ? .08 : .086) * u,
    r0: .027 * u + cl * .45, r1: .02 * u + cl * .4, r2: .015 * u + cl * .4, rh0: .015 * u, rh1: .011 * u,
  };
  const S = [cx + .002 * u, Y(L.shoulder) + .024 * u];
  function braccio(b, a, flex) {
    const du = [Math.sin(a * RAD), Math.cos(a * RAD)], E = [S[0] + du[0] * dims.Lu, S[1] + du[1] * dims.Lu];
    const af = a + flex, df = [Math.sin(af * RAD), Math.cos(af * RAD)], Wr = [E[0] + df[0] * dims.Lf, E[1] + df[1] * dims.Lf];
    const ah = af + 6, dh = [Math.sin(ah * RAD), Math.cos(ah * RAD)];
    const W0 = [Wr[0] - df[0] * dims.r2 * .8, Wr[1] - df[1] * dims.r2 * .8], Hn = [Wr[0] + dh[0] * dims.Lh, Wr[1] + dh[1] * dims.Lh];
    b.u.setAttribute('d', capsula(S[0], S[1], dims.r0, E[0], E[1], dims.r1));
    b.f.setAttribute('d', capsula(E[0], E[1], dims.r1 * .97, Wr[0], Wr[1], dims.r2));
    b.h.setAttribute('d', capsula(W0[0], W0[1], dims.rh0, Hn[0], Hn[1], dims.rh1));
  }

  const rt0 = (bare ? .044 : .047 + tr.loose * .5) * u * B, rt1 = (bare ? .028 : .032 + tr.loose) * u;
  const rs1 = (bare ? .017 : .027 + tr.loose * .6) * u;
  function cinematica(p) {
    const a = gaitHip(p), k = gaitKnee(p), an = gaitAnkle(p);
    const K = [Math.sin(a * RAD) * thigh, Math.cos(a * RAD) * thigh];
    const as = a - k;
    const A = [K[0] + Math.sin(as * RAD) * shin, K[1] + Math.cos(as * RAD) * shin];
    const fr = (-as - an) * RAD, c = Math.cos(fr), s = Math.sin(fr);
    const rot = ([x, y]) => [A[0] + (x * c - y * s) * u * fsc, A[1] + (x * s + y * c) * u * fsc];
    let maxY = -1e9;
    for (const q of SUOLO) maxY = Math.max(maxY, rot(q)[1]);
    return { a, K, A, rot, maxY, as };
  }
  function disegnaGamba(g, c, hip) {
    const K = [hip[0] + c.K[0], hip[1] + c.K[1]], A = [hip[0] + c.A[0], hip[1] + c.A[1]];
    g.t.setAttribute('d', capsula(hip[0], hip[1], rt0, K[0], K[1], rt1));
    // polpaccio: la tibia è un po' più spessa dietro
    g.s.setAttribute('d', capsula(K[0], K[1], rt1 * .98, A[0], A[1], rs1));
    const pts = FOOT.map(([x, y, cc]) => { const q = c.rot([x, y]); return [q[0] + hip[0], q[1] + hip[1], cc]; });
    g.f.setAttribute('d', morbido(pts));
    if (g.heel) {
      const h0 = c.rot([-.018, .026]), h1 = c.rot([-.016, .042]);
      g.heel.setAttribute('d', capsula(h0[0] + hip[0], h0[1] + hip[1], .005 * u, h1[0] + hip[0], h1[1] + hip[1], .004 * u));
    }
    return K;
  }

  const T = 1.1 * (ch ? .9 : 1) * (.95 + rng() * .1);
  const ph0 = rng();
  const hipY0 = Y(L.hip) + .005 * u;
  // velocità del piede d'appoggio rispetto al bacino (cm/s): utile alla sala per non far "pattinare"
  const c1 = cinematica(.12), c2 = cinematica(.42);
  const velocita = Math.abs(c1.A[0] - c2.A[0]) / (.3 * T);

  return {
    velocita,
    update(t, dt, m, ridotto) {
      const p = ridotto ? (ph0 * .2 + .1) : ((t / T + ph0) % 1 + 1) % 1;
      const cn = cinematica(p), cf = cinematica((p + .5) % 1);
      const hipY = base - Math.max(cn.maxY, cf.maxY);
      const hip = [cx, hipY];
      const kf = disegnaGamba(legFar, cf, hip);
      const kn = disegnaGamba(legNear, cn, hip);
      const dy = hipY - hipY0;
      const lean = 2.5 + Math.sin(4 * Math.PI * p) * .6 * m;
      gBusto.setAttribute('transform', `translate(0 ${f2(dy)}) rotate(${f2(lean)} ${f2(cx)} ${f2(hipY0)})`);
      gFar.setAttribute('transform', `translate(0 ${f2(dy)}) rotate(${f2(lean)} ${f2(cx)} ${f2(hipY0)})`);
      const v = veste_d(Math.min(kn[0], kf[0]), Math.max(kn[0], kf[0]));
      veste.setAttribute('d', v.d);
      dettagli.setAttribute('d', v.det);
      if (gonna) {
        const hemY = Y(L.knee) + (tr.skirtLen - .45) * .14 * u - dy;
        const fl = (.015 + tr.skirtLen * .04) * u;
        const fr = Math.max(cx + .06 * u + fl, Math.max(kn[0], kf[0]) + .03 * u), bk = Math.min(cx - .07 * u - fl, Math.min(kn[0], kf[0]) - .03 * u);
        gonna.setAttribute('d', morbido([[bx(-.05), by(L.waist)], [bx(-.07), by(L.hip + .02)], [bk, hemY, 1], [fr, hemY, 1], [bx(.058), by(L.hip)], [bx(.05), by(L.waist)]]));
      }
      const armN = -(cn.a - 5) * .85, armF = -(cf.a - 5) * .85;
      braccio(nearArm, armN, 14 + Math.max(0, armN) * .7);
      braccio(farArm, armF, 14 + Math.max(0, armF) * .7);
      const nod = Math.sin(4 * Math.PI * p + .5) * .8 * m;
      gTesta.setAttribute('transform', `rotate(${f2(nod - lean * .6)} ${f2(cx)} ${f2(Y(L.neck))})`);
      if (coda) coda.g.setAttribute('transform', `rotate(${f2(Math.sin(4 * Math.PI * p - 1) * 6 * m + 8)} ${f2(coda.x)} ${f2(coda.y)})`);
      if (borsa) borsa.setAttribute('transform', `rotate(${f2(Math.sin(2 * Math.PI * p) * 3 * m)} ${f2(borsa.cx)} ${f2(borsa.cy - .1 * u)})`);
    },
  };
}

/* ---------------------------------------------------------------- export */

export function creaPersona({ seed = 1, tipo = 'fermo', altezzaCm, dir = 1, ...forza } = {}) {
  assicuraStile();
  const rng = mulberry32(hashSeed(seed));
  const cammina = tipo === 'cammina';
  const genere = rng();
  const kind = forza.variante || (cammina ? (genere < .1 ? 'bambino' : 'adulto') : (genere < .12 ? 'coppia' : genere < .2 ? 'bambino' : 'adulto'));

  const svg = nodo('svg', { xmlns: NS, class: 'persona-bm', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'xMidYMax meet', overflow: 'visible' });
  const gRoot = nodo('g', null, svg);
  const updaters = [];
  let W, Hbox, velocita = 0;

  const applicaForza = (tr) => { for (const k in forza) if (k !== 'variante' && k in tr) tr[k] = forza[k]; return tr; };

  if (kind === 'coppia' && !cammina) {
    const a = applicaForza(generaTratti(rng, { altezzaCm, tipo }));
    const b = generaTratti(rng, { fem: rng() < .7 ? !a.fem : a.fem, tipo });
    // altezze plausibili tra loro
    if (altezzaCm) b.H = clamp(altezzaCm * (0.92 + rng() * .1), 150, 195);
    if (b.pose === 'telefono' && a.pose === 'telefono') b.pose = 'giu';
    Hbox = Math.max(a.H, b.H);
    const gap = .115 * Hbox + rng() * .03 * Hbox;
    W = .36 * Hbox + 2 * gap;
    const cxm = W / 2;
    a.phoneSide = 1; b.phoneSide = -1;
    const left = rng() < .5 ? a : b, right = left === a ? b : a;
    updaters.push(figuraSchiena(gRoot, left, cxm - gap, Hbox, rng));
    updaters.push(figuraSchiena(gRoot, right, cxm + gap, Hbox, rng));
  } else {
    const tr = applicaForza(generaTratti(rng, { altezzaCm, bambino: kind === 'bambino', tipo }));
    Hbox = tr.H;
    if (cammina) {
      W = .5 * Hbox;
      const gDir = nodo('g', dir < 0 ? { transform: `translate(${f2(W)} 0) scale(-1 1)` } : null, gRoot);
      const fig = figuraProfilo(gDir, tr, W / 2, Hbox, rng);
      velocita = fig.velocita;
      updaters.push(fig.update);
    } else {
      W = .36 * Hbox;
      updaters.push(figuraSchiena(gRoot, tr, W / 2, Hbox, rng));
    }
  }
  W = f2(W); Hbox = f2(Hbox);
  svg.setAttribute('viewBox', `0 0 ${W} ${Hbox}`);
  svg.style.overflow = 'visible';

  let tPrec = null;
  function update(t, dt) {
    if (typeof dt !== 'number' || !isFinite(dt)) dt = tPrec === null ? 0 : t - tPrec;
    tPrec = t;
    dt = clamp(dt, 0, .1);
    const ridotto = !!(mqRidotto && mqRidotto.matches);
    const m = ridotto ? .12 : 1;
    for (const u of updaters) u(t, dt, m, ridotto);
  }
  update(0, 0);
  return { el: svg, larghezzaCm: W, altezzaCm: Hbox, velocitaCm: f2(velocita), update };
}
