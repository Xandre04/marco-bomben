// galleria/3d/persone3d.js
// Visitatori della galleria 3D: le silhouette SVG di ../persone.js rasterizzate su un canvas
// e usate come texture di un piano verticale (billboard che ruota solo attorno all'asse Y).
// Il corpo si anima ridisegnando l'svg a bassa frequenza (lo decide il chiamante con ridisegna()).
// Unità: metri. Il piano ha i piedi in basso al centro, all'origine del gruppo.

import * as THREE from '../../js/three/three.module.min.js';
import { creaPersona } from '../persone.js';

const PX_CM = 2.2;           // risoluzione del canvas: ~385 px per una persona di 175 cm
const PAD_X = 0.16, PAD_TOP = 0.03, PAD_BASSO = 3; // margini (frazioni della larghezza/altezza, cm in basso)

let stileBase = null;
function stile(colore) {
  if (stileBase === null) {
    const el = document.getElementById('persone-bm-stile');
    stileBase = el ? el.textContent : '';
  }
  return stileBase.replace(/var\(--persona-colore,[^)]*\)/g, colore) + `.persona-bm{color:${colore}}`;
}

let texOmbra = null;
function texturaOmbra() {
  if (texOmbra) return texOmbra;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,.55)');
  r.addColorStop(0.45, 'rgba(0,0,0,.28)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  texOmbra = new THREE.CanvasTexture(c);
  return texOmbra;
}

export function creaVisitatore3D({ seed, tipo = 'fermo', colore = '#1f1a1c', altezzaCm } = {}) {
  const p = creaPersona({ seed, tipo, altezzaCm, dir: 1 });
  const W = p.larghezzaCm, H = p.altezzaCm;
  const px = W * PAD_X, pt = H * PAD_TOP;
  const vbW = W + 2 * px, vbH = H + pt + PAD_BASSO;
  const svg = p.el;
  svg.setAttribute('viewBox', `${-px} ${-pt} ${vbW} ${vbH}`);
  const cw = Math.round(vbW * PX_CM), ch = Math.round(vbH * PX_CM);
  svg.setAttribute('width', cw);
  svg.setAttribute('height', ch);
  svg.removeAttribute('style');
  const css = stile(colore);

  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false, opacity: 0,
  });
  const wM = vbW / 100, hM = vbH / 100;
  const geo = new THREE.PlaneGeometry(wM, hM);
  geo.translate(0, hM / 2 - PAD_BASSO / 100, 0);
  const piano = new THREE.Mesh(geo, mat);
  piano.renderOrder = 2;

  const ombraMat = new THREE.MeshBasicMaterial({ map: texturaOmbra(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
  const ombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ombraMat);
  ombra.rotation.x = -Math.PI / 2;
  ombra.position.y = 0.004;
  const largo = tipo === 'cammina' ? 0.55 : Math.max(0.5, W / 100 * 1.1);
  ombra.scale.set(largo, 0.42, 1);
  ombra.renderOrder = 1;

  const gruppo = new THREE.Group();
  gruppo.add(ombra, piano);

  const img = new Image();
  img.decoding = 'async';
  let inCorso = false, pronta = false, distrutta = false;

  async function ridisegna(t) {
    if (inCorso || distrutta) return false;
    inCorso = true;
    try {
      p.update(t, undefined);
      const testo = new XMLSerializer().serializeToString(svg).replace(/^<svg([^>]*)>/, `<svg$1><style>${css}</style>`);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(testo);
      await img.decode();
      if (distrutta) return false;
      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      tex.needsUpdate = true;
      pronta = true;
      return true;
    } catch (e) {
      return false;
    } finally {
      inCorso = false;
    }
  }

  return {
    gruppo, piano, ombra, mat, ombraMat,
    tipo,
    larghezza: W / 100, altezza: H / 100,
    velocita: (p.velocitaCm || 110) / 100, // m/s
    ridisegna,
    get pronta() { return pronta; },
    get occupata() { return inCorso; },
    dispose() {
      distrutta = true;
      geo.dispose(); ombra.geometry.dispose(); mat.dispose(); ombraMat.dispose(); tex.dispose();
    },
  };
}
