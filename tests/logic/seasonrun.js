// 一站接一站跑完最新的赛季，排位和正赛的对手都照上一站迁就，和真玩的时候一样。只打印数据，一季约两分钟
// node seasonrun.js [难度编号 水平 种子 off]，默认标准档 0.84。水平可以写几个，用逗号隔开，每站轮着用；写 off 就关掉正赛的迁就，用来对比
const G = require('./load')(); require('./sprint.js');
const [, , dn = '1', levels = '.84', sd = '1', off] = process.argv;
const R = G.Season, id = R.open(), se = G.SEASONS[id], D = G.diff(+dn), H = 1 / 120, lv = levels.split(',').map(Number), out = [];
if (off) delete se.adapt;
const st = R.fresh(id, 1e12 + sd * 7.7e9), o = { aid: D.aid, pace: D.pace, diff: D.id };
const run = (race, sk, most) => { const B = {}; while (race.state === 'run' && race.t < most) { race.step(H, G.botInput(race, sk, B)); race.ev.length = 0; } return race; };
se.rounds.forEach((r, i) => {
  const sk = lv[i % lv.length], QL = R.qualiLevel(st, r);
  R.recordQuali(st, r, run(G.newRace(QL, { ...o, seed: QL.seed }), sk, 900).result);
  const L = R.level(st, r), seed = 40 + +r.id.slice(1) + sd * 100, race = run(G.newRace(L, { ...o, laps: r.laps, sky: r.sky, seed }), sk, 1500);
  if (race.state === 'run') { console.log('   !! ' + r.id + ' 没跑完'); process.exit(1); }
  R.record(st, r, race.result);
  out.push({ from: R.grid(st, r).indexOf(se.me) + 1, pos: race.finalPos, gap: race.margin, form: race.result.form, ease: L.sprint.ease[D.pace] });
});
const me = R.drivers(st).find(d => d.id === se.me), P = out.map(q => q.pos), pc = v => (v * 100).toFixed(1);
console.log(`${id}，${D.name} ${levels}，种子 ${sd}${off ? '，不迁就' : ''}：${P.filter(p => p === 1).length} 胜，前三 ${P.filter(p => p < 4).length} 次，`
  + `平均第 ${(P.reduce((a, b) => a + b) / P.length).toFixed(1)}，年度第 ${me.pos}，${me.pts} 分`);
console.log('  发车→完赛 ' + out.map(q => q.from + '→' + q.pos).join('，'));
console.log('  领先或落后第一（秒）' + out.map(q => q.gap.toFixed(1)).join(' '));
console.log('  玩家的快慢（%）' + out.map(q => pc(q.form)).join(' ') + '；对手放慢（%）' + out.map(q => pc(q.ease)).join(' '));
