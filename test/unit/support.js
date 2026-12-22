const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const J=x=>JSON.stringify(x), near=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-6,(msg||'')+' '+a+' != '+b);
// Operators in two phases (in-house + temps behind a router) and support figures: TL on operators, Manager on TLs
function build(){
  const m=C.blankModel('t'); m.start='2027-01'; m.months=6; m.nodes=[]; m.edges=[]; m.teams=[]; m.threshold=5; m.absent=0;
  const keys=C.monthKeys(m.start,6);
  const inp=C.newNode('input','in'); keys.forEach((k,i)=>inp.volumes[k]=i<2?600:1400);
  const rt=C.newNode('router','rt');
  const mk=(name,team,fte)=>{ const p=C.newNode('phase',name); p.team=team; p.prod=20; p.fte=fte; p.days=20; return p; };
  const A=mk('POST Inhouse','Inhouse',2), B=mk('POST Temps','Temps',0), out=C.newNode('output','out');
  m.nodes.push(inp,rt,A,B,out);
  const E=(f,t,p)=>({id:C.uid('e'),from:f.id,to:t.id,pct:100,lag:0,pctByMonth:{},prio:p});
  m.edges.push(E(inp,rt,0),E(rt,A,0),E(rt,B,1),E(A,out,0),E(B,out,0));
  m.teams.push({id:'tin',name:'Inhouse',kind:'fte',fte:2,resMode:'fixed',costMode:'fte',cost:4000},{id:'tte',name:'Temps',kind:'fte',fte:0,resMode:'flex',maxAdd:6,costMode:'fte',cost:3000},
    {id:'tl',name:'TL',kind:'support',supportOf:['tin','tte'],ratio:2,costMode:'fte',cost:5000},{id:'mg',name:'Manager',kind:'support',supportOf:['tl'],ratio:3,costMode:'fte',cost:7000});
  return C.normModel(m);
}
const team=(m,id)=>m.teams.find(t=>t.id===id), K='2027-01', K2='2027-03';
let m=build(), tl=team(m,'tl'), op=team(m,'tin');
// ratio, rounding, minimum
op.fte=45; tl.ratio=15; near(C.supportFte(m,tl,K),3); op.fte=46; near(C.supportFte(m,tl,K),4);
tl.round='near'; near(C.supportFte(m,tl,K),3); op.fte=52.5; near(C.supportFte(m,tl,K),4); tl.round='exact'; near(C.supportFte(m,tl,K),3.5);
tl.round='up'; op.fte=0; near(C.supportFte(m,tl,K),0); tl.minFte=1; near(C.supportFte(m,tl,K),1); tl.minFte=0;
// follows the months and counts temps at head count, not at their learning-curve productivity
op.fte=30; op.fteByMonth={[K2]:60}; near(C.supportFte(m,tl,K),2); near(C.supportFte(m,tl,K2),4);
team(m,'tte').hires={[K2]:3}; near(C.supportRefFte(m,tl,K2),63); near(C.supportFte(m,tl,K2),5);
// chain: 1 manager every 3 TL
near(C.supportFte(m,team(m,'mg'),K2),2);
// cycle: finite result, detected
tl.supportOf=['tin','mg']; assert.ok(isFinite(C.supportFte(m,tl,K))); assert.ok(C.supportDependsOn(m,tl,'tl')); tl.supportOf=['tin','tte']; assert.ok(!C.supportDependsOn(m,tl,'tl'));
// starting ratio reproduces today's people
[[45,3],[19,3],[10,7],[11,1],[8,8],[3,4]].forEach(([r,p])=>near(Math.ceil(r/C.supportRatioFor(r,p)-1e-9),p,'ratio '+r+'/'+p));
// round trip and cleaning
assert.strictEqual(J(C.normModel(JSON.parse(J(m)))),J(m));
{ const x=JSON.parse(J(m)); Object.assign(x.teams[2],{supportOf:['tin','tin','tl','sparito'],ratio:-4,round:'boh',minFte:'x'}); const t=team(C.normModel(x),'tl');
  assert.deepStrictEqual([...t.supportOf],['tin']); assert.strictEqual(t.ratio,0); assert.strictEqual(t.round,'up'); assert.strictEqual(t.minFte,0); }
// no effect on flows; cost = people × rate
{ const a=build(), b=JSON.parse(J(a)); b.teams=b.teams.filter(t=>t.kind!=='support'); const Ra=C.simulate(a), Rb=C.simulate(b);
  a.nodes.forEach((n,i)=>Ra.months.forEach((r,j)=>assert.strictEqual(J(r.nodes[n.id]),J(Rb.months[j].nodes[b.nodes[i].id]))));
  const ca=C.computeCosts(a,Ra), cb=C.computeCosts(b,Rb); near(ca.months[0].teams.tl,5000); near(ca.months[0].teams.mg,7000); near(ca.total-cb.total,6*12000); }
// a phase wrongly assigned to a support figure keeps its own FTE and does not inherit the cost
{ const a=build(), p=a.nodes.find(n=>n.name==='POST Inhouse'); p.team='TL'; p.teamId='tl'; near(C.resolveFte(a,K)[p.id],2); assert.strictEqual(C.costRule(a,p),null); }
(async()=>{ const SOLVE=await require('../lib/solver')();
  const S=(o)=>({obj:o,noCrit:true,target:false,step:0.5,min:0,max:null,from:0,lockTags:{},lockPhases:{},teams:{}});
  for(const round of ['up','near','exact']) for(const obj of [{cost:{on:true,w:'H'}},{bl:{on:true,w:'H'}}]){
    const b=build(); team(b,'tl').round=round; const r=C.optExact(b,S(obj),['tin','tte'],SOLVE); assert.ok(r.W,'solved');
    assert.ok(Object.keys(team(r.W,'tte').hires).length,'hires');
    const last='2027-06', w=r.W; near(C.supportFte(w,team(w,'tl'),last), round==='exact'?C.teamHead(team(w,'tte'),last)/2+1:round==='up'?Math.ceil((2+C.teamHead(team(w,'tte'),last))/2):Math.floor((2+C.teamHead(team(w,'tte'),last))/2+0.5));
    assert.ok(r.changes.some(c=>c.team==='Figura di supporto'),'support change reported');
    assert.ok(!r.notes.some(n=>/differiscono/.test(n)),round+': solver and simulator agree on the cost');
  }
  // support cost weighs on the choice: with a very expensive TL fewer temps are hired
  const n=c=>{ const b=build(); team(b,'tl').cost=c; team(b,'mg').cost=0; const s=S({cost:{on:true,w:'H'},bl:{on:true,w:'M'}}); s.noCrit=false; return C.teamHead(team(C.optExact(b,s,['tin','tte'],SOLVE).W,'tte'),'2027-06'); };
  const cheap=n(0), dear=n(20000); assert.ok(dear<cheap,'temps: '+cheap+' -> '+dear);
  console.log('support ok');
})().catch(e=>{ console.error(e); process.exit(1); });
