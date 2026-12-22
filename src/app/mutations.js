/* ---------- mutations by key ---------- */
function findNode(m,id){ return m.nodes.filter(function(n){return n.id===id;})[0]; }
function findEdge(m,id){ return m.edges.filter(function(e){return e.id===id;})[0]; }
function setByKey(k, raw, checked){
  var m=cur(), p=k.split('.'), v;
  var num = parseNum(raw);
  if(p[0]==='n'){
    var n=findNode(m,p[1]); if(!n) return; var f=p[2];
    if(f==='mode'){ if(raw==='prio'||raw==='auto') n.mode=raw; else if(raw==='plan' && m.edges.some(function(e){ return e.from===n.id && e.planByMonth && Object.keys(e.planByMonth).length; })){ n.planFallback=n.mode==='auto'?'auto':'prio'; n.mode='plan'; } }
    else if(f==='team'){ var oldT=teamOf(m,n), newT=teamByName(m,String(raw)); if(isSupportTeam(newT)) return; n.team=String(raw); n.teamId=newT?newT.id:'';
      if(isCapTeam(newT)){ if(n.capMode!=='unlimited') n.capMode='pool'; }
      else if(n.capMode==='pool'){ var k1=monthKeys(m.start,1)[0]; if(!(n.capFixed>0)) n.capFixed=oldT?Math.round(teamCap(oldT,k1)):0; n.capMode=newT?'calc':'fixed'; } }
    else if(f==='name'||f==='note'){ n[f]=String(raw); }
    else if(f==='poolPrio'){ n.poolPrio = isNaN(num)?0:Math.round(num); }
    else if(f==='fteMode'){ if(['fixed','share','rest'].indexOf(raw)>=0){ if(raw==='share' && !(n.share>0)){ var tt=teamOf(m,n), k0=monthKeys(m.start,1)[0], tot=tt?teamTotal(tt,k0,m):0; n.share = tot>0 ? r2(fixedFte(n,k0)/tot*100) : 0; } n.fteMode=raw; } }
    else if(f==='share'){ n.share = isNaN(num)?0:clamp(num,0,100); }
    else if(f==='capMode'){ if(['calc','fixed','unlimited','pool'].indexOf(raw)<0) return; if(raw==='fixed' && !(n.capFixed>0)){ var k0=monthKeys(m.start,1)[0], d0=n.days!=null?n.days:calDays(m,k0); n.capFixed=Math.round((+n.prod||0)*d0*(+n.fte||0)); } n.capMode=raw; }
    else if(f==='capFixed'){ n.capFixed = isNaN(num)?0:Math.max(0,num); }
    else if(f==='days'){ n.days = isNaN(num)?null:clamp(num,0,31); }
    else if(f==='absent'){ n.absent = isNaN(num)?null:clamp(num,0,95); }
    else if(f==='buffer'){ n.buffer = isNaN(num)?0:Math.max(0,num); }
    else if(f==='bufMode'){ if(raw==='units'||raw==='days') n.bufMode=raw; }
    else if(f==='fill'){ n.fill = isNaN(num)?100:clamp(num,0,200); }
    else if(f==='workDays'){ n.workDays = isNaN(num)?null:clamp(num,0,365); }
    else if(f==='resTag'){ n.resTag=String(raw).trim().slice(0,40); }
    else if(f==='costMode'){ if(COST_MODES.indexOf(raw)>=0) n.costMode=raw; }
    else if(f==='cost'){ n.cost = isNaN(num)?0:Math.max(0,num); }
    else if(f==='prod'||f==='fte'||f==='backlog0'){ n[f] = isNaN(num)?0:Math.max(0,num); }
  } else if(p[0]==='nm'){
    var n2=findNode(m,p[1]); if(!n2) return; var obj=n2[p[2]]||(n2[p[2]]={}), mk=p[3];
    var cap = {daysByMonth:31, absentByMonth:95, workByMonth:365, fillByMonth:200, shareByMonth:100}[p[2]] || 1e12;
    if(isNaN(num)) delete obj[mk]; else obj[mk]=clamp(num,0,cap);
  } else if(p[0]==='em'){
    var e2=findEdge(m,p[1]); if(!e2) return; var ob=e2[p[2]]||(e2[p[2]]={});
    if(isNaN(num)) delete ob[p[3]]; else ob[p[3]]=clamp(num,0,p[2]==='transitByMonth'?365:1000);
  } else if(p[0]==='e'){
    var e=findEdge(m,p[1]); if(!e) return;
    if(p[2]==='pct') e.pct = isNaN(num)?0:clamp(num,0,1000);
    if(p[2]==='lag') e.lag = clamp(Math.round(+raw||0),0,12);
    if(p[2]==='transit') e.transit = isNaN(num)?0:clamp(num,0,365);
    if(p[2]==='to'){ if(raw && raw!==e.from && !m.edges.some(function(x){return x!==e&&x.from===e.from&&x.to===raw;})) e.to=raw; }
  } else if(p[0]==='m'){
    var f2=p[1];
    if(f2==='name'||f2==='unit') m[f2]=String(raw);
    else if(f2==='currency') m.currency=String(raw).trim().slice(0,8);
    else if(f2==='start'){ if(/^\d{4}-\d{2}$/.test(raw)) m.start=raw; }
    else if(f2==='months'){ if(!isNaN(num)) m.months=clamp(Math.round(num),1,36); UI.month=clamp(UI.month,0,m.months-1); }
    else if(f2==='threshold'){ m.threshold = isNaN(num)?0:Math.max(0,num); }
    else if(f2==='learn0'||f2==='learn1'||f2==='learn2'){ var li=+f2.slice(5); m.learning=(m.learning||LEARN_DEFAULT).slice(); m.learning[li]=isNaN(num)?LEARN_DEFAULT[li]:clamp(num,0,150)/100; }
    else if(f2==='absent'){ m.absent = isNaN(num)?0:clamp(num,0,95); }
  } else if(p[0]==='tm'){
    var tm=(m.teams||[]).filter(function(t){return t.id===p[1];})[0]; if(!tm) return;
    if(p[2]==='name'){ var nv=String(raw); m.nodes.forEach(function(n){ if(n.type==='phase' && teamOf(m,n)===tm) n.team=nv; }); tm.name=nv; }
    else if(p[2]==='fte'){ tm.fte = isNaN(num)?0:Math.max(0,num); }
    else if(p[2]==='cap'){ tm.cap = isNaN(num)?0:Math.max(0,num); }
    else if(p[2]==='split'){ if(raw==='load'||raw==='prio') tm.split=raw; }
    else if(p[2]==='kind'){ if(raw==='cap'||raw==='fte'||raw==='support') setTeamKind(m,tm,raw); }
    else if(p[2]==='resMode'){ if(raw==='fixed'||raw==='flex') tm.resMode=raw; }
    else if(p[2]==='maxAdd'){ tm.maxAdd = isNaN(num)?0:Math.max(0,Math.round(num)); }
    else if(p[2]==='ratio'){ tm.ratio = isNaN(num)?0:Math.max(0,num); }
    else if(p[2]==='minFte'){ tm.minFte = isNaN(num)?0:Math.max(0,num); }
    else if(p[2]==='round'){ if(SUPPORT_ROUND.indexOf(raw)>=0) tm.round=raw; }
    else if(p[2]==='refAdd'){ addSupportRef(m,tm,raw); }
    else if(p[2]==='note'){ tm.note=String(raw); }
    else if(p[2]==='costMode'){ if(COST_MODES.indexOf(raw)>=0 && !(raw==='fte' && isCapTeam(tm)) && !(raw==='item' && isSupportTeam(tm))) tm.costMode=raw; }
    else if(p[2]==='cost'){ tm.cost = isNaN(num)?0:Math.max(0,num); }
  } else if(p[0]==='sc'){
    var sm=S.models.filter(function(x){ return x.id===p[1]; })[0]; if(!sm) return;
    if(p[2]==='name') sm.name=String(raw); else if(p[2]==='note'){ sm.scenario=normScenario(sm.scenario); sm.scenario.note=String(raw); }
  } else if(p[0]==='tmx'){
    var tm4=(m.teams||[]).filter(function(t){return t.id===p[1];})[0]; if(!tm4 || !/ByMonth$/.test(p[2])) return; var mp=tm4[p[2]]||(tm4[p[2]]={});
    if(isNaN(num)) delete mp[p[3]]; else mp[p[3]]=Math.max(0,num);
  } else if(p[0]==='tmc'){
    var tm3=(m.teams||[]).filter(function(t){return t.id===p[1];})[0]; if(!tm3) return; tm3.capByMonth=tm3.capByMonth||{};
    if(isNaN(num)) delete tm3.capByMonth[p[2]]; else tm3.capByMonth[p[2]]=Math.max(0,num);
  } else if(p[0]==='tmh'){
    var tm4=(m.teams||[]).filter(function(t){return t.id===p[1];})[0]; if(!tm4) return; tm4.hires=tm4.hires||{};
    var hv=Math.round(num); if(isNaN(num)||hv<=0) delete tm4.hires[p[2]]; else tm4.hires[p[2]]=Math.min(hv,999);
  } else if(p[0]==='tmc'){
    var tm5=(m.teams||[]).filter(function(t){return t.id===p[1];})[0]; if(!tm5) return; tm5.capAdd=tm5.capAdd||{};
    if(isNaN(num)||num<=0) delete tm5.capAdd[p[2]]; else tm5.capAdd[p[2]]=Math.min(num,1e9);
  } else if(p[0]==='tmm'){
    var tm2=(m.teams||[]).filter(function(t){return t.id===p[1];})[0]; if(!tm2) return; tm2.fteByMonth=tm2.fteByMonth||{};
    if(isNaN(num)) delete tm2.fteByMonth[p[2]]; else tm2.fteByMonth[p[2]]=Math.max(0,num);
  } else if(p[0]==='depth' || p[0]==='depthp'){
    var kd=p[0]==='depthp'?'post':'photo', cur0=depthPhaseIds(m,kd).slice(), id0=p[1], ix=cur0.indexOf(id0);
    if(checked && ix<0) cur0.push(id0); if(!checked && ix>=0) cur0.splice(ix,1);
    if(kd==='post') m.depthPostPhases=cur0; else m.depthPhases=cur0;
  } else if(p[0]==='abm'){
    m.absentByMonth = m.absentByMonth||{}; if(isNaN(num)) delete m.absentByMonth[p[1]]; else m.absentByMonth[p[1]]=clamp(num,0,95);
  } else if(p[0]==='cal'){
    m.calendar = m.calendar||{}; if(isNaN(num)) delete m.calendar[p[1]]; else m.calendar[p[1]]=clamp(num,0,31);
  }
}

