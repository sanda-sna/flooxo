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

/* ---------- ottimizzazione FTE: obiettivi, vincoli, ricerca ----------
   Obiettivi (combinabili, con peso), vincoli (attivabili) e blocchi (fasi o gruppi di fasi con la stessa
   etichetta «tipo di risorsa») sono tutti in optSettings. La ricerca sposta FTE tra le fasi di un team,
   mese per mese, e può anche far variare il totale del team entro una percentuale. */
var OPT_KEYS = ['cost','bl','end','ext','lt','fte'];
var OPT_OBJECTIVES = [['cost','Costo totale più basso'],['bl','Backlog più basso (somma dei mesi)'],['end','Backlog di fine periodo più basso'],['ext','Meno volume mandato all\'esterno dagli smistamenti'],['lt','Lead time end-to-end più breve'],['fte','Meno FTE impiegati']];
var OPT_W = {H:3, M:1, L:0.3};
function optDefaults(){ return {obj:{bl:{on:true,w:'M'}}, noCrit:true, target:false, budget:null, vary:0, step:0.5, min:0, max:null, from:0, lockTags:{}, lockPhases:{}, teams:{}}; }
function normOpt(o){
  var out=optDefaults(); if(!o || typeof o!=='object') return out;
  if(o.obj && typeof o.obj==='object'){ out.obj={}; OPT_KEYS.forEach(function(k){ var x=o.obj[k]; if(x && x.on) out.obj[k]={on:true, w:['H','M','L'].indexOf(x.w)>=0?x.w:'M'}; }); }
  out.noCrit = o.noCrit!==false; out.target = !!o.target;
  out.budget = (o.budget!=null && isFinite(+o.budget) && +o.budget>0) ? +o.budget : null;
  out.vary = clamp(isFinite(+o.vary)?+o.vary:0, 0, 50);
  out.step = [1,0.5,0.25].indexOf(+o.step)>=0 ? +o.step : 0.5;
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
function optScore(o, base, S){
  var pen=0, s=0;
  if(S.noCrit || S.target) pen += o.crit*1e9;
  if(S.target) pen += o.warn*1e8;
  if(S.budget>0 && o.cost!=null) pen += Math.max(0, o.cost-S.budget)*1e6;
  var key={cost:'cost', bl:'bl', end:'blEnd', ext:'ext', lt:'lt', fte:'fte'}, floor={cost:1, bl:1, end:1, ext:1, lt:0.1, fte:1};
  Object.keys(S.obj).forEach(function(k){ var d=S.obj[k]; if(!d||!d.on) return; var v=o[key[k]]; if(v==null) return; s += (OPT_W[d.w]||1) * v / Math.max(base[key[k]]||0, floor[k]); });
  return pen + s + 1e-4*o.bl/Math.max(base.bl||0,1);
}
function optStart(src, S, teamIds){
  S=normOpt(S);
  var W=normModel(clone(src)), keys=monthKeys(W.start,W.months), byId={}; W.nodes.forEach(function(n){ byId[n.id]=n; });
  var minG = S.vary>0 ? 1 : 2;
  /* team «modificabili» in FTE: invece di spostare FTE, l'ottimizzazione aggiunge temps interi (curva di apprendimento, massimo del team).
     I temps arrivano alle fasi del team (a quelle che prendono «il resto», altrimenti in parti uguali). */
  var hireTeams=teamIds.map(function(id){ return W.teams.filter(function(x){ return x.id===id; })[0]; }).filter(function(t){ return t && t.resMode==='flex' && t.kind!=='cap' && t.maxAdd>0 && teamCalcPhases(W,t).length>0; });
  /* team «modificabili» a capacità (esterni, pool, fasi a capacità fissa): l'ottimizzazione aggiunge capacità (t.capAdd, in item/mese) fino a «massimo». */
  function capPhases(t){ return W.nodes.filter(function(n){ return n.type==='phase' && (n.capMode==='fixed'||n.capMode==='pool') && teamOf(W,n)===t; }); }
  var capTeams=teamIds.map(function(id){ return W.teams.filter(function(x){ return x.id===id; })[0]; }).filter(function(t){ return t && t.resMode==='flex' && t.maxAdd>0 && (t.kind==='cap' || (t.kind!=='cap' && !teamCalcPhases(W,t).length)) && capPhases(t).length>0; });
  var isHire={}; hireTeams.forEach(function(t){ isHire[t.id]=1; t.hires=t.hires||{}; });
  var isCapT={}; capTeams.forEach(function(t){ isCapT[t.id]=1; t.capAdd=t.capAdd||{}; t._unit=Math.max(1,Math.round(t.maxAdd/10)); });
  teamIds=teamIds.filter(function(id){ return !isHire[id] && !isCapT[id]; });
  var groups=teamIds.map(function(id){ var t=W.teams.filter(function(x){ return x.id===id; })[0]; return t ? {t:t, ids:teamCalcPhases(W,t).map(function(n){ return n.id; })} : null; }).filter(function(g){ return g && g.ids.length>=minG; });
  var init={}, tot0=[]; keys.forEach(function(k){ var rf=resolveFte(W,k); groups.forEach(function(g){ g.ids.forEach(function(id){ (init[id]=init[id]||{})[k]=rf[id]||0; }); }); });
  groups.forEach(function(g,gi){ tot0[gi]={}; keys.forEach(function(k){ tot0[gi][k]=g.ids.reduce(function(a,id){ return a+init[id][k]; },0); }); });
  groups.forEach(function(g){ g.ids.forEach(function(id){ var n=byId[id]; n.fteMode='fixed'; n.fteByMonth={}; keys.forEach(function(k){ n.fteByMonth[k]=init[id][k]; }); }); });
  var allIds=[]; groups.forEach(function(g){ allIds=allIds.concat(g.ids); }); hireTeams.forEach(function(t){ teamCalcPhases(W,t).forEach(function(n){ allIds.push(n.id); }); }); capTeams.forEach(function(t){ capPhases(t).forEach(function(n){ allIds.push(n.id); }); });
  var cap0={}; capTeams.forEach(function(t){ cap0[t.id]=JSON.parse(JSON.stringify(t.capAdd)); });
  var hire0={}; hireTeams.forEach(function(t){ hire0[t.id]=JSON.parse(JSON.stringify(t.hires)); });
  function locked(id){ var n=byId[id]; return !!(S.lockPhases[id] || (n.resTag && S.lockTags[n.resTag])); }
  function evalAll(){ var R=simulate(W); return optAll(W,R,computeCosts(W,R),allIds); }
  var before=evalAll(), startScore=optScore(before,before,S), best=startScore;
  var moves=[]; groups.forEach(function(g,gi){ var free=g.ids.filter(function(id){ return !locked(id); });
    keys.forEach(function(k,ki){ if(ki<S.from) return;
      free.forEach(function(a){ free.forEach(function(b){ if(a!==b) moves.push([k,a,b,gi]); }); });
      if(S.vary>0) free.forEach(function(id){ moves.push([k,null,id,gi]); moves.push([k,id,null,gi]); }); }); });
  hireTeams.forEach(function(t){ keys.forEach(function(k,ki){ if(ki<S.from) return; moves.push(['H',t,k,1]); moves.push(['H',t,k,-1]); }); });
  capTeams.forEach(function(t){ keys.forEach(function(k,ki){ if(ki<S.from) return; moves.push(['C',t,k,1]); moves.push(['C',t,k,-1]); }); });
  function hireCum(t){ var s=0; Object.keys(t.hires).forEach(function(k){ s+=t.hires[k]; }); return s; }
  function groupTotal(gi,k){ return groups[gi].ids.reduce(function(a,id){ return a+byId[id].fteByMonth[k]; },0); }
  function apply(mv,d){
    if(mv[0]==='C'){ if(Math.abs(d-S.step)>1e-9) return false; var t=mv[1], k=mv[2], u=mv[3]*t._unit, c=t.capAdd[k]||0, nv=c+u;
      if(nv<0 || nv>t.maxAdd+1e-9) return false;
      if(nv===0) delete t.capAdd[k]; else t.capAdd[k]=nv; return true; }
    if(mv[0]==='H'){ if(Math.abs(d-S.step)>1e-9) return false; var t=mv[1], k=mv[2], dd=mv[3], c=t.hires[k]||0;
      if(c+dd<0) return false; if(dd>0 && hireCum(t)+dd>t.maxAdd) return false;
      if(c+dd===0) delete t.hires[k]; else t.hires[k]=c+dd; return true; }
    var k=mv[0], a=mv[1]&&byId[mv[1]], b=mv[2]&&byId[mv[2]], gi=mv[3];
    if(a && a.fteByMonth[k]-d < S.min-1e-9) return false;
    if(b && S.max && b.fteByMonth[k]+d > S.max+1e-9) return false;
    if(!a || !b){ var nt=groupTotal(gi,k)+(b?d:-d), v=S.vary/100; if(nt>tot0[gi][k]*(1+v)+1e-9 || nt<tot0[gi][k]*(1-v)-1e-9) return false; }
    if(a) a.fteByMonth[k]-=d; if(b) b.fteByMonth[k]+=d; return true;
  }
  function undo(mv,d){
    if(mv[0]==='C'){ var t=mv[1], k=mv[2], u=mv[3]*t._unit, nv=(t.capAdd[k]||0)-u; if(nv<=0) delete t.capAdd[k]; else t.capAdd[k]=nv; return; }
    if(mv[0]==='H'){ var t=mv[1], k=mv[2], dd=mv[3], c=t.hires[k]||0; if(c-dd===0) delete t.hires[k]; else t.hires[k]=c-dd; return; }
    var k=mv[0], a=mv[1]&&byId[mv[1]], b=mv[2]&&byId[mv[2]]; if(a) a.fteByMonth[k]+=d; if(b) b.fteByMonth[k]-=d; }
  var deltas=[S.step*8, S.step*4, S.step*2, S.step], pass=0, mi=0, di=0, improved=false, evals=0, done=false;
  function step(ms){
    var tEnd=Date.now()+ms;
    while(!done && Date.now()<tEnd){
      if(!moves.length){ done=true; break; }
      if(mi>=moves.length){ mi=0; di++; if(di>=deltas.length){ di=0; pass++; if(!improved || pass>=25){ done=true; break; } improved=false; } }
      var mv=moves[mi], d=deltas[di];
      if(apply(mv,d)){ evals++; var sc=optScore(evalAll(),before,S); if(sc<best-1e-9){ best=sc; improved=true; continue; } undo(mv,d); }
      mi++;
    }
    return done;
  }
  function progress(){ return Math.min(0.97,(pass*deltas.length*moves.length+di*moves.length+mi)/(Math.max(1,moves.length*deltas.length*Math.min(25,pass+2)))); }
  function info(){ return {pass:pass, evals:evals, better:best<startScore-1e-9}; }
  function finish(early){
    groups.forEach(function(g,gi){
      g.ids.forEach(function(id){ var n=byId[id], vals=keys.map(function(k){ return r2(n.fteByMonth[k]); });
        var changed=keys.some(function(k,i){ return Math.abs(vals[i]-init[id][k])>1e-6; });
        n.fte=vals[0]; n.fteByMonth={}; keys.forEach(function(k,i){ if(Math.abs(vals[i]-n.fte)>1e-9) n.fteByMonth[k]=vals[i]; });
        if(changed) n.note=(n.note?n.note+' · ':'')+'Scenario ottimizzato: FTE ridistribuiti nel team «'+g.t.name+'»'+(S.vary>0?' (totale variabile entro ±'+S.vary+'%).':' (totale invariato).'); });
      if(S.vary>0) keys.forEach(function(k){ var s=r2(g.ids.reduce(function(a,id){ var n=byId[id]; return a+(n.fteByMonth[k]!=null?n.fteByMonth[k]:n.fte); },0)); if(Math.abs(s-tot0[gi][k])>1e-6){ g.t.fteByMonth=g.t.fteByMonth||{}; g.t.fteByMonth[k]=s; } });
    });
    hireTeams.forEach(function(t){ var cum=hireCum(t); var any=keys.some(function(k){ return (t.hires[k]||0)!==((hire0[t.id]||{})[k]||0); }); if(any) t.note=(t.note?t.note+' · ':'')+'Scenario ottimizzato: '+cum+' temps in ingresso (massimo '+t.maxAdd+').'; });
    capTeams.forEach(function(t){ var any=keys.some(function(k){ return (t.capAdd[k]||0)!==((cap0[t.id]||{})[k]||0); }); if(any) t.note=(t.note?t.note+' · ':'')+'Scenario ottimizzato: capacità aggiunta fino a '+Math.max.apply(null,keys.map(function(k){ return t.capAdd[k]||0; }))+' item/mese (massimo '+t.maxAdd+').'; delete t._unit; });
    var after=evalAll(), changes=[];
    capTeams.forEach(function(t){ var c=keys.map(function(k){ var a0=(cap0[t.id]||{})[k]||0, a1=t.capAdd[k]||0; return a0!==a1?[k,a0,a1]:null; }).filter(Boolean); if(c.length) changes.push({team:t.name, name:'Capacità aggiunta (item/mese)', c:c}); });
    hireTeams.forEach(function(t){ var c=keys.map(function(k){ var a0=(hire0[t.id]||{})[k]||0, a1=t.hires[k]||0; return a0!==a1?[k,a0,a1]:null; }).filter(Boolean); if(c.length) changes.push({team:t.name, name:'Temps in ingresso (interi)', c:c}); });
    groups.forEach(function(g){ g.ids.forEach(function(id){ var n=byId[id], c=keys.map(function(k){ var a0=init[id][k], a1=(n.fteByMonth[k]!=null?n.fteByMonth[k]:n.fte); return Math.abs(a1-a0)>1e-6?[k,a0,a1]:null; }).filter(Boolean); if(c.length) changes.push({team:g.t.name, name:n.name, c:c}); }); });
    var hints=[]; try{ var Ra=simulate(W), seen={};
      W.nodes.forEach(function(P){ if(P.type!=='phase') return; var bad=Ra.months.some(function(r){ var st=phaseStatus(r.nodes[P.id],W); return st==='crit'||st==='warn'; }); if(!bad) return;
        W.edges.forEach(function(e){ if(e.to!==P.id) return; var N=Ra.g.byId[e.from]; if(!N||N.type==='router') return; var sib=W.edges.filter(function(x){ return x.from===N.id && x.to!==P.id && Ra.g.byId[x.to] && Ra.g.byId[x.to].type==='phase'; }); if(!sib.length) return;
          sib.forEach(function(x){ var S2=Ra.g.byId[x.to], t2=teamOf(W,S2), spare=Ra.months.some(function(r){ var s=r.nodes[S2.id]; return s.cap>0 && s.sat<0.9; }); var flex=t2&&t2.resMode==='flex';
            if((spare||flex) && !seen[P.id+'|'+S2.id]){ seen[P.id+'|'+S2.id]=1; hints.push('«'+(P.name||'fase')+'» resta in backlog perché riceve una quota fissa ('+Math.round(+e.pct||0)+'%) da «'+(N.name||'nodo')+'», mentre «'+(S2.name||'fase')+'» ha '+(flex?'temps aggiungibili':'capacità libera')+'. Inserisci uno smistamento (per priorità o automatico) tra «'+(N.name||'nodo')+'» e le due fasi: così ciò che «'+(P.name||'fase')+'» non riesce a fare passa a «'+(S2.name||'fase')+'».'); } }); }); }); }catch(_){ }
    return {W:W, S:S, hints:hints.slice(0,3), before:before, after:after, changes:changes, early:!!early, groups:groups.length+hireTeams.length+capTeams.length, moves:moves.length,
      checks:{noCrit:S.noCrit&&!S.target ? after.crit===0 : null, target:S.target ? (after.crit+after.warn===0) : null, budget:(S.budget>0&&after.cost!=null) ? after.cost<=S.budget+1e-6 : null}};
  }
  return {step:step, progress:progress, info:info, finish:finish, groups:groups.length+hireTeams.length+capTeams.length, moves:moves.length};
}

