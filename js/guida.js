// La guida: il personaggio delle tele accompagna la visita da un angolo dello schermo.
// Guarda dove scorri, corre se scorri veloce, salta quando apri un'opera e all'inizio di ogni
// sezione dice due parole (una volta sola). Toccalo e ti dà un consiglio su dove sei.
// Parte con l'immagine ferma (46 KB); il 3D arriva dopo, ed è lo stesso modello della sezione
// "Esce dalla tela", quindi il browser lo scarica una volta sola.
const KEY = 'mb-guida-off';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const CSS = `
.guida{position:fixed;z-index:26;translate:var(--gx,0px) 0;transition:translate .6s var(--ease);right:max(10px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;--g:80px}
.guida-m{all:unset;box-sizing:border-box;pointer-events:auto;cursor:pointer;position:relative;width:var(--g);height:calc(var(--g)*1.08);transform:translateY(140%);opacity:0;transition:transform .6s var(--ease),opacity .3s;-webkit-tap-highlight-color:transparent;touch-action:none;user-select:none;-webkit-user-select:none}
.guida-m.g-drag{transition:none;cursor:grabbing}
.guida-m.g-via{transition:transform .35s cubic-bezier(.32,0,.67,0),opacity .35s;opacity:0}
.guida.g-on:not(.g-duck) .guida-m{transform:none;opacity:1}
.guida.g-su{z-index:100001}
.guida-m img,.guida-m canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;transition:opacity .4s}
.guida-m canvas{opacity:0;inset:auto -15% 0;width:130%;height:150%;pointer-events:none}
.guida.g-live .guida-m canvas{opacity:1}.guida.g-live .guida-m img{opacity:0}
.guida-m img{pointer-events:none;-webkit-touch-callout:none;filter:drop-shadow(0 4px 6px rgba(60,30,70,.25))}
.guida.g-hop .guida-m img{animation:guida-hop .5s cubic-bezier(.33,1,.68,1)}
@keyframes guida-hop{40%{translate:0 -16px}100%{translate:0 0}}
.guida-m:focus-visible{outline:3px solid var(--pink);outline-offset:2px;border-radius:14px}
.guida-b{box-sizing:border-box;pointer-events:none;visibility:hidden;max-width:min(250px,calc(100vw - 20px));margin-right:calc(var(--g)*.3);background:#fff;color:var(--ink);border:2px solid var(--ink);border-radius:16px 16px 4px 16px;padding:10px 13px 11px;font:600 14px/1.38 var(--display);box-shadow:4px 4px 0 var(--pink);transform-origin:100% 100%;opacity:0;transform:translateY(6px) scale(.97);transition:opacity .2s,transform .25s var(--ease),visibility 0s .25s;text-wrap:pretty}
.guida-b.on{pointer-events:auto;visibility:visible;opacity:1;transform:none;transition:opacity .2s,transform .3s var(--ease)}
.guida-b p{margin:0}
.guida-a{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:9px}
.guida-a:empty{display:none}
.guida-go{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--ink);color:#fff;border-radius:999px;padding:7px 13px;font:700 13px/1 var(--display)}
.guida-go:hover{background:var(--pink);color:var(--ink)}
.guida-x{all:unset;cursor:pointer;font:600 12px/1 var(--display);color:var(--grey,#55544f);border-bottom:1px solid currentColor;padding:6px 0 2px}
.guida-go:focus-visible,.guida-x:focus-visible{outline:2px solid var(--pink);outline-offset:2px}
@media (max-width:640px){.guida{--g:60px;gap:2px}.guida-b{font-size:13.5px;padding:9px 12px 10px;margin-right:calc(var(--g)*.2)}}
@media (prefers-reduced-motion:reduce){.guida-m,.guida-b,.guida-b.on{transition:opacity .2s,visibility 0s}.guida-m:not(.g-drag):not(.g-via){transform:none!important}.guida:not(.g-on) .guida-m,.guida.g-duck .guida-m{opacity:0;pointer-events:none}.guida.g-hop .guida-m img{animation:none}}
`;

export function start({ works, reduce, lenis, goTo, sceneEls }) {
  try { if (sessionStorage.getItem(KEY) === '1') return; } catch (e) { }
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('aside');
  root.className = 'guida'; root.setAttribute('aria-label', 'Guida');
  root.innerHTML = `<div class="guida-b"><p aria-live="polite"></p><span class="guida-a"></span></div>
<button class="guida-m" type="button" aria-label="Il personaggio delle tele: toccalo per un consiglio"><img src="img/mascotte.webp" alt="" width="900" height="972" decoding="async" draggable="false"><canvas aria-hidden="true"></canvas></button>`;
  document.body.appendChild(root);
  const bub = root.querySelector('.guida-b'), txt = bub.querySelector('p'), acts = bub.querySelector('.guida-a'), btn = root.querySelector('.guida-m');

  const scrollTo = el => { if (!el) return; lenis ? lenis.scrollTo(el, { duration: 1.6 }) : el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); };
  const sizeOf = w => w.round ? `⌀ ${w.cm[0]} cm` : `${w.cm[0]} × ${w.cm[1]} cm`;

  // ---------- dove sei ----------
  // la sezione al centro dello schermo; le tele contano una per una
  const zones = [['top', '#top'], ['opere', '#opere'], ...[...sceneEls].map((s, i) => ['tela' + i, s]), ['indice', '#indice'], ['marco', '#marco'], ['strati', '#strati'], ['pers', '#personaggio'], ['contatti', '#contatti'], ['fine', 'footer']]
    .map(([k, s]) => [k, typeof s === 'string' ? document.querySelector(s) : s]).filter(z => z[1]);
  let zone = 'top';
  // due parole all'arrivo, una volta per sezione
  // parla da solo una volta sola per visita, all'inizio delle opere; poi resta zitto in un angolo finché non lo tocchi
  const hi = {
    opere: 'Ciao! Se vuoi un consiglio, toccami. Se ti do fastidio, trascinami via.',
  };
  const said = new Set();
  try { if (sessionStorage.getItem('mb-guida-ciao') === '1') said.add('opere'); } catch (e) { }
  // consiglio quando lo tocchi: cosa c'è qui e dove andare dopo
  function tip() {
    const m = zone.match(/^tela(\d+)$/);
    if (m) {
      const i = +m[1], w = works[i];
      return [`${w.t}, ${sizeOf(w)}. ${w.m}.`, i < works.length - 1 ? { l: 'Prossima tela', f: () => goTo(i + 1) } : { l: 'Vai all’indice', f: () => scrollTo(document.getElementById('indice')) }];
    }
    switch (zone) {
      case 'top': case 'opere': return ['Se vuoi, le tele scorrono da sole. Tocca lo schermo per fermarle.', { l: 'Avvia la mostra', f: () => document.getElementById('play')?.click() }];
      case 'indice': return ['Oltre alle sette ci sono altre tele, le foto della serata e i video.', { l: 'Apri la parete', f: () => document.getElementById('openwall2')?.click() }];
      case 'marco': return ['Più giù vedi come nasce una tela, strato per strato.', { l: 'Com’è fatta una tela', f: () => scrollTo(document.getElementById('strati')) }];
      case 'strati': return ['Vuoi vedermi da vicino? Mi puoi girare e far saltare.', { l: 'Andiamo', f: () => scrollTo(document.getElementById('personaggio')) }];
      default: return ['Le tele in mostra sono disponibili. Marco risponde su Instagram.', { l: 'Scrivi a Marco', href: 'https://ig.me/m/mbomben' }];
    }
  }

  // ---------- fumetto ----------
  let hideT = 0, hold = false;
  function say(s, act, ms) {
    txt.textContent = s; acts.innerHTML = '';
    if (act) {
      const a = document.createElement(act.href ? 'a' : 'button'); a.className = 'guida-go'; a.textContent = act.l;
      if (act.href) { a.href = act.href; a.target = '_blank'; a.rel = 'noopener'; } else { a.type = 'button'; a.onclick = () => { shut(); act.f(); }; }
      acts.appendChild(a);
      const x = document.createElement('button'); x.type = 'button'; x.className = 'guida-x'; x.textContent = 'Nascondi la guida'; x.onclick = off; acts.appendChild(x);
    }
    bub.classList.add('on'); clearTimeout(hideT); hideT = setTimeout(() => { if (!hold) shut(); }, ms || (act ? 8000 : 4800));
  }
  const shut = () => { clearTimeout(hideT); bub.classList.remove('on'); };
  bub.addEventListener('pointerenter', () => { hold = true; clearTimeout(hideT); });
  bub.addEventListener('pointerleave', () => { hold = false; hideT = setTimeout(shut, 2500); });
  bub.addEventListener('focusin', () => { hold = true; clearTimeout(hideT); });
  bub.addEventListener('focusout', () => { hold = false; hideT = setTimeout(shut, 2500); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && bub.classList.contains('on')) shut(); });
  function off() {
    try { sessionStorage.setItem(KEY, '1'); } catch (e) { }
    shut(); root.classList.remove('g-on'); api?.stop(); setTimeout(() => root.remove(), 700); dead = true;
  }

  // ---------- movimento ----------
  let api = null, dead = false, hopT = 0;
  function hop() {
    if (api) api.jump(2.6); else if (!reduce) { root.classList.remove('g-hop'); void root.offsetWidth; root.classList.add('g-hop'); clearTimeout(hopT); hopT = setTimeout(() => root.classList.remove('g-hop'), 600); }
  }
  // trascinata verso il bordo sparisce (come "Nascondi la guida"); lasciata prima, torna al suo posto
  let drag = null, dragged = false;
  btn.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, on: false }; dragged = false; });
  btn.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) { if (Math.hypot(dx, dy) < 8) return; drag.on = true; btn.setPointerCapture(e.pointerId); btn.classList.add('g-drag'); shut(); }
    btn.style.transform = `translate(${dx}px,${dy}px) rotate(${clamp(dx / 8, -25, 25)}deg)`;
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; if (!d.on) return;
    dragged = true; btn.classList.remove('g-drag');
    const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Math.max(1, performance.now() - d.t), fast = Math.hypot(dx, dy) / dt > 0.5;
    if (e.type !== 'pointercancel' && (Math.hypot(dx, dy) > 70 || fast && Math.hypot(dx, dy) > 30)) {
      const k = 900 / Math.max(1, Math.hypot(dx, dy));
      btn.classList.add('g-via'); btn.style.transform = `translate(${dx * k}px,${dy * k}px) rotate(${dx > 0 ? 40 : -40}deg)`;
      setTimeout(off, 350);
    } else btn.style.transform = '';
  };
  btn.addEventListener('pointerup', drop); btn.addEventListener('pointercancel', drop);
  btn.addEventListener('click', e => {
    if (dragged) { dragged = false; e.preventDefault(); return; }
    if (bub.classList.contains('on') && acts.childElementCount) { shut(); return; }
    hop(); const [s, a] = tip(); say(s, a);
  });
  if (matchMedia('(hover:hover)').matches) btn.addEventListener('pointerenter', () => api?.hello());

  // scorrimento: velocità in px/s, misurata a ogni fotogramma del personaggio
  let lastY = scrollY, vel = 0, ptr = null, ptrT = 0;
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; ptr = [e.clientX, e.clientY]; ptrT = performance.now(); }, { passive: true });
  function tick(dt) {
    const y = scrollY, v = (y - lastY) / Math.max(dt, 1 / 120); lastY = y;
    vel += (v - vel) * Math.min(1, dt * 8);
    const e = api.ext, sp = Math.abs(vel);
    e.run = clamp((sp - 600) / 2600, 0, 1);
    e.lean = clamp(-vel / 9000, -0.14, 0.14);
    if (sp > 120) { e.ly = clamp(vel / 900, -1, 1); e.lx = -0.25; e.turn = 0; return; }
    if (ptr && performance.now() - ptrT < 3000) {
      // il mouse: lo segue con gli occhi e un poco con il corpo
      const r = btn.getBoundingClientRect(), dx = ptr[0] - (r.left + r.width / 2), dy = ptr[1] - (r.top + r.height * .3);
      e.lx = clamp(dx / 420, -1, 1); e.ly = clamp(dy / 420, -1, 1); e.turn = clamp(dx / 1500, -0.35, 0.1); return;
    }
    // fermo: guarda la tela che hai davanti (a sinistra, un po' in alto), altrimenti te
    if (/^tela/.test(zone)) { e.lx = -0.75; e.ly = -0.35; e.turn = -0.28; } else { e.lx = 0; e.ly = 0; e.turn = 0; }
  }

  // sul computer la tela ferma lascia il dettaglio in basso a destra: la guida gli si mette accanto
  const wall = document.getElementById('wallbtn');
  function place() {
    let gx = 0; const m = zone.match(/^tela(\d+)$/), det = m && sceneEls[+m[1]]?.querySelector(reduce ? '.det' : '.det.rest');
    if (det) {
      const d = det.getBoundingClientRect(), g = btn.getBoundingClientRect(), x0 = g.left - (parseFloat(root.style.getPropertyValue('--gx')) || 0);
      if (d.right > x0 && d.bottom > g.top && d.top < innerHeight) {
        const room = d.left - 8 - g.width, min = wall ? wall.getBoundingClientRect().right + 8 : 0;
        if (room >= min) gx = room - x0;
      }
    }
    root.style.setProperty('--gx', gx + 'px');
  }
  new MutationObserver(() => requestAnimationFrame(() => { place(); update(); })).observe(document.getElementById('scenes') || document.body, { subtree: true, attributeFilter: ['class'] });
  addEventListener('resize', () => requestAnimationFrame(place));

  // ---------- quando si vede ----------
  let shown = false, inView = false, viewer = false, foot = false, sopra = false, perTesto = false;
  function update() {
    if (dead) return;
    const z = zone;
    // mentre una tela è da vicino (il dettaglio a tutto schermo) si toglie di mezzo: torna quando la vedi intera
    const tm = z.match(/^tela(\d+)$/), close = !reduce && tm && !sceneEls[+tm[1]]?.querySelector('.det.rest');
    const want = inView && !sopra && !viewer && z !== 'pers' && !foot && z !== 'top' && !close;  // nella sezione «Esce dalla tela» c'è lui in grande: quello piccolo si toglie di mezzo
    if (want !== shown) {
      shown = want; root.classList.toggle('g-on', want);
      if (!want) shut();
      if (api) { if (want && !document.hidden) api.start(); else setTimeout(() => { if (!shown) api.stop(); }, 700); }
      if (want) { if (!perTesto) setTimeout(hop, 350); perTesto = false; ciao(); }
    }
  }
  // non copre mai le scritte: se sotto c'è del testo si toglie, e torna quando ti fermi dove c'è posto
  const testoSotto = () => {
    const w = btn.offsetWidth, h = btn.offsetHeight, cs = getComputedStyle(root), gx = parseFloat(root.style.getPropertyValue('--gx')) || 0;
    const r = innerWidth - parseFloat(cs.right) + gx, b = innerHeight - parseFloat(cs.bottom), l = r - w, t = b - h, visti = new Set();
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++)
      for (const el of document.elementsFromPoint(Math.min(l + w * i / 2, innerWidth - 1), Math.min(t + h * j / 2, innerHeight - 1))) if (!root.contains(el) && el.id !== 'gyro') visti.add(el);
    const rg = document.createRange();
    for (const el of visti) for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      rg.selectNodeContents(n);
      for (const q of rg.getClientRects()) if (q.right > l && q.left < r && q.bottom > t && q.top < b) return true;
    }
    return false;
  };
  let tT = 0, tU = 0;
  const guarda = fermo => {
    if (dead || drag || bub.classList.contains('on')) return;
    const c = testoSotto(); if (c === sopra || (!c && !fermo)) return;
    sopra = c; if (c && shown) perTesto = true; update();
  };
  // le scritte delle tele finiscono di muoversi dopo lo scroll: se era coperto ricontrolla qualche volta
  const ferma = k => { guarda(true); if (sopra && k) tT = setTimeout(ferma, 600, k - 1); };
  addEventListener('scroll', () => {
    const n = performance.now(); if (n - tU > 250) { tU = n; guarda(false); }
    clearTimeout(tT); tT = setTimeout(ferma, 350, 4);
  }, { passive: true });
  addEventListener('resize', () => { clearTimeout(tT); tT = setTimeout(ferma, 350, 4); });
  function ciao() {
    if (hi[zone] && !said.has(zone) && shown) {
      said.add(zone); try { sessionStorage.setItem('mb-guida-ciao', '1'); } catch (e) { }
      const z = zone; // se intanto sei passato oltre sta zitto: sopra una tela coprirebbe i pulsanti
      setTimeout(() => { if (shown && zone === z && !bub.classList.contains('on')) say(hi[z]); }, 500);
    }
  }
  const io = new IntersectionObserver(es => {
    for (const en of es) if (en.isIntersecting) {
      const k = zones.find(z => z[1] === en.target)?.[0]; if (!k || k === 'fine') continue;
      zone = k;
    }
    if (/^tela/.test(zone) && !acts.childElementCount) shut(); // il saluto non segue sulle tele
    place();
    update();
    ciao();
  }, { rootMargin: '-48% 0px -48% 0px' });
  zones.forEach(z => z[0] !== 'fine' && io.observe(z[1]));
  // a fine pagina si toglie di mezzo, per non coprire "Torna su"
  const fio = new IntersectionObserver(es => { foot = es[0].isIntersecting; update(); }, { rootMargin: '0px 0px -60px 0px' });
  const ft = document.querySelector('footer'); if (ft) fio.observe(ft);
  // sezione iniziale superata: compare
  const hero = document.getElementById('top');
  const hio = new IntersectionObserver(es => { inView = !es[0].isIntersecting || es[0].intersectionRatio < 0.35; if (inView && zone === 'top') zone = 'opere'; update(); }, { threshold: [0, 0.35] });
  if (hero) hio.observe(hero); else inView = true;
  document.addEventListener('visibilitychange', () => { if (!api) return; document.hidden ? api.stop() : shown && api.start(); });

  // visore: salta di gioia sopra l'opera appena aperta, poi si abbassa per lasciarti guardare
  let vT = 0, firstView = true;
  addEventListener('mb:visore', e => {
    if (dead) return;
    clearTimeout(vT);
    if (e.detail.open) {
      shut(); if (!shown) { viewer = true; update(); return; }
      root.classList.add('g-su'); hop(); api?.hello();
      vT = setTimeout(() => { viewer = true; root.classList.add('g-duck'); update(); vT = setTimeout(() => { root.classList.remove('g-su', 'g-duck'); }, 700); }, 1100);
    } else {
      root.classList.remove('g-su', 'g-duck'); viewer = false; update();
      firstView = false;
    }
  });

  // ---------- 3D ----------
  // niente 3D se il telefono chiede di risparmiare dati o non ha WebGL: resta l'immagine
  const conn = navigator.connection, light = conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''));
  const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  if (!light && gl) {
    const go = () => import('./mascotte.js').then(m => m.mount(btn, { reduce, guide: true, fps: 30, tick: dt => api && tick(dt) }))
      .then(a => { api = a; if (dead) return a.stop(); if (shown && !document.hidden) a.start(); requestAnimationFrame(() => root.classList.add('g-live')); })
      .catch(() => { });
    // aspetta che la pagina sia ferma, così non ruba banda alle prime tele
    // sul telefono il 3D (circa 1,5 MB) arriva solo quando lo tocchi: fino ad allora resta l'immagine
    const big = matchMedia('(hover:hover) and (pointer:fine)').matches && innerWidth >= 900;
    if (big) (window.requestIdleCallback || (f => setTimeout(f, 1500)))(go, { timeout: 4000 });
    else { let g = 0; root.addEventListener('pointerdown', () => { if (!g++) go(); }, { passive: true }); }
  }
  update();
}
