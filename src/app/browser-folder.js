/* ---------- cartella locale del computer (File System Access API) ----------
   Funziona anche fuori da Claude, aprendo il file HTML con Chrome o Edge.
   Ogni scenario diventa un file .json nella cartella scelta; la scelta viene ricordata.
   File non più necessari (scenari eliminati o rinominati) vengono spostati in «_cestino», mai cancellati. */
var FS = {handle:null, perm:'none', lastAt:null, busy:false, again:false, err:null, idx:{}, wrote:{}, known:{}, t:null, pending:null};
var FS_AUTO_KEY='flussi-produzione-fs-auto';
function fsSupported(){ return typeof window.showDirectoryPicker==='function'; }
function fsAuto(){ try{ return localStorage.getItem(FS_AUTO_KEY)!=='0'; }catch(_){ return true; } }
function fsOn(){ return !!(FS.handle && FS.perm==='granted'); }
function fsDB(){ return new Promise(function(res,rej){ var r=indexedDB.open('flussi-produzione-fs',1); r.onupgradeneeded=function(){ r.result.createObjectStore('kv'); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
function fsKv(mode, fn){ return fsDB().then(function(db){ return new Promise(function(res,rej){ var tx=db.transaction('kv',mode), st=tx.objectStore('kv'), rq=fn(st); tx.oncomplete=function(){ res(rq&&rq.result); }; tx.onerror=function(){ rej(tx.error); }; }); }); }
function fsQuery(request){
  var h=FS.handle; if(!h) return Promise.resolve('none');
  var opts={mode:'readwrite'};
  var p = h.queryPermission ? h.queryPermission(opts) : Promise.resolve('granted');
  return p.then(function(st){ if(st!=='granted' && request && h.requestPermission) return h.requestPermission(opts); return st; }).then(function(st){ FS.perm = st==='granted' ? 'granted' : 'prompt'; return FS.perm; }, function(){ FS.perm='prompt'; return FS.perm; });
}
function fsInit(){
  fsRender(); if(!fsSupported() || (DESK&&DESK.fs)) return;
  fsKv('readonly', function(s){ return s.get('dir'); }).then(function(h){
    if(!h) return; FS.handle=h; fsRender();
    return fsQuery(false).then(function(st){ fsRender(); if(st==='granted') return fsReadAll().then(fsConnectFlow); });
  }).catch(function(){});
}
function fsPick(){
  if(!fsSupported()){ fsModal(); return; }
  window.showDirectoryPicker({id:'flussi-produzione', mode:'readwrite'}).then(function(h){
    FS.handle=h; FS.perm='granted'; FS.err=null; FS.idx={}; FS.wrote={};
    fsKv('readwrite', function(s){ return s.put(h,'dir'); }).catch(function(){});
    fsRender(); closeModal();
    return fsReadAll().then(fsConnectFlow);
  }, function(e){ if(e && e.name!=='AbortError') toast('Non riesco ad aprire la cartella: '+(e.message||e)+'. Apri il file HTML dal computer con Chrome o Edge.'); });
}
function fsReconnect(){ fsQuery(true).then(function(st){ fsRender(); if(st==='granted') return fsReadAll().then(fsConnectFlow); toast('Accesso alla cartella non concesso'); }); }
function fsForget(){ FS.handle=null; FS.perm='none'; FS.idx={}; FS.wrote={}; FS.known={}; fsKv('readwrite', function(s){ return s.delete('dir'); }).catch(function(){}); fsRender(); closeModal(); toast('Cartella scollegata: i file restano dove sono'); }
async function fsReadAll(){
  var out=[], h=FS.handle; FS.idx={};
  for await (var e of h.values()){
    if(e.kind!=='file' || !/\.json$/i.test(e.name)) continue;
    try{
      var f=await e.getFile(), t=await f.text(), d=JSON.parse(String(t).replace(/^﻿/,'')), list=Array.isArray(d)?d:(d.models||(d.nodes?[d]:[]));
      list.forEach(function(x){ if(x && x.nodes){ var nm=normModel(x); out.push({file:e.name, at:f.lastModified, model:nm}); FS.idx[e.name]=nm.id; FS.wrote[e.name]=null; } });
    }catch(_){}
  }
  var best={}; out.forEach(function(x){ var b=best[x.model.id]; if(!b || x.at>b.at) best[x.model.id]=x; });
  return Object.keys(best).map(function(id){ return best[id]; }).sort(function(a,b){ return a.model.name.localeCompare(b.model.name,'it'); });
}
function fsSig(m){ return JSON.stringify(normModel(m)); }
function fsConnectFlow(entries){
  if(!entries) return;
  var local=S.models;
  if(!entries.length){ fsSaveAll(false); return; }
  var same = entries.length===local.length && entries.every(function(e){ var l=local.filter(function(m){ return m.id===e.model.id; })[0]; return l && fsSig(l)===fsSig(e.model); });
  if(same){ local.forEach(function(m){ FS.known[m.id]=1; }); toast('Cartella «'+FS.handle.name+'» collegata: gli scenari sono già allineati'); fsRender(); return; }
  var fresh = local.length===1 && !scenarioDirty(local[0]) && !(local[0].scenario&&local[0].scenario.savedAt);
  if(fresh){ fsApply(entries,'replace'); return; }
  FS.pending=entries;
  var diff=entries.filter(function(e){ var l=local.filter(function(m){ return m.id===e.model.id; })[0]; return !l || fsSig(l)!==fsSig(e.model); }).length;
  openModal('La cartella contiene degli scenari',
    '<p class="note" style="margin:0">In «'+esc(FS.handle.name)+'» ci sono <b>'+entries.length+'</b> scenari ('+diff+' diversi da quelli aperti ora, che sono '+local.length+'). Cosa vuoi fare?</p>'+
    '<div class="hint"><b>Carica dalla cartella</b>: gli scenari aperti ora vengono sostituiti da quelli della cartella.<br><b>Unisci</b>: tieni tutto; se uno scenario esiste in entrambi con contenuto diverso, quello della cartella arriva come copia.<br><b>Salva quelli aperti</b>: i file con lo stesso scenario vengono aggiornati; gli altri file della cartella restano intatti.</div>',
    '<button class="btn" data-act="fs-apply-save">Salva quelli aperti</button><button class="btn" data-act="fs-apply-merge">Unisci</button><button class="btn primary" data-act="fs-apply-replace">Carica dalla cartella</button>');
}
function fsApply(entries, mode){
  entries=entries||FS.pending||[]; FS.pending=null; closeModal();
  if(mode==='save'){ S.models.forEach(function(m){ FS.known[m.id]=1; }); fsSaveAll(false); return; }
  commit(function(){
    if(mode==='replace'){ var act=S.activeId; S.models=entries.map(function(e){ return e.model; }); S.activeId=S.models.some(function(m){ return m.id===act; })?act:S.models[0].id; }
    else entries.forEach(function(e){ var l=S.models.filter(function(m){ return m.id===e.model.id; })[0]; if(!l) S.models.push(e.model); else if(fsSig(l)!==fsSig(e.model)){ var c=normModel(clone(e.model)); c.id=uid('m'); c.name=c.name+' (dalla cartella)'; S.models.push(c); } });
    S.models.forEach(function(m){ FS.known[m.id]=1; }); UI.sel=null; UI.month=0;
  }, null);
  toast(mode==='replace'?'Caricati '+entries.length+' scenari dalla cartella':'Scenari della cartella uniti a quelli aperti','Annulla',undo);
  setTimeout(zoomFit,0);
}
function fsFileText(m){ return JSON.stringify({formato:'flussi-produzione', versione:1, schemaVersion:SCHEMA_VERSION, models:[normModel(m)]}, null, 2); }
function fsPlan(){
  var used={}, byId={}, plan=[];
  Object.keys(FS.idx).forEach(function(f){ (byId[FS.idx[f]]=byId[FS.idx[f]]||[]).push(f); });
  var ids={}; S.models.forEach(function(m){ ids[m.id]=1; });
  S.models.forEach(function(m){
    var base=safeName(m.name)||'scenario', own=(byId[m.id]||[]).filter(function(f){ return f.replace(/(-\d+)?\.json$/i,'')===base; })[0], name=own;
    if(!name || used[name]){ var i=1; do{ name=base+(i>1?'-'+i:'')+'.json'; i++; }while(used[name] || (FS.idx[name] && FS.idx[name]!==m.id)); }
    used[name]=1; plan.push({m:m, name:name});
  });
  return {plan:plan, ids:ids, used:used};
}
async function fsTrash(h, name){
  try{
    var fh=await h.getFileHandle(name), f=await fh.getFile(), t=await f.text(), bin=await h.getDirectoryHandle('_cestino',{create:true});
    var tn=name.replace(/\.json$/i,'')+'_'+stamp()+'.json', nf=await bin.getFileHandle(tn,{create:true}), w=await nf.createWritable(); await w.write(t); await w.close();
    await h.removeEntry(name);
  }catch(_){}
}
async function fsWrite(){
  var h=FS.handle, P=fsPlan(), n=0;
  for(var i=0;i<P.plan.length;i++){
    var it=P.plan[i], text=fsFileText(it.m);
    if(FS.wrote[it.name]!==text){ var fh=await h.getFileHandle(it.name,{create:true}), w=await fh.createWritable(); await w.write(text); await w.close(); FS.wrote[it.name]=text; n++; }
    FS.idx[it.name]=it.m.id; FS.known[it.m.id]=1;
  }
  var files=Object.keys(FS.idx);
  for(var j=0;j<files.length;j++){
    var f=files[j], id=FS.idx[f];
    if(P.used[f]) continue;
    if(P.ids[id] || FS.known[id]){ await fsTrash(h,f); delete FS.idx[f]; delete FS.wrote[f]; }
  }
  return P.plan.length;
}
function fsSaveAll(manual){
  if(!fsOn()){ if(manual) fsReconnect(); return Promise.resolve(false); }
  if(FS.busy){ FS.again=true; return Promise.resolve(false); }
  FS.busy=true; fsRender();
  return fsWrite().then(function(n){
    FS.lastAt=Date.now(); FS.err=null; if(manual) toast(n+(n===1?' scenario salvato':' scenari salvati')+' nella cartella «'+FS.handle.name+'»'); return true;
  }, function(e){
    if(e && (e.name==='NotAllowedError'||e.name==='SecurityError')){ FS.perm='prompt'; FS.err=null; } else FS.err='Salvataggio nella cartella non riuscito: '+(e&&e.message||e);
    if(manual) toast(FS.err||'Accesso alla cartella non concesso: riconnettila'); return false;
  }).then(function(ok){ FS.busy=false; fsRender(); if(FS.again){ FS.again=false; fsSchedule(); } return ok; });
}
function fsSchedule(){ if(!fsOn() || !fsAuto()) { fsRender(); return; } clearTimeout(FS.t); FS.t=setTimeout(function(){ fsSaveAll(false); }, 1200); fsRender(); }
function fsRender(){
  var b=$('#fsBtn'); if(!b) return;
  if(DESK&&DESK.fs){ b.hidden=true; return; } b.hidden=false;
  var cls='btn sm', txt='Cartella…', tip='Salva gli scenari in una cartella del computer';
  if(FS.handle && FS.perm==='granted'){ txt='Cartella: '+FS.handle.name+(FS.busy||FS.t?' · salvo…':(FS.lastAt?' · salvato '+new Date(FS.lastAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):'')); tip='Gli scenari sono salvati come file .json in questa cartella'; if(FS.err){ cls+=' warn'; txt='Cartella: errore'; tip=FS.err; } }
  else if(FS.handle){ cls+=' primary'; txt='Riconnetti la cartella «'+FS.handle.name+'»'; tip='Il browser chiede di nuovo il permesso a ogni apertura: un clic per riprendere il salvataggio'; }
  b.className=cls; b.textContent='📁 '+txt; b.title=tip;
}
function fsModal(){
  if(!fsSupported()){
    openModal('Cartella sul computer', '<p class="note" style="margin:0">Il salvataggio automatico in una cartella funziona con <b>Chrome</b> o <b>Edge</b> (anche con l\'app installata da lì), aprendo il file HTML dal computer. Questo browser non lo permette.</p><p class="note" style="margin:0">Nel frattempo puoi usare «Backup di tutti i modelli (.json)» e «Importa modelli» dal menu Esporta / Importa.</p>', '<button class="btn primary" data-act="modal-close">Chiudi</button>');
    return;
  }
  if(!FS.handle){
    openModal('Cartella sul computer', '<p class="note" style="margin:0">Scegli una cartella: ogni scenario viene salvato lì come file <b>.json</b> a ogni modifica, e alla prossima apertura puoi ricaricarli senza copiare e incollare.</p><div class="hint">Il browser chiede il permesso una volta e ricorda la cartella. A ogni nuova apertura basta un clic su «Riconnetti». Scenari eliminati o rinominati vanno nella sottocartella «_cestino», non vengono cancellati.</div>', '<button class="btn" data-act="modal-close">Annulla</button><button class="btn primary" data-act="fs-pick">Scegli cartella…</button>');
    return;
  }
  var granted=FS.perm==='granted';
  openModal('Cartella sul computer', '<p class="note" style="margin:0">Cartella: <b>'+esc(FS.handle.name)+'</b> · '+(granted?'collegata':'da riconnettere')+(FS.lastAt?' · ultimo salvataggio '+new Date(FS.lastAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):'')+'</p>'+
    '<label class="chk"><input type="checkbox" data-ui="fsAuto"'+(fsAuto()?' checked':'')+'> Salva automaticamente a ogni modifica</label>'+
    '<div class="hint">Un file .json per scenario, con il nome dello scenario. Puoi copiare la cartella, metterla in un cloud o aprirla su un altro computer e caricarla da lì.</div>',
    '<button class="btn ghost danger" data-act="fs-forget">Scollega</button><button class="btn" data-act="fs-pick">Cambia cartella…</button>'+(granted?'<button class="btn" data-act="fs-load">Ricarica dalla cartella</button><button class="btn primary" data-act="fs-save">Salva ora</button>':'<button class="btn primary" data-act="fs-reconnect-modal">Riconnetti</button>'));
}
