const {launch,htmlPath,fileUrl,shot}=require('../lib/browser'), B=require('../lib/browser');
const file='run';
(async()=>{
  const b=await launch();
  const ctx=await b.newContext({viewport:{width:1500,height:1100}});
  const p=await ctx.newPage(); const errs=[], log=[];
  p.on('pageerror',e=>errs.push('pageerror: '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.addInitScript(()=>{let s=42;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647;};});
  await p.goto(fileUrl()); await p.waitForTimeout(2000);
  const kpiText=()=>p.evaluate(()=>document.querySelector('#kpis').innerText.replace(/\n/g,' | '));
  log.push('KPI before: '+(await kpiText()).includes('Costo'));
  // select phase "Intake e briefing" from results table
  await B.main(p,'res'); await p.click('td[data-act="sel-node"][title="Intake e briefing"]'); await p.waitForTimeout(200);
  await p.selectOption('select[data-k$=".costMode"]','fte'); await p.waitForTimeout(300);
  const inp=await p.$('#inspector input[data-k$=".cost"]'); log.push('cost input shown: '+!!inp);
  await inp.fill('3000'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  log.push('inspector month box: '+(await p.evaluate(()=>{const t=document.querySelector('#inspector').innerText; const i=t.indexOf('Costo del mese'); return i>=0?t.slice(i,i+40).replace(/\n/g,' '):'none';})));
  log.push('KPI after: '+(await kpiText()).split(' | ').slice(-3).join(' | '));
  // team pane: create teams from phases if needed, then set team cost
  await B.tab(p,'team'); await p.waitForTimeout(200);
  let hasTeam=await p.$('select[data-k^="tm."][data-k$=".costMode"]');
  if(!hasTeam){ const btn=await p.$('[data-act="team-add"]'); await btn.click(); await p.waitForTimeout(300); hasTeam=await p.$('select[data-k^="tm."][data-k$=".costMode"]'); }
  log.push('team cost select: '+!!hasTeam);
  if(hasTeam){ await hasTeam.selectOption('month'); await p.waitForTimeout(300);
    const ti=await p.$('input[data-k^="tm."][data-k$=".cost"]'); await ti.fill('1000'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
    log.push('team rows: '+(await p.evaluate(()=>[...document.querySelectorAll('#bottom tr')].filter(r=>/Costo/.test(r.innerText)).map(r=>r.innerText.replace(/\s+/g,' ').slice(0,90)).join(' // '))));
  }
  await p.screenshot({path:shot(file+'-team.png')});
  // results pane with cost metric
  await B.tab(p,'res'); await p.waitForTimeout(200);
  await p.selectOption('select[data-ui="metric"]','cost'); await p.waitForTimeout(300);
  log.push('res cost rows: '+(await p.evaluate(()=>[...document.querySelectorAll('#bottom tr')].filter(r=>/Costo|Intake|Team/.test(r.innerText)).map(r=>r.innerText.replace(/\s+/g,' ').slice(0,80)).join(' // '))));
  await p.screenshot({path:shot(file+'-cost.png')});
  // chart pane with cost metric
  await B.tab(p,'chart'); await p.waitForTimeout(300);
  // model params: currency
  await B.main(p,'control'); await p.click('[data-act="deselect"]',{timeout:2000}).catch(()=>{}); await p.waitForTimeout(200);
  const cur=await p.$('input[data-k="m.currency"]'); log.push('currency field: '+!!cur);
  if(cur){ await cur.fill('CHF'); await p.keyboard.press('Tab'); await p.waitForTimeout(300); log.push('KPI chf: '+(await kpiText()).split(' | ').slice(-3).join(' | ')); }
  // undo works
  await p.evaluate(()=>document.querySelector('[data-act="undo"]').click()); await p.waitForTimeout(200);
  log.push('after undo: '+(await kpiText()).split(' | ').slice(-2).join(' | '));
  // reload: draft persistence of costs
  await p.reload(); await p.waitForTimeout(1500);
  log.push('after reload: '+(await kpiText()).split(' | ').slice(-3).join(' | '));
  // CSV export
  await p.evaluate(()=>document.querySelector('[data-act="export-csv"]').click());
  await p.waitForSelector('#modalText',{timeout:8000}).catch(()=>{});
  const csv=await p.evaluate(()=>{const t=document.querySelector('#modalText');return t?t.value:'';});
  log.push('csvlen '+csv.length+' '+JSON.stringify(csv.slice(0,80))); const lines=csv.split(/\r?\n/); log.push('csv header end: '+lines[0].split(';').slice(-2).join(';')+' | row: '+(lines.find(l=>l.includes('Intake'))||'').split(';').slice(-2).join(';'));
  console.log(JSON.stringify({errs,log},null,1));
  await b.close();
})();
