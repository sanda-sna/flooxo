// Il motore, caricato dal file generato, deve dare gli stessi risultati mese per mese del motore originale
// (golden.json è stato prodotto dal motore della prima bozza: vedi tools/make-golden.js).
const fs=require('fs'), {html,fixtures}=require('../lib/paths');
const core=require('../lib/core-from-html')(html());
const fx=JSON.parse(fs.readFileSync(fixtures+'/fixtures.json','utf8'));
const res=fx.map(m=>{const n=core.normModel(JSON.parse(JSON.stringify(m)));const r=core.simulate(n);return {keys:r.keys,months:r.months,diverged:r.diverged};});
const out=JSON.stringify(res,(k,v)=>typeof v==='number'&&!isFinite(v)?String(v):(typeof v==='number'?+v.toPrecision(12):v));
const g=fs.readFileSync(fixtures+'/golden.json','utf8');
console.log(g===out?'GOLDEN OK':'GOLDEN MISMATCH'); if(g!==out) process.exit(1);
