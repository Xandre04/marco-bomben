# Marco Bomben

Sito di Marco Bomben, pittore (Pordenone, 1990). Mostra "Sensazioni senza contorni", Banca Mediolanum, Azzano Decimo.

Sito statico: apri `index.html`. Immagini delle opere usate con il permesso dell'artista.

Realtà aumentata ("Vedi sul tuo muro" nel visore): i modelli in `ar/` si rifanno con `python3 strumenti/genera-ar.py` (serve `pip install usd-core pillow`). Le misure delle tele stanno nello script e in `cm` dentro `index.html`.

Filtro per colore nella parete (le gocce sopra i comandi): i colori dominanti di ogni immagine stanno nella riga `const COL=` di `index.html`. Se aggiungi o cambi immagini, rifalli con `python3 strumenti/colori.py --scrivi` (serve `pip install numpy pillow`).
