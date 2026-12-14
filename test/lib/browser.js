// Aiuti per i test nel browser (Playwright + Chrome). Variabili: PLAYWRIGHT (percorso del modulo), CHROME (eseguibile).
const path=require('path'), os=require('os'), fs=require('fs');
let pw; try{ pw=require('playwright'); }catch(_){ pw=require(process.env.PLAYWRIGHT||'/opt/node22/lib/node_modules/playwright'); }
exports.launch=()=>pw.chromium.launch({executablePath:process.env.CHROME||(fs.existsSync('/usr/bin/google-chrome')?'/usr/bin/google-chrome':undefined),args:['--no-sandbox']});
exports.htmlPath=()=>path.resolve(process.argv[2]||path.join(__dirname,'../../dist/index.html'));
exports.fileUrl=()=>'file://'+exports.htmlPath();
exports.shot=n=>path.join(os.tmpdir(),n);

// apre una scheda: sceglie prima la sezione principale giusta (Control o Risultati), poi la scheda
exports.tab=async(p,t)=>{ const main=['fasi','team','vol','fte'].includes(t)?'control':'res'; await p.click('[data-main="'+main+'"]'); await p.click('[data-act="tab"][data-tab="'+t+'"]'); };
exports.main=async(p,m)=>p.click('[data-main="'+m+'"]');
