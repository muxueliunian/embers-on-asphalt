const fs=require('fs'),vm=require('vm');const D=require('../paths').GAME+'js/';
module.exports=(list)=>{for(const f of list)vm.runInThisContext(fs.readFileSync(D+f+'.js','utf8'),{filename:f+'.js'});return globalThis.G}
