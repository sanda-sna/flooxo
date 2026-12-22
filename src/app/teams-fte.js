function setTeamKind(m,t,kind){
  if(kind===t.kind) return; var R0=simulate(m), k0=R0.keys[0];
  var ph=m.nodes.filter(function(n){ return n.type==='phase' && teamOf(m,n)===t; });
  if(kind==='support'){
    if(ph.length){ toast('«'+t.name+'» lavora su '+(ph.length===1?'una fase: assegnala':ph.length+' fasi: assegnale')+' a un altro team prima di farne una figura di supporto'); return; }
    if(isCapTeam(t)) t.fte=0;
    if(costModeOf(t)==='item') t.costMode='none';
    t.supportOf=t.supportOf||[]; t.ratio=t.ratio||0; t.round=t.round||'up'; t.minFte=t.minFte||0; t.kind=kind; return;
  }
  if(isSupportTeam(t) && kind==='fte' && !(t.fte>0)) t.fte=supportFte(m,t,k0);
  if(kind==='cap'){
    if(!(t.cap>0)){ var s0=0; ph.forEach(function(n){ var x=R0.months[0].nodes[n.id]; if(n.capMode!=='unlimited' && isFinite(x.cap)) s0+=x.cap; }); t.cap=Math.round(s0); }
    ph.forEach(function(n){ if(n.capMode!=='unlimited') n.capMode='pool'; });
  } else {
    ph.forEach(function(n){ if(n.capMode==='pool'){ var fv=R0.months.map(function(r){ return r.nodes[n.id].cap; }); n.capFixed=Math.round(fv[0]); n.capByMonth={}; R0.keys.forEach(function(k,i){ if(Math.abs(fv[i]-n.capFixed)>0.5) n.capByMonth[k]=Math.round(fv[i]); }); n.capMode='calc'; } });
  }
  t.kind=kind;
}
function newTeamFor(nid){
  var m=cur(), n=findNode(m,nid); if(!n) return; var i=(m.teams||[]).length+1, name='Team '+i; while(teamByName(m,name)){ i++; name='Team '+i; }
  commit(function(){ m.teams=m.teams||[]; var k0=R.keys[0]; var asCap=n.capMode==='fixed'||n.capMode==='pool'; var nt={id:uid('t'), name:name, fte:n.capMode==='calc'?fixedFte(n,k0):0, fteByMonth:{}, note:'', kind:asCap?'cap':'fte', cap:asCap?Math.round(n.capMode==='fixed'?fixedCap(n,k0):R.months[0].nodes[n.id].cap):0, capByMonth:{}, split:'load'}; m.teams.push(nt); n.team=name; n.teamId=nt.id; n.fteMode='fixed'; if(asCap) n.capMode='pool'; }, null);
  goTab('team'); render(); toast('Creato «'+name+'»: rinominalo e imposta '+(findNode(m,nid).capMode==='pool'?'la capacità condivisa':'gli FTE totali')+' nella scheda Team');
}
/* ---------- figure di supporto (calcolo in core/support.js) ---------- */
function supportTeams(m){ return (m.teams||[]).filter(isSupportTeam); }
function supportTotal(m,k){ return supportTeams(m).reduce(function(a,t){ return a+supportFte(m,t,k); },0); }
function supportRule(m,t){ var rf=supportRefs(m,t); return rf.length&&t.ratio>0 ? '1 ogni '+toIn(t.ratio)+' '+rf.map(function(x){ return x.name; }).join(' + ') : 'rapporto da impostare'; }
function supportCandidates(m,t){ return (m.teams||[]).filter(function(x){ return x!==t && !isCapTeam(x) && (t.supportOf||[]).indexOf(x.id)<0 && !supportDependsOn(m,x,t.id); }); }
function addSupportRef(m,t,id){
  var x=supportCandidates(m,t).filter(function(o){ return o.id===id; })[0]; if(!x) return;
  t.supportOf=(t.supportOf||[]).concat(id);
  if(!(t.ratio>0)){ var k0=monthKeys(m.start,1)[0]; t.ratio=supportRatioFor(supportRefFte(m,t,k0), teamBase(t,k0)); }   // prima figura scelta: si parte dal rapporto di oggi
}
function supportRows(m,t,nameCell){
  var refs=supportRefs(m,t), cand=supportCandidates(m,t), rd=[['up','per eccesso'],['near','al più vicino'],['exact','senza arrotondare']];
  var chips=refs.map(function(x){ return '<span class="supref">'+esc(x.name)+'<button data-act="sup-ref-del" data-id="'+t.id+'" data-ref="'+esc(x.id)+'" aria-label="Togli '+esc(x.name)+'">✕</button></span>'; }).join('');
  var h='<tr class="teamrow">'+nameCell+'<td class="l supcell">1 ogni <input type="text" class="num" inputmode="decimal" data-k="tm.'+t.id+'.ratio" value="'+(t.ratio>0?toIn(t.ratio):'')+'" placeholder="–" style="width:52px" aria-label="Persone di riferimento per ogni figura di supporto"> '+chips+
    (cand.length?'<select class="capsel" data-k="tm.'+t.id+'.refAdd" aria-label="Aggiungi figura di riferimento"><option value="">'+(refs.length?'＋ altra figura…':'scegli la figura…')+'</option>'+cand.map(function(x){ return '<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>'; }).join('')+'</select>':'')+'</td>'+
    R.keys.map(function(k){ var rf=supportRefFte(m,t,k), v=supportFte(m,t,k); return '<td title="'+(t.ratio>0?fmtS(rf)+' ÷ '+toIn(t.ratio)+' = '+fmt(rf/t.ratio,2):'Rapporto da impostare')+'"><b>'+fmtS(v)+'</b></td>'; }).join('')+'</tr>';
  h+='<tr class="sub"><td class="rowh">↳ Persone di riferimento</td><td class="l">Arrotonda <select class="capsel" data-k="tm.'+t.id+'.round" aria-label="Arrotondamento">'+rd.map(function(o){ return '<option value="'+o[0]+'"'+(t.round===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select> minimo <input type="text" class="num" inputmode="decimal" data-k="tm.'+t.id+'.minFte" value="'+(t.minFte>0?toIn(t.minFte):'')+'" placeholder="0" style="width:44px" aria-label="Numero minimo di figure di supporto"></td>'+
    R.keys.map(function(k){ return '<td>'+fmtS(supportRefFte(m,t,k))+'</td>'; }).join('')+'</tr>';
  return h+teamCostRow(m,t);
}
var PM_FILTERS = [['all','Tutti i parametri'],['cal','Calendario e assenteismo del modello'],['days','Giorni lavorativi per fase'],['fte','FTE'],['prod','Produttività'],['abs','Assenteismo per fase'],['cap','Capacità fisse e condivise'],['buf','Backlog obiettivo'],['work','Tempo di lavorazione'],['edge','Frecce e smistamenti']];
function paneFte(){
  var m=cur(), all=phases(m), calc=all.filter(function(n){return n.capMode==='calc';}), ex=all.filter(function(n){return n.capMode==='fixed';}), ctm=(m.teams||[]).filter(isCapTeam), dph=all.filter(function(n){return n.capMode!=='unlimited';});
  var f=UI.pmFilter, show=function(g){ return f==='all'||f===g; }, span=R.keys.length;
  function grp(t){ return '<tr class="grp"><td class="rowh" title="'+esc(t)+'">'+esc(t)+'</td><td colspan="'+span+'"></td></tr>'; }
  function row(label, sub, keyBase, map, phf, cls){
    return '<tr'+(cls?' class="'+cls+'"':'')+'><td class="rowh" title="'+esc(label)+'">'+esc(label)+(sub?' <span class="hint">· '+sub+'</span>':'')+'</td>'+R.keys.map(function(k){ var v=mv(map,k); return '<td><input type="text" class="num'+(v!=null?' ovr':'')+'" inputmode="decimal" data-k="'+keyBase+'.'+k+'" value="'+(v!=null?toIn(v):'')+'" placeholder="'+esc(phf(k))+'" aria-label="'+esc(label)+' '+mLabel(k)+'"></td>'; }).join('')+'</tr>';
  }
  var h='<div class="pane-tools"><label>Mostra <select data-ui="pmFilter">'+PM_FILTERS.map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===f?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select></label><span class="hint">Celle vuote = valore base (in grigio). I valori evidenziati sono personalizzati per quel mese. Puoi incollare righe copiate da Excel.</span></div>';
  h+='<div class="tscroll" data-scroll="fte"><table class="grid" data-grid="1"><thead><tr><th class="rowh">Parametro</th>'+monthHeads()+'</tr></thead><tbody>';
  if(show('cal')){
    h+=grp('Modello');
    h+=row('Giorni lavorativi','calendario', 'cal', m.calendar, function(k){ return defaultWD(k); }, 'sub');
    h+=row('Assenteismo %','medio '+fmtS(m.absent)+'%', 'abm', m.absentByMonth, function(){ return toIn(m.absent); }, 'sub');
  }
  if(show('days') && dph.length){ h+=grp('Giorni lavorativi per fase'); dph.forEach(function(n){ h+=row(n.name, n.days!=null?fmtS(n.days)+' gg fissi':'calendario', 'nm.'+n.id+'.daysByMonth', n.daysByMonth, function(k){ return toIn(phaseDaysBase(m,n,k)); }); }); }
  if(show('fte') && calc.length){
    h+=grp('FTE · fasi interne');
    var tms=(m.teams||[]).filter(function(t){ return !isCapTeam(t) && !isSupportTeam(t); }); if(tms.length){ tms.forEach(function(t){ h+=row('Team '+t.name, 'totale base '+fmtS(t.fte), 'tmm.'+t.id, t.fteByMonth, function(){ return toIn(t.fte); }, 'sub'); }); }
    calc.forEach(function(n){ var fm=fteModeOf(m,n);
      if(fm==='fixed') h+=row(n.name, 'base '+fmtS(n.fte), 'nm.'+n.id+'.fteByMonth', n.fteByMonth, function(){ return toIn(n.fte); });
      else h+='<tr><td class="rowh" title="'+esc(n.name)+'">'+esc(n.name)+' <span class="hint">· '+(fm==='share'?fmtS(n.share)+'% del team':'resto del team')+'</span></td>'+R.months.map(function(r){ return '<td><span class="hint">'+fmtS(r.nodes[n.id].fte)+'</span></td>'; }).join('')+'</tr>'; });
    h+='<tr class="tot"><td class="rowh">FTE totali</td>'+R.months.map(function(r){ var t=0; calc.forEach(function(n){ t+=r.nodes[n.id].fte; }); return '<td>'+fmtS(t)+'</td>'; }).join('')+'</tr>';
    supportTeams(m).forEach(function(t){ h+='<tr><td class="rowh" title="'+esc(t.name)+'">'+esc(t.name)+' <span class="hint">· supporto, '+esc(supportRule(m,t))+'</span></td>'+R.keys.map(function(k){ return '<td><span class="hint">'+fmtS(supportFte(m,t,k))+'</span></td>'; }).join('')+'</tr>'; });
    if(supportTeams(m).length) h+='<tr class="tot"><td class="rowh">FTE totali con le figure di supporto</td>'+R.months.map(function(r){ var t=supportTotal(m,r.key); calc.forEach(function(n){ t+=r.nodes[n.id].fte; }); return '<td>'+fmtS(t)+'</td>'; }).join('')+'</tr>';
    h+='<tr class="sub"><td class="rowh">FTE effettivi (al netto assenze)</td>'+R.months.map(function(r){ var t=0; calc.forEach(function(n){ t+=r.nodes[n.id].fteEff; }); return '<td>'+fmtS(t)+'</td>'; }).join('')+'</tr>';
  }
  if(show('prod') && calc.length){ h+=grp('Produttività · '+m.unit+'/giorno/FTE'); calc.forEach(function(n){ h+=row(n.name, 'base '+fmtS(n.prod), 'nm.'+n.id+'.prodByMonth', n.prodByMonth, function(){ return toIn(n.prod); }); }); }
  if(show('abs') && calc.length){ h+=grp('Assenteismo % per fase'); calc.forEach(function(n){ h+=row(n.name, n.absent!=null?'base '+fmtS(n.absent)+'%':'come modello', 'nm.'+n.id+'.absentByMonth', n.absentByMonth, function(k){ return toIn(absBase(m,n,k)); }); }); }
  if(show('cap') && ex.length){ h+=grp('Capacità · fasi esterne ('+m.unit+'/mese)'); ex.forEach(function(n){ h+=row(n.name, 'base '+fmt(n.capFixed), 'nm.'+n.id+'.capByMonth', n.capByMonth, function(){ return toIn(n.capFixed); }); }); }
  if(show('cap') && ctm.length){ h+=grp('Capacità condivisa · team ('+m.unit+'/mese)'); ctm.forEach(function(t){ h+=row('Team '+t.name, 'base '+fmt(t.cap), 'tmc.'+t.id, t.capByMonth, function(){ return toIn(t.cap); }); }); }
  if(show('buf') && dph.length){ h+=grp('Backlog obiettivo'); dph.forEach(function(n){ h+=row(n.name, 'base '+fmtS(n.buffer)+' '+(n.bufMode==='days'?'gg':m.unit), 'nm.'+n.id+'.bufferByMonth', n.bufferByMonth, function(){ return toIn(n.buffer); }); }); }
  if(show('work') && all.length){ h+=grp('Tempo di lavorazione · gg/unità'); all.forEach(function(n){ h+=row(n.name, n.workDays!=null?'base '+fmtS(n.workDays):'automatico', 'nm.'+n.id+'.workByMonth', n.workByMonth, function(k){ return toIn(r2(workBase(n,k))); }); }); }
  if(show('edge') && m.edges.length){
    h+=grp('Frecce · tempo di trasferimento (gg)');
    R.g.order.forEach(function(id){ R.g.outE[id].forEach(function(e){ var a=R.g.byId[e.from], b=R.g.byId[e.to]; h+=row((a.name||'?')+' → '+(b.name||'?'), 'base '+fmtS(e.transit)+' gg', 'em.'+e.id+'.transitByMonth', e.transitByMonth, function(){ return toIn(e.transit); }); }); });
    h+=grp('Frecce · % che passa');
    R.g.order.forEach(function(id){ if(R.g.byId[id].type==='router') return; R.g.outE[id].forEach(function(e){ var a=R.g.byId[e.from], b=R.g.byId[e.to]; h+=row((a.name||'?')+' → '+(b.name||'?'), 'base '+fmtS(e.pct)+'%', 'em.'+e.id+'.pctByMonth', e.pctByMonth, function(){ return toIn(e.pct); }); }); });
  }
  var rts=m.nodes.filter(function(n){return n.type==='router';});
  if(show('edge') && rts.length){ h+=grp('Smistamenti · riempi capacità fino al %'); rts.forEach(function(n){ h+=row(n.name, 'base '+fmtS(n.fill)+'%', 'nm.'+n.id+'.fillByMonth', n.fillByMonth, function(){ return toIn(n.fill); }); }); }
  h+='</tbody></table></div>';
  return h;
}

