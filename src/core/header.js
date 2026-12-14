/* =====================================================================
   PLANNING MODEL · CORE
   Dati, schema, migrazioni e motore di simulazione. Nessun accesso a DOM,
   interfaccia o salvataggio: si può caricare e testare da solo.
   Regole per farlo evolvere senza rompere i dati:
   1. Ogni modifica alla struttura dei dati alza SCHEMA_VERSION e aggiunge
      in MIGRATIONS la funzione che porta i dati dalla versione precedente.
   2. Le migrazioni non si cancellano mai: un file vecchio deve sempre aprirsi.
   3. normModel conserva i campi e i tipi di nodo che non conosce, così una
      versione più vecchia dell'app non cancella dati di una più nuova.
   ===================================================================== */
