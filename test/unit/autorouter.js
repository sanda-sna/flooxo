const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const J=x=>JSON.stringify(x), near=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-6,(msg||'')+' '+a+' != '+b);
// input 1000/month -> router -> A (cap 300, item 5) / B (cap 400, item 2) / C (cap 9999, item 9)
function build(mode,order){
  const m=C.blankModel('t'); m.start='2027-01'; m.months=3; m.nodes=[]; m.edges=[]; m.teams=[];
  const keys=C.monthKeys(m.start,3);
  const inp=C.newNode('input','in'); keys.forEach(k=>inp.volumes[k]=1000);
  const rt=C.newNode('router','rt'); rt.mode=mode;
  const mk=(name,cap,item)=>{ const p=C.newNode('phase',name); p.capMode='fixed'; p.capFixed=cap; p.buffer=0; p.costMode='item'; p.cost=item; return p; };
  const A=mk('A',300,5), B=mk('B',400,2), Cc=mk('C',9999,9), out=C.newNode('output','out');
  m.nodes.push(inp,rt,A,B,Cc,out);
  const E=(f,t,prio)=>({id:C.uid('e'),from:f.id,to:t.id,pct:100,lag:0,pctByMonth:{},prio});
  m.edges.push(E(inp,rt,0)); const ids=[A,B,Cc]; (order||[0,1,2]).forEach((ix,p)=>m.edges.push(E(rt,ids[ix],p)));
  [A,B,Cc].forEach(p=>m.edges.push(E(p,out,0)));
  return {m:C.normModel(m),A,B,Cc,rt,keys};
}
function run(mode,order){ const {m,A,B,Cc,keys}=build(mode,order); const R=C.simulate(m); const c=C.computeCosts(m,R); return {R,c,x:id=>R.months[0].nodes[id], A,B,Cc,m}; }
// priority order A,B,C: A fills 300, B 400, C gets the rest 300 -> cost 1500+800+2700
let r=run('prio'); near(r.x(r.A.id).proc,300); near(r.x(r.B.id).proc,400); near(r.x(r.Cc.id).proc,300); near(r.c.months[0].total,300*5+400*2+300*9,'prio cost');
// same edges in a bad priority order (C first) -> expensive; auto must give the cheapest order B,A,C regardless
r=run('prio',[2,1,0]); const bad=r.c.months[0].total;
r=run('auto',[2,1,0]); const good=r.c.months[0].total;
near(r.x(r.B.id).proc,400); near(r.x(r.A.id).proc,300); near(r.x(r.Cc.id).proc,300); near(good,400*2+300*5+300*9,'auto cost');
assert.ok(good<bad,'auto cheaper than bad priority: '+good+' < '+bad);
// auto equals the cheapest of all 6 priority orders
let best=Infinity; [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]].forEach(o=>{ best=Math.min(best,run('prio',o).c.months[0].total); }); near(good,best,'auto = best priority order');
// order is exposed to the UI
const rt=r.m.nodes.find(n=>n.type==='router'); assert.strictEqual(r.R.months[0].nodes[rt.id].order.length,3);
// no item costs anywhere -> auto behaves exactly like priority
const a=build('auto'), p=build('prio'); [a.m,p.m].forEach(m=>m.nodes.forEach(n=>{ if(n.type==='phase') n.costMode='none'; }));
assert.strictEqual(J(C.simulate(a.m).months.map(x=>Object.values(x.nodes).map(n=>n.proc))),J(C.simulate(p.m).months.map(x=>Object.values(x.nodes).map(n=>n.proc))));
// the mode survives normalisation; unknown values fall back to priority
const q=build('auto').m; assert.strictEqual(C.normModel(JSON.parse(J(q))).nodes.find(n=>n.type==='router').mode,'auto'); q.nodes.find(n=>n.type==='router').mode='x'; assert.strictEqual(C.normModel(JSON.parse(J(q))).nodes.find(n=>n.type==='router').mode,'prio');
console.log('autorouter ok');
// FTE cost counts: internal A = 1 FTE at 4000/month, capacity 400/month -> 10 per item; external B = item 6 -> B first, even if edges say A first
{ const m=C.blankModel('f'); m.start='2027-01'; m.months=2; m.nodes=[]; m.edges=[]; m.teams=[]; const keys=C.monthKeys(m.start,2);
  const inp=C.newNode('input','in'); keys.forEach(k=>inp.volumes[k]=500); const rt=C.newNode('router','rt'); rt.mode='auto';
  const A=C.newNode('phase','A'); A.capMode='calc'; A.prod=20; A.fte=1; A.days=20; A.absent=0; A.buffer=0; A.costMode='fte'; A.cost=4000;
  const B=C.newNode('phase','B'); B.capMode='fixed'; B.capFixed=300; B.buffer=0; B.costMode='item'; B.cost=6; const out=C.newNode('output','o');
  m.nodes.push(inp,rt,A,B,out); const E=(f,t,p)=>({id:C.uid('e'),from:f.id,to:t.id,pct:100,lag:0,pctByMonth:{},prio:p});
  m.edges.push(E(inp,rt,0),E(rt,A,0),E(rt,B,1),E(A,out,0),E(B,out,0));
  const nm=C.normModel(m); const R=C.simulate(nm); const a=R.months[0].nodes[A.id], b=R.months[0].nodes[B.id];
  near(a.cap,400,'cap A'); near(b.proc,300,'B first (6 < 10 per item)'); near(a.proc,200,'A gets the rest');
  nm.nodes.find(n=>n.type==='router').mode='prio'; const R2=C.simulate(nm); near(R2.months[0].nodes[A.id].proc,400,'priority keeps A first'); }
console.log('autorouter fte ok');
// router exposes the per-item cost of each destination (used by the strategy warning)
{ const {m,A,B,Cc}=build('auto',[2,1,0]); const R=C.simulate(m); const rt=m.nodes.find(n=>n.type==='router'); const u=R.months[0].ucost[rt.id]; const eA=m.edges.find(e=>e.from===rt.id&&e.to===A.id);
  near(u[eA.id],5,'ucost A'); }
console.log('ucost ok');
