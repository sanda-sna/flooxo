const assert=require('assert');
const C=require('../lib/core-from-html')(require('../lib/paths').html());
const fx=JSON.parse(require('fs').readFileSync(require('../lib/paths').fixtures+'/fixtures.json'));
const J=x=>JSON.stringify(x);
// legacy model: phases linked by name only -> every linked phase gets the team id
let m=C.normModel(JSON.parse(J(fx[1])));
m.nodes.filter(n=>n.type==='phase').forEach(n=>{ const t=C.teamByName(m,n.team); assert.strictEqual(n.teamId,t?t.id:''); });
assert.ok(m.nodes.some(n=>n.teamId));
// rename keeps the link
const ph=m.nodes.find(n=>n.teamId), t=C.teamOf(m,ph);
t.name='Nuovo nome'; assert.strictEqual(C.teamOf(m,ph),t);
C.relinkTeams(m); assert.strictEqual(ph.team,'Nuovo nome');
// two teams with the same name resolve by id
const t2=JSON.parse(J(t)); t2.id='t_dup'; m.teams.push(t2);
const other=m.nodes.find(n=>n.type==='phase'&&!n.teamId); other.teamId='t_dup'; other.team=t2.name; C.relinkTeams(m);
assert.strictEqual(C.teamOf(m,other),t2); assert.strictEqual(C.teamOf(m,ph),t);
// deleting a team clears the id but keeps the name text
m.teams=m.teams.filter(x=>x!==t2&&x!==t); C.relinkTeams(m);
assert.strictEqual(ph.teamId,''); assert.ok(ph.team);
// round trip stays stable
const r=C.normModel(JSON.parse(J(m))); assert.strictEqual(J(C.normModel(JSON.parse(J(r)))),J(r));
console.log('teams ok');
