// Extract original engine (utils..leadTimes) from orig.html into a vm context
const fs=require('fs'),vm=require('vm');
module.exports=function(file){
  const L=fs.readFileSync(file,'utf8').split('\n');
  const code=L.slice(432,767).join('\n'); // lines 433..767
  const ctx={Intl,Math,JSON,Date,console,document:{querySelector(){return null},querySelectorAll(){return[]}}};
  vm.createContext(ctx);
  vm.runInContext(code+'\nfunction cur(){return null;}\nthis.API={normModel,simulate,exampleModel,blankModel,analyze,monthKeys};',ctx);
  return ctx.API;
};
