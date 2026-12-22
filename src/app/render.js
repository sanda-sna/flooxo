/* ---------- rendering ---------- */
var newerWarned={};
function render(){
  S.models.forEach(function(x){ if(!x.saved){ x.saved=PMCore.scenarioContent(normModel(x)); x.scenario=normScenario(x.scenario); } });
  var m=cur(); validateSel();
  if(isNewerSchema(m) && !newerWarned[m.id]){ newerWarned[m.id]=1; setTimeout(function(){ toast('«'+m.name+'» è stato salvato da una versione più recente dell\'app: i dati che questa versione non conosce vengono conservati, ma aggiorna l\'app appena puoi'); },0); } R = simulate(m); R.costs = computeCosts(m,R); try{ VCHK=validate(m,R); }catch(err){ VCHK=[]; if(window.console) console.error(err); }
  var a=document.activeElement, info=null;
  if(a && a.dataset && a.dataset.k){ var reg=a.closest('[data-region]'); info={k:a.dataset.k, reg:reg?reg.dataset.region:null, v:a.value, s:null, e:null}; try{ info.s=a.selectionStart; info.e=a.selectionEnd; }catch(_){} }
  var scrolls = $$('[data-scroll]').map(function(el){ return {id:el.dataset.scroll, l:el.scrollLeft, t:el.scrollTop}; });
  var inspScroll = $('#inspector').scrollTop;
  renderMainBar(); renderHeader(); renderKpis(); renderCanvas(); renderInspector(); renderBottom(); animControls();
  layoutMain(); $('#inspector').scrollTop = inspScroll;
  scrolls.forEach(function(s){ var el=$('[data-scroll="'+s.id+'"]'); if(el){ el.scrollLeft=s.l; el.scrollTop=s.t; } });
  if(info){
    var root = info.reg ? $('[data-region="'+info.reg+'"]') : document;
    var el = root && root.querySelector('[data-k="'+CSS.escape(info.k)+'"]');
    if(el){ if(el.tagName==='INPUT' && el.type!=='checkbox' && !skipValueRestore) el.value=info.v; el.focus({preventScroll:true}); try{ if(info.s!=null) el.setSelectionRange(info.s,info.e); }catch(_){} }
  }
}
function renderHeader(){
  var sel=$('#modelSel');
  sel.innerHTML = S.models.map(function(m){ return '<option value="'+esc(m.id)+'"'+(m.id===S.activeId?' selected':'')+'>'+esc(m.name||'Senza nome')+(scenarioDirty(m)?' •':'')+'</option>'; }).join('');
  renderScBar();
  renderStatus();
  $('#bUndo').disabled = !undoStack.length; $('#bRedo').disabled = !redoStack.length;
  $('[data-act="model-del"]').disabled = S.models.length<2;
  var m=cur(), ms=$('#monthSel');
  ms.innerHTML = R.keys.map(function(k,i){ return '<option value="'+i+'"'+(i===UI.month?' selected':'')+'>'+mLabel(k)+'</option>'; }).join('');
  $('#zoomv').textContent = Math.round(UI.zoom*100)+'%';
}
function renderScBar(){
  var m=cur(), el=$('#scBar'); if(!el||!m) return; var d=scenarioDirty(m), at=m.scenario&&m.scenario.savedAt;
  el.innerHTML = d
    ? '<span class="scst dirty" title="Le modifiche sono al sicuro, ma lo scenario salvato non è ancora cambiato">Modifiche non salvate</span><button class="btn sm primary" data-act="sc-save" title="Salva le modifiche in questo scenario (Ctrl+S)">Salva</button><button class="btn sm" data-act="sc-saveas" title="Crea un nuovo scenario con le modifiche attuali">Salva come nuovo…</button>'+(m.saved?'<button class="btn sm ghost" data-act="sc-revert" title="Torna all\'ultima versione salvata di questo scenario">Annulla modifiche</button>':'')
    : '<span class="scst">'+(at?'Scenario salvato '+fmtTs(at):'Scenario salvato')+'</span><button class="btn sm" data-act="sc-saveas" title="Crea un nuovo scenario partendo da questo">Salva come nuovo…</button>';
}
function scSave(m){ var nm=m.name; commit(function(){ markSaved(m); }, null); toast('Scenario «'+nm+'» salvato'); }
function scRevert(m){ if(!m.saved) return; var nm=m.name, id=m.id; commit(function(){ var i=S.models.findIndex(function(x){ return x.id===id; }); if(i>=0) S.models[i]=revertedCopy(S.models[i]); UI.sel=null; }, null); toast('«'+nm+'» è tornato all\'ultima versione salvata','Annulla',undo); }
function scSaveAsModal(){
  var m=cur(), d=scenarioDirty(m), base=String(m.name||'Scenario').replace(/ – variante( \d+)?$/,''), nm=base+' – variante', i=2; while(S.models.some(function(x){ return x.name===nm; })){ nm=base+' – variante '+i; i++; }
  openModal('Salva come nuovo scenario',
    '<div class="field wide"><label for="scName">Nome del nuovo scenario</label><input type="text" id="scName" value="'+esc(nm)+'"></div>'+
    '<div class="field wide"><label for="scNote">Nota<small>facoltativa: cosa cambia rispetto a «'+esc(m.name)+'»</small></label><input type="text" id="scNote" value=""></div>'+
    (d&&m.saved?'<label class="chk"><input type="checkbox" id="scKeep" checked> Lascia «'+esc(m.name)+'» com\'era all\'ultimo salvataggio</label><div class="hint" style="margin-top:-6px">Le modifiche fatte finora vanno solo nel nuovo scenario.</div>':''),
    '<button class="btn" data-act="modal-close">Annulla</button><button class="btn primary" data-act="sc-saveas-ok">Crea scenario</button>');
  setTimeout(function(){ var f=$('#scName'); if(f){ f.focus(); f.select(); } },0);
}
function scSaveAs(){
  var m=cur(), name=(($('#scName')||{}).value||'').trim()||(m.name+' – variante'), note=(($('#scNote')||{}).value||'').trim(), keep=!!($('#scKeep')&&$('#scKeep').checked), srcId=m.id;
  var W=normModel(clone(m)); W.id=uid('m'); W.name=name; W.scenario={note:note, base:srcId, savedAt:null}; markSaved(W);
  commit(function(){ var i=S.models.findIndex(function(x){ return x.id===srcId; }); if(keep && i>=0) S.models[i]=revertedCopy(S.models[i]); S.models.splice(i+1,0,W); S.activeId=W.id; UI.sel=null; }, null);
  closeModal(); toast('Creato lo scenario «'+name+'»'+(keep?': «'+m.name+'» è rimasto com\'era':''));
}
function delivered(m,Rm){ var hasOut=m.nodes.some(function(n){ return n.type==='output'; }), t=0; Rm.months.forEach(function(r){ m.nodes.forEach(function(n){ var x=r.nodes[n.id]; if(n.type==='output') t+=x.inflow; else if(!hasOut && x.exit) t+=x.exit; }); }); return t; }
function scListModal(){ render(); }
function paneScn(){
  var rows=S.models.map(function(mm){ var Rm=simulate(mm), c=computeCosts(mm,Rm), o=optMetrics(mm,Rm); return {m:mm, o:o, cost:c.any?c.total:null, del:delivered(mm,Rm), dirty:scenarioDirty(mm)}; });
  function best(get, low){ var v=rows.map(get).filter(function(x){ return x!=null && isFinite(x); }); if(v.length<2) return null; return low?Math.min.apply(null,v):Math.max.apply(null,v); }
  var bDel=best(function(r){return r.del;},false), bBl=best(function(r){return r.o.blEnd;},true), bCr=best(function(r){return r.o.crit;},true), bLt=best(function(r){return r.o.lt;},true), bCo=best(function(r){return r.cost;},true);
  function td(v, b, txt){ return '<td class="num'+(b!=null&&v!=null&&Math.abs(v-b)<1e-9?' best':'')+'">'+txt+'</td>'; }
  var body='<div class="hint">Ogni scenario ha una versione salvata; le modifiche non salvate sono segnate con •. Gli indicatori sono calcolati sullo stato attuale; in verde il valore migliore.</div>'+
    '<div class="tscroll"><table class="grid sctab" style="width:100%"><thead><tr><th class="l">Scenario</th><th class="l">Nota</th><th class="l">Salvato</th><th>Consegnati</th><th>Backlog fine</th><th>Mesi-fase oltre soglia</th><th>Lead time</th><th>Costo totale</th><th></th></tr></thead><tbody>'+
    rows.map(function(r){ var mm=r.m, sc=mm.scenario||{}, baseM=sc.base?S.models.filter(function(x){ return x.id===sc.base; })[0]:null;
      return '<tr'+(mm.id===S.activeId?' class="active"':'')+'><td class="l"><input type="text" data-k="sc.'+esc(mm.id)+'.name" value="'+esc(mm.name)+'" aria-label="Nome scenario">'+(baseM?'<div class="hint">da «'+esc(baseM.name)+'»</div>':'')+'</td>'+
        '<td class="l"><input type="text" data-k="sc.'+esc(mm.id)+'.note" value="'+esc(sc.note||'')+'" placeholder="Aggiungi una nota" aria-label="Nota scenario"></td>'+
        '<td class="l">'+(r.dirty?'<span class="scst dirty">• non salvato</span>':'')+(sc.savedAt?'<div class="hint">'+fmtTs(sc.savedAt)+'</div>':'')+'</td>'+
        td(r.del,bDel,fmt(r.del))+td(r.o.blEnd,bBl,fmt(r.o.blEnd))+td(r.o.crit,bCr,fmt(r.o.crit))+td(r.o.lt,bLt,r.o.lt==null?'–':fgg(r.o.lt))+td(r.cost,bCo,r.cost==null?'–':money(r.cost,mm))+
        '<td class="l"><button class="btn sm" data-act="sc-open" data-id="'+esc(mm.id)+'">Apri</button> <button class="btn sm ghost" data-act="sc-export" data-id="'+esc(mm.id)+'" title="Scarica solo questo scenario (.json)">⬇</button> <button class="btn sm ghost danger" data-act="sc-del" data-id="'+esc(mm.id)+'"'+(S.models.length<2?' disabled':'')+' title="Elimina lo scenario">✕</button></td></tr>'; }).join('')+
    '</tbody></table></div>';
  return '<div class="pane-tools"><button class="btn" data-act="sc-saveas-from-list">Salva lo scenario attivo come nuovo…</button><button class="btn" data-act="model-dup">Duplica lo scenario attivo</button><button class="btn" data-act="model-new">+ Nuovo scenario vuoto</button></div>'+body;
}
function phases(m){ var g=R.g; return g.order.map(function(id){return g.byId[id];}).filter(function(n){return n.type==='phase';}); }
function isPhotoName(n){ return /(photo|foto)/i.test(n.name||''); }
function isPostName(n){ return /^\s*post\b/i.test(n.name||''); }
function depthPhaseIds(m, kind){
  var field = kind==='post' ? 'depthPostPhases' : 'depthPhases', rule = kind==='post' ? isPostName : isPhotoName;
  var ids=m.nodes.filter(function(n){return n.type==='phase';}).map(function(n){return n.id;});
  if(Array.isArray(m[field])) return m[field].filter(function(id){ return ids.indexOf(id)>=0; });
  return m.nodes.filter(function(n){ return n.type==='phase' && rule(n); }).map(function(n){return n.id;});
}
function depthCalc(m,R){
  // theoretical flow: only the arrows' % split, no capacity limits, no initial backlog
  var ph=depthPhaseIds(m,'photo'), pp=depthPhaseIds(m,'post'), ins=m.nodes.filter(function(n){return n.type==='input';});
  var T=JSON.parse(JSON.stringify(m)); T.nodes.forEach(function(n){ if(n.type==='phase'){ n.capMode='unlimited'; n.backlog0=0; n.buffer=0; n.bufferByMonth={}; } });
  var RT=simulate(T), sum=function(r,ids){ return ids.reduce(function(a,id){ return a+(r.nodes[id]?r.nodes[id].inflow:0); },0); };
  var months=RT.months.map(function(r){ var photo=sum(r,ph), post=sum(r,pp), arr=ins.reduce(function(a,n){ return a+r.nodes[n.id].inflow; },0);
    return {photo:photo, post:post, arr:arr, depth:photo>0?arr/photo:null, depthPost:post>0?arr/post:null, elim:post>0?1-photo/post:null}; });
  var photo=months.reduce(function(a,x){return a+x.photo;},0), post=months.reduce(function(a,x){return a+x.post;},0), arr=months.reduce(function(a,x){return a+x.arr;},0);
  return {ids:ph, postIds:pp, months:months, photo:photo, post:post, arr:arr, depth:photo>0?arr/photo:null, depthPost:post>0?arr/post:null, elim:post>0?1-photo/post:null};
}
function fdepth(v){ return v==null||!isFinite(v)?'–':new Intl.NumberFormat('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v); }
function renderKpis(){
  var m=cur(), last=R.months[R.months.length-1], mo=R.months[UI.month];
  var totIn=0, totOut=0, hasOutput=m.nodes.some(function(n){return n.type==='output';});
  R.months.forEach(function(r){ m.nodes.forEach(function(n){ var x=r.nodes[n.id]; if(n.type==='input') totIn+=x.inflow; if(n.type==='output') totOut+=x.inflow; if(!hasOutput && x.exit) totOut+=x.exit; }); });
  var ph = phases(m), b0=0, bE=0, worst=null;
  ph.forEach(function(n){ b0+=+n.backlog0||0; var x=last.nodes[n.id]; bE+=x.bEnd; if(n.capMode!=='unlimited' && x.bEnd>0.5 && phaseStatus(x,m)!=='ok' && (!worst || x.bdays>worst.x.bdays)) worst={n:n,x:x}; });
  var avail=0, need=0; ph.forEach(function(n){ var x=mo.nodes[n.id]; if(n.capMode==='calc'){ avail+=x.fte; need+=x.need; } });
  var lastK = R.keys[R.keys.length-1], curK=R.keys[UI.month];
  var dB = bE-b0, wst = worst ? phaseStatus(worst.x,m) : 'ok';
  var html = '';
  html += kpi('Ingressi totali', fmt(totIn), R.keys.length+' mesi · '+mLabel(R.keys[0])+' – '+mLabel(lastK)+' · '+esc(m.unit), '', 'volumi-mensili');
  html += kpi(hasOutput?'Consegnati':'Usciti dal flusso', fmt(totOut), totIn>0 ? fpct(totOut/totIn)+' degli ingressi' : '–', '', 'output-consegnato');
  html += kpi('Backlog a fine '+mLabel(lastK), fmt(bE), '<span class="'+(dB>0.5?'up':(dB<-0.5?'down':''))+'">'+signed(dB)+'</span> vs iniziale ('+fmt(b0)+')', bE<0.5?'ok':(dB>0?'crit':'warn'), 'coda-backlog');
  html += kpi('Fase più in ritardo', worst?esc(worst.n.name):'Nessuna', worst ? fmtS(worst.x.bdays)+' gg di backlog · '+fmt(worst.x.bEnd)+' '+esc(m.unit) : 'Nessun backlog a fine periodo', worst?wst:'ok', worst?(wst==='crit'?'coda-critica':(wst==='warn'?'coda-attenzione':'coda-in-linea')):'coda-in-linea');
  html += kpi('FTE · '+mLabel(curK), fmtS(avail)+' <span style="font-size:15px;color:var(--muted);font-weight:500">disponibili</span>', fmtS(need)+' necessari · gap '+(avail-need>=0?'+':'−')+fmtS(Math.abs(avail-need))+(supportTeams(m).length?' · +'+fmtS(supportTotal(m,curK))+' di supporto':''), (avail+1e-9<need)?'warn':'', 'team-interno');
  var outsN=m.nodes.filter(function(n){return n.type==='output';}), sw=0, sv=0, inf=false, ltCur=null, wC=0, vC=0;
  R.months.forEach(function(r,i){ outsN.forEach(function(n){ var x=r.nodes[n.id]; if(x.ltCum==null||x.inflow<=0) return; if(!isFinite(x.ltCum)){ inf=true; return; } sw+=x.inflow; sv+=x.inflow*x.ltCum; if(i===UI.month){ wC+=x.inflow; vC+=x.inflow*x.ltCum; } }); });
  var ltAvg = inf ? Infinity : (sw>0 ? sv/sw : null); ltCur = wC>0 ? vC/wC : null;
  var dp=depthCalc(m,R), dm=dp.months[UI.month];
  html += kpi('Depth POST', dp.postIds.length?fdepth(dp.depthPost):'–', dp.postIds.length ? (fmt(dp.arr)+' arrivi ÷ '+fmt(dp.post)+' in POST · '+mLabel(curK)+': '+fdepth(dm.depthPost)) : 'Nessuna fase POST: scegline nei parametri del modello', '', 'fase-interna');
  html += kpi('Depth', dp.ids.length?fdepth(dp.depth):'–', dp.ids.length ? ((dp.postIds.length&&dp.elim!=null?fpct(dp.elim)+' eliminati dopo POST · ':'')+fmt(dp.arr)+' arrivi ÷ '+fmt(dp.photo)+' foto · '+mLabel(curK)+': '+fdepth(dm.depth)) : 'Nessuna fase foto: scegline nei parametri del modello', '', 'fase-interna');
  html += kpi('Lead time end-to-end', outsN.length?fgg(ltAvg):'–', outsN.length ? ('media periodo · '+mLabel(curK)+': '+fgg(ltCur)) : 'Aggiungi un Output per calcolarlo', '', 'mese-corrente');
  if(R.costs && R.costs.any){ var cmo=R.costs.months[UI.month]; html += kpi('Costo totale', money(R.costs.total,m), (totOut>0 ? money(R.costs.total/totOut,m,2)+' per '+esc(m.unit)+(hasOutput?' consegnato':' uscito')+' · ' : '')+mLabel(curK)+': '+money(cmo.total,m), '', ''); }
  $('#kpis').innerHTML = html; $('#kpis').classList.toggle('k9', !!(R.costs && R.costs.any));
}
function kpi(l,v,s,st,ic){ return '<div class="kpi'+(st?' st-'+st:'')+'"><div class="kpi-l">'+(ic?iconImg(ic,'ic sm'):'')+l+'</div><div class="kpi-v">'+v+'</div><div class="kpi-s" title="'+esc(String(s).replace(/<[^>]*>/g,''))+'">'+s+'</div></div>'; }


/* ---------- sezioni principali: Map, Control, Scenari, Risultati + barra fissa con gli indicatori chiave ---------- */
function renderMainBar(){
  var m=cur(), last=R.months[R.months.length-1], bE=0;
  phases(m).forEach(function(n){ bE+=last.nodes[n.id].bEnd; });
  var costs=R.costs, vAct=VCHK.filter(function(f){ return !f.ignored; }), vW=worstSev(vAct);
  var tabs=MAIN_TABS.map(function(t){ return '<button class="mtab" data-act="main" data-main="'+t[0]+'" aria-selected="'+(UI.main===t[0])+'">'+t[1]+'</button>'; }).join('');
  var costTxt=(costs&&costs.any)?money(costs.total,m):'–';
  $('#mainBar').innerHTML='<div class="mtabs" role="tablist">'+tabs+'</div><div class="mstats">'+
    '<span class="mstat" title="Costo totale del periodo"><small>Costo totale</small><b>'+costTxt+'</b></span>'+
    '<span class="mstat" title="Backlog complessivo a fine periodo"><small>Backlog finale</small><b>'+fmt(bE)+'</b></span>'+
    '<button class="mstat mwarn'+(vAct.length?' f-'+vW:'')+'" data-act="tab" data-tab="chk" title="Avvisi del modello: apre le verifiche"><small>Avvisi</small><b>'+vAct.length+'</b></button></div>';
}
function layoutMain(){
  var app=$('#app'); app.className=(app.className||'').replace(/\b(v-\w+|nosel)\b/g,'').trim()+' v-'+UI.main+(UI.sel?'':' nosel');
  var insp=$('#inspector'), side=$('#ctlSide'), work=$('.work');
  if(UI.main==='control'){ if(insp.parentNode!==side) side.appendChild(insp); }
  else if(insp.parentNode!==work){ work.appendChild(insp); }
}
