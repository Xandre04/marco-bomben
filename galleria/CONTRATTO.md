# Galleria immersiva: contratto tra i moduli (bozza)

Pagina: `galleria/index.html` (sito statico, nessun build, ES modules nativi, niente CDN).
Repo: /home/user/marco-bomben. Si serve dalla radice del repo: `python3 -m http.server 8000` → http://localhost:8000/galleria/
Percorsi alle immagini: relativi alla pagina, es. `../img/opera5-grande.jpg`.
Lingua dell'interfaccia: italiano. Font: "Bricolage Grotesque" da `../fonts/bricolage-latin.woff2` (variabile, peso 200–800, stretch 75–100%).
Palette del sito: rosa `#ff2e88`, inchiostro `#0e0d0d`, muro chiaro `#faf5f7`, grigi `#9e8b93 #61565b #3c3538`.
Rispetta `prefers-reduced-motion` (movimenti ridotti / fermi). Funziona su telefono (touch, 360px) e computer.

Idea: entri a vedere ogni quadro e lo vedi appeso al muro di una galleria, a misura reale, con luce dall'alto e visitatori (silhouette viste di spalle) davanti e attorno, altri che passano. Come essere dentro a un'esposizione. Accanto al quadro c'è la didascalia; toccandola si apre il "passaporto dell'opera" (titolo, autore, data, tecnica/materiali, misure, luogo, stato, descrizione).

## 1. `galleria/opere.js` (dati)
```js
export const OPERE = [ {
  id: 'opera-v',               // slug
  titolo: 'Opera V',
  autore: 'Marco Bomben',
  anno: '2026' | null,          // null = da confermare, MAI inventare
  tecnica: 'Spray su tela',     // materiali
  misure: { l: 90, a: 90, p: null }, // cm: larghezza, altezza, profondità (null se ignota)
  tonda: false,                 // tela tonda
  img: '../img/opera5-grande.jpg', imgW: 998, imgH: 1009,
  luogo: { nome: 'Esposizione dell’artista', indirizzo: 'Via Mazzini 64 (ex Feltrinelli)', citta: 'Pordenone' } | null,
  stato: 'Disponibile' | 'Venduta' | null,
  descrizione: '…',
  daConfermare: ['anno', 'luogo']  // campi non certi, la UI li segna
} ]
```

## 2. `galleria/persone.js` (visitatori)
```js
export function creaPersona({ seed, tipo, altezzaCm, dir }) // tipo: 'fermo' | 'cammina'; dir: 1 | -1 (verso di marcia)
// ritorna { el, larghezzaCm, altezzaCm, update(t, dt) }
// el: <svg> con viewBox in centimetri: larghezza = larghezzaCm, altezza = altezzaCm,
//     piedi in basso al centro. La sala lo posiziona con position:absolute + transform
//     (left/top/width/height li gestisce la sala); la persona NON si sposta da sola nello spazio,
//     anima solo il proprio corpo (respiro, peso che cambia, testa che si inclina, passo).
export function colorePersone(css) // opzionale: imposta il colore delle silhouette
```

## 3. `galleria/passaporto.js` (scheda dell'opera)
```js
export function apriPassaporto(opera, { onClose, indice, totale }) // opera = un elemento di OPERE
export function chiudiPassaporto()
// inietta da sé il proprio CSS; è un dialog accessibile (focus, Esc, aria-modal); su telefono a tutto schermo.
```

## 4. `galleria/sala.js` + `galleria/index.html` (scena)
`index.html` carica `sala.js` come module. `sala.js` importa i tre moduli sopra e costruisce la sala in prospettiva.
