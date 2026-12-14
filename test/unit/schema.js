const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x);
// 1. v1 model (no schemaVersion) migrates to current
const v1=JSON.parse(J(fx[0])); delete v1.schemaVersion;
const n1=C.normModel(v1); assert.strictEqual(n1.schemaVersion,C.SCHEMA_VERSION);
assert.ok(!('schemaVersion' in v1),'input not mutated');
// 2. idempotent
assert.strictEqual(J(C.normModel(JSON.parse(J(n1)))),J(n1));
// 3. unknown fields preserved at every level
const x=JSON.parse(J(fx[1])); x.futureField={a:1}; x.nodes[0].tags=['x']; x.edges[0].cost=3; x.teams[0].skills=['a'];
const nx=C.normModel(x);
assert.deepStrictEqual(nx.futureField,{a:1}); assert.deepStrictEqual(nx.nodes[0].tags,['x']); assert.strictEqual(nx.edges[0].cost,3); assert.deepStrictEqual(nx.teams[0].skills,['a']);
// 4. unknown node types and their links kept aside, simulation unaffected, round-trip stable
const y=JSON.parse(J(fx[0])); y.nodes.push({id:'nfut',type:'storage',name:'Magazzino',x:0,y:0}); y.edges.push({id:'efut',from:y.nodes[0].id,to:'nfut',pct:10});
const ny=C.normModel(y);
assert.strictEqual(ny.unsupported.nodes[0].id,'nfut'); assert.strictEqual(ny.unsupported.edges[0].id,'efut');
assert.strictEqual(ny.nodes.length,fx[0].nodes.length);
assert.strictEqual(J(C.normModel(JSON.parse(J(ny)))),J(ny));
// 5. newer schema detected and kept
const z=JSON.parse(J(fx[0])); z.schemaVersion=C.SCHEMA_VERSION+3;
const nz=C.normModel(z); assert.strictEqual(nz.schemaVersion,C.SCHEMA_VERSION+3); assert.ok(C.isNewerSchema(nz));
// 6. new models carry version
assert.strictEqual(C.blankModel('a').schemaVersion,C.SCHEMA_VERSION);
console.log('SCHEMA TESTS OK');
