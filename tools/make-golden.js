// Rigenera fixtures e golden dal MOTORE ORIGINALE della prima bozza (HTML caricato dall'utente).
// Serve solo se si vogliono cambiare i modelli di prova: node tools/make-golden.js "<bozza originale>.html"
const fs=require('fs'), path=require('path');
const core=require('../test/lib/original-engine')(process.argv[2]);
Date.now=()=>1800000000000; let s=42; Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647;};
const ex=core.normModel(JSON.parse(JSON.stringify(core.exampleModel())));
const v=JSON.parse(JSON.stringify(ex)); v.id='mvariant';
const ph=v.nodes.filter(n=>n.type==='phase');
v.teams=[{id:'t1',name:'Retouching',fte:7,kind:'fte',fteByMonth:{'2027-10':8}},{id:'t2',name:'Content',kind:'cap',cap:2600,capByMonth:{'2027-11':3000},split:'prio'}];
ph.find(n=>n.name==='Post-produzione').fteMode='share'; ph.find(n=>n.name==='Post-produzione').share=70;
const qc=ph.find(n=>n.name==='Quality check'); qc.team='Retouching'; qc.fteMode='rest';
ph.find(n=>n.name==='Copy e SEO').capMode='pool';
v.nodes.find(n=>n.type==='router').fillByMonth={'2027-03':80};
v.edges[2].transit=2; v.edges[5].lag=1;
const fx=[ex,core.normModel(v)], dir=path.join(__dirname,'../test/fixtures');
fs.writeFileSync(dir+'/fixtures.json',JSON.stringify(fx,null,1));
const res=fx.map(m=>{const n=core.normModel(JSON.parse(JSON.stringify(m)));const r=core.simulate(n);return {keys:r.keys,months:r.months,diverged:r.diverged};});
fs.writeFileSync(dir+'/golden.json',JSON.stringify(res,(k,x)=>typeof x==='number'&&!isFinite(x)?String(x):(typeof x==='number'?+x.toPrecision(12):x)));
console.log('fixtures e golden riscritti da',process.argv[2]);
