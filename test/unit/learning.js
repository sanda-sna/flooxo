const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x), near=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-9,(msg||'')+' '+a+' != '+b);
let m=C.normModel(JSON.parse(J(fx[1])));
const t=m.teams.find(x=>x.kind!=='cap'); const keys=C.monthKeys(m.start,m.months);
near(C.learnAt(m,0),0.65); near(C.learnAt(m,1),0.75); near(C.learnAt(m,2),1); near(C.learnAt(m,9),1);
// fixed team: hires are ignored
t.resMode='fixed'; t.hires={[keys[1]]:2}; t.fte=5; t.fteByMonth={}; let r=C.normModel(JSON.parse(J(m))); let tt=r.teams.find(x=>x.id===t.id);
near(C.teamTotal(tt,keys[3],r),5); near(C.teamHead(tt,keys[3]),5);
// flex team: 2 temps enter in month 2, 1 in month 4
t.resMode='flex'; t.maxAdd=5; t.hires={[keys[1]]:2,[keys[3]]:1};
r=C.normModel(JSON.parse(J(m))); tt=r.teams.find(x=>x.id===t.id);
near(C.teamTotal(tt,keys[0],r),5);                       // before hiring
near(C.teamTotal(tt,keys[1],r),5+2*0.65,'m2');            // entry month 65%
near(C.teamTotal(tt,keys[2],r),5+2*0.75,'m3');            // second month 75%
near(C.teamTotal(tt,keys[3],r),5+2*1+1*0.65,'m4');        // 100% from the third month; new one at 65%
near(C.teamTotal(tt,keys[5],r),5+2+1,'m6');
near(C.teamHead(tt,keys[1]),7); near(C.teamHead(tt,keys[3]),8);
// the productive FTE reaches the phases that take "the rest" of the team
r.nodes.forEach(n=>{ if(n.type==='phase'&&C.teamOf(r,n)===tt) n.fteMode='rest'; });
const rf=C.resolveFte(r,keys[1]); const alloc=C.teamAlloc(r,tt,keys[1],rf); near(alloc,5+2*0.65,'alloc');
// cost: pays full headcount even while the new people are not yet fully productive
tt.costMode='fte'; tt.cost=1000;
const res=C.simulate(r), c=C.computeCosts(r,res);
const loss=(2-2*0.65)*1000; // month 2 productive loss
// team row pays only the unallocated part + learning loss; phases pay what they use
const mo=c.months[1]; let phases=0; r.nodes.forEach(n=>{ if(n.type==='phase'&&C.teamOf(r,n)===tt) phases+=mo.nodes[n.id]; });
near(mo.teams[tt.id]+phases, 1000*7, 'headcount cost in month 2');
// no hires -> identical results to before
const base=C.normModel(JSON.parse(J(fx[1]))); const b2=JSON.parse(J(base)); b2.teams.forEach(x=>{ x.resMode='flex'; x.maxAdd=3; });
assert.strictEqual(J(C.simulate(C.normModel(b2)).months.map(x=>x.nodes)),J(C.simulate(base).months.map(x=>x.nodes)));
// learning curve is stored and validated
const L=JSON.parse(J(m)); L.learning=[0.5,0.8,1]; assert.strictEqual(J(C.normModel(L).learning),J([0.5,0.8,1])); L.learning=['x',1]; assert.strictEqual(J(C.normModel(L).learning),J([0.65,0.75,1]));
console.log('learning ok');
