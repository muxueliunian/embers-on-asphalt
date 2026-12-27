// 从游戏的 js/ui/pad.js 导出按键图，写到 out/keys.json，给 layout.py 和 svgt.js 用。k 键盘，x Xbox 手柄，p PlayStation 手柄
const fs=require('fs'),vm=require('vm'),{GAME,OUT}=require('../paths');globalThis.G={};const pad=require('../logic/load').list().find(f=>/\bpad\.js$/.test(f));vm.runInThisContext(fs.readFileSync(GAME+pad,'utf8'),{filename:pad});
fs.writeFileSync(OUT+'keys.json',JSON.stringify({k:[G.keyMap(true,true),G.keyRows(true,true)],x:[G.padMap('xbox',true,true),G.padRows('xbox',true,true)],p:[G.padMap('ps',true,true),G.padRows('ps',true,true)]}));
