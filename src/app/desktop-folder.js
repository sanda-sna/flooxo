/* ---------- local folder (desktop app) ---------- */
var DESK=null, DESK_NS=null, folderGranted=false, folderT=null, lastFolderAt=null;
var FOLDER_KEY='flussi-produzione-cartella', FOLDER_AUTO_KEY='flussi-produzione-cartella-auto';
function folderPath(){ var v=null; try{ v=localStorage.getItem(FOLDER_KEY); }catch(_){} return (v&&v.trim())||'~/Documents/Flussi produzione'; }
function setFolderPath(v){ v=String(v||'').trim().replace(/[\\/]+$/,''); if(!v) return; try{ localStorage.setItem(FOLDER_KEY, v); }catch(_){} }
function folderAuto(){ try{ return localStorage.getItem(FOLDER_AUTO_KEY)==='1'; }catch(_){ return false; } }
function setFolderAuto(on){ try{ localStorage.setItem(FOLDER_AUTO_KEY, on?'1':'0'); }catch(_){} }
function folderFiles(){
  var used={}, out=[];
  S.models.forEach(function(m){ var b=safeName(m.name)||'scenario', n=b, i=2; while(used[n]){ n=b+'-'+i; i++; } used[n]=1;
    out.push({file:n+'.json', data:JSON.stringify({formato:'flussi-produzione', versione:1, schemaVersion:SCHEMA_VERSION, esportato:new Date().toISOString(), models:[normModel(m)]}, null, 2)}); });
  return out;
}
function saveToFolder(silent){
  if(!DESK || !DESK.fs){ if(!silent) folderModal(); return Promise.resolve(false); }
  var dir=folderPath(), files=folderFiles();
  return DESK.fs.mkdir(dir,{recursive:true}).then(function(){
    return files.reduce(function(pr,f){ return pr.then(function(){ return DESK.fs.writeFile(dir+'/'+f.file, f.data, 'utf8'); }); }, Promise.resolve());
  }).then(function(){
    folderGranted=true; lastFolderAt=Date.now();
    if(!silent){ toast(files.length+(files.length===1?' scenario salvato':' scenari salvati')+' in '+dir); if($('#folderInfo')) $('#folderInfo').textContent='Ultimo salvataggio: '+new Date(lastFolderAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+' · '+files.map(function(f){return f.file;}).join(', '); }
    return true;
  }, function(err){
    var msg=String(err&&err.message||err), code=msg.split(':')[0];
    if(code==='EPERM'){ folderGranted=false; if(!silent) toast('Accesso ai file non concesso: apri «Cartella sul computer» e consenti l\'accesso'); }
    else if(!silent) toast('Non riesco a salvare in '+dir+': '+msg);
    return false;
  });
}
function scheduleFolderSave(){ if(!DESK||!DESK.fs||!folderGranted||!folderAuto()) return; clearTimeout(folderT); folderT=setTimeout(function(){ saveToFolder(true); }, 2000); }
function loadFromFolder(){
  if(!DESK || !DESK.fs) return; var dir=folderPath();
  DESK.fs.readdir(dir).then(function(list){
    var files=list.filter(function(e){ return e.isFile && /\.json$/i.test(e.name); });
    if(!files.length){ toast('Nessun file .json in '+dir); return; }
    return Promise.all(files.map(function(e){ return DESK.fs.readFile(dir+'/'+e.name,'utf8').then(function(t){ try{ var d=JSON.parse(t); return Array.isArray(d)?d:(d.models||(d.nodes?[d]:[])); }catch(_){ return []; } }, function(){ return []; }); }))
      .then(function(parts){ var all=[].concat.apply([],parts); folderGranted=true; if(!all.length){ toast('I file in '+dir+' non sono scenari di questo strumento'); return; } parseImport(JSON.stringify({models:all})); });
  }, function(err){ var msg=String(err&&err.message||err); toast(msg.indexOf('ENOENT')===0 ? 'La cartella '+dir+' non esiste ancora: salva prima gli scenari' : 'Non riesco a leggere '+dir+': '+msg); });
}
function openFolder(){ if(!DESK||!DESK.shell) return; var dir=folderPath(); DESK.fs.mkdir(dir,{recursive:true}).then(function(){ return DESK.shell.openPath(dir); }).catch(function(e){ toast('Non riesco ad aprire la cartella: '+(e&&e.message||e)); }); }
function installApp(){ if(!DESK_NS||!DESK_NS.install) return; DESK_NS.install.request().then(function(st){ if(st==='installed') toast('App installata: aprila dal Dock o dal menu Start'); }, function(){ toast('Installazione non riuscita'); }); }
function folderModal(){
  if(!(DESK && DESK.fs)){ fsModal(); return; }
  if(DESK && DESK.fs){
    openModal('Cartella sul computer', '<p class="note" style="margin:0">Gli scenari vengono salvati come file .json, uno per scenario, nel percorso che indichi. I file esistenti con lo stesso nome vengono sovrascritti; gli altri file della cartella non vengono toccati.</p>'+
      '<div class="field wide"><label for="folderPath">Percorso della cartella<small>es. ~/Documents/Flussi produzione oppure C:/Users/nome/Documenti/Flussi</small></label><input type="text" id="folderPath" value="'+esc(folderPath())+'"></div>'+
      '<label class="chk"><input type="checkbox" data-ui="folderAuto"'+(folderAuto()?' checked':'')+'> Salva automaticamente nella cartella a ogni modifica</label>'+
      '<div class="hint" id="folderInfo">'+(lastFolderAt?'Ultimo salvataggio: '+new Date(lastFolderAt).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):'Al primo salvataggio Claude ti chiede di consentire l\'accesso ai file.')+'</div>',
      '<button class="btn" data-act="folder-open">Apri cartella</button><button class="btn" data-act="folder-load">Carica scenari dalla cartella</button><button class="btn primary" data-act="folder-save">Salva ora</button>');
    return;
  }
  var canInstall=false;
  (DESK_NS&&DESK_NS.install ? DESK_NS.install.state() : Promise.resolve('unavailable')).then(function(st){
    canInstall = st==='available';
    openModal('Cartella sul computer', '<p class="note" style="margin:0">Per salvare gli scenari in una cartella del tuo computer, la pagina deve essere installata come <b>app desktop</b> dall\'app di Claude per Mac o Windows: il browser non permette a una pagina web di scrivere file da sola.</p>'+
      (st==='installed' ? '<p class="note" style="margin:0">L\'app è già installata su questo computer: aprila dal Dock o dal menu Start e usa da lì «Cartella sul computer».</p>' :
       canInstall ? '<p class="note" style="margin:0">Puoi installarla ora con il pulsante qui sotto.</p>' :
       '<p class="note" style="margin:0">Apri questa pagina nell\'app desktop di Claude e scegli «Install as app» dal menu della pagina. Nel frattempo puoi usare «Copia HTML con gli scenari» o il backup .json.</p>'),
      '<button class="btn" data-act="modal-close">Chiudi</button>'+(canInstall?'<button class="btn primary" data-act="app-install">Installa come app</button>':'<button class="btn primary" data-act="export-html">Scarica copia HTML</button>'));
  });
}

