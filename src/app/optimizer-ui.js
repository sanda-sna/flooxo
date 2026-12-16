/* ---------- FTE optimizer ---------- */
var OPT={running:false, stop:false, last:null}, SOLVER=null;
/* solver HiGHS (programmazione lineare intera), incluso nel file: il modulo compresso si decomprime solo la prima volta che serve */
function ensureSolver(){
  if(SOLVER) return Promise.resolve(SOLVER);
  var el=document.getElementById('pm-highs-wasm'), fac=window.__highsFactory;
  if(!el||!fac) return Promise.reject(new Error('solver non incluso in questa versione'));
  var bin=atob(el.textContent.replace(/\s+/g,'')), u8=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
  if(typeof DecompressionStream==='undefined') return Promise.reject(new Error('il browser non supporta la decompressione'));
  return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    .then(function(buf){ return fac({instantiateWasm:function(info, receive){ WebAssembly.instantiate(buf, info).then(function(r){ receive(r.instance); }); return {}; }}); })
    .then(function(h){ SOLVER=function(lp,o){ return h.solve(lp,o); }; return SOLVER; });
}
var OPT_PRESETS = {
  backlog:{label:'Backlog minimo', set:function(s){ s.obj={bl:{on:true,w:'M'}}; s.noCrit=true; s.target=false; }},
  cost:{label:'Costo minimo, backlog sotto controllo', set:function(s){ s.obj=(R.costs&&R.costs.any)?{cost:{on:true,w:'H'}}:{fte:{on:true,w:'H'}}; s.noCrit=true; s.target=true }},
  ext:{label:'Meno volume all\'esterno', set:function(s){ s.obj={ext:{on:true,w:'H'},bl:{on:true,w:'L'}}; s.noCrit=true; s.target=false; }}
};
function optObjSummary(s){ return OPT_OBJECTIVES.filter(function(o){ return s.obj[o[0]]&&s.obj[o[0]].on; }).map(function(o){ return o[1].toLowerCase(); }).join(' + ')||'solo rispetto dei vincoli'; }
function optRead(){
  var s=optDefaults(); s.obj={};
  OPT_OBJECTIVES.forEach(function(o){ var c=$('#optObj-'+o[0]); if(c&&c.checked) s.obj[o[0]]={on:true, w:($('#optW-'+o[0])||{}).value||'M'}; });
  s.noCrit=!!($('#optNoCrit')||{}).checked; s.target=!!($('#optTarget')||{}).checked;
  var bg=parseNum(($('#optBudget')||{}).value); s.budget=isNaN(bg)||bg<=0?null:bg;
  s.step=parseFloat(($('#optStep')||{}).value)||0.5;
  var mn=parseNum(($('#optMin')||{}).value); s.min=isNaN(mn)?0:mn; var mx=parseNum(($('#optMax')||{}).value); s.max=isNaN(mx)||mx<=0?null:mx;
  s.from=parseInt(($('#optFrom')||{}).value,10)||0;
  $$('.optTag').forEach(function(c){ if(c.checked) s.lockTags[c.value]=true; }); $$('.optLock').forEach(function(c){ if(c.checked) s.lockPhases[c.value]=true; });
  $$('.optTeam').forEach(function(c){ if(!c.checked) s.teams[c.value]=false; });
  return normOpt(s);
}
function optModal(settings){
  if(OPT.running) return;
  var m=cur(), teams=(m.teams||[]).filter(function(t){ return teamCalcPhases(m,t).length>=1 || (t.resMode!=='fixed' && m.nodes.some(function(n){ return n.type==='phase' && (n.capMode==='fixed'||n.capMode==='pool') && teamOf(m,n)===t; })); });
  if(!teams.length){
    openModal('Ottimizza FTE', '<p class="note" style="margin:0">L\'ottimizzazione sposta persone tra le fasi che condividono lo stesso team. Per usarla definisci almeno un team con fasi interne nella scheda «Team» (c\'è il pulsante «Crea team dai nomi già usati»).</p>', '<button class="btn primary" data-act="modal-close">Chiudi</button>');
    return;
  }
  var s=normOpt(settings||m.optSettings), hasCost=!!(R.costs&&R.costs.any), keys=R.keys;
  var ow=function(k){ var d=s.obj[k]; return '<select id="optW-'+k+'" aria-label="Importanza"'+(d?'':' disabled')+'>'+[['H','Alta'],['M','Media'],['L','Bassa']].map(function(o){ return '<option value="'+o[0]+'"'+((d?d.w:'M')===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select>'; };
  var objs=OPT_OBJECTIVES.map(function(o){ var k=o[0], dis=(k==='cost'&&!hasCost); return '<div class="optrow"><label class="chk"><input type="checkbox" id="optObj-'+k+'" data-ui="optObj" data-k2="'+k+'"'+(s.obj[k]?' checked':'')+(dis?' disabled':'')+'> '+esc(o[1])+(dis?' <span class="hint">· inserisci prima i costi</span>':'')+'</label>'+ow(k)+'</div>'; }).join('');
  var tags={}; teams.forEach(function(t){ teamCalcPhases(m,t).forEach(function(n){ if(n.resTag) tags[n.resTag]=1; }); });
  var tagRows=Object.keys(tags).map(function(tg){ return '<label class="chk"><input type="checkbox" class="optTag" value="'+esc(tg)+'"'+(s.lockTags[tg]?' checked':'')+'> Tieni fissi gli FTE delle fasi «'+esc(tg)+'»</label>'; }).join('');
  var tl=teams.map(function(t){ var ph=teamCalcPhases(m,t);
    var ext=m.nodes.some(function(n){ return n.type==='phase' && (n.capMode==='fixed'||n.capMode==='pool') && teamOf(m,n)===t; }), always=(t.resMode!=='fixed')&&(ext||teamCalcPhases(m,t).length>0), lbl=t.resMode==='flex'?'Modificabile: sempre incluso ('+(t.maxAdd>0?'si può ampliare fino a '+t.maxAdd:'nessun massimo impostato')+')':(always?'Automatico: sempre incluso, può aggiungere capacità':'totale FTE fisso, si redistribuiscono le persone tra le fasi');
    return '<div class="optteam"><label class="chk"><input type="checkbox" class="optTeam" value="'+esc(t.id)+'"'+(always?' checked disabled':(s.teams[t.id]===false?'':' checked'))+'> <b>Team «'+esc(t.name)+'»</b> <span class="hint">· '+lbl+'</span></label><div class="optph">'+
      ph.map(function(n){ return '<label class="chk"><input type="checkbox" class="optLock" value="'+esc(n.id)+'"'+(s.lockPhases[n.id]?' checked':'')+'> fissa · '+esc(n.name)+(n.resTag?' <span class="hint">('+esc(n.resTag)+')</span>':'')+'</label>'; }).join('')+'</div></div>'; }).join('');
  var noTags = !Object.keys(tags).length ? '<div class="hint">Per bloccare gruppi di fasi insieme (es. tutti i «Temps») assegna loro lo stesso «Tipo di risorsa» nel pannello della fase.</div>' : '';
  var body='<p class="note" style="margin:0">Il risultato è un <b>nuovo scenario</b>: quello attuale non viene modificato. L\'ottimizzazione risolve <b>un unico problema su tutto il periodo</b> (programmazione lineare intera): sceglie insieme FTE per fase, <b>temps interi</b> nei team «Modificabili» (con curva di apprendimento), <b>capacità aggiunta</b> nei team esterni o a capacità e <b>percentuali di smistamento</b> mese per mese, per ottenere il costo minimo (o gli obiettivi scelti) rispettando capacità, limiti e backlog. Il lead time non si può ottimizzare direttamente: lo vedi nei risultati.</p>'+
    '<div class="optsec"><h4>Parti da una scelta rapida</h4><div class="optpre">'+Object.keys(OPT_PRESETS).map(function(k){ return '<button class="btn sm" data-act="opt-preset" data-p="'+k+'">'+esc(OPT_PRESETS[k].label)+'</button>'; }).join('')+'</div></div>'+
    '<div class="optsec"><h4>Obiettivi <span class="hint">scegline uno o più; l\'importanza decide quanto pesa ciascuno</span></h4>'+objs+'</div>'+
    '<div class="optsec"><h4>Vincoli da rispettare</h4>'+
      '<label class="chk"><input type="checkbox" id="optNoCrit"'+(s.noCrit?' checked':'')+'> Nessuna fase oltre la soglia di backlog ('+fmtS(m.threshold)+' gg)</label>'+
      '<label class="chk"><input type="checkbox" id="optTarget"'+(s.target?' checked':'')+'> Tutte le fasi entro il backlog obiettivo <span class="hint">(più severo del precedente)</span></label>'+
      (hasCost?'<div class="field"><label for="optBudget">Costo totale massimo<small>'+esc(m.currency||'€')+' sul periodo, vuoto = nessun limite</small></label><input type="text" id="optBudget" class="num" inputmode="decimal" value="'+(s.budget!=null?toIn(s.budget):'')+'"></div>':'')+
      '<div class="field"><label for="optMin">Minimo per fase<small>FTE</small></label><input type="text" id="optMin" class="num" inputmode="decimal" value="'+toIn(s.min)+'"></div>'+
      '<div class="field"><label for="optMax">Massimo per fase<small>FTE, vuoto = nessun limite</small></label><input type="text" id="optMax" class="num" inputmode="decimal" value="'+(s.max!=null?toIn(s.max):'')+'"></div>'+
      '<div class="field"><label for="optFrom">Ottimizza dal mese<small>i mesi prima restano come sono</small></label><select id="optFrom">'+keys.map(function(k,i){ return '<option value="'+i+'"'+(s.from===i?' selected':'')+'>'+mLabel(k)+'</option>'; }).join('')+'</select></div>'+
      '<div class="field"><label for="optStep">Passo degli FTE<small>gli FTE di ogni fase sono multipli di questo valore</small></label><select id="optStep"><option value="1"'+(s.step===1?' selected':'')+'>1 FTE (persone intere)</option><option value="0.5"'+(s.step===0.5?' selected':'')+'>0,5 FTE</option></select></div>'+
    '</div>'+
    '<div class="optsec"><h4>Cosa non toccare</h4>'+tagRows+noTags+'<div class="hint" style="margin-top:2px">Spunta «fissa» per tenere ferma una singola fase; togli la spunta al team per escluderlo.</div>'+tl+'</div>';
  openModal('Ottimizza gli FTE', body, '<button class="btn" data-act="modal-close">Annulla</button><button class="btn primary" data-act="opt-run">Crea scenario ottimizzato</button>');
  var md=$('#modalRoot .modal'); if(md) md.classList.add('wide');
}
function optPreset(k){ var s=optRead(); OPT_PRESETS[k].set(s); optModal(normOpt(s)); }
function optRun(){
  var src=cur(), s=optRead(), sel=$$('.optTeam').filter(function(c){ return c.checked; }).map(function(c){ return c.value; });
  if(!sel.length){ toast('Scegli almeno un team'); return; }
  src.optSettings=s; saveDraft();
  OPT.running=true; var t0=performance.now();
  openModal('Calcolo dell\'ottimo…', '<div class="optbar"><i id="optFill" style="width:100%;opacity:.35"></i></div><div class="note" id="optInfo">Preparazione del solver…</div>', '');
  ensureSolver().then(function(solve){
    var inf=$('#optInfo'); if(inf) inf.textContent='Calcolo in corso su tutto il periodo (al massimo 20 secondi)…';
    setTimeout(function(){
      var res; try{ res=optExact(src, s, sel, solve, {timeLimit:20}); }catch(err){ res={failed:true, status:String(err&&err.message||err)}; }
      end(res);
    }, 80);
  }).catch(function(err){ OPT.running=false; closeModal(); openModal('Solver non disponibile', '<p class="note" style="margin:0">Non riesco ad avviare il calcolo ('+esc(String(err&&err.message||err))+'). Serve un browser recente (Chrome, Edge, Safari o Firefox aggiornati).</p>', '<button class="btn primary" data-act="modal-close">Chiudi</button>'); });
  function end(res){
    OPT.running=false;
    if(res.empty){ closeModal(); openModal('Niente da ottimizzare', '<p class="note" style="margin:0">Con le scelte fatte non c\'è niente che si possa variare: scegli almeno un team con fasi interne, un team impostato su «Modificabili» oppure uno smistamento.</p>', '<button class="btn primary" data-act="modal-close">Chiudi</button>'); return; }
    if(res.failed){ closeModal(); openModal('Calcolo non riuscito', '<p class="note" style="margin:0">Il solver non ha trovato una soluzione (stato: '+esc(res.status||'sconosciuto')+'). Prova a ridurre il periodo, a togliere qualche vincolo o a usare passi di 1 FTE.</p>', '<button class="btn primary" data-act="modal-close">Chiudi</button>'); return; }
    var early=res.early, W=res.W, before=res.before, after=res.after, changes=res.changes;
    if(!changes.length){ closeModal(); openModal('Nessun miglioramento trovato', '<p class="note" style="margin:0">Con gli obiettivi e i vincoli scelti la distribuzione attuale degli FTE è già la migliore che ho trovato. Prova con spostamenti più piccoli, lascia variare il totale del team, togli qualche blocco o cambia obiettivo.</p>', '<button class="btn" data-act="opt-again">Cambia le scelte</button><button class="btn primary" data-act="modal-close">Chiudi</button>'); return; }
    var base=src.name.replace(/ – FTE ottimizzati( \(\d+\))?$/,'')+' – FTE ottimizzati', nm=base, i=2; while(S.models.some(function(x){return x.id!==src.id&&x.name===nm;})||S.models.some(function(x){return x.name===nm;})){ nm=base+' ('+i+')'; i++; }
    W.id=uid('m'); W.name=nm; W.ignored={}; W.optSettings=s; W.scenario={note:'Creato da «Ottimizza FTE»: '+optObjSummary(s), base:src.id, savedAt:null}; markSaved(W);
    var srcId=src.id;
    commit(function(){ var idx=S.models.findIndex(function(x){return x.id===srcId;}); S.models.splice(idx+1,0,W); }, null);
    OPT.last={id:W.id, srcId:srcId};
    var cu=esc(src.currency||'€');
    var row=function(l,a,b,f){ var dlt=(a==null||b==null)?null:(b-a), good=(dlt==null||Math.abs(dlt)<1e-9)?null:dlt<0; return '<tr><td class="l">'+l+'</td><td>'+f(a)+'</td><td><b>'+f(b)+'</b></td><td class="'+(good===null?'':(good?'c-ok':'c-crit'))+'">'+(dlt==null?'–':(Math.abs(dlt)<1e-9?'=':((dlt>0?'+':'−')+f(Math.abs(dlt)))))+'</td></tr>'; };
    var tbl='<table class="grid" style="width:100%"><thead><tr><th class="l">Indicatore</th><th>Attuale</th><th>Ottimizzato</th><th>Differenza</th></tr></thead><tbody>'+
      (before.cost!=null?row('Costo totale ('+cu+')', before.cost, after.cost, function(v){return fmt(v);}):'')+
      row('Mesi-fase oltre soglia', before.crit, after.crit, function(v){return fmt(v);})+
      row('Mesi-fase in attenzione', before.warn, after.warn, function(v){return fmt(v);})+
      row('Backlog a fine periodo ('+esc(src.unit)+')', before.blEnd, after.blEnd, function(v){return fmt(v);})+
      row('Volume mandato all\'esterno dagli smistamenti ('+esc(src.unit)+')', before.ext, after.ext, function(v){return fmt(v);})+
      row('Lead time end-to-end', before.lt, after.lt, function(v){return v==null?'–':fgg(v);})+
      row('FTE impiegati (somma dei mesi)', before.fte, after.fte, function(v){return fmt(v,1);})+'</tbody></table>';
    var chk=res.checks, cl=[];
    if(chk.noCrit!=null) cl.push([chk.noCrit,'Nessuna fase oltre la soglia di backlog'+(chk.noCrit?'':' ('+after.crit+' mesi-fase ancora oltre)')]);
    if(chk.target!=null) cl.push([chk.target,'Tutte le fasi entro il backlog obiettivo'+(chk.target?'':' ('+(after.crit+after.warn)+' mesi-fase ancora fuori)')]);
    if(chk.budget!=null) cl.push([chk.budget,'Costo totale entro '+fmt(s.budget)+' '+cu]);
    var notesH=(res.notes&&res.notes.length)?'<div class="optsec"><h4>Da sapere</h4>'+res.notes.map(function(h){ return '<div class="hint">'+esc(h)+'</div>'; }).join('')+'</div>':'';
    var solvH='<div class="hint">'+(early?'Soluzione migliore trovata entro il tempo massimo':'Ottimo trovato')+' in '+(res.solver.ms/1000).toFixed(1).replace('.',',')+' s · '+NF0.format(res.solver.vars)+' variabili, di cui '+NF0.format(res.solver.ints)+' intere.</div>';
    var hintH=(res.hints&&res.hints.length)?'<div class="optsec"><h4>Perché resta del backlog</h4>'+res.hints.map(function(h){ return '<div class="hint">'+esc(h)+'</div>'; }).join('')+'</div>':'';
    var chkH=cl.length?'<div class="optsec"><h4>Vincoli</h4>'+cl.map(function(c){ return '<div class="'+(c[0]?'c-ok':'c-crit')+'">'+(c[0]?'✓':'✗')+' '+esc(c[1])+'</div>'; }).join('')+(cl.some(function(c){return !c[0];})?'<div class="hint">Non è stato possibile rispettare tutti i vincoli con le risorse a disposizione: prova ad ammettere una variazione del totale del team o a togliere dei blocchi.</div>':'')+'</div>':'';
    var ch='<div class="tscroll" style="max-height:220px"><table class="grid" style="width:100%"><thead><tr><th class="l">Fase</th><th class="l">Spostamenti (attuale → ottimizzato)</th></tr></thead><tbody>'+
      changes.map(function(c){ return '<tr><td class="l"><b>'+esc(c.name)+'</b><br><span class="hint">'+esc(c.team)+'</span></td><td class="l" style="white-space:normal">'+c.c.map(function(z){ return mLabel(z[0])+': '+fmtS(z[1])+' → <b>'+fmtS(z[2])+'</b>'; }).join(' · ')+'</td></tr>'; }).join('')+'</tbody></table></div>';
    openModal('Scenario «'+nm+'» creato', '<div class="hint" style="margin:0">Obiettivi: '+esc(optObjSummary(s))+'</div>'+(early?'<p class="note warn" style="margin:0">Il calcolo si è fermato al tempo massimo: lo scenario contiene la soluzione migliore trovata, che potrebbe non essere l\'ottimo.</p>':'')+tbl+chkH+hintH+notesH+solvH+'<div class="hint">Le fasi ottimizzate passano a «FTE fissi» con i valori mese per mese.'+' Il totale degli FTE di ogni team resta invariato: cambiano solo le persone tra le fasi, i temps e la capacità aggiunta nei team «Modificabili».'+'</div>'+ch,
      '<button class="btn" data-act="modal-close">Resta sul modello attuale</button><button class="btn primary" data-act="opt-open">Apri lo scenario ottimizzato</button>');
    var md=$('#modalRoot .modal'); if(md) md.classList.add('wide');
  }
}
