const {launch,htmlPath,fileUrl,shot}=require('../lib/browser'), B=require('../lib/browser');
const file='run';
(async()=>{
  const b=await launch();
  const p=await (await b.newContext({viewport:{width:1500,height:1100}})).newPage(); const errs=[], log=[];
  p.on('pageerror',e=>errs.push('pageerror: '+e.message)); p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_/.test(m.text()))errs.push(m.text())});
  await p.goto(fileUrl()); await p.waitForTimeout(1800);
  process.on('unhandledRejection',e=>{console.log(JSON.stringify({errs,log},null,1));console.log('ERR',String(e).slice(0,200));process.exit(1);});
  const modal=()=>p.evaluate(()=>document.querySelector('#modalRoot').innerText.replace(/\n+/g,' | ').slice(0,260));
  // example model has no team objects → create from names, tag phases, set costs
  await B.tab(p,'team'); await p.waitForTimeout(200);
  const mk=await p.$('[data-act="team-from-names"], button:has-text("Crea team dai nomi")'); if(mk){ await mk.click(); await p.waitForTimeout(400); }
  log.push('teams created: '+!!mk);
  // tag a phase
  await B.tab(p,'res'); await B.main(p,'res'); await p.click('td[data-act="sel-node"][title="Quality check"]'); await p.waitForTimeout(200);
  log.push('resTag field: '+!!(await p.$('#inspector input[data-k$=".resTag"]')));
  await p.fill('#inspector input[data-k$=".resTag"]','Temps'); await p.keyboard.press('Tab'); await p.waitForTimeout(200);
  // cost on a phase
  await p.selectOption('#inspector select[data-k$=".costMode"]','fte'); await p.waitForTimeout(200);
  await p.fill('#inspector input[data-k$=".cost"]','2500'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  await B.tab(p,'res'); await p.click('#bottom [data-act="opt"]'); await p.waitForTimeout(400);
  log.push('modal: '+await modal());
  await p.screenshot({path:shot('opt-modal.png')});
  log.push('team boxes: '+await p.$$eval('.optTeam',e=>e.length)+' tags: '+await p.$$eval('.optTag',e=>e.map(x=>x.value).join(','))+' locks: '+await p.$$eval('.optLock',e=>e.length));
  // preset cost
  await p.click('[data-act="opt-preset"][data-p="cost"]'); await p.waitForTimeout(300);
  log.push('after preset cost: cost checked='+await p.$eval('#optObj-cost',e=>e.checked)+' target='+await p.$eval('#optTarget',e=>e.checked)+' vary='+await p.$eval('#optVary',e=>e.value));
  // lock Temps tag, run
  const tg=await p.$('.optTag'); if(tg) await tg.check();
  await p.click('[data-act="opt-run"]'); await p.waitForSelector('#modalRoot .modal h3:has-text("Scenario"), #modalRoot .modal h3:has-text("Nessun"), #modalRoot .modal h3:has-text("Niente")',{timeout:90000});
  log.push('result: '+await modal());
  await p.screenshot({path:shot('opt-result.png')});
  await p.click('[data-act="opt-open"]').catch(()=>{}); await p.waitForTimeout(500);
  log.push('scenarios: '+await p.evaluate(()=>[...document.querySelectorAll('#modelSel option')].map(o=>o.textContent).join(' / ')));
  // settings remembered
  await B.tab(p,'res'); await p.click('#bottom [data-act="opt"]'); await p.waitForTimeout(300);
  log.push('remembered: cost='+await p.$eval('#optObj-cost',e=>e.checked)+' tagLocked='+await p.$$eval('.optTag',e=>e.map(x=>x.checked).join(',')));
  console.log(JSON.stringify({errs,log},null,1)); await b.close();
})();
