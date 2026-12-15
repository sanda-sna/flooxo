// Solver per i test nel Node: carica HiGHS (vendor/highs) e restituisce solve(testoLP, opzioni) sincrono.
const fs=require('fs'), path=require('path');
module.exports=async function(){
  const dir=path.join(__dirname,'../../vendor/highs');
  const factory=require(path.join(dir,'highs.js'));
  const bin=fs.readFileSync(path.join(dir,'highs.wasm'));
  const h=await factory({instantiateWasm:(info,receive)=>{ WebAssembly.instantiate(bin,info).then(r=>receive(r.instance)); return {}; }});
  return (lp,o)=>h.solve(lp,o);
};
