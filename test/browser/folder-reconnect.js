const {launch,htmlPath,fileUrl,shot}=require('../lib/browser');
const http=require('http'), fs=require('fs');
const srv=http.createServer((q,r)=>{ r.setHeader('content-type','text/html'); r.end(fs.readFileSync(htmlPath())); }).listen(0);
(async()=>{
  const url='http://localhost:'+srv.address().port+'/';
  const b=await launch();
  const ctx=await b.newContext({viewport:{width:1500,height:900}}); const p=await ctx.newPage(); const errs=[], log=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ window.showDirectoryPicker=async()=>{ const root=await navigator.storage.getDirectory(); return root.getDirectoryHandle('scenari-test2',{create:true}); }; });
  await p.goto(url); await p.waitForTimeout(1200); await p.click('#fsBtn'); await p.click('[data-act="fs-pick"]'); await p.waitForTimeout(1500);
  // next load: permission must be requested again
  await p.addInitScript(()=>{ const P=FileSystemDirectoryHandle.prototype; window.__perm='prompt'; P.queryPermission=async()=>window.__perm; P.requestPermission=async()=>{ window.__perm='granted'; return 'granted'; }; });
  await p.reload(); await p.waitForTimeout(2000);
  const btn=()=>p.evaluate(()=>{const b=document.querySelector('#fsBtn');return b.innerText+' ['+b.className+']'});
  log.push('after reopen (permission needed): '+await btn());
  await p.click('#fsBtn'); await p.waitForTimeout(1500);
  log.push('after one click: '+await btn()+' | modal: '+await p.evaluate(()=>document.querySelector('#modalRoot').innerText.slice(0,50)));
  await p.screenshot({path:shot('fs-reconnect.png'),clip:{x:0,y:0,width:1500,height:120}});
  // unsupported browser message
  const p2=await ctx.newPage(); await p2.addInitScript(()=>{ delete window.showDirectoryPicker; }); await p2.goto(url); await p2.waitForTimeout(1000); await p2.click('#fsBtn'); await p2.waitForTimeout(300);
  log.push('unsupported: '+(await p2.evaluate(()=>document.querySelector('#modalRoot').innerText)).slice(0,120));
  // file:// load
  const p3=await ctx.newPage(); const e3=[]; p3.on('pageerror',e=>e3.push(e.message)); await p3.goto(fileUrl()); await p3.waitForTimeout(1500);
  log.push('file:// status: '+await p3.evaluate(()=>document.querySelector('#saveStatus').innerText)+' | fsBtn: '+await p3.evaluate(()=>document.querySelector('#fsBtn').innerText)+' | picker: '+await p3.evaluate(()=>typeof window.showDirectoryPicker)+' errors '+JSON.stringify(e3));
  console.log(JSON.stringify({errs,log},null,1)); await b.close(); srv.close();
})();
