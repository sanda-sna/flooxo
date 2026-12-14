/* ---------- scenari: versione salvata + modifiche in corso ----------
   m.saved     = contenuto dell'ultima versione salvata dello scenario
   m.scenario  = { note, savedAt, base } (base = scenario da cui è nato)
   Le modifiche in corso restano comunque al sicuro (salvataggio automatico),
   ma lo scenario "ufficiale" cambia solo con Salva. */
function normScenario(s){ s=(s&&typeof s==='object')?s:{}; return {note:String(s.note||''), savedAt:isFinite(+s.savedAt)&&s.savedAt!==null?+s.savedAt:null, base:s.base!=null?String(s.base):null}; }
function scenarioContent(m){ var c=clone(m); delete c.saved; delete c.scenario; return c; }
var NON_CONTENT = ['id','name','schemaVersion','ignored','optSettings'];
function contentKey(c){ var x=clone(c); NON_CONTENT.forEach(function(k){ delete x[k]; }); (x.nodes||[]).forEach(function(n){ delete n.x; delete n.y; }); return JSON.stringify(x); }
function scenarioDirty(m){ var nm=normModel(m); if(!nm.saved) return true; return contentKey(scenarioContent(nm))!==contentKey(nm.saved); }
function markSaved(m, at){ m.saved=scenarioContent(normModel(m)); m.scenario=normScenario(m.scenario); m.scenario.savedAt=at||Date.now(); return m; }
function revertedCopy(m){ var nm=normModel(m); if(!nm.saved) return nm; var r=normModel(Object.assign(clone(nm.saved), {id:nm.id, name:nm.name, schemaVersion:nm.schemaVersion})); r.saved=nm.saved; r.scenario=nm.scenario; r.ignored=nm.ignored; return r; }
