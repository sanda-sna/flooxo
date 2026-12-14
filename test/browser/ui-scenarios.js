const {launch,htmlPath,fileUrl,shot}=require('../lib/browser'), B=require('../lib/browser');
const file='run';
(async()=>{
  const b=await launch();
  const p=await (await b.newContext({viewport:{width:1500,height:1000}})).newPage(); const errs=[], log=[];
  p.on('pageerror',e=>errs.push('pageerror: '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(fileUrl()); await p.waitForTimeout(2000);
  const bar=()=>p.evaluate(()=>document.querySelector('#scBar').innerText.replace(/\n/g,' | '));
  const opts=()=>p.evaluate(()=>[...document.querySelectorAll('#modelSel option')].map(o=>o.textContent).join(' / '));
  const kpi=()=>p.evaluate(()=>document.querySelector('#kpis').innerText.split('\n').slice(0,6).join(' '));
  log.push('start: '+await bar()+' || '+await opts());
  // edit a parameter
  await B.main(p,'res'); await p.click('td[data-act="sel-node"][title="Intake e briefing"]'); await p.waitForTimeout(200);
  await p.fill('#inspector input[data-k$=".prod"]','60'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  log.push('after edit: '+await bar()+' || '+await opts());
  const kEdited=await kpi();
  // revert
  await p.click('[data-act="sc-revert"]'); await p.waitForTimeout(300);
  log.push('after revert: '+await bar()+' kpi same as start? '+((await kpi())!==kEdited));
  // edit again, then save as new keeping original
  await B.main(p,'res'); await p.click('td[data-act="sel-node"][title="Intake e briefing"]'); await p.waitForTimeout(200);
  await p.fill('#inspector input[data-k$=".prod"]','60'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  await p.click('[data-act="sc-saveas"]'); await p.waitForTimeout(200);
  await p.fill('#scName','Più produttività intake'); await p.fill('#scNote','prod 60');
  log.push('keep checkbox: '+await p.evaluate(()=>!!document.querySelector('#scKeep')&&document.querySelector('#scKeep').checked));
  await p.click('[data-act="sc-saveas-ok"]'); await p.waitForTimeout(400);
  log.push('after save-as: '+await bar()+' || '+await opts());
  // open list
  await p.click('[data-act="sc-list"]'); await p.waitForTimeout(500);
  log.push('list: '+await p.evaluate(()=>[...document.querySelectorAll('.sctab tbody tr')].map(r=>[...r.querySelectorAll('td')].map(td=>(td.querySelector('input')?td.querySelector('input').value:td.innerText).replace(/\s+/g,' ').trim()).join(' ; ')).join(' // ')));
  await p.screenshot({path:shot(file+'-list.png')});
  // rename the original from the list, open it
  await p.fill('.sctab tbody tr:first-child input[data-k$=".name"]','Base'); await p.waitForTimeout(200);
  await p.click('.sctab tbody tr:first-child [data-act="sc-open"]'); await p.waitForTimeout(400);
  log.push('opened base: '+await bar()+' || '+await opts());
  // edit + ctrl+s
  await B.main(p,'res'); await p.click('td[data-act="sel-node"][title="Intake e briefing"]'); await p.waitForTimeout(200);
  await p.fill('#inspector input[data-k$=".prod"]','140'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  await p.keyboard.press('Control+s'); await p.waitForTimeout(300);
  log.push('after ctrl+s: '+await bar());
  // reload: persistence
  await p.reload(); await p.waitForTimeout(1500);
  log.push('after reload: '+await bar()+' || '+await opts());
  await p.screenshot({path:shot(file+'-bar.png'),clip:{x:0,y:0,width:1500,height:200}});
  console.log(JSON.stringify({errs,log},null,1));
  await b.close();
})();
