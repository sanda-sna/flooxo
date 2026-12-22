/* ---------- serie temporali: valore base + eccezioni per mese ----------
   Convenzione unica per ogni parametro che varia nel tempo:
   obj[campo] = valore base, obj[campo+'ByMonth'] = { 'AAAA-MM': valore }. */
function tsAt(obj, field, k){ var v=obj?mv(obj[field+'ByMonth'],k):null; return v!=null ? v : ((obj && isFinite(+obj[field])) ? +obj[field] : 0); }

/* ---------- costi ----------
   Ogni fase e ogni team può avere un costo: per FTE al mese, per unità lavorata o fisso al mese.
   Una fase senza costo proprio usa quello del suo team (se per FTE o per unità).
   Un team per FTE paga anche gli FTE non allocati; un costo fisso del team si conta una volta.
   Una figura di supporto per FTE costa gli FTE ricavati dal suo rapporto.
   Il calcolo legge i risultati della simulazione e non li modifica (aggiunge solo x.cost). */
var COST_MODES = ['none','fte','item','month'];
function costModeOf(o){ return (o && COST_MODES.indexOf(o.costMode)>0) ? o.costMode : 'none'; }
function costRule(m, n){
  if(costModeOf(n)!=='none') return {src:'own', mode:n.costMode, obj:n};
  var t=teamOf(m,n), tm=costModeOf(t);
  if(t && !isSupportTeam(t) && (tm==='fte'||tm==='item')) return {src:'team', mode:tm, obj:t, team:t};
  return null;
}
function computeCosts(m, R){
  var res={months:[], total:0, nodes:{}, teams:{}, any:false}, phs=m.nodes.filter(function(n){ return n.type==='phase'; }), teams=m.teams||[];
  phs.forEach(function(n){ res.nodes[n.id]=0; }); teams.forEach(function(t){ res.teams[t.id]=0; });
  R.months.forEach(function(r){
    var k=r.key, mo={key:k, total:0, nodes:{}, teams:{}}, rf=null;
    phs.forEach(function(n){
      var x=r.nodes[n.id], rule=costRule(m,n), c=0;
      if(rule){ res.any=true; var rate=tsAt(rule.obj,'cost',k);
        c = rule.mode==='fte' ? rate*(x.fte||0) : (rule.mode==='item' ? rate*(x.proc||0) : (rule.mode==='month' ? rate : 0)); }
      if(!isFinite(c)) c=0;
      x.cost=c; mo.nodes[n.id]=c; mo.total+=c; res.nodes[n.id]+=c;
    });
    teams.forEach(function(t){
      var tm=costModeOf(t), c=0; if(tm==='none') return; res.any=true;
      var rate=tsAt(t,'cost',k);
      if(tm==='month'){ c=rate; if(isCapTeam(t)){ var ad=capAddAt(t,k), cb=teamCap(t,k)-ad; if(ad>0&&cb>0) c=rate*(cb+ad)/cb; } }
      else if(tm==='fte' && isSupportTeam(t)) c=rate*supportFte(m,t,k);
      else if(tm==='fte' && !isCapTeam(t)){ rf=rf||resolveFte(m,k); var free=teamTotal(t,k,m)-teamAlloc(m,t,k,rf); c = free>1e-9 ? free*rate : 0; c += rate*Math.max(0,hiresHead(t,k)-hiresProd(m,t,k)); }
      mo.teams[t.id]=c; mo.total+=c; res.teams[t.id]+=c;
    });
    res.total+=mo.total; res.months.push(mo);
  });
  return res;
}

