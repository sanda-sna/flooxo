const assert=require('assert');
const {launch,fileUrl}=require('../lib/browser');
(async()=>{
  const b=await launch(); const p=await (await b.newContext({viewport:{width:1500,height:1100}})).newPage(); const errs=[];
  p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(fileUrl()); await p.waitForTimeout(1500);
  const rid=await p.evaluate(()=>{ const n=[...document.querySelectorAll('[data-node]')].find(e=>/Smist/i.test(e.innerText)); return n&&n.dataset.node; });
  assert.ok(rid,'router in example');
  await p.click('[data-node="'+rid+'"]'); await p.waitForTimeout(300);
  await p.selectOption('select[data-k$=".mode"]','auto'); await p.waitForTimeout(400);
  assert.ok(/costo/.test(await p.innerText('#inspector')),'auto text');
  await p.reload(); await p.waitForTimeout(1500); await p.click('[data-node="'+rid+'"]'); await p.waitForTimeout(300);
  assert.strictEqual(await p.inputValue('select[data-k$=".mode"]'),'auto','persisted');
  assert.deepStrictEqual(errs,[]); console.log('ui-autorouter ok'); await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
