const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x);
// v3 data (as in the live DB) migrates to v4 with a saved version equal to current → clean
const v3=JSON.parse(J(fx[1])); v3.schemaVersion=3; v3.currency='€';
const m=C.normModel(v3);
assert.strictEqual(m.schemaVersion,C.SCHEMA_VERSION); assert.ok(m.saved); assert.strictEqual(C.scenarioDirty(m),false);
assert.strictEqual(J(C.normModel(JSON.parse(J(m)))),J(m),'idempotent');
// v1 data too
const v1=JSON.parse(J(fx[0])); delete v1.schemaVersion; assert.strictEqual(C.scenarioDirty(C.normModel(v1)),false);
// moving a node or renaming is not a content change; editing a parameter is
const a=JSON.parse(J(m)); a.nodes[0].x+=50; a.name='Altro'; assert.strictEqual(C.scenarioDirty(a),false);
const b=JSON.parse(J(m)); b.nodes.find(n=>n.type==='phase').prod=999; assert.strictEqual(C.scenarioDirty(b),true);
// revert brings back the saved content, keeps id/name/saved
const r=C.revertedCopy(b); assert.strictEqual(C.scenarioDirty(r),false); assert.strictEqual(r.id,b.id);
assert.strictEqual(r.nodes.find(n=>n.type==='phase').prod, m.nodes.find(n=>n.type==='phase').prod);
// save makes it clean and the saved version contains the edit
C.markSaved(b,123); assert.strictEqual(C.scenarioDirty(b),false); assert.strictEqual(b.scenario.savedAt,123);
assert.strictEqual(C.normModel(b).saved.nodes.find(n=>n.type==='phase').prod,999);
// simulation ignores the saved snapshot
assert.strictEqual(J(C.simulate(C.normModel(JSON.parse(J(fx[1])))).months), J(C.simulate(m).months));
console.log('SCENARIO TESTS OK');
