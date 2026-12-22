/* ----- bottom panel ----- */
var TABS = [['res','Backlog e risultati'],['chart','Grafico'],['chk','Verifiche'],['fasi','Fasi'],['team','Team'],['vol','Volumi input'],['fte','Parametri mensili']];
var MAIN_TABS = [['map','Map'],['control','Control'],['scn','Scenari'],['res','Risultati']];
var SUB_TABS = {control:['fasi','team','vol','fte'], res:['res','chart','chk'], scn:[], map:[]};
function mainOfTab(t){ return SUB_TABS.control.indexOf(t)>=0 ? 'control' : 'res'; }
function goTab(t){ UI.main=mainOfTab(t); UI.tab=t; }
var METRICS = [['bEnd','Backlog a fine mese'],['cost','Costo'],['inflow','Ingressi'],['proc','Lavorati'],['cap','Capacità'],['sat','Saturazione'],['bdays','Giorni di backlog'],['lt','Lead time fase (gg)'],['wait','Attesa in coda (gg)'],['ltCum','Lead time cumulato (gg)'],['need','FTE necessari'],['fte','FTE disponibili'],['fteEff','FTE effettivi (netto assenze)']];
function metricVal(x, mt){ return x[mt]; }
function meanOf(a){ var v=a.filter(function(x){return x!=null&&!isNaN(x);}); if(!v.length) return null; if(v.some(function(x){return !isFinite(x);})) return Infinity; return v.reduce(function(p,c){return p+c;},0)/v.length; }
function notApplicable(mode, mt){ if(mode==='unlimited') return ['cap','sat','bdays','need','fte','fteEff'].indexOf(mt)>=0; if(mode==='fixed'||mode==='pool') return mt==='need'||mt==='fte'||mt==='fteEff'; return false; }
function metricFmt(v, mt){ if(mt==='sat') return fpct(v); if(mt==='lt'||mt==='wait'||mt==='ltCum') return (v==null||isNaN(v))?'–':(!isFinite(v)?'∞':NF1.format(v)); if(mt==='bdays'||mt==='need'||mt==='fte'||mt==='fteEff') return fmtS(v); return fmt(v); }
function renderBottom(){
  var vAct=VCHK.filter(function(f){return !f.ignored;}), vW=worstSev(vAct);
  if(UI.main!=='scn' && UI.main!=='map' && SUB_TABS[UI.main].indexOf(UI.tab)<0) UI.tab=SUB_TABS[UI.main][0];
  var shown = UI.main==='scn' ? [] : TABS.filter(function(t){ return SUB_TABS[UI.main] && SUB_TABS[UI.main].indexOf(t[0])>=0; });
  $('#tabs').innerHTML = shown.map(function(t){ return '<button class="tab" role="tab" data-act="tab" data-tab="'+t[0]+'" aria-selected="'+(UI.tab===t[0])+'">'+t[1]+(t[0]==='chk'&&vAct.length?' <span class="tcount f-'+vW+'">'+vAct.length+'</span>':'')+'</button>'; }).join('') + '<span class="right">'+(R.diverged?'<span style="color:var(--crit)">Attenzione: un ciclo di rilavorazione supera il 100% e non converge.</span>':'Clic su un mese per vederlo sul flusso')+'</span>';
  var fn = UI.main==='scn' ? paneScn : ({res:paneRes, chart:paneChart, chk:paneChecks, team:paneTeams, fasi:paneFasi, vol:paneVol, fte:paneFte}[UI.tab] || paneRes);
  $('#bottom').innerHTML = fn();
  if(UI.main!=='scn' && UI.tab==='chart') bindChart();
}
function monthHeads(){ return R.keys.map(function(k,i){ return '<th class="mh'+(i===UI.month?' cur':'')+'" data-act="set-month" data-i="'+i+'">'+mLabel(k)+'</th>'; }).join(''); }
function metricSelect(id, val){ return '<label>Metrica <select data-ui="'+id+'">'+METRICS.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===val?' selected':'')+'>'+x[1]+'</option>';}).join('')+'</select></label>'; }
function paneRes(){
  var m=cur(), mt=UI.metric, ph=phases(m), isLT=(mt==='lt'||mt==='wait'||mt==='ltCum');
  var h='<div class="pane-tools"><button class="btn sm opt-btn" data-act="opt" title="Crea uno scenario con la distribuzione degli FTE ottimizzata dentro ogni team">✦ Ottimizza FTE</button>'+metricSelect('metric',mt)+'<span class="hint">'+({cost:'Costo del mese per fase, con il costo proprio o quello del suo team. Si inserisce nel pannello della fase o nella scheda «Team».',bEnd:'Colori: verde nessun backlog, giallo entro '+fmtS(m.threshold)+' gg, rosso oltre soglia.',sat:'Saturazione = (backlog iniziale + ingressi) ÷ capacità.',bdays:'Giorni lavorativi necessari per smaltire il backlog con le risorse del mese.',need:'FTE che servirebbero per lavorare tutti gli ingressi del mese.',lt:'Stima in giorni lavorativi: attesa in coda (backlog medio ÷ lavorato al giorno) + tempo di lavorazione della fase.',wait:'Backlog medio del mese ÷ lavorato al giorno (legge di Little).',ltCum:'Tempo medio dall\'ingresso nel flusso all\'uscita dalla fase, pesato sui volumi delle frecce.'}[mt]||'')+'</span></div>';
  h+='<div class="tscroll" data-scroll="res"><table class="grid"><thead><tr><th class="rowh">Fase</th>'+monthHeads()+'<th>'+((mt==='lt'||mt==='wait'||mt==='ltCum')?'Media':(mt==='bEnd'||mt==='bdays'||mt==='sat'||mt==='fte'||mt==='fteEff'?'Fine periodo':'Totale'))+'</th></tr></thead><tbody>';
  var inputs=m.nodes.filter(function(n){return n.type==='input';}), outs=m.nodes.filter(function(n){return n.type==='output';});
  if(inputs.length){
    var tot=0; h+='<tr class="sub"><td class="rowh">Volumi in ingresso</td>'+R.months.map(function(r,i){ var v=inputs.reduce(function(a,n){return a+r.nodes[n.id].inflow;},0); tot+=v; return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmt(v)+'</td>'; }).join('')+'<td>'+(isLT?'':fmt(tot))+'</td></tr>';
  }
  var colT = R.keys.map(function(){return 0;}), sumable = ['bEnd','inflow','proc','cap','need','fte','fteEff','cost'].indexOf(mt)>=0;
  ph.forEach(function(n){
    var sel=UI.sel&&UI.sel.kind==='node'&&UI.sel.id===n.id, total=0, last=0;
    h+='<tr class="clickable'+(sel?' selrow':'')+'"><td class="rowh" data-act="sel-node" data-id="'+n.id+'" title="'+esc(n.name)+'">'+esc(n.name||'Senza nome')+'</td>';
    R.months.forEach(function(r,i){
      var x=r.nodes[n.id], v=metricVal(x,mt), cls=i===UI.month?'cur':'', sty='';
      if(sumable && v!=null && isFinite(v)) colT[i]+=v||0;
      total += (v!=null&&isFinite(v))?(v||0):0; last=v;
      if(mt==='bEnd'||mt==='bdays'){ var st=phaseStatus(x,m); if(st!=='auto') cls+=' c-'+st; }
      else if(mt==='sat' && !x.unlimited){ cls += v>1.0001?' c-crit':(v>=0.9?' c-warn':''); }
      var txt = notApplicable(x.mode, mt) ? '–' : metricFmt(v,mt);
      h+='<td class="'+cls.trim()+'"'+sty+'>'+txt+'</td>';
    });
    var fin = (mt==='lt'||mt==='wait'||mt==='ltCum') ? meanOf(R.months.map(function(r){return r.nodes[n.id][mt];})) : ((mt==='bEnd'||mt==='bdays'||mt==='sat'||mt==='fte'||mt==='fteEff') ? last : total);
    h+='<td><b>'+(notApplicable(n.capMode,mt)?'–':metricFmt(fin,mt))+'</b></td></tr>';
  });
  if(sumable && ph.length>1){
    var gt = (mt==='bEnd'||mt==='fte'||mt==='fteEff') ? colT[colT.length-1] : colT.reduce(function(a,b){return a+b;},0);
    h+='<tr class="tot"><td class="rowh">Totale fasi</td>'+colT.map(function(v,i){return '<td'+(i===UI.month?' class="cur"':'')+'>'+metricFmt(v,mt)+'</td>';}).join('')+'<td>'+metricFmt(gt,mt)+'</td></tr>';
  }
  if(mt==='fte' && supportTeams(m).length){
    var supT=R.keys.map(function(k,i){ return colT[i]+supportTotal(m,k); }), tdF=function(v,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmtS(v)+'</td>'; };
    supportTeams(m).forEach(function(t){ var sv=R.keys.map(function(k){ return supportFte(m,t,k); }); h+='<tr class="sub"><td class="rowh" title="'+esc(supportRule(m,t))+'">Supporto «'+esc(t.name)+'»</td>'+sv.map(tdF).join('')+'<td>'+fmtS(sv[sv.length-1])+'</td></tr>'; });
    h+='<tr class="tot"><td class="rowh">Totale con le figure di supporto</td>'+supT.map(tdF).join('')+'<td>'+fmtS(supT[supT.length-1])+'</td></tr>';
  }
  if(outs.length && (mt==='ltCum'||mt==='lt')){
    outs.forEach(function(n){ h+='<tr class="tot"><td class="rowh" title="Lead time medio dall\'ingresso all\'output, pesato sui volumi">Lead time end-to-end · '+esc(n.name)+'</td>'+R.months.map(function(r,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+metricFmt(r.nodes[n.id].ltCum,'ltCum')+'</td>'; }).join('')+'<td>'+metricFmt(meanOf(R.months.map(function(r){return r.nodes[n.id].ltCum;})),'ltCum')+'</td></tr>'; });
  }
  if(mt==='cost' && R.costs){
    var cu=esc(m.currency||'€');
    (m.teams||[]).forEach(function(t){ if(!(R.costs.teams[t.id]>0)) return; h+='<tr class="sub"><td class="rowh">Team «'+esc(t.name)+'» · '+(costModeOf(t)==='month'?'costo fisso':(isSupportTeam(t)?'figura di supporto':'FTE non allocati'))+'</td>'+R.costs.months.map(function(mo,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmt(mo.teams[t.id]||0)+'</td>'; }).join('')+'<td>'+fmt(R.costs.teams[t.id])+'</td></tr>'; });
    h+='<tr class="tot"><td class="rowh">Costo totale ('+cu+')</td>'+R.costs.months.map(function(mo,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmt(mo.total)+'</td>'; }).join('')+'<td>'+fmt(R.costs.total)+'</td></tr>';
    if(outs.length){ var dTot=0; h+='<tr class="sub"><td class="rowh">Costo per '+esc(m.unit)+' consegnato ('+cu+')</td>'+R.costs.months.map(function(mo,i){ var d=outs.reduce(function(a,n){ return a+R.months[i].nodes[n.id].inflow; },0); dTot+=d; return '<td'+(i===UI.month?' class="cur"':'')+'>'+(d>0?fmt(mo.total/d,2):'–')+'</td>'; }).join('')+'<td>'+(dTot>0?fmt(R.costs.total/dTot,2):'–')+'</td></tr>'; }
  }
  var dpr=depthCalc(m,R);
  if(dpr.postIds.length){
    h+='<tr class="sub"><td class="rowh" title="Volume che entra nelle fasi POST seguendo solo le % delle frecce, senza limiti di capacità: include riassortimenti e Bad RAP">Volume POST (solo split)</td>'+dpr.months.map(function(x,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmt(x.post)+'</td>'; }).join('')+'<td>'+(isLT?'':fmt(dpr.post))+'</td></tr>';
    h+='<tr class="tot"><td class="rowh" title="Arrivi ÷ volume POST (solo split)">Depth POST (arrivi ÷ volume POST)</td>'+dpr.months.map(function(x,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fdepth(x.depthPost)+'</td>'; }).join('')+'<td>'+fdepth(dpr.depthPost)+'</td></tr>';
    if(dpr.ids.length) h+='<tr class="sub"><td class="rowh" title="Quota del volume POST che non arriva alle foto (riassortimenti, Bad RAP): 1 − volume foto ÷ volume POST">Eliminati dopo POST</td>'+dpr.months.map(function(x,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+(x.elim==null?'–':fpct(x.elim))+'</td>'; }).join('')+'<td>'+(dpr.elim==null?'–':fpct(dpr.elim))+'</td></tr>';
  }
  if(dpr.ids.length){
    h+='<tr class="sub"><td class="rowh" title="Volume che arriva alle fasi foto seguendo solo le % delle frecce, senza limiti di capacità né backlog iniziale">Volume foto (solo split)</td>'+dpr.months.map(function(x,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmt(x.photo)+'</td>'; }).join('')+'<td>'+(isLT?'':fmt(dpr.photo))+'</td></tr>';
    h+='<tr class="tot"><td class="rowh" title="Arrivi ÷ volume foto (solo split)">Depth (arrivi ÷ volume foto)</td>'+dpr.months.map(function(x,i){ return '<td'+(i===UI.month?' class="cur"':'')+'>'+fdepth(x.depth)+'</td>'; }).join('')+'<td>'+fdepth(dpr.depth)+'</td></tr>';
  }
  if(outs.length){
    var to=0; h+='<tr class="sub"><td class="rowh">Consegnati (output)</td>'+R.months.map(function(r,i){ var v=outs.reduce(function(a,n){return a+r.nodes[n.id].inflow;},0); to+=v; return '<td'+(i===UI.month?' class="cur"':'')+'>'+fmt(v)+'</td>'; }).join('')+'<td>'+(isLT?'':fmt(to))+'</td></tr>';
  }
  h+='</tbody></table></div>';
  if(!ph.length) h+='<div class="hint">Nessuna fase nel modello.</div>';
  return h;
}
var SERIES_VARS = ['--s1','--s2','--s3','--s4','--s5','--s6','--s7','--s8'];
function phaseColor(m, n){ var list=m.nodes.filter(function(x){return x.type==='phase';}), i=list.indexOf(n); return i>=0&&i<8 ? 'var('+SERIES_VARS[i]+')' : 'var(--muted)'; }
function paneChart(){
  var m=cur(), mt=UI.chartMetric, ph=phases(m).filter(function(n){ return !notApplicable(n.capMode,mt); });
  var hid = UI.hidden[m.id]||{};
  var h='<div class="pane-tools">'+metricSelect('chartMetric',mt)+'<span class="lg">'+ph.map(function(n){ return '<label><input type="checkbox" data-ui="series" data-id="'+n.id+'"'+(hid[n.id]?'':' checked')+'><i style="background:'+phaseColor(m,n)+'"></i>'+esc(n.name)+'</label>'; }).join('')+'</span></div>';
  h+='<div class="chartbox" id="chartbox"></div>';
  return h;
}
function niceMax(v){ if(!(v>0)) return 1; var e=Math.pow(10,Math.floor(Math.log10(v))), f=v/e; var nf = f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10; return nf*e; }
var chartData=null;
function bindChart(){
  var box=$('#chartbox'); if(!box) return;
  var m=cur(), mt=UI.chartMetric, hid=UI.hidden[m.id]||{};
  var ph=phases(m).filter(function(n){ return !hid[n.id] && !notApplicable(n.capMode,mt); });
  var Wd=Math.max(320, box.clientWidth||900), Hd=270, ml=58, mr= ph.length<=4?150:20, mt0=14, mb=28;
  var series = ph.map(function(n){ return {n:n, color:phaseColor(m,n), vals:R.months.map(function(r){ var v=metricVal(r.nodes[n.id],mt); return isFinite(v)?v:null; })}; });
  var mx=0; series.forEach(function(s){ s.vals.forEach(function(v){ if(v!=null) mx=Math.max(mx,v); }); });
  if(mt==='sat') mx=Math.max(mx,1.05);
  var ymax=niceMax(mx*1.05), N=R.keys.length, pw=Wd-ml-mr, phh=Hd-mt0-mb;
  function X(i){ return ml + (N===1?pw/2: i*pw/(N-1)); }
  function Y(v){ return mt0 + phh - (v/ymax)*phh; }
  var s='<svg viewBox="0 0 '+Wd+' '+Hd+'" height="'+Hd+'" role="img" aria-label="'+esc(METRICS.filter(function(x){return x[0]===mt;})[0][1])+' per fase">';
  for(var t=0;t<=4;t++){ var v=ymax*t/4, y=Y(v); s+='<line class="'+(t===0?'bl':'gl')+'" x1="'+ml+'" x2="'+(Wd-mr)+'" y1="'+y+'" y2="'+y+'"/><text class="ax" x="'+(ml-8)+'" y="'+(y+4)+'" text-anchor="end">'+metricFmt(v,mt)+'</text>'; }
  R.keys.forEach(function(k,i){ if(N>18 && i%2) return; s+='<text class="ax" x="'+X(i)+'" y="'+(Hd-8)+'" text-anchor="middle"'+(i===UI.month?' style="fill:var(--accent);font-weight:600"':'')+'>'+mLabel(k)+'</text>'; });
  if(mt==='sat') s+='<line class="ref" x1="'+ml+'" x2="'+(Wd-mr)+'" y1="'+Y(1)+'" y2="'+Y(1)+'"/><text class="ax" x="'+(Wd-mr-4)+'" y="'+(Y(1)-5)+'" text-anchor="end">100%</text>';
  if(mt==='bdays' && m.threshold>0 && m.threshold<ymax) s+='<line class="ref" x1="'+ml+'" x2="'+(Wd-mr)+'" y1="'+Y(m.threshold)+'" y2="'+Y(m.threshold)+'"/><text class="ax" x="'+(Wd-mr-4)+'" y="'+(Y(m.threshold)-5)+'" text-anchor="end">soglia '+fmtS(m.threshold)+' gg</text>';
  var ends=[];
  series.forEach(function(se){
    var d='', started=false;
    se.vals.forEach(function(v,i){ if(v==null){ started=false; return; } d+=(started?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1)+' '; started=true; });
    s+='<path d="'+d+'" fill="none" stroke="'+se.color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    var li=se.vals.length-1; if(se.vals[li]!=null){ s+='<circle cx="'+X(li)+'" cy="'+Y(se.vals[li])+'" r="4" fill="'+se.color+'" stroke="var(--surface)" stroke-width="2"/>'; ends.push({y:Y(se.vals[li]), name:se.n.name, color:se.color}); }
  });
  if(ph.length<=4){ ends.sort(function(a,b){return a.y-b.y;}); for(var j=1;j<ends.length;j++){ if(ends[j].y-ends[j-1].y<14) ends[j].y=ends[j-1].y+14; } ends.forEach(function(e){ s+='<text class="dl" x="'+(Wd-mr+10)+'" y="'+(e.y+4)+'">'+esc(e.name.length>20?e.name.slice(0,19)+'…':e.name)+'</text>'; }); }
  s+='<line class="cross" id="cross" x1="0" x2="0" y1="'+mt0+'" y2="'+(mt0+phh)+'" style="display:none"/>';
  s+='<rect id="chit" x="'+ml+'" y="'+mt0+'" width="'+pw+'" height="'+phh+'" fill="transparent"/>';
  s+='</svg><div class="ttip" id="ttip"></div>';
  if(!series.length) s='<div class="hint" style="padding:30px 0;text-align:center">Seleziona almeno una fase nella legenda.</div>';
  box.innerHTML=s;
  chartData={X:X, N:N, series:series, mt:mt, pw:pw, ml:ml, Wd:Wd};
  var hit=$('#chit'); if(!hit) return;
  hit.addEventListener('mousemove', function(ev){
    var svg=box.querySelector('svg'), rc=svg.getBoundingClientRect(), sx=(ev.clientX-rc.left)*Wd/rc.width;
    var i = N===1?0:clamp(Math.round((sx-ml)/(pw/(N-1))),0,N-1);
    var cr=$('#cross'); cr.setAttribute('x1',X(i)); cr.setAttribute('x2',X(i)); cr.style.display='';
    var tt=$('#ttip'), rows=series.map(function(se){ return {v:se.vals[i], se:se}; }).sort(function(a,b){ return (b.v||0)-(a.v||0); });
    tt.innerHTML='<h5>'+mLong(R.keys[i])+'</h5>'+rows.map(function(r){ return '<div><span><i style="background:'+r.se.color+'"></i>'+esc(r.se.n.name)+'</span><b>'+metricFmt(r.v,mt)+'</b></div>'; }).join('');
    tt.style.display='block';
    var px = X(i)*rc.width/Wd, left = px+14; if(left+tt.offsetWidth>box.clientWidth) left=px-14-tt.offsetWidth;
    tt.style.left=left+'px'; tt.style.top='8px';
  });
  hit.addEventListener('mouseleave', function(){ var cr=$('#cross'); if(cr) cr.style.display='none'; var tt=$('#ttip'); if(tt) tt.style.display='none'; });
  hit.addEventListener('click', function(ev){ var svg=box.querySelector('svg'), rc=svg.getBoundingClientRect(), sx=(ev.clientX-rc.left)*Wd/rc.width; UI.month = N===1?0:clamp(Math.round((sx-ml)/(pw/(N-1))),0,N-1); render(); });
}
function paneFasi(){
  var m=cur(), ph=phases(m), k=R.keys[UI.month];
  var h='<div class="hint">Modifica i parametri di tutte le fasi in un colpo solo. Qui imposti i valori base; quelli diversi mese per mese si impostano nella scheda «Parametri mensili» (le celle con il bordo blu hanno mesi personalizzati).</div>';
  h+='<div class="tscroll" data-scroll="fasi"><table class="grid" data-grid="1"><thead><tr><th class="rowh">Fase</th><th>Team / fornitore</th><th>Capacità</th><th>Produttività<br><small>'+esc(m.unit)+'/giorno/FTE</small></th><th>FTE base</th><th>Assenteismo %</th><th>Capacità fissa<br><small>'+esc(m.unit)+'/mese</small></th><th>Giorni fissi<br><small>vuoto = calendario</small></th><th>Backlog iniziale</th><th>Backlog obiettivo</th><th>Lavorazione<br><small>gg/unità</small></th><th>Capacità '+mLabel(k)+'</th><th>Backlog fine '+mLabel(R.keys[R.keys.length-1])+'</th><th></th></tr></thead><tbody>';
  ph.forEach(function(n){
    var x=R.months[UI.month].nodes[n.id], xl=R.months[R.months.length-1].nodes[n.id], st=phaseStatus(xl,m), md=n.capMode;
    var MM={prod:'prodByMonth',fte:'fteByMonth',capFixed:'capByMonth',days:'daysByMonth',absent:'absentByMonth',workDays:'workByMonth'};
    function inp(f,v,on,lab,ph2){ var mc=MM[f]?nOv(n[MM[f]]):0; return '<td><input type="text" class="num'+(mc&&on?' hasm':'')+'"'+(mc&&on?' title="Valore base: in '+mc+(mc===1?' mese':' mesi')+' è diverso (scheda «Parametri mensili»)"':'')+' inputmode="decimal" data-k="n.'+n.id+'.'+f+'" value="'+(on?toIn(v):'')+'"'+(ph2?' placeholder="'+ph2+'"':'')+(on?'':' disabled placeholder="–"')+' aria-label="'+lab+'"></td>'; }
    h+='<tr><td class="rowh"><input type="text" class="wide" data-k="n.'+n.id+'.name" value="'+esc(n.name)+'" aria-label="Nome fase"></td>'+
      '<td class="l">'+teamSelectCell(m,n)+'</td>'+
      '<td class="l">'+capModeSel(n,'capsel')+'</td>'+
      inp('prod',n.prod,md==='calc','Produttività')+
      (md==='calc' && fteModeOf(m,n)!=='fixed' ? '<td><span class="hint" title="Calcolato dal team">'+(fteModeOf(m,n)==='share'?fmtS(n.share)+'% → ':'resto → ')+fmtS(x.fte)+'</span></td>' : inp('fte',n.fte,md==='calc','FTE'))+
      inp('absent',n.absent,md==='calc','Assenteismo %',toIn(m.absent))+
      (md==='pool' ? '<td><span class="hint" title="Quota della capacità condivisa del team in '+mLabel(k)+'">cond. '+fmt(x.cap)+'</span></td>' : inp('capFixed',n.capFixed,md==='fixed','Capacità fissa mensile'))+
      inp('days',n.days,md!=='unlimited','Giorni lavorativi','cal.')+
      inp('backlog0',n.backlog0,true,'Backlog iniziale')+
      '<td><div style="display:flex;gap:3px;justify-content:flex-end"><input type="text" class="num'+(nOv(n.bufferByMonth)&&md!=='unlimited'?' hasm':'')+'" inputmode="decimal" data-k="n.'+n.id+'.buffer" value="'+(md!=='unlimited'?toIn(n.buffer):'')+'"'+(md==='unlimited'?' disabled placeholder="–"':' placeholder="0"')+' style="width:56px" aria-label="Backlog obiettivo"><select data-k="n.'+n.id+'.bufMode"'+(md==='unlimited'?' disabled':'')+' style="padding:2px;font-size:12px" aria-label="Unità"><option value="units"'+(n.bufMode!=='days'?' selected':'')+'>'+esc(m.unit)+'</option><option value="days"'+(n.bufMode==='days'?' selected':'')+'>gg</option></select></div></td>'+
      inp('workDays',n.workDays,true,'Tempo di lavorazione',toIn(r2(defaultWork(n))))+
      '<td>'+(md==='unlimited'?'∞':fmt(x.cap))+'</td>'+
      '<td class="'+(st!=='auto'?'c-'+st:'')+'">'+fmt(xl.bEnd)+'</td>'+
      '<td><button class="btn sm ghost danger" data-act="del-node" data-id="'+n.id+'" aria-label="Elimina fase">✕</button></td></tr>';
  });
  h+='</tbody></table></div><div><button class="btn sm" data-act="add-node" data-type="phase">+ Aggiungi fase</button></div>';
  return h;
}
function paneVol(){
  var m=cur(), ins=m.nodes.filter(function(n){return n.type==='input';});
  var h='<div class="hint">Volumi in ingresso per mese ('+esc(m.unit)+'). Puoi incollare righe copiate da Excel partendo da una cella.</div>';
  h+='<div class="tscroll" data-scroll="vol"><table class="grid" data-grid="1"><thead><tr><th class="rowh">Input</th>'+monthHeads()+'<th>Totale</th></tr></thead><tbody>';
  var colT=R.keys.map(function(){return 0;});
  ins.forEach(function(n){
    var tot=0;
    h+='<tr><td class="rowh"><button class="btn ghost sm" style="color:var(--accent)" data-act="sel-node" data-id="'+n.id+'">'+esc(n.name||'Senza nome')+'</button></td>'+R.keys.map(function(k,i){ var v=+(n.volumes[k])||0; tot+=v; colT[i]+=v; return '<td><input type="text" class="num" inputmode="decimal" data-k="nm.'+n.id+'.volumes.'+k+'" value="'+toIn(n.volumes[k])+'" aria-label="'+esc(n.name)+' '+mLabel(k)+'"></td>'; }).join('')+'<td><b>'+fmt(tot)+'</b></td></tr>';
  });
  if(ins.length>1) h+='<tr class="tot"><td class="rowh">Totale</td>'+colT.map(function(v){return '<td>'+fmt(v)+'</td>';}).join('')+'<td>'+fmt(colT.reduce(function(a,b){return a+b;},0))+'</td></tr>';
  h+='</tbody></table></div>';
  if(!ins.length) h+='<div class="hint">Nessun input: aggiungine uno con «+ Input».</div>';
  h+='<div><button class="btn sm" data-act="add-node" data-type="input">+ Aggiungi input</button></div>';
  return h;
}
function paneTeams(){
  var m=cur(), teams=m.teams||[], span=R.keys.length+2;
  var undefinedNames={}; m.nodes.forEach(function(n){ if(n.type==='phase' && n.capMode==='calc' && String(n.team||'').trim() && !teamOf(m,n)) undefinedNames[String(n.team).trim()]=1; });
  var und=Object.keys(undefinedNames);
  var h='<div class="pane-tools"><button class="btn sm" data-act="team-add">+ Team in FTE</button><button class="btn sm" data-act="team-add" data-kind="cap">+ Capacità condivisa</button><button class="btn sm" data-act="team-add" data-kind="support">+ Figura di supporto</button><button class="btn sm opt-btn" data-act="opt">✦ Ottimizza FTE</button>'+(und.length?'<button class="btn sm" data-act="team-from-names">Crea team dai nomi già usati ('+und.length+')</button>':'')+
    '<span class="hint">Team in FTE: definisci le persone totali e come si dividono tra le fasi (la riga «Differenza» deve essere 0). Capacità condivisa: un volume mensile unico, senza FTE, che le fasi del team si spartiscono in base al lavoro o per priorità. Figura di supporto: nessuna produttività, le persone si calcolano da un rapporto (es. 1 TL ogni 15 Operator).</span></div>';
  if(teams.some(function(t){ return t.resMode==='flex' && !isCapTeam(t) && !isSupportTeam(t); })){ var L=m.learning||LEARN_DEFAULT;
    h+='<div class="pane-tools"><span class="hint">Curva di apprendimento dei nuovi temps (produttività):</span> mese di ingresso <input type="text" class="num" inputmode="decimal" data-k="m.learn0" value="'+toIn(Math.round(L[0]*100))+'" style="width:44px" aria-label="Produttività nel mese di ingresso">% · mese dopo <input type="text" class="num" inputmode="decimal" data-k="m.learn1" value="'+toIn(Math.round(L[1]*100))+'" style="width:44px" aria-label="Produttività nel secondo mese">% · poi <input type="text" class="num" inputmode="decimal" data-k="m.learn2" value="'+toIn(Math.round(L[2]*100))+'" style="width:44px" aria-label="Produttività dal terzo mese">% <span class="hint">· il costo è pieno dal mese di ingresso</span></div>'; }
  if(!teams.length){ return h+'<div class="hint" style="padding:12px 0">Nessun team definito. Crea un team e poi assegnalo alle fasi dal loro pannello o dalla scheda «Fasi».</div>'; }
  h+='<div class="tscroll" data-scroll="team"><table class="grid" data-grid="1"><thead><tr><th class="rowh">Team / fase</th><th class="l">Totale e ripartizione</th>'+monthHeads()+'</tr></thead><tbody>';
  teams.forEach(function(t){
    var ph=m.nodes.filter(function(n){ return n.type==='phase' && teamOf(m,n)===t; });
    var kindSel='<select class="capsel" data-k="tm.'+t.id+'.kind" aria-label="Tipo di team" style="max-width:118px"><option value="fte"'+(!isCapTeam(t)&&!isSupportTeam(t)?' selected':'')+'>FTE</option><option value="cap"'+(isCapTeam(t)?' selected':'')+'>Capacità</option><option value="support"'+(isSupportTeam(t)?' selected':'')+'>Supporto</option></select>';
    var nameCell='<td class="rowh"><div style="display:flex;gap:4px;align-items:center"><input type="text" class="mid" data-k="tm.'+t.id+'.name" value="'+esc(t.name)+'" aria-label="Nome team">'+kindSel+'<button class="btn sm ghost danger" data-act="team-del" data-id="'+t.id+'" aria-label="Elimina team">✕</button></div>'+(isSupportTeam(t)?'</td>':
      '<div style="display:flex;gap:4px;align-items:center;margin-top:3px"><select class="capsel" data-k="tm.'+t.id+'.resMode" aria-label="Risorse fisse o modificabili" title="Modificabile: l\'ottimizzazione può aggiungere capacità (team esterni) o temps interi con curva di apprendimento (team interni). Fisso: FTE e capacità restano come inseriti." style="max-width:140px"><option value="fixed"'+(t.resMode==='fixed'?' selected':'')+'>Fisso</option><option value="flex"'+(t.resMode!=='fixed'?' selected':'')+'>Modificabile</option></select>'+
      (t.resMode==='flex'?'<span class="hint">max temps</span><input type="text" class="num" inputmode="numeric" data-k="tm.'+t.id+'.maxAdd" value="'+toIn(t.maxAdd)+'" style="width:44px" aria-label="Massimo di temps aggiuntivi">':'')+'</div></td>');
    if(isSupportTeam(t)){ h+=supportRows(m,t,nameCell); return; }
    if(isCapTeam(t)){
      h+='<tr class="teamrow">'+nameCell+'<td class="l">Capacità <input type="text" class="num" inputmode="decimal" data-k="tm.'+t.id+'.cap" value="'+toIn(t.cap)+'" style="width:72px" aria-label="Capacità mensile base"> <select class="capsel" data-k="tm.'+t.id+'.split" aria-label="Regola di ripartizione" title="Come si divide la capacità tra le fasi"><option value="load"'+(t.split!=='prio'?' selected':'')+'>in base al lavoro</option><option value="prio"'+(t.split==='prio'?' selected':'')+'>per priorità</option></select></td>'+
        R.keys.map(function(k){ var v=mv(t.capByMonth,k); return '<td><input type="text" class="num'+(v!=null?' ovr':'')+'" inputmode="decimal" data-k="tmc.'+t.id+'.'+k+'" value="'+(v!=null?toIn(v):'')+'" placeholder="'+toIn(t.cap)+'" aria-label="Capacità '+esc(t.name)+' '+mLabel(k)+'"></td>'; }).join('')+'</tr>';
      if(!ph.length) h+='<tr><td class="rowh"><span class="hint">Nessuna fase assegnata</span></td><td colspan="'+(span-1)+'"></td></tr>';
      var pord=poolOrder(m,t), rest=ph.filter(function(n){ return pord.indexOf(n)<0; });
      pord.concat(rest).forEach(function(n){
        var inPool=n.capMode==='pool', last=pord[pord.length-1]===n;
        var left = !inPool ? '<span class="hint">non usa la capacità del team</span> <button class="btn sm" data-act="fix" data-fix="pool-on" data-id="'+n.id+'">Usa</button>'
          : (t.split==='prio' ? 'Priorità <input type="text" class="num" inputmode="decimal" data-k="n.'+n.id+'.poolPrio" value="'+toIn(n.poolPrio)+'" style="width:44px" aria-label="Priorità">'+(last&&pord.length>1?' <span class="hint">· prende il resto</span>':'') : '<span class="hint">quota in base a backlog + ingressi</span>');
        h+='<tr class="clickable"><td class="rowh" data-act="sel-node" data-id="'+n.id+'" title="'+esc(n.name)+'">↳ '+esc(n.name)+'</td><td class="l">'+left+'</td>'+
          R.months.map(function(r){ var x=r.nodes[n.id]; if(!inPool) return '<td><span class="hint">–</span></td>'; return '<td title="Capacità assegnata '+fmt(x.cap)+' · lavorati '+fmt(x.proc)+' · backlog fine '+fmt(x.bEnd)+'"><span class="hint">'+fmt(x.proc)+'</span><br><small class="mono">/ '+fmt(x.cap)+'</small></td>'; }).join('')+'</tr>';
      });
      h+='<tr class="sub"><td class="rowh">Lavorati</td><td></td>'+R.months.map(function(r){ var s0=0; pord.forEach(function(n){ s0+=r.nodes[n.id].proc; }); return '<td>'+fmt(s0)+'</td>'; }).join('')+'</tr>';
      h+='<tr class="tot"><td class="rowh">Capacità non usata</td><td></td>'+R.months.map(function(r){ var s0=0; pord.forEach(function(n){ s0+=r.nodes[n.id].proc; }); var d=teamCap(t,r.key)-s0, bl=pord.reduce(function(a,n){ return a+r.nodes[n.id].bEnd; },0); var cls=d>0.5?'':(bl>0.5?'c-crit':'c-ok'); return '<td class="'+cls+'" title="'+(d>0.5?'Capacità rimasta libera: le fasi non avevano abbastanza lavoro':(bl>0.5?'Capacità esaurita: '+fmt(bl)+' in backlog':'Capacità usata tutta'))+'">'+(d>0.5?fmt(d):'0')+'</td>'; }).join('')+'</tr>';
      h+=teamCostRow(m,t);
      return;
    }
    h+='<tr class="teamrow">'+nameCell+
      '<td class="l">Totale <input type="text" class="num" inputmode="decimal" data-k="tm.'+t.id+'.fte" value="'+toIn(t.fte)+'" style="width:60px" aria-label="FTE totali base"></td>'+
      R.keys.map(function(k){ var v=mv(t.fteByMonth,k); return '<td><input type="text" class="num'+(v!=null?' ovr':'')+'" inputmode="decimal" data-k="tmm.'+t.id+'.'+k+'" value="'+(v!=null?toIn(v):'')+'" placeholder="'+toIn(t.fte)+'" aria-label="FTE '+esc(t.name)+' '+mLabel(k)+'"></td>'; }).join('')+'</tr>';
    var hasFx=m.nodes.some(function(n){ return n.type==='phase' && (n.capMode==='fixed'||n.capMode==='pool') && teamOf(m,n)===t; });
    var capUsed=R.keys.some(function(k){ return +(t.capAdd||{})[k]>0; }), showCap=t.resMode!=='fixed' && (t.kind==='cap' || hasFx) && (t.resMode==='flex' || capUsed), showHires=t.resMode==='flex' && t.kind!=='cap';
    if(showCap){
      var cs=0; R.keys.forEach(function(k){ cs=Math.max(cs,+(t.capAdd||{})[k]||0); });
      h+='<tr><td class="rowh">↳ Capacità aggiunta</td><td class="l"><span class="hint">item/mese · massimo '+(t.maxAdd>0?t.maxAdd:'nessuno (decide il costo)')+'</span></td>'+
        R.keys.map(function(k){ var v=(t.capAdd||{})[k]; return '<td><input type="text" class="num'+(v?' ovr':'')+'" inputmode="decimal" data-k="tmc.'+t.id+'.'+k+'" value="'+(v?toIn(v):'')+'" placeholder="0" aria-label="Capacità aggiunta '+esc(t.name)+' '+mLabel(k)+'"></td>'; }).join('')+'</tr>';
    }
    if(showHires){
      var cum=0; R.keys.forEach(function(k){ cum+=(+(t.hires||{})[k]||0); });
      h+='<tr><td class="rowh">↳ Temps in ingresso</td><td class="l"><span class="hint">numeri interi · in forza '+cum+(t.maxAdd>0?' su max '+t.maxAdd:' (nessun massimo)')+'</span></td>'+
        R.keys.map(function(k){ var v=(t.hires||{})[k]; return '<td><input type="text" class="num'+(v?' ovr':'')+'" inputmode="numeric" data-k="tmh.'+t.id+'.'+k+'" value="'+(v?v:'')+'" placeholder="0" aria-label="Temps in ingresso '+esc(t.name)+' '+mLabel(k)+'"></td>'; }).join('')+'</tr>';
      h+='<tr class="sub"><td class="rowh">↳ FTE produttivi</td><td></td>'+R.keys.map(function(k){ var tot=teamTotal(t,k,m), hd=teamHead(t,k); return '<td'+(Math.abs(tot-hd)>0.005?' title="In forza '+fmtS(hd)+': i nuovi temps non rendono ancora al 100%"':'')+'>'+fmtS(tot)+'</td>'; }).join('')+'</tr>';
    }
    if(!ph.length) h+='<tr><td class="rowh"><span class="hint">Nessuna fase assegnata</span></td><td colspan="'+(span-1)+'"></td></tr>';
    ph.forEach(function(n){
      var fm=fteModeOf(m,n), calc=n.capMode==='calc';
      var modeSel = calc ? '<select class="capsel" data-k="n.'+n.id+'.fteMode" aria-label="Come riceve gli FTE"><option value="fixed"'+(fm==='fixed'?' selected':'')+'>FTE fissi</option><option value="share"'+(fm==='share'?' selected':'')+'>Quota %</option><option value="rest"'+(fm==='rest'?' selected':'')+'>Resto</option></select>'+(fm==='share'?' <input type="text" class="num" inputmode="decimal" data-k="n.'+n.id+'.share" value="'+toIn(n.share)+'" style="width:52px" aria-label="Quota %">%':'')+(fm==='fixed'?' <input type="text" class="num" inputmode="decimal" data-k="n.'+n.id+'.fte" value="'+toIn(n.fte)+'" style="width:52px" aria-label="FTE base">':'')
                       : '<span class="hint">capacità '+(n.capMode==='fixed'?'fissa':'illimitata')+': non usa FTE</span>';
      h+='<tr class="clickable"><td class="rowh" data-act="sel-node" data-id="'+n.id+'" title="'+esc(n.name)+'">↳ '+esc(n.name)+'</td><td class="l">'+modeSel+'</td>'+
        R.months.map(function(r,i){ var x=r.nodes[n.id];
          if(!calc) return '<td><span class="hint">–</span></td>';
          if(fm==='fixed'){ var v=mv(n.fteByMonth,r.key); return '<td><input type="text" class="num'+(v!=null?' ovr':'')+'" inputmode="decimal" data-k="nm.'+n.id+'.fteByMonth.'+r.key+'" value="'+(v!=null?toIn(v):'')+'" placeholder="'+toIn(n.fte)+'"></td>'; }
          if(fm==='share'){ var sv=mv(n.shareByMonth,r.key); return '<td><input type="text" class="num'+(sv!=null?' ovr':'')+'" inputmode="decimal" data-k="nm.'+n.id+'.shareByMonth.'+r.key+'" value="'+(sv!=null?toIn(sv):'')+'" placeholder="'+toIn(n.share)+'%" title="= '+fmtS(x.fte)+' FTE"></td>'; }
          return '<td><span class="hint" title="Resto del team">'+fmtS(x.fte)+'</span></td>'; }).join('')+'</tr>';
    });
    h+='<tr class="sub"><td class="rowh">Allocati</td><td></td>'+R.keys.map(function(k){ var rf=resolveFte(m,k); return '<td>'+fmtS(teamAlloc(m,t,k,rf))+'</td>'; }).join('')+'</tr>';
    h+='<tr class="tot"><td class="rowh">Differenza (totale − allocati)</td><td></td>'+R.keys.map(function(k){ var rf=resolveFte(m,k), d=teamTotal(t,k,m)-teamAlloc(m,t,k,rf), cls=Math.abs(d)<0.05?'c-ok':(d<0?'c-crit':'c-warn'); return '<td class="'+cls+'">'+(Math.abs(d)<0.05?'0':((d>0?'+':'−')+fmtS(Math.abs(d))))+'</td>'; }).join('')+'</tr>';
    h+=teamCostRow(m,t);
  });
  h+='</tbody></table></div>';
  var loose=m.nodes.filter(function(n){ return n.type==='phase' && n.capMode==='calc' && !teamOf(m,n); });
  if(loose.length) h+='<div class="hint">Fasi interne senza team dimensionato: '+loose.map(function(n){ return '<button class="flink" data-act="sel-node" data-id="'+n.id+'">'+esc(n.name)+'</button>'; }).join(', ')+'.</div>';
  return h;
}
