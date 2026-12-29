// galleria/3d/galleria3d.js
// La galleria in 3D (three.js), da visitare punta e clicca.
//
// Mondo in metri: x verso est, z verso sud, y in alto. La sala è un rettangolo 14 × 10 m, alto 4 m,
// con un setto (parete libera) al centro. Le 12 opere di ../opere.js sono appese a misura reale,
// centro a 1,50 m, nell'ordine di OPERE: parete nord (0–2), est (3), sud (4–6), ovest (7), setto (8–11).
// Camera ad altezza occhi 1,60 m. Tocco su un quadro → la camera scivola davanti al quadro;
// tocco sul pavimento → cammini fin lì (percorso A* su una griglia, senza attraversare pareti);
// trascinare → giri lo sguardo. Le luci dei faretti sono finte (texture additive sul muro), le ombre
// sono a contatto (texture radiali): niente ombre in tempo reale. Un solo requestAnimationFrame,
// in pausa quando la pagina non si vede.

import * as THREE from '../../js/three/three.module.min.js';
import { RoomEnvironment } from '../../js/three/RoomEnvironment.js';
import { OPERE } from '../opere.js';
import { apriPassaporto } from '../passaporto.js';
import { creaVisitatore3D } from './persone3d.js';

const $ = (s) => document.querySelector(s);
const scena = $('#scena'), velo = $('#velo');
const ingresso = $('#ingresso'), btnEntra = $('#entra'), barra = $('#carica i'), statoCarica = $('#stato-carica');
const btnPrec = $('#prec'), btnSucc = $('#succ'), btnSale = $('#btn-sale');
const numEl = $('#num'), titEl = $('#tit'), annuncio = $('#annuncio'), aiuto = $('#aiuto');
const dida = $('#didascalia'), salePanel = $('#sale'), pianta = $('#pianta'), miniature = $('#miniature');

const N = OPERE.length;
const W = 14, D = 10, H = 4;              // sala (m)
const OCCHI = 1.6, CENTRO = 1.5;          // altezza occhi, centro dei quadri
const SETTO = { x0: 4.5, x1: 9.5, z0: 4.85, z1: 5.15, h: 3.2 };
const RAGGIO = 0.42;                      // ingombro di chi cammina (m)
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const angDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const yawVerso = (dx, dz) => Math.atan2(-dx, -dz);
const ridotto = matchMedia('(prefers-reduced-motion: reduce)');
const tattile = matchMedia('(pointer: coarse)').matches;
const BASE = new URL('../', import.meta.url);                  // galleria/
const urlImg = (o) => new URL(o.img, BASE).href;

// ---------------------------------------------------------------- posti delle opere
// p: punto sulla parete (x, z); n: normale verso la sala
const POSTI = [
  { p: [3.5, 0], n: [0, 1] }, { p: [7, 0], n: [0, 1] }, { p: [10.5, 0], n: [0, 1] },
  { p: [W, 5], n: [-1, 0] },
  { p: [10.5, D], n: [0, -1] }, { p: [7, D], n: [0, -1] }, { p: [3.5, D], n: [0, -1] },
  { p: [0, 5], n: [1, 0] },
  { p: [5.75, SETTO.z1], n: [0, 1] }, { p: [8.25, SETTO.z1], n: [0, 1] },
  { p: [8.25, SETTO.z0], n: [0, -1] }, { p: [5.75, SETTO.z0], n: [0, -1] },
];

// ---------------------------------------------------------------- renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  statoCarica.textContent = 'Questo browser non riesce a mostrare la sala in 3D.';
  btnEntra.textContent = 'Apri la versione 2D';
  btnEntra.removeAttribute('aria-disabled');
  btnEntra.addEventListener('click', () => { location.href = '../'; });
  throw e;
}
const PR_MAX = tattile ? 1.5 : 2;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PR_MAX));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.domElement.setAttribute('aria-hidden', 'true');
scena.prepend(renderer.domElement);
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9e3df');
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.35;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
camera.rotation.order = 'YXZ';

scene.add(new THREE.HemisphereLight(0xfff8ef, 0xb7a996, 1.9));
const sole = new THREE.DirectionalLight(0xfff4e6, 0.9);
sole.position.set(3, 10, 6);
scene.add(sole);
const sole2 = new THREE.DirectionalLight(0xf3f0ff, 0.35);
sole2.position.set(-4, 6, -3);
scene.add(sole2);

const smaltire = []; // geometrie/materiali/texture da liberare a fine pagina
const tieni = (x) => { smaltire.push(x); return x; };

// ---------------------------------------------------------------- texture procedurali
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function texturaParquet() { // rovere chiaro, doghe da 19 cm: il canvas copre 2 × 2 m
  const S = 1024, [c, g] = canvas(S, S), r = prng(11);
  const doghe = 10, L = S / doghe;
  const toni = ['#c9a983', '#c3a179', '#cfb08b', '#bf9c73', '#c8a57d', '#d2b592', '#bb976d', '#ccab86'];
  for (let i = 0; i < doghe; i++) {
    let y = -r() * 400;
    while (y < S) {
      const h = 260 + r() * 420;
      const tono = toni[Math.floor(r() * toni.length)];
      const disegna = (yy) => {
        g.fillStyle = tono; g.fillRect(i * L, yy, L, h);
        for (let k = 0; k < 14; k++) { // venatura
          const gx = i * L + 3 + r() * (L - 6);
          g.fillStyle = r() > 0.55 ? 'rgba(255,250,240,.10)' : 'rgba(120,85,50,.10)';
          g.fillRect(gx, yy, 0.6 + r() * 1.4, h);
        }
        for (let k = 0; k < 2; k++) { // nodini/fiamme leggere
          if (r() > 0.6) continue;
          const ex = i * L + 10 + r() * (L - 20), ey = yy + 20 + r() * (h - 40);
          g.fillStyle = 'rgba(130,90,55,.10)';
          g.beginPath(); g.ellipse(ex, ey, 3 + r() * 5, 14 + r() * 30, 0, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = 'rgba(95,68,42,.55)'; g.fillRect(i * L, yy + h - 1.2, L, 1.2); // giunto di testa
      };
      disegna(y); if (y + h > S) disegna(y - S);
      y += h;
    }
    g.fillStyle = 'rgba(90,64,40,.6)'; g.fillRect(i * L + L - 1.2, 0, 1.2, S); // giunto lungo
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  return tieni(t);
}

function texturaMuro() { // gradiente verticale: un po' più scuro verso pavimento e soffitto (luce "cotta")
  const [c, g] = canvas(4, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#d9d2ce'); gr.addColorStop(0.08, '#ece6e2'); gr.addColorStop(0.45, '#f7f2ee');
  gr.addColorStop(0.9, '#f1ebe7'); gr.addColorStop(0.985, '#ddd5d0'); gr.addColorStop(1, '#cfc6c1');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return tieni(t);
}

function texturaLuce() { // la pozza di luce del faretto sul muro
  const S = 256, [c, g] = canvas(S, S);
  g.save(); g.translate(S / 2, S * 0.46); g.scale(1, 1.22);
  const r = g.createRadialGradient(0, -8, 0, 0, 0, S * 0.42);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.8)');
  r.addColorStop(0.62, 'rgba(255,255,255,.32)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.beginPath(); g.arc(0, 0, S * 0.42, 0, Math.PI * 2); g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c); return tieni(t);
}

function texturaOmbraQuadro(tonda) { // ombra morbida dietro il quadro (sul muro)
  const S = 256, [c, g] = canvas(S, S), m = 48;
  g.shadowColor = 'rgba(0,0,0,1)'; g.shadowBlur = 22; g.shadowOffsetX = 1000;
  g.fillStyle = '#000'; g.beginPath();
  if (tonda) g.arc(S / 2 - 1000, S / 2, S / 2 - m, 0, Math.PI * 2); else g.rect(m - 1000, m, S - 2 * m, S - 2 * m);
  g.fill();
  const t = new THREE.CanvasTexture(c); return tieni(t);
}

function texturaSfumata() { // striscia di occlusione: nero → trasparente
  const [c, g] = canvas(4, 128);
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); return tieni(t);
}

// ---------------------------------------------------------------- la sala
const matMuro = tieni(new THREE.MeshLambertMaterial({ color: 0xffffff, map: texturaMuro() }));
const pareti = [];
{
  const parquet = texturaParquet();
  parquet.repeat.set(W / 2, D / 2);
  const matPav = tieni(new THREE.MeshStandardMaterial({ map: parquet, roughness: 0.42, metalness: 0, envMapIntensity: 0.9 }));
  const geoPav = tieni(new THREE.PlaneGeometry(W, D)); geoPav.rotateX(-Math.PI / 2);
  var pavimento = new THREE.Mesh(geoPav, matPav);
  pavimento.position.set(W / 2, 0, D / 2);
  pavimento.name = 'pavimento';
  scene.add(pavimento);

  const geoSof = tieni(new THREE.PlaneGeometry(W, D)); geoSof.rotateX(Math.PI / 2);
  var soffitto = new THREE.Mesh(geoSof, tieni(new THREE.MeshLambertMaterial({ color: 0xf6f3f0, emissive: 0x8d8984 })));
  soffitto.position.set(W / 2, H, D / 2);
  scene.add(soffitto);

  const muro = (lung, x, z, ry) => {
    const g = tieni(new THREE.PlaneGeometry(lung, H));
    const m = new THREE.Mesh(g, matMuro);
    m.position.set(x, H / 2, z); m.rotation.y = ry; m.name = 'parete';
    scene.add(m); pareti.push(m);
  };
  muro(W, W / 2, 0, 0); muro(W, W / 2, D, Math.PI); muro(D, 0, D / 2, Math.PI / 2); muro(D, W, D / 2, -Math.PI / 2);

  const gS = tieni(new THREE.BoxGeometry(SETTO.x1 - SETTO.x0, SETTO.h, SETTO.z1 - SETTO.z0));
  const setto = new THREE.Mesh(gS, matMuro);
  setto.position.set((SETTO.x0 + SETTO.x1) / 2, SETTO.h / 2, (SETTO.z0 + SETTO.z1) / 2);
  setto.name = 'parete';
  scene.add(setto); pareti.push(setto);

  // battiscopa
  const matBat = tieni(new THREE.MeshLambertMaterial({ color: 0xe9e2dd }));
  const bat = (lx, lz, x, z) => { const m = new THREE.Mesh(tieni(new THREE.BoxGeometry(lx, 0.07, lz)), matBat); m.position.set(x, 0.035, z); scene.add(m); };
  bat(W, 0.012, W / 2, 0.006); bat(W, 0.012, W / 2, D - 0.006); bat(0.012, D, 0.006, D / 2); bat(0.012, D, W - 0.006, D / 2);

  // occlusione a terra lungo le pareti e attorno al setto
  const texAO = texturaSfumata();
  const matAO = tieni(new THREE.MeshBasicMaterial({ map: texAO, transparent: true, depthWrite: false, opacity: 0.32, toneMapped: false, color: 0x2a1c12 }));
  const ao = (lung, larg, x, z, ry) => {
    const g = tieni(new THREE.PlaneGeometry(lung, larg)); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, matAO); m.position.set(x, 0.002, z); m.rotation.y = ry; m.renderOrder = 1; scene.add(m);
  };
  const A = 0.55;
  ao(W, A, W / 2, A / 2, 0); ao(W, A, W / 2, D - A / 2, Math.PI); ao(D, A, A / 2, D / 2, -Math.PI / 2); ao(D, A, W - A / 2, D / 2, Math.PI / 2);
  {
    const [c, g] = canvas(512, 128);
    g.shadowColor = 'rgba(0,0,0,1)'; g.shadowBlur = 18; g.shadowOffsetX = 2000;
    g.fillStyle = '#000'; g.fillRect(40 - 2000, 44, 432, 40);
    const t = tieni(new THREE.CanvasTexture(c));
    const sl = SETTO.x1 - SETTO.x0, sz = SETTO.z1 - SETTO.z0;
    const gO = tieni(new THREE.PlaneGeometry(sl * 512 / 432, sz * 128 / 40)); gO.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(gO, tieni(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.5, toneMapped: false, color: 0x2a1c12 })));
    m.position.set((SETTO.x0 + SETTO.x1) / 2, 0.002, (SETTO.z0 + SETTO.z1) / 2); m.renderOrder = 1; scene.add(m);
  }
}

// ---------------------------------------------------------------- binari e faretti
const BINARI = [
  { asse: 'x', a: 0.8, b: W - 0.8, k: 1.35 }, { asse: 'x', a: 0.8, b: W - 0.8, k: D - 1.35 },
  { asse: 'z', a: 2.3, b: D - 2.3, k: 1.35 }, { asse: 'z', a: 2.3, b: D - 2.3, k: W - 1.35 },
  { asse: 'x', a: 3.6, b: 10.4, k: SETTO.z0 - 1.25 }, { asse: 'x', a: 3.6, b: 10.4, k: SETTO.z1 + 1.25 },
];
{
  const matNero = tieni(new THREE.MeshLambertMaterial({ color: 0x1d1b1b }));
  for (const b of BINARI) {
    const l = b.b - b.a;
    const g = tieni(new THREE.BoxGeometry(b.asse === 'x' ? l : 0.036, 0.03, b.asse === 'x' ? 0.036 : l));
    const m = new THREE.Mesh(g, matNero);
    if (b.asse === 'x') m.position.set((b.a + b.b) / 2, H - 0.015, b.k); else m.position.set(b.k, H - 0.015, (b.a + b.b) / 2);
    scene.add(m);
  }
}
function binarioPer(i) { // binario che illumina il posto i: quello parallelo alla parete, più vicino
  const { p, n } = POSTI[i];
  const lungoX = n[0] === 0;
  let best = null, bd = 1e9;
  for (const b of BINARI) {
    if ((b.asse === 'x') !== lungoX) continue;
    const dist = lungoX ? (b.k - p[1]) * n[1] : (b.k - p[0]) * n[0];
    if (dist <= 0) continue;
    if (dist < bd) { bd = dist; best = b; }
  }
  return best;
}

// ---------------------------------------------------------------- quadri
const texLuce = texturaLuce();
const texOmbraR = texturaOmbraQuadro(false), texOmbraT = texturaOmbraQuadro(true);
const matBordo = tieni(new THREE.MeshStandardMaterial({ color: 0xeae4dc, roughness: 0.9, envMapIntensity: 0.3 }));
const matRetro = tieni(new THREE.MeshLambertMaterial({ color: 0xcdbfae }));
const corpoFaretto = tieni(new THREE.CylinderGeometry(0.045, 0.05, 0.17, 20)); corpoFaretto.rotateX(Math.PI / 2);
const lenteFaretto = tieni(new THREE.CircleGeometry(0.039, 24)); lenteFaretto.translate(0, 0, 0.0855);
const stelo = tieni(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6)); stelo.translate(0, -0.06, 0);
const matCorpo = tieni(new THREE.MeshStandardMaterial({ color: 0x1b1a1a, roughness: 0.45, metalness: 0.3 }));
const matLente = tieni(new THREE.MeshBasicMaterial({ color: 0xfff6e8, toneMapped: false }));
const istCorpi = new THREE.InstancedMesh(corpoFaretto, matCorpo, N);
const istLenti = new THREE.InstancedMesh(lenteFaretto, matLente, N);
const istSteli = new THREE.InstancedMesh(stelo, matCorpo, N);
scene.add(istCorpi, istLenti, istSteli);

const quadri = OPERE.map((opera, i) => {
  const posto = POSTI[i];
  const l = (opera.misure?.l || 80) / 100, a = (opera.misure?.a || 80) / 100, p = (opera.misure?.p || 3.5) / 100;
  const n = new THREE.Vector3(posto.n[0], 0, posto.n[1]);
  const t = new THREE.Vector3(n.z, 0, -n.x); // tangente: verso destra di chi guarda il quadro
  const ry = Math.atan2(n.x, n.z);
  const muroP = new THREE.Vector3(posto.p[0], 0, posto.p[1]);
  const c = muroP.clone().addScaledVector(n, 0.012 + p / 2).setY(CENTRO);
  const gruppo = new THREE.Group();
  gruppo.position.copy(muroP); gruppo.rotation.y = ry;
  scene.add(gruppo);

  // luce del faretto sul muro
  const luce = new THREE.Mesh(tieni(new THREE.PlaneGeometry(1, 1)), tieni(new THREE.MeshBasicMaterial({
    map: texLuce, color: 0xfff1de, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true,
  })));
  const lw = Math.max(l, a) * 1.0 + 1.5;
  luce.scale.set(lw, lw * 1.15, 1); luce.position.set(0, CENTRO + 0.12, 0.003); luce.renderOrder = 1;
  // ombra del quadro sul muro
  const om = new THREE.Mesh(tieni(new THREE.PlaneGeometry(1, 1)), tieni(new THREE.MeshBasicMaterial({
    map: opera.tonda ? texOmbraT : texOmbraR, color: 0x2a1a12, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false,
  })));
  om.scale.set(l * 256 / 160 + 0.02, a * 256 / 160 + 0.02, 1); om.position.set(0.006, CENTRO - 0.03, 0.004); om.renderOrder = 1;

  // la tela
  const matFronte = tieni(new THREE.MeshBasicMaterial({ color: 0xd9d3cd, toneMapped: false }));
  let geo, mesh;
  if (opera.tonda) {
    geo = tieni(new THREE.CylinderGeometry(l / 2, l / 2, p, 96, 1));
    geo.rotateX(Math.PI / 2);
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    for (let k = 0; k < pos.count; k++) if (Math.abs(nor.getZ(k)) > 0.9) uv.setXY(k, pos.getX(k) / l + 0.5, pos.getY(k) / l + 0.5);
    mesh = new THREE.Mesh(geo, [matBordo, matFronte, matRetro]);
  } else {
    geo = tieni(new THREE.BoxGeometry(l, a, p));
    mesh = new THREE.Mesh(geo, [matBordo, matBordo, matBordo, matBordo, matFronte, matRetro]);
  }
  mesh.position.set(0, CENTRO, 0.012 + p / 2);
  mesh.userData.quadro = i;

  // didascalia sul muro (a destra, all'altezza dello sguardo)
  const [cv, g2] = canvas(640, 400);
  const texD = tieni(new THREE.CanvasTexture(cv)); texD.colorSpace = THREE.SRGBColorSpace; texD.anisotropy = ANISO;
  const targa = new THREE.Mesh(tieni(new THREE.PlaneGeometry(0.16, 0.1)), tieni(new THREE.MeshBasicMaterial({ map: texD, color: 0xeeeae6, toneMapped: false })));
  const latD = l / 2 + 0.2;
  targa.position.set(latD, 1.36, 0.004);
  targa.userData.quadro = i; targa.userData.targa = true;
  gruppo.add(luce, om, mesh, targa);

  // faretto sul binario
  const b = binarioPer(i);
  const fp = new THREE.Vector3();
  if (b.asse === 'x') fp.set(clamp(muroP.x, b.a + 0.2, b.b - 0.2), H - 0.15, b.k); else fp.set(b.k, H - 0.15, clamp(muroP.z, b.a + 0.2, b.b - 0.2));
  const o3 = new THREE.Object3D();
  o3.position.copy(fp); o3.lookAt(c); o3.updateMatrix();
  istCorpi.setMatrixAt(i, o3.matrix); istLenti.setMatrixAt(i, o3.matrix);
  o3.rotation.set(0, 0, 0); o3.position.set(fp.x, H, fp.z); o3.updateMatrix();
  istSteli.setMatrixAt(i, o3.matrix);

  // quanto lontano ci si può mettere davanti
  let maxD = 0.6;
  for (let d = 0.6; d < 8; d += 0.05) { const q = c.clone().addScaledVector(n, d); if (!liberoXZ(q.x, q.z)) break; maxD = d; }

  return { opera, i, l, a, p, n, t, c, ry, muroP, gruppo, mesh, matFronte, targa, cv, texD, maxD, caricata: false, inCarico: false };
});
istCorpi.instanceMatrix.needsUpdate = istLenti.instanceMatrix.needsUpdate = istSteli.instanceMatrix.needsUpdate = true;
const bersagli = [pavimento, ...pareti, soffitto, ...quadri.map((q) => q.mesh), ...quadri.map((q) => q.targa)];

function disegnaTarga(q) {
  const g = q.cv.getContext('2d'), o = q.opera;
  g.fillStyle = '#fbf8f4'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#0e0d0d'; g.textBaseline = 'alphabetic';
  g.font = '650 58px "Bricolage Grotesque", system-ui, sans-serif';
  let tit = o.titolo; while (g.measureText(tit).width > 560 && tit.length > 4) tit = tit.slice(0, -2) + '…';
  g.fillText(tit, 40, 100);
  g.fillStyle = '#4a4246'; g.font = '400 34px "Bricolage Grotesque", system-ui, sans-serif';
  g.fillText(`${o.autore}, ${o.anno ?? 's.d.'}`, 40, 160);
  const righe = []; let riga = '';
  for (const p of (o.tecnica || '').split(' ')) { const pr = riga ? riga + ' ' + p : p; if (g.measureText(pr).width > 560 && riga) { righe.push(riga); riga = p; } else riga = pr; }
  if (riga) righe.push(riga);
  g.fillStyle = '#61565b'; g.font = '400 30px "Bricolage Grotesque", system-ui, sans-serif';
  righe.slice(0, 2).forEach((r, k) => g.fillText(r, 40, 222 + k * 40));
  if (o.misure?.l) g.fillText(`${o.misure.l} × ${o.misure.a}${o.misure.p ? ' × ' + o.misure.p : ''} cm`, 40, 222 + Math.min(2, righe.length) * 40 + 8);
  g.fillStyle = '#ff2e88'; g.beginPath(); g.arc(48, 352, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0e0d0d'; g.font = '600 26px "Bricolage Grotesque", system-ui, sans-serif';
  g.fillText('Passaporto dell’opera', 66, 361);
  q.texD.needsUpdate = true;
}
quadri.forEach(disegnaTarga);
document.fonts?.load('650 58px "Bricolage Grotesque"').then(() => quadri.forEach(disegnaTarga)).catch(() => {});

// caricamento progressivo delle immagini: prima le vicine
const MAXPX = tattile ? 1280 : 2048;
async function caricaQuadro(q) {
  if (q.caricata || q.inCarico) return;
  q.inCarico = true;
  const o = q.opera, url = urlImg(o);
  let tex;
  try {
    const k = Math.min(1, MAXPX / Math.max(o.imgW || MAXPX, o.imgH || MAXPX));
    if ('createImageBitmap' in window) {
      const loader = new THREE.ImageBitmapLoader();
      const opz = { imageOrientation: 'flipY', premultiplyAlpha: 'none' };
      if (k < 1 && o.imgW) Object.assign(opz, { resizeWidth: Math.round(o.imgW * k), resizeHeight: Math.round(o.imgH * k), resizeQuality: 'high' });
      loader.setOptions(opz);
      const bmp = await loader.loadAsync(url);
      tex = new THREE.Texture(bmp); tex.flipY = false; tex.needsUpdate = true;
    } else {
      tex = await new THREE.TextureLoader().loadAsync(url);
    }
  } catch (e) {
    q.inCarico = false; q.errore = true; return;
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ANISO;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  // riempie la faccia senza deformare (taglio al centro)
  const ia = (o.imgW || 1) / (o.imgH || 1), fa = q.l / q.a;
  if (ia > fa) { tex.repeat.set(fa / ia, 1); tex.offset.set((1 - fa / ia) / 2, 0); }
  else { tex.repeat.set(1, ia / fa); tex.offset.set(0, (1 - ia / fa) / 2); }
  tieni(tex);
  q.matFronte.map = tex; q.matFronte.color.set(0xffffff); q.matFronte.needsUpdate = true;
  q.caricata = true; q.inCarico = false;
}
function caricaVicine(da, quante = N) {
  const ordine = [...quadri].filter((q) => !q.caricata && !q.inCarico).sort((a, b) => a.c.distanceToSquared(da) - b.c.distanceToSquared(da));
  return ordine.slice(0, quante);
}

// ---------------------------------------------------------------- spazio percorribile
function liberoXZ(x, z, r = RAGGIO) {
  if (x < r || x > W - r || z < r || z > D - r) return false;
  if (x > SETTO.x0 - r && x < SETTO.x1 + r && z > SETTO.z0 - r && z < SETTO.z1 + r) return false;
  return true;
}
const CELLA = 0.2, GX = Math.round(W / CELLA), GZ = Math.round(D / CELLA);
const griglia = new Uint8Array(GX * GZ);
for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) griglia[j * GX + i] = liberoXZ((i + 0.5) * CELLA, (j + 0.5) * CELLA) ? 1 : 0;
function vista(a, b) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 0.08);
  for (let k = 1; k <= n; k++) { const f = k / n; if (!liberoXZ(lerp(a.x, b.x, f), lerp(a.z, b.z, f), RAGGIO - 0.02)) return false; }
  return true;
}
function piuVicinoLibero(x, z) {
  if (liberoXZ(x, z)) return { x, z };
  let best = null, bd = 1e9;
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
    if (!griglia[j * GX + i]) continue;
    const cx = (i + 0.5) * CELLA, cz = (j + 0.5) * CELLA, d = (cx - x) ** 2 + (cz - z) ** 2;
    if (d < bd) { bd = d; best = { x: cx, z: cz }; }
  }
  return best;
}
function percorso(a, b) {
  if (vista(a, b)) return [a, b];
  const cel = (p) => clamp(Math.floor(p.z / CELLA), 0, GZ - 1) * GX + clamp(Math.floor(p.x / CELLA), 0, GX - 1);
  const s = cel(a), e = cel(b);
  const g = new Float32Array(GX * GZ).fill(Infinity), da = new Int32Array(GX * GZ).fill(-1), chiuso = new Uint8Array(GX * GZ);
  const ex = e % GX, ez = (e / GX) | 0;
  const h = (k) => { const dx = Math.abs(k % GX - ex), dz = Math.abs(((k / GX) | 0) - ez); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const heap = [[h(s), s]]; g[s] = 0;
  const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let trovato = false;
  while (heap.length) {
    const [, k] = pop();
    if (chiuso[k]) continue; chiuso[k] = 1;
    if (k === e) { trovato = true; break; }
    const kx = k % GX, kz = (k / GX) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = kx + dx, nz = kz + dz;
      if (nx < 0 || nz < 0 || nx >= GX || nz >= GZ) continue;
      const nk = nz * GX + nx;
      if (!griglia[nk] && nk !== e) continue;
      if (dx && dz && (!griglia[kz * GX + nx] || !griglia[nz * GX + kx])) continue;
      const ng = g[k] + (dx && dz ? 1.414 : 1);
      if (ng < g[nk]) { g[nk] = ng; da[nk] = k; push([ng + h(nk), nk]); }
    }
  }
  if (!trovato) return [a, b];
  const celle = []; for (let k = e; k !== -1; k = da[k]) celle.push(k);
  celle.reverse();
  const punti = [a, ...celle.slice(1, -1).map((k) => ({ x: (k % GX + 0.5) * CELLA, z: (((k / GX) | 0) + 0.5) * CELLA })), b];
  const liscio = [punti[0]];
  let i = 0;
  while (i < punti.length - 1) { let j = punti.length - 1; while (j > i + 1 && !vista(punti[i], punti[j])) j--; liscio.push(punti[j]); i = j; }
  return liscio;
}

// ---------------------------------------------------------------- camera e movimenti
const cam = { x: 1.6, z: 8.7, yaw: 0, pitch: -0.02, yawV: 0, pitchV: 0, bob: 0 };
cam.yaw = yawVerso(8.2 - cam.x, 2.6 - cam.z);
let volo = null;            // movimento in corso
let fuoco = null;           // indice del quadro davanti a cui sei (o verso cui vai)
let arrivato = false;
let ultimo = -1;

function adattaVista() {
  const w = scena.clientWidth || innerWidth, h = scena.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.8 ? 68 : camera.aspect < 1.25 ? 60 : 52;
  camera.updateProjectionMatrix();
}

function distanzaFuoco(q) {
  const tv = Math.tan(camera.fov * DEG / 2), th = tv * camera.aspect, f = 0.6;
  const d = Math.max(q.a / (2 * f * tv), q.l / (2 * f * th), 1.25);
  return Math.min(d, q.maxD);
}
function posaFuoco(q) {
  const d = distanzaFuoco(q);
  const x = q.c.x + q.n.x * d, z = q.c.z + q.n.z * d;
  return { x, z, d, yaw: q.ry, pitch: Math.atan2(CENTRO - OCCHI, d) };
}

function annulla() { volo = null; }

function vai(punti, { yaw1 = null, pitch1 = null, durata = null, dopo = null, passo = true } = {}) {
  const lens = [0];
  for (let k = 1; k < punti.length; k++) lens.push(lens[k - 1] + Math.hypot(punti[k].x - punti[k - 1].x, punti[k].z - punti[k - 1].z));
  const L = lens[lens.length - 1];
  const T = durata ?? clamp(L / 1.35, 0.7, 4.5);
  if (ridotto.matches) { // a dissolvenza
    velo.classList.add('lampo'); velo.classList.remove('via');
    volo = { finto: true };
    setTimeout(() => {
      const ult = punti[punti.length - 1];
      cam.x = ult.x; cam.z = ult.z;
      if (yaw1 !== null) cam.yaw = yaw1;
      if (pitch1 !== null) cam.pitch = pitch1;
      volo = null; dopo?.();
      velo.classList.add('via');
      setTimeout(() => velo.classList.remove('lampo'), 260);
    }, 220);
    return;
  }
  volo = { punti, lens, L, T, t: 0, yaw0: cam.yaw, pitch0: cam.pitch, yaw1, pitch1, dopo, passo };
}

function aggiornaCamera(dt) {
  if (volo && !volo.finto) {
    const v = volo;
    v.t += dt;
    const u = clamp(v.t / v.T, 0, 1), e = easeInOut(u), s = e * v.L;
    let k = 1; while (k < v.lens.length - 1 && v.lens[k] < s) k++;
    const a = v.punti[k - 1], b = v.punti[k], seg = v.lens[k] - v.lens[k - 1] || 1, f = clamp((s - v.lens[k - 1]) / seg, 0, 1);
    cam.x = lerp(a.x, b.x, f); cam.z = lerp(a.z, b.z, f);
    if (v.yaw1 !== null) cam.yaw = v.yaw0 + angDiff(v.yaw0, v.yaw1) * e;
    if (v.pitch1 !== null) cam.pitch = lerp(v.pitch0, v.pitch1, e);
    cam.bob = v.passo && v.L > 0.6 ? Math.sin(s / 0.72 * Math.PI) * 0.012 * Math.sin(u * Math.PI) : 0;
    if (u >= 1) { volo = null; cam.bob = 0; v.dopo?.(); }
  } else if (!trascinando) {
    cam.yaw += cam.yawV * dt; cam.pitch += cam.pitchV * dt;
    const smorza = Math.exp(-dt * 5.5);
    cam.yawV *= smorza; cam.pitchV *= smorza;
    cam.pitch = clamp(cam.pitch, -0.45, 0.35);
  }
  camera.position.set(cam.x, OCCHI + cam.bob, cam.z);
  camera.rotation.set(cam.pitch, cam.yaw, 0);
}

function guarda(i, { subito = false } = {}) {
  i = ((i % N) + N) % N;
  const q = quadri[i];
  fuoco = i; ultimo = i; arrivato = false;
  for (const qq of caricaVicine(q.c, 3)) caricaQuadro(qq);
  const P = posaFuoco(q);
  ricollocaPersone();
  aggiornaUI();
  history.replaceState(null, '', '#' + q.opera.id);
  annuncio.textContent = `${q.opera.titolo}, ${q.opera.autore}${q.opera.anno ? ', ' + q.opera.anno : ''}. Opera ${i + 1} di ${N}.`;
  nascondiDidascalia();
  const arriva = () => { arrivato = true; mostraDidascalia(); };
  if (subito) { annulla(); Object.assign(cam, { x: P.x, z: P.z, yaw: P.yaw, pitch: P.pitch, yawV: 0, pitchV: 0 }); arriva(); return; }
  const pts = percorso({ x: cam.x, z: cam.z }, { x: P.x, z: P.z });
  const lens = pts.reduce((s, p, k) => s + (k ? Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z) : 0), 0);
  const giro = Math.abs(angDiff(cam.yaw, P.yaw));
  cam.yawV = cam.pitchV = 0;
  vai(pts, { yaw1: P.yaw, pitch1: P.pitch, durata: clamp(Math.max(1.2, lens / 1.9, giro * 0.75), 1.2, 4.2), dopo: arriva });
}

function cammina(x, z) {
  const fine = piuVicinoLibero(x, z);
  if (!fine) return;
  lasciaFuoco();
  impulso(fine.x, fine.z);
  bersaglioCammino = fine;
  cam.yawV = cam.pitchV = 0;
  const pts = percorso({ x: cam.x, z: cam.z }, fine);
  vai(pts, { pitch1: clamp(cam.pitch, -0.12, 0.08), dopo: () => { bersaglioCammino = null; } });
}

function lasciaFuoco() {
  if (fuoco === null) return;
  fuoco = null; arrivato = false;
  nascondiDidascalia();
  ricollocaPersone();
  aggiornaUI();
  history.replaceState(null, '', location.pathname + location.search);
}

function indietro() {
  if (fuoco === null) return;
  const q = quadri[fuoco];
  // un passo indietro, scegliendo un punto senza visitatori appiccicati davanti
  const d0 = posaFuoco(q).d;
  let p = null, peggio = Infinity;
  for (const [dd, lat] of [[1.6, 0], [1.1, 0], [0.7, 0], [2.2, 0], [1.6, 0.7], [1.6, -0.7], [1.1, 0.6], [1.1, -0.6], [2.4, 0.9], [2.4, -0.9]]) {
    const c = piuVicinoLibero(q.c.x + q.n.x * (d0 + dd) + q.t.x * lat, q.c.z + q.n.z * (d0 + dd) + q.t.z * lat);
    if (!c) continue;
    const vic = Math.min(9, ...fermi.map((v) => Math.hypot(v.casa.x - c.x, v.casa.z - c.z)));
    let inMezzo = 0; // visitatori sulla linea tra il punto e il quadro
    for (const v of fermi) {
      const ax = q.c.x - c.x, az = q.c.z - c.z, L = Math.hypot(ax, az), bx = v.casa.x - c.x, bz = v.casa.z - c.z;
      const lungo = (bx * ax + bz * az) / L, trasv = Math.abs(bx * az - bz * ax) / L;
      if (lungo > 0.3 && lungo < L - 0.3 && trasv < v.larghezza * 0.42 + q.l / 2) inMezzo++;
    }
    const costo = (vic < 1.5 ? 10 - vic : 0) + inMezzo * 4 + Math.abs(lat) * 0.5 + Math.abs(dd - 1.6) * 0.3;
    if (costo < peggio) { peggio = costo; p = c; }
  }
  lasciaFuoco();
  vai(percorso({ x: cam.x, z: cam.z }, p), { pitch1: -0.03, durata: 1.1 });
}

// ---------------------------------------------------------------- persone
const fermi = [], viandanti = [];
const COLORI = ['#1f1a1c', '#262024', '#1d2128', '#2a221f', '#221c21', '#2b2628'];
const FERMI = [
  { posto: 0, lat: -0.35, dist: 1.7, seed: 11 },
  { posto: 1, lat: 0.6, dist: 2.1, seed: 23 },
  { posto: 1, lat: -0.55, dist: 1.45, seed: 5, solo: 'desktop' },
  { posto: 2, lat: 0.3, dist: 1.6, seed: 41 },
  { posto: 3, lat: 0.7, dist: 2.3, seed: 77, solo: 'desktop' },
  { posto: 4, lat: -0.45, dist: 1.9, seed: 7 },
  { posto: 5, lat: 0.5, dist: 1.4, seed: 19 },
  { posto: 7, lat: 0.35, dist: 1.85, seed: 31 },
  { posto: 9, lat: -0.4, dist: 1.6, seed: 3 },
  { posto: 11, lat: 0.5, dist: 2.0, seed: 57, solo: 'desktop' },
];
const ANELLO = [{ x: 2.4, z: 2.75 }, { x: 11.6, z: 2.75 }, { x: 11.6, z: 7.25 }, { x: 2.4, z: 7.25 }];
const anelloLens = [0];
for (let k = 1; k <= ANELLO.length; k++) { const a = ANELLO[k - 1], b = ANELLO[k % ANELLO.length]; anelloLens.push(anelloLens[k - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
const ANELLO_L = anelloLens[ANELLO.length];
function puntoAnello(s) {
  s = ((s % ANELLO_L) + ANELLO_L) % ANELLO_L;
  let k = 1; while (anelloLens[k] < s) k++;
  const a = ANELLO[k - 1], b = ANELLO[k % ANELLO.length], f = (s - anelloLens[k - 1]) / (anelloLens[k] - anelloLens[k - 1]);
  return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), dx: b.x - a.x, dz: b.z - a.z };
}

function creaPersone() {
  FERMI.forEach((f, k) => {
    if (f.solo === 'desktop' && tattile) return;
    const q = quadri[f.posto];
    const v = creaVisitatore3D({ seed: f.seed * 13 + 1, tipo: 'fermo', colore: COLORI[k % COLORI.length] });
    const x = q.muroP.x + q.n.x * f.dist + q.t.x * f.lat, z = q.muroP.z + q.n.z * f.dist + q.t.z * f.lat;
    Object.assign(v, { casa: { x, z }, x, z, alfa: 0, meta: null, prossimo: Math.random() * 0.5, intervallo: 0.45 + Math.random() * 0.3 });
    v.gruppo.position.set(x, 0, z);
    scene.add(v.gruppo);
    fermi.push(v);
  });
  const nV = tattile ? 2 : 3;
  for (let k = 0; k < nV; k++) {
    const v = creaVisitatore3D({ seed: 900 + k * 37, tipo: 'cammina', colore: COLORI[(k + 2) % COLORI.length] });
    Object.assign(v, { s: ANELLO_L * (k / nV + 0.08), dir: k % 2 ? -1 : 1, alfa: 0, x: 0, z: 0, prossimo: 0, intervallo: 0.1, attesa: 0, sparito: false });
    const p = puntoAnello(v.s); v.x = p.x; v.z = p.z;
    scene.add(v.gruppo);
    viandanti.push(v);
  }
}

// il quadro i "visto" dalla camera: chi sta in mezzo lo copre?
function zonaFuoco() {
  if (fuoco === null) return null;
  const q = quadri[fuoco];
  return { q, d: posaFuoco(q).d };
}
function locale(z, x, zz) { const dx = x - z.q.muroP.x, dz = zz - z.q.muroP.z; return { lat: dx * z.q.t.x + dz * z.q.t.z, dist: dx * z.q.n.x + dz * z.q.n.z }; }
function copre(z, lat, dist, margine = 0, mezza = 0.24) {
  const { q, d } = z;
  if (dist < 0.05 || dist > d + 0.45) return false;
  if (Math.hypot(lat, d - dist) < 0.6 + mezza + margine) return true;
  return Math.abs(lat) - mezza - margine < (q.l / 2 + 0.08) * Math.max(0, d - dist) / d;
}
function ricollocaPersone() {
  const z = zonaFuoco();
  let spostati = 0;
  for (const v of fermi) {
    let meta = v.casa;
    if (z) {
      const loc = locale(z, v.casa.x, v.casa.z);
      const mezza = v.larghezza * 0.42;
      if (copre(z, loc.lat, loc.dist, 0, mezza)) {
        // si mette accanto al quadro, vicino al muro, dal lato opposto alla didascalia
        meta = null;
        const D2 = 0.6 + (spostati % 2) * 0.35, L2 = z.q.l / 2 + 0.26 + mezza + Math.floor(spostati / 2) * 0.55;
        for (const lato of [-1, 1]) {
          const lat = lato * (L2 + (lato > 0 ? 0.25 : 0));
          const x = z.q.muroP.x + z.q.n.x * D2 + z.q.t.x * lat, zz = z.q.muroP.z + z.q.n.z * D2 + z.q.t.z * lat;
          if (liberoXZ(x, zz, 0.3) && !copre(z, lat, D2, 0, mezza)) { meta = { x, z: zz }; break; }
        }
        spostati++;
      }
    }
    if (!meta) { v.meta = 'via'; continue; }  // nessun posto buono: si allontana (sparisce)
    if (Math.hypot(meta.x - v.x, meta.z - v.z) > 0.05 || v.meta === 'via') v.meta = meta;
  }
  for (const v of viandanti) {
    if (!z) continue;
    const loc = locale(z, v.x, v.z);
    if (copre(z, loc.lat, loc.dist, 0.3)) v.sparito = true; // esce di scena e rientra più in là
  }
}

const vCam = new THREE.Vector3(), frustum = new THREE.Frustum(), mPV = new THREE.Matrix4(), sfera = new THREE.Sphere();
let inVolo = 0;
function aggiornaPersone(dt, t) {
  const fermiAnim = !ridotto.matches;
  const z = zonaFuoco();
  mPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(mPV);

  for (const v of viandanti) {
    if (v.sparito) {
      v.alfa = Math.max(0, v.alfa - dt * 3);
      if (v.alfa === 0) { // riappare nel punto dell'anello più lontano dalla camera
        let best = v.s, bd = -1;
        for (let k = 0; k < 24; k++) { const s = (k / 24) * ANELLO_L, p = puntoAnello(s); const dd = Math.hypot(p.x - cam.x, p.z - cam.z); if (dd > bd && !(z && copre(z, ...Object.values(locale(z, p.x, p.z)), 0.3))) { bd = dd; best = s; } }
        v.s = best; v.sparito = false;
      }
    } else if (!ridotto.matches) {
      const passo = v.velocita * dt * v.dir;
      const p = puntoAnello(v.s + passo * 3);
      let blocca = Math.hypot(p.x - cam.x, p.z - cam.z) < 1.0;
      if (!blocca && z) { const loc = locale(z, p.x, p.z); blocca = copre(z, loc.lat, loc.dist, 0.3); }
      v.attesa = Math.max(0, v.attesa - dt);
      if (blocca && v.attesa === 0) { v.dir = -v.dir; v.attesa = 1.2; }
      else if (!blocca) v.s += passo;
    }
    const p = puntoAnello(v.s);
    v.x = p.x; v.z = p.z; v.vx = p.dx * v.dir; v.vz = p.dz * v.dir;
  }

  const tutti = fermi.concat(viandanti);
  for (const v of tutti) {
    // fermi che devono spostarsi: dissolvenza, salto, ricompare
    let alfaMeta = v.pronta ? 1 : 0;
    if (v.meta) {
      alfaMeta = 0;
      if (v.alfa < 0.02 && v.meta !== 'via') { v.x = v.meta.x; v.z = v.meta.z; v.meta = null; }
    }
    if (v.sparito) alfaMeta = 0;
    const dCam = Math.hypot(v.x - cam.x, v.z - cam.z);
    const vicino = clamp((dCam - 0.45) / 0.45, 0, 1);
    if (!v.sparito) v.alfa += (alfaMeta - v.alfa) * Math.min(1, dt * (alfaMeta > v.alfa ? 4 : 7));
    v.gruppo.position.set(v.x, 0, v.z);
    const ang = Math.atan2(cam.x - v.x, cam.z - v.z);
    v.piano.rotation.y = ang;
    if (v.tipo === 'cammina') {
      const destra = Math.cos(ang) * v.vx - Math.sin(ang) * v.vz; // velocità lungo la destra del piano
      v.piano.scale.x = destra < 0 ? -1 : 1;
    }
    const a = v.alfa * vicino;
    v.mat.opacity = a; v.ombraMat.opacity = a * 0.9;
    v.gruppo.visible = a > 0.01 || !v.pronta;

    // ridisegno del corpo, a bassa frequenza, solo per chi si vede
    v.prossimo -= dt;
    if (v.prossimo <= 0 && inVolo < 2 && !v.occupata) {
      sfera.center.set(v.x, 0.9, v.z); sfera.radius = 1;
      const vede = frustum.intersectsSphere(sfera);
      const serve = !v.pronta || (vede && dCam < 14 && (v.tipo === 'cammina' ? !ridotto.matches : fermiAnim));
      v.prossimo = v.intervallo * (vede ? 1 : 3);
      if (serve) { inVolo++; v.ridisegna(t).finally(() => { inVolo--; }); }
    }
  }
}

// ---------------------------------------------------------------- marcatori sul pavimento
const matCerchio = tieni(new THREE.MeshBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
const matDisco = tieni(new THREE.MeshBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }));
const gAnello = tieni(new THREE.RingGeometry(0.17, 0.2, 48)); gAnello.rotateX(-Math.PI / 2);
const gDisco = tieni(new THREE.CircleGeometry(0.17, 48)); gDisco.rotateX(-Math.PI / 2);
const marcatore = new THREE.Group();
marcatore.add(new THREE.Mesh(gAnello, matCerchio), new THREE.Mesh(gDisco, matDisco));
marcatore.position.y = 0.006; marcatore.visible = false; marcatore.renderOrder = 3;
scene.add(marcatore);
const matOnda = tieni(new THREE.MeshBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
const onda = new THREE.Mesh(gAnello, matOnda);
onda.position.y = 0.007; onda.visible = false; onda.renderOrder = 3;
scene.add(onda);
let ondaT = 1, bersaglioCammino = null;
function impulso(x, z) { onda.position.x = x; onda.position.z = z; ondaT = 0; onda.visible = true; }
function aggiornaMarcatori(dt) {
  if (onda.visible) {
    ondaT += dt / (ridotto.matches ? 0.3 : 0.65);
    const s = 1 + easeOut(Math.min(1, ondaT)) * 1.3;
    onda.scale.set(s, 1, s); matOnda.opacity = 0.9 * (1 - Math.min(1, ondaT));
    if (ondaT >= 1) onda.visible = false;
  }
}

// ---------------------------------------------------------------- input
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let trascinando = false, giu = null, hoverDaFare = null;
function colpisci(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.intersectObjects(bersagli, false)[0] || null;
}
function tocca(cx, cy) {
  const h = colpisci(cx, cy);
  if (!h) return;
  const o = h.object;
  if (o.userData.quadro !== undefined) {
    const i = o.userData.quadro;
    if (fuoco === i && arrivato && !volo) apriScheda(i);
    else guarda(i);
    return;
  }
  if (o === pavimento) { cammina(h.point.x, h.point.z); return; }
  if (o.name === 'parete' && h.face) {
    const nrm = h.face.normal.clone().transformDirection(o.matrixWorld);
    cammina(h.point.x + nrm.x * 1.5, h.point.z + nrm.z * 1.5);
  }
}
scena.addEventListener('pointerdown', (e) => {
  if (!entrato || e.button > 0 || salaAperta) return;
  if (giu) return; // un dito solo
  giu = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), tipo: e.pointerType };
  scena.setPointerCapture?.(e.pointerId);
  cam.yawV = cam.pitchV = 0;
  nascondiAiuto();
});
scena.addEventListener('pointermove', (e) => {
  if (!entrato) return;
  if (!giu) { if (e.pointerType === 'mouse') hoverDaFare = { x: e.clientX, y: e.clientY }; return; }
  if (e.pointerId !== giu.id) return;
  const soglia = giu.tipo === 'mouse' ? 5 : 9;
  if (!trascinando && Math.hypot(e.clientX - giu.x, e.clientY - giu.y) > soglia) {
    trascinando = true; scena.classList.add('trascina'); marcatore.visible = false;
    if (volo && !volo.finto) { volo = null; cam.bob = 0; if (fuoco !== null && !arrivato) lasciaFuoco(); }
  }
  if (trascinando) {
    const h = renderer.domElement.clientHeight || innerHeight;
    const k = (camera.fov * DEG) / h; // radianti per pixel: il mondo segue il dito
    const dx = e.clientX - giu.lx, dy = e.clientY - giu.ly, now = performance.now(), dtm = Math.max(1, now - giu.lt) / 1000;
    cam.yaw += dx * k; cam.pitch = clamp(cam.pitch + dy * k * 0.6, -0.45, 0.35);
    const vy = (dx * k) / dtm, vp = (dy * k * 0.6) / dtm;
    cam.yawV = lerp(cam.yawV, vy, 0.5); cam.pitchV = lerp(cam.pitchV, vp, 0.5);
    giu.lx = e.clientX; giu.ly = e.clientY; giu.lt = now;
  }
});
function fine(e) {
  if (!giu || e.pointerId !== giu.id) return;
  const eraTrascina = trascinando;
  if (eraTrascina) {
    if (performance.now() - giu.lt > 80 || ridotto.matches) cam.yawV = cam.pitchV = 0;
    cam.yawV = clamp(cam.yawV, -3, 3); cam.pitchV = clamp(cam.pitchV, -1.5, 1.5);
  } else if (e.type === 'pointerup') {
    tocca(e.clientX, e.clientY);
  }
  trascinando = false; giu = null; scena.classList.remove('trascina');
}
scena.addEventListener('pointerup', fine);
scena.addEventListener('pointercancel', fine);
scena.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !giu) { marcatore.visible = false; hoverDaFare = null; } });
scena.addEventListener('contextmenu', (e) => e.preventDefault());

function aggiornaHover() {
  if (!hoverDaFare) return;
  const { x, y } = hoverDaFare; hoverDaFare = null;
  const h = colpisci(x, y);
  let indica = false;
  marcatore.visible = false;
  if (h) {
    if (h.object.userData.quadro !== undefined) indica = true;
    else if (h.object === pavimento) {
      const p = piuVicinoLibero(h.point.x, h.point.z);
      if (p && Math.hypot(p.x - h.point.x, p.z - h.point.z) < 0.5) { marcatore.position.x = p.x; marcatore.position.z = p.z; marcatore.visible = true; }
    }
  }
  scena.classList.toggle('indica', indica);
}

// ---------------------------------------------------------------- interfaccia
let entrato = false, salaAperta = false, schedaAperta = false;
function aggiornaUI() {
  if (fuoco === null) { numEl.textContent = `${N} opere`; titEl.textContent = ''; }
  else { numEl.textContent = `${fuoco + 1} / ${N}`; titEl.textContent = quadri[fuoco].opera.titolo; }
  for (const li of miniature.querySelectorAll('button')) li.setAttribute('aria-current', String(+li.dataset.i === fuoco));
}
function apriScheda(i) {
  if (schedaAperta) return;
  schedaAperta = true;
  const o = OPERE[i];
  apriPassaporto({ ...o, img: urlImg(o) }, { indice: i, totale: N, onClose: () => { schedaAperta = false; } });
}
dida.addEventListener('click', () => { if (fuoco !== null) apriScheda(fuoco); });
function mostraDidascalia() {
  const o = quadri[fuoco].opera;
  $('#d-tit').textContent = o.titolo;
  $('#d-aut').textContent = `${o.autore}, ${o.anno ?? 's.d.'}`;
  $('#d-tec').textContent = o.tecnica || '';
  dida.setAttribute('aria-label', `${o.titolo}: apri il passaporto dell’opera`);
  dida.tabIndex = 0;
  posizionaDidascalia();
  dida.classList.add('su');
}
function nascondiDidascalia() { dida.classList.remove('su'); dida.tabIndex = -1; }
const vTmp = new THREE.Vector3();
function proietta(v) { vTmp.copy(v).project(camera); return { x: (vTmp.x * 0.5 + 0.5) * scena.clientWidth, y: (-vTmp.y * 0.5 + 0.5) * scena.clientHeight, dietro: vTmp.z > 1 }; }
function posizionaDidascalia() {
  if (fuoco === null || !arrivato) return;
  const q = quadri[fuoco], Wv = scena.clientWidth, Hv = scena.clientHeight;
  const dw = dida.offsetWidth || 190, dh = dida.offsetHeight || 96;
  const destra = proietta(q.c.clone().addScaledVector(q.t, q.l / 2 + 0.1).setY(CENTRO + q.a / 2 - 0.02));
  let x, y;
  if (!destra.dietro && destra.x + dw < Wv - 14) { x = destra.x; y = Math.max(70, destra.y); }
  else {
    const sotto = proietta(q.c.clone().setY(CENTRO - q.a / 2));
    x = clamp(sotto.x - dw / 2, 12, Wv - dw - 12);
    y = clamp(sotto.y + 18, 70, Hv - dh - 76);
  }
  dida.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
}

btnPrec.addEventListener('click', () => { nascondiAiuto(); guarda(fuoco === null ? (ultimo <= 0 ? N - 1 : ultimo - 1) : fuoco - 1); });
btnSucc.addEventListener('click', () => { nascondiAiuto(); guarda(fuoco === null ? ultimo + 1 : fuoco + 1); });

// mappa delle sale
const PS = 6.2, PX = (100 - W * PS) / 2, PZ = (70 - D * PS) / 2;
function costruisciSale() {
  let svg = `<rect x="${PX}" y="${PZ}" width="${W * PS}" height="${D * PS}" fill="#faf5f7" stroke="#3c3538" stroke-width=".6"/>`;
  svg += `<rect x="${PX + SETTO.x0 * PS}" y="${PZ + SETTO.z0 * PS}" width="${(SETTO.x1 - SETTO.x0) * PS}" height="${(SETTO.z1 - SETTO.z0) * PS}" fill="#3c3538"/>`;
  quadri.forEach((q) => {
    const lx = Math.abs(q.t.x) * q.l * PS + Math.abs(q.n.x) * 0.9, lz = Math.abs(q.t.z) * q.l * PS + Math.abs(q.n.z) * 0.9;
    const cx = PX + (q.muroP.x + q.n.x * 0.45) * PS, cz = PZ + (q.muroP.z + q.n.z * 0.45) * PS;
    svg += `<g class="q" data-i="${q.i}"><rect x="${(cx - lx / 2).toFixed(2)}" y="${(cz - lz / 2).toFixed(2)}" width="${lx.toFixed(2)}" height="${lz.toFixed(2)}" fill="#0e0d0d"/>`;
    svg += `<text x="${(cx + q.n.x * 3.2).toFixed(2)}" y="${(cz + q.n.z * 3.2 + 1.1).toFixed(2)}" font-size="3" text-anchor="middle" fill="#61565b">${q.i + 1}</text></g>`;
  });
  svg += `<g id="tu"><path d="M0 0 L-4 -7 A8 8 0 0 1 4 -7 Z" fill="#ff2e88" opacity=".35"/><circle r="1.6" fill="#ff2e88" stroke="#fff" stroke-width=".5"/></g>`;
  pianta.innerHTML = svg;
  pianta.addEventListener('click', (e) => { const g = e.target.closest('.q'); if (g) { chiudiSale(); guarda(+g.dataset.i); } });
  miniature.innerHTML = '';
  OPERE.forEach((o, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.i = i;
    b.setAttribute('aria-label', `Vai a ${o.titolo}, opera ${i + 1} di ${N}`);
    const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.loading = 'lazy';
    img.dataset.src = urlImg(o); if (o.tonda) img.className = 'tonda';
    const testo = document.createElement('span');
    testo.innerHTML = '<b></b><small></small>';
    testo.querySelector('b').textContent = `${i + 1}. ${o.titolo}`;
    testo.querySelector('small').textContent = `${o.anno ?? 's.d.'} · ${o.misure?.l ?? '?'}×${o.misure?.a ?? '?'} cm`;
    b.append(img, testo);
    b.addEventListener('click', () => { chiudiSale(); guarda(i); });
    li.append(b); miniature.append(li);
  });
}
function apriSale() {
  salaAperta = true;
  for (const img of miniature.querySelectorAll('img[data-src]')) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
  const tu = pianta.querySelector('#tu');
  tu.setAttribute('transform', `translate(${(PX + cam.x * PS).toFixed(2)} ${(PZ + cam.z * PS).toFixed(2)}) rotate(${(-cam.yaw / DEG).toFixed(1)})`);
  salePanel.classList.add('aperte');
  btnSale.setAttribute('aria-expanded', 'true');
  (miniature.querySelector('[aria-current="true"]') || miniature.querySelector('button')).focus({ preventScroll: true });
}
function chiudiSale() {
  if (!salaAperta) return;
  salaAperta = false;
  salePanel.classList.remove('aperte');
  btnSale.setAttribute('aria-expanded', 'false');
  btnSale.focus({ preventScroll: true });
}
btnSale.addEventListener('click', () => (salaAperta ? chiudiSale() : apriSale()));
salePanel.querySelector('.chiudi').addEventListener('click', chiudiSale);
salePanel.addEventListener('click', (e) => { if (e.target === salePanel) chiudiSale(); });

document.addEventListener('keydown', (e) => {
  if (!entrato || schedaAperta || e.altKey || e.ctrlKey || e.metaKey) return;
  if (salaAperta) { if (e.key === 'Escape') { e.preventDefault(); chiudiSale(); } return; }
  const inCampo = e.target.closest?.('input,textarea,select');
  if (inCampo) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); btnSucc.click(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); btnPrec.click(); }
  else if (e.key === 'Escape') { e.preventDefault(); indietro(); }
  else if ((e.key === 'Enter' || e.key === 'p') && fuoco !== null && arrivato && (e.target === document.body || e.key === 'p')) { e.preventDefault(); apriScheda(fuoco); }
});

let aiutoTimer = 0;
function mostraAiuto() { aiuto.classList.add('su'); aiutoTimer = setTimeout(nascondiAiuto, 7000); }
function nascondiAiuto() { clearTimeout(aiutoTimer); aiuto.classList.remove('su'); }

addEventListener('hashchange', () => {
  const i = OPERE.findIndex((o) => '#' + o.id === location.hash);
  if (i >= 0 && i !== fuoco && entrato) guarda(i);
});

// ---------------------------------------------------------------- ciclo
let raf = 0, tPrec = 0, tempo = 0;
function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - (tPrec || now)) / 1000));
  tPrec = now; tempo += dt;
  aggiornaCamera(dt);
  camera.updateMatrixWorld();
  aggiornaPersone(dt, tempo);
  aggiornaHover();
  aggiornaMarcatori(dt);
  if (bersaglioCammino && !marcatore.visible) { /* niente: l'onda basta */ }
  renderer.render(scene, camera);
  if (arrivato && fuoco !== null) posizionaDidascalia();
}
function avvia() { if (!raf) { tPrec = 0; raf = requestAnimationFrame(frame); } }
function ferma() { cancelAnimationFrame(raf); raf = 0; }
document.addEventListener('visibilitychange', () => (document.hidden ? ferma() : avvia()));
addEventListener('resize', () => {
  adattaVista();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PR_MAX));
  if (fuoco !== null && arrivato && !volo) { const P = posaFuoco(quadri[fuoco]); Object.assign(cam, { x: P.x, z: P.z, pitch: P.pitch }); }
});
addEventListener('pagehide', (e) => {
  if (e.persisted) return;
  ferma();
  for (const v of fermi.concat(viandanti)) v.dispose();
  for (const x of smaltire) x.dispose?.();
  envTex.dispose(); renderer.dispose();
});

// ---------------------------------------------------------------- avvio
adattaVista();
if (camera.aspect < 0.8) { // telefono in verticale: la vista d'insieme punta sul setto e sui visitatori
  cam.x = 3.1; cam.z = 9.2; cam.yaw = yawVerso(7.2 - cam.x, 5.0 - cam.z);
}
creaPersone();
costruisciSale();
aggiornaUI();

const iniziale = OPERE.findIndex((o) => '#' + o.id === location.hash);
const daDove = iniziale >= 0 ? quadri[iniziale].c : new THREE.Vector3(cam.x, 1.5, cam.z);
let pronte = 0, prontoEntra = false;
const PRIME = Math.min(N, 5);
function segnaProgresso() {
  pronte = quadri.filter((q) => q.caricata || q.errore).length;
  barra.style.width = `${Math.round((pronte / N) * 100)}%`;
  statoCarica.textContent = pronte < N ? `Appendo le opere… ${pronte} / ${N}` : 'Tutto pronto.';
  if (!prontoEntra && pronte >= PRIME) abilitaEntra();
}
function abilitaEntra() {
  if (prontoEntra) return;
  prontoEntra = true;
  btnEntra.removeAttribute('aria-disabled');
  btnEntra.textContent = 'Entra';
  btnEntra.setAttribute('aria-label', 'Entra nella galleria');
}
(async () => {
  const coda = caricaVicine(daDove);
  let k = 0;
  const lavora = async () => { while (k < coda.length) { const q = coda[k++]; await caricaQuadro(q); segnaProgresso(); } };
  await Promise.all([lavora(), lavora(), lavora()]);
  segnaProgresso();
})();
setTimeout(abilitaEntra, 6000); // rete lenta: si entra lo stesso, le tele arrivano dopo

// prepara gli shader mentre si carica
camera.position.set(cam.x, OCCHI, cam.z); camera.rotation.set(cam.pitch, cam.yaw, 0); camera.updateMatrixWorld();
renderer.compile(scene, camera);

btnEntra.addEventListener('click', () => {
  if (!prontoEntra || entrato) return;
  entrato = true;
  ingresso.classList.add('apre', 'via');
  ingresso.setAttribute('aria-hidden', 'true');
  if (iniziale >= 0) guarda(iniziale, { subito: true });
  else if (!ridotto.matches) { // un passo dentro la sala
    const dx = -Math.sin(cam.yaw), dz = -Math.cos(cam.yaw);
    const arrivo = { x: cam.x, z: cam.z };
    cam.x -= dx * 1.2; cam.z -= dz * 1.2;
    vai([{ x: cam.x, z: cam.z }, arrivo], { durata: 2.2, passo: false });
  }
  avvia();
  setTimeout(() => velo.classList.add('via'), ridotto.matches ? 0 : 250);
  setTimeout(mostraAiuto, ridotto.matches ? 300 : 1400);
  scena.focus?.({ preventScroll: true });
});

// per i test automatici e il debug
window.__galleria3d = { colpisci, get persone() { return fermi.concat(viandanti); }, guarda, cammina, indietro, quadri, cam, get fuoco() { return fuoco; }, get arrivato() { return arrivato; }, proietta, renderer };
