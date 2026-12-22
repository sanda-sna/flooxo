/* ---------- simulation ---------- */
function simulate(m){
  var keys = monthKeys(m.start, m.months), g = analyze(m), byId=g.byId;
  var prevB = {}, outHist=[], months=[], cum={};
  m.nodes.forEach(function(n){ prevB[n.id] = n.type==='phase' ? Math.max(0,+n.backlog0||0) : 0; cum[n.id]=0; });
  var diverged = false;
  keys.forEach(function(k,t){
    var cap={}, days={}, fte={}, ab={}, tgt={}, rf=resolveFte(m,k);
    /* smistamento «automatico a costo minimo»: le uscite si riempiono dalla meno cara alla più cara.
       Costo di un'uscita = costo per item equivalente (per item, per FTE e fisso divisi per la capacità del mese)
       sommato lungo tutto il flusso a valle. A parità vale la priorità. */
    var ucM={}, roM={};
    function unitCost(id){ if(ucM[id]!=null) return ucM[id]; ucM[id]=0; var n=byId[id], own=0, s=0;
      if(n.type==='phase'){ var ru=costRule(m,n); if(ru){ var rate=tsAt(ru.obj,'cost',k)||0;
        if(ru.mode==='item') own=rate;
        else if(ru.mode==='fte' && fte[id]>0 && cap[id]>0 && isFinite(cap[id])) own=rate*fte[id]/cap[id];   // costo per item equivalente degli FTE
        else if(ru.mode==='month' && cap[id]>0 && isFinite(cap[id])) own=rate/cap[id]; } }
      if(n.type==='router'){ var o=routerOrder(id); if(hasPlan(n,o,k)){ var sp=0; o.forEach(function(e){ sp+=planAt(e,k)||0; }); o.forEach(function(e){ s+= sp>0 ? (planAt(e,k)||0)/sp*unitCost(e.to) : 0; }); } else s=o.length?unitCost(o[0].to):0; }
      else g.outE[id].forEach(function(e){ s+=pctAt(e,k)/100*unitCost(e.to); });
      return (ucM[id]=own+s); }
    function routerOrder(id){ if(roM[id]) return roM[id]; var n=byId[id], o=routerOuts(g,id);
      if(n.mode==='auto' || (n.mode==='plan' && n.planFallback==='auto')) o=o.map(function(e,i){ return {e:e,i:i,c:unitCost(e.to)}; }).sort(function(a,b){ return (a.c-b.c)||(a.i-b.i); }).map(function(x){ return x.e; });
      return (roM[id]=o); }
    m.nodes.forEach(function(n){
      if(n.type!=='phase') return;
      days[n.id] = phaseDays(m,n,k);
      fte[n.id] = n.capMode!=='calc' ? 0 : (rf[n.id]||0);
      ab[n.id] = n.capMode==='calc' ? absRate(m,n,k) : 0;
      cap[n.id] = n.capMode==='unlimited' ? Infinity : (n.capMode==='fixed' ? fixedCap(n,k)+capAddAt(teamOf(m,n),k) : (n.capMode==='pool' ? 0 : Math.max(0,prodAt(n,k)*days[n.id]*fte[n.id]*(1-ab[n.id]))));
      tgt[n.id] = n.capMode==='unlimited' ? 0 : bufferAt(n,k,cap[n.id],days[n.id]);
    });
    // shared-capacity teams: one monthly capacity split among their phases each iteration
    var pools=[], poolOf={};
    (m.teams||[]).forEach(function(t){ if(!isCapTeam(t)) return; var ph=poolOrder(m,t); if(!ph.length) return; var P={t:t, ids:ph.map(function(n){return n.id;}), C:teamCap(t,k)}; pools.push(P); P.ids.forEach(function(id){ poolOf[id]=P; }); });
    var dem={}, offer={};
    function poolSplit(){
      var d=0;
      pools.forEach(function(P){
        var C=P.C, sh={}, tot=0;
        P.ids.forEach(function(id){ var v=Math.max(0, prevB[id]+(dem[id]||0)); sh[id]=v; tot+=v; });
        if(P.t.split==='prio'){ var rem=C; P.ids.forEach(function(id,i){ var a = i===P.ids.length-1 ? rem : Math.min(rem, sh[id]); sh[id]=a; rem-=a; }); }
        else P.ids.forEach(function(id){ sh[id] = tot>0 ? C*sh[id]/tot : C/P.ids.length; });
        P.ids.forEach(function(id){ d=Math.max(d, Math.abs(sh[id]-cap[id])); cap[id]=sh[id]; var n=byId[id]; tgt[id]=bufferAt(n,k,cap[id],days[id]); });
      });
      return d;
    }
    var out={}, inflow={}; m.nodes.forEach(function(n){ out[n.id]=0; inflow[n.id]=0; });
    var it, delta=1, alloc={};
    function eFlow(e){
      if(byId[e.from].type==='router') return alloc[e.id]||0;
      var src = e.lag>0 ? (t-e.lag>=0 ? outHist[t-e.lag][e.from] : 0) : out[e.from];
      return src*pctAt(e, e.lag>0&&t-e.lag>=0 ? keys[t-e.lag] : k)/100;
    }
    for(it=0; it<400 && delta>1e-7; it++){
      delta = pools.length ? poolSplit() : 0;
      g.order.forEach(function(id){
        var n=byId[id], inf=0;
        if(n.type==='input'){ inf = Math.max(0, +(n.volumes&&n.volumes[k])||0); }
        else g.inE[id].forEach(function(e){ inf += eFlow(e); });
        if(n.type==='router'){
          var rem=inf, ro=routerOrder(id), fl=fillAt(n,k)/100;
          if(hasPlan(n,ro,k)){      /* ripartizione calcolata dall'ottimizzazione: percentuali del mese sul flusso in ingresso */
            var spl=0; ro.forEach(function(e){ spl+=planAt(e,k)||0; });
            ro.forEach(function(e){ var a2 = spl>0 ? inf*(planAt(e,k)||0)/spl : 0; delta=Math.max(delta, Math.abs(a2-(alloc[e.id]||0))); alloc[e.id]=a2; if(pools.length) offer[e.id]=a2; });
            ro=[];
          }
          ro.forEach(function(e,i){
            var a, tn=byId[e.to]; if(pools.length){ delta=Math.max(delta, Math.abs(rem-(offer[e.id]||0))); offer[e.id]=rem; }
            if(i===ro.length-1) a=rem;
            else {
              var free=Infinity;
              if(tn.type==='phase' && isFinite(cap[tn.id])){ var other=0; g.inE[tn.id].forEach(function(e2){ if(e2.id!==e.id) other+=eFlow(e2); }); free=Math.max(0, cap[tn.id]*fl + (tgt[tn.id]||0) - prevB[tn.id] - other); }
              a=Math.min(rem, free);
            }
            delta=Math.max(delta, Math.abs(a-(alloc[e.id]||0))); alloc[e.id]=a; rem-=a;
          });
        }
        if(poolOf[id]){ var dm=0; g.inE[id].forEach(function(e){ dm += byId[e.from].type==='router' ? (offer[e.id]||0) : eFlow(e); }); dem[id]=dm; }
        var o = n.type==='phase' ? Math.min(prevB[id]+inf, cap[id]) : inf;
        if(!isFinite(o)) o = prevB[id]+inf;
        delta = Math.max(delta, Math.abs(o-out[id]));
        out[id]=o; inflow[id]=inf;
      });
      if(out && Object.keys(out).some(function(i){ return out[i]>1e13; })){ diverged=true; break; }
    }
    if(delta>1e-3) diverged = true;
    var r = {key:k, nodes:{}, edges:{}};
    m.nodes.forEach(function(n){
      var id=n.id, inf=inflow[id];
      if(n.type==='phase'){
        var bS=prevB[id], c=cap[id], p=out[id], bE=Math.max(0,bS+inf-p); if(bE<1e-6) bE=0;
        var md = n.capMode, calc = md==='calc', PL=poolOf[id];
        var perDay = md==='unlimited' ? Infinity : ((md==='fixed'||md==='pool') ? (days[id]>0 ? c/days[id] : 0) : prodAt(n,k)*fte[id]*(1-ab[id]));
        var pd = prodAt(n,k)*days[id]*(1-ab[id]);
        var outSum = g.outE[id].reduce(function(a,e){return a+pctAt(e,k);},0);
        r.nodes[id] = {type:'phase', inflow:inf, cap:c, proc:p, bStart:bS, bEnd:bE, days:days[id], fte:fte[id], abs:ab[id], fteEff:fte[id]*(1-ab[id]), prod:prodAt(n,k), target:tgt[id]||0, mode:md, unlimited:md==='unlimited', ext:md==='fixed', pool:md==='pool', poolTeam:PL?PL.t.name:'', poolCap:PL?PL.C:0,
          sat: c>0 ? (bS+inf)/c : ((bS+inf)>0?Infinity:0),
          util: c>0&&isFinite(c) ? p/c : 0,
          bdays: bE<=0 ? 0 : (perDay>0 ? bE/perDay : Infinity),
          need: !calc ? null : (pd>0 ? inf/pd : (inf>0?Infinity:0)),
          needClear: !calc ? null : (pd>0 ? (bS+inf)/pd : ((bS+inf)>0?Infinity:0)),
          exit: p*Math.max(0,1-outSum/100), outSum:outSum, hasOut:g.outE[id].length>0};
        prevB[id]=bE;
      } else if(n.type==='router'){
        var ro2=routerOrder(id), al={}; ro2.forEach(function(e){ al[e.id]=alloc[e.id]||0; });
        var uco={}; ro2.forEach(function(e){ uco[e.id]=unitCost(e.to); }); if(!r.ucost) Object.defineProperty(r,'ucost',{value:{}, enumerable:false}); r.ucost[id]=uco;   // non enumerabile: non entra nei risultati confrontati/esportati
        r.nodes[id] = {type:'router', inflow:inf, proc:inf, alloc:al, order:ro2.map(function(e){return e.id;}), fill:fillAt(n,k), outSum:ro2.length?100:0, exit:ro2.length?0:inf, hasOut:ro2.length>0};
      } else if(n.type==='input'){
        var os = g.outE[id].reduce(function(a,e){return a+pctAt(e,k);},0);
        r.nodes[id] = {type:'input', inflow:inf, proc:inf, exit:inf*Math.max(0,1-os/100), outSum:os, hasOut:g.outE[id].length>0};
      } else {
        cum[id]+=inf; r.nodes[id] = {type:'output', inflow:inf, cum:cum[id]};
      }
    });
    m.edges.forEach(function(e){ if(!byId[e.from]||!byId[e.to]) return; r.edges[e.id] = eFlow(e); });
    leadTimes(m, g, r, k);
    outHist.push(out); months.push(r);
  });
  return {keys:keys, months:months, g:g, diverged:diverged};
}
function phaseDays(m,n,k){ var v=n.daysByMonth&&n.daysByMonth[k]; if(v!=null&&v!=='') return +v; return (n.days!=null) ? +n.days : calDays(m,k); }
function phaseDaysBase(m,n,k){ return (n.days!=null) ? +n.days : calDays(m,k); }
function mv(map,k){ return (map && map[k]!=null && map[k]!=='') ? +map[k] : null; }
function nOv(map){ return map ? Object.keys(map).length : 0; }
function prodAt(n,k){ var v=mv(n.prodByMonth,k); return v!=null ? v : (+n.prod||0); }
function transitAt(e,k){ var v=mv(e.transitByMonth,k); return v!=null ? v : (+e.transit||0); }
function planAt(e,k){ var v=e.planByMonth&&e.planByMonth[k]; return (v!=null&&isFinite(+v)) ? +v : null; }
function hasPlan(n,outs,k){ if(n.mode!=='plan') return false; for(var i=0;i<outs.length;i++){ if(planAt(outs[i],k)!=null) return true; } return false; }
function pctAt(e,k){ var v=mv(e.pctByMonth,k); return v!=null ? v : (+e.pct||0); }
function absBase(m,n,k){ if(n && n.absent!=null) return +n.absent; var v=mv(m.absentByMonth,k); return v!=null ? v : (+m.absent||0); }
function teamByName(m,name){ if(!name||!m.teams) return null; var key=String(name).trim().toLowerCase(); if(!key) return null; for(var i=0;i<m.teams.length;i++){ if(m.teams[i].name.trim().toLowerCase()===key) return m.teams[i]; } return null; }
function isCapTeam(t){ return !!t && t.kind==='cap'; }
function capAddAt(t,k){ return (t && t.resMode!=='fixed' && t.capAdd && +t.capAdd[k]>0) ? +t.capAdd[k] : 0; }
function teamCap(t,k){ var v=mv(t.capByMonth,k); return Math.max(0, (v!=null ? v : (+t.cap||0)) + capAddAt(t,k)); }
function teamOf(m,n){ if(!n) return null; if(n.teamId && m.teams){ for(var i=0;i<m.teams.length;i++){ if(m.teams[i].id===n.teamId) return m.teams[i]; } } return teamByName(m,n.team); }
function relinkTeams(m){ (m.nodes||[]).forEach(function(n){ if(n.type!=='phase') return; var t=teamOf(m,n); if(t){ n.teamId=t.id; n.team=t.name; } else n.teamId=''; }); return m; }
function poolTeamOf(m,n){ if(!n||n.type!=='phase'||n.capMode!=='pool') return null; var t=teamOf(m,n); return isCapTeam(t)?t:null; }
function poolPhases(m,t){ return m.nodes.filter(function(n){ return n.type==='phase' && n.capMode==='pool' && teamOf(m,n)===t; }); }
function poolOrder(m,t){ var ph=poolPhases(m,t); return ph.map(function(n,i){ return {n:n,i:i}; }).sort(function(a,b){ return ((a.n.poolPrio||0)-(b.n.poolPrio||0)) || (a.i-b.i); }).map(function(o){ return o.n; }); }
function teamBase(t,k){ var v=mv(t.fteByMonth,k); return v!=null ? v : (+t.fte||0); }
/* Temps in ingresso (solo team «modificabili» in FTE): t.hires = {mese: n interi}. Curva di apprendimento m.learning = [mese di ingresso, mese dopo, dal terzo in poi]. */
var LEARN_DEFAULT = [0.65, 0.75, 1];
function learnAt(m, age){ var L=(m&&m.learning)||LEARN_DEFAULT; return age<=0 ? L[0] : (age===1 ? L[1] : L[2]); }
function hiresActive(t){ return !!t && t.resMode==='flex' && t.kind!=='cap' && t.kind!=='support' && !!t.hires; }
function hiresHead(t,k){ if(!hiresActive(t)) return 0; var s=0; Object.keys(t.hires).forEach(function(j){ if(j<=k) s+=+t.hires[j]||0; }); return s; }
function hiresProd(m,t,k){ if(!hiresActive(t)) return 0; var s=0; Object.keys(t.hires).forEach(function(j){ if(j<=k) s+=(+t.hires[j]||0)*learnAt(m,monthIndex(j,k)); }); return s; }
function monthIndex(a,b){ var A=a.split('-'), B=b.split('-'); return (+B[0]-+A[0])*12+(+B[1]-+A[1]); }
function teamHead(t,k){ return teamBase(t,k)+hiresHead(t,k); }
function teamTotal(t,k,m){ return teamBase(t,k)+(m?hiresProd(m,t,k):0); }
function shareAt(n,k){ var v=mv(n.shareByMonth,k); return v!=null ? v : (+n.share||0); }
function fixedFte(n,k){ var v=mv(n.fteByMonth,k); return v!=null ? v : (+n.fte||0); }
function fteModeOf(m,n){ var t=teamOf(m,n); return (t && !isSupportTeam(t)) ? (n.fteMode||'fixed') : 'fixed'; }
function resolveFte(m,k){
  var res={}, groups={};
  m.nodes.forEach(function(n){
    if(n.type!=='phase'||n.capMode!=='calc') return;
    var t=teamOf(m,n), mode=t?(n.fteMode||'fixed'):'fixed';
    if(!t || isSupportTeam(t)){ res[n.id]=fixedFte(n,k); return; }
    var g=groups[t.id]||(groups[t.id]={t:t, used:0, rest:[]});
    if(mode==='share'){ res[n.id]=teamTotal(t,k,m)*shareAt(n,k)/100; g.used+=res[n.id]; }
    else if(mode==='rest'){ g.rest.push(n.id); }
    else { res[n.id]=fixedFte(n,k); g.used+=res[n.id]; }
  });
  /* i temps assunti arrivano alle fasi del team: a quelle che prendono «il resto», altrimenti in parti uguali a tutte le fasi del team */
  Object.keys(groups).forEach(function(id){ var g=groups[id]; if(g.rest.length || g.t.hiresPlan) return; var hp=hiresProd(m,g.t,k); if(!(hp>0)) return;
    var ids=m.nodes.filter(function(n){ return n.type==='phase'&&n.capMode==='calc'&&teamOf(m,n)===g.t&&(n.fteMode||'fixed')!=='share'; }).map(function(n){ return n.id; }); ids.forEach(function(nid){ res[nid]=(res[nid]||0)+hp/ids.length; }); });
  Object.keys(groups).forEach(function(id){ var g=groups[id]; if(!g.rest.length) return; var each=Math.max(0, teamTotal(g.t,k,m)-g.used)/g.rest.length; g.rest.forEach(function(nid){ res[nid]=each; }); });
  return res;
}
function teamAlloc(m,t,k,rf){ var s=0; m.nodes.forEach(function(n){ if(n.type==='phase'&&n.capMode==='calc'&&teamOf(m,n)===t) s+=rf[n.id]||0; }); return s; }
function absRate(m,n,k){ var v=mv(n&&n.absentByMonth,k); if(v==null) v=absBase(m,n,k); return clamp(+v||0,0,95)/100; }
function workBase(n,k){ return n.workDays!=null ? +n.workDays : defaultWork(n,k); }
function workAt(n,k){ var v=mv(n.workByMonth,k); return v!=null ? v : workBase(n,k); }
function r2(v){ return Math.round(v*100)/100; }
function bufferAt(n,k,capk,daysk){ var v=mv(n.bufferByMonth,k); if(v==null) v=+n.buffer||0; if(n.bufMode==='days'){ return (daysk>0&&isFinite(capk)) ? v*capk/daysk : 0; } return v; }
function fillAt(n,k){ var v=mv(n.fillByMonth,k); return v!=null ? v : (n.fill!=null ? +n.fill : 100); }
function routerOuts(g,id){ return g.outE[id].slice().sort(function(a,b){ return (a.prio||0)-(b.prio||0); }); }
function fixedCap(n,k){ var v=n.capByMonth&&n.capByMonth[k]; return Math.max(0, (v!=null&&v!=='') ? +v : (+n.capFixed||0)); }
function defaultWork(n,k){ if(n.capMode==='calc'){ var p = k ? prodAt(n,k) : (+n.prod||0); return p>0 ? 1/p : 0; } return 0; }
function leadTimes(m, g, r, k){
  // Little: attesa = backlog medio del mese ÷ lavorato al giorno; + tempo di lavorazione della fase
  m.nodes.forEach(function(n){
    var x=r.nodes[n.id]; if(n.type!=='phase') return;
    var avgB=(x.bStart+x.bEnd)/2, perDay = x.days>0 ? x.proc/x.days : 0;
    x.wait = avgB<0.5 ? 0 : (perDay>0 ? avgB/perDay : Infinity);
    x.work = workAt(n,k);
    x.lt = x.wait + x.work;
  });
  var outLT={}, inLT={}, transIn={}; m.nodes.forEach(function(n){ outLT[n.id]=0; inLT[n.id]=null; });
  var lagD = calDays(m,k);
  for(var it=0; it<200; it++){
    var delta=0;
    g.order.forEach(function(id){
      var n=byId(id); if(n.type==='input'){ outLT[id]=0; return; }
      var sw=0, sv=0, cnt=0, su=0;
      var tw=0, tsum=0, tu=0;
      g.inE[id].forEach(function(e){ var w=r.edges[e.id]||0, tr=transitAt(e,k), v=outLT[e.from]+(e.lag||0)*lagD+tr; sw+=w; sv+=w*v; su+=v; cnt++; tw+=w*tr; tu+=tr; });
      transIn[id] = cnt ? (sw>1e-9 ? tw/sw : tu/cnt) : 0;
      var li = cnt ? (sw>1e-9 ? sv/sw : su/cnt) : null;
      inLT[id]=li;
      var o = n.type==='phase' ? (li||0) + r.nodes[id].lt : (li||0);
      if(isFinite(o)&&isFinite(outLT[id])) delta=Math.max(delta,Math.abs(o-outLT[id])); else if(o!==outLT[id]) delta=1;
      outLT[id]=o;
    });
    if(delta<1e-6) break;
  }
  function byId(id){ return g.byId[id]; }
  m.nodes.forEach(function(n){ var x=r.nodes[n.id]; if(n.type==='phase'){ x.ltIn=inLT[n.id]; x.ltCum=outLT[n.id]; x.transitIn=transIn[n.id]||0; } else if(n.type==='output'||n.type==='router'){ x.ltCum=inLT[n.id]; } });
}
