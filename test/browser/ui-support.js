// Figure di supporto: creazione, rapporto, conversione di un team esistente, costi, parametri, risultati, CSV, salvataggio
const assert=require('assert'), {launch,fileUrl,shot}=require('../lib/browser'), B=require('../lib/browser');
(async()=>{
  const b=await launch(), p=await (await b.newContext({viewport:{width:1500,height:1000}})).newPage(), errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.goto(fileUrl()); await p.waitForSelector('[data-main="control"]'); await p.waitForTimeout(1500);
  await B.tab(p,'team'); await p.click('[data-act="team-from-names"]');
  const row=name=>p.locator('#bottom tr.teamrow').filter({has:p.locator('input[aria-label="Nome team"][value="'+name+'"]')});
  const val=async name=>(await row(name).locator('td').nth(2).innerText()).trim();
  // nuova figura
  await p.click('[data-act="team-add"][data-kind="support"]');
  await p.keyboard.type('TL'); await p.keyboard.press('Tab');
  assert.strictEqual(await val('TL'),'0');
  await row('TL').locator('select[data-k$=".refAdd"]').selectOption({label:'Retouching'});
  await row('TL').locator('input[data-k$=".ratio"]').fill('2'); await p.keyboard.press('Tab');
  assert.strictEqual(await val('TL'),'3','5 Retouching ÷ 2');
  await row('TL').locator('select[data-k$=".refAdd"]').selectOption({label:'Content'});
  assert.strictEqual(await val('TL'),'4','(5+3) ÷ 2');
  // un team che lavora su una fase non può diventare supporto
  await row('QA').locator('select[data-k$=".kind"]').selectOption('support');
  assert.strictEqual(await row('QA').locator('select[data-k$=".kind"]').inputValue(),'fte');
  // conversione di un team senza fasi: il rapporto parte dalle persone attuali
  await p.click('[data-act="team-add"]:not([data-kind])'); const nw=p.locator('#bottom tr.teamrow').last();
  await nw.locator('input[data-k$=".fte"]').fill('1'); await p.keyboard.press('Tab'); await nw.locator('select[data-k$=".kind"]').selectOption('support');
  assert.ok(!(await row('TL').locator('select[data-k$=".refAdd"] option').allInnerTexts()).includes('Studio esterno'));
  await nw.locator('select[data-k$=".refAdd"]').selectOption({label:'TL'});
  assert.strictEqual(await nw.locator('input[data-k$=".ratio"]').inputValue(),'4');
  const nm=await nw.locator('input[aria-label="Nome team"]').inputValue();
  assert.ok(!(await row('TL').locator('select[data-k$=".refAdd"] option').allInnerTexts()).includes(nm),'niente riferimenti circolari');
  // costo
  const id=(await row('TL').locator('input[data-k$=".ratio"]').getAttribute('data-k')).split('.')[1];
  await p.selectOption('select[data-k="tm.'+id+'.costMode"]','fte'); await p.fill('input[data-k="tm.'+id+'.cost"]','1000'); await p.keyboard.press('Tab');
  assert.ok(!(await p.locator('select[data-k="tm.'+id+'.costMode"] option').allInnerTexts()).some(t=>/lavorato/.test(t)));
  await p.screenshot({path:shot('support-team.png')});
  assert.ok(/di supporto/.test(await p.innerText('#kpis')));
  await B.tab(p,'fte'); assert.ok(/FTE totali con le figure di supporto/.test(await p.innerText('#bottom')));
  await B.tab(p,'res'); await p.selectOption('select[data-ui="metric"]','fte'); assert.ok(/Supporto «TL»/.test(await p.innerText('#bottom')));
  await p.selectOption('select[data-ui="metric"]','cost'); assert.ok(/Team «TL» · figura di supporto/.test(await p.innerText('#bottom')));
  // le figure di supporto non si possono scegliere su una fase
  await B.tab(p,'fasi'); assert.ok(!(await p.locator('#bottom select[data-k$=".team"]').first().locator('option').allInnerTexts()).includes('TL'));
  await p.evaluate(()=>document.querySelector('[data-act="export-csv"]').click()); await p.waitForSelector('#modalText',{timeout:8000});
  const csv=await p.inputValue('#modalText'), L=csv.split(/\r?\n/), H=L[0].split(';'), r=L.find(l=>/;TL;/.test(l)).split(';');
  assert.strictEqual(r.length,H.length); assert.strictEqual(r[H.indexOf('FTE disponibili')],'4'); assert.strictEqual(r[H.indexOf('Costo')],'4000');
  // resta dopo la ricarica
  await p.reload(); await p.waitForTimeout(1500); await B.tab(p,'team'); assert.strictEqual(await val('TL'),'4');
  // eliminando un team di riferimento il rapporto si aggiorna
  await row('Content').locator('[data-act="team-del"]').click(); assert.strictEqual(await val('TL'),'3');
  assert.deepStrictEqual(errs,[]); await b.close(); console.log('ui-support ok');
})().catch(e=>{ console.error(e); process.exit(1); });
