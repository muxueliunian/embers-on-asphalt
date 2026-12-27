// 子进程：跑一项，把指纹写成 JSON。GAME_DIR 决定测哪一份游戏
const [,, kind, arg, out] = process.argv, fs = require('fs');
(async () => {
  const o = JSON.parse(arg), r = kind === 'sim' ? require('./sim')(o.quick) : await require('./page')(o);
  fs.writeFileSync(out, JSON.stringify(r)); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
