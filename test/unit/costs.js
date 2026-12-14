const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x), near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
// no costs → total 0, any=false
let m=C.normModel(JSON.parse(J(fx[1]))); let R=C.simulate(m); let c=C.computeCosts(m,R);
assert.strictEqual(c.any,false); assert.strictEqual(c.total,0);
assert.strictEqual(m.currency,'€'); assert.strictEqual(m.schemaVersion,C.SCHEMA_VERSION);
// own cost per FTE, per item, fixed
const ph=n=>m.nodes.find(x=>x.name===n);
ph('Intake e briefing').costMode='fte'; ph('Intake e briefing').cost=3000; ph('Intake e briefing').costByMonth={'2027-02':3500};
ph('Shooting esterno').costMode='item'; ph('Shooting esterno').cost=12;
ph('Pubblicazione').costMode='month'; ph('Pubblicazione').cost=500;
// team cost per FTE inherited by Retouching phases (Post-produzione share, Quality check rest)
m.teams[0].costMode='fte'; m.teams[0].cost=2800;
m.teams[1].costMode='month'; m.teams[1].cost=1000; // cap team fixed fee
m=C.normModel(JSON.parse(J(m))); R=C.simulate(m); c=C.computeCosts(m,R);
assert.ok(c.any);
const k0=R.keys[0], k1=R.keys[1], x=(i,n)=>R.months[i].nodes[ph(n).id];
near(c.months[0].nodes[ph('Intake e briefing').id], 3000*x(0,'Intake e briefing').fte);
near(c.months[1].nodes[ph('Intake e briefing').id], 3500*x(1,'Intake e briefing').fte);
near(c.months[0].nodes[ph('Shooting esterno').id], 12*x(0,'Shooting esterno').proc);
near(c.months[3].nodes[ph('Pubblicazione').id], 500);
near(c.months[0].nodes[ph('Post-produzione').id], 2800*x(0,'Post-produzione').fte);
near(c.months[0].nodes[ph('Quality check').id], 2800*x(0,'Quality check').fte);
near(c.months[0].teams[m.teams[1].id], 1000);
// totals add up
let sum=0; c.months.forEach(mo=>{ let s=0; Object.values(mo.nodes).forEach(v=>s+=v); Object.values(mo.teams).forEach(v=>s+=v); near(s,mo.total); sum+=s; }); near(sum,c.total);
// cost fields survive round trip; simulation unaffected by costs
assert.strictEqual(J(C.normModel(JSON.parse(J(m)))),J(m));
const m0=C.normModel(JSON.parse(J(fx[1]))); assert.strictEqual(J(C.simulate(m0).months.map(r=>r.nodes)), J(C.simulate(JSON.parse(J(m))).months.map(r=>{const o={};for(const id in r.nodes){const y=Object.assign({},r.nodes[id]);o[id]=y;}return o;})));
// migration from v2 adds currency
const v2=JSON.parse(J(fx[0])); v2.schemaVersion=2; delete v2.currency; assert.strictEqual(C.normModel(v2).currency,'€');
console.log('COST TESTS OK', Math.round(c.total));
