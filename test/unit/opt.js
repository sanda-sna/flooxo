const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x);
function base(){ const m=C.normModel(JSON.parse(J(fx[1])));
  // Retouching team: 3 calc phases, one tagged Temps; costs per FTE on the team
  const ph=n=>m.nodes.find(x=>x.name===n);
  ph('Copy e SEO').capMode='calc'; ph('Copy e SEO').team='Retouching'; ph('Copy e SEO').teamId='t1'; ph('Copy e SEO').fteMode='fixed'; ph('Copy e SEO').fte=3;
  m.teams[0].fte=14; m.teams[0].fteByMonth={};
  ph('Post-produzione').fteMode='fixed'; ph('Post-produzione').fte=6; ph('Quality check').fteMode='fixed'; ph('Quality check').fte=2; ph('Quality check').resTag='Temps';
  ph('Post-produzione').resTag='In-house'; ph('Copy e SEO').fte=4; ph('Post-produzione').fteByMonth={}; ph('Copy e SEO').fteByMonth={}; ph('Quality check').fteByMonth={};
  m.teams[0].costMode='fte'; m.teams[0].cost=3000;
  ph('Quality check').costMode='fte'; ph('Quality check').cost=1500; // temps cheaper
  return C.normModel(m); }
let SOLVE; function run(m,S,teams){ return C.optExact(m,S,teams||[m.teams[0].id],SOLVE,{timeLimit:30}); }
const ids=m=>({post:m.nodes.find(n=>n.name==='Post-produzione').id,qc:m.nodes.find(n=>n.name==='Quality check').id,cp:m.nodes.find(n=>n.name==='Copy e SEO').id});
const fteOf=(W,id,k)=>{const n=W.nodes.find(x=>x.id===id); return n.fteByMonth[k]!=null?n.fteByMonth[k]:n.fte;};
const keys=m=>C.monthKeys(m.start,m.months);
(async()=>{ SOLVE=await require('../lib/solver')();
let m;
// normOpt
const d=C.optDefaults(); assert.strictEqual(J(C.normOpt(d)),J(d)); assert.strictEqual(J(C.normOpt(C.normOpt({obj:{cost:{on:true,w:'H'}},vary:20,budget:5000}))),J(C.normOpt({obj:{cost:{on:true,w:'H'}},vary:20,budget:5000})));
assert.strictEqual(J(C.normOpt({obj:{}}).obj),'{}');
// settings stored in the model, not a content change
m=base(); const dirtyBefore=C.scenarioDirty(m); m.optSettings=C.normOpt({min:3}); assert.strictEqual(C.scenarioDirty(m),dirtyBefore); assert.strictEqual(C.normModel(m).optSettings.min,3); assert.strictEqual(C.normOpt({vary:30}).vary,0,'total FTE of a team never varies');
assert.strictEqual(C.normModel(JSON.parse(J(m))).nodes.find(n=>n.resTag==='Temps').resTag,'Temps');
// 1. default: totals per month unchanged, locked-nothing, not worse
m=base(); const I=ids(m), K=keys(m);
let res=run(m,C.normOpt({}));
const R0=C.simulate(m);
assert.ok(res.after.bl<=res.before.bl+1e-6 || res.after.crit<=res.before.crit,'backlog objective not worse');
K.forEach(k=>{ const t0=[I.post,I.qc,I.cp].reduce((a,id)=>a+fteOf(m,id,k),0), t1=[I.post,I.qc,I.cp].reduce((a,id)=>a+fteOf(res.W,id,k),0); assert.ok(t1<=m.teams[0].fte+0.011,'allocated FTE never above the team total '+k+' '+t1); });
// 2. lock phase and tag
res=run(m,C.normOpt({lockPhases:{[I.post]:true}})); K.forEach(k=>assert.strictEqual(fteOf(res.W,I.post,k),fteOf(m,I.post,k)));
res=run(m,C.normOpt({lockTags:{Temps:true}})); K.forEach(k=>assert.strictEqual(fteOf(res.W,I.qc,k),fteOf(m,I.qc,k)));
res=run(m,C.normOpt({lockTags:{Temps:true,'In-house':true}})); [I.post,I.qc].forEach(id=>K.forEach(k=>assert.strictEqual(fteOf(res.W,id,k),fteOf(m,id,k))));
// 3. min / max / from
res=run(m,C.normOpt({min:2,max:9})); K.forEach(k=>[I.post,I.qc,I.cp].forEach(id=>{ const v=fteOf(res.W,id,k); const v0=fteOf(m,id,k); assert.ok(v>=Math.min(2,v0)-1e-6 && v<=Math.max(9,v0)+1e-6,'bounds '+v); }));
res=run(m,C.normOpt({from:5})); K.slice(0,5).forEach(k=>[I.post,I.qc,I.cp].forEach(id=>assert.strictEqual(fteOf(res.W,id,k),fteOf(m,id,k))));
// 4. cost objective with variable total and backlog constraint
const S4=C.normOpt({obj:{cost:{on:true,w:'H'}},noCrit:true,target:true,vary:30});
res=run(m,S4); assert.ok(res.after.cost<=res.before.cost+1e-6,'cost not higher'); 
K.forEach(k=>{ const t0=[I.post,I.qc,I.cp].reduce((a,id)=>a+fteOf(m,id,k),0), t1=[I.post,I.qc,I.cp].reduce((a,id)=>a+fteOf(res.W,id,k),0); assert.ok(t1<=t0*1.3+0.011 && t1>=t0*0.7-0.011,'vary range'); });
const feasBefore=res.before.crit+res.before.warn===0;
if(feasBefore) assert.strictEqual(res.after.crit+res.after.warn,0,'constraint kept when feasible at start');
console.log('cost',Math.round(res.before.cost),'→',Math.round(res.after.cost),'fte',res.before.fte.toFixed(1),'→',res.after.fte.toFixed(1),'crit/warn before',res.before.crit,res.before.warn,'after',res.after.crit,res.after.warn);
// 5. budget constraint reported
res=run(m,C.normOpt({obj:{bl:{on:true,w:'M'}},budget:1}));
assert.strictEqual(res.checks.budget,false);
// 6. result model stays valid and round-trips
assert.strictEqual(J(C.normModel(JSON.parse(J(res.W)))),J(C.normModel(res.W)));
// 7. no team with >=2 free phases and vary=0 → nothing to do
const one=C.optExact(m,C.normOpt({}),[],SOLVE); assert.ok(one.empty||one.W,'no team selected: nothing crashes');
console.log('OPT TESTS OK');
// 8. feasible start (plenty of FTE): cost minimisation must reduce cost and keep backlog constraints
{ const f=base(); const I2=ids(f); [I2.post,I2.qc,I2.cp].forEach(id=>{ const n=f.nodes.find(x=>x.id===id); n.fte*=6; }); f.teams[0].fte=f.teams[0].fte*6;
  const r=run(f,C.normOpt({obj:{cost:{on:true,w:'H'}},noCrit:true,target:true,vary:50}));
  console.log('feasible start: crit/warn before',r.before.crit,r.before.warn,'cost',Math.round(r.before.cost),'→',Math.round(r.after.cost),'after crit/warn',r.after.crit,r.after.warn);
  if(r.before.crit+r.before.warn===0){ assert.strictEqual(r.after.crit+r.after.warn,0); assert.ok(r.after.cost<r.before.cost); }
  else console.log('(start not feasible even with 6x FTE: other phases limit)'); }
console.log('OPT FEASIBLE CHECK DONE');
{ const f=base(); const r=run(f,C.normOpt({obj:{cost:{on:true,w:'H'}},noCrit:true,target:true,vary:50}));
  assert.ok(r.after.crit<=r.before.crit && r.after.crit+r.after.warn<=r.before.crit+r.before.warn,'violations never increase'); console.log('NO NEW VIOLATIONS OK'); }

})().catch(e=>{ console.error(e); process.exit(1); });
