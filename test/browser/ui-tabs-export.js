const {launch,htmlPath,fileUrl,shot}=require('../lib/browser');
(async()=>{
  const b=await launch();
  const out={};
  for(const f of ['run']){
    const ctx=await b.newContext({viewport:{width:1500,height:1000},acceptDownloads:true});
    const p=await ctx.newPage(); const errs=[]; const log=[];
    p.on('pageerror',e=>errs.push('pageerror: '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
    await p.addInitScript(()=>{let s=42;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647;};});
    await p.goto(fileUrl()); await p.waitForTimeout(2000);
    const T=()=>p.evaluate(()=>document.querySelector('#app').innerText);
    for(const mn of ['control','scn','res']){ await p.click('[data-main="'+mn+'"]'); const nt=(await p.$$('[data-act="tab"]')).length;
      for(let i=0;i<Math.max(nt,1);i++){ const ts=await p.$$('[data-act="tab"]'); if(ts[i]) await ts[i].click(); await p.waitForTimeout(200); log.push(mn+i+':'+(await T()).length); } }
    await p.click('[data-main="res"]'); await p.click('[data-act="tab"][data-tab="res"]');
    // select each node and read inspector
    const nodes=await p.$$eval('td[data-act="sel-node"]',e=>e.length);
    for(let i=0;i<nodes;i++){ await p.click('[data-main="res"]'); const n=(await p.$$('td[data-act="sel-node"]'))[i]; await n.click({force:true}); await p.waitForTimeout(80); log.push('insp'+i+':'+(await p.evaluate(()=>document.querySelector('#inspector').innerText.length))); }
    await p.click('[data-main="map"]');
    await p.click('[data-act="add-node"]',{force:true}).catch(e=>log.push('add-node err')); await p.waitForTimeout(300);
    log.push('afterAdd:'+(await T()).length);
    const pick=await p.$$('[data-act^="add-"]'); log.push('addOptions:'+pick.length);
    await p.keyboard.press('Escape');
    await p.click('[data-act="undo"]',{force:true}).catch(()=>{}); await p.waitForTimeout(200);
    await p.click('[data-act="layout"]',{force:true}).catch(()=>{}); await p.waitForTimeout(200);
    // export html
    let html='';
    try{
      const [dl]=await Promise.all([p.waitForEvent('download',{timeout:4000}), p.evaluate(()=>document.querySelector('[data-act="export-html"]').click())]);
      html=require('fs').readFileSync(await dl.path(),'utf8');
    }catch(e){ await p.waitForSelector('#modalText',{timeout:8000}).catch(()=>{}); html=await p.evaluate(()=>{const t=document.querySelector('#modalText');return t?t.value:'';}); }
    log.push('exportHTML len '+html.length+' core:'+html.includes('id="pm-core"')+' main:'+html.includes('id="main-script"'));
    await p.keyboard.press('Escape'); await p.evaluate(()=>{const m=document.querySelector('#modalRoot'); if(m) m.innerHTML='';});
    let json='';
    try{
      const [dl]=await Promise.all([p.waitForEvent('download',{timeout:4000}), p.click('[data-act="export-json"]',{force:true})]);
      json=require('fs').readFileSync(await dl.path(),'utf8');
    }catch(e){ json=await p.evaluate(()=>{const t=document.querySelector('#modalText');return t?t.value:'';}); }
    let j={}; try{ j=JSON.parse(json);}catch(e){}
    log.push('exportJSON schemaVersion='+j.schemaVersion+' modelVersion='+(j.models&&j.models[0].schemaVersion));
    if(f==='new' && html){
      // open the exported copy: it must run and show the same model
      require('fs').writeFileSync(shot('exported.html'),html);
      const p2=await ctx.newPage(); const e2=[]; p2.on('pageerror',e=>e2.push(e.message));
      await p2.goto('file://'+shot('exported.html')); await p2.waitForTimeout(1500);
      log.push('exported copy errors:'+JSON.stringify(e2)+' text:'+(await p2.evaluate(()=>document.querySelector('#app').innerText.length)));
    }
    // reload: draft persistence
    await p.reload(); await p.waitForTimeout(1500); log.push('afterReload:'+(await T()).length);
    out[f]={errs,log};
    await ctx.close();
  }
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
