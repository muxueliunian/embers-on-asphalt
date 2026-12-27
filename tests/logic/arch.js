// 分层检查，规则见 docs/architecture.md。不对就以失败退出。
// 查三件事：有没有越层引用 G.名字；规则和数据有没有碰页面、画面或 Math.random；引擎里写死的内容代号有没有变多
const fs = require('fs'), path = require('path'), { GAME } = require('../paths'), load = require('./load');
const name = f => path.basename(f, '.js');

/* 文件还没移进目录时按这张表分层；移进 data/、sim/ 等目录以后看目录名，表可以删掉 */
const FLAT = {
  core: 'core', data: 'levels trackdata', sim: 'tracks physics pits race contact brain sprint',
  render: 'pace gfx tyre cockpit world scenery pitlane car fx view', audio: 'audio', ui: 'hud gyro pad main'
};
const USE = { core: [], data: ['core'], sim: ['core', 'data'], render: ['core', 'data', 'sim'], audio: ['core', 'data', 'sim'], ui: ['core', 'data', 'sim', 'render', 'audio'] };
const layer = f => {
  const d = f.split('/')[1]; if (d in USE) return d;
  return Object.keys(FLAT).find(k => FLAT[k].split(' ').includes(name(f)));
};

/* 还没清完的，只减不增。CROSS 是越层引用；IDS 是每个文件里写死的内容代号个数。清掉一些后把数字改小，第 6 步后都要清空 */
const CROSS = ['audio 用了 G.BASE'];
const IDS = { tracks: 6, physics: 4, pits: 3, race: 7, sprint: 2, world: 7, scenery: 22, cockpit: 4, view: 7, audio: 16, hud: 4, main: 13 };

const files = load.list().filter(f => name(f) !== 'three.min'), bad = [], src = {}, own = {};
for (const f of files) {
  if (!layer(f)) bad.push(f + ' 不知道属于哪一层');
  src[f] = fs.readFileSync(GAME + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'\\])\/\/[^\n]*/g, '$1');
  for (const m of src[f].matchAll(/\bG\.([A-Za-z_]\w*)\s*=(?!=)/g)) own[m[1]] = own[m[1]] || f;
}
const G = load(), ids = [G.LEVELS, G.SHORTS].flatMap(a => a.map(l => l.id)).concat(Object.keys(G.TRACK_DATA), Object.keys(G.SPEC));
const idRe = new RegExp('["\'](' + ids.join('|') + ')["\']|\\b(' + ids.join('|') + ')\\s*:', 'g');
for (const f of files) {
  const me = layer(f), n = name(f);
  for (const k of new Set([...src[f].matchAll(/\bG\.([A-Za-z_]\w*)/g)].map(m => m[1]))) {
    const at = own[k] && layer(own[k]), t = n + ' 用了 G.' + k;
    if (at && at !== me && !USE[me].includes(at) && !CROSS.includes(t)) bad.push(t + '，它在上层的 ' + name(own[k]) + '.js 里');
  }
  if (['core', 'data', 'sim'].includes(me)) for (const w of ['document', 'window', 'THREE', 'Math.random']) {
    if (new RegExp('\\b' + w.replace('.', '\\.') + '\\b').test(src[f])) bad.push(n + ' 用了 ' + w);
  }
  if (me === 'data' || me === 'core') continue;
  const c = (src[f].match(idRe) || []).length, max = IDS[n] || 0;
  if (c > max) bad.push(`${n} 里写死的内容代号从 ${max} 个变成 ${c} 个，改成在数据里加字段`);
  if (c < max) console.log(`${n} 里的内容代号降到 ${c} 个了，把 arch.js 里的 ${max} 改小`);
}
console.log(bad.length ? bad.map(t => '   !! ' + t).join('\n') : `分层检查通过，${files.length} 个脚本`);
process.exit(bad.length ? 1 : 0);
