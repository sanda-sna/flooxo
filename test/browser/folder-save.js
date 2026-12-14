// Test del salvataggio in cartella: pagina servita da http://localhost, cartella reale = OPFS del browser
const {launch,htmlPath,fileUrl,shot}=require('../lib/browser'), B=require('../lib/browser');
const http=require('http'), fs=require('fs');
const file=htmlPath();
const srv=http.createServer((q,r)=>{ r.setHeader('content-type','text/html'); r.end(fs.readFileSync(file)); }).listen(0);
(async()=>{
  const port=srv.address().port, url='http://localhost:'+port+'/';
  const b=await launch();
  const ctx=await b.newContext({viewport:{width:1500,height:1000}}); const p=await ctx.newPage(); const errs=[], log=[];
  p.on('pageerror',e=>errs.push('pageerror: '+e.message)); p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|Failed to load/.test(m.text()))errs.push(m.text())});
  await p.addInitScript(()=>{ window.showDirectoryPicker=async()=>{ const root=await navigator.storage.getDirectory(); return root.getDirectoryHandle('scenari-test',{create:true}); }; });
  const ls=()=>p.evaluate(async()=>{ const root=await navigator.storage.getDirectory(); const d=await root.getDirectoryHandle('scenari-test',{create:true}); const out={}; for await (const e of d.values()){ if(e.kind==='file'){ out[e.name]=(await (await e.getFile()).text()).length; } else { const sub=[]; for await (const x of e.values()) sub.push(x.name); out[e.name+'/']=sub; } } return out; });
  const btn=()=>p.evaluate(()=>document.querySelector('#fsBtn').innerText);
  const status=()=>p.evaluate(()=>document.querySelector('#saveStatus').innerText);
  await p.goto(url); await p.waitForTimeout(1500);
  log.push('1 button initially: '+await btn()+' | status: '+await status());
  // connect (empty folder → saves current scenarios)
  await p.click('#fsBtn'); await p.waitForTimeout(300);
  await p.click('[data-act="fs-pick"]'); await p.waitForTimeout(1500);
  log.push('2 after connect: '+await btn()+' | files '+JSON.stringify(await ls())+' | status: '+await status());
  // edit → autosave
  await B.main(p,'res'); await p.click('td[data-act="sel-node"][title="Intake e briefing"]'); await p.waitForTimeout(200);
  await p.fill('#inspector input[data-k$=".prod"]','77'); await p.keyboard.press('Tab'); await p.waitForTimeout(2500);
  const f1=await ls(); log.push('3 after edit: '+JSON.stringify(f1));
  // save as new scenario → second file
  await p.click('[data-act="sc-saveas"]'); await p.waitForTimeout(200); await p.fill('#scName','Variante A'); await p.click('[data-act="sc-saveas-ok"]'); await p.waitForTimeout(2500);
  log.push('4 after save-as: '+JSON.stringify(await ls()));
  // rename scenario via list → old file to _cestino
  await p.click('[data-act="sc-list"]'); await p.waitForTimeout(300);
  await p.fill('.sctab tbody tr:nth-child(2) input[data-k$=".name"]','Variante B'); await p.waitForTimeout(300);  await p.waitForTimeout(2500);
  log.push('5 after rename: '+JSON.stringify(await ls()));
  // delete scenario → file to _cestino
  await p.click('[data-act="sc-list"]'); await p.waitForTimeout(300);
  await p.click('.sctab tbody tr:nth-child(2) [data-act="sc-del"]'); await p.waitForTimeout(300);  await p.waitForTimeout(2500);
  log.push('6 after delete: '+JSON.stringify(await ls()));
  // reload: handle restored from IndexedDB, state equal → no modal
  await p.reload(); await p.waitForTimeout(2500);
  log.push('7 after reload: '+await btn()+' | modal: '+await p.evaluate(()=>document.querySelector('#modalRoot').innerText.slice(0,60)));
  // simulate a different browser profile: clear localStorage draft and keep folder → should offer/auto load
  await p.evaluate(()=>{ localStorage.clear(); });
  await p.reload(); await p.waitForTimeout(2500);
  log.push('8 after clearing browser draft (fresh example vs folder): modal: '+JSON.stringify(await p.evaluate(()=>document.querySelector('#modalRoot').innerText.slice(0,120)))+' | options: '+await p.evaluate(()=>[...document.querySelectorAll('#modelSel option')].map(o=>o.textContent).join(' / ')));
  const bar=await p.evaluate(()=>document.querySelector('#scBar').innerText.replace(/\n/g,' | ')); log.push('   scenario bar after load: '+bar);
  // folder holds a modified file from outside → modal with 3 choices
  await p.evaluate(async()=>{ const root=await navigator.storage.getDirectory(); const d=await root.getDirectoryHandle('scenari-test'); for await (const e of d.values()){ if(e.kind==='file'){ const t=await (await e.getFile()).text(); const j=JSON.parse(t); j.models[0].name=j.models[0].name+' EXT'; j.models[0].months=6; const w=await e.createWritable(); await w.write(JSON.stringify(j)); await w.close(); break; } } });
  await p.evaluate(()=>{ document.querySelector('[data-act="folder"]').click(); }); await p.waitForTimeout(300);
  await p.click('[data-act="fs-load"]'); await p.waitForTimeout(1200);
  log.push('9 reload from folder: '+await p.evaluate(()=>[...document.querySelectorAll('#modelSel option')].map(o=>o.textContent).join(' / ')));
  await p.screenshot({path:shot('fs-final.png'),clip:{x:0,y:0,width:1500,height:140}});
  console.log(JSON.stringify({errs,log},null,1));
  await b.close(); srv.close();
})();
