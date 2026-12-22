# Marco Bomben

Sito di Marco Bomben, pittore (Pordenone, 1990). In mostra a Pordenone, Via Mazzini 64 (ex Feltrinelli): inaugurazione domenica 20 dicembre 2026, 15:30–17:00, con Nordest Entertainment e Nuova Colori Danilo. Mostra precedente: "Sensazioni senza contorni", Banca Mediolanum, Azzano Decimo, da ottobre 2026.

Sito statico: apri `index.html`. Immagini delle opere usate con il permesso dell'artista.

Realtà aumentata ("Vedi sul tuo muro" nel visore): i modelli in `ar/` si rifanno con `python3 strumenti/genera-ar.py` (serve `pip install usd-core pillow`). Le misure delle tele stanno nello script e in `cm` dentro `index.html`.

Filtro per colore nella parete (le gocce sopra i comandi): i colori dominanti di ogni immagine stanno nella riga `const COL=` di `index.html`. Se aggiungi o cambi immagini, rifalli con `python3 strumenti/colori.py --scrivi` (serve `pip install numpy pillow`).

Pagine da condividere (`opere/<titolo>/`): ogni tela ha la sua pagina con l'anteprima per WhatsApp e Instagram (`img/og/`), che porta subito alla tela nel sito; il pulsante "Condividi" usa questi link. Con `sitemap.xml` e `robots.txt` si rifanno con `python3 strumenti/genera-condivisione.py` (serve `pip install pillow fonttools brotli`) se cambi titoli, misure o immagini delle sette tele.

Le mie preferite: il cuore su ogni opera salva il titolo solo nel browser di chi visita (`localStorage`, chiave `mb-preferite`); in Contatti compare la lista con "Manda la lista a Marco", un'email già scritta.
