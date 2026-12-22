/* ---------- figure di supporto ----------
   Un team con kind 'support' (es. Team Leader) non ha produttività e non lavora su nessuna fase:
   le sue persone si ricavano dal rapporto con altre figure, «1 ogni t.ratio persone» dei team in t.supportOf.
   Le figure di riferimento sono team in FTE o altre figure di supporto (es. 1 Manager ogni 5 TL).
   Si contano le persone in forza (temps appena entrati compresi), non gli FTE produttivi.
   t.fte e t.fteByMonth restano salvati ma non si usano: servono se il team torna «FTE». */
var SUPPORT_ROUND = ['up','near','exact'];
function isSupportTeam(t){ return !!t && t.kind==='support'; }
function supportRefs(m,t){ return (t.supportOf||[]).map(function(id){ return (m.teams||[]).filter(function(x){ return x.id===id; })[0]; }).filter(function(x){ return x && x!==t && !isCapTeam(x); }); }
function supportRefFte(m,t,k,path){ path=(path||[]).concat(t.id); return supportRefs(m,t).reduce(function(a,x){ return a+teamPeople(m,x,k,path); },0); }
function supportFte(m,t,k,path){
  if(path && path.indexOf(t.id)>=0) return 0;   // riferimento circolare: segnalato nelle verifiche
  return supportRound(t, t.ratio>0 ? supportRefFte(m,t,k,path)/t.ratio : 0);
}
function supportRound(t,v){ v = t.round==='exact' ? v : (t.round==='near' ? Math.floor(v+0.5+1e-9) : Math.ceil(v-1e-9)); return Math.max(v, +t.minFte||0); }
/* persone in forza di un team qualsiasi */
function teamPeople(m,t,k,path){ return isCapTeam(t) ? 0 : (isSupportTeam(t) ? supportFte(m,t,k,path) : teamHead(t,k)); }
/* true se t dipende, anche indirettamente, dal team con questo id */
function supportDependsOn(m,t,id,seen){ seen=seen||{}; if(!isSupportTeam(t)||seen[t.id]) return false; seen[t.id]=1; return supportRefs(m,t).some(function(x){ return x.id===id || supportDependsOn(m,x,id,seen); }); }
/* rapporto che riproduce le persone attuali: intero se possibile, altrimenti con due decimali */
function supportRatioFor(refs, people){
  if(!(refs>0) || !(people>0)) return 10;
  var r=Math.ceil(refs/people-1e-9); if(Math.ceil(refs/r-1e-9)===Math.ceil(people-1e-9)) return r;
  return Math.max(0.01, Math.ceil(refs/people*100-1e-9)/100);
}
