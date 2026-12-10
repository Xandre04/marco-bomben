# Quaderno del progetto

Questo file è la memoria del sito: dice cosa c'è già, così una proposta nuova parte da qui e non rifà una cosa esistente.

**Prima di proporre una funzione, controlla questo elenco e cerca nel codice** (`grep` su `index.html`, `giochi.html`, `js/`). Se esiste già qualcosa di simile, dillo e proponi di migliorarlo invece di rifarlo.

**Quando aggiungi o togli una funzione, aggiorna questo file nella stessa pull request.**

## Cos'è

Sito di Marco Bomben, pittore (Pordenone, 1990), per la mostra "Sensazioni senza contorni" alla Banca Mediolanum di Azzano Decimo. Online su https://xandre04.github.io/marco-bomben/ (GitHub Pages dal ramo `main`).

Sito statico, niente build e niente server: `index.html`, `giochi.html`, `404.html`, CSS e JS dentro le pagine, librerie copiate in `js/`. Tutto in italiano, testi semplici e diretti.

## Regole di stile già decise

- **Palette a rapporto aureo** partendo dal rosa di Marco `#ff2e88`: accento `#1c7a9e` (angolo aureo), grigi e fondi in `:root`. Si ricalcola con `strumenti/palette-aurea.py`, e i valori vanno copiati in `index.html`, `giochi.html` e `404.html`.
- **Accento preso dal quadro**: ogni opera presta il suo colore (`--acc`) a menu, barra di avanzamento, barra delle tele, guida e pulsante "Tutte le opere" mentre la guardi.
- **Font** Bricolage Grotesque ospitato in `fonts/`, nessuna richiesta a Google.
- **Meno "fatto con l'AI"**: titoli senza parola colorata, niente etichette tutte maiuscole, movimento senza rimbalzi.
- Ombra dura `--hard`, bordi neri da 2px, pillole arrotondate. Icone Lucide da uno sprite SVG in cima al body.
- Movimento secondo le linee guida di Emil Kowalski (curva `--ease`), tutto spento con `prefers-reduced-motion`.
- Nel repo ci sono già skill di design in `.claude/skills/`: Impeccable, Taste e le skill di animazione di Emil Kowalski.

## Cosa c'è già nella home (`index.html`)

In ordine di pagina:

1. **Apertura**: il nome "Marco Bomben" dipinto con le tele dentro le lettere, con gocce che colano (colore vero della lettera nel punto di attacco). Caricamento con percentuale, poi il rosa si ritira colando. Il nome si ritira nel logo della barra.
2. **Soglia**: si entra al buio, le parole si accendono.
3. **Opere**: le sette tele una per schermo. Prima il dettaglio a tutto schermo, poi un passo indietro e la tela intera. La tela si inclina col mouse o col giroscopio del telefono e la luce scorre sulla vernice. Si posa da sola su dettaglio o intera quando smetti di scorrere. Frecce da tastiera, link diretto `#opera-3`, barra di avanzamento in alto, barra laterale delle sette tele. Pallino "disponibile" che respira, link "Chiedi di quest'opera" verso Instagram.
4. **Pausa tra le opere**: un invito alla pagina Giochi con un puzzle.
5. **Modalità mostra**: le tele scorrono da sole; qualsiasi gesto la ferma.
6. **La parete**: tutte le tele, i dettagli, le foto della serata e i video su un muro che si trascina all'infinito e si piega come gomma se corri. Filtri per tipo (tele, dettagli, foto, video) e **per colore** con le gocce (colori in `const COL=`, rifatti con `strumenti/colori.py --scrivi`). Zoom + e −.
7. **Indice "Tutte e sette"**: anteprima che segue il mouse, apre la parete.
8. **Marco**: ritratto che si inclina col mouse, foto della serata trascinabili, striscione che scorre con lo scroll, contatore "400+".
9. **Com'è fatta una tela**: vista esplosa di Opera I che si smonta a strati con lo scroll (`strumenti/genera-esploso.py`).
10. **Il personaggio "Esce dalla tela"**: mascotte 3D (three.js, `js/mascotte.js`, `js/mascotte.glb`) caricata solo vicino alla sezione, con le tre tele da cui nasce. Modello in Blender nei file di progetto.
11. **Contatti "Porta a casa un'opera"**: Instagram ed email di Marco, schizzi di vernice al clic.
12. **Footer**: nome grande, privacy che si apre, "Torna su".

Su tutta la pagina:

- **Visore** (PhotoSwipe): tutte le immagini in fila, pizzico, doppio tocco, rotella, swipe, alone colorato dell'opera. I video a tutto schermo arrivano in HD da `vid/hd`, tranne con il risparmio dati.
- **Vedi sul tuo muro** (realtà aumentata) dal visore: Quick Look su iPhone (`ar/*.usdz`), Scene Viewer su Android (`ar/*.glb`), sul computer una stanza in scala con divano e QR. Modelli da `strumenti/genera-ar.py`.
- **Cartolina dall'opera** dal visore: cartolina, sfondo per il telefono o post, sempre con la firma di Marco e il ©. Si scarica o si condivide, tutto nel browser.
- **La guida** (`js/guida.js`): il personaggio accompagna la visita da un angolo, guarda dove scorri, dice due parole all'inizio di ogni sezione, dà consigli se lo tocchi, si manda via trascinandolo verso il bordo (ricordato nel browser).
- **Menu sul telefono** in un `dialog` nativo con tutte le sezioni.
- Caricamento leggero: tele dalla terza in poi solo quando ti avvicini, video che partono solo quando li vedi, three.js solo vicino alla sezione.
- Accessibilità: focus visibile su tutti i pulsanti, bersagli grandi, contrasto controllato.

## Pagina Giochi (`giochi.html`, `js/giochi.js`)

Tre giochi con le tele, record salvati solo nel browser:

- **Puzzle "Rimetti insieme"**: pezzi con la forma vera, solo tele ritagliate sul bordo, pulsante "sbircia".
- **Di che tela è?**: dieci dettagli da vicinissimo, solo le sette tele fotografate dritte e intere.
- **Dipingi e lascia colare**: disegni e il colore cola dove si accumula.

## Altro

- `404.html` nello stile del sito.
- `README.md` spiega come rifare modelli AR e colori della parete.
- Le immagini delle opere sono usate con il permesso dell'artista.

## Idee già valutate

- Reel "palette a rapporto aureo": fatto (vedi sopra).
- Reel "design a 3 colori": fatto con l'accento preso dal quadro.
- Reel su gstack, pstack e skill di mattpocock per Claude Code: non installati, per un sito statico sono quasi tutti doppioni degli strumenti già disponibili. Del reel si è tenuta solo l'idea del quaderno, cioè questo file.
