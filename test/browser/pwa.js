const assert=require('assert'), http=require('http'), fs=require('fs'), path=require('path');
const B=require('../lib/browser');
const dir=path.join(path.dirname(B.htmlPath()),'pwa');
const types={'.html':'text/html','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png'};
const srv=http.createServer((q,r)=>{ let f=path.join(dir,decodeURIComponent(q.url.split('?')[0])); if(f.endsWith('/')||f===dir) f=path.join(f,'index.html'); if(!f.startsWith(dir)||!fs.existsSync(f)){ r.statusCode=404; return r.end(); } r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream'); r.end(fs.readFileSync(f)); });
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const url='http://127.0.0.1:'+srv.address().port+'/';
  const man=JSON.parse(fs.readFileSync(path.join(dir,'manifest.webmanifest')));
  assert.strictEqual(man.name,'FLOOXO'); assert.ok(man.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'));
  man.icons.forEach(i=>assert.ok(fs.existsSync(path.join(dir,i.src)),i.src));
  const b=await B.launch(); const ctx=await b.newContext({viewport:{width:1400,height:900}}); const p=await ctx.newPage(); const errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500);
  assert.strictEqual(await p.title(),'FLOOXO'); assert.ok(await p.$('link[rel="manifest"]'),'manifest link');
  await p.evaluate(()=>navigator.serviceWorker.ready); await p.waitForTimeout(800);
  // offline: reload still loads the app from the cache
  await p.reload(); await p.waitForTimeout(800);
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(1500);
  assert.ok(await p.$('#mainBar .mtab'),'app loads offline');
  assert.strictEqual(await p.evaluate(()=>document.querySelector('.brand span').innerText),'FLOOXO');
  await ctx.setOffline(false);
  // the single-file build does not register anything
  const q=await ctx.newPage(); await q.goto(B.fileUrl()); await q.waitForTimeout(800);
  assert.ok(!(await q.$('meta[name="pm-pwa"]')),'standalone without pwa meta');
  assert.deepStrictEqual(errs,[]); console.log('pwa ok'); await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
