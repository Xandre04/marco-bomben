// Galleria immersiva: la sala in prospettiva (contratto: galleria/CONTRATTO.md, §4).
//
// Mondo in centimetri: X lungo il muro, Y altezza da terra, z distanza dal muro verso chi guarda.
// La camera sta a Zc cm dal muro, occhi a 160 cm (± un poco di parallasse). Per un punto a profondità
// d = Zc − z la proiezione è: x = cx + (X − camX)·f/d,  y = orizzonte + (occhi − Y)·f/d.
// Il muro è un piano a d = Zc, quindi ha una scala sola s = f/Zc: le pareti (quadro, faretti, didascalia)
// si dimensionano una volta in pixel (al resize) e a ogni frame si spostano solo con translate.
// Le persone stanno ferme in profondità: anche loro solo translate. Il pavimento è un piano CSS 3D con
// perspective = f, che dà la stessa proiezione.
// Un solo requestAnimationFrame, in pausa quando la pagina non si vede.

const carica = (nome) => import(`./${nome}.js`);
const [{ OPERE }, persone, { apriPassaporto }] = await Promise.all([carica('opere'), carica('persone'), carica('passaporto')]);
const { creaPersona } = persone;

const $ = (s) => document.querySelector(s);
const scena = $('#scena'), pav3d = $('#pav3d'), pavimento = $('#pavimento'), muro = $('#muro'), pavLuce = $('#pav-luce');
const sale = $('#sale'), folla = $('#folla'), buio = $('#buio');
const btnPrec = $('#prec'), btnSucc = $('#succ'), btnPass = $('#btn-passaporto'), btnBrusio = $('#btn-brusio'), btnSale = $('#btn-sale');
const striscia = $('#striscia'), annuncio = $('#annuncio');

const N = OPERE.length;
const OCCHI = 160, CENTRO_QUADRO = 150; // cm
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ridotto = matchMedia('(prefers-reduced-motion: reduce)');
const mouseFine = matchMedia('(hover: hover) and (pointer: fine)');

function prng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- vista
const V = { W: 0, H: 0, cx: 0, orizzonte: 0, s: 1, f: 1, Zc: 450, telefono: false, yBase: 0 };
function calcolaVista() {
  const W = innerWidth, H = innerHeight;
  const telefono = W < 700 || W / H < 0.8;
  const Zc = telefono ? 300 : 450;
  // quanta parete si vede in larghezza: ~4,2 m su computer, ~1,5 m su telefono verticale (tela grande)
  const larghezzaVista = clamp((W / H) * 200, 150, 320);
  const s = Math.min(W / larghezzaVista, (0.56 * H) / CENTRO_QUADRO);
  let yCentro = 0.41 * H, yBase = yCentro + CENTRO_QUADRO * s;
  if (yBase > 0.9 * H) { yBase = 0.9 * H; yCentro = yBase - CENTRO_QUADRO * s; }
  Object.assign(V, { W, H, cx: W / 2, s, f: s * Zc, Zc, telefono, yBase, orizzonte: yCentro - (OCCHI - CENTRO_QUADRO) * s });
}

// ---------------------------------------------------------------- pavimento (rovere chiaro)
function texturePavimento() {
  const r = prng(7), doghe = 6, L = 20, lung = 420; // doghe da 20 cm, giunti sfalsati
  const toni = ['#d9c3a3', '#d2b998', '#dcc8ab', '#cfb491', '#d6bf9e', '#e0ccb0', '#ccb08c'];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doghe * L}" height="${lung}" viewBox="0 0 ${doghe * L} ${lung}">`;
  for (let i = 0; i < doghe; i++) {
    let y = -r() * 200;
    while (y < lung) {
      const h = 120 + r() * 160;
      const c = toni[Math.floor(r() * toni.length)];
      svg += `<rect x="${i * L}" y="${y.toFixed(1)}" width="${L}" height="${h.toFixed(1)}" fill="${c}"/>`;
      for (let k = 0; k < 3; k++) {
        const gx = i * L + 2 + r() * (L - 4);
        svg += `<rect x="${gx.toFixed(1)}" y="${y.toFixed(1)}" width="${(0.3 + r() * 0.6).toFixed(2)}" height="${h.toFixed(1)}" fill="${r() > 0.5 ? '#fff' : '#8a6a48'}" opacity="${(0.05 + r() * 0.08).toFixed(2)}"/>`;
      }
      svg += `<rect x="${i * L}" y="${(y + h - 0.5).toFixed(1)}" width="${L}" height="0.6" fill="#7d6040" opacity=".45"/>`;
      y += h;
    }
    svg += `<rect x="${i * L + L - 0.45}" y="0" width="0.45" height="${lung}" fill="#6f5236" opacity=".5"/>`;
  }
  svg += '</svg>';
  pavimento.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  pavimento.style.backgroundSize = `${doghe * L}px ${lung}px`;
  return doghe * L;
}
const PERIODO_PAV = texturePavimento();
const PAV_L = 2400; // cm di larghezza del piano (centrato sulla camera, poi si sposta di camX mod periodo)

// ---------------------------------------------------------------- sale (pareti)
const stanze = OPERE.map((opera, i) => {
  const el = document.createElement('div');
  el.className = 'stanza';
  el.hidden = true;
  const spot = document.createElement('div'); spot.className = 'spot';
  const cono = document.createElement('div'); cono.className = 'cono';
  const pozza = document.createElement('div'); pozza.className = 'pozza';
  const riflesso = document.createElement('div'); riflesso.className = 'riflesso';
  const ombra = document.createElement('div'); ombra.className = 'ombra-quadro';
  const quadro = document.createElement('div'); quadro.className = 'quadro';
  const bordo = document.createElement('div'); bordo.className = 'bordo';
  if (opera.tonda) { quadro.classList.add('tonda'); ombra.classList.add('tonda'); riflesso.style.borderRadius = '50%'; }
  const img = new Image();
  img.decoding = 'async'; img.alt = `${opera.titolo}, ${opera.autore}`; img.draggable = false;
  img.width = opera.imgW; img.height = opera.imgH;
  quadro.append(img);
  const imgR = new Image(); imgR.decoding = 'async'; imgR.alt = ''; imgR.draggable = false;
  riflesso.append(imgR);
  const dida = document.createElement('button');
  dida.type = 'button'; dida.className = 'didascalia';
  dida.setAttribute('aria-label', `${opera.titolo}: apri il passaporto dell’opera`);
  const anno = opera.anno ?? 's.d.';
  dida.innerHTML = `<strong></strong><span class="a"></span><span class="t"></span><em>Apri il passaporto →</em>`;
  dida.querySelector('strong').textContent = opera.titolo;
  dida.querySelector('.a').textContent = `${opera.autore}, ${anno}`;
  dida.querySelector('.t').textContent = opera.tecnica || '';
  dida.addEventListener('click', (e) => { if (trascinato) { e.preventDefault(); return; } apri(i); });
  el.append(spot, cono, pozza, riflesso, ombra, quadro, bordo, dida);
  sale.append(el);
  return { opera, i, X: 0, el, spot, cono, pozza, riflesso, ombra, quadro, bordo, img, imgR, dida,
    l: opera.misure?.l || 80, a: opera.misure?.a || 80, p: opera.misure?.p || 3.5, persone: [], caricata: false, visibile: false };
});

function caricaImmagini(i) {
  for (let k = i - 1; k <= i + 1; k++) {
    const st = stanze[k];
    if (!st || st.caricata) continue;
    st.caricata = true;
    st.img.fetchPriority = k === i ? 'high' : 'low';
    st.img.src = st.opera.img; st.imgR.src = st.opera.img;
  }
}

function px(el, x, y, w, h) { Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); }

// rettangolo a schermo (camera a riposo davanti al quadro) di cose sul muro e delle persone
function rettQuadro(st) {
  const { s, cx, orizzonte } = V, yC = orizzonte + (OCCHI - CENTRO_QUADRO) * s;
  return { x0: cx - st.l / 2 * s, x1: cx + st.l / 2 * s, y0: yC - st.a / 2 * s, y1: yC + st.a / 2 * s };
}
function sovrapp(a, b) { return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); }
function area(r) { return (r.x1 - r.x0) * (r.y1 - r.y0); }

function disponiStanza(st) {
  const { s } = V, { l, a } = st;
  const yQ = -(CENTRO_QUADRO + a / 2) * s; // top del quadro rispetto alla base del muro
  px(st.quadro, -l / 2 * s, yQ, l * s, a * s);
  const scost = 1.6 * s; // ombra portata: la luce viene dall'alto e un po' davanti
  px(st.ombra, -l / 2 * s + 0.3 * s, yQ + scost, l * s, a * s);
  st.ombra.style.setProperty('--sb', `${(2.2 * s).toFixed(1)}px`);
  px(st.spot, -(l / 2 + 110) * s, -(CENTRO_QUADRO + a / 2 + 150) * s, (l + 220) * s, (a + 230) * s);
  px(st.cono, -(l / 2 + 40) * s, -(CENTRO_QUADRO + a / 2 + 160) * s, (l + 80) * s, (a + 150) * s);
  px(st.pozza, -(l / 2 + 70) * s, -2, (l + 140) * s, 40 * s * 160 / V.Zc);
  // riflesso morbido: copia capovolta, schiacciata e sfocata appena sotto il battiscopa
  const hR = Math.min(a * s * 0.32, 70);
  px(st.riflesso, -l / 2 * s * 0.92, 4, l * s * 0.92, hR);
  // spessore del telaio: striscia laterale, larghezza e lato decisi a ogni frame
  px(st.bordo, 0, yQ, 1, a * s);
  st.bordo.hidden = st.opera.tonda;
  // didascalia: a destra del quadro a 140 cm; su telefono sotto il quadro, allineata al bordo destro
  const fs = clamp(s * 3.6, 10, 12.5);
  st.dida.style.setProperty('--fs', `${fs}px`);
  const wD = fs * 13.5;
  if (V.telefono) {
    st.dida.style.left = `${Math.max(l / 2 * s - wD, -V.W / 2 + 12)}px`;
    st.dida.style.top = `${-(CENTRO_QUADRO - a / 2 - 14) * s}px`;
  } else {
    st.dida.style.left = `${(l / 2 + 24) * s}px`;
    st.dida.style.top = `${-142 * s}px`;
  }
}

// ---------------------------------------------------------------- persone
function nuovoVisitatore(opts) {
  const p = creaPersona(opts);
  const el = document.createElement('div');
  el.className = 'visitatore';
  const piedi = document.createElement('div'); piedi.className = 'piedi';
  p.el.setAttribute('aria-hidden', 'true');
  el.append(piedi, p.el);
  return { p, el, piedi, X: 0, z: 0, d: 1, k: 1 };
}

function dimensionaVisitatore(v) {
  const { f, Zc } = V;
  v.d = Zc - v.z; v.k = f / v.d;
  const w = v.p.larghezzaCm * v.k, h = v.p.altezzaCm * v.k;
  Object.assign(v.p.el.style, { left: `${-w / 2}px`, top: `${-h}px`, width: `${w}px`, height: `${h}px` });
  const wp = v.p.larghezzaCm * 1.25 * v.k, hp = Math.max(4, 160 * f * 36 / (v.d * v.d));
  Object.assign(v.piedi.style, { left: `${-wp / 2}px`, top: `${-hp / 2}px`, width: `${wp}px`, height: `${hp}px` });
  // profondità di campo: vicini più scuri e sfocati, lontani appena più chiari
  const d = v.d;
  const blur = d < 210 ? clamp((210 - d) / 32, 0, 5) : 0;
  const luce = d < 210 ? 0.55 + 0.45 * (d / 210) : Math.min(1.25, 1 + (d - 210) / 900);
  v.el.style.filter = `${blur ? `blur(${blur.toFixed(1)}px) ` : ''}brightness(${luce.toFixed(2)})`;
  v.el.style.zIndex = String(Math.round(1000 - d));
}

function rettVisitatore(v, Xrel, largo = 0.7) {
  const { cx, orizzonte, f, Zc } = V, d = Zc - v.z, k = f / d;
  const w = v.p.larghezzaCm * largo * k, xf = cx + Xrel * k, yf = orizzonte + OCCHI * k;
  return { x0: xf - w / 2, x1: xf + w / 2, y0: yf - v.p.altezzaCm * k, y1: yf };
}

function popolaStanza(st) {
  const r = prng(st.i * 9973 + 17);
  const quanti = 2 + Math.floor(r() * 3); // 2–4
  for (let j = 0; j < quanti; j++) {
    const lato = j % 2 === 0 ? (r() > 0.5 ? 1 : -1) : -st.persone[j - 1].lato;
    const v = nuovoVisitatore({ seed: st.i * 31 + j * 7 + 1, tipo: 'fermo', altezzaCm: Math.round(156 + r() * 34), dir: r() > 0.5 ? 1 : -1 });
    v.lato = lato; v.rz = r(); v.rx = r(); v.davanti = j === 2; // il terzo si ferma un po' davanti al quadro
    st.persone.push(v);
    folla.append(v.el);
    v.el.hidden = true;
  }
}

let occupati = []; // persone già messe (tutte le stanze), per non ammucchiarle
// colloca le persone di una stanza per la vista attuale (deterministico) senza coprire più di ~15% del quadro
function collocaPersone(st) {
  const zMax = V.telefono ? 110 : 180;
  const rq = rettQuadro(st), aq = area(rq);
  const { s, orizzonte } = V;
  const fsD = clamp(s * 3.6, 10, 12.5), wD = fsD * 13.5, hD = fsD * 7;
  const rd = V.telefono
    ? { x0: rq.x1 - wD, x1: rq.x1, y0: orizzonte + (OCCHI - CENTRO_QUADRO + st.a / 2 + 14) * s, y1: orizzonte + (OCCHI - CENTRO_QUADRO + st.a / 2 + 14) * s + hD }
    : { x0: rq.x1 + 24 * s, x1: rq.x1 + 24 * s + wD, y0: orizzonte + 18 * s, y1: orizzonte + 18 * s + hD };
  const fatte = [];
  for (const v of st.persone) {
    v.z = lerp(60, zMax, Math.pow(v.rz, 1.5)); // più gente vicino al muro che vicino a chi guarda
    let Xrel = v.davanti ? v.lato * (st.l / 2 - 15 + v.rx * 30) : v.lato * (st.l / 2 + 25 + v.rx * V.vuoto * 0.42);
    if (V.telefono) Xrel = v.lato * (st.l * 0.35 + v.rx * 20); // su telefono si vede poco muro: partono vicini e la spinta li sposta
    for (let it = 0; it < 120; it++) {
      const rv = rettVisitatore(v, Xrel);
      const copre = fatte.reduce((t, o) => t + sovrapp(o, rq), sovrapp(rv, rq)) / aq;
      const suDida = sovrapp(rettVisitatore(v, Xrel, 1.05), rd) / area(rd);
      const Xa = st.X + Xrel;
      const pigiato = occupati.some((o) => Math.abs(Xa - o.X) < 48 && Math.abs(v.z - o.z) < 70);
      if (copre <= (V.telefono ? 0.1 : 0.12) && suDida <= 0.02 && (!pigiato || it > 60)) { fatte.push(rv); break; }
      Xrel += v.lato * 5;
    }
    v.X = st.X + Xrel;
    occupati.push({ X: v.X, z: v.z });
    dimensionaVisitatore(v);
  }
}

// chi attraversa la scena
const viandante = { v: null, prossimo: 0, vel: 0 };
function programmaViandante(t) { viandante.prossimo = t + 8 + Math.random() * 12; }
function lanciaViandante(t) {
  const dir = Math.random() > 0.5 ? 1 : -1;
  const v = nuovoVisitatore({ seed: Math.floor(Math.random() * 1e6), tipo: 'cammina', altezzaCm: Math.round(158 + Math.random() * 32), dir });
  v.z = lerp(40, Math.min(240, V.Zc - 110), Math.random());
  dimensionaVisitatore(v);
  const mezzaVista = (V.W / 2) / v.k + v.p.larghezzaCm;
  v.X = cam.x - dir * mezzaVista; v.fine = cam.x + dir * mezzaVista;
  viandante.vel = dir * (95 + Math.random() * 40); // cm/s
  folla.append(v.el);
  viandante.v = v;
}

// ---------------------------------------------------------------- camera e navigazione
let corrente = 0;
const cam = { x: 0, y: OCCHI, ox: 0, oy: 0, tx: 0, ty: 0, trasc: 0, base: 0 };
let cammino = null; // { da, a, t0, dur }
let trascinato = false;
let passaportoAperto = false;

function indiceDaHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  const i = OPERE.findIndex((o) => o.id === id);
  return i;
}

function vaiA(i, { subito = false } = {}) {
  i = clamp(i, 0, N - 1);
  if (i === corrente && !subito && !cammino) return;
  const prima = corrente;
  corrente = i;
  caricaImmagini(i);
  const destinazione = stanze[i].X;
  if (subito || ridotto.matches) {
    if (!subito) { buio.classList.add('salto'); buio.style.opacity = '0.55'; setTimeout(() => { buio.style.opacity = '0'; }, 160); }
    cammino = null; cam.base = destinazione; cam.trasc = 0;
  } else {
    let da = cam.base + cam.trasc;
    if (Math.abs(i - prima) > 1) { // salto lungo: breve buio, poi un ultimo tratto a piedi
      buio.classList.add('salto'); buio.style.opacity = '0.6';
      setTimeout(() => { buio.style.opacity = '0'; }, 170);
      da = stanze[i - Math.sign(i - prima)].X;
    }
    cam.trasc = 0; cam.base = da;
    cammino = { da, a: destinazione, t0: performance.now(), dur: 900 };
  }
  aggiornaUI();
  const id = OPERE[i].id;
  if (decodeURIComponent(location.hash.slice(1)) !== id) history.replaceState(null, '', `#${encodeURIComponent(id)}`);
}

function aggiornaUI() {
  const o = OPERE[corrente];
  $('#num').textContent = `Sala ${corrente + 1} / ${N}`;
  $('#tit').textContent = o.titolo;
  btnPrec.disabled = corrente === 0;
  btnSucc.disabled = corrente === N - 1;
  btnPass.setAttribute('aria-label', `Apri il passaporto dell’opera: ${o.titolo}`);
  annuncio.textContent = `Sala ${corrente + 1} di ${N}: ${o.titolo}`;
  for (const b of striscia.children) b.setAttribute('aria-current', String(Number(b.dataset.i) === corrente));
}

function apri(i) {
  passaportoAperto = true;
  const ritorno = document.activeElement;
  apriPassaporto(OPERE[i], { indice: i, totale: N, onClose: () => { passaportoAperto = false; (ritorno && ritorno.isConnected ? ritorno : btnPass).focus?.(); } });
}

btnPrec.addEventListener('click', () => vaiA(corrente - 1));
btnSucc.addEventListener('click', () => vaiA(corrente + 1));
btnPass.addEventListener('click', () => apri(corrente));
addEventListener('keydown', (e) => {
  if (passaportoAperto || !entrato || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); vaiA(corrente + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); vaiA(corrente - 1); }
  else if (e.key === 'Home') { e.preventDefault(); vaiA(0); }
  else if (e.key === 'End') { e.preventDefault(); vaiA(N - 1); }
});
addEventListener('hashchange', () => { const i = indiceDaHash(); if (i >= 0 && i !== corrente) vaiA(i); });

// striscia di miniature
OPERE.forEach((o, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.i = String(i);
  b.setAttribute('aria-label', `Sala ${i + 1}: ${o.titolo}`);
  b.addEventListener('click', () => { vaiA(i); });
  striscia.append(b);
});
let miniatureCaricate = false;
btnSale.addEventListener('click', () => {
  const aperta = striscia.classList.toggle('aperta');
  btnSale.setAttribute('aria-expanded', String(aperta));
  btnSale.setAttribute('aria-label', aperta ? 'Nascondi le sale' : 'Mostra tutte le sale');
  if (aperta && !miniatureCaricate) {
    miniatureCaricate = true;
    [...striscia.children].forEach((b, i) => { b.style.backgroundImage = `url("${OPERE[i].img}")`; });
  }
});

// puntatore, trascinamento, inclinazione
let drag = null;
scena.addEventListener('pointerdown', (e) => {
  if (!entrato || e.button > 0) return;
  drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), dx: 0, attivo: false };
  trascinato = false;
});
addEventListener('pointermove', (e) => {
  if (mouseFine.matches && e.pointerType === 'mouse' && !ridotto.matches) {
    cam.tx = (e.clientX / V.W - 0.5) * 2 * 32;
    cam.ty = -(e.clientY / V.H - 0.5) * 2 * 7;
  }
  if (!drag || e.pointerId !== drag.id) return;
  drag.dx = e.clientX - drag.x0;
  if (!drag.attivo && Math.abs(drag.dx) > 8 && Math.abs(drag.dx) > Math.abs(e.clientY - drag.y0)) {
    drag.attivo = true; trascinato = true; scena.classList.add('trascina');
    try { scena.setPointerCapture(e.pointerId); } catch {}
    if (cammino) { cam.base = camXCammino(performance.now()); cammino = null; }
  }
  if (drag.attivo) {
    let dxCm = -drag.dx / V.s;
    if ((corrente === 0 && dxCm < 0) || (corrente === N - 1 && dxCm > 0)) dxCm *= 0.3; // resistenza ai bordi
    cam.trasc = dxCm;
  }
});
function fineDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const d = drag; drag = null; scena.classList.remove('trascina');
  if (!d.attivo) return;
  const vel = d.dx / Math.max(1, performance.now() - d.t0); // px/ms
  const soglia = Math.min(90, V.W * 0.15);
  if ((d.dx < -soglia || vel < -0.5) && corrente < N - 1) vaiA(corrente + 1);
  else if ((d.dx > soglia || vel > 0.5) && corrente > 0) vaiA(corrente - 1);
  setTimeout(() => { trascinato = false; }, 0);
}
addEventListener('pointerup', fineDrag);
addEventListener('pointercancel', fineDrag);

let inclinazioneBase = null;
function suInclinazione(e) {
  if (ridotto.matches || e.gamma == null) return;
  if (inclinazioneBase == null) inclinazioneBase = e.beta ?? 0;
  const portrait = innerHeight >= innerWidth;
  const lr = portrait ? e.gamma : (e.beta ?? 0);
  const ud = portrait ? (e.beta ?? 0) - inclinazioneBase : 0;
  cam.tx = clamp(lr / 25, -1, 1) * 28;
  cam.ty = clamp(-ud / 25, -1, 1) * 6;
}
async function attivaInclinazione() {
  if (!('DeviceOrientationEvent' in window) || mouseFine.matches) return;
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') return;
    }
    addEventListener('deviceorientation', suInclinazione);
  } catch {}
}

ridotto.addEventListener?.('change', () => { if (ridotto.matches) { cam.tx = 0; cam.ty = 0; } });

// ---------------------------------------------------------------- brusio (WebAudio, nessun file)
const audio = { ctx: null, master: null, acceso: false, timer: 0 };
function rumoreRosa(ctx, secondi) {
  const n = Math.floor(ctx.sampleRate * secondi), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) { // Paul Kellet
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return buf;
}
function preparaAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  const ctx = new AC();
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const buf = rumoreRosa(ctx, 6);
  // fondo: stanza grande, rumore rosa molto filtrato
  const fondo = ctx.createBufferSource(); fondo.buffer = buf; fondo.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.4;
  const gF = ctx.createGain(); gF.gain.value = 0.9;
  fondo.connect(lp).connect(gF).connect(master); fondo.start();
  // voci lontane: banda della voce, ampiezza che respira piano
  const voci = ctx.createBufferSource(); voci.buffer = buf; voci.loop = true; voci.playbackRate.value = 0.83;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.9;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 700;
  const gV = ctx.createGain(); gV.gain.value = 0.18;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.1;
  lfo.connect(lfoG).connect(gV.gain); lfo.start();
  voci.connect(bp).connect(lp2).connect(gV).connect(master); voci.start(0, 2.1);
  Object.assign(audio, { ctx, master, buf });
  return true;
}
function passoOvattato() {
  const { ctx, master, buf } = audio;
  const t = ctx.currentTime + 0.02;
  const coppia = 1 + Math.floor(Math.random() * 3);
  for (let k = 0; k < coppia; k++) {
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 110 + Math.random() * 70;
    const g = ctx.createGain(); g.gain.value = 0;
    const t0 = t + k * (0.5 + Math.random() * 0.12), vol = 0.9 + Math.random() * 0.9;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
    src.connect(lp).connect(g).connect(master);
    src.start(t0, Math.random() * 5, 0.2);
  }
}
function programmaPassi() {
  clearTimeout(audio.timer);
  if (!audio.acceso) return;
  audio.timer = setTimeout(() => { if (audio.acceso && !document.hidden) passoOvattato(); programmaPassi(); }, 1500 + Math.random() * 4500);
}
btnBrusio.addEventListener('click', async () => {
  if (!audio.ctx && !preparaAudio()) return;
  audio.acceso = !audio.acceso;
  const { ctx, master } = audio;
  if (audio.acceso) await ctx.resume();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(audio.acceso ? 0.55 : 0, ctx.currentTime, 0.35);
  btnBrusio.setAttribute('aria-pressed', String(audio.acceso));
  btnBrusio.setAttribute('aria-label', `Brusio di sala: ${audio.acceso ? 'acceso' : 'spento'}`);
  programmaPassi();
});

// ---------------------------------------------------------------- layout e ciclo
function disponi() {
  calcolaVista();
  const { W, H, cx, orizzonte, f, s, yBase, Zc } = V;
  pav3d.style.perspective = `${f}px`;
  pav3d.style.perspectiveOrigin = `${cx}px ${orizzonte}px`;
  Object.assign(pavimento.style, { left: `${cx}px`, top: `${orizzonte}px`, width: `${PAV_L}px`, height: `${Zc - 70}px` });
  const extra = 60;
  Object.assign(muro.style, { top: `${-extra}px`, height: `${yBase + extra + 0.5}px` });
  muro.style.setProperty('--battiscopa', `${(9 * s).toFixed(1)}px`);
  pavLuce.style.top = `${yBase}px`;
  // i quadri stanno lungo un muro unico: spazio vuoto tra due tele più stretto su telefono (si vede meno muro)
  const vuoto = V.telefono ? 260 : 300;
  stanze.forEach((st, i) => { st.X = i === 0 ? 0 : stanze[i - 1].X + stanze[i - 1].l / 2 + vuoto + st.l / 2; });
  V.vuoto = vuoto;
  if (!cammino) cam.base = stanze[corrente].X;
  occupati = [];
  for (const st of stanze) { disponiStanza(st); collocaPersone(st); }
  if (viandante.v) dimensionaVisitatore(viandante.v);
  forza = true;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function camXCammino(now) {
  const p = clamp((now - cammino.t0) / cammino.dur, 0, 1);
  return lerp(cammino.da, cammino.a, easeInOut(p));
}

let rafId = 0, tPrec = 0, forza = true;
const ultimo = { x: NaN, y: NaN };
function frame(now) {
  rafId = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (tPrec || now)) / 1000); tPrec = now;
  const t = now / 1000;

  // camera
  let bob = 0;
  if (cammino) {
    const p = clamp((now - cammino.t0) / cammino.dur, 0, 1);
    cam.base = camXCammino(now);
    bob = Math.sin(p * Math.PI * 4) * 1.6 * Math.sin(p * Math.PI); // un paio di passi
    if (p >= 1) { cam.base = cammino.a; cammino = null; }
  }
  if (!drag || !drag.attivo) cam.trasc *= Math.exp(-dt * 9);
  const smorza = 1 - Math.exp(-dt * 3.2);
  cam.ox += (cam.tx - cam.ox) * smorza;
  cam.oy += (cam.ty - cam.oy) * smorza;
  cam.x = cam.base + cam.trasc + cam.ox;
  cam.y = OCCHI + cam.oy + bob;

  const { cx, orizzonte, s, f, Zc, W } = V;
  const muove = forza || Math.abs(cam.x - ultimo.x) > 0.01 || Math.abs(cam.y - ultimo.y) > 0.01;
  ultimo.x = cam.x; ultimo.y = cam.y;
  const dy = (cam.y - OCCHI) * s;

  if (muove) {
    forza = false;
    muro.style.transform = `translate3d(0,${dy.toFixed(2)}px,0)`;
    pavLuce.style.transform = muro.style.transform;
    const off = ((cam.x % PERIODO_PAV) + PERIODO_PAV) % PERIODO_PAV;
    pavimento.style.transform = `translate3d(${(-PAV_L / 2 - off).toFixed(2)}px,${cam.y.toFixed(2)}px,${(f - Zc).toFixed(2)}px) rotateX(90deg)`;

    const yMuro = orizzonte + cam.y * s; // base del muro (Y=0)
    const mezza = W / 2 / s;
    for (const st of stanze) {
      const vis = Math.abs(st.X - cam.x) < mezza + st.l / 2 + 260;
      if (vis !== st.visibile) { st.visibile = vis; st.el.hidden = !vis; if (vis) caricaImmagini(st.i); }
      if (!vis) continue;
      const x = cx + (st.X - cam.x) * s;
      st.el.style.transform = `translate3d(${x.toFixed(2)}px,${yMuro.toFixed(2)}px,0)`;
      // spessore del telaio verso la camera
      if (!st.opera.tonda) {
        const lato = cam.x > st.X ? 1 : -1;
        const Xe = st.X + lato * st.l / 2;
        const w = Math.max(0, lato * (cam.x - Xe)) * f * st.p / (Zc * (Zc - st.p));
        const x0 = lato > 0 ? st.l / 2 * s : -st.l / 2 * s - w;
        st.bordo.style.transform = `translate3d(${x0.toFixed(2)}px,0,0) scaleX(${w.toFixed(3)})`;
      }
    }
  }

  // persone (sempre: respirano)
  const anim = !ridotto.matches;
  const mezzaVicino = W / 2;
  for (const st of stanze) {
    for (const v of st.persone) {
      const x = cx + (v.X - cam.x) * v.k;
      const vis = st.visibile && x > -mezzaVicino && x < W + mezzaVicino;
      if (vis !== !v.el.hidden) v.el.hidden = !vis;
      if (!vis) continue;
      if (muove) v.el.style.transform = `translate3d(${x.toFixed(2)}px,${(orizzonte + cam.y * v.k).toFixed(2)}px,0)`;
      if (anim) v.p.update(t, dt);
    }
  }
  // il visitatore che passa
  if (entrato && anim) {
    if (!viandante.v && !viandante.prossimo) programmaViandante(t);
    if (!viandante.v && t > viandante.prossimo) lanciaViandante(t);
    const v = viandante.v;
    if (v) {
      v.X += viandante.vel * dt;
      const x = cx + (v.X - cam.x) * v.k;
      v.el.style.transform = `translate3d(${x.toFixed(2)}px,${(orizzonte + cam.y * v.k).toFixed(2)}px,0)`;
      v.p.update(t, dt);
      const finito = Math.sign(viandante.vel) * (v.X - v.fine) > 0 || Math.abs(v.X - cam.x) > 2000;
      if (finito) { v.el.remove(); viandante.v = null; programmaViandante(t); }
    }
  }
}
function avvia() { if (!rafId && !document.hidden) { tPrec = 0; forza = true; rafId = requestAnimationFrame(frame); } }
function ferma() { cancelAnimationFrame(rafId); rafId = 0; }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ferma(); audio.ctx?.suspend(); }
  else { avvia(); if (audio.acceso) audio.ctx?.resume(); }
});
let tRes = 0;
addEventListener('resize', () => { cancelAnimationFrame(tRes); tRes = requestAnimationFrame(disponi); });

// ---------------------------------------------------------------- ingresso
let entrato = false;
for (const st of stanze) popolaStanza(st);
const iniziale = Math.max(0, indiceDaHash());
corrente = iniziale;
caricaImmagini(iniziale);
disponi();
vaiA(iniziale, { subito: true });
$('#sottotitolo').textContent = `${N} ${N === 1 ? 'opera' : 'opere'} appese a misura reale, una sala per ciascuna.`;
avvia();

const ingresso = $('#ingresso');
const dietro = ['#scena', '#alto', '#basso', '#prec', '#succ', '#striscia'].map($);
dietro.forEach((el) => { el.inert = true; });
$('#entra').addEventListener('click', () => {
  if (entrato) return;
  entrato = true;
  attivaInclinazione(); // iOS: il permesso si può chiedere solo dentro un gesto
  ingresso.classList.add('apre');
  setTimeout(() => {
    scena.classList.add('entra');
    ingresso.classList.add('via');
    ingresso.setAttribute('aria-hidden', 'true');
    ingresso.inert = true;
    dietro.forEach((el) => { el.inert = false; });
    scena.focus({ preventScroll: true });
  }, ridotto.matches ? 0 : 520);
});
