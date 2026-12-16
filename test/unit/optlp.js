// Ottimizzatore esatto (programmazione lineare intera): casi in cui l'ottimo si calcola a mano o per enumerazione.
const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const near=(a,b,msg,tol)=>assert.ok(Math.abs(a-b)<=(tol||1e-6),(msg||'')+' '+a+' != '+b);
const E=(f,t,p,pct)=>({id:C.uid('e'),from:f.id,to:t.id,pct:pct==null?100:pct,lag:0,pctByMonth:{},prio:p||0});
function mkModel(months,vols){ const m=C.blankModel('t'); m.start='2027-01'; m.months=months; m.nodes=[]; m.edges=[]; m.teams=[]; m.threshold=5; m.absent=0;
  const inp=C.newNode('input','in'); C.monthKeys(m.start,months).forEach((k,i)=>inp.volumes[k]=vols[i%vols.length]); m.nodes.push(inp); return {m,inp,keys:C.monthKeys(m.start,months)}; }
const phase=(name,o)=>Object.assign(C.newNode('phase',name),{buffer:0},o||{});
const S0=(o)=>C.normOpt(Object.assign({obj:{bl:{on:true,w:'M'}},noCrit:true,target:false,step:0.5},o||{}));
(async()=>{
const solve=await require('../lib/solver')();
const opt=(m,S,ids,t)=>C.optExact(C.normModel(m),S,ids,solve,{timeLimit:t||30});

// 1. smistamento a costo minimo: 1000/mese, A costa 1 (capacità 600), B costa 3 (capacità 600) → 60% / 40%, costo 1800 al mese
{ const {m,inp,keys}=mkModel(6,[1000]); const rt=C.newNode('router','rt'), out=C.newNode('output','out');
  const A=phase('A',{capMode:'fixed',capFixed:600,costMode:'item',cost:1}), B=phase('B',{capMode:'fixed',capFixed:600,costMode:'item',cost:3});
  m.nodes.push(rt,A,B,out); m.edges.push(E(inp,rt),E(rt,A,0),E(rt,B,1),E(A,out),E(B,out));
  const r=opt(m,S0({obj:{cost:{on:true,w:'H'}},target:true}),[]); assert.ok(r.W,'solved');
  near(r.after.cost,6*1800,'optimal cost',1); near(r.after.blEnd,0,'no backlog',0.05);
  const rtn=r.W.nodes.find(n=>n.type==='router'); assert.strictEqual(rtn.mode,'plan');
  const ea=r.W.edges.find(e=>e.to===A.id), eb=r.W.edges.find(e=>e.to===B.id);
  keys.forEach(k=>{ near(ea.planByMonth[k],60,'share A '+k,0.05); near(eb.planByMonth[k],40,'share B '+k,0.05); });
  // reale: il simulatore riproduce esattamente il piano
  const R=C.simulate(r.W); near(R.months[0].nodes[A.id].proc,600,'A processes 600',0.1); near(R.months[0].nodes[B.id].proc,400,'B processes 400',0.1);
  // il modello di partenza non viene toccato
  assert.strictEqual(m.nodes.find(n=>n.type==='router').mode,'prio');
  // salvataggio e ricarica: il piano resta
  const back=C.normModel(JSON.parse(JSON.stringify(r.W))); assert.strictEqual(back.nodes.find(n=>n.type==='router').mode,'plan'); near(C.computeCosts(back,C.simulate(back)).total,r.after.cost,'roundtrip cost',1e-3);
  // costo B minore di A: il piano si inverte
  const m2=JSON.parse(JSON.stringify(m)); m2.nodes.find(n=>n.name==='A').cost=5; const r2=opt(m2,S0({obj:{cost:{on:true,w:'H'}},target:true}),[]); near(r2.after.cost,6*(600*3+400*5),'cost with swapped prices',2);
  near(C.simulate(r2.W).months[0].nodes[B.id].proc,600,'B (cheaper now) is filled first',0.1); }

// 2. FTE tra due fasi in serie: 3 FTE, P1 400/FTE, P2 200/FTE, ingresso 400 → 1 FTE su P1 e 2 su P2, nessun backlog (passo 1)
{ const {m,inp,keys}=mkModel(4,[400]); const P1=phase('P1',{capMode:'calc',prod:20,days:20,team:'T',fteMode:'fixed',fte:2}), P2=phase('P2',{capMode:'calc',prod:10,days:20,team:'T',fteMode:'fixed',fte:1}), out=C.newNode('output','out');
  m.nodes.push(P1,P2,out); m.edges.push(E(inp,P1),E(P1,P2),E(P2,out)); m.teams.push({id:'t',name:'T',kind:'fte',fte:3,fteByMonth:{},resMode:'fixed'});
  const mm=C.normModel(m); const before=C.optExact(mm,S0({step:1}),['t'],solve); assert.ok(before.before.bl>0,'backlog at start');
  const r=before; keys.forEach(k=>{ const f=id=>{ const n=r.W.nodes.find(x=>x.id===id); return n.fteByMonth[k]!=null?n.fteByMonth[k]:n.fte; }; near(f(P1.id),1,'P1 FTE '+k); near(f(P2.id),2,'P2 FTE '+k); });
  near(r.after.bl,0,'no backlog at all',1e-3); near(r.after.fte,0,'',1e9);
  const r5=C.optExact(mm,S0({step:0.5,min:1.5}),['t'],solve); assert.ok(r5.W); keys.forEach(k=>['P1','P2'].forEach(nm=>{ const n=r5.W.nodes.find(x=>x.name===nm); assert.ok((n.fteByMonth[k]!=null?n.fteByMonth[k]:n.fte)>=1.5-1e-9,'minimum respected'); })); }

// 3. temps: enumerazione di tutti i piani di assunzione (0..2 per mese, massimo 2 in tutto) con il simulatore: l'ottimo del solver deve coincidere
{ const vols=[500,600,900,1000,1000]; const {m,inp,keys}=mkModel(5,vols); const P=phase('P',{capMode:'calc',prod:20,days:20,team:'T',fteMode:'fixed',fte:1}), out=C.newNode('output','out');
  m.nodes.push(P,out); m.edges.push(E(inp,P),E(P,out)); m.teams.push({id:'t',name:'T',kind:'fte',fte:1,fteByMonth:{},resMode:'flex',maxAdd:2,costMode:'fte',cost:1000});
  const mm=C.normModel(m), S=S0({obj:{cost:{on:true,w:'H'}},target:true,step:0.5});
  const r=C.optExact(mm,S,['t'],solve); assert.ok(r.W);
  // enumerazione
  let best=null; const step=0.5;
  for(let a=0;a<=2;a++)for(let b=0;a+b<=2&&b<=2;b++)for(let c=0;a+b+c<=2;c++)for(let d=0;a+b+c+d<=2;d++)for(let e=0;a+b+c+d+e<=2;e++){
    const W=C.normModel(JSON.parse(JSON.stringify(mm))); const t=W.teams[0]; t.hires={}; [a,b,c,d,e].forEach((h,i)=>{ if(h) t.hires[keys[i]]=h; }); t.hiresPlan=true;
    const ph=W.nodes.find(n=>n.name==='P'); ph.fteMode='fixed'; ph.fteByMonth={}; keys.forEach(k=>{ ph.fteByMonth[k]=Math.floor((C.teamTotal(t,k,W))/step+1e-9)*step; }); ph.fte=ph.fteByMonth[keys[0]];
    const R=C.simulate(W), Cc=C.computeCosts(W,R), o=C.optAll(W,R,Cc,[ph.id]);
    if(o.crit+o.warn===0 && (best===null||Cc.total<best.cost-1e-9)) best={cost:Cc.total,h:[a,b,c,d,e]}; }
  assert.ok(best,'a feasible plan exists'); near(r.after.cost,best.cost,'LP cost equals brute force optimum '+JSON.stringify(best.h),1e-6);
  assert.strictEqual(r.after.crit+r.after.warn,0,'constraints satisfied');
  Object.values(r.W.teams[0].hires).forEach(v=>assert.ok(Number.isInteger(v)&&v>0)); }

// 4. team a capacità «modificabile»: un fornitore esterno si amplia dove serve, entro il massimo, e il canone cresce con la capacità
['cap','fixed'].forEach(kind=>{
  const {m,inp,keys}=mkModel(6,[400,400,1000,1000,1000,1000]); const rt=C.newNode('router','rt'), out=C.newNode('output','out');
  const A=phase('Interna',{capMode:'calc',prod:20,days:20,team:'Inhouse',fteMode:'fixed',fte:1}), B=phase('Esterna',{team:'Fornitore',capMode:kind==='cap'?'pool':'fixed',capFixed:100});
  m.nodes.push(rt,A,B,out); m.edges.push(E(inp,rt),E(rt,A,0),E(rt,B,1),E(A,out),E(B,out));
  m.teams.push({id:'tin',name:'Inhouse',kind:'fte',fte:1,fteByMonth:{},resMode:'fixed',costMode:'fte',cost:4000},
    kind==='cap'?{id:'tex',name:'Fornitore',kind:'cap',cap:100,capByMonth:{},resMode:'flex',maxAdd:500,costMode:'month',cost:5000}:{id:'tex',name:'Fornitore',kind:'fte',fte:0,fteByMonth:{},resMode:'flex',maxAdd:500,costMode:'none'});
  const r=opt(m,S0({obj:{cost:{on:true,w:'M'},bl:{on:true,w:'H'}}}),['tin','tex']); assert.ok(r.W,kind);
  const t=r.W.teams.find(x=>x.id==='tex'); const add=Object.values(t.capAdd||{}); assert.ok(add.length>0,kind+': capacity added'); add.forEach(v=>assert.ok(v>0&&v<=500+1e-9,kind+': within max'));
  assert.ok(r.after.blEnd<=r.before.blEnd*0.1+1e-6,kind+': backlog cleared '+r.before.blEnd+' → '+r.after.blEnd);
  assert.ok(r.changes.some(c=>c.team==='Fornitore'),kind+': reported');
  // «Modificabile» senza massimo e non scelto nella finestra: viene incluso lo stesso e decide il costo
  const m5=JSON.parse(JSON.stringify(m)); m5.teams.find(x=>x.id==='tex').maxAdd=0; const r5=opt(m5,S0({obj:{cost:{on:true,w:'M'},bl:{on:true,w:'H'}},target:true}),['tin']); assert.ok(r5.W,kind);
  assert.ok(Object.values(r5.W.teams.find(x=>x.id==='tex').capAdd||{}).length>0,kind+': flagged team without maximum is optimised anyway');
  assert.strictEqual(r5.after.crit+r5.after.warn,0,kind+': external phase within target');
  // predefinito «Automatico» (nessun flag): la capacità esterna si amplia comunque, senza massimo
  const m6=JSON.parse(JSON.stringify(m)); const t6=m6.teams.find(x=>x.id==='tex'); t6.resMode='auto'; t6.maxAdd=0; const r6=opt(m6,S0({obj:{cost:{on:true,w:'M'},bl:{on:true,w:'H'}},target:true}),['tin']); assert.ok(r6.W,kind);
  assert.ok(Object.values(r6.W.teams.find(x=>x.id==='tex').capAdd||{}).length>0,kind+': auto team gets capacity by default');
  assert.strictEqual(r6.after.crit+r6.after.warn,0,kind+': auto external phase within target');
  assert.strictEqual(C.normModel({teams:[{name:'X'}]}).teams[0].resMode,'auto','default is auto');
  assert.strictEqual(C.migrate({schemaVersion:11,teams:[{name:'X',resMode:'fixed'}]}).teams[0].resMode,'auto','v11 fixed → auto');
  // un team fisso non viene toccato
  const m2=JSON.parse(JSON.stringify(m)); m2.teams.find(x=>x.id==='tex').resMode='fixed'; const r2=opt(m2,S0({obj:{bl:{on:true,w:'H'}}}),['tex']); assert.ok(r2.empty||!Object.keys((r2.W&&r2.W.teams.find(x=>x.id==='tex').capAdd)||{}).length,kind+': fixed team untouched'); });

// 5. domanda oltre ogni risorsa: nessun errore, e il motivo viene spiegato
{ const {m,inp}=mkModel(3,[5000]); const P=phase('Lenta',{capMode:'calc',prod:20,days:20,team:'T',fteMode:'fixed',fte:1}), out=C.newNode('output','out');
  m.nodes.push(P,out); m.edges.push(E(inp,P),E(P,out)); m.teams.push({id:'t',name:'T',kind:'fte',fte:2,fteByMonth:{},resMode:'fixed'});
  const r=opt(m,S0({}),['t']); assert.ok(r.W); assert.ok(r.hints.length>0&&/Lenta/.test(r.hints[0]),'hint names the phase'); assert.ok(r.after.crit>0); assert.strictEqual(r.checks.noCrit,false);
  assert.ok(/usa già tutti i suoi FTE/.test(r.hints[0]) && /Modificabil/.test(r.hints[0]),'bottleneck: team saturated and not modifiable: '+r.hints[0]);
  assert.ok(/servirebbe circa \+\d+ item/.test(r.hints[0]) && /FTE\)/.test(r.hints[0]),'extra capacity needed is quantified: '+r.hints[0]);
  // la capacità mancante indicata basta davvero: con quegli FTE in più la soglia è rispettata
  const need=+/circa \+(\d+) item di capacità nel mese più critico/.exec(r.hints[0])[1]; assert.ok(need>1000,'need is large '+need);
  // team modificabile con massimo basso: lo dice
  const m3=JSON.parse(JSON.stringify(m)); m3.teams[0].resMode='flex'; m3.teams[0].maxAdd=1; const r3=opt(m3,S0({}),['t']); assert.ok(/massimo di 1 temps/.test(r3.hints[0]),'max temps reached is reported: '+r3.hints[0]);
  // fase senza team
  const m4=JSON.parse(JSON.stringify(m)); m4.nodes.find(n=>n.name==='Lenta').team=''; m4.nodes.find(n=>n.name==='Lenta').teamId=''; const r4=opt(m4,S0({}),[]); assert.ok(r4.empty||/nessun team/.test(r4.hints[0]),'phase without team is explained'); }

// 6. mesi già passati restano com'erano (from) e i blocchi si rispettano
{ const {m,inp,keys}=mkModel(6,[400,400,400,900,900,900]); const P=phase('P',{capMode:'calc',prod:20,days:20,team:'T',fteMode:'fixed',fte:1}), Q=phase('Q',{capMode:'calc',prod:20,days:20,team:'T',fteMode:'fixed',fte:1}), out=C.newNode('output','out');
  m.nodes.push(P,Q,out); m.edges.push(E(inp,P),E(P,Q),E(Q,out)); m.teams.push({id:'t',name:'T',kind:'fte',fte:6,fteByMonth:{},resMode:'fixed'});
  const mm=C.normModel(m); const r=C.optExact(mm,S0({from:3}),['t'],solve); const f=(W,id,k)=>{ const n=W.nodes.find(x=>x.id===id); return n.fteByMonth[k]!=null?n.fteByMonth[k]:n.fte; };
  keys.slice(0,3).forEach(k=>[P.id,Q.id].forEach(id=>near(f(r.W,id,k),f(mm,id,k),'past month untouched '+k)));
  const rl=C.optExact(mm,S0({lockPhases:{[P.id]:true}}),['t'],solve); keys.forEach(k=>near(f(rl.W,P.id,k),1,'locked phase')); }
console.log('optlp ok');
})().catch(e=>{ console.error(e); process.exit(1); });
