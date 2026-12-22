function drawAppIcon(){
  var c=document.createElement('canvas'); c.width=c.height=256; var g=c.getContext('2d');
  g.fillStyle='#F3F1ED'; roundRect(g,0,0,256,256,56); g.fill();
  g.fillStyle='#6B3DF5'; roundRect(g,30,98,72,80,30); g.fill();
  g.strokeStyle='#111111'; g.lineWidth=12; g.lineCap='round'; g.beginPath(); g.moveTo(102,138); g.lineTo(134,138); g.moveTo(134,138); g.lineTo(134,78); g.lineTo(150,78); g.moveTo(134,138); g.lineTo(134,190); g.lineTo(150,190); g.stroke();
  g.fillStyle='#FF3D8B'; g.beginPath(); g.arc(186,78,38,0,Math.PI*2); g.fill();
  g.fillStyle='#FFD23F'; g.beginPath(); g.moveTo(150,158); g.lineTo(226,158); g.lineTo(226,196); g.arcTo(226,230,192,230,34); g.lineTo(150,230); g.closePath(); g.fill();
  return c.toDataURL('image/png');
}
function exportJSON(){
  var data=JSON.stringify({formato:'flussi-produzione', versione:1, schemaVersion:SCHEMA_VERSION, esportato:new Date().toISOString(), models:S.models}, null, 2);
  offerFile('flussi-produzione_'+stamp()+'.json', data, 'Backup');
}
function exportCSV(){
  var m=cur(), g=R.g, sep=';';
  function n2(v){ if(v==null||isNaN(v)) return ''; if(!isFinite(v)) return 'illimitata'; return String(Math.round(v*100)/100).replace('.',','); }
  function q(s){ s=String(s==null?'':s); return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; }
  var rows=[['Mese','Elemento','Tipo','Team','Tipo capacità','Backlog inizio','Ingressi','Capacità','Lavorati','Backlog fine','Giorni di backlog','Saturazione %','FTE disponibili','Assenteismo %','FTE effettivi','FTE necessari','Giorni lavorativi','Produttività/giorno/FTE','Uscito dal flusso','Attesa gg','Lavorazione gg','Lead time fase gg','Lead time cumulato gg','Backlog obiettivo','Costo']];
  R.months.forEach(function(r){
    g.order.forEach(function(id){
      var n=g.byId[id], x=r.nodes[id];
      if(n.type==='phase') rows.push([r.key, n.name, 'Fase', n.team, {calc:'calcolata',fixed:'fissa (esterna)',unlimited:'illimitata'}[x.mode], n2(x.bStart), n2(x.inflow), x.unlimited?'illimitata':n2(x.cap), n2(x.proc), n2(x.bEnd), x.unlimited?'':n2(x.bdays), x.unlimited?'':n2(x.sat*100), x.mode!=='calc'?'':n2(x.fte), x.mode!=='calc'?'':n2(x.abs*100), x.mode!=='calc'?'':n2(x.fteEff), x.mode!=='calc'?'':n2(x.need), n2(x.days), x.mode!=='calc'?'':n2(x.prod), n2(x.exit), n2(x.wait), n2(x.work), n2(x.lt), n2(x.ltCum), n2(x.target), n2(x.cost)]);
      else if(n.type==='input') rows.push([r.key, n.name, 'Input', '', '', '', n2(x.inflow), '', '', '', '', '', '', '', '', '', '', '', n2(x.exit), '', '', '', '', '']);
      else if(n.type==='router'){ rows.push([r.key, n.name, 'Smistamento', '', '', '', n2(x.inflow), '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']); x.order.forEach(function(eid,i){ var tt=g.byId[findEdge(m,eid).to]; rows.push([r.key, n.name+' → '+tt.name, 'Smistamento '+(i+1)+(i===x.order.length-1?' (resto)':' (satura)'), '', '', '', n2(x.alloc[eid]), '', '', '', x.inflow>0?n2(x.alloc[eid]/x.inflow*100):'', '', '', '', '', '', '', '', '', '', '', '', '', '']); }); }
      else rows.push([r.key, n.name, 'Output', '', '', '', n2(x.inflow), '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', n2(x.ltCum), '']);
    });
    supportTeams(m).forEach(function(t){ var row=rows[0].map(function(){ return ''; }), at=function(c,v){ row[rows[0].indexOf(c)]=v; };
      at('Mese',r.key); at('Elemento',t.name); at('Tipo','Figura di supporto'); at('Team',supportRule(m,t)); at('FTE disponibili',n2(supportFte(m,t,r.key))); if(costModeOf(t)!=='none') at('Costo',n2(R.costs.months[R.keys.indexOf(r.key)].teams[t.id])); rows.push(row); });
  });
  rows.forEach(function(r){ while(r.length<rows[0].length) r.push(''); });
  var csv='﻿'+rows.map(function(r){return r.map(q).join(sep);}).join('\r\n');
  offerFile(safeName(m.name)+'-risultati_'+stamp()+'.csv', csv, 'File CSV');
}
var pendingImport=null;
$('#fileIn').addEventListener('change', function(){
  var fl=[].slice.call(this.files||[]); if(!fl.length) return; var self=this;
  Promise.all(fl.map(function(f){ return new Promise(function(res){ var rd=new FileReader(); rd.onload=function(){ try{ var d=JSON.parse(String(rd.result||'').replace(/^\ufeff/,'')); res(Array.isArray(d)?d:(d.models||(d.nodes?[d]:[]))); }catch(_){ res([]); } }; rd.onerror=function(){ res([]); }; rd.readAsText(f); }); })).then(function(parts){ var all=[].concat.apply([],parts); if(!all.length){ toast('Il file non è un backup valido di questo strumento'); return; } parseImport(JSON.stringify({models:all})); self.value=''; });
});
function parseImport(text){
  try{
    var t=String(text).replace(/^\ufeff/,'').trim(), a=t.indexOf('{'), a2=t.indexOf('['); if(a<0||(a2>=0&&a2<a)) a=a2;
    var d=JSON.parse(a>0?t.slice(a):t), list=Array.isArray(d)?d:(d.models||(d.nodes?[d]:null));
    if(!list||!list.length) throw new Error('vuoto');
    pendingImport=list.map(normModel);
    openModal('Importa '+pendingImport.length+(pendingImport.length===1?' modello':' modelli'), '<p class="note" style="margin:0">'+pendingImport.map(function(x){return '«'+esc(x.name)+'»';}).join(', ')+'</p><p class="note" style="margin:0">Vuoi aggiungerli a quelli esistenti o sostituire tutto?</p>', '<button class="btn" data-act="modal-close">Annulla</button><button class="btn" data-act="import-replace">Sostituisci tutto</button><button class="btn primary" data-act="import-add">Aggiungi</button>');
  }catch(e){ toast('Il testo non è un backup valido di questo strumento'); }
}
function doImport(replace){
  if(!pendingImport) return; var list=pendingImport; pendingImport=null; closeModal();
  commit(function(){
    list.forEach(function(x){ if(S.models.some(function(y){return y.id===x.id;})) x.id=uid('m'); });
    S.models = replace ? list : S.models.concat(list); S.activeId=list[0].id; UI.sel=null; UI.month=0;
  }, null);
  toast(list.length+(list.length===1?' modello importato':' modelli importati'),'Annulla',undo);
  setTimeout(zoomFit,0);
}

