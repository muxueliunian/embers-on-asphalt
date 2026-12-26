// 从游戏的 js/pad.js 导出按键图，写到 out/keys.json，给 layout.py 和 svgt.js 用。k 键盘，x Xbox 手柄，p PlayStation 手柄
const fs=require('fs'),vm=require('vm'),{GAME,OUT}=require('../paths');globalThis.G={};vm.runInThisContext(fs.readFileSync(GAME+'js/pad.js','utf8'),{filename:'pad.js'});
fs.writeFileSync(OUT+'keys.json',JSON.stringify({k:[G.keyMap(true,true),G.keyRows(true,true)],x:[G.padMap('xbox',true,true),G.padRows('xbox',true,true)],p:[G.padMap('ps',true,true),G.padRows('ps',true,true)]}));
