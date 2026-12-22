/* ---------- model checks ---------- */
var SEV_ORDER={err:0, warn:1, info:2}, SEV_LABEL={err:'Errore', warn:'Attenzione', info:'Da controllare'};
function monthList(arr){ if(!arr.length) return ''; if(arr.length>4) return arr.slice(0,3).map(mLabel).join(', ')+' e altri '+(arr.length-3); return arr.map(mLabel).join(', '); }
function validate(m, R){
  var out=[], g=R.g, keys=R.keys, by=g.byId;
  function add(o){ o.fixes=o.fixes||[]; o.ignored=!!(m.ignored&&m.ignored[o.key]); out.push(o); }
  var nm=function(n){ return '«'+(n.name||'Senza nome')+'»'; };
  if(R.diverged) add({key:'diverge', sev:'err', title:'Ciclo di rilavorazione non stabile', detail:'Le percentuali di ritorno di un ciclo superano il 100%: i volumi crescono senza fine e i risultati non sono affidabili. Riduci la % della freccia di ritorno.', fixes:[]});
  // duplicate names
  var seen={}; m.nodes.forEach(function(n){ var k=(n.name||'').trim().toLowerCase(); if(!k) return; (seen[k]=seen[k]||[]).push(n); });
  Object.keys(seen).forEach(function(k){ var l=seen[k]; if(l.length>1) l.slice(1).forEach(function(n,i){ add({key:'dup:'+n.id, sev:'info', nodeId:n.id, title:'Nome duplicato: '+nm(n), detail:'Ci sono '+l.length+' elementi con lo stesso nome: in tabelle, grafici e CSV non si distinguono.', fixes:[{label:'Rinomina in «'+n.name+(n.team?' · '+n.team:' ('+(i+2)+')')+'»', fix:'rename', id:n.id, val:n.name+(n.team?' · '+n.team:' ('+(i+2)+')')}]}); }); });
  m.nodes.forEach(function(n){
    var ins=g.inE[n.id], outs=g.outE[n.id];
    // connections
    if(n.type==='input' && !outs.length) add({key:'noout:'+n.id, sev:'warn', nodeId:n.id, title:'Input non collegato: '+nm(n), detail:'I suoi volumi non entrano in nessuna fase.', fixes:[]});
    if((n.type==='phase'||n.type==='router'||n.type==='output') && !ins.length && !(n.type==='phase' && n.backlog0>0)) add({key:'noin:'+n.id, sev:'warn', nodeId:n.id, title:'Nessun ingresso: '+nm(n), detail:'Nessuna freccia porta volume a questo elemento.', fixes:[]});
    if(n.type==='phase' && !outs.length){
      var lost=R.months.reduce(function(a,r){ return a+r.nodes[n.id].proc; },0), outN=m.nodes.filter(function(o){return o.type==='output';})[0];
      if(lost>0.5) add({key:'sink:'+n.id, sev:'info', nodeId:n.id, title:'Il lavorato esce dal flusso: '+nm(n), detail:fmt(lost)+' '+m.unit+' nel periodo non arrivano a un Output, quindi non sono contati nei consegnati né nel lead time end-to-end.', fixes: outN?[{label:'Collega a «'+outN.name+'»', fix:'to-output', id:n.id, val:outN.id}]:[]});
    }
    // percentage sums (non-router sources)
    if((n.type==='phase'||n.type==='input') && outs.length){
      var over=[], under=[], dup=0, gone=0;
      R.months.forEach(function(r){ var x=r.nodes[n.id], sum=outs.reduce(function(a,e){return a+pctAt(e,r.key);},0), vol=n.type==='input'?x.inflow:x.proc;
        if(sum>100.05){ over.push(r.key); dup+=vol*(sum-100)/100; } else if(sum<99.95){ under.push(r.key); gone+=vol*(100-sum)/100; } });
      var comp=outs.filter(function(e){ return !nOv(e.pctByMonth); }).slice(-1)[0] || outs[outs.length-1], ct=by[comp.to];
      var fx = outs.length>1 ? [{label:'Fai sommare 100% ogni mese regolando «'+ct.name+'»', fix:'complement', id:n.id, val:comp.id}] : [];
      if(over.length) add({key:'over:'+n.id, sev:'warn', nodeId:n.id, title:'Percentuali oltre il 100%: '+nm(n), detail:'Le frecce in uscita sommano più del 100% in '+monthList(over)+': circa '+fmt(dup)+' '+m.unit+' vengono contati due volte. Va bene solo se sono davvero lavorazioni in parallelo.', fixes:fx});
      if(under.length) add({key:'under:'+n.id, sev:'info', nodeId:n.id, title:'Parte del volume esce dal flusso: '+nm(n), detail:'Le frecce in uscita sommano meno del 100% in '+monthList(under)+': circa '+fmt(gone)+' '+m.unit+' escono senza essere lavorati a valle.', fixes:fx});
    }
    if(n.type==='phase'){
      var rs=R.months.map(function(r){return r.nodes[n.id];});
      // zero capacity with work waiting
      if(n.capMode!=='unlimited'){
        var zero=rs.filter(function(x){ return x.cap<=0 && (x.inflow+x.bStart)>0.5; }).map(function(x,i){ return x; });
        var zk=R.months.filter(function(r){ var x=r.nodes[n.id]; return x.cap<=0 && (x.inflow+x.bStart)>0.5; }).map(function(r){return r.key;});
        if(zk.length) add({key:'zero:'+n.id, sev:'err', nodeId:n.id, title:'Capacità zero con lavoro in arrivo: '+nm(n), detail:'In '+monthList(zk)+' la capacità è 0 ('+(n.capMode==='fixed'?'capacità fissa a 0':(n.capMode==='pool'?'nessuna capacità dal team condiviso':'FTE, produttività o giorni a 0'))+') ma ci sono volumi da lavorare.', fixes:[]});
        // capacity far below inflow (likely data error)
        var tin=rs.reduce(function(a,x){return a+x.inflow;},0), tcap=rs.reduce(function(a,x){return a+(isFinite(x.cap)?x.cap:0);},0);
        if(tin>0 && tcap>0 && tcap<tin*0.2 && rs[rs.length-1].bEnd>0.5) add({key:'tiny:'+n.id, sev:'err', nodeId:n.id, title:'Capacità molto inferiore agli ingressi: '+nm(n), detail:'Nel periodo la capacità copre solo il '+fpct(tcap/tin)+' degli ingressi e la coda arriva a '+fmt(rs[rs.length-1].bEnd)+' '+m.unit+'. Probabile parametro errato (FTE, produttività o capacità). Se è una fase automatica, rendila illimitata.', fixes:[{label:'Imposta capacità illimitata', fix:'unlimited', id:n.id}]});
        // persistent growth
        else { var grow=0; for(var i=1;i<rs.length;i++){ if(rs[i].bEnd>rs[i-1].bEnd+0.5) grow++; }
          var last=rs[rs.length-1]; if(rs.length>=3 && grow>=rs.length-2 && phaseStatus(last,m)==='crit') add({key:'grow:'+n.id, sev:'warn', nodeId:n.id, title:'Coda in crescita quasi ogni mese: '+nm(n), detail:'Il backlog cresce in '+grow+' mesi su '+(rs.length-1)+' e finisce a '+fmt(last.bEnd)+' '+m.unit+' ('+fmtS(last.bdays)+' gg). È un collo di bottiglia strutturale.', fixes:[]}); }
        // under-utilised (calc only)
        if(n.capMode==='calc'){
          var use=rs.filter(function(x){return x.cap>0;}); if(use.length){
            var u=use.reduce(function(a,x){return a+Math.min(1,(x.inflow+x.bStart)/x.cap);},0)/use.length, freeF=use.reduce(function(a,x){return a+x.fte*Math.max(0,1-(x.inflow+x.bStart)/x.cap);},0)/use.length;
            if(u<0.4 && freeF>=1) add({key:'low:'+n.id, sev:'info', nodeId:n.id, title:'Fase sottoutilizzata: '+nm(n), detail:'In media il lavoro occupa il '+fpct(u)+' della capacità: circa '+fmtS(freeF)+' FTE al mese restano liberi.', fixes:[]});
          }
        }
      }
      if(n.capMode==='calc'){ var ab=R.months.filter(function(r){ return r.nodes[n.id].abs>0.5; }).map(function(r){return r.key;}); if(ab.length) add({key:'abs:'+n.id, sev:'warn', nodeId:n.id, title:'Assenteismo oltre il 50%: '+nm(n), detail:'In '+monthList(ab)+' l\'assenteismo supera il 50%: controlla che sia una percentuale (es. 8) e non un numero di giorni.', fixes:[]}); }
      if(n.capMode!=='unlimited'){
        var ovT=R.months.filter(function(r){ var x=r.nodes[n.id]; return x.target>0 && x.bEnd>x.target+0.5; });
        if(ovT.length){ var mx=ovT.reduce(function(a,r){ var x=r.nodes[n.id]; return Math.max(a, x.bEnd-x.target); },0), worstR=ovT.reduce(function(a,r){ var x=r.nodes[n.id]; return (!a || (x.bEnd-x.target)>(a.nodes[n.id].bEnd-a.nodes[n.id].target))?r:a; },null), wx=worstR.nodes[n.id];
          add({key:'tgt:'+n.id, sev:'warn', nodeId:n.id, title:'Backlog oltre l\'obiettivo: '+nm(n), detail:'In '+monthList(ovT.map(function(r){return r.key;}))+' la coda supera il backlog obiettivo. Il caso peggiore è '+mLabel(worstR.key)+': '+fmt(wx.bEnd)+' '+m.unit+' contro un obiettivo di '+fmt(wx.target)+' (+'+fmt(mx)+').', fixes:[]}); }
      }
    }
    if(n.type==='input'){
      var vals=keys.map(function(k){ return +(n.volumes&&n.volumes[k])||0; }), nz=vals.filter(function(v){return v>0;}).slice().sort(function(a,b){return a-b;});
      if(nz.length>=3){ var med=nz[Math.floor(nz.length/2)], odd=[];
        keys.forEach(function(k,i){ var v=vals[i]; if(v<med*0.1 || v>med*10) odd.push(k); });
        if(odd.length) add({key:'vol:'+n.id, sev:'warn', nodeId:n.id, title:'Volumi anomali: '+nm(n), detail:'In '+monthList(odd)+' il volume ('+odd.slice(0,3).map(function(k){return fmt(vals[keys.indexOf(k)]);}).join(', ')+') è molto lontano dal valore tipico ('+fmt(med)+'). Potrebbe essere un dato mancante o rimasto da un altro modello.', fixes:[]}); }
    }
    if(n.type==='router'){
      var ro=routerOuts(g,n.id);
      if(ro.length===1) add({key:'r1:'+n.id, sev:'info', nodeId:n.id, title:'Smistamento con una sola destinazione: '+nm(n), detail:'Con una sola destinazione lo smistamento non divide nulla: tutto va a «'+by[ro[0].to].name+'».', fixes:[]});
      ro.forEach(function(e,i){ var t=by[e.to];
        if(i<ro.length-1 && t.type==='phase' && t.capMode==='unlimited') add({key:'runl:'+e.id, sev:'warn', nodeId:n.id, edgeId:e.id, title:'Destinazione illimitata prima del resto: '+nm(n), detail:'«'+t.name+'» ha capacità illimitata e prende tutto il flusso: le destinazioni successive non ricevono mai nulla.', fixes:[]});
        var used=R.months.reduce(function(a,r){ return a+(r.nodes[n.id].alloc[e.id]||0); },0);
        if(ro.length>1 && used<0.5) add({key:'rnone:'+e.id, sev:'info', nodeId:n.id, edgeId:e.id, title:'Destinazione mai usata: «'+t.name+'»', detail:'Nel periodo lo smistamento '+nm(n)+' non le manda mai volume: le destinazioni prima di lei bastano sempre.', fixes:[]});
      });
    }
  });
  (m.teams||[]).forEach(function(t){ if(t.resMode!=='flex'||isCapTeam(t)||isSupportTeam(t)) return; var cum=0; keys.forEach(function(k){ cum+=(+(t.hires||{})[k]||0); });
    if(t.maxAdd>0 && cum>t.maxAdd) add({key:'hmax:'+t.id, sev:'warn', title:'Più temps del massimo: «'+t.name+'»', detail:'Hai inserito '+cum+' temps in ingresso ma il massimo del team è '+t.maxAdd+'.'});
    if(cum>0 && costModeOf(t)!=='fte') add({key:'hcost:'+t.id, sev:'warn', title:'Temps senza costo per FTE: «'+t.name+'»', detail:'Il team ha temps in ingresso ma nessun costo per FTE: il loro costo non viene contato. Imposta il costo del team in «per FTE».'}); });
  /* strategia: una fase interna che costa più per item di una esterna a cui lo stesso smistamento potrebbe mandare il lavoro */
  m.nodes.forEach(function(rt){ if(rt.type!=='router') return; var outs=routerOuts(R.g,rt.id), seenP={};
    outs.forEach(function(ei){ var ni=by[ei.to]; if(!ni||ni.type!=='phase'||ni.capMode==='fixed'||ni.capMode==='unlimited') return;
      outs.forEach(function(ee){ if(ee===ei) return; var ne=by[ee.to]; if(!ne||ne.type!=='phase'||ne.capMode!=='fixed') return;
        var bad=[], worst=0, ci0=0, ce0=0; R.months.forEach(function(r,i){ var u=(r.ucost||{})[rt.id]||{}, ci=u[ei.id], ce=u[ee.id]; if(ci>0 && ce>=0 && ci>ce+1e-9){ bad.push(keys[i]); if(ci-ce>worst){ worst=ci-ce; ci0=ci; ce0=ce; } } });
        if(bad.length && !seenP[ni.id+'|'+ne.id]){ seenP[ni.id+'|'+ne.id]=1;
          add({key:'strat:'+rt.id+':'+ni.id+':'+ne.id, sev:'warn', nodeId:ni.id, title:'Fase interna più cara dell\'esterna: '+(ni.name||'fase')+' vs '+(ne.name||'fase'),
            detail:'In '+monthList(bad)+' «'+(ni.name||'fase')+'» costa '+fmt(ci0,2)+' per item, più di «'+(ne.name||'fase')+'» ('+fmt(ce0,2)+'). Con questi costi la fase interna non conviene: la strategia (internalizzare questa lavorazione) è da rivedere.'}); } }); }); });
  var tnames={}; (m.teams||[]).forEach(function(t){ var k=t.name.trim().toLowerCase(); tnames[k]=(tnames[k]||0)+1; });
  Object.keys(tnames).forEach(function(k){ if(tnames[k]>1) add({key:'tdup:'+k, sev:'warn', title:'Nome team duplicato: «'+k+'»', detail:'Due team hanno lo stesso nome: le fasi restano collegate al team scelto, ma conviene dare nomi diversi.'}); });
  m.nodes.forEach(function(n){ if(n.type!=='phase') return; var t=teamOf(m,n);
    if(n.capMode==='pool' && !isCapTeam(t)) add({key:'pooln:'+n.id, sev:'err', nodeId:n.id, title:'Capacità condivisa senza team: '+nm(n), detail:t?'Il team «'+t.name+'» è dimensionato in FTE: la capacità condivisa richiede un team a capacità (scheda «Team»). Ora la fase ha capacità 0.':'La fase usa la capacità condivisa ma non ha un team a capacità assegnato: ora ha capacità 0.', fixes:t?[{label:'Trasforma «'+t.name+'» in team a capacità', fix:'team-kind-cap', id:n.id}]:[]});
    else if(isCapTeam(t) && n.capMode!=='pool') add({key:'poolm:'+n.id, sev:'warn', nodeId:n.id, title:'Fase fuori dalla capacità condivisa: '+nm(n), detail:'È assegnata al team a capacità «'+t.name+'» ma usa una capacità '+({calc:'calcolata con gli FTE',fixed:'fissa propria',unlimited:'illimitata'}[n.capMode])+': non consuma la capacità del team.', fixes:[{label:'Usa la capacità del team', fix:'pool-on', id:n.id}]});
  });
  (m.teams||[]).forEach(function(t){
    if(isSupportTeam(t)){ var sr=supportRefs(m,t), sp=m.nodes.filter(function(n){ return n.type==='phase' && teamOf(m,n)===t; });
      if(sp.length) add({key:'supph:'+t.id, sev:'err', nodeId:sp[0].id, title:'Fase assegnata a una figura di supporto: «'+t.name+'»', detail:'Le figure di supporto non hanno produttività: assegna '+sp.map(function(n){ return '«'+n.name+'»'; }).join(', ')+' a un team in FTE.', fixes:[]});
      if(supportDependsOn(m,t,t.id)) add({key:'supcyc:'+t.id, sev:'err', title:'Riferimento circolare: «'+t.name+'»', detail:'Questa figura di supporto dipende da sé stessa: togli una delle figure di riferimento nella scheda «Team».', fixes:[]});
      if(!sr.length) add({key:'supref:'+t.id, sev:'warn', title:'Figura di supporto senza riferimento: «'+t.name+'»', detail:'Scegli nella scheda «Team» rispetto a quale figura va dimensionata: per ora vale '+fmtS(supportFte(m,t,keys[0]))+' FTE.', fixes:[]});
      else if(!(t.ratio>0)) add({key:'suprat:'+t.id, sev:'warn', title:'Rapporto mancante: «'+t.name+'»', detail:'Indica nella scheda «Team» ogni quante persone di riferimento serve una figura di supporto.', fixes:[]});
      return; }
    if(isCapTeam(t)){ var pp=poolPhases(m,t);
      if(!pp.length){ if(teamCap(t,keys[0])>0) add({key:'tnone:'+t.id, sev:'info', title:'Team senza fasi: «'+t.name+'»', detail:'Il team ha una capacità condivisa ma nessuna fase la usa.', fixes:[]}); }
      else if(pp.length===1) add({key:'tpool1:'+t.id, sev:'info', nodeId:pp[0].id, title:'Capacità condivisa con una sola fase: «'+t.name+'»', detail:'Solo «'+pp[0].name+'» usa la capacità del team: si comporta come una capacità fissa. Assegna il team a una seconda fase per condividerla.', fixes:[]});
      var zk2=keys.filter(function(k){ return teamCap(t,k)<=0; }); if(pp.length && zk2.length) add({key:'tpool0:'+t.id, sev:'warn', nodeId:pp[0].id, title:'Capacità del team a 0: «'+t.name+'»', detail:'In '+monthList(zk2)+' la capacità condivisa del team è 0.', fixes:[]});
      return; }
    var ph=m.nodes.filter(function(n){ return n.type==='phase' && n.capMode==='calc' && teamOf(m,n)===t; });
    if(!ph.length){ if(teamTotal(t,keys[0],m)>0) add({key:'tnone:'+t.id, sev:'info', title:'Team senza fasi: «'+t.name+'»', detail:'Il team ha FTE ma nessuna fase interna gli è assegnata.', fixes:[]}); return; }
    var over=[], under=[], maxO=0, maxU=0;
    keys.forEach(function(k){ var rf=resolveFte(m,k), d=teamTotal(t,k,m)-teamAlloc(m,t,k,rf); if(d<-0.05){ over.push(k); maxO=Math.max(maxO,-d); } else if(d>0.05){ under.push(k); maxU=Math.max(maxU,d); } });
    var big=ph.slice().sort(function(a,b){ return fixedFte(b,keys[0])-fixedFte(a,keys[0]); })[0], hasRest=ph.some(function(n){ return n.fteMode==='rest'; });
    var fx = hasRest ? [] : [{label:'Assegna il resto a «'+big.name+'»', fix:'team-rest', id:big.id}];
    if(over.length) add({key:'tover:'+t.id, sev:'warn', nodeId:ph[0].id, title:'Team sovra-allocato: «'+t.name+'»', detail:'In '+monthList(over)+' le fasi del team usano più FTE di quelli disponibili (fino a '+fmtS(maxO)+' FTE in più). La capacità calcolata è quindi ottimistica.', fixes:fx});
    if(under.length) add({key:'tunder:'+t.id, sev:'info', nodeId:ph[0].id, title:'FTE del team non assegnati: «'+t.name+'»', detail:'In '+monthList(under)+' restano FTE del team non assegnati a nessuna fase (fino a '+fmtS(maxU)+' FTE).', fixes:fx});
    var rests=ph.filter(function(n){ return n.fteMode==='rest'; }); if(rests.length>1) add({key:'trest:'+t.id, sev:'info', nodeId:rests[0].id, title:'Più fasi «resto del team»: «'+t.name+'»', detail:'Il resto del team viene diviso in parti uguali tra '+rests.map(function(n){return '«'+n.name+'»';}).join(', ')+'. Se vuoi una ripartizione diversa usa le quote %.', fixes:[]});
  });
  var undn={}; m.nodes.forEach(function(n){ if(n.type==='phase'&&n.capMode==='calc'){ var nm4=String(n.team||'').trim(); if(nm4 && !teamByName(m,nm4)) (undn[nm4]=undn[nm4]||[]).push(n); } });
  Object.keys(undn).forEach(function(nm4){ add({key:'tundef:'+nm4, sev:'info', nodeId:undn[nm4][0].id, title:'Team non dimensionato: «'+nm4+'»', detail:'Le fasi '+undn[nm4].map(function(n){return '«'+n.name+'»';}).join(', ')+' indicano questo team, ma il suo totale FTE non è definito: nessun controllo sulla somma.', fixes:[{label:'Crea il team con gli FTE attuali', fix:'team-create', id:undn[nm4][0].id, val:nm4}]}); });
  m.edges.forEach(function(e){ if(e.lag>=m.months) add({key:'lag:'+e.id, sev:'info', edgeId:e.id, nodeId:e.from, title:'Ritardo oltre l\'orizzonte', detail:'La freccia «'+by[e.from].name+' → '+by[e.to].name+'» ha un ritardo di '+e.lag+' mesi: il volume non arriva mai dentro il periodo simulato.', fixes:[]}); });
  out.sort(function(a,b){ return SEV_ORDER[a.sev]-SEV_ORDER[b.sev]; });
  return out;
}
function flagsFor(nodeId){ return (VCHK||[]).filter(function(f){ return !f.ignored && f.nodeId===nodeId; }); }
function worstSev(list){ return list.reduce(function(a,f){ return a==null||SEV_ORDER[f.sev]<SEV_ORDER[a]?f.sev:a; }, null); }
function applyFix(fx, id, val){
  var m=cur(), n=findNode(m,id);
  commit(function(){
    if(fx==='rename' && n) n.name=val;
    else if(fx==='unlimited' && n) n.capMode='unlimited';
    else if(fx==='pool-on' && n){ n.capMode='pool'; }
    else if(fx==='team-kind-cap' && n){ var tk=teamOf(m,n); if(tk) setTeamKind(m,tk,'cap'); }
    else if(fx==='team-rest' && n){ n.fteMode='rest'; }
    else if(fx==='team-create'){ m.teams=m.teams||[]; var ps=m.nodes.filter(function(o){ return o.type==='phase'&&o.capMode==='calc'&&String(o.team||'').trim()===val; }), tot=R.keys.map(function(k){ return ps.reduce(function(a,o){ return a+fixedFte(o,k); },0); }), base=r2(tot[0]), t={id:uid('t'), name:val, fte:base, fteByMonth:{}, note:''}; R.keys.forEach(function(k,i){ if(Math.abs(tot[i]-base)>1e-6) t.fteByMonth[k]=r2(tot[i]); }); m.teams.push(t); }
    else if(fx==='clear-buffer' && n){ n.buffer=0; n.bufferByMonth={}; }
    else if(fx==='to-output' && n){ var sum=m.edges.filter(function(e){return e.from===id;}).reduce(function(a,e){return a+(+e.pct||0);},0); m.edges.push({id:uid('e'),from:id,to:val,pct:sum<100?100-sum:100,lag:0,pctByMonth:{},prio:0}); }
    else if(fx==='complement'){
      var outs=m.edges.filter(function(e){return e.from===id;}), ce=findEdge(m,val); if(!ce) return;
      var vals=R.keys.map(function(k){ var others=outs.filter(function(e){return e!==ce;}).reduce(function(a,e){return a+pctAt(e,k);},0); return Math.max(0, r2(100-others)); });
      var allSame=vals.every(function(v){return v===vals[0];});
      if(allSame){ ce.pct=vals[0]; ce.pctByMonth={}; } else { ce.pctByMonth={}; R.keys.forEach(function(k,i){ if(vals[i]!==+ce.pct) ce.pctByMonth[k]=vals[i]; }); }
    }
  }, null);
  toast('Correzione applicata','Annulla',undo);
}
function setIgnored(key, on){ var m=cur(); commit(function(){ m.ignored=m.ignored||{}; if(on) m.ignored[key]=true; else delete m.ignored[key]; }, null); }
function flagRows(list, compact){
  return list.map(function(f){
    return '<div class="flag f-'+f.sev+(f.ignored?' ign':'')+'"><span class="fsev">'+(f.sev==='info'?'i':'!')+'</span><div class="fbody"><div class="ftitle">'+
      (f.nodeId&&!compact?'<button class="flink" data-act="sel-node" data-id="'+f.nodeId+'">'+esc(f.title)+'</button>':esc(f.title))+' <span class="fchip">'+SEV_LABEL[f.sev]+'</span></div>'+
      '<div class="fdet">'+esc(f.detail)+'</div><div class="facts">'+
      (f.ignored?'':f.fixes.map(function(x){ return '<button class="btn sm primary" data-act="fix" data-fix="'+x.fix+'" data-id="'+esc(x.id)+'" data-val="'+esc(x.val||'')+'">'+esc(x.label)+'</button>'; }).join(''))+
      '<button class="btn sm ghost" data-act="'+(f.ignored?'unignore':'ignore')+'" data-key="'+esc(f.key)+'">'+(f.ignored?'Ripristina':'Ignora')+'</button></div></div></div>';
  }).join('');
}
function paneChecks(){
  var act=VCHK.filter(function(f){return !f.ignored;}), ign=VCHK.filter(function(f){return f.ignored;});
  var c={err:0,warn:0,info:0}; act.forEach(function(f){c[f.sev]++;});
  var h='<div class="pane-tools"><span class="fsum f-err"><span class="fsev">!</span>'+c.err+' errori</span><span class="fsum f-warn"><span class="fsev">!</span>'+c.warn+' attenzione</span><span class="fsum f-info"><span class="fsev">i</span>'+c.info+' da controllare</span><span class="hint">Le verifiche si aggiornano a ogni modifica. «Ignora» vale per questo modello ed è salvato con lui.</span></div>';
  if(!act.length) h+='<div class="hint" style="padding:16px 0">Nessuna anomalia trovata nel modello.</div>';
  h+='<div class="flags">'+flagRows(act)+'</div>';
  if(ign.length) h+='<details class="ignd"><summary>Segnalazioni ignorate ('+ign.length+')</summary><div class="flags">'+flagRows(ign)+'</div></details>';
  return h;
}
var VCHK=[];
var ST_LABEL = {ok:'In linea / obiettivo', warn:'Backlog entro soglia', crit:'Backlog oltre soglia', auto:'Automatica'};

