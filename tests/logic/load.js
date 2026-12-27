// 在 Node 里加载游戏脚本。顺序读自 index.html，那是唯一的清单。
// load()：排在 gfx.js 之前的全部脚本，也就是不依赖画面的内容和比赛规则
// load(['core', 'audio'])：只要这几个文件，按文件名找，不管放在哪个目录
const fs = require('fs'), vm = require('vm'), path = require('path');
const GAME = require('../paths').GAME;
const list = () => [...fs.readFileSync(GAME + 'index.html', 'utf8').matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
const name = f => path.basename(f, '.js');

module.exports = want => {
  const all = list().filter(f => name(f) !== 'three.min'), end = all.findIndex(f => name(f) === 'gfx');
  const pick = want ? all.filter(f => want.includes(name(f))) : all.slice(0, end);
  if (want && pick.length !== want.length) throw new Error('index.html 里没有找全：' + want);
  for (const f of pick) vm.runInThisContext(fs.readFileSync(GAME + f, 'utf8'), { filename: f });
  return globalThis.G;
};
module.exports.list = list;
