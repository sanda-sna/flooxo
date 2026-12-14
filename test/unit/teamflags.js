const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x);
let m=C.normModel(JSON.parse(J(fx[1])));
m.teams.forEach(t=>{ assert.strictEqual(t.resMode,'fixed'); assert.strictEqual(t.maxAdd,0); });
m.teams[0].resMode='flex'; m.teams[0].maxAdd=3.7; m.teams[1].resMode='boh'; m.teams[1].maxAdd=-2;
let r=C.normModel(JSON.parse(J(m)));
assert.strictEqual(r.teams[0].resMode,'flex'); assert.strictEqual(r.teams[0].maxAdd,4);
assert.strictEqual(r.teams[1].resMode,'fixed'); assert.strictEqual(r.teams[1].maxAdd,0);
// v7 files with the removed type catalogue open cleanly and drop it
const o=JSON.parse(J(m)); o.schemaVersion=7; o.nodeTypes=[{id:'x'}]; o.nodes.forEach(n=>n.typeId='t-x');
const u=C.normModel(o); assert.ok(!('nodeTypes' in u)); assert.ok(u.nodes.every(n=>!('typeId' in n)));
// flag does not change results while nothing optimises
const a=C.simulate(C.normModel(JSON.parse(J(fx[1])))), b=C.simulate(r); assert.strictEqual(J(a.months.map(x=>x.nodes)),J(b.months.map(x=>x.nodes)));
console.log('teamflags ok');
