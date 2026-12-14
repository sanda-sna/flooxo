// Carica il core (blocco <script id="pm-core">) da un file HTML generato, senza browser.
const fs=require('fs'),vm=require('vm');
module.exports=function(file){
  const h=fs.readFileSync(file,'utf8');
  const code=h.match(/<script id="pm-core" data-own>([\s\S]*?)<\/script>/)[1];
  const ctx={Intl,Math,JSON,Date,console}; vm.createContext(ctx);
  vm.runInContext(code+'\nthis.API=PMCore;',ctx); return ctx.API;
};
