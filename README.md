# Planning Model · Flussi di produzione

Strumento per mappare, simulare e pianificare processi (oggi: flussi produttivi) con un modello a oggetti:
ingressi, fasi, smistamenti, uscite, team, costi, scenari e ottimizzazione degli FTE.

Il risultato finale è **un solo file HTML autonomo** (`dist/Flussi di produzione.html`), che funziona anche
offline e fuori da Claude. Il codice sta in file separati in `src/` e lo script di build li ricompone.

## Come si lavora

```
node build.js            # genera dist/index.html e dist/Flussi di produzione.html (identici)
node test/run.js         # build + test del motore (pochi secondi, solo Node 18+)
node test/run.js --browser   # in più i test nel browser (serve Playwright e Chrome)
```

Nessuna dipendenza da installare per build e test del motore. Il file da usare è sempre quello generato:
**non si modifica `dist/` a mano**.

## Struttura

```
src/
  template.html        scheletro della pagina (segnaposto {{STYLES}} {{BODY}} {{CORE}} {{MAIN}})
  styles.css           stile
  body.html            markup dell'app (intestazione, tela, pannelli)
  manifest.json        ordine dei file di core/ e app/
  core/                DATI e MOTORE: nessun accesso a pagina, DOM o salvataggio; si testa da solo
    schema.js          versione dello schema e migrazioni (la parte che protegge i dati)
    nodetypes.js       catalogo dei tipi di nodo (nome, colore, icona, valori iniziali) sopra i 4 comportamenti del motore
    calendar.js        mesi, giorni lavorativi, festività
    model.js           oggetti (nodi, fasi…), normModel, modelli di esempio
    graph.js           analisi del grafo e disposizione automatica
    simulation.js      simulazione mese per mese (capacità, backlog, lead time, FTE)
    support.js         figure di supporto dimensionate a rapporto (es. 1 TL ogni 15 Operator)
    costs.js           serie temporali (valore base + eccezioni per mese) e costi
    scenarios.js       scenari: versione salvata, modifiche non salvate, ripristino
    optimizer.js       stato delle fasi, obiettivi/vincoli e ricerca dell'ottimizzazione FTE
    exports.txt        elenco di ciò che il core mette a disposizione dell'interfaccia
  app/                 INTERFACCIA e SALVATAGGIO, nell'ordine di manifest.json
    bootstrap.js util.js checks.js state.js mutations.js
    render.js canvas.js inspector.js panes.js        disegno di tela, pannello, schede
    optimizer-ui.js teams-fte.js node-ops.js        finestra Ottimizza FTE, team, operazioni sui nodi
    animation.js interaction.js events.js modal.js
    files-html.js files-json-csv.js                 esporta/importa (HTML, JSON, CSV)
    desktop-folder.js                               cartella dell'app desktop di Claude
    browser-folder.js                               cartella locale con Chrome/Edge (File System Access)
    artifact-db.js                                  archivio dell'artifact di Claude
    boot.js                                         avvio
test/
  unit/                golden (stessi risultati del motore originale), schema, costi, scenari, ottimizzatore, team per id, tipi di nodo
  browser/             prove nel browser: schede, costi, scenari, ottimizzatore, cartella
  fixtures/            modelli di prova e risultati di riferimento (golden.json, dal motore della prima bozza)
tools/make-golden.js   rigenera i risultati di riferimento dalla bozza originale (di solito non serve)
dist/                  file generati
```

Il core è un unico ambito: i file di `src/core/` vengono concatenati in ordine (`manifest.json`) dentro `PMCore`,
quindi una funzione di un file si può usare negli altri. Ciò che serve all'interfaccia va aggiunto a
`src/core/exports.txt`: il build lo rende disponibile come variabile con lo stesso nome nei file di `app/`
e segnala se un nome è dichiarato due volte.

## Regola d'oro: i dati non si rompono

Ogni modello salvato porta `schemaVersion`. Quando cambia la struttura dei dati:

1. alza `SCHEMA_VERSION` in `core/schema.js`;
2. aggiungi in `MIGRATIONS` la funzione che porta i dati dalla versione precedente a quella nuova
   (le migrazioni non si cancellano mai: un file vecchio deve sempre aprirsi);
3. dai un valore predefinito al nuovo campo in `newNode`/`normModel` (`core/model.js`);
4. `normModel` conserva i campi e i tipi di nodo che non conosce, così una versione più vecchia non cancella dati nuovi.

Schema 6: le fasi puntano al team per `teamId` (il nome resta, e si rinomina senza rompere i collegamenti). Schema 7: ogni modello ha `nodeTypes` (i 7 tipi standard non si possono eliminare) e ogni nodo ha `typeId`; i modelli vecchi si aprono senza cambiare aspetto né risultati.
Schema 14: un team può essere una figura di supporto (`kind:'support'`): nessuna produttività, nessuna fase, persone = riferimento (`supportOf`) ÷ `ratio`, con arrotondamento (`round`) e minimo (`minFte`).
Per aggiungere un comportamento nuovo (es. magazzino, attesa) si estende `NODE_TYPES` e il motore; i tipi dell'utente nascono già sopra quel catalogo.

Il formato dei file è invariato: backup e scenari sono JSON `{formato:'flussi-produzione', versione:1, schemaVersion, models:[…]}`.
I modelli di prova in `test/fixtures` e il confronto con `golden.json` garantiscono che il motore dia gli stessi numeri di sempre.

## Come aggiungere funzionalità

**Un nuovo parametro su una fase** (es. un campo costo): campo e valore predefinito in `core/model.js`, eventuale
effetto in `core/simulation.js` o `core/costs.js`, migrazione in `core/schema.js`, campo nel pannello in `app/inspector.js`
e la riga che lo scrive in `app/mutations.js` (`setByKey`). Test in `test/unit`.

**Un nuovo indicatore o metrica**: calcolo nel core (di solito `simulation.js` o `costs.js`), visualizzazione in
`app/render.js` (KPI) o `app/panes.js` (tabelle e grafici), colonna nel CSV in `app/files-json-csv.js`.

**Un nuovo obiettivo dell'ottimizzazione**: voce in `OPT_OBJECTIVES`, valore calcolato in `optAll` e peso in
`optScore` (`core/optimizer.js`); compare da solo nella finestra di `app/optimizer-ui.js`. Un nuovo vincolo:
campo in `normOpt`, effetto in `optScore` o in `optStart`, casella in `optModal`.

**Un nuovo modo di salvare**: un file in `app/`, aggiunto a `manifest.json`; deve passare da `saveDraft()`
(in `app/artifact-db.js`) per essere avvisato a ogni modifica.

**Un nuovo file del core**: crealo in `src/core/`, aggiungilo a `manifest.json` (`core`) e metti in `exports.txt` i nomi che servono fuori.

## Limiti noti e prossimi passi

- I tipi di nodo (ingresso, fase, smistamento, uscita) sono ancora scritti nel codice in più punti: il passo
  previsto è un catalogo di tipi che dichiari parametri e comportamento, per aggiungere nuovi tipi senza toccare il motore.
- I team sono collegati alle fasi per nome; il passo previsto è il collegamento per id con risorse che hanno profili e costi propri.
- La tela e il pannello dipendono dal browser: i test dell'interfaccia sono nella cartella `test/browser`.
- Chrome/Edge sono necessari per salvare in una cartella; negli altri browser restano backup JSON e importazione.


## App installabile (PWA)
`node build.js` produce anche `dist/pwa/`: la stessa app con `manifest.webmanifest`, `sw.js` (cache per l'uso offline, versione legata al contenuto) e le icone FLOOXO (`pwa/icons/`).
Va pubblicata su https (per esempio GitHub Pages: si carica il contenuto di `dist/pwa/`, il file `.nojekyll` è già incluso). Da Chrome o Edge compare «Installa app»; nell'app installata il salvataggio nella cartella del computer continua a funzionare.
Il file singolo (`dist/index.html`) e l'artifact non registrano nessun service worker.
Marchio: `brand/` (logo ufficiale, simbolo). L'anteprima per i link è `pwa/icons/social-preview.png`.
