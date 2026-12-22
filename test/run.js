#!/usr/bin/env node
/* Costruisce l'app e lancia i test.
 *   node test/run.js            → test del motore (veloci, senza browser)
 *   node test/run.js --browser  → anche i test nel browser (serve Playwright + Chrome)
 * Il file provato è sempre quello appena generato da src/ in una cartella temporanea. */
'use strict';
const {spawnSync}=require('child_process'), path=require('path'), os=require('os'), fs=require('fs');
const root=path.join(__dirname,'..'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pm-build-'));
const run=(label,args)=>{ const t=Date.now(), r=spawnSync(process.execPath,args,{encoding:'utf8',cwd:root,timeout:600000});
  const ok=r.status===0; console.log((ok?'✓ ':'✗ ')+label+' ('+((Date.now()-t)/1000).toFixed(1)+' s)'); if(!ok) console.log((r.stdout||'')+(r.stderr||'')); return ok; };
let ok=run('build',['build.js','--out',tmp]);
const html=path.join(tmp,'index.html');
if(ok){
  for(const t of ['golden','schema','costs','scenarios','opt','teams','teamflags','support','learning','autorouter','opt-hires','optlp']) ok=run('unit/'+t,['test/unit/'+t+'.js',html])&&ok;
  if(process.argv.includes('--browser'))
    for(const t of fs.readdirSync(path.join(__dirname,'browser')).filter(f=>f.endsWith('.js')).sort()) ok=run('browser/'+t,['test/browser/'+t,html])&&ok;
}
console.log(ok?'\nTUTTO OK':'\nCI SONO ERRORI');
process.exit(ok?0:1);
