const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const J=x=>JSON.stringify(x), near=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-6,(msg||'')+' '+a+' != '+b);
// The case: fixed in-house people in one phase, a parallel phase staffed with temps. A router sends work to in-house first,
// the rest goes to the temps phase, which has no temps yet. Backlog grows -> the optimiser must hire temps, not leave the backlog.
function build(){
  const m=C.blankModel('t'); m.start='2027-01'; m.months=6; m.nodes=[]; m.edges=[]; m.teams=[]; m.threshold=5; m.absent=0;
  const keys=C.monthKeys(m.start,6);
  const inp=C.newNode('input','in'); keys.forEach((k,i)=>inp.volumes[k]=i<2?600:1400);
  const rt=C.newNode('router','rt'); rt.mode='auto';
  const mk=(name,team,fte,mode)=>{ const p=C.newNode('phase',name); p.capMode='calc'; p.team=team; p.prod=20; p.fte=fte; p.days=20; p.fteMode=mode; p.buffer=0; return p; };
  const A=mk('POST Inhouse','Inhouse',2,'fixed'), B=mk('POST Temps','Temps',0,'fixed'), out=C.newNode('output','out');
  m.nodes.push(inp,rt,A,B,out);
  const E=(f,t,p)=>({id:C.uid('e'),from:f.id,to:t.id,pct:100,lag:0,pctByMonth:{},prio:p});
  m.edges.push(E(inp,rt,0),E(rt,A,0),E(rt,B,1),E(A,out,0),E(B,out,0));
  m.teams.push({id:'tin',name:'Inhouse',kind:'fte',fte:2,fteByMonth:{},resMode:'fixed',costMode:'fte',cost:4000},{id:'tte',name:'Temps',kind:'fte',fte:0,fteByMonth:{},resMode:'flex',maxAdd:6,costMode:'fte',cost:3000});
  return C.normModel(m);
}
(async()=>{ const SOLVE=await require('../lib/solver')();
const m=build(); const R0=C.simulate(m); const bl0=R0.months[5].nodes[m.nodes.find(n=>n.name==='POST Temps').id].bEnd+R0.months[5].nodes[m.nodes.find(n=>n.name==='POST Inhouse').id].bEnd;
assert.ok(bl0>1000,'backlog grows without temps: '+bl0);
const S={obj:{cost:{on:true,w:'M'},bl:{on:true,w:'H'}},noCrit:true,target:false,budget:null,vary:0,step:0.5,min:0,max:null,from:0,lockTags:{},lockPhases:{},teams:{}};
const res=C.optExact(m,S,['tin','tte'],SOLVE); assert.ok(res.W,'solved');
const W=res.W, tt=W.teams.find(t=>t.id==='tte'); const cum=Object.values(tt.hires).reduce((a,b)=>a+b,0);
assert.ok(cum>0 && cum<=6,'temps hired: '+cum); Object.values(tt.hires).forEach(v=>assert.ok(Number.isInteger(v)&&v>0));
assert.ok(res.after.blEnd<res.before.blEnd*0.5,'backlog drops: '+res.before.blEnd+' -> '+res.after.blEnd);
assert.ok(res.after.crit<res.before.crit,'critical months drop');
assert.ok(res.changes.some(c=>c.team==='Temps'),'reported');
// the in-house team (fixed) is never touched
const ti=W.teams.find(t=>t.id==='tin'); near(ti.fte,2); assert.ok(!ti.hires||!Object.keys(ti.hires).length);
// hires follow the learning curve: the first hire month is not at full productivity
const first=Object.keys(tt.hires).sort()[0]; near(C.teamTotal(tt,first,W), C.hiresProd(W,tt,first)); assert.ok(C.teamHead(tt,first)>C.teamTotal(tt,first,W)-1e-9);
// max respected; with maxAdd 1 at most 1 temp
const m1=build(); m1.teams.find(t=>t.id==='tte').maxAdd=1; const w1=C.optExact(m1,S,['tin','tte'],SOLVE).W; assert.ok(Object.values(w1.teams.find(t=>t.id==='tte').hires).reduce((a,b)=>a+b,0)<=1);
// a fixed team is never hired into, even if it is selected
const m2=build(); m2.teams.find(t=>t.id==='tte').resMode='fixed'; const r2=C.optExact(m2,S,['tin','tte'],SOLVE); assert.ok(!Object.keys((r2.W.teams.find(t=>t.id==='tte').hires)||{}).length,'no hires for fixed teams');
console.log('opt-hires ok');
// fixed split (no router): backlog stays in the in-house phase, and the optimiser explains why
{ const m=build(); const ed=m.edges; const rtn=m.nodes.find(n=>n.type==='router'); const inp=m.nodes.find(n=>n.type==='input'); const A=m.nodes.find(n=>n.name==='POST Inhouse'), B=m.nodes.find(n=>n.name==='POST Temps');
  m.nodes=m.nodes.filter(n=>n!==rtn); m.edges=ed.filter(e=>e.from!==rtn.id&&e.to!==rtn.id);
  const E=(f,t,p,pct)=>({id:C.uid('e'),from:f.id,to:t.id,pct,lag:0,pctByMonth:{},prio:p}); m.edges.push(E(inp,A,0,70),E(inp,B,1,30));
  const res=C.optExact(C.normModel(m),S,['tin','tte'],SOLVE);
  assert.ok(res.hints.some(h=>/smistamento/.test(h)),'hint explains the fixed split'); }
console.log('opt-hires hints ok');

})().catch(e=>{ console.error(e); process.exit(1); });
