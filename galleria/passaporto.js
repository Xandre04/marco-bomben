// Passaporto dell'opera: scheda-documento che si apre dalla didascalia accanto al quadro.
// ES module senza dipendenze; inietta da sé il proprio CSS.
//   apriPassaporto(opera, { onClose, indice, totale })  // indice: posizione 0-based in OPERE
//   chiudiPassaporto()
// Regola della bozza: nessun valore inventato. Campi null o elencati in opera.daConfermare
// portano il segno "da confermare".

const ID_STILE = 'pp-stile';
const DURATA_CHIUDI = 160;

const CSS = `
.pp-velo{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:24px;
  background:rgba(14,13,13,.55);-webkit-backdrop-filter:blur(6px) saturate(.9);backdrop-filter:blur(6px) saturate(.9);
  font-family:"Bricolage Grotesque",system-ui,sans-serif;color:#0e0d0d;overflow:auto;overscroll-behavior:contain;
  -webkit-font-smoothing:antialiased;animation:pp-velo-in 320ms cubic-bezier(.23,1,.32,1) both}
.pp-velo *,.pp-velo *::before,.pp-velo *::after{box-sizing:border-box}
.pp-velo.pp-esce{animation:pp-velo-out 160ms cubic-bezier(.23,1,.32,1) both}
.pp-doc{position:relative;width:min(460px,100%);margin:auto;background:#fbf7f1;color:#0e0d0d;
  border-radius:6px;overflow:hidden;box-shadow:6px 6px 0 #0e0d0d,0 30px 80px -20px rgba(14,13,13,.5);
  transform-origin:50% 60%;animation:pp-doc-in 320ms cubic-bezier(.23,1,.32,1) both;
  font-size:15px;line-height:1.45;text-align:left}
.pp-esce .pp-doc{animation:pp-doc-out 160ms cubic-bezier(.23,1,.32,1) both}
@keyframes pp-velo-in{from{opacity:0}}
@keyframes pp-velo-out{to{opacity:0}}
@keyframes pp-doc-in{from{opacity:0;transform:scale(.96) translateY(6px)}}
@keyframes pp-doc-out{to{opacity:0;transform:scale(.97)}}

/* copertina */
.pp-cop{display:flex;align-items:center;gap:12px;padding:14px 20px;background:#0e0d0d;color:#faf5f7}
.pp-emb{flex:none;width:34px;height:34px}
.pp-cop-t{flex:1;min-width:0}
.pp-cop-t b{display:block;font-weight:700;font-stretch:80%;font-size:17px;letter-spacing:.14em;text-transform:uppercase;line-height:1.1}
.pp-cop-t span{display:block;font-size:12px;letter-spacing:.08em;color:#c3babe;margin-top:3px}
.pp-cop-n{flex:none;font-size:12px;letter-spacing:.08em;color:#c3babe;text-align:right;line-height:1.2}
.pp-cop-n strong{display:block;color:#ff2e88;font-size:18px;letter-spacing:.02em;font-weight:700;font-variant-numeric:tabular-nums}

/* pagina */
.pp-pag{position:relative;padding:20px 20px 14px;isolation:isolate;
  background:
    repeating-radial-gradient(circle at 115% -10%,transparent 0 9px,rgba(255,46,136,.045) 9px 10px),
    repeating-radial-gradient(circle at -20% 120%,transparent 0 13px,rgba(97,86,91,.04) 13px 14px),
    linear-gradient(#fbf7f1,#f6efe6)}
.pp-id{display:grid;grid-template-columns:128px 1fr;gap:16px;align-items:start}
.pp-foto{position:relative;width:128px;aspect-ratio:4/5;background:#efe6dc;border:1px solid #d9cec3;padding:6px;display:grid;place-items:center}
.pp-foto img{display:block;width:100%;height:100%;object-fit:contain}
.pp-foto.pp-tonda img{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:50%}
.pp-campo{min-width:0}
.pp-et{display:block;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#61565b;line-height:1.3}
.pp-val{display:block;font-size:15px;font-weight:500;overflow-wrap:anywhere}
.pp-titolo{margin:0 0 10px;font-size:25px;line-height:1.08;font-weight:700;font-stretch:85%;letter-spacing:-.01em;overflow-wrap:anywhere}
.pp-id .pp-campo + .pp-campo{margin-top:8px}
.pp-griglia{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:12px 16px;margin-top:18px;padding-top:14px;border-top:1px solid #e2d7cc}
.pp-lungo{grid-column:1/-1}
.pp-stato{display:inline-flex;align-items:center;gap:6px}
.pp-stato::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor}
.pp-stato-disponibile{color:#1b6b3a}
.pp-stato-venduta{color:#b0145a}
.pp-desc{margin:16px 0 0;padding-top:14px;border-top:1px solid #e2d7cc;font-size:15px;line-height:1.5;color:#3c3538}
.pp-desc .pp-et{margin-bottom:4px}
.pp-dc{display:inline-block;margin-left:6px;padding:0 6px;border:1px dashed #d2709c;border-radius:999px;
  font-size:11px;font-weight:500;letter-spacing:.02em;line-height:17px;color:#a0124f;white-space:nowrap;vertical-align:1px;text-transform:none}
.pp-vuoto{color:#61565b;font-weight:400;font-style:italic}
.pp-vuoto .pp-dc{margin-left:0;font-style:normal}

/* timbro */
.pp-timbro{position:absolute;z-index:2;width:118px;height:118px;right:-6px;bottom:-78px;transform:rotate(-14deg);
  color:#ff2e88;opacity:.82;mix-blend-mode:multiply;pointer-events:none}
.pp-timbro svg{display:block;width:100%;height:100%;overflow:visible}

/* zona a lettura ottica */
.pp-mrz{container-type:inline-size;margin:16px -20px 0;padding:10px 20px 8px;background:#f1e8dd;border-top:1px solid #e2d7cc}
.pp-mrz div{font-family:ui-monospace,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace;font-size:min(16px,calc(100cqi / 26.6));
  line-height:1.45;letter-spacing:0;white-space:pre;color:#3c3538;overflow:hidden}
.pp-pnum{display:flex;justify-content:space-between;margin-top:10px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#61565b;font-variant-numeric:tabular-nums}

/* azioni */
.pp-azioni{display:flex;gap:10px;padding:12px 20px 16px;background:#fbf7f1;border-top:1px solid #e2d7cc}
.pp-btn{flex:1;min-height:46px;padding:10px 16px;border-radius:999px;border:1.5px solid #0e0d0d;cursor:pointer;
  font:600 15px/1 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:.02em;
  transition:transform 160ms cubic-bezier(.23,1,.32,1),background-color 160ms,color 160ms;-webkit-tap-highlight-color:transparent}
.pp-btn:active{transform:scale(.97)}
.pp-btn-chiudi{background:#0e0d0d;color:#faf5f7}
.pp-btn-cond{background:transparent;color:#0e0d0d}
@media (hover:hover){.pp-btn-cond:hover{background:#0e0d0d;color:#faf5f7}.pp-btn-chiudi:hover{background:#3c3538;border-color:#3c3538}}
.pp-btn:focus-visible{outline:2px solid #1c7a9e;outline-offset:3px}
.pp-avviso{position:absolute;left:50%;bottom:76px;transform:translate(-50%,6px);opacity:0;padding:8px 14px;border-radius:999px;
  background:#0e0d0d;color:#faf5f7;font-size:13px;white-space:nowrap;pointer-events:none;
  transition:opacity 200ms cubic-bezier(.23,1,.32,1),transform 200ms cubic-bezier(.23,1,.32,1)}
.pp-avviso.pp-vis{opacity:1;transform:translate(-50%,0)}
.pp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

@media (max-width:600px){
  .pp-timbro{bottom:-84px}
  .pp-velo{padding:0;place-items:stretch;background:#fbf7f1;-webkit-backdrop-filter:none;backdrop-filter:none}
  .pp-doc{width:100%;min-height:100%;min-height:100dvh;border-radius:0;box-shadow:none;display:flex;flex-direction:column}
  .pp-pag{flex:1;display:flex;flex-direction:column}
  .pp-mrz{margin-top:auto}
  .pp-desc{margin-bottom:16px}
  .pp-cop{padding-top:max(14px,env(safe-area-inset-top))}
  .pp-azioni{position:sticky;bottom:0;padding-bottom:max(16px,env(safe-area-inset-bottom));box-shadow:0 -8px 20px -12px rgba(14,13,13,.25)}
}
@media (max-width:370px){
  .pp-id{grid-template-columns:104px 1fr;gap:12px}
  .pp-foto{width:104px}
  .pp-timbro{width:100px;height:100px}
}
@media (prefers-reduced-motion:reduce){
  .pp-velo,.pp-doc,.pp-esce,.pp-esce .pp-doc{animation:none!important}
  .pp-btn,.pp-avviso{transition:none}
}
`;

let stato = null; // { velo, onClose, ritorno, tasti, htmlOverflow, timer }
let seq = 0;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const numIt = (n) => Number(n).toLocaleString('it-IT');
const vuoto = (v) => v === null || v === undefined || v === '';
const movimentoRidotto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function iniettaStile() {
  if (document.getElementById(ID_STILE)) return;
  const st = document.createElement('style');
  st.id = ID_STILE;
  st.textContent = CSS;
  document.head.appendChild(st);
}

const DC = '<span class="pp-dc">da confermare</span>';

// valore + segno "da confermare" quando serve
function valore(opera, chiave, html) {
  const incerto = (opera.daConfermare || []).includes(chiave);
  if (vuoto(html)) return `<span class="pp-val pp-vuoto">${DC}</span>`;
  return `<span class="pp-val">${html}${incerto ? DC : ''}</span>`;
}

function campo(et, contenuto, cls = '') {
  return `<div class="pp-campo ${cls}"><span class="pp-et">${et}</span>${contenuto}</div>`;
}

function misureTesto(opera) {
  const m = opera.misure;
  if (!m) return null;
  const prof = vuoto(m.p) ? '' : ` × ${numIt(m.p)}`;
  if (opera.tonda) {
    const d = vuoto(m.l) ? m.a : m.l;
    if (vuoto(d)) return null;
    return `Ø ${numIt(d)} cm${vuoto(m.p) ? '' : `, prof. ${numIt(m.p)} cm`}`;
  }
  if (vuoto(m.l) || vuoto(m.a)) return null;
  return `${numIt(m.l)} × ${numIt(m.a)}${prof} cm`;
}

function luogoHtml(l) {
  if (!l) return null;
  const righe = [l.nome, l.indirizzo, l.citta].filter((x) => !vuoto(x)).map(esc);
  return righe.length ? righe.join('<br>') : null;
}

// --- zona a lettura ottica (formato TD3: 2 righe × 44) ---
function mrzPulisci(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[’']/g, '').replace(/[^A-Z0-9]+/g, '<').replace(/^<+|<+$/g, '');
}
function mrzCifra(s) { // cifra di controllo ICAO 9303 (pesi 7-3-1)
  const p = [7, 3, 1];
  let t = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const v = c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55;
    t += v * p[i % 3];
  }
  return String(t % 10);
}
const mrzRiga = (s) => (s + '<'.repeat(44)).slice(0, 44);
function mrz(opera, n) {
  const cognome = mrzPulisci((opera.autore || '').split(' ').slice(-1)[0]) || 'AUTORE';
  const r1 = mrzRiga(`P<ITA${cognome}<<${mrzPulisci(opera.titolo) || 'OPERA'}`);
  const doc = mrzRiga(`MB${pad2(n)}`).slice(0, 9);
  const anno = vuoto(opera.anno) ? '<<<<' : String(opera.anno).slice(0, 4);
  const m = opera.misure || {};
  const mis = mrzPulisci([m.l, m.a, m.p].filter((x) => !vuoto(x)).join('X') + (opera.tonda ? '<TONDA' : ''));
  const corpo = `${doc}${mrzCifra(doc)}ITA${anno}${mrzCifra(anno)}<${mis}`;
  const r2 = mrzRiga(corpo).slice(0, 43);
  return [r1, r2 + mrzCifra(r2)];
}

// --- timbro: testo su cerchio ---
function timbroSvg(opera, uid) {
  const l = opera.luogo || {};
  const giro = [l.nome, l.citta].filter((x) => !vuoto(x)).join(' · ') || 'Marco Bomben';
  const testo = `${giro.toUpperCase()} · `;
  const anno = vuoto(opera.anno) ? null : String(opera.anno);
  return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
    <defs><path id="${uid}" d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0"/></defs>
    <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="52.5" fill="none" stroke="currentColor" stroke-width=".8"/>
    <circle cx="60" cy="60" r="34" fill="none" stroke="currentColor" stroke-width=".9"/>
    <text font-family="Bricolage Grotesque,system-ui,sans-serif" font-size="9.2" font-weight="700" letter-spacing="1.4" fill="currentColor">
      <textPath href="#${uid}" textLength="272" lengthAdjust="spacing">${esc(testo)}</textPath></text>
    <text x="60" y="${anno ? 58 : 66}" text-anchor="middle" font-family="Bricolage Grotesque,system-ui,sans-serif" font-size="${anno ? 13 : 20}" font-weight="800" letter-spacing="1" fill="currentColor">MB</text>
    ${anno ? `<line x1="40" y1="63" x2="80" y2="63" stroke="currentColor" stroke-width=".8"/>
    <text x="60" y="77" text-anchor="middle" font-family="Bricolage Grotesque,system-ui,sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="currentColor">${esc(anno)}</text>` : ''}
  </svg>`;
}

function emblemaSvg() {
  return `<svg class="pp-emb" viewBox="0 0 34 34" aria-hidden="true" focusable="false">
    <circle cx="17" cy="17" r="15.5" fill="none" stroke="#ff2e88" stroke-width="1.5"/>
    <circle cx="17" cy="17" r="12" fill="none" stroke="#ff2e88" stroke-width=".6" stroke-dasharray="1.2 1.6"/>
    <text x="17" y="21" text-anchor="middle" font-family="Bricolage Grotesque,system-ui,sans-serif" font-size="11" font-weight="800" fill="#ff2e88">MB</text>
  </svg>`;
}

function costruisci(opera, n, tot, ids) {
  const nCat = `${pad2(n)}${tot ? ` / ${pad2(tot)}` : ''}`;
  const titolo = vuoto(opera.titolo) ? null : esc(opera.titolo);
  const incertoTitolo = (opera.daConfermare || []).includes('titolo');
  const stato = vuoto(opera.stato) ? null
    : `<span class="pp-stato pp-stato-${esc(String(opera.stato).toLowerCase())}">${esc(opera.stato)}</span>`;
  const [m1, m2] = mrz(opera, n);
  const img = opera.img
    ? `<img src="${esc(opera.img)}" alt="${esc(opera.titolo || 'Opera')}, miniatura"${opera.imgW ? ` width="${+opera.imgW}" height="${+opera.imgH}"` : ''} decoding="async">`
    : `<span class="pp-vuoto">${DC}</span>`;

  return `
  <div class="pp-doc" role="dialog" aria-modal="true" aria-labelledby="${ids.titolo}" aria-describedby="${ids.desc}">
    <header class="pp-cop">
      ${emblemaSvg()}
      <div class="pp-cop-t"><b>Passaporto dell’opera</b><span>Marco Bomben · mbomben.com</span></div>
      <div class="pp-cop-n">N. catalogo<strong>${nCat}</strong></div>
    </header>
    <div class="pp-pag">
      <div class="pp-id">
        <div class="pp-foto${opera.tonda ? ' pp-tonda' : ''}">${img}</div>
        <div>
          <span class="pp-et">Titolo</span>
          <h2 class="pp-titolo" id="${ids.titolo}">${titolo ?? 'Senza titolo'}${!titolo || incertoTitolo ? DC : ''}</h2>
          ${campo('Autore', valore(opera, 'autore', vuoto(opera.autore) ? null : esc(opera.autore)))}
          ${campo('Data', valore(opera, 'anno', vuoto(opera.anno) ? null : esc(opera.anno)))}
        </div>
      </div>
      <div class="pp-griglia">
        <div class="pp-timbro">${timbroSvg(opera, ids.giro)}</div>
        ${campo('Tecnica e materiali', valore(opera, 'tecnica', vuoto(opera.tecnica) ? null : esc(opera.tecnica)), 'pp-lungo')}
        ${campo('Misure', valore(opera, 'misure', misureTesto(opera)))}
        ${campo('Stato', valore(opera, 'stato', stato))}
        ${campo('Luogo', valore(opera, 'luogo', luogoHtml(opera.luogo)), 'pp-lungo')}
      </div>
      <div class="pp-desc" id="${ids.desc}">
        <span class="pp-et">Descrizione</span>
        ${vuoto(opera.descrizione) ? `<span class="pp-vuoto">${DC}</span>` : `${esc(opera.descrizione)}${(opera.daConfermare || []).includes('descrizione') ? DC : ''}`}
      </div>
      <div class="pp-mrz" aria-hidden="true"><div>${esc(m1)}</div><div>${esc(m2)}</div></div>
      <div class="pp-pnum"><span>Bozza</span><span>Pagina ${pad2(n)}${tot ? ` di ${pad2(tot)}` : ''}</span></div>
    </div>
    <div class="pp-azioni">
      <button type="button" class="pp-btn pp-btn-cond">Condividi</button>
      <button type="button" class="pp-btn pp-btn-chiudi">Chiudi</button>
    </div>
    <div class="pp-avviso" role="status" aria-live="polite"></div>
  </div>`;
}

function focusabili(root) {
  return [...root.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.offsetParent !== null);
}

function avvisa(velo, testo) {
  const a = velo.querySelector('.pp-avviso');
  a.textContent = testo;
  a.classList.add('pp-vis');
  clearTimeout(a._t);
  a._t = setTimeout(() => a.classList.remove('pp-vis'), 2000);
}

async function copia(testo) {
  try {
    await navigator.clipboard.writeText(testo);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = testo;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    t.remove();
    return ok;
  }
}

async function condividi(opera, velo) {
  const url = location.href;
  const dati = { title: `${opera.titolo || 'Opera'} · Marco Bomben`, text: `${opera.titolo || 'Opera'} di ${opera.autore || 'Marco Bomben'}`, url };
  if (navigator.share) {
    try { await navigator.share(dati); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  avvisa(velo, (await copia(url)) ? 'Link copiato negli appunti' : 'Copia non riuscita: ' + url);
}

export function apriPassaporto(opera, { onClose, indice = 0, totale } = {}) {
  if (!opera) return;
  if (stato) rimuovi(true);
  iniettaStile();

  const uid = `pp${++seq}`;
  const ids = { titolo: `${uid}-t`, desc: `${uid}-d`, giro: `${uid}-g` };
  const n = (Number.isFinite(+indice) ? +indice : 0) + 1;

  const velo = document.createElement('div');
  velo.className = 'pp-velo';
  velo.innerHTML = costruisci(opera, n, totale, ids);
  const doc = velo.querySelector('.pp-doc');

  const ritorno = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const htmlOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  velo.addEventListener('click', (e) => { if (!doc.contains(e.target)) chiudiPassaporto(); });
  velo.querySelector('.pp-btn-chiudi').addEventListener('click', () => chiudiPassaporto());
  velo.querySelector('.pp-btn-cond').addEventListener('click', () => condividi(opera, velo));

  const tasti = (e) => {
    if (!stato || stato.velo !== velo) return;
    if (e.key === 'Escape') { e.preventDefault(); chiudiPassaporto(); return; }
    if (e.key !== 'Tab') return;
    const f = focusabili(doc);
    if (!f.length) { e.preventDefault(); return; }
    const primo = f[0], ultimo = f[f.length - 1];
    if (!doc.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? ultimo : primo).focus(); }
    else if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus(); }
  };
  document.addEventListener('keydown', tasti, true);

  document.body.appendChild(velo);
  stato = { velo, onClose, ritorno, tasti, htmlOverflow, timer: 0 };
  velo.querySelector('.pp-btn-chiudi').focus({ preventScroll: true });
}

function rimuovi(subito) {
  const s = stato;
  if (!s) return;
  stato = null;
  document.removeEventListener('keydown', s.tasti, true);
  document.documentElement.style.overflow = s.htmlOverflow;
  const via = () => s.velo.remove();
  if (subito || movimentoRidotto()) via();
  else {
    s.velo.classList.add('pp-esce');
    s.velo.style.pointerEvents = 'none';
    setTimeout(via, DURATA_CHIUDI);
  }
  if (s.ritorno && s.ritorno.isConnected) s.ritorno.focus({ preventScroll: true });
  if (typeof s.onClose === 'function') s.onClose();
}

export function chiudiPassaporto() {
  rimuovi(false);
}

