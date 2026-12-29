// Il personaggio delle tele di Marco in 3D: il modello (mascotte.glb) è costruito da
// strumenti/mascotte/mascotte.py. Qui solo materiali, luci, saluto e interazione.
import * as THREE from './three/three.module.min.js';
import { RoomEnvironment } from './three/RoomEnvironment.js';
import { GLTFLoader } from './three/GLTFLoader.js';

const base = new URL('./', import.meta.url);
let glb = null;

export async function mount(stage, opts = {}) {
  const reduce = !!opts.reduce, guide = !!opts.guide;
  const canvas = stage.querySelector('canvas');
  // guida e «Esce dalla tela» usano lo stesso file: si scarica una volta sola, poi ognuno costruisce il suo
  const buf = await (glb ??= fetch(new URL('mascotte.glb?v=2', base)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(e => { glb = null; throw e; }));
  const gltf = await new GLTFLoader().parseAsync(buf.slice(0), base.href);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!opts.preserve });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, guide ? 2 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  // guida: la tela è più alta del riquadro, per avere spazio sopra la testa quando salta
  if (guide) { camera.position.set(-0.08, 0.3, 6.2); camera.lookAt(-0.08, 0.05, 0); }
  else { camera.position.set(-0.08, 0.05, 5.4); camera.lookAt(-0.08, -0.28, 0); }

  // luce da studio morbida: chiave calda, riempimento lilla come lo sfondo, controluce rosato
  const key = new THREE.DirectionalLight(0xfff2e8, 1.9); key.position.set(-3.2, 3.6, 3.8); scene.add(key);
  const fill = new THREE.DirectionalLight(0xe4d8ff, 0.3); fill.position.set(3.5, 0.2, 3); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffe2f0, 1.5); rim.position.set(2.5, 3, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xfff6fb, 0xa890bc, 0.35));

  const toy = new THREE.Group(); scene.add(toy);
  const fig = new THREE.Group(); toy.add(fig);
  const bodyPivot = new THREE.Group(); fig.add(bodyPivot);
  const model = gltf.scene; bodyPivot.add(model);
  // materiali: vinile satinato (dipinto o a tinta unita), nero lucido delle linee in rilievo, bianco smaltato
  const vinile = m => new THREE.MeshPhysicalMaterial({ map: m.map, vertexColors: m.vertexColors, roughness: 0.46, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffe6f0), clearcoat: 0.22, clearcoatRoughness: 0.3, specularIntensity: 0.6 });
  const MAT = {
    dipinta: vinile, vinile,
    nero: m => new THREE.MeshPhysicalMaterial({ color: m.color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.2 }),
    bianco: m => new THREE.MeshPhysicalMaterial({ color: m.color, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.12 }),
  };
  const fatti = new Map();
  model.traverse(o => {
    if (!o.isMesh) return;
    const m0 = o.material;
    if (!fatti.has(m0)) { if (m0.map) m0.map.anisotropy = 4; const m = MAT[m0.name](m0); m.name = m0.name; fatti.set(m0, m); }
    o.material = fatti.get(m0);
  });
  // piedi a y=0, alto ~2.22: lo porto alla scala della scena precedente (alto ~1.9, centrato)
  const S = 0.86; model.scale.setScalar(S);
  const box0 = new THREE.Box3().setFromObject(model); const c0 = box0.getCenter(new THREE.Vector3());
  model.position.set(-c0.x, -box0.min.y - 1.24, -c0.z);
  const armL = model.getObjectByName('braccio_saluto'); const arm0 = armL ? armL.quaternion.clone() : null;
  fig.updateMatrixWorld(true); const floorY = new THREE.Box3().setFromObject(model).min.y;
  const hips = ['gamba_sx', 'gamba_dx'].map(n => model.getObjectByName(n)), tuft = model.getObjectByName('ciuffo');
  // occhi: il bulbo è una sfera schiacciata; pupilla e palpebra ci girano sopra, quindi restano aderenti
  const FWD = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
  const eyes = ['grande', 'lato'].map(k => {
    const p = model.getObjectByName('pupilla_' + k), lid = model.getObjectByName('palpebra_' + k), rest = p.userData.sguardo;
    return { p, lid, rest, x: rest[0], y: rest[1], lim: k === 'grande' ? 0.42 : 0.5 };
  });
  const lookAt = e => { dir.set(e.x, e.y, Math.sqrt(Math.max(0, 1 - e.x * e.x - e.y * e.y))); e.p.quaternion.setFromUnitVectors(FWD, dir); };
  // k: 0 aperta (dietro l'occhio), 1 chiusa
  const setLid = (e, k) => { e.lid.rotation.x = -Math.PI * (1 - k); e.lid.visible = k > 0.01; };
  eyes.forEach(e => { lookAt(e); setLid(e, 0); });

  // ombra morbida a terra
  const shc = document.createElement('canvas'); shc.width = shc.height = 256; const shx = shc.getContext('2d');
  const rg = shx.createRadialGradient(128, 128, 0, 128, 128, 128); rg.addColorStop(0, 'rgba(60,30,70,.42)'); rg.addColorStop(1, 'rgba(60,30,70,0)'); shx.fillStyle = rg; shx.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, floorY + 0.005, 0.1); toy.add(shadow);

  const qz = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1);
  toy.rotation.y = 0;
  const REST_Y = 0;

  // ---------- interazione ----------
  const tgt = { ry: 0, rx: 0 }, cur = { ry: 0, rx: 0 }, look = { x: 0, y: 0 };
  // guida: chi la usa da fuori imposta inclinazione, corsa e sguardo (ext), qui si ammorbidisce tutto
  const ext = { lean: 0, run: 0, lx: 0, ly: 0, turn: 0 }, sm = { lean: 0, run: 0 };
  let ph = 0, drag = null, spin = 0, jump = 0, jv = 0, wave = 1.6, nextBlink = 1.5, blinkT = -1, tw = 0, tv = 0;
  const rect = () => stage.getBoundingClientRect();
  function aim(e) { const r = rect(); const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = ((e.clientY - r.top) / r.height) * 2 - 1; tgt.ry = THREE.MathUtils.clamp(nx, -1.2, 1.2) * 0.4; tgt.rx = THREE.MathUtils.clamp(ny, -1, 1) * 0.1; look.x = THREE.MathUtils.clamp(nx * 1.2, -1, 1); look.y = THREE.MathUtils.clamp(ny * 1.2, -1, 1); }
  const sect = stage.closest('section') || stage;
  if (!guide) {
  sect.addEventListener('pointermove', e => { if (!drag && e.pointerType === 'mouse') aim(e); });
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, s: spin, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(e.clientY - drag.y)); spin = THREE.MathUtils.clamp(drag.s + dx * 0.01, -1.1, 1.1); aim(e); });
  const up = () => { if (!drag) return; if (drag.moved < 6) { jv = 3.2; wave = 1.4; } drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jv = 3.2; wave = 1.4; } if (e.key === 'ArrowLeft') spin = Math.max(-1.1, spin - 0.25); if (e.key === 'ArrowRight') spin = Math.min(1.1, spin + 0.25); });
  sect.addEventListener('pointerleave', () => { tgt.ry = 0; tgt.rx = 0; look.x = 0; look.y = 0; });
  }

  // ---------- ciclo ----------
  function resize() { const r = rect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(stage); resize();
  let running = false, last = performance.now(), t = 0, acc = 0;
  const minDt = opts.fps ? 1 / opts.fps - 0.002 : 0;
  function pose(dt) {
    t += dt;
    if (opts.tick) opts.tick(dt);
    if (guide) {
      const k = Math.min(1, dt * 5);
      sm.lean += (ext.lean - sm.lean) * k; sm.run += (ext.run - sm.run) * Math.min(1, dt * 3);
      look.x = ext.lx; look.y = ext.ly; tgt.ry = ext.turn; fig.rotation.z = reduce ? 0 : sm.lean;
    }
    if (!drag) spin *= Math.pow(0.04, dt);
    cur.ry += (tgt.ry + spin - cur.ry) * Math.min(1, dt * 6); cur.rx += (tgt.rx - cur.rx) * Math.min(1, dt * 6);
    toy.rotation.y = REST_Y + cur.ry; toy.rotation.x = cur.rx;
    const amp = reduce ? 0 : 1;
    if (jv || jump > 0) { jv -= 12 * dt; jump += jv * dt; if (jump <= 0) { jump = 0; jv = 0; } }
    // corsa: quando la pagina scorre veloce il passo si fa più svelto e più alto
    ph += dt * (2.1 + sm.run * 9);
    bodyPivot.position.y = Math.abs(Math.sin(ph)) * 0.07 * sm.run * amp + Math.sin(ph) * 0.018 * amp * (1 - sm.run) + jump;
    const sq = 1 + Math.sin(t * 2.1 + 1) * 0.01 * amp;
    bodyPivot.scale.set(2 - sq, sq, 1);
    // passo: le gambe si alternano quando corre; in aria restano un po' aperte
    hips.forEach((h, i) => { h.rotation.x = (Math.sin(ph) * (i ? -1 : 1) * 0.42 * sm.run + Math.min(jump, 0.5) * (i ? 0.35 : -0.35)) * amp; });
    // ciuffo a molla: segue in ritardo il salto e la corsa
    tv += (-tw * 180 - tv * 9 - (jv * 2.2 + Math.cos(ph) * sm.run * 14)) * dt * amp; tw = THREE.MathUtils.clamp(tw + tv * dt, -0.16, 0.16); tuft.rotation.z = tw;
    shadow.scale.setScalar(1 - Math.min(0.4, jump * 0.5)); shadow.material.opacity = 1 - Math.min(0.6, jump);
    // saluto: tutto il braccio oscilla dalla spalla
    let wz = 0;
    if (wave > 0) { wave -= dt; wz = Math.sin(t * 10) * 0.14 * Math.min(1, wave * 2) * amp; }
    else { wz = Math.sin(t * 2.1) * 0.02 * amp; if (!reduce && Math.random() < dt / (guide ? 16 : 6)) wave = 1.6; }
    if (armL) armL.quaternion.copy(arm0).premultiply(qz.setFromAxisAngle(ZA, wz));
    // sguardo e battito di ciglia
    if (!reduce) { nextBlink -= dt; if (nextBlink <= 0) { blinkT = 0; nextBlink = 2.5 + Math.random() * 3; } }
    let lid = 0;
    if (blinkT >= 0) { blinkT += dt; const k = blinkT / 0.09; lid = k < 1 ? k : k < 2 ? 2 - k : 0; if (k >= 2) blinkT = -1; }
    for (const e of eyes) {
      setLid(e, lid);
      let tx = e.rest[0] * (1 - Math.abs(look.x)) + look.x * 0.45, ty = e.rest[1] * (1 - Math.abs(look.y)) - look.y * 0.45;
      const L = Math.hypot(tx, ty); if (L > e.lim) { tx *= e.lim / L; ty *= e.lim / L; }
      const f = Math.min(1, dt * 10); e.x += (tx - e.x) * f; e.y += (ty - e.y) * f; lookAt(e);
    }
  }
  function frame(now) {
    if (!running) return;
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    if (acc >= minDt) { const dt = Math.min(0.05, acc); acc = 0; pose(dt); renderer.render(scene, camera); }
    requestAnimationFrame(frame);
  }
  const start = () => { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); };
  const stop = () => { running = false; };
  if (!guide) {
    new IntersectionObserver(es => es.forEach(e => (e.isIntersecting && !document.hidden ? start() : stop())), { threshold: 0.05 }).observe(stage);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  }
  wave = opts.still ? 0 : wave;
  pose(opts.still ? 0 : 0.016);
  renderer.render(scene, camera);
  return {
    hello() { wave = 1.8; },
    jump(v = 3.2) { if (!reduce && jump <= 0) jv = v; wave = Math.max(wave, 1.2); },
    ext, start, stop,
    render() { renderer.render(scene, camera); },
  };
}
