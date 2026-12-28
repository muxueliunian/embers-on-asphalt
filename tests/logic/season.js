// 赛季规则：积分、同分、没完赛、发车顺序、分站顺序、重复记录，最后用自动驾驶真的跑完一整季。不对就以失败退出
const G = require('./load')(); require('./sprint.js');
const R = G.Season, se = G.SEASONS.s26, bad = [], ok = (c, t) => { if (!c) bad.push(t); };
const eq = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), `${t}：得到 ${JSON.stringify(a)}，应该是 ${JSON.stringify(b)}`);

/* 造一份成绩。order 是名次顺序，down 是被套圈数，out 是退赛的人 */
const sheet = (order, o = {}) => ({ laps: o.laps || 5, sky: 'dry', diff: 1, seed: 1, rows: order.map((d, i) => ({ driver: d, me: d === se.me, pos: i + 1, status: (o.out || []).includes(d) ? 'dnf' : 'fin',
  time: 400 + i, gap: i, lapsDown: (o.down || {})[d] || 0, stops: 1, best: 80.12345, penalty: 0 })) });
const base = se.grid, top = (...a) => [...a, ...base.filter(d => !a.includes(d))];
const run = (...L) => { const st = R.fresh('s26', 1); for (const x of L) R.record(st, R.next(st), x); return st; };
const pts = (st, id) => R.drivers(st).find(d => d.id === id).pts, ids = A => A.map(d => d.id);

// 积分表和总分
let st = run(sheet(base));
eq(R.drivers(st).map(d => d.pts), [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0], '一站的积分');
eq(R.teams(st).reduce((s, t) => s + t.pts, 0), 101, '车队总分');
eq(R.teams(st).map(t => t.id)[0], 'mcl', '车队第一');
ok(JSON.stringify(JSON.parse(JSON.stringify(st))) === JSON.stringify(st), '赛季不能直接存成 JSON');
ok(!JSON.stringify(st).includes('"pts"'), '存档里不该有算好的积分');
eq(st.res.r1.rows[0].best, 80.123, '时间只留到毫秒');

// 同分：比第 1 名次数；次数都一样，比最近一站
st = run(sheet(top('ANT', 'RUS', 'NOR')), sheet(top('NOR', 'PIA', 'ANT')));
eq([pts(st, 'ANT'), pts(st, 'NOR')], [40, 40], '应该同分'); eq(ids(R.drivers(st)).slice(0, 2), ['NOR', 'ANT'], '名次次数全一样，最近一站好的在前');
st = run(sheet(top('LEC', 'V26', 'HAD', 'NOR', 'PIA', 'ANT')), sheet(top('NOR', 'V26', 'PIA', 'ANT', 'RUS', 'HAD', 'H26', 'LAW', 'ALO', 'LIN', 'LEC')), sheet(top('NOR', 'PIA', 'ANT', 'RUS', 'HAD', 'LEC', 'H26', 'LAW', 'LIN', 'ALO', 'V26')));
eq([pts(st, 'V26'), pts(st, 'LEC')], [36, 33], '两站第 2');
{ // 25 分对 25 分：一个第 1，另一个 15 + 10
  const s = run(sheet(top('STR', 'NOR', 'LIN')), sheet(top('NOR', 'PIA', 'ANT', 'RUS', 'LIN', 'HAD', 'LEC', 'H26', 'V26', 'LAW', 'ALO', 'STR')));
  eq([pts(s, 'STR'), pts(s, 'LIN')], [25, 25], '造出同分'); const o = ids(R.drivers(s)); ok(o.indexOf('STR') < o.indexOf('LIN'), '同分时有第 1 名的应该在前');
}

// 没完赛：退赛和跑不够九成都没有分，名次后面的人不递补
st = run(sheet(top('NOR', 'V26', 'ANT'), { out: ['V26'] })); eq([pts(st, 'V26'), pts(st, 'ANT')], [0, 15], '退赛没有分');
eq(R.drivers(st).find(d => d.id === 'V26').n, [], '退赛不算进名次次数');
for (const [laps, down, want] of [[5, 1, 18], [5, 2, 0], [8, 1, 18], [8, 2, 0]]) eq(pts(run(sheet(top('NOR', 'V26'), { laps, down: { V26: down } })), 'V26'), want, `${laps} 圈落后 ${down} 圈`);

// 分站顺序、重复记录、发车顺序。排位赛本身在 quali.js 里测
const qual = (st, r, order) => R.recordQuali(st, r, { sky: 'dry', diff: 1, seed: 1, form: .01, rows: order.map((d, i) => ({ driver: d, pos: i + 1, q: [80, 80, 80].slice(0, i < 6 ? 3 : i < 9 ? 2 : 1) })) });
st = R.fresh('s26', 1); eq(R.grid(st, se.rounds[0]), null, '没排位就有发车顺序'); qual(st, se.rounds[0], top('PIA', 'STR', 'V26'));
eq(R.grid(st, se.rounds[0]).slice(0, 4), ['PIA', 'STR', 'V26', 'NOR'], '发车顺序就是排位的名次'); eq(R.level(st, se.rounds[0]).sprint.grid.indexOf('me'), 2, '排位第 3 就从第 3 位发车');
const seen = []; for (let r; (r = R.next(st));) { seen.push(r.id); R.record(st, r, sheet(base)); }
eq(seen, se.rounds.map(r => r.id), '分站顺序'); ok(R.next(st) === null, '跑完了还有下一站');
R.record(st, se.rounds[0], sheet(base.slice().reverse())); eq(st.res.r1.rows[0].driver, 'NOR', '跑过的站又被改了');
st = run(sheet(top('V26', 'STR', 'LIN'))); eq(R.grid(st, se.rounds[1]), null, '第 2 站还没排位，不该再按积分榜发车');
st.tries.r2 = 3; R.record(st, se.rounds[1], sheet(base)); eq([st.res.r2.tries, st.tries.r2], [3, undefined], '重开次数');

// 天气和关卡：短赛本身不能被改到
qual(st, se.rounds[3], base); const L = R.level(st, se.rounds.find(r => r.sky === 'rain')); ok(L.sky === 'rain' && L.env === G.SHORTS.find(l => l.track === L.track).rainEnv, '变天的站没用雨天环境');
ok(G.SHORTS.every(l => l.sprint.grid.includes('GAS') && !l.season), '短赛的发车名单被赛季改了');

// 正赛的对手照玩家上一站的快慢迁就：只看同一种节奏，真实节奏不动，有上下限，没有数据时照旧；旧赛季和短赛不受影响
{
  const id = R.open(), so = G.SEASONS[id], [a, b, c, d] = so.rounds, { mid, gain, band } = so.adapt, s = R.fresh(id, 1);
  const q = r => R.recordQuali(s, r, { sky: 'dry', diff: 1, seed: 1, form: null, rows: so.grid.map((x, i) => ({ driver: x, pos: i + 1, q: [80] })) });
  const res = (r, form, diff) => R.record(s, r, { laps: 5, sky: 'dry', diff, seed: 1, form, rows: so.grid.map((x, i) => ({ driver: x, pos: i + 1, status: 'fin', time: 400 + i, gap: i, lapsDown: 0, stops: 1, best: 80, penalty: 0 })) });
  const ease = r => { q(r); return R.level(s, r).sprint.ease; }, at = r => R.short(r).sprint.ease, near = (A, B, t) => ok(A.length === B.length && A.every((x, i) => Math.abs(x - B[i]) < 1e-9), `${t}：${A}，应该是 ${B}`);
  near(ease(a), at(a), '第一站'); res(a, mid - .01, 1);
  near(ease(b), [at(b)[0], at(b)[1] - .01 * gain, at(b)[2]], '标准档赢得轻松，下一站标准档的对手加快'); res(b, .5, 2);
  near(ease(c), [at(c)[0], at(c)[1] - .01 * gain, at(c)[2] + band[2][1]], '新手档慢很多，只放慢到上限'); res(c, -.5, 3);
  near(ease(d), [at(d)[0], at(d)[1] - .01 * gain, at(d)[2] + band[2][1]], '进阶不迁就'); res(d, undefined, 1); ok(!('form' in s.res[d.id]), '没有快慢的成绩里不该有 form');
  q(so.rounds[4]); near(R.level(s, so.rounds[4]).sprint.ease, [at(d)[0], at(d)[1] - .01 * gain, at(d)[2] + band[2][1]].map((x, i) => x - at(d)[i] + at(so.rounds[4])[i]), '上一站退赛就看再上一站');
  ok(['s26', 's26_22', 's26_12'].every(k => !G.SEASONS[k].adapt), '旧赛季不该迁就'); ok(band[0].every(x => x === 0), '真实节奏不该迁就');
}

// 主动退赛：名次表完整，玩家最后一名、没有分
{
  const s0 = R.fresh('s26', 1); qual(s0, se.rounds[0], base); const r = G.newRace(R.level(s0, se.rounds[0]), { aid: 1, pace: 1, diff: 1, laps: 5, sky: 'dry', seed: 5 }), B = {};
  while (r.t < 130) { r.step(1 / 120, G.botInput(r, .9, B)); r.ev.length = 0; } r.retire();
  const q = r.result.rows, me = q.find(d => d.me);
  ok(r.state === 'lose' && q.length === 12 && me.pos === 12 && me.status === 'dnf' && me.time === null && me.lapsDown === 4 && r.result.form === null, '退赛的成绩不对：' + JSON.stringify(me));
  ok(q.slice(0, 11).every((d, i) => d.status === 'fin' && d.time > 380 && d.time < 600 && (!i || d.gap >= q[i - 1].gap)), '退赛后推算的成绩不对：' + q.map(d => d.driver + (d.time | 0)));
  { const s = run(r.result); eq([pts(s, 'V26'), R.teams(s).reduce((a, t) => a + t.pts, 0)], [0, 101], '退赛没有分，别人照常有分'); } const t = r.t; r.retire(); ok(r.t === t && r.state === 'lose', '退赛按两次出事');
}

// 真的跑完一整季
const n0 = bad.length, day = R.fresh('s26', 1), log = []; let sum = 0;
for (let r; (r = R.next(day));) {
  const QL = R.qualiLevel(day, r), Q = G.newRace(QL, { aid: 1, pace: 1, diff: 1, seed: QL.seed }), QB = {}; while (Q.state === 'run' && Q.t < 900) { Q.step(1 / 120, G.botInput(Q, .84, QB)); Q.ev.length = 0; } R.recordQuali(day, r, Q.result);
  const slot = R.grid(day, r).indexOf(se.me) + 1, race = G.newRace(R.level(day, r), { aid: 1, pace: 1, diff: 1, laps: r.laps, sky: r.sky, seed: 40 + +r.id[1] }), B = {};
  ok(race.position === slot && race.cars.length === 11, r.id + ' 发车位置不对：' + race.position + '，应该是 ' + slot);
  while (race.state === 'run' && race.t < 1500) { race.step(1 / 120, G.botInput(race, .84, B)); race.ev.length = 0; }
  ok(race.state !== 'run', r.id + ' 没跑完'); if (race.state === 'run') break;
  const q = R.record(day, r, race.result); sum += q.rows.reduce((s, d) => s + R.points(se, q, d), 0);
  eq([...q.rows.map(d => d.driver)].sort(), [...se.grid].sort(), r.id + ' 的名次表人不齐'); eq([q.laps, q.sky], [r.laps, r.sky], r.id + ' 的圈数和天气');
  log.push(`${slot}→${race.finalPos}`);
}
const D = R.drivers(day), T = R.teams(day);
eq([D.reduce((s, d) => s + d.pts, 0), T.reduce((s, t) => s + t.pts, 0)], [sum, sum], '总分对不上'); eq(D.map(d => d.pos), base.map((_, i) => i + 1), '最终排名');
const chk = G.Save || (require('./load')(['save']), G.Save); ok(chk.read(chk.pack({ season: day, past: [], best: {} }, 1, '')).data, '真实的赛季存成文件后读不回来');
if (bad.length === n0) console.log('整季跑完，玩家每站发车→完赛：' + log.join('，') + '。积分榜：' + D.slice(0, 5).map(d => G.DRIVERS[d.id].name + d.pts).join(' '));
console.log(bad.length ? bad.map(t => '   !! ' + t).join('\n') : '赛季规则都对');
process.exit(bad.length ? 1 : 0);
