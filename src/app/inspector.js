/* ----- inspector ----- */
function money(v, m, d){ return fmt(v, d)+' '+esc((m||cur()).currency||'€'); }
function costUnit(mode, m){ return mode==='fte' ? 'per FTE al mese' : (mode==='item' ? 'per '+esc(m.unit)+' lavorato' : (mode==='month' ? 'al mese' : '')); }
function costFields(m, n){
  var t=teamOf(m,n), tm=costModeOf(t), inh=t&&!isSupportTeam(t)&&(tm==='fte'||tm==='item'), cm=costModeOf(n), k=R.keys[UI.month];
  var opts=[['none', inh ? 'Usa il costo del team «'+esc(t.name)+'»' : 'Nessun costo'],['fte','Per FTE al mese'],['item','Per '+esc(m.unit)+' lavorato'],['month','Fisso al mese']];
  var h='<div class="field wide"><label for="f-n.'+n.id+'.costMode">Costo<small>importo inserito da te</small></label><select id="f-n.'+n.id+'.costMode" data-k="n.'+n.id+'.costMode">'+opts.map(function(o){ return '<option value="'+o[0]+'"'+(cm===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select></div>';
  if(cm!=='none') h+=fld('Importo','n.'+n.id+'.cost',toIn(n.cost),{small:esc(m.currency||'€')+' '+costUnit(cm,m)+', valore base', mspec:{prefix:'nm', id:n.id, field:'costByMonth', map:n.costByMonth, ph:function(){ return toIn(n.cost); }}});
  else if(inh) h+='<div class="hint">Costo del team: '+money(tsAt(t,'cost',k),m,2)+' '+costUnit(tm,m)+' in '+mLabel(k)+'. Si modifica nella scheda «Team».</div>';
  var ru=costRule(m,n);
  if(ru && ru.mode==='fte' && n.capMode!=='calc') h+='<div class="hint">Questa fase non usa FTE: con il costo per FTE il suo costo resta 0.</div>';
  return h;
}
function teamCostRow(m, t){
  var cm=costModeOf(t), cap=isCapTeam(t), cu=esc(m.currency||'€');
  var opts=[['none','Nessun costo']].concat(cap?[]:[['fte','Costo per FTE al mese']]).concat(isSupportTeam(t)?[]:[['item','Costo per '+esc(m.unit)+' lavorato']]).concat([['month','Costo fisso al mese']]);
  var sel='<select class="capsel" data-k="tm.'+t.id+'.costMode" aria-label="Tipo di costo del team">'+opts.map(function(o){ return '<option value="'+o[0]+'"'+(cm===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select>';
  var h='<tr class="sub"><td class="rowh">Costo</td><td class="l">'+sel+(cm!=='none'?' <input type="text" class="num" inputmode="decimal" data-k="tm.'+t.id+'.cost" value="'+toIn(t.cost)+'" style="width:72px" aria-label="Costo base del team"> '+cu:'')+'</td>'+
    R.keys.map(function(k){ if(cm==='none') return '<td></td>'; var v=mv(t.costByMonth,k); return '<td><input type="text" class="num'+(v!=null?' ovr':'')+'" inputmode="decimal" data-k="tmx.'+t.id+'.costByMonth.'+k+'" value="'+(v!=null?toIn(v):'')+'" placeholder="'+toIn(t.cost)+'" aria-label="Costo '+esc(t.name)+' '+mLabel(k)+'"></td>'; }).join('')+'</tr>';
  if(cm!=='none' && R.costs){
    h+='<tr class="tot"><td class="rowh">Costo del team ('+cu+')</td><td class="l"><span class="hint">'+(cm==='month'?'importo fisso del team':isSupportTeam(t)?'FTE dal rapporto × costo':'fasi che usano il costo del team'+(cm==='fte'?' + FTE non allocati':''))+'</span></td>'+
      R.costs.months.map(function(mo){ var s=mo.teams[t.id]||0; m.nodes.forEach(function(n){ if(n.type!=='phase') return; var ru=costRule(m,n); if(ru && ru.src==='team' && ru.team===t) s+=mo.nodes[n.id]||0; }); return '<td>'+fmt(s)+'</td>'; }).join('')+'</tr>';
  }
  return h;
}
function fld(label, k, val, opts){
  opts=opts||{};
  var ph = opts.ph!=null ? ' placeholder="'+esc(opts.ph)+'"' : '';
  return '<div class="field'+(opts.wide?' wide':'')+'"><label for="f-'+esc(k)+'">'+label+(opts.small?'<small>'+opts.small+'</small>':'')+'</label>'+
    '<input type="text" id="f-'+esc(k)+'" data-k="'+esc(k)+'" value="'+esc(val)+'"'+ph+(opts.text?'':' class="num" inputmode="decimal"')+' autocomplete="off"></div>'+
    (opts.mspec ? mspecHTML(opts.mspec) : '');
}
function mspecHTML(sp){
  var key=sp.prefix+'.'+sp.id+'.'+sp.field, cnt=nOv(sp.map), open=!!UI.grids[key];
  var h='<div class="mrow"><button type="button" class="mtog'+(cnt?' has':'')+'" data-act="mgrid" data-g="'+key+'" aria-expanded="'+open+'">'+(open?'▾':'▸')+' Valori per mese'+(cnt?' · '+cnt+(cnt===1?' personalizzato':' personalizzati'):'')+'</button>'+
    (cnt?'<button type="button" class="mtog" data-act="mclear" data-g="'+key+'" title="Torna al valore base in tutti i mesi">Azzera</button>':'')+'</div>';
  if(open) h+='<div class="vgrid">'+R.keys.map(function(kk){ var v=mv(sp.map,kk); return '<label>'+mLabel(kk)+'<input type="text" class="num'+(v!=null?' ovr':'')+'" inputmode="decimal" data-k="'+key+'.'+kk+'" value="'+(v!=null?toIn(v):'')+'" placeholder="'+esc(sp.ph(kk))+'"></label>'; }).join('')+'</div>';
  return h;
}
function lagSel(e){
  var o=''; for(var i=0;i<=6;i++){ o+='<option value="'+i+'"'+(e.lag===i?' selected':'')+'>'+(i===0?'stesso mese':'+'+i+(i===1?' mese':' mesi'))+'</option>'; }
  return '<select data-k="e.'+e.id+'.lag" aria-label="Ritardo">'+o+'</select>';
}
function linksSection(m, n){
  var g=R.g, outs=g.outE[n.id], x=R.months[UI.month].nodes[n.id];
  var h='<div class="sec"><h4>Collegamenti in uscita <span class="r">% del '+(n.type==='input'?'volume':'lavorato')+'</span></h4><div class="links">';
  if(!outs.length) h+='<div class="note">Nessun collegamento: tutto il '+(n.type==='input'?'volume':'lavorato')+' esce dal flusso.</div>';
  outs.forEach(function(e){ var t=g.byId[e.to];
    h+='<div class="link"><span class="to">→ <button data-act="sel-node" data-id="'+t.id+'" title="'+esc(t.name)+'">'+esc(t.name||'Senza nome')+'</button></span>'+
      '<input type="text" class="num'+(nOv(e.pctByMonth)?' hasm':'')+'" inputmode="decimal" data-k="e.'+e.id+'.pct" value="'+toIn(e.pct)+'" aria-label="Percentuale base verso '+esc(t.name)+'"'+(nOv(e.pctByMonth)?' title="Valore base; in '+nOv(e.pctByMonth)+' mesi è diverso. '+mLabel(R.keys[UI.month])+': '+fmtS(pctAt(e,R.keys[UI.month]))+'%"':'')+'><span class="note">%</span>'+lagSel(e)+
      '<button class="btn sm ghost danger" data-act="del-edge" data-id="'+e.id+'" aria-label="Rimuovi collegamento">✕</button></div>';
  });
  h+='</div>';
  var sum=x.outSum;
  if(outs.some(function(e){return nOv(e.pctByMonth);})) h+='<div class="hint">Alcune percentuali cambiano per mese: clic sulla freccia per vederle. Le somme qui sotto sono di '+mLabel(R.keys[UI.month])+'.</div>';
  if(outs.length){
    if(sum>100.05) h+='<div class="note warn">Somma '+fmtS(sum)+'%: oltre il 100% i volumi vengono duplicati (lavorazioni in parallelo).</div>';
    else if(sum<99.95) h+='<div class="note">Non collegato: '+fmtS(100-sum)+'% esce dal flusso ('+fmt(x.exit)+' in '+mLabel(R.keys[UI.month])+').</div>';
    else h+='<div class="note">Somma 100% in '+mLabel(R.keys[UI.month])+': tutto prosegue.</div>';
    var baseSum=outs.reduce(function(a,e){return a+(+e.pct||0);},0);
    if(outs.length>1 && Math.abs(baseSum-100)>0.05){ var lastE=outs[outs.length-1], lt=g.byId[lastE.to]; h+='<div class="addrow"><button class="btn sm" data-act="balance" data-id="'+n.id+'">Completa a 100% su «'+esc(lt.name)+'»</button></div>'; }
    h+='<div class="hint">Per dividere un flusso tra team interno ed esterno senza calcolare le %, collega qui uno <b>Smistamento</b>.</div>';
  }
  var targets = m.nodes.filter(function(t){ return t.id!==n.id && t.type!=='input' && !outs.some(function(e){return e.to===t.id;}); });
  if(targets.length){
    h+='<div class="addrow"><select id="newEdgeTo" aria-label="Collega a">'+targets.map(function(t){return '<option value="'+t.id+'">'+(t.type==='output'?'Output · ':(t.type==='router'?'Smistamento · ':''))+esc(t.name||'Senza nome')+'</option>';}).join('')+'</select><button class="btn sm" data-act="add-edge" data-id="'+n.id+'">Collega</button></div>';
  }
  return h+'</div>';
}
function inLinks(m,n){
  var g=R.g, ins=g.inE[n.id]; if(!ins.length) return '<div class="note">Nessun ingresso collegato.</div>';
  return '<div class="kv">'+ins.map(function(e){ var f=g.byId[e.from]; return '<span>← <button class="btn ghost sm" style="padding:0 2px;color:var(--accent)" data-act="sel-edge" data-id="'+e.id+'">'+esc(f.name||'Senza nome')+'</button> '+fmtS(e.pct)+'%'+(e.lag?' (+'+e.lag+'m)':'')+'</span><b>'+fmt(R.months[UI.month].edges[e.id])+'</b>'; }).join('')+'</div>';
}
function renderInspector(){
  var m=cur(), el=$('#inspector'), k=R.keys[UI.month], h='';
  if(UI.sel && UI.sel.kind==='node'){
    var n=findNode(m,UI.sel.id), x=R.months[UI.month].nodes[n.id];
    var kindL = {input:'Input',phase:'Fase',output:'Output',router:'Smistamento'}[n.type];
    h+='<div class="insp-h"><span class="kind k-'+n.type+'">'+iconImg(nodeIcon(n),'ic sm')+kindL+'</span><h3>'+esc(n.name||'Senza nome')+'</h3><button class="btn sm ghost" data-act="deselect" title="Torna ai parametri del modello">✕</button></div>';
    var nf=flagsFor(n.id); if(nf.length) h+='<div class="sec"><h4>Anomalie <span class="r">'+nf.length+'</span></h4><div class="flags">'+flagRows(nf,true)+'</div></div>';
    h+='<div class="sec">'+fld('Nome','n.'+n.id+'.name',n.name,{text:true,wide:true});
    if(n.type==='phase'){
      h+=teamSelectField(m,n);
      h+='<div class="field wide"><label>Capacità</label>'+capModeSel(n)+'</div>';
      var MS=function(field,phf){ return {prefix:'nm', id:n.id, field:field, map:n[field], ph:phf}; };
      var daysSpec = MS('daysByMonth', function(kk){ return toIn(phaseDaysBase(m,n,kk)); });
      if(n.capMode==='calc'){
        h+=fld('Produttività giornaliera','n.'+n.id+'.prod',toIn(n.prod),{small:esc(m.unit)+' al giorno per FTE', mspec:MS('prodByMonth', function(){ return toIn(n.prod); })});
        var tmI=teamOf(m,n), fmI=fteModeOf(m,n);
        if(tmI){ h+='<div class="field"><label>FTE dal team<small>team «'+esc(tmI.name)+'»: '+fmtS(teamTotal(tmI,k,m))+' FTE in '+mLabel(k)+'</small></label><select data-k="n.'+n.id+'.fteMode"><option value="fixed"'+(fmI==='fixed'?' selected':'')+'>FTE fissi</option><option value="share"'+(fmI==='share'?' selected':'')+'>Quota % del team</option><option value="rest"'+(fmI==='rest'?' selected':'')+'>Resto del team</option></select></div>';
          supportTeams(m).filter(function(s){ return supportRefs(m,s).indexOf(tmI)>=0; }).forEach(function(s){ h+='<div class="hint">Supporto «'+esc(s.name)+'»: '+fmtS(supportFte(m,s,k))+' in '+mLabel(k)+' ('+esc(supportRule(m,s))+'). <button class="mtog" data-act="tab" data-tab="team">Scheda Team</button></div>'; }); }
        if(fmI==='share') h+=fld('Quota del team %','n.'+n.id+'.share',toIn(n.share),{small:'≈ '+fmtS(x.fte)+' FTE in '+mLabel(k), mspec:MS('shareByMonth', function(){ return toIn(n.share); })});
        else if(fmI==='rest') h+='<div class="note">Riceve gli FTE del team non assegnati alle altre fasi: <b>'+fmtS(x.fte)+' FTE</b> in '+mLabel(k)+'.</div>';
        else h+=fld('FTE a disposizione','n.'+n.id+'.fte',toIn(n.fte),{small:'valore base', mspec:MS('fteByMonth', function(){ return toIn(n.fte); })});
        h+=fld('Assenteismo %','n.'+n.id+'.absent',toIn(n.absent),{ph:toIn(m.absent)+'% modello',small:'vuoto = valore del modello', mspec:MS('absentByMonth', function(kk){ return toIn(absBase(m,n,kk)); })});
        h+=fld('Giorni lavorativi fissi','n.'+n.id+'.days',toIn(n.days),{ph:'calendario',small:'vuoto = calendario del modello', mspec:daysSpec});
      } else if(n.capMode==='pool'){
        var tpI=poolTeamOf(m,n);
        if(tpI){ var oth=poolPhases(m,tpI).filter(function(o){ return o!==n; });
          h+='<div class="note">Usa la capacità del team <b>«'+esc(tpI.name)+'»</b>: '+fmt(teamCap(tpI,k))+' '+esc(m.unit)+' in '+mLabel(k)+', condivisa con '+(oth.length?oth.map(function(o){ return '<button class="flink" data-act="sel-node" data-id="'+o.id+'">'+esc(o.name)+'</button>'; }).join(', '):'nessun\'altra fase')+'. '+(tpI.split==='prio'?'Ripartizione per priorità.':'Ripartizione in base al lavoro disponibile.')+' Questo mese le spettano <b>'+fmt(x.cap)+'</b>. <button class="mtog" data-act="tab" data-tab="team">Scheda Team</button></div>';
          if(tpI.split==='prio') h+=fld('Priorità nel team','n.'+n.id+'.poolPrio',toIn(n.poolPrio),{small:'numero più basso = servita prima; l\'ultima riceve la capacità restante'});
        } else h+='<div class="note" style="color:var(--crit)">Nessun team a capacità assegnato: scegli un team con «Capacità condivisa» (scheda «Team») oppure cambia il tipo di capacità.</div>';
        h+=fld('Giorni lavorativi fissi','n.'+n.id+'.days',toIn(n.days),{ph:'calendario',small:'usati per giorni di backlog e attesa; vuoto = calendario', mspec:daysSpec});
      } else if(n.capMode==='fixed'){
        h+=fld('Capacità mensile','n.'+n.id+'.capFixed',toIn(n.capFixed),{small:esc(m.unit)+' al mese, valore base', mspec:MS('capByMonth', function(){ return toIn(n.capFixed); })});
        h+=fld('Giorni lavorativi fissi','n.'+n.id+'.days',toIn(n.days),{ph:'calendario',small:'usati per giorni di backlog e attesa; vuoto = calendario', mspec:daysSpec});
      }
      h+=fld('Backlog iniziale','n.'+n.id+'.backlog0',toIn(n.backlog0),{small:esc(m.unit)+' in attesa a inizio '+mLabel(R.keys[0])});
      if(n.capMode!=='unlimited'){
        var fromRouter = R.g.inE[n.id].some(function(e){ return R.g.byId[e.from].type==='router'; });
        h+='<div class="field"><label>Backlog obiettivo<small>'+(fromRouter?'coda da mantenere e soglia di allerta: lo smistamento riempie fino a qui':'soglia di allerta: la fase viene segnalata quando la coda la supera')+'</small></label><div style="display:flex;gap:4px"><input type="text" class="num" inputmode="decimal" data-k="n.'+n.id+'.buffer" value="'+toIn(n.buffer)+'" placeholder="0" style="width:56px" aria-label="Backlog obiettivo"><select data-k="n.'+n.id+'.bufMode" aria-label="Unità backlog obiettivo" style="flex:1;min-width:0;padding:4px"><option value="units"'+(n.bufMode!=='days'?' selected':'')+'>'+esc(m.unit)+'</option><option value="days"'+(n.bufMode==='days'?' selected':'')+'>gg di lavoro</option></select></div></div>'+
          mspecHTML({prefix:'nm', id:n.id, field:'bufferByMonth', map:n.bufferByMonth, ph:function(){ return toIn(n.buffer); }});
        if(x.target>0) h+='<div class="hint">In '+mLabel(k)+': obiettivo '+fmt(x.target)+' '+esc(m.unit)+(n.bufMode==='days'?' ('+fmtS(mv(n.bufferByMonth,k)!=null?mv(n.bufferByMonth,k):n.buffer)+' gg × '+fmt(x.days>0?x.cap/x.days:0)+'/g)':'')+'.</div>';
      }
      h+=fld('Tempo di lavorazione','n.'+n.id+'.workDays',toIn(n.workDays),{ph:toIn(r2(defaultWork(n))),small:'giorni lavorativi per unità, escluse le code'+(n.capMode==='calc'?'; vuoto = 1 ÷ produttività':''), mspec:MS('workByMonth', function(kk){ return toIn(r2(workBase(n,kk))); })});
      h+=fld('Tipo di risorsa','n.'+n.id+'.resTag',n.resTag||'',{text:true,ph:'es. In-house, Temps',small:'etichetta libera: l\'ottimizzazione può bloccare tutte le fasi con la stessa etichetta'});
      h+=costFields(m,n);
    }
    h+='</div>';
    if(n.type==='phase'){
      var st=phaseStatus(x,m);
      h+='<div class="sec"><h4>'+mLong(k)+' <span class="r chip" style="background:var(--'+(st==='auto'?'auto':st)+'-soft);color:var(--'+(st==='warn'?'warn':st==='auto'?'auto':st)+')">'+ST_LABEL[st]+'</span></h4><div class="kv">'+
        '<span>Backlog a inizio mese</span><b>'+fmt(x.bStart)+'</b>'+
        '<span>+ Ingressi</span><b>'+fmt(x.inflow)+'</b>'+
        '<span>Capacità ('+(x.unlimited?'illimitata':(x.ext?'fissa, esterna':x.pool?'quota della capacità condivisa di «'+esc(x.poolTeam)+'»':fmtS(x.prod)+' × '+fmtS(x.days)+' gg × '+fmtS(x.fte)+' FTE'+(x.abs>0?' × (1 − '+fpct(x.abs)+')':'')))+')</span><b>'+(x.unlimited?'∞':fmt(x.cap))+'</b>'+
        '<span>− Lavorati</span><b>'+fmt(x.proc)+'</b>'+
        (costRule(m,n)?'<span>Costo del mese</span><b>'+money(x.cost,m)+'</b>':'')+
        '<span>= Backlog a fine mese</span><b class="'+(st==='crit'?'crit':st==='warn'?'warn':'ok')+'">'+fmt(x.bEnd)+'</b>'+
        (x.target>0?'<span>Backlog obiettivo</span><b>'+fmt(x.target)+'</b>':'')+
        (x.unlimited?'':'<span>Giorni di backlog</span><b>'+fmtS(x.bdays)+'</b>'+
        '<span>Saturazione (domanda ÷ capacità)</span><b>'+fpct(x.sat)+'</b>'+
        ((x.ext||x.pool)?'<span>Capacità necessaria per gli ingressi</span><b>'+fmt(x.inflow)+'</b><span>Capacità per azzerare il backlog</span><b>'+fmt(x.bStart+x.inflow)+'</b>':
        '<span>Assenteismo · FTE effettivi</span><b>'+fpct(x.abs)+' · '+fmt(x.fteEff,2)+'</b>'+
        '<span>FTE necessari per gli ingressi</span><b>'+fmt(x.need,2)+'</b>'+
        '<span>FTE per azzerare il backlog</span><b>'+fmt(x.needClear,2)+'</b>'))+
        '</div>'+miniBacklog(n)+'</div>';
      h+='<div class="sec"><h4>Lead time stimato · '+mLabel(k)+' <span class="r">giorni lavorativi</span></h4><div class="kv">'+
        '<span>Attesa in coda</span><b>'+fgg(x.wait)+'</b>'+
        '<span>+ Lavorazione</span><b>'+fgg(x.work)+'</b>'+
        '<span>= Lead time della fase</span><b>'+fgg(x.lt)+'</b>'+
        (x.transitIn>0?'<span>Trasferimento in arrivo (media)</span><b>'+fgg(x.transitIn)+'</b>':'')+
        '<span>Cumulato dall\'ingresso nel flusso</span><b>'+fgg(x.ltCum)+'</b></div><div class="hint">Attesa = backlog medio del mese ('+fmt((x.bStart+x.bEnd)/2)+') ÷ lavorato al giorno ('+fmt(x.days>0?x.proc/x.days:0)+').</div></div>';
      h+='<div class="sec"><h4>Ingressi da</h4>'+inLinks(m,n)+'</div>';
      h+=linksSection(m,n);
      h+='<div class="sec">'+fld('Note','n.'+n.id+'.note',n.note,{text:true,wide:true,ph:'ipotesi, fonti, responsabile…'})+'</div>';
    } else if(n.type==='router'){
      var ro=(n.mode==='auto'||n.mode==='plan') ? (R.months[UI.month].nodes[n.id].order||[]).map(function(id){ return findEdge(m,id); }).filter(Boolean) : routerOuts(R.g,n.id);
      h+='<div class="sec"><div class="field wide"><label for="f-n.'+n.id+'.mode">Regola di smistamento</label><select id="f-n.'+n.id+'.mode" data-k="n.'+n.id+'.mode"><option value="prio"'+(n.mode==='prio'?' selected':'')+'>Per priorità (ordine che scegli tu)</option><option value="auto"'+(n.mode==='auto'?' selected':'')+'>Automatico a costo minimo</option>'+((n.mode==='plan'||R.g.outE[n.id].some(function(e){ return e.planByMonth&&Object.keys(e.planByMonth).length; }))?'<option value="plan"'+(n.mode==='plan'?' selected':'')+'>Piano dell\'ottimizzazione (percentuali per mese)</option>':'')+'</select></div>'+(n.mode==='auto'?'<p class="note" style="margin:6px 0 0">Ogni mese le destinazioni si riempiono dalla meno cara alla più cara: conta il costo <b>per item equivalente</b> lungo tutto il flusso a valle: costo per item, oppure costo degli FTE (o fisso) diviso per la capacità del mese. A parità vale la priorità. L\'ordine qui sotto è quello calcolato per il mese scelto; se nessuna destinazione ha un costo, vale la priorità.</p>':'')+'</div>';
      h+='<div class="sec"><h4>Come funziona</h4><p class="note" style="margin:0">Le destinazioni ricevono il flusso <b>in ordine di priorità</b>: ognuna riceve fino a riempire la sua capacità libera del mese (capacità + backlog obiettivo − backlog in coda − altri ingressi); <b>l\'ultima riceve il resto</b>. Le percentuali le calcola il modello.</p>'+
        fld('Riempi la capacità fino al','n.'+n.id+'.fill',toIn(n.fill),{small:'% della capacità delle fasi prioritarie; 100 = saturazione piena', mspec:{prefix:'nm', id:n.id, field:'fillByMonth', map:n.fillByMonth, ph:function(){ return toIn(n.fill); }}})+'</div>';
      h+='<div class="sec"><h4>Destinazioni in ordine '+(n.mode==='auto'?'di costo (calcolato)':'di priorità')+' <span class="r">'+mLabel(k)+'</span></h4><div class="links">';
      if(!ro.length) h+='<div class="note">Nessuna destinazione: collega le fasi trascinando dal pallino blu, prima quella da saturare (es. team interno), per ultima quella che riceve il resto (es. esterno).</div>';
      ro.forEach(function(e,i){ var t=R.g.byId[e.to], v=x.alloc[e.id]||0, last=i===ro.length-1, tx=R.months[UI.month].nodes[t.id];
        h+='<div class="rlink"><span class="rp">'+(i+1)+'</span><span class="to"><button data-act="sel-node" data-id="'+t.id+'" title="'+esc(t.name)+'">'+esc(t.name||'Senza nome')+'</button><small>'+(last?'riceve il resto':'satura la capacità'+(t.type==='phase'&&tx&&isFinite(tx.cap)?' ('+fmt(tx.cap)+')':'')+(t.type==='phase'&&tx&&tx.target>0?' + backlog obiettivo '+fmt(tx.target):''))+'</small></span>'+
          '<b class="mono">'+fmt(v)+'</b><span class="mono rs">'+(x.inflow>0?fpct(v/x.inflow):'–')+'</span>'+
          '<span class="ud"><button class="btn sm ghost" data-act="edge-up" data-id="'+e.id+'"'+(i===0?' disabled':'')+' aria-label="Aumenta priorità">▲</button><button class="btn sm ghost" data-act="edge-down" data-id="'+e.id+'"'+(last?' disabled':'')+' aria-label="Diminuisci priorità">▼</button><button class="btn sm ghost danger" data-act="del-edge" data-id="'+e.id+'" aria-label="Rimuovi">✕</button></span></div>';
      });
      h+='</div><div class="note">In ingresso: <b>'+fmt(x.inflow)+'</b> '+esc(m.unit)+' in '+mLabel(k)+'.</div>';
      var tg2 = m.nodes.filter(function(t){ return t.id!==n.id && t.type!=='input' && !ro.some(function(e){return e.to===t.id;}); });
      if(tg2.length) h+='<div class="addrow"><select id="newEdgeTo" aria-label="Aggiungi destinazione">'+tg2.map(function(t){return '<option value="'+t.id+'">'+esc(t.name||'Senza nome')+'</option>';}).join('')+'</select><button class="btn sm" data-act="add-edge" data-id="'+n.id+'">Aggiungi in coda</button></div>';
      h+='</div>';
      h+='<div class="sec"><h4>Split mese per mese</h4>'+routerSplitTable(m,n)+'</div>';
      h+='<div class="sec"><h4>Ingressi da</h4>'+inLinks(m,n)+'</div>';
    } else if(n.type==='input'){
      h+='<div class="sec"><h4>Volumi mensili <span class="r">'+esc(m.unit)+'</span></h4><div class="vgrid">';
      R.keys.forEach(function(kk){ h+='<label>'+mLabel(kk)+'<input type="text" class="num" inputmode="decimal" data-k="nm.'+n.id+'.volumes.'+kk+'" value="'+toIn(n.volumes[kk])+'"></label>'; });
      h+='</div><div class="tools">Tutti i mesi a <input type="text" class="num" id="toolFill" inputmode="decimal" placeholder="1000"><button class="btn sm" data-act="fill-vol" data-id="'+n.id+'">Applica</button></div>'+
         '<div class="tools">Crescita mensile <input type="text" class="num" id="toolGrow" inputmode="decimal" placeholder="2%"><button class="btn sm" data-act="grow-vol" data-id="'+n.id+'">Applica dal primo mese</button></div>'+
         '<div class="hint">Puoi incollare una riga di valori copiata da Excel nel primo mese.</div></div>';
      h+=linksSection(m,n);
    } else {
      h+='<div class="sec"><h4>'+mLong(k)+'</h4><div class="kv"><span>Consegnati nel mese</span><b>'+fmt(x.inflow)+'</b><span>Totale cumulato</span><b>'+fmt(x.cum)+'</b><span>Lead time end-to-end</span><b>'+fgg(x.ltCum)+'</b></div><div class="hint">Media pesata sui volumi dei percorsi che arrivano qui, comprese le rilavorazioni. Stima in giorni lavorativi.</div></div>';
      h+='<div class="sec"><h4>Ingressi da</h4>'+inLinks(m,n)+'</div>';
    }
    h+='<div class="sec"><div class="addrow"><button class="btn sm" data-act="dup-node" data-id="'+n.id+'">Duplica</button><button class="btn sm danger" data-act="del-node" data-id="'+n.id+'">Elimina '+kindL.toLowerCase()+'</button></div></div>';
  } else if(UI.sel && UI.sel.kind==='edge'){
    var e=findEdge(m,UI.sel.id), a=findNode(m,e.from), b=findNode(m,e.to), f=R.months[UI.month].edges[e.id];
    h+='<div class="insp-h"><span class="kind">Freccia</span><h3>'+esc(a.name)+' → '+esc(b.name)+'</h3><button class="btn sm ghost" data-act="deselect">✕</button></div>';
    h+='<div class="sec">'+fld('Tempo di trasferimento','e.'+e.id+'.transit',toIn(e.transit),{ph:'0',small:'giorni lavorativi per arrivare a «'+esc(b.name)+'» (es. spedizione); si somma al lead time', mspec:{prefix:'em', id:e.id, field:'transitByMonth', map:e.transitByMonth, ph:function(){ return toIn(e.transit); }}})+'</div>';
    if(a.type==='router'){
      var ro3=routerOuts(R.g,a.id), oi=ro3.indexOf(e), rx3=R.months[UI.month].nodes[a.id];
      h+='<div class="sec"><div class="kv"><span>Priorità</span><b>'+(oi+1)+' di '+ro3.length+'</b><span>Regola</span><b>'+(oi===ro3.length-1?'riceve il resto':'satura la capacità')+'</b><span>Volume in '+mLabel(k)+'</span><b>'+fmt(f)+'</b><span>Quota calcolata</span><b>'+(rx3.inflow>0?fpct(f/rx3.inflow):'–')+'</b></div><div class="note">La quota la calcola lo smistamento: cambia la priorità dal pannello di «'+esc(a.name)+'».</div><button class="btn sm" data-act="sel-node" data-id="'+a.id+'">Apri lo smistamento</button></div>';
    } else {
    h+='<div class="sec">'+fld('Quota che passa','e.'+e.id+'.pct',toIn(e.pct),{small:'% del '+(a.type==='input'?'volume':'lavorato')+' di «'+esc(a.name)+'», valore base', mspec:{prefix:'em', id:e.id, field:'pctByMonth', map:e.pctByMonth, ph:function(){ return toIn(e.pct); }}});
    h+='<div class="field"><label>Ritardo in mesi<small>sposta i volumi al mese successivo; per i tempi brevi usa il tempo di trasferimento</small></label>'+lagSel(e)+'</div>';
    var tg = m.nodes.filter(function(t){ return t.id!==a.id && t.type!=='input'; });
    h+='<div class="field"><label>Destinazione</label><select data-k="e.'+e.id+'.to">'+tg.map(function(t){return '<option value="'+t.id+'"'+(t.id===e.to?' selected':'')+'>'+esc(t.name||'Senza nome')+'</option>';}).join('')+'</select></div></div>';
    }
    h+='<div class="sec"><h4>'+mLong(k)+'</h4><div class="kv"><span>Quota nel mese</span><b>'+fmtS(pctAt(e,k))+'%</b><span>Volume che passa</span><b>'+fmt(f)+'</b><span>'+(R.g.back[e.id]?'Freccia di ritorno (rilavorazione)':'Freccia in avanti')+'</span><b></b></div></div>';
    h+='<div class="sec"><div class="addrow"><button class="btn sm" data-act="sel-node" data-id="'+a.id+'">← '+esc(a.name)+'</button><button class="btn sm" data-act="sel-node" data-id="'+b.id+'">'+esc(b.name)+' →</button></div><button class="btn sm danger" data-act="del-edge" data-id="'+e.id+'">Elimina freccia</button></div>';
  } else {
    h+='<div class="insp-h"><span class="kind">Modello</span><h3>Parametri</h3></div>';
    h+='<div class="sec">'+fld('Nome del modello','m.name',m.name,{text:true,wide:true});
    h+=fld('Unità di misura','m.unit',m.unit,{text:true,ph:'pz, SKU, asset…'});
    h+='<div class="field"><label for="f-start">Primo mese</label><input type="month" id="f-start" data-k="m.start" value="'+esc(m.start)+'"></div>';
    h+=fld('Numero di mesi','m.months',m.months,{small:'da 1 a 36'});
    h+=fld('Assenteismo medio %','m.absent',toIn(m.absent),{small:'riduce la capacità delle fasi interne; per mese nella scheda «Parametri mensili»'});
    h+=fld('Valuta','m.currency',m.currency==null?'€':m.currency,{text:true,ph:'€',small:'simbolo usato per i costi'});
    h+=fld('Soglia backlog','m.threshold',toIn(m.threshold),{small:'giorni lavorativi oltre cui la fase è critica'});
    h+='</div>';
    var dIds=depthPhaseIds(m,'photo'), auto=!Array.isArray(m.depthPhases), pIds=depthPhaseIds(m,'post'), autoP=!Array.isArray(m.depthPostPhases);
    h+='<div class="sec"><h4>Indicatore Depth POST <span class="r">'+(autoP?'automatico':'personalizzato')+'</span></h4><div class="hint">Depth POST = arrivi ÷ volume che entra nelle fasi POST seguendo solo le % delle frecce (include riassortimenti e Bad RAP). '+(autoP?'Ora conta le fasi il cui nome inizia con «POST»; spunta o togli per scegliere tu.':'')+'</div><div style="display:flex;flex-direction:column;gap:3px">'+
      m.nodes.filter(function(n){return n.type==='phase';}).map(function(n){ return '<label class="chk"><input type="checkbox" data-k="depthp.'+n.id+'"'+(pIds.indexOf(n.id)>=0?' checked':'')+'> '+esc(n.name||'Senza nome')+(n.team?' <span class="hint">· '+esc(n.team)+'</span>':'')+'</label>'; }).join('')+
      '</div>'+(autoP?'':'<div><button class="mtog" data-act="depth-auto" data-kind="post">Torna alla scelta automatica per nome</button></div>')+'</div>';
    h+='<div class="sec"><h4>Indicatore Depth <span class="r">'+(auto?'automatico':'personalizzato')+'</span></h4><div class="hint">Depth = arrivi (volumi degli Input) ÷ volume che arriva alle fasi foto seguendo solo le % delle frecce, senza limiti di capacità né backlog: non dipende da code e colli di bottiglia. Negli smistamenti il flusso va alla destinazione con priorità 1. '+(auto?'Ora conta le fasi con «Photo» o «Foto» nel nome; spunta o togli per scegliere tu.':'')+'</div><div style="display:flex;flex-direction:column;gap:3px">'+
      m.nodes.filter(function(n){return n.type==='phase';}).map(function(n){ return '<label class="chk"><input type="checkbox" data-k="depth.'+n.id+'"'+(dIds.indexOf(n.id)>=0?' checked':'')+'> '+esc(n.name||'Senza nome')+(n.team?' <span class="hint">· '+esc(n.team)+'</span>':'')+'</label>'; }).join('')+
      '</div>'+(auto?'':'<div><button class="mtog" data-act="depth-auto" data-kind="photo">Torna alla scelta automatica per nome</button></div>')+'</div>';
    h+='<div class="sec"><h4>Calendario · giorni lavorativi per mese</h4><div class="hint">Calcolati su calendario italiano con festività; scrivi un valore per cambiarlo. Valgono per tutte le fasi senza giorni propri.</div><div class="vgrid">'+R.keys.map(function(kk){ var ov=m.calendar&&m.calendar[kk]!=null; return '<label>'+mLabel(kk)+'<input type="text" class="num'+(ov?' ovr':'')+'" inputmode="decimal" data-k="cal.'+kk+'" value="'+(ov?toIn(m.calendar[kk]):'')+'" placeholder="'+defaultWD(kk)+'"></label>'; }).join('')+'</div></div>';
    h+='<div class="sec"><h4>Come viene calcolato ogni mese</h4><ol class="help">'+
      '<li><b>Capacità</b> = produttività giornaliera × giorni lavorativi × FTE × (1 − assenteismo %), oppure il valore mensile fisso per le fasi esterne</li>'+
      '<li><b>Lavorati</b> = il minore tra (backlog iniziale + ingressi) e capacità</li>'+
      '<li><b>Backlog a fine mese</b> = backlog iniziale + ingressi − lavorati; diventa il backlog iniziale del mese dopo</li>'+
      '<li>Alla fase successiva passa la <b>% della freccia</b> applicata ai lavorati, nello stesso mese o con il ritardo impostato</li>'+
      '<li><b>Giorni di backlog</b> = backlog ÷ (produttività × FTE)</li>'+
      '<li><b>Smistamento</b>: distribuisce il flusso per priorità; le prime destinazioni ricevono fino a saturare la capacità libera, l\'ultima riceve il resto</li>'+
      '<li><b>Lead time stimato</b> = backlog medio ÷ lavorato al giorno + tempo di lavorazione + tempo di trasferimento delle frecce in arrivo; si somma lungo il flusso pesando i volumi delle frecce (ritardo di un mese = giorni lavorativi del mese)</li></ol></div>';
    h+='<div class="sec"><h4>Per iniziare</h4><ol class="help"><li>Clicca un elemento sulla tela per modificarne i parametri</li><li>Ogni parametro ha un valore base e può cambiare mese per mese: «Valori per mese» nel pannello o la scheda «Parametri mensili»</li><li>Le modifiche si salvano da sole: lo stato è indicato in alto a destra</li></ol></div>';
  }
  el.innerHTML = h;
}
function teamSelectCell(m,n){
  var def=teamByName(m,String(n.team||'')), teams=(m.teams||[]).filter(function(t){ return !isSupportTeam(t) || t===def; }), cur0=String(n.team||'');
  var o='<option value="">—</option>'+teams.map(function(t){ return '<option value="'+esc(t.name)+'"'+(def===t?' selected':'')+'>'+esc(t.name)+'</option>'; }).join('');
  if(cur0 && !def) o+='<option value="'+esc(cur0)+'" selected>'+esc(cur0)+' (non dim.)</option>';
  o+='<option value="__new__">＋ Nuovo team…</option>';
  return '<select class="capsel" data-k="n.'+n.id+'.team" aria-label="Team">'+o+'</select>';
}
function teamSelectField(m,n){
  var def=teamByName(m,String(n.team||'')), teams=(m.teams||[]).filter(function(t){ return !isSupportTeam(t) || t===def; }), cur0=String(n.team||'');
  var o='<option value="">— Nessun team —</option>'+teams.map(function(t){ return '<option value="'+esc(t.name)+'"'+(def===t?' selected':'')+'>'+esc(t.name)+'</option>'; }).join('');
  if(cur0 && !def) o+='<option value="'+esc(cur0)+'" selected>'+esc(cur0)+' (non dimensionato)</option>';
  o+='<option value="__new__">＋ Nuovo team…</option>';
  return '<div class="field"><label>Team<small>'+(def?'<button class="mtog" data-act="tab" data-tab="team">Dimensionamento team</button>':'scegli o crea nella scheda «Team»')+'</small></label><select data-k="n.'+n.id+'.team" aria-label="Team">'+o+'</select></div>';
}
function routerSplitTable(m,n){
  var ro=routerOuts(R.g,n.id); if(!ro.length) return '<div class="hint">Nessuna destinazione.</div>';
  var h='<div class="tscroll" style="max-height:260px"><table class="grid"><thead><tr><th class="rowh">Mese</th>'+ro.map(function(e){ var t=R.g.byId[e.to]; return '<th title="'+esc(t.name)+'">'+esc((t.name||'').length>12?(t.name||'').slice(0,11)+'…':t.name)+'</th>'; }).join('')+'</tr></thead><tbody>';
  R.months.forEach(function(r,i){ var x=r.nodes[n.id]; h+='<tr class="clickable"><td class="rowh'+(i===UI.month?' cur':'')+'" data-act="set-month" data-i="'+i+'" style="cursor:pointer">'+mLabel(r.key)+'</td>'+ro.map(function(e){ var v=x.alloc[e.id]||0; return '<td'+(i===UI.month?' class="cur"':'')+' title="'+fmt(v)+' '+esc(m.unit)+'">'+(x.inflow>0?fpct(v/x.inflow):'–')+'</td>'; }).join('')+'</tr>'; });
  return h+'</tbody></table></div><div class="hint">Quota calcolata del flusso in ingresso; passa il mouse per i volumi.</div>';
}
function miniBacklog(n){
  var vals = R.months.map(function(r){ return r.nodes[n.id].bEnd; }), mx=Math.max.apply(null,vals.concat([1]));
  var w=300, hh=50, top=4, bw=w/vals.length;
  var s='<svg class="minibars" viewBox="0 0 '+w+' '+(top+hh+13)+'" aria-label="Backlog di fine mese">';
  vals.forEach(function(v,i){ var bh=v>0?Math.max(1.5,hh*v/mx):0; s+='<rect x="'+(i*bw+1.5).toFixed(1)+'" y="'+(top+hh-bh).toFixed(1)+'" width="'+(bw-3).toFixed(1)+'" height="'+bh.toFixed(1)+'" rx="2"'+(i===UI.month?' class="cur"':'')+'><title>'+mLabel(R.keys[i])+': '+fmt(v)+'</title></rect>'; });
  s+='<line x1="0" x2="'+w+'" y1="'+(top+hh)+'" y2="'+(top+hh)+'" stroke="var(--line-2)"/>';
  s+='<text x="0" y="'+(top+hh+12)+'">'+mLabel(R.keys[0])+'</text><text x="'+w+'" y="'+(top+hh+12)+'" text-anchor="end">'+mLabel(R.keys[R.keys.length-1])+'</text>';
  return '<div><div class="hint" style="margin-bottom:2px;display:flex;justify-content:space-between"><span>Backlog a fine mese, '+mLabel(R.keys[0])+' – '+mLabel(R.keys[R.keys.length-1])+'</span><span>max '+fmt(mx>1?mx:0)+'</span></div>'+s+'</svg></div>';
}

