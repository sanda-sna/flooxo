/* ---------- ottimizzazione esatta: programmazione lineare intera su tutto l'orizzonte ----------
   Il modello si scrive con vincoli lineari: bilancio dei flussi tra le fasi, backlog = backlog precedente + arrivi − lavorato,
   lavorato ≤ capacità, capacità = produttività × giorni × FTE, costi per FTE / per item / fissi, curva di apprendimento dei temps.
   Variabili: FTE per fase e mese (a passi di 0,5 o 1), temps in ingresso (interi), capacità aggiunta nei team esterni o a capacità,
   percentuali di smistamento per mese. Obiettivi e vincoli sono quelli di optSettings; il backlog sopra soglia è un vincolo «morbido»
   (si paga una penale molto alta) così il problema ha sempre una soluzione e ciò che non si riesce a rispettare viene segnalato.
   Il solver (HiGHS) è passato da fuori: solve(testoLP, opzioni) → risultato JSON. Dopo la soluzione lo scenario viene ricalcolato
   con il simulatore e i numeri mostrati sono quelli del simulatore. */
function optExact(src, S, teamIds, solve, opts){
  opts = opts || {}; S = normOpt(S);
  var W = normModel(clone(src)), keys = monthKeys(W.start, W.months), L = keys.length, g = analyze(W), byId = g.byId;
  var SRC0 = clone(W), srcTeams = SRC0.teams;   // per confrontare le figure di supporto prima e dopo
  var R0 = simulate(W), C0 = computeCosts(W, R0), from = Math.min(S.from, L), step = S.step >= 1 ? 1 : 0.5;
  /* i team «Modificabili» (con un massimo) sono sempre inclusi: è il flag a dire cosa si può ampliare */
  function capPhAll(t){ return W.nodes.some(function(n){ return n.type === 'phase' && (n.capMode === 'fixed' || n.capMode === 'pool') && teamOf(W, n) === t; }); }
  teamIds = teamIds.slice(); W.teams.forEach(function(t){ if((t.resMode === 'flex' || (t.resMode !== 'fixed' && capPhAll(t))) && teamIds.indexOf(t.id) < 0 && !(S.teams && S.teams[t.id] === false)) teamIds.push(t.id); });
  var teamsSel = {}; teamIds.forEach(function(id){ teamsSel[id] = 1; });
  function teamById(id){ return W.teams.filter(function(x){ return x.id === id; })[0]; }
  function lockedPh(n){ return !!(S.lockPhases[n.id] || (n.resTag && S.lockTags[n.resTag])); }
  function capPh(t){ return W.nodes.filter(function(n){ return n.type === 'phase' && (n.capMode === 'fixed' || n.capMode === 'pool') && teamOf(W, n) === t; }); }
  var fteTeams = teamIds.map(teamById).filter(function(t){ return t && t.kind !== 'cap' && !isSupportTeam(t) && teamCalcPhases(W, t).length > 0; });
  var hireTeams = fteTeams.filter(function(t){ return t.resMode === 'flex'; });
  var capTeams = teamIds.map(teamById).filter(function(t){ return t && t.resMode !== 'fixed' && !isSupportTeam(t) && capPh(t).length > 0; });
  /* «Modificabile» senza un massimo = nessun limite pratico (decide il costo): temps fino a 100, capacità fino a due volte il volume mensile massimo */
  var maxVol = 0, bl0 = 0; W.nodes.forEach(function(n){ if(n.type === 'input'){ var mxv = 0; keys.forEach(function(kk){ mxv = Math.max(mxv, +(n.volumes && n.volumes[kk]) || 0); }); maxVol += mxv; } if(n.type === 'phase') bl0 += Math.max(0, +n.backlog0 || 0); });
  var capDefault = Math.max(1000, Math.ceil(2 * maxVol + bl0));
  function hMax(t){ return t.maxAdd > 0 ? t.maxAdd : 100; }
  function cMax(t){ return t.maxAdd > 0 ? t.maxAdd : capDefault; }
  var isHire = {}; hireTeams.forEach(function(t){ isHire[t.id] = 1; });
  var isCapT = {}; capTeams.forEach(function(t){ isCapT[t.id] = 1; });
  var fteSel = {}; fteTeams.forEach(function(t){ fteSel[t.id] = 1; });
  var allIds = []; fteTeams.forEach(function(t){ teamCalcPhases(W, t).forEach(function(n){ allIds.push(n.id); }); });
  var before = optAll(W, R0, C0, allIds);
  var rf0 = keys.map(function(k){ return resolveFte(W, k); });
  var routers = W.nodes.filter(function(n){ return n.type === 'router' && g.outE[n.id].length >= 2; });
  var notes = [];

  /* ---- costruzione del problema ---- */
  var vars = [], vname = {}, rows = [];
  function V(key, lb, ub, isInt){ if(vname[key] == null){ vname[key] = 'v' + vars.length; vars.push({n:vname[key], lb:lb || 0, ub:(ub == null ? Infinity : Math.max(ub, lb || 0)), i:!!isInt, key:key}); } return vname[key]; }
  function X(c){ return {c:c || 0, t:{}}; }
  function xv(name, co){ var e = X(0); e.t[name] = (co == null ? 1 : co); return e; }
  function add(e, o, f){ f = (f == null ? 1 : f); e.c += o.c * f; for(var k in o.t) e.t[k] = (e.t[k] || 0) + o.t[k] * f; return e; }
  function cp(o){ return add(X(0), o, 1); }
  function sc(o, f){ return add(X(0), o, f); }
  function row(e, sense, rhs){ rows.push({e:e, s:sense, r:rhs - e.c}); }   // e (parte variabile) sense rhs − costante
  function val(e, sol){ var s = e.c; for(var k in e.t) s += e.t[k] * (sol[k] || 0); return s; }
  function slack(key){ return V(key, 0, null, false); }

  var st = [];               // st[t][id] = {inflow, out, b, cap, f}
  var uvars = [], hv = {}, aVar = {}, Nvar = {}, fvar = {}, shareVar = {}, slackInfo = [], poolList = [];
  var maxFtePhase = S.max != null ? S.max : null;

  function pastProd(t, k){ var p = 0; Object.keys(t.hires || {}).forEach(function(j){ if(from > 0 && j < keys[from] && j <= k) p += (+t.hires[j] || 0) * learnAt(W, monthIndex(j, k)); }); return p; }
  function pastHead(t, k){ var p = 0; Object.keys(t.hires || {}).forEach(function(j){ if(from > 0 && j < keys[from] && j <= k) p += (+t.hires[j] || 0); }); return p; }
  function pastHeadAll(t){ var p = 0; Object.keys(t.hires || {}).forEach(function(j){ if(from > 0 && j < keys[from]) p += (+t.hires[j] || 0); }); return p; }

  /* variabili dei temps (interi) e capacità aggiunta (interi) */
  hireTeams.forEach(function(t){
    var tot = X(0);
    for(var s = from; s < L; s++){ var n = V('h|' + t.id + '|' + s, 0, hMax(t), true); hv[t.id + '|' + s] = n; tot.t[n] = 1; }
    row(tot, '<=', Math.max(0, hMax(t) - pastHeadAll(t)));
  });
  capTeams.forEach(function(t){ for(var s = from; s < L; s++){ aVar[t.id + '|' + s] = V('a|' + t.id + '|' + s, 0, cMax(t), true); } });

  /* risorse per team e mese: FTE totali, temps, allocazione */
  var teamAllocE = [], prodHE = [], headE = [], NE = [];
  for(var t0 = from; t0 < L; t0++){
    teamAllocE[t0] = {}; prodHE[t0] = {}; headE[t0] = {}; NE[t0] = {};
  }

  function flowE(e, t){
    var a = byId[e.from], k = keys[t];
    if(a.type === 'router'){ return xv(V('x|' + e.id + '|' + t, 0, null, false)); }
    var srcE, pk;
    if(e.lag > 0){ var tt = t - e.lag; if(tt < 0) return X(0); pk = keys[tt]; srcE = tt < from ? X(R0.months[tt].nodes[a.id].proc || 0) : st[tt][a.id].out; }
    else {
      pk = k;
      if(st[t][a.id]) srcE = st[t][a.id].out;
      else if(a.type === 'phase' && a.capMode !== 'unlimited') srcE = xv(V('o|' + a.id + '|' + t, 0, null, false));   // collegamento all'indietro (ciclo): la variabile esiste già
      else if(a.type === 'input') srcE = X(Math.max(0, +(a.volumes && a.volumes[k]) || 0));
      else throw new Error('flusso ciclico che passa da una fase senza limite di capacità');
    }
    return sc(srcE, pctAt(e, pk) / 100);
  }

  var totalVol = 0; W.nodes.forEach(function(n){ if(n.type === 'input') keys.forEach(function(kk){ totalVol += Math.max(0, +(n.volumes && n.volumes[kk]) || 0); }); if(n.type === 'phase') totalVol += Math.max(0, +n.backlog0 || 0); });
  var thr = +W.threshold || 0, costE = [], blTerms = X(0), blEndTerms = X(0), extTerms = X(0), fteTerms = X(0);
  var ov = overflowTargets(W, R0);
  var statusSlackW = [];
  for(var t = from; t < L; t++){
    var k = keys[t]; st[t] = {};
    var perPhaseF = {};    // f per fase di questo mese
    g.order.forEach(function(id){
      var n = byId[id], inflow = X(0);
      if(n.type === 'input') inflow.c += Math.max(0, +(n.volumes && n.volumes[k]) || 0);
      else g.inE[id].forEach(function(e){ add(inflow, flowE(e, t)); });
      if(n.type === 'input'){ st[t][id] = {inflow:inflow, out:inflow}; return; }
      if(n.type === 'output'){ st[t][id] = {inflow:inflow}; return; }
      if(n.type === 'router'){
        var ro = g.outE[id], sum = X(0);
        ro.forEach(function(e){ add(sum, xv(V('x|' + e.id + '|' + t, 0, null, false))); });
        add(sum, inflow, -1); row(sum, '=', 0);
        st[t][id] = {inflow:inflow, out:inflow}; return;
      }
      /* fase */
      var days = phaseDays(W, n, k), ab = absRate(W, n, k), pr = prodAt(n, k), tm = teamOf(W, n), md = n.capMode;
      var bprev = t === from ? X(from === 0 ? Math.max(0, +n.backlog0 || 0) : R0.months[from - 1].nodes[id].bEnd) : cp(st[t - 1][id].b);
      var rec = {inflow:inflow, bprev:bprev};
      if(md === 'unlimited'){ rec.out = add(cp(inflow), bprev, 1); rec.b = X(0); rec.cap = null; st[t][id] = rec; return; }
      var capX, pd = pr * days * (1 - ab), perDay;
      if(md === 'calc'){
        var f0 = rf0[t][id] || 0, free = !!(fteSel[tm && tm.id] && !lockedPh(n)), fE;
        if(free){
          var ub = maxFtePhase != null ? maxFtePhase : (tm ? Math.max(teamBase(tm, k) + (isHire[tm.id] ? hMax(tm) : 0), f0) + 1 : f0 + 20);
          ub = Math.max(ub, f0);
          var lbF = Math.min(S.min, f0), zl = Math.ceil(lbF / step - 1e-9), zu = Math.ceil(ub / step - 1e-9);
          var zn = V('z|' + id + '|' + t, zl, zu, true); fE = xv(zn, step); fvar[id + '|' + t] = zn;
        } else fE = X(f0);
        rec.f = fE; capX = sc(fE, pd); perDay = sc(fE, pr * (1 - ab));
      } else if(md === 'fixed'){
        capX = X(fixedCap(n, k)); if(tm && isCapT[tm.id]) add(capX, xv(aVar[tm.id + '|' + t])); else capX.c += capAddAt(tm, k);
        perDay = days > 0 ? sc(capX, 1 / days) : X(0);
      } else {   // capacità condivisa
        if(tm && isCapTeam(tm)){ var cs = V('cs|' + id + '|' + t, 0, null, false); capX = xv(cs); poolList.push({tid:tm.id, t:t, cs:cs}); }
        else capX = X(0);
        perDay = days > 0 ? sc(capX, 1 / days) : X(0);
      }
      if(opts.virtual){ var uvn = V('u|' + id + '|' + t, 0, null, false); add(capX, xv(uvn)); uvars.push({id:id, t:t, n:uvn, pd:pd}); }   // capacità «virtuale»: serve a misurare quanta ne mancherebbe
      var ov0 = V('o|' + id + '|' + t, 0, null, false), bvv = V('b|' + id + '|' + t, 0, null, false);
      rec.out = xv(ov0); rec.b = xv(bvv); rec.cap = capX;
      var r1 = add(xv(ov0), capX, -1); row(r1, '<=', 0);                                   // lavorato ≤ capacità
      var bal = add(xv(bvv), bprev, -1); add(bal, inflow, -1); add(bal, xv(ov0), 1); row(bal, '=', 0);   // b = b_prec + arrivi − lavorato
      /* il lavoro non resta fermo: il motore lavora tutto ciò che la capacità consente (lavorato = min(in coda + arrivi, capacità)).
         y = 1 significa «capacità satura», y = 0 «tutto lavorato, backlog zero». */
      if(!opts.virtual){ var yv = V('y|' + id + '|' + t, 0, 1, true), Mc, Mb = totalVol + 1;
        if(md === 'calc') Mc = pd * Math.max(1, (fvar[id + '|' + t] != null ? vars[+fvar[id + '|' + t].slice(1)].ub * step : (rf0[t][id] || 0)));
        else if(md === 'fixed') Mc = fixedCap(n, k) + (tm && isCapT[tm.id] ? cMax(tm) : capAddAt(tm, k));
        else Mc = (tm && isCapTeam(tm)) ? teamCap(tm, k) + (isCapT[tm.id] ? cMax(tm) : 0) : 0;
        Mc = Math.max(Mc, 1);
        var w1 = add(xv(ov0), capX, -1); add(w1, xv(yv), -Mc); row(w1, '>=', -Mc);     // out ≥ cap − Mc(1−y)
        var w2 = add(xv(bvv), xv(yv), -Mb); row(w2, '<=', 0); }                         // b ≤ Mb·y
      st[t][id] = rec;
      /* backlog sotto controllo (vincolo morbido) */
      var tgtE = X(0); { var bv0 = mv(n.bufferByMonth, k); if(bv0 == null) bv0 = +n.buffer || 0; if(n.bufMode === 'days'){ if(days > 0) tgtE = sc(capX, bv0 / days); } else tgtE = X(bv0); }
      if(S.noCrit || S.target){
        var lim = sc(perDay, thr);
        if(S.target){ lim = add(cp(tgtE), X(0)); lim.c += 0.01; }
        var rr = add(cp(rec.b), lim, -1); var sl = slack('sl|' + id + '|' + t); add(rr, xv(sl), -1); row(rr, '<=', 0);
        slackInfo.push({id:id, t:t, n:sl});
      }
      if(ov[id]) add(extTerms, inflow);
      add(blTerms, rec.b); if(t === L - 1) add(blEndTerms, rec.b);
    });
  }

  /* team: FTE totali, temps con curva di apprendimento, capacità condivisa */
  fteTeams.forEach(function(tm){
    for(var t1 = from; t1 < L; t1++){
      var k1 = keys[t1], Tb = teamBase(tm, k1), N = X(Tb);       // il totale degli FTE del team non varia: si redistribuiscono solo le persone tra le fasi
      var prodH = X(pastProd(tm, k1)), head = X(pastHead(tm, k1));
      if(isHire[tm.id]) for(var s = from; s <= t1; s++){ add(prodH, xv(hv[tm.id + '|' + s], learnAt(W, t1 - s))); add(head, xv(hv[tm.id + '|' + s], 1)); }
      var alloc = X(0); teamCalcPhases(W, tm).forEach(function(n){ add(alloc, st[t1][n.id].f); });
      var r2e = add(cp(alloc), N, -1); add(r2e, prodH, -1); row(r2e, '<=', 0);          // FTE allocati ≤ FTE del team + temps produttivi
      teamAllocE[t1][tm.id] = alloc; prodHE[t1][tm.id] = prodH; headE[t1][tm.id] = head; NE[t1][tm.id] = N;
    }
  });
  W.teams.filter(isCapTeam).forEach(function(tm){
    var ps = poolPhases(W, tm); if(!ps.length) return;
    for(var t2 = from; t2 < L; t2++){
      var k2 = keys[t2], e2 = X(0); poolList.forEach(function(p){ if(p.tid === tm.id && p.t === t2) add(e2, xv(p.cs)); });
      var base = teamCap(tm, k2) - capAddAt(tm, k2); if(isCapT[tm.id]) add(e2, xv(aVar[tm.id + '|' + t2]), -1);
      row(e2, '<=', base + (isCapT[tm.id] ? 0 : capAddAt(tm, k2)));
    }
    if(ps.length > 1) notes.push('La capacità condivisa del team «' + tm.name + '» è ripartita tra le sue fasi dal modello (' + (tm.split === 'prio' ? 'per priorità' : 'in proporzione al lavoro') + '): l\'ottimizzazione la considera libera, quindi i numeri finali sono quelli del simulatore e possono differire.');
  });

  /* figure di supporto: seguono le persone in forza dei team di riferimento, temps compresi. Servono come variabili solo se i temps
     possono farle cambiare e se costano per FTE; altrimenti valgono quanto nello scenario di partenza. */
  function dependsOnHires(tm){ return hireTeams.some(function(h){ return supportDependsOn(W, tm, h.id); }); }
  var supE = {}, supCostKeys = [];
  function peopleE(tm, t, path){
    if(isSupportTeam(tm)) return supportE(tm, t, path);
    return headE[t][tm.id] ? add(cp(NE[t][tm.id]), headE[t][tm.id]) : X(teamHead(tm, keys[t]));
  }
  function supportE(tm, t, path){
    path = path || []; if(path.indexOf(tm.id) >= 0) return X(0);
    if(!dependsOnHires(tm) || !(tm.ratio > 0)) return X(supportFte(W, tm, keys[t], path));
    var key = tm.id + '|' + t; if(!path.length && supE[key]) return supE[key];
    var refs = X(0); supportRefs(W, tm).forEach(function(x){ add(refs, peopleE(x, t, path.concat(tm.id))); });
    /* n = persone arrotondate (n ≥ rapporto, oppure n ≥ rapporto − 0,5); s = max(n, minimo) */
    var exact = tm.round === 'exact', nv = V('sn|' + path.concat(key).join('>'), 0, null, !exact), sv = V('sp|' + path.concat(key).join('>'), +tm.minFte || 0, null, false);
    row(add(sc(refs, 1 / tm.ratio), xv(nv), -1), '<=', tm.round === 'near' ? 0.4999 : 0);
    row(add(xv(nv), xv(sv), -1), '<=', 0);
    supCostKeys.push(nv, sv); var e = xv(sv); if(!path.length) supE[key] = e; return e;
  }

  /* costi */
  var costTot = X(0);
  for(var t3 = from; t3 < L; t3++){
    var k3 = keys[t3], ce = X(0);
    W.nodes.forEach(function(n){
      if(n.type !== 'phase') return; var rec = st[t3][n.id], rule = costRule(W, n); if(!rule) return;
      var rate = tsAt(rule.obj, 'cost', k3);
      if(rule.mode === 'fte'){ if(rec.f) add(ce, rec.f, rate); }
      else if(rule.mode === 'item') add(ce, rec.out, rate);
      else if(rule.mode === 'month') ce.c += rate;
    });
    W.teams.forEach(function(tm){
      var tmode = costModeOf(tm); if(tmode === 'none') return; var rate = tsAt(tm, 'cost', k3);
      if(tmode === 'month'){ ce.c += rate; if(isCapTeam(tm) && isCapT[tm.id]){ var cb = teamCap(tm, k3) - capAddAt(tm, k3); if(cb > 0) add(ce, xv(aVar[tm.id + '|' + t3]), rate / cb); } }
      else if(tmode === 'fte' && isSupportTeam(tm)) add(ce, supportE(tm, t3), rate);
      else if(tmode === 'fte' && !isCapTeam(tm)){
        if(fteSel[tm.id]){ add(ce, NE[t3][tm.id], rate); add(ce, headE[t3][tm.id], rate); add(ce, teamAllocE[t3][tm.id], -rate); }
        else ce.c += (C0.months[t3].teams[tm.id] || 0);
      }
    });
    costE[t3] = ce; add(costTot, ce);
  }
  /* lavoro ancora in coda a fine periodo: deve ancora pagare i costi per item a valle (altrimenti conviene lasciarlo fermo per non pagarlo) */
  var ctgM = {}; function ctg(id, stk){ if(ctgM[id] != null) return ctgM[id]; if(stk[id]) return 0; stk[id] = 1; var n = byId[id], own = 0, s2 = 0;
    if(n.type === 'phase'){ var ru = costRule(W, n); if(ru && ru.mode === 'item') own = tsAt(ru.obj, 'cost', keys[L - 1]); }
    if(n.type === 'router'){ var mn = null; g.outE[id].forEach(function(e){ var v = ctg(e.to, stk); mn = mn == null ? v : Math.min(mn, v); }); s2 = mn || 0; }
    else g.outE[id].forEach(function(e){ s2 += pctAt(e, keys[L - 1]) / 100 * ctg(e.to, stk); });
    delete stk[id]; return (ctgM[id] = own + s2); }
  var ctgTot = X(0); W.nodes.forEach(function(n){ if(n.type === 'phase' && n.capMode !== 'unlimited' && st[L - 1] && st[L - 1][n.id]){ var c2 = ctg(n.id, {}); if(c2 > 0) add(ctgTot, st[L - 1][n.id].b, c2); } });
  var histCost = 0; for(var i0 = 0; i0 < from; i0++) histCost += C0.months[i0].total;
  W.nodes.forEach(function(n){ if(n.type === 'phase' && n.capMode !== 'unlimited'){} });
  for(var t4 = from; t4 < L; t4++) W.nodes.forEach(function(n){ if(fteSel[(teamOf(W, n) || {}).id] && n.type === 'phase' && n.capMode === 'calc' && allIds.indexOf(n.id) >= 0) add(fteTerms, st[t4][n.id].f); });

  /* obiettivo: somma pesata delle misure, ognuna divisa per il suo valore di partenza (come l'ottimizzatore precedente) */
  var wts = [], T = {};
  function term(e, w, denom){ for(var kk in e.t) T[kk] = (T[kk] || 0) + w * e.t[kk] / denom; }
  var hasCost = !!(C0.any), OBJ = S.obj, floors = {cost:1, bl:1, end:1, ext:1, fte:1};
  if(OBJ.cost && OBJ.cost.on && hasCost) term(add(cp(costTot), ctgTot), OPT_W[OBJ.cost.w] || 1, Math.max(before.cost || 0, 1));
  if(OBJ.bl && OBJ.bl.on) term(blTerms, OPT_W[OBJ.bl.w] || 1, Math.max(before.bl, 1));
  if(OBJ.end && OBJ.end.on) term(blEndTerms, OPT_W[OBJ.end.w] || 1, Math.max(before.blEnd, 1));
  if(OBJ.ext && OBJ.ext.on) term(extTerms, OPT_W[OBJ.ext.w] || 1, Math.max(before.ext, 1));
  if(OBJ.fte && OBJ.fte.on) term(fteTerms, OPT_W[OBJ.fte.w] || 1, Math.max(before.fte, 1));
  if(OBJ.lt && OBJ.lt.on) notes.push('Il lead time end-to-end non può essere minimizzato dall\'ottimizzazione (non è lineare): resta una misura, la trovi nei risultati.');
  /* a parità di costo meglio lavorare prima (nessun lavoro lasciato fermo), e il backlog a fine periodo vale almeno il costo per finirlo */
  var base = 0, cnt = 0; Object.keys(T).forEach(function(kk){ if(T[kk] > 0){ base += T[kk]; cnt++; } });
  var med = cnt ? base / cnt : 1; if(!(med > 0)) med = 1;
  var vv = {}; vars.forEach(function(v){ vv[v.n] = v; });
  var eps = med * 1e-3;
  Object.keys(vname).forEach(function(key){ if(key.indexOf('b|') === 0) T[vname[key]] = (T[vname[key]] || 0) + eps; });
  supCostKeys.forEach(function(nm){ T[nm] = (T[nm] || 0) + eps; });   // al minimo consentito dal rapporto anche quando il costo non è un obiettivo
  var SCALE = 1 / med, pen = 1e3;
  var objF = {}; Object.keys(T).forEach(function(kk){ objF[kk] = T[kk] * SCALE; });
  slackInfo.forEach(function(s){ objF[s.n] = (objF[s.n] || 0) + pen; });
  uvars.forEach(function(u){ objF[u.n] = (objF[u.n] || 0) + 5; });
  if(S.budget > 0 && hasCost){
    var rb = add(cp(costTot), ctgTot); var sb = V('slBudget', 0, null, false); add(rb, xv(sb), -1); row(rb, '<=', S.budget - histCost);
    objF[sb] = (objF[sb] || 0) + pen * SCALE / Math.max(before.cost || 1, 1) * 10;
  }

  /* ---- testo del problema ---- */
  function num(x){ var s = String(+x.toPrecision(12)); return s; }
  function lin(t){ var parts = [], n = 0; Object.keys(t).forEach(function(kk){ var c = t[kk]; if(!c || Math.abs(c) < 1e-13) return; parts.push((c < 0 ? ' - ' : ' + ') + num(Math.abs(c)) + ' ' + kk); if(++n % 6 === 0) parts.push('\n  '); }); return parts.length ? parts.join('') : ' 0 ' + (vars.length ? vars[0].n : 'v0') + ' '; }
  var lp = 'Minimize\n obj:' + lin(objF) + '\nSubject To\n';
  var nrow = 0; rows.forEach(function(r){ if(!Object.keys(r.e.t).some(function(kk){ return Math.abs(r.e.t[kk]) > 1e-13; })) return; lp += ' c' + (nrow++) + ':' + lin(r.e.t) + ' ' + (r.s === '=' ? '=' : r.s) + ' ' + num(r.r) + '\n'; });
  lp += 'Bounds\n'; var ints = [];
  vars.forEach(function(v){ lp += ' ' + num(v.lb) + ' <= ' + v.n + (isFinite(v.ub) ? ' <= ' + num(v.ub) : '') + '\n'; if(v.i) ints.push(v.n); });
  if(ints.length){ lp += 'General\n'; for(var ii = 0; ii < ints.length; ii += 12) lp += ' ' + ints.slice(ii, ii + 12).join(' ') + '\n'; }
  lp += 'End\n';
  var info = {vars:vars.length, ints:ints.length, rows:nrow};
  if(!ints.length && !fteTeams.length && !capTeams.length && !routers.length){ return {empty:true, info:info}; }

  /* ---- soluzione ---- */
  var t0ms = Date.now(), res = solve(lp, {time_limit:opts.timeLimit || 20, mip_rel_gap:1e-6});
  var ms = Date.now() - t0ms, status = res && res.Status || 'Errore';
  if(!res || !res.Columns || (status !== 'Optimal' && !/time|limit|iter/i.test(status) )) return {failed:true, status:status, info:info, ms:ms};
  var sol = {}; Object.keys(res.Columns).forEach(function(nm){ sol[nm] = res.Columns[nm].Primal || 0; });
  if(opts.virtual){
    var needs = {}; uvars.forEach(function(u){ var x = sol[u.n] || 0; if(x > 0.5){ var o = needs[u.id] = needs[u.id] || {id:u.id, months:[], pd:u.pd}; o.months.push([keys[u.t], x]); } });
    return {needs:needs};
  }
  function RV(key){ return vname[key] != null ? (sol[vname[key]] || 0) : 0; }
  function rnd(x){ return Math.round(x * 1e6) / 1e6; }

  /* ---- si traduce la soluzione nello scenario ---- */
  var changes = [];
  fteTeams.forEach(function(tm){
    teamCalcPhases(W, tm).forEach(function(n){
      var id = n.id, vals = keys.map(function(k, t){ return t < from ? (rf0[t][id] || 0) : (fvar[id + '|' + t] != null ? r2(step * Math.round(sol[fvar[id + '|' + t]] || 0)) : (rf0[t][id] || 0)); });
      var ch = []; keys.forEach(function(k, t){ if(Math.abs(vals[t] - (rf0[t][id] || 0)) > 1e-6) ch.push([k, rf0[t][id] || 0, vals[t]]); });
      n.fteMode = 'fixed'; n.fte = vals[0]; n.fteByMonth = {}; keys.forEach(function(k, t){ if(Math.abs(vals[t] - vals[0]) > 1e-9) n.fteByMonth[k] = vals[t]; });
      if(ch.length){ n.note = (n.note ? n.note + ' · ' : '') + 'Scenario ottimizzato (programmazione lineare): FTE ricalcolati nel team «' + tm.name + '».'; changes.push({team:tm.name, name:n.name, c:ch}); }
    });
  });
  hireTeams.forEach(function(tm){
    var nh = {}; Object.keys(tm.hires || {}).forEach(function(j){ if(j < keys[from]) nh[j] = tm.hires[j]; });
    var old = JSON.parse(JSON.stringify(tm.hires || {})), ch = [];
    for(var s = from; s < L; s++){ var h = Math.round(RV('h|' + tm.id + '|' + s)); if(h > 0) nh[keys[s]] = h; var o = (+old[keys[s]]) || 0; if(h !== o) ch.push([keys[s], o, h]); }
    tm.hires = nh; tm.hiresPlan = true; var cum = 0; Object.keys(nh).forEach(function(j){ cum += nh[j]; });
    if(ch.length){ tm.note = (tm.note ? tm.note + ' · ' : '') + 'Scenario ottimizzato: ' + cum + ' temps in ingresso (' + (tm.maxAdd > 0 ? 'massimo ' + tm.maxAdd : 'nessun massimo impostato') + ').'; changes.push({team:tm.name, name:'Temps in ingresso (interi)', c:ch}); }
  });
  capTeams.forEach(function(tm){
    var old = JSON.parse(JSON.stringify(tm.capAdd || {})), nc = {}, ch = [];
    Object.keys(old).forEach(function(j){ if(j < keys[from]) nc[j] = old[j]; });
    for(var s = from; s < L; s++){ var a = Math.round(RV('a|' + tm.id + '|' + s)); if(a > 0) nc[keys[s]] = a; var o = (+old[keys[s]]) || 0; if(a !== o) ch.push([keys[s], o, a]); }
    tm.capAdd = nc;
    if(ch.length){ tm.note = (tm.note ? tm.note + ' · ' : '') + 'Scenario ottimizzato: capacità aggiunta (' + (tm.maxAdd > 0 ? 'massimo ' + tm.maxAdd + ' item/mese' : 'nessun massimo impostato') + ').'; changes.push({team:tm.name, name:'Capacità aggiunta (item/mese)', c:ch}); }
  });
  routers.forEach(function(rt){
    var outs = g.outE[rt.id], ch = {}, anyPlan = false;
    var infl = keys.map(function(k, t){ return t < from ? 0 : val(st[t][rt.id].inflow, sol); });
    var oldShare = function(e, t){ var x = R0.months[t].nodes[rt.id]; var tot = 0; outs.forEach(function(q){ tot += x.alloc[q.id] || 0; }); return tot > 1e-9 ? 100 * (x.alloc[e.id] || 0) / tot : null; };
    outs.forEach(function(e){ e.planByMonth = {}; });
    keys.forEach(function(k, t){
      if(t < from || infl[t] < 1e-6) return;
      outs.forEach(function(e){ var x = sol[vname['x|' + e.id + '|' + t]] || 0; e.planByMonth[k] = Math.round(1e8 * x / infl[t]) / 1e6; });
      anyPlan = true;
      outs.forEach(function(e){ var o = oldShare(e, t), nw = e.planByMonth[k]; if(o != null && Math.abs(nw - o) >= 1){ (ch[e.id] = ch[e.id] || []).push([k, o, nw]); } });
    });
    if(!anyPlan){ outs.forEach(function(e){ delete e.planByMonth; }); return; }
    outs.forEach(function(e){ if(!Object.keys(e.planByMonth).length) delete e.planByMonth; });
    rt.planFallback = rt.mode === 'auto' ? 'auto' : 'prio'; rt.mode = 'plan';
    rt.note = (rt.note ? rt.note + ' · ' : '') + 'Scenario ottimizzato: percentuali di smistamento calcolate mese per mese.';
    outs.forEach(function(e){ if(ch[e.id]) changes.push({team:'Smistamento «' + (rt.name || 'senza nome') + '»', name:'quota verso «' + ((byId[e.to] || {}).name || '?') + '» (%)', c:ch[e.id]}); });
  });
  if(changes.length) W.teams.filter(isSupportTeam).forEach(function(tm){
    var t0s = srcTeams.filter(function(x){ return x.id === tm.id; })[0], ch = [];
    keys.forEach(function(k){ var o = supportFte(SRC0, t0s, k), nw = supportFte(W, tm, k); if(Math.abs(nw - o) > 1e-6) ch.push([k, o, nw]); });
    if(ch.length) changes.push({team:'Figura di supporto', name:tm.name + ' (dal rapporto)', c:ch});
  });
  var R1 = simulate(W), C1 = computeCosts(W, R1), after = optAll(W, R1, C1, allIds);

  /* ---- controlli e segnalazioni ---- */
  var hints = [];
  var viol = {}; slackInfo.forEach(function(s){ var x = sol[s.n] || 0; if(x > 0.5){ var nd = byId[s.id]; (viol[s.id] = viol[s.id] || {name:nd.name || 'fase', n:0, max:0, ts:[]}); viol[s.id].n++; viol[s.id].ts.push(s.t); viol[s.id].max = Math.max(viol[s.id].max, x); } });
  var needs = null;
  if(Object.keys(viol).length && !opts.noNeeds){ try{ var vr = optExact(src, S, teamIds, solve, {timeLimit:8, virtual:true, noNeeds:true}); needs = vr && vr.needs; }catch(_){ needs = null; } }
  var bottle = [];
  Object.keys(viol).forEach(function(id){
    var v = viol[id], n = byId[id], tm = teamOf(W, n), why = [];
    if(n.capMode === 'calc'){
      if(!tm) why.push('non appartiene a nessun team, quindi l\'ottimizzazione non può cambiarle gli FTE (collegala a un team nella scheda «Team»)');
      else if(!fteSel[tm.id]) why.push('il suo team «' + tm.name + '» è escluso dalla finestra di ottimizzazione');
      else if(lockedPh(n)) why.push('la fase è bloccata («fissa»): non le si possono dare più FTE');
      else {
        var satM = v.ts.filter(function(t){ var a = val(teamAllocE[t][tm.id], sol), cap = val(NE[t][tm.id], sol) + val(prodHE[t][tm.id], sol); return a >= cap - step - 1e-6; }).length;
        if(satM) why.push('il team «' + tm.name + '» usa già tutti i suoi FTE in ' + satM + ' di questi mesi');
        if(!isHire[tm.id]){ if(tm.resMode !== 'flex') why.push('il team è «Fisso»: impostalo su «Modificabile» per poterlo ampliare (il massimo è facoltativo)');  }
        else { var cum = pastHeadAll(tm); for(var s5 = from; s5 < L; s5++) cum += Math.round(RV('h|' + tm.id + '|' + s5)); if(tm.maxAdd > 0 && cum >= tm.maxAdd) why.push('ha già raggiunto il massimo di ' + tm.maxAdd + ' temps'); }
        if(satM && !isHire[tm.id]) why.push('il totale degli FTE di un team interno non varia: le persone si redistribuiscono tra le fasi del team');
        if(S.max != null) why.push('il massimo per fase è ' + S.max + ' FTE');
      }
    } else if(n.capMode === 'fixed' || n.capMode === 'pool'){
      if(!tm) why.push('la sua capacità è fissa e la fase non è collegata a un team');
      else if(!teamsSel[tm.id]) why.push('il team «' + tm.name + '» è escluso dalla finestra di ottimizzazione');
      else if(tm.resMode === 'fixed') why.push('il team «' + tm.name + '» è impostato su «Fisso»: mettilo su «Modificabile» per poter aggiungere capacità');
      else if(isCapT[tm.id]){ var atMax = v.ts.filter(function(t){ return (tm.maxAdd > 0 && RV('a|' + tm.id + '|' + t) >= tm.maxAdd - 0.5); }).length; if(atMax) why.push('la capacità aggiunta al team «' + tm.name + '» è già al massimo (' + tm.maxAdd + ' item/mese) in ' + atMax + ' mesi'); }
    }
    var nd = needs && needs[id], extra = '';
    if(nd){ var mx = Math.max.apply(null, nd.months.map(function(z){ return z[1]; })), tot = nd.months.reduce(function(a, z){ return a + z[1]; }, 0);
      extra = ' Per rispettare la soglia servirebbe circa +' + Math.round(mx) + ' item di capacità nel mese più critico (' + Math.round(tot) + ' in tutto sul periodo' + (nd.pd > 0 ? ', circa +' + (mx / nd.pd).toFixed(1).replace('.', ',') + ' FTE' : '') + ').'; }
    if(!why.length && !nd) why.push('i volumi in arrivo superano ciò che le risorse a disposizione riescono a lavorare');
    hints.push('«' + v.name + '» resta sopra la soglia di backlog in ' + v.n + (v.n === 1 ? ' mese' : ' mesi') + ' (fino a ' + Math.round(v.max) + ' item oltre).' + (why.length ? ' Perché: ' + why.join('; ') + '.' : '') + extra);
  });
  try{ var Ra=R1, seen={};
      W.nodes.forEach(function(P){ if(P.type!=='phase') return; var bad=Ra.months.some(function(r){ var st=phaseStatus(r.nodes[P.id],W); return st==='crit'||st==='warn'; }); if(!bad) return;
        W.edges.forEach(function(e){ if(e.to!==P.id) return; var N=Ra.g.byId[e.from]; if(!N||N.type==='router') return; var sib=W.edges.filter(function(x){ return x.from===N.id && x.to!==P.id && Ra.g.byId[x.to] && Ra.g.byId[x.to].type==='phase'; }); if(!sib.length) return;
          sib.forEach(function(x){ var S2=Ra.g.byId[x.to], t2=teamOf(W,S2), spare=Ra.months.some(function(r){ var s=r.nodes[S2.id]; return s.cap>0 && s.sat<0.9; }); var flex=t2&&t2.resMode==='flex';
            if((spare||flex) && !seen[P.id+'|'+S2.id]){ seen[P.id+'|'+S2.id]=1; hints.push('«'+(P.name||'fase')+'» resta in backlog perché riceve una quota fissa ('+Math.round(+e.pct||0)+'%) da «'+(N.name||'nodo')+'», mentre «'+(S2.name||'fase')+'» ha '+(flex?'temps aggiungibili':'capacità libera')+'. Inserisci uno smistamento (per priorità o automatico) tra «'+(N.name||'nodo')+'» e le due fasi: così ciò che «'+(P.name||'fase')+'» non riesce a fare passa a «'+(S2.name||'fase')+'».'); } }); }); }); }catch(_){ }
  var predCost = hasCost ? histCost + val(costTot, sol) : null;
  if(predCost != null && C1.any){ var dc = Math.abs(predCost - C1.total) / Math.max(C1.total, 1); if(dc > 0.005) notes.push('Il costo previsto dal calcolo (' + Math.round(predCost).toLocaleString('it-IT') + ') e quello del simulatore (' + Math.round(C1.total).toLocaleString('it-IT') + ') differiscono del ' + (dc * 100).toFixed(1).replace('.', ',') + '%: i numeri mostrati sono quelli del simulatore.'); }
  routers.forEach(function(rt){ if(g.outE[rt.id].some(function(e){ return byId[e.to] && byId[e.to].type === 'output'; })) notes.push('Lo smistamento «' + (rt.name || 'senza nome') + '» ha un\'uscita diretta verso un output: l\'ottimizzazione può usarla liberamente per non lavorare quel flusso.'); });
  if(routers.length) notes.push('Gli smistamenti sono stati ricalcolati mese per mese: ora hanno la modalità «Piano dell\'ottimizzazione» (puoi tornare a priorità o automatico dalla scheda dello smistamento).');
  if(/time|limit/i.test(status)) notes.push('Il calcolo si è fermato al tempo massimo (' + (opts.timeLimit || 20) + ' secondi): la soluzione è la migliore trovata, ma potrebbe non essere l\'ottimo.');
  var dbgCost = costE.map(function(e, t){ return e ? [keys[t], Math.round(val(e, sol)), Math.round(C1.months[t].total)] : null; }).filter(Boolean);
  var dbgB = []; for(var tq = from; tq < L; tq++) W.nodes.forEach(function(n){ if(n.type==='phase' && st[tq][n.id] && st[tq][n.id].b){ var pb=val(st[tq][n.id].b,sol), sb=R1.months[tq].nodes[n.id].bEnd; if(Math.abs(pb-sb)>0.3) dbgB.push([n.name, keys[tq], +pb.toFixed(2), +sb.toFixed(2)]); } });
  var dbgSl = slackInfo.map(function(s){ return [byId[s.id].name, keys[s.t], +(sol[s.n]||0).toFixed(3)]; }).filter(function(z){ return z[2] > 1e-4; });
  if(S.noCrit && !S.target && after.warn > 0) notes.push('Con «Nessuna fase oltre la soglia» il backlog può restare fino a ' + (+W.threshold || 0) + ' giorni di lavoro di ogni fase (la soglia del modello): ' + after.warn + ' mesi-fase sono in questa fascia. Per azzerarlo scegli «Tutte le fasi entro il backlog obiettivo».');
  var groups = fteTeams.length + capTeams.length;
  return {W:W, S:S, hints:hints.slice(0, 8), notes:notes, before:before, after:after, changes:changes, early:/time|limit/i.test(status), groups:groups, dbg:dbgCost, dbgSl:dbgSl, dbgB:dbgB, solver:{status:status, ms:ms, vars:info.vars, ints:info.ints, rows:info.rows, objective:res.ObjectiveValue},
    checks:{noCrit:S.noCrit && !S.target ? after.crit === 0 : null, target:S.target ? (after.crit + after.warn === 0) : null, budget:(S.budget > 0 && after.cost != null) ? after.cost <= S.budget + 1e-6 : null}};
}
