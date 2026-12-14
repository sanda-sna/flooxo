const path=require('path');
// html da provare: primo argomento oppure dist/index.html
exports.html=()=>path.resolve(process.argv[2]||path.join(__dirname,'../../dist/index.html'));
exports.fixtures=path.join(__dirname,'../fixtures');
