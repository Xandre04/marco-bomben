// Dati delle opere per la galleria immersiva (galleria/index.html). Forma: galleria/CONTRATTO.md, sezione 1.
//
// Da dove vengono:
// - le prime 7 (le tele principali) da `const works` in index.html (titolo, tecnica, misure `cm`, descrizione),
//   incrociate con i post Instagram di Marco (strumenti/instagram-opere.json e la cartella condivisa
//   instagram-opere/opere.json): anno 2026 e "Disponibile" solo dove la didascalia lo scrive; profondità dei telai dai post.
// - le altre 5 da `const extra` in index.html (opere dal profilo Instagram): misure e didascalia dei post,
//   immagine principale img/g/<id>.jpg. Le didascalie Instagram scrivono "100x90" senza dire qual è la larghezza:
//   l (larghezza) e a (altezza) sono decise guardando le proporzioni della foto e segnate in daConfermare.
// - luoghi: mostra attuale "Esposizione dell’artista", Via Mazzini 64 (ex Feltrinelli), Pordenone (dal 20/12/2026);
//   precedente "Sensazioni senza contorni", Banca Mediolanum, Azzano Decimo (da ottobre 2026).
//   Opera V, VI, VII e Homework sono riconoscibili nelle foto della mostra di Azzano (img/g/0005-*.jpg);
//   Cornicette disobbedienti ha la pagina del QR "In mostra" (mostra/cornicette-disobbedienti-*): luoghi dedotti, da confermare.
// - Descrizioni: quelle del sito per le 7 principali; per le extra la frase dell'artista nel post o una riga descrittiva breve.
//
// Regola: niente di inventato. Dato ignoto = null; dato dedotto (es. anno preso dalla data del post) = valore
// + nome del campo in daConfermare, che la UI segna. imgW/imgH sono le dimensioni reali dei file.
// Per aggiornare: correggi qui i valori quando Marco li conferma e togli il campo da daConfermare;
// se cambi un'immagine, rileggi le dimensioni (python3 -c "from PIL import Image;print(Image.open('img/...').size)").
// Se cambi misure delle 7 tele, tienile uguali a `cm` in index.html e a TELE in strumenti/genera-ar.py.

export const OPERE = [
  {
    "id": "opera-i",
    "titolo": "Opera I",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": "Vernice spray su tela",
    "misure": {
      "l": 80,
      "a": 60,
      "p": null
    },
    "tonda": false,
    "img": "../img/opera1-grande.jpg",
    "imgW": 1027,
    "imgH": 777,
    "luogo": null,
    "stato": "Disponibile",
    "descrizione": "Forme nere che si annodano su un fondo azzurro, attraversate da colature rosa e graffi.",
    "daConfermare": [
      "luogo",
      "stato"
    ]
  },
  {
    "id": "homework",
    "titolo": "Homework",
    "autore": "Marco Bomben",
    "anno": null,
    "tecnica": "Acrilico su tela, dittico",
    "misure": {
      "l": 100,
      "a": 100,
      "p": 3.5
    },
    "tonda": false,
    "img": "../img/opera2-grande.jpg",
    "imgW": 1005,
    "imgH": 965,
    "luogo": {
      "nome": "Sensazioni senza contorni, Banca Mediolanum",
      "indirizzo": null,
      "citta": "Azzano Decimo"
    },
    "stato": "Disponibile",
    "descrizione": "Due fasce di schizzi corrono da un bordo all’altro e lasciano al centro una linea di bianco.",
    "daConfermare": [
      "anno",
      "misure",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "opera-iii",
    "titolo": "Opera III",
    "autore": "Marco Bomben",
    "anno": null,
    "tecnica": "Acrilico e spray su tela, dittico",
    "misure": {
      "l": 140,
      "a": 70,
      "p": 4.5
    },
    "tonda": false,
    "img": "../img/opera3-grande.jpg",
    "imgW": 1029,
    "imgH": 522,
    "luogo": null,
    "stato": null,
    "descrizione": "Sfere lucide che sembrano gonfiarsi verso chi guarda, chiuse da un contorno nero deciso.",
    "daConfermare": [
      "anno",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "cornicette-disobbedienti",
    "titolo": "Cornicette disobbedienti",
    "autore": "Marco Bomben",
    "anno": null,
    "tecnica": "Indelebile e colore su tela tonda",
    "misure": {
      "l": 80,
      "a": 80,
      "p": null
    },
    "tonda": true,
    "img": "../img/opera4-grande.webp",
    "imgW": 1589,
    "imgH": 1589,
    "luogo": {
      "nome": "Esposizione dell’artista",
      "indirizzo": "Via Mazzini 64 (ex Feltrinelli)",
      "citta": "Pordenone"
    },
    "stato": null,
    "descrizione": "Linee nere sottili legano quadrati, cerchi e triangoli. Un omaggio alla geometria del Novecento.",
    "daConfermare": [
      "anno",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "opera-v",
    "titolo": "Opera V",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": "Spray su tela",
    "misure": {
      "l": 90,
      "a": 90,
      "p": null
    },
    "tonda": false,
    "img": "../img/opera5-grande.jpg",
    "imgW": 998,
    "imgH": 1009,
    "luogo": {
      "nome": "Sensazioni senza contorni, Banca Mediolanum",
      "indirizzo": null,
      "citta": "Azzano Decimo"
    },
    "stato": "Disponibile",
    "descrizione": "Il verde acido al centro spinge tutte le altre forme verso i bordi.",
    "daConfermare": [
      "luogo",
      "stato"
    ]
  },
  {
    "id": "opera-vi",
    "titolo": "Opera VI",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": "Spray su tela",
    "misure": {
      "l": 90,
      "a": 90,
      "p": null
    },
    "tonda": false,
    "img": "../img/opera6-grande.jpg",
    "imgW": 1080,
    "imgH": 1080,
    "luogo": {
      "nome": "Sensazioni senza contorni, Banca Mediolanum",
      "indirizzo": null,
      "citta": "Azzano Decimo"
    },
    "stato": "Disponibile",
    "descrizione": "Magenta, viola e blu: le forme si toccano senza confondersi.",
    "daConfermare": [
      "luogo",
      "stato"
    ]
  },
  {
    "id": "opera-vii",
    "titolo": "Opera VII",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": "Spray su tela",
    "misure": {
      "l": 90,
      "a": 90,
      "p": null
    },
    "tonda": false,
    "img": "../img/opera7-grande.jpg",
    "imgW": 824,
    "imgH": 824,
    "luogo": {
      "nome": "Sensazioni senza contorni, Banca Mediolanum",
      "indirizzo": null,
      "citta": "Azzano Decimo"
    },
    "stato": "Disponibile",
    "descrizione": "Rosso, arancio e argento, così lucidi che sembra di poterli toccare.",
    "daConfermare": [
      "luogo",
      "stato"
    ]
  },
  {
    "id": "vertical-noise",
    "titolo": "Vertical Noise",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": null,
    "misure": {
      "l": 80,
      "a": 80,
      "p": 4.5
    },
    "tonda": false,
    "img": "../img/g/0018-01b.jpg",
    "imgW": 769,
    "imgH": 776,
    "luogo": null,
    "stato": null,
    "descrizione": "Colature verticali di magenta, giallo e azzurro che coprono la tela come un rumore di fondo.",
    "daConfermare": [
      "anno",
      "tecnica",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "colore-armato",
    "titolo": "Colore armato",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": null,
    "misure": {
      "l": 90,
      "a": 100,
      "p": null
    },
    "tonda": false,
    "img": "../img/g/0032-01.jpg",
    "imgW": 1440,
    "imgH": 1595,
    "luogo": null,
    "stato": null,
    "descrizione": "Segni da graffito neri, magenta e acquamarina che si incastrano e colano.",
    "daConfermare": [
      "anno",
      "tecnica",
      "misure",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "senza-titolo-ai-bordi",
    "titolo": "Senza titolo",
    "autore": "Marco Bomben",
    "anno": "2026",
    "tecnica": "Spray",
    "misure": {
      "l": 80,
      "a": 100,
      "p": 4
    },
    "tonda": false,
    "img": "../img/g/0019-01b.jpg",
    "imgW": 493,
    "imgH": 620,
    "luogo": null,
    "stato": null,
    "descrizione": "Il resto accade ai bordi: ciò che resta dentro non ha ancora un nome.",
    "daConfermare": [
      "anno",
      "tecnica",
      "misure",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "doh-nuts",
    "titolo": "D’OH!NUTS",
    "autore": "Marco Bomben",
    "anno": "2025",
    "tecnica": "Evidenziatore su tela",
    "misure": {
      "l": 70,
      "a": 70,
      "p": null
    },
    "tonda": false,
    "img": "../img/g/0039-01.jpg",
    "imgW": 1440,
    "imgH": 1456,
    "luogo": null,
    "stato": null,
    "descrizione": "Linee nere continue su campiture pastello, con una ciambella rosa in un angolo.",
    "daConfermare": [
      "anno",
      "luogo",
      "stato"
    ]
  },
  {
    "id": "mercato-ittico",
    "titolo": "Mercato ittico",
    "autore": "Marco Bomben",
    "anno": "2023",
    "tecnica": "Acrilico e olio su tela",
    "misure": {
      "l": 80,
      "a": 80,
      "p": 2
    },
    "tonda": false,
    "img": "../img/g/0091-01.jpg",
    "imgW": 1440,
    "imgH": 1454,
    "luogo": null,
    "stato": null,
    "descrizione": "Forme geometriche nere e blu su un fondo azzurro chiaro.",
    "daConfermare": [
      "anno",
      "luogo",
      "stato"
    ]
  }
];
