/* ---------- schema & migrations ---------- */
var SCHEMA_VERSION = 14;
var NODE_TYPES = ['input','phase','output','router'];
var NODE_LEGACY_KEYS = ['unlimited'];   // campi vecchi già convertiti (unlimited → capMode)
// MIGRATIONS[v] porta un modello dalla versione v alla v+1. Ricevono una copia: possono modificarla.
var MIGRATIONS = {
  1: function(m){ return m; },  // v1 → v2: nessun cambio di struttura, nasce schemaVersion
  2: function(m){ if(m.currency==null) m.currency='€'; return m; },  // v2 → v3: costi (valuta del modello; campi costo vuoti = nessun costo)
  4: function(m){ return m; },  // v4 → v5: etichetta «tipo di risorsa» sulle fasi (resTag) e impostazioni dell'ottimizzazione (optSettings), entrambe facoltative
  9: function(m){ return m; },  // v9 → v10: smistamento con modalità (mode: 'prio' | 'auto'), assente = per priorità
  13: function(m){ return m; },  // v13 → v14: figure di supporto (team.kind 'support' con supportOf, ratio, round, minFte), facoltative
  12: function(m){ (m.teams||[]).forEach(function(t){ if(t.resMode!=='fixed') t.resMode='flex'; }); return m; },  // v12 → v13: un solo flag per team, «Modificabile» (predefinito) o «Fisso»; «Automatico» diventa Modificabile
  11: function(m){ (m.teams||[]).forEach(function(t){ if(t.resMode!=='flex') t.resMode='auto'; }); return m; },  // v11 → v12: «Automatico» (nuovo predefinito) = l'ottimizzazione può ampliare la capacità; i team che erano «fissi» per default diventano automatici, «Risorse fisse» va riscelto in modo esplicito
  10: function(m){ return m; },  // v10 → v11: capacità aggiunta dall'ottimizzazione (team.capAdd) per team esterni/a capacità «modificabili», facoltativa
  8: function(m){ return m; },  // v8 → v9: temps in ingresso (team.hires) e curva di apprendimento (learning), facoltativi
  7: function(m){ delete m.nodeTypes; (m.nodes||[]).forEach(function(n){ delete n.typeId; }); return m; },  // v7 → v8: eliminato il catalogo dei tipi (mai usato dal motore); i team hanno resMode/maxAdd
  6: function(m){ return m; },  // v6 → v7: catalogo dei tipi di nodo (nodeTypes) e typeId sui nodi, ricavati da normModel
  5: function(m){ return m; },  // v5 → v6: le fasi puntano al team per id (teamId), ricavato dai nomi da normModel
  3: function(m){ if(!m.saved){ var c=clone(m); delete c.saved; delete c.scenario; m.saved=c; } m.scenario=m.scenario||{note:'', savedAt:null, base:null}; return m; }  // v3 → v4: ogni scenario ha una versione salvata (quella attuale)
};
function migrate(m){
  var v = Math.max(1, Math.round(+m.schemaVersion||1));
  if(v >= SCHEMA_VERSION){ if(v===+m.schemaVersion) return m; var c0=Object.assign({}, m); c0.schemaVersion=v; return c0; }
  var c = clone(m);
  while(v < SCHEMA_VERSION){ c = MIGRATIONS[v](c) || c; v++; }
  c.schemaVersion = v;
  return c;
}
function isNewerSchema(m){ return !!m && +m.schemaVersion > SCHEMA_VERSION; }
// copia in dst i campi di src che normModel non conosce (dati di versioni future o estensioni)
function keepExtra(src, dst, skip){
  if(!src || typeof src!=='object') return dst;
  Object.keys(src).forEach(function(k){
    if(k in dst || (skip && skip.indexOf(k)>=0) || src[k]===undefined) return;
    dst[k] = clone(src[k]);
  });
  return dst;
}

