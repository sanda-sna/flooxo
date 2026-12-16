function phaseStatus(r, m){
  if(!r) return 'ok';
  if(r.unlimited) return 'auto';
  if(r.bEnd<0.5) return 'ok';
  if(r.target>0 && r.bEnd<=r.target+0.5) return 'ok';
  if(r.bdays<=m.threshold) return 'warn';
  return 'crit';
}
function teamCalcPhases(m,t){ return m.nodes.filter(function(n){ return n.type==='phase' && n.capMode==='calc' && teamOf(m,n)===t; }); }
function overflowTargets(m,R){ var t={}; m.edges.forEach(function(e){ var a=R.g.byId[e.from], b=R.g.byId[e.to]; if(a&&b&&a.type==='router'&&b.type==='phase'&&(b.capMode==='fixed'||b.capMode==='pool')) t[b.id]=1; }); return t; }

/* ---------- ottimizzazione: obiettivi e vincoli (optSettings) e misure sul risultato ----------
   Obiettivi (combinabili, con peso), vincoli (attivabili) e blocchi (fasi o gruppi di fasi con la stessa
   etichetta «tipo di risorsa») sono in optSettings. La ricerca dell'ottimo è in optlp.js (programmazione lineare intera). */
var OPT_KEYS = ['cost','bl','end','ext','lt','fte'];
var OPT_OBJECTIVES = [['cost','Costo totale più basso'],['bl','Backlog più basso (somma dei mesi)'],['end','Backlog di fine periodo più basso'],['ext','Meno volume mandato all\'esterno dagli smistamenti'],['lt','Lead time end-to-end più breve'],['fte','Meno FTE impiegati']];
var OPT_W = {H:3, M:1, L:0.3};
function optDefaults(){ return {obj:{bl:{on:true,w:'M'}}, noCrit:true, target:false, budget:null, vary:0, step:0.5, min:0, max:null, from:0, lockTags:{}, lockPhases:{}, teams:{}}; }
function normOpt(o){
  var out=optDefaults(); if(!o || typeof o!=='object') return out;
  if(o.obj && typeof o.obj==='object'){ out.obj={}; OPT_KEYS.forEach(function(k){ var x=o.obj[k]; if(x && x.on) out.obj[k]={on:true, w:['H','M','L'].indexOf(x.w)>=0?x.w:'M'}; }); }
  out.noCrit = o.noCrit!==false; out.target = !!o.target;
  out.budget = (o.budget!=null && isFinite(+o.budget) && +o.budget>0) ? +o.budget : null;
  out.vary = 0;   /* il totale degli FTE di un team non varia mai: si redistribuiscono solo le persone tra le fasi */
  out.step = +o.step===1 ? 1 : 0.5;
  out.min = isFinite(+o.min) ? Math.max(0,+o.min) : 0;
  out.max = (o.max!=null && isFinite(+o.max) && +o.max>0) ? +o.max : null;
  out.from = Math.max(0, Math.round(+o.from||0));
  out.lockTags={}; if(o.lockTags) Object.keys(o.lockTags).forEach(function(k){ if(o.lockTags[k]) out.lockTags[String(k).slice(0,40)]=true; });
  out.lockPhases={}; if(o.lockPhases) Object.keys(o.lockPhases).forEach(function(k){ if(o.lockPhases[k]) out.lockPhases[String(k)]=true; });
  out.teams={}; if(o.teams) Object.keys(o.teams).forEach(function(k){ if(o.teams[k]===false) out.teams[String(k)]=false; });
  return out;
}
function optAll(m, R, C, ids){
  var ov=overflowTargets(m,R), o={crit:0, warn:0, bl:0, blEnd:0, ext:0, lt:null, cost:(C&&C.any)?C.total:null, fte:0}, ltS=0, ltW=0, L=R.months.length, set={};
  (ids||[]).forEach(function(id){ set[id]=1; });
  R.months.forEach(function(r,i){ m.nodes.forEach(function(n){ var x=r.nodes[n.id];
    if(n.type==='phase'){ var st=phaseStatus(x,m); if(st==='crit') o.crit++; else if(st==='warn') o.warn++;
      if(n.capMode!=='unlimited'){ o.bl+=x.bEnd; if(i===L-1) o.blEnd+=x.bEnd; }
      if(ov[n.id]) o.ext+=x.inflow; if(set[n.id]) o.fte+=x.fte||0; }
    else if(n.type==='output' && x.ltCum!=null && isFinite(x.ltCum) && x.inflow>0){ ltS+=x.inflow*x.ltCum; ltW+=x.inflow; } }); });
  o.lt = ltW>0 ? ltS/ltW : null; return o;
}
function optMetrics(m,R){ return optAll(m,R,null,null); }

