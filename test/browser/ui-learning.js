const assert=require('assert');
const {launch,fileUrl}=require('../lib/browser'), B=require('../lib/browser');
(async()=>{
  const b=await launch(); const p=await (await b.newContext({viewport:{width:1500,height:1100}})).newPage(); const errs=[];
  p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(fileUrl()); await p.waitForTimeout(1500);
  await B.tab(p,'team'); await p.waitForTimeout(200);
  if(!(await p.$('select[data-k$=".resMode"]'))){ await p.click('[data-act="team-add"]'); await p.waitForTimeout(300); }
  const sel=await p.$('select[data-k$=".resMode"]'); await sel.selectOption('flex'); await p.waitForTimeout(300);
  assert.ok(await p.$('input[data-k^="m.learn0"]'),'learning inputs');
  const h=await p.$('input[data-k^="tmh."]'); assert.ok(h,'hires row'); await h.fill('2'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  const txt=await p.innerText('#bottom'); assert.ok(/FTE produttivi/.test(txt),'productive row');
  await p.fill('input[data-k="m.learn0"]','50'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  assert.strictEqual(await p.inputValue('input[data-k="m.learn0"]'),'50');
  await p.reload(); await p.waitForTimeout(1500); await B.tab(p,'team'); await p.waitForTimeout(200);
  assert.strictEqual(await p.inputValue('input[data-k="m.learn0"]'),'50','persisted');
  assert.deepStrictEqual(errs,[]); console.log('ui-learning ok'); await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
