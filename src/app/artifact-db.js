/* ---------- automatic saving (artifact database) ---------- */
var DB=null, store={state:'connecting', initialized:false, lastAt:null, readOnly:false, canWrite:null, err:null};
var lastWritten={}, lastOrder={}, inflight={}, again={}, syncT=null, pendingDraft=null;
var ACTIVE_KEY='flussi-produzione-attivo';
function modelJSON(m){ return JSON.stringify(normModel(m)); }
function dbActive(){ return !!(DB && store.initialized && !store.readOnly); }
function isDirty(){
  if(!dbActive()) return false;
  var ids={};
  for(var i=0;i<S.models.length;i++){ var m=S.models[i]; ids[m.id]=1; if(lastWritten[m.id]!==modelJSON(m) || lastOrder[m.id]!==i) return true; }
  for(var id in lastWritten){ if(!ids[id]) return true; }
  return false;
}
function anyInflight(){ for(var k in inflight){ if(inflight[k]) return true; } return false; }
function saveDraft(){
  try{ localStorage.setItem(ACTIVE_KEY, S.activeId||''); }catch(_){}
  scheduleFolderSave(); fsSchedule();
  if(dbActive()){ scheduleSync(); return; }
  try{ localStorage.setItem(DRAFT_KEY, JSON.stringify({ts:Date.now(), data:{models:S.models, activeId:S.activeId}})); }catch(_){}
  renderStatus();
}
function scheduleSync(delay){ if(!dbActive()) return; clearTimeout(syncT); syncT=setTimeout(flush, delay==null?900:delay); renderStatus(); }
function flush(){
  clearTimeout(syncT);
  if(!dbActive()) return;
  var ids={};
  S.models.forEach(function(m,i){ ids[m.id]=1; if(lastWritten[m.id]!==modelJSON(m) || lastOrder[m.id]!==i) writeModel(m.id); });
  Object.keys(lastWritten).forEach(function(id){ if(!ids[id]) removeModel(id); });
  renderStatus();
}
function writeModel(id, retried){
  if(inflight[id]){ again[id]=true; return; }
  var m=S.models.filter(function(x){return x.id===id;})[0]; if(!m) return;
  var idx=S.models.indexOf(m), body=normModel(m), json=JSON.stringify(body);
  if(json.length>240000){ store.err='Il modello «'+m.name+'» è troppo grande per l\'archivio: esportalo in JSON'; renderStatus(); return; }
  inflight[id]=true; renderStatus();
  DB.collection('models').doc(id).set({model:body, order:idx, name:String(m.name||''), updatedAt:Date.now()}).then(function(){
    lastWritten[id]=json; lastOrder[id]=idx; store.lastAt=Date.now(); store.err=null; done();
  }, function(err){ done(); writeError(err, function(){ writeModel(id,true); }, retried); });
  function done(){ inflight[id]=false; if(again[id]){ again[id]=false; writeModel(id); } renderStatus(); }
}
function removeModel(id, retried){
  if(inflight[id]) return;
  inflight[id]=true;
  DB.collection('models').doc(id).delete().then(function(){ delete lastWritten[id]; delete lastOrder[id]; inflight[id]=false; store.lastAt=Date.now(); renderStatus(); },
    function(err){ inflight[id]=false; writeError(err, function(){ removeModel(id,true); }, retried); renderStatus(); });
}
function writeError(err, retry, retried){
  var c=err&&err.code;
  if(c==='invalid_argument' && store.canWrite!==true){ store.readOnly=true; saveDraft(); }
  else if(c==='unavailable' && !retried){ setTimeout(retry, 800+Math.random()*1200); }
  else if(c==='quota_exceeded'){ store.err='Archivio pieno: elimina qualche modello o esportali in JSON'; }
  else if(c==='revoked'||c==='not_granted'||c==='capability_disabled'||c==='capability_removed'){ DB=null; store.state='local'; saveDraft(); }
  else { store.err='Salvataggio non riuscito: riprovo alla prossima modifica'; }
  renderStatus();
}
function renderStatus(){
  var st=$('#saveStatus'); if(!st) return; var cls='', txt='', tip='';
  if(store.readOnly){ cls='warn'; txt='Sola lettura: le modifiche non vengono salvate'; tip='Hai accesso in sola lettura. Puoi provare scenari, ma restano solo in questo browser. Esporta in JSON per conservarli.'; }
  else if(store.err){ cls='err'; txt=store.err; }
  else if(store.state==='local' && fsOn()){ txt='Salvato nel browser e nella cartella «'+FS.handle.name+'»'; tip='Ogni modifica viene scritta anche nei file della cartella scelta.'; }
  else if(store.state==='local'){ cls='warn'; txt='Salvato solo in questo browser'; tip='L\'archivio della pagina non è disponibile in questa vista: le modifiche restano in questo browser. Esporta in JSON per conservarle.'; }
  else if(store.state==='offline'){ cls='warn'; txt='Archivio non raggiungibile: riprovo…'; tip='Le modifiche verranno salvate appena la connessione torna.'; }
  else if(!store.initialized){ cls='dirty'; txt='Connessione all\'archivio…'; }
  else if(isDirty()||anyInflight()){ cls='dirty'; txt='Salvataggio…'; }
  else { txt='Al sicuro nell\'archivio'+(store.lastAt?' alle '+new Date(store.lastAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):''); tip='Anche le modifiche non ancora salvate nello scenario vengono conservate da sole nell\'archivio della pagina: non si perde nulla chiudendo.'; }
  st.className='status'+(cls?' '+cls:''); st.lastElementChild.textContent=txt; st.title=tip;
}
function connectDB(db){
  DB=db; store.state='connecting'; renderStatus();
  var definitive=false;
  var timer=setTimeout(function(){ if(!definitive){ store.state='offline'; renderStatus(); } },10000);
  DB.collection('models').onSnapshot(function(snap){
    if(!snap.metadata.fromCache){ definitive=true; clearTimeout(timer); if(store.state==='offline'||store.state==='connecting') store.state='ok'; }
    onModels(snap); renderStatus();
  }, function(err){
    clearTimeout(timer);
    if(!store.initialized){ DB=null; store.state='local'; }
    else store.err='Collegamento all\'archivio interrotto: le modifiche restano in questo browser';
    saveDraft(); renderStatus();
  });
}
function onModels(snap){
  if(!store.initialized){
    if(snap.empty){
      if(snap.metadata.fromCache) return;
      store.initialized=true; store.state='ok'; lastWritten={}; lastOrder={};
      try{ localStorage.removeItem(DRAFT_KEY); }catch(_){}
      if(store.readOnly) return;
      flush(); toast('Salvataggio automatico attivo: i tuoi modelli sono ora nell\'archivio della pagina'); return;
    }
    var docs=snap.docs.map(function(d){ var b=d.data(); if(!b||!b.model) return null; var mm=normModel(Object.assign({},b.model,{id:d.id})); return {order:isFinite(+b.order)?+b.order:999, at:+b.updatedAt||0, model:mm}; }).filter(Boolean).sort(function(a,b){ return a.order-b.order || a.at-b.at; });
    if(!docs.length) return;
    var maxAt=Math.max.apply(null, docs.map(function(x){return x.at;}));
    var draft=null; try{ draft=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null'); }catch(_){}
    S.models=docs.map(function(x){return x.model;}); lastWritten={}; lastOrder={};
    S.models.forEach(function(m,i){ lastWritten[m.id]=modelJSON(m); lastOrder[m.id]=docs[i].order; });
    var act=null; try{ act=localStorage.getItem(ACTIVE_KEY); }catch(_){}
    S.activeId = S.models.some(function(m){return m.id===act;}) ? act : S.models[0].id;
    undoStack=[]; redoStack=[]; lastKey=null; store.initialized=true;
    if(draft && draft.data && draft.data.models && draft.ts>maxAt && JSON.stringify(draft.data.models.map(normModel))!==JSON.stringify(S.models.map(normModel))){
      pendingDraft=draft;
      var b=$('#banner'); b.innerHTML='<span>In questo browser ci sono modifiche del '+fmtTs(draft.ts)+' più recenti di quelle salvate nell\'archivio.</span><button class="btn sm primary" data-act="banner-restore">Usa quelle di questo browser</button><button class="btn sm ghost" data-act="banner-discard">Ignora</button>'; b.hidden=false;
    } else { try{ localStorage.removeItem(DRAFT_KEY); }catch(_){} }
    validateSel(); render(); requestAnimationFrame(function(){ zoomFit(0.72); });
    return;
  }
  var changed=false;
  snap.docChanges().forEach(function(ch){
    var d=ch.doc, id=d.id; if(d.metadata && d.metadata.hasPendingWrites) return;
    var local=S.models.filter(function(m){return m.id===id;})[0], localDirty=!!(local && lastWritten[id]!==modelJSON(local));
    if(ch.type==='removed'){
      if(local && !localDirty && !inflight[id]){ S.models=S.models.filter(function(m){return m.id!==id;}); changed=true; }
      delete lastWritten[id]; delete lastOrder[id]; return;
    }
    var b=d.data(); if(!b||!b.model) return;
    var rm=normModel(Object.assign({},b.model,{id:id})), rj=JSON.stringify(rm);
    if(rj===lastWritten[id]) return;
    if(localDirty || inflight[id]) return;
    if(local) S.models[S.models.indexOf(local)]=rm; else S.models.push(rm);
    lastWritten[id]=rj; lastOrder[id]=isFinite(+b.order)?+b.order:S.models.length-1; changed=true;
  });
  if(changed){
    if(!S.models.length){ var nb=blankModel('Nuovo modello'); S.models=[nb]; scheduleSync(); }
    if(!S.models.some(function(m){return m.id===S.activeId;})) S.activeId=S.models[0].id;
    validateSel(); render(); toast('Modelli aggiornati da un\'altra sessione');
  }
}
function useDraft(){
  if(!pendingDraft) return; var d=pendingDraft; pendingDraft=null; $('#banner').hidden=true;
  commit(function(){ S.models=d.data.models.map(normModel); if(!S.models.some(function(m){return m.id===d.data.activeId;})) S.activeId=S.models[0].id; else S.activeId=d.data.activeId; UI.sel=null; }, null);
  try{ localStorage.removeItem(DRAFT_KEY); }catch(_){}
  toast('Ripristinate le modifiche di questo browser');
}
function fmtTs(ts){ var d=new Date(ts); return d.toLocaleDateString('it-IT',{day:'numeric',month:'short'})+' alle '+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}); }

