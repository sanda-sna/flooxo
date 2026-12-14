const assert=require('assert'), fs=require('fs');
const B=require('../lib/browser'), {launch,fileUrl,htmlPath}=B;
const core=require('../lib/core-from-html')(htmlPath());
(async()=>{
  // model: internal shooting costs 9000/FTE (about 100 per item), external costs 1 per item -> the internal one makes no sense
  const m=core.normModel(core.exampleModel()); const phs=m.nodes.filter(n=>n.type==='phase');
  const i=phs.find(n=>n.name==='Shooting interno'), e=phs.find(n=>n.name==='Shooting esterno');
  i.costMode='fte'; i.cost=9000; e.costMode='item'; e.cost=1;
  const b=await B.launch(); const p=await (await b.newContext({viewport:{width:1500,height:1100}})).newPage(); const errs=[];
  p.on('pageerror',x=>errs.push(x.stack.split('\n').slice(0,4).join(' / '))); p.on('console',x=>{if(x.type()==='error')errs.push(x.text())});
  await p.addInitScript(([d,id])=>{ localStorage.setItem('flussi-produzione-bozza-v1',JSON.stringify({ts:Date.now()+1e9,data:{models:[d],activeId:id}})); localStorage.setItem('flussi-produzione-attivo',id); },[m,m.id]);
  await p.goto(fileUrl()); await p.waitForTimeout(1500);
  await B.tab(p,'chk'); await p.waitForTimeout(300); await p.click('#tabs [data-tab="chk"]'); await p.waitForTimeout(300);
  const txt=await p.innerText('#bottom'); assert.ok(/più cara dell.esterna/.test(txt),'strategy warning: '+txt.slice(0,400));
  assert.deepStrictEqual(errs,[]); console.log('ui-strategy ok'); await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
