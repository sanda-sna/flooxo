/* ---------- export / import ---------- */
function getDownloads(){
  if(DL) return Promise.resolve(DL);
  var c=window.claude; if(!c||typeof c.use!=='function') return Promise.resolve(null);
  return c.use('downloads').then(function(d){ DL=d; return d; }, function(){ return null; });
}
function offerFile(filename, data, label){
  var go=function(dl){
    if(!dl){ textModal(filename, data, 'unavailable'); return; }
    dl.save({filename:filename, data:data}).then(function(){ toast(label+' salvato: '+filename); }, function(err){
      var c=(err&&err.code)||'unavailable'; if(c==='declined') return;
      if(c==='rate_limited'){ toast('C\'è già una richiesta di download aperta: confermala o chiudila e riprova'); return; }
      textModal(filename, data, c);
    });
  };
  if(DL) go(DL); else getDownloads().then(go);
}
function textModal(filename, data, code){
  openModal('Download non disponibile in questa vista', '<p class="note" style="margin:0">Il download diretto qui non è consentito (codice: '+esc(code||'n/d')+'). Di solito funziona aprendo la pagina dal suo link in una scheda del browser, non dall\'anteprima nella chat. In alternativa copia il testo: per reimportarlo basta incollarlo in «Importa», senza creare un file.</p><textarea id="modalText" readonly>'+esc(data)+'</textarea>', '<button class="btn" data-act="modal-close">Chiudi</button><button class="btn primary" data-act="copy-text">Copia</button>');
}
function stamp(){ var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'_'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0'); }
function safeName(s){ return String(s||'modello').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'modello'; }
function exportHTML(){
  var data=JSON.stringify({models:S.models, activeId:S.activeId, savedAt:new Date().toISOString()}).replace(/</g,'\\u003c');
  var html='<!DOCTYPE html>\n<html lang="it">\n<head>\n'+HEAD_OWN+'\n</head>\n<body>\n'+APP_HTML+'\n<script type="application/json" id="saved-state" data-own>'+data+'<\/script>\n'+CORE_HTML+'\n'+SCRIPT_HTML+'\n</body>\n</html>';
  if(DESK && DESK.fs && folderGranted){ var dir=folderPath(), fn='flussi-produzione_'+stamp()+'.html'; DESK.fs.mkdir(dir,{recursive:true}).then(function(){ return DESK.fs.writeFile(dir+'/'+fn, html, 'utf8'); }).then(function(){ toast('Copia HTML salvata in '+dir); }, function(e){ offerFile(fn, html, 'Copia HTML'); }); return; }
  offerFile('flussi-produzione_'+stamp()+'.html', html, 'Copia HTML');
}
