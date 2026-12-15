const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
// Fixed in-house phase in parallel with an EXTERNAL phase (fixed capacity) of a «Modificabili» team: backlog must be cleared by adding external capacity.
function build(kind){
  const m=C.blankModel('t'); m.start='2027-01'; m.months=6; m.nodes=[]; m.edges=[]; m.teams=[]; m.threshold=5; m.absent=0;
  const keys=C.monthKeys(m.start,6);
  const inp=C.newNode('input','in'); keys.forEach((k,i)=>inp.volumes[k]=i<2?400:1000);
  const rt=C.newNode('router','rt'); rt.mode='prio';
  const A=C.newNode('phase','Interna'); A.capMode='calc'; A.team='Inhouse'; A.prod=20; A.fte=1; A.days=20; A.fteMode='fixed'; A.buffer=0;
  const B=C.newNode('phase','Esterna'); B.team='Fornitore'; B.buffer=0;
  if(kind==='cap'){ B.capMode='pool'; } else { B.capMode='fixed'; B.capFixed=100; }
  const out=C.newNode('output','out'); m.nodes.push(inp,rt,A,B,out);
  const E=(f,t,p)=>({id:C.uid('e'),from:f.id,to:t.id,pct:100,lag:0,pctByMonth:{},prio:p});
  m.edges.push(E(inp,rt,0),E(rt,A,0),E(rt,B,1),E(A,out,0),E(B,out,0));
  m.teams.push({id:'tin',name:'Inhouse',kind:'fte',fte:1,fteByMonth:{},resMode:'fixed',costMode:'fte',cost:4000},
    kind==='cap' ? {id:'tex',name:'Fornitore',kind:'cap',cap:100,capByMonth:{},resMode:'flex',maxAdd:500,costMode:'month',cost:5000}
                 : {id:'tex',name:'Fornitore',kind:'fte',fte:0,fteByMonth:{},resMode:'flex',maxAdd:500,costMode:'none'});
  return C.normModel(m);
}
['cap','fixed'].forEach(kind=>{
  const m=build(kind), S={obj:{cost:{on:true,w:'M'},bl:{on:true,w:'H'}},noCrit:true,target:false,budget:null,vary:0,step:0.5,min:0,max:null,from:0,lockTags:{},lockPhases:{},teams:{}};
  const run=C.optStart(m,S,['tin','tex']); assert.ok(run.moves>0,kind+': capacity moves exist');
  while(!run.step(200)){} const res=run.finish(), t=res.W.teams.find(x=>x.id==='tex');
  const add=Object.values(t.capAdd||{}); assert.ok(add.length>0,kind+': capacity added');
  add.forEach(v=>assert.ok(v>0&&v<=500,kind+': within max '+v));
  assert.ok(res.after.blEnd<res.before.blEnd*0.5,kind+': backlog drops '+res.before.blEnd+' -> '+res.after.blEnd);
  assert.ok(res.changes.some(c=>c.team==='Fornitore'),kind+': reported');
  assert.ok(!('_unit' in t),kind+': no leftovers');
  // original model untouched, in-house untouched
  assert.ok(!m.teams.find(x=>x.id==='tex').capAdd||!Object.keys(m.teams.find(x=>x.id==='tex').capAdd).length);
  // survives save/load
  const back=C.normModel(JSON.parse(JSON.stringify(res.W))); assert.deepStrictEqual(JSON.stringify(back.teams.find(x=>x.id==='tex').capAdd),JSON.stringify(t.capAdd));
  if(kind==='cap'){ const c0=C.computeCosts(m,C.simulate(m)).total, c1=res.after.cost; assert.ok(c1>c0,'month fee grows with capacity: '+c0+' -> '+c1); }
});
// a fixed team gets nothing
const m2=build('fixed'); m2.teams.find(x=>x.id==='tex').resMode='fixed';
const run2=C.optStart(m2,{obj:{bl:{on:true,w:'H'}},noCrit:true,target:false,budget:null,vary:0,step:0.5,min:0,max:null,from:0,lockTags:{},lockPhases:{},teams:{}},['tex']); assert.ok(!run2.moves,'fixed team: nothing to do');
console.log('opt-capadd ok');
