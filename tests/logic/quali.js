// 排位赛：两个赛季（12 辆和 22 辆）各查一遍，node quali.js 赛季代号 只查一个。规则、种子、作废和补跑、提前结束、跳过，各难度下名次散不散。不对就以失败退出。加 -v 看每一场
const G = require('./load')(); require('./sprint.js');
const R = G.Season, ID = process.argv.find(a => G.SEASONS[a]), se = G.SEASONS[ID || 's26'], N1 = se.grid.length, N2 = N1 - se.quali.out[0], N3 = N2 - se.quali.out[1], V = process.argv.includes('-v'), bad = [], ok = (c, t) => { if (!c) bad.push(t); }, H = 1 / 120;
const eq = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), `${t}：得到 ${JSON.stringify(a)}，应该是 ${JSON.stringify(b)}`);
const D = n => { const d = G.DIFF.find(q => q.name === n); return { aid: d.aid, pace: d.pace, diff: d.id }; };
if (!ID) { // 每个赛季一个进程，一起跑
  const { spawn } = require('child_process');
  for (const id of Object.keys(G.SEASONS)) { let out = ''; const p = spawn(process.execPath, [__filename, id, ...process.argv.slice(2)]); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', c => { if (c) process.exitCode = 1; process.stdout.write(id + '，' + G.SEASONS[id].grid.length + ' 辆车\n' + out); }); }
  return;
}
const make = (st, r, d) => { const L = R.qualiLevel(st, r); return G.newRace(L, { ...D(d), seed: L.seed }); };
const fresh = born => R.fresh(ID, born || 1.79e12), [r1, r2] = se.rounds, r4 = se.rounds.find(r => r.sky === 'rain');
/* 不开车，直接把计时圈的成绩报上去 */
const laps = (q, ...T) => { for (const t of T) { if (q.state !== 'run') return q; q.timing = true; q.lapTs.push(t); q.score(t); } return q; };
const full = q => { eq(q.result.rows.map(r => r.pos), se.grid.map((_, i) => i + 1), '名次不全'); eq([...q.result.rows.map(r => r.driver)].sort(), [...se.grid].sort(), '人不齐');
  eq(q.result.rows.map(r => r.q.length), se.grid.map((_, i) => i < N3 ? 3 : i < N2 ? 2 : 1), '每节淘汰的人数'); return q.result.rows.find(r => r.me); };

// 赛制：12 辆取前 9、前 6；22 辆取前 16、前 10
{
  const q = make(fresh(), r1, '标准'); eq([q.cars.length, q.pit, q.pl.ty, q.cut, q.field.length, q.spare], [0, null, 'S', N2, N1 - 1, 1], '开场');
  const t9 = q.target; eq(q.field.filter(id => q.rivals[id][0] <= t9).length, N2, '晋级线对应的对手'); eq([q.place(t9), q.place(t9 - .001)], [N2 + 1, N2], '同样的时间，先跑出来的在前');
  laps(q, t9 - .001); eq([q.seg, q.cut, q.field.length, q.spare], [1, N3, N2 - 1, 1], '进 Q2'); laps(q, q.target - .001); eq([q.seg, q.cut, q.field.length], [2, 1, N3 - 1], '进 Q3');
  laps(q, q.target - .5); const me = full(q); eq([q.state, me.pos, me.q.length, q.finalPos], ['win', 1, 3, 1], '比谁都快就是杆位，不再补跑'); ok(/比第 2 名快/.test(q.reason), q.reason);
  const Q3 = q.result.rows.slice(0, N3).map(r => r.q[2]), Q2 = q.result.rows.slice(N3, N2).map(r => r.q[1]), Q1 = q.result.rows.slice(N2).map(r => r.q[0]), up = A => A.every((t, i) => !i || t >= A[i - 1]); ok(up(Q3) && up(Q2) && up(Q1), '同一节里没有按快慢排');
}
{ // 差一点没晋级：自动用掉补跑，第二次还不行就淘汰
  const q = laps(make(fresh(), r1, '标准'), 200); eq([q.state, q.spare, q.seg], ['run', 0, 0], '补跑没有给'); laps(q, 199); const me = full(q); eq([me.pos, me.q, q.state], [N1, [199], 'lose'], 'Q1 最慢'); ok(/秒晋级/.test(q.reason), q.reason);
  const p = laps(make(fresh(), r1, '标准'), 200); laps(p, p.target - 1); eq([p.seg, p.spare], [1, 0], '补跑后晋级'); laps(p, 200); eq(full(p).pos, N2, 'Q2 最慢');
  const w = make(fresh(), r1, '标准'); laps(w, w.target - 1); laps(w, w.target - 1); const t = w.target; laps(w, t + .2, t + .4); eq(w.mine[2], t + .2, 'Q3 两圈取快的'); eq([w.state, full(w).q[2]], ['win', t + .2], 'Q3 补跑后结束');
}
// 提前结束、跳过：没有成绩的排在那一节最后
{ const q = make(fresh(), r1, '标准'); laps(q, q.target - 1); q.retire(); const me = full(q); eq([me.pos, me.q[1]], [N2, null], 'Q2 没有成绩就结束'); const t = q.t; q.retire(); eq(q.t, t, '结束两次'); }
{ const st = fresh(), q = make(st, r1, '标准'), res = q.skip(), me = full(q); eq([me.pos, me.q], [N1, [null]], '跳过'); const s = R.recordQuali(st, r1, res); eq([s.tries, s.rows[N1 - 1].driver, R.grid(st, r1)[N1 - 1]], [0, 'V26', 'V26'], '跳过的记录');
  R.recordQuali(st, r1, laps(make(fresh(), r1, '标准'), 1).result || { rows: [] }); eq(st.quali[r1.id].tries, 0, '定了的成绩又被改了'); ok(JSON.stringify(JSON.parse(JSON.stringify(st))) === JSON.stringify(st), '不能直接存成 JSON');
  eq(R.level(st, r1).sprint.grid[N1 - 1], 'me', '正赛最后一位发车'); eq(R.grid(st, r2), null, '没排位就有发车顺序'); }

// 种子：重开得到同一批对手成绩和天气；换赛季、换站就不同；玩家换难度，对手之间的先后不变
{ const a = make(fresh(), r1, '标准'), b = make(fresh(), r1, '标准'); eq(a.rivals, b.rivals, '重开换了对手成绩'); ok(JSON.stringify(a.rivals) !== JSON.stringify(make(fresh(1.8e12), r1, '标准').rivals), '换了赛季，对手成绩还一样');
  eq(make(fresh(), r1, '进阶').field, make(fresh(), r1, '硬核').field, '同一种节奏，对手先后应该一样');
  let wet = 0; for (let i = 0; i < 200; i++) wet += R.qualiLevel(fresh(1e12 + i * 3.7e9), r4).sky === 'rain'; ok(wet > 70 && wet < 130, '变天的站，200 次里湿地 ' + wet + ' 次'); eq(R.qualiLevel(fresh(), r1).sky, undefined, '干地的站不该下雨');
  // 快慢和正赛的快慢表一致
const sum = {}, N = 80; for (let i = 0; i < N; i++) { const q = make(fresh(1e12 + i * 7.7e9), r1, '标准'); for (const id in q.rivals) sum[id] = (sum[id] || 0) + q.rivals[id][2] / q.trace[q.T.N] / N; }
  const d = Object.keys(se.pace).map(id => sum[id] - se.pace[id]), m = d.reduce((x, y) => x + y) / d.length; ok(d.every(x => Math.abs(x - m) < .0015), '对手平均快慢和正赛的快慢表对不上：' + d.map(x => (x - m).toFixed(4))); }

// 出界：整辆车冲出路肩才作废，放回起跑点再来；第二次就结束
{ const q = make(fresh(), r1, '标准'), T = q.T, B = {}; while (!q.timing) q.step(H, G.botInput(q, .85, B)); q.ev.length = 0; const at = q.pAbs, i = q.P.loc.i;
  q.P.place(at, T.hw[i] + q.hwCar + 1.9, 60); q.step(H, { steer: 0, thr: 1, brk: 0 }); ok(q.timing, '还压着路肩就作废了'); q.P.place(at, T.hw[i] + q.hwCar + 2.4, 60); q.step(H, { steer: 0, thr: 1, brk: 0 });
  ok(!q.timing && q.spare === 0 && q.voids === 1 && q.pAbs === T.len + q.start && q.ev.some(e => e.type === 'quali' && /作废/.test(e.v.text)), '作废后没有回到起跑点'); while (!q.timing) q.step(H, G.botInput(q, .85, B)); ok(q.t - q.lapT0 < H * 2 && q.battery === 1 && q.P.damage === 0, '补跑没有重新计时');
  q.P.place(q.pAbs, -(T.hw[q.P.loc.i] + q.hwCar + 3), 60); q.step(H, { steer: 0, thr: 1, brk: 0 }); eq([q.state, full(q).pos], ['lose', N1], '没有补跑了还能继续'); ok(/没有有效成绩/.test(q.reason), q.reason); }
// 停着不动：慢太多自动放弃，不会没完没了
{ const q = make(fresh(), r1, '标准'); while (q.state === 'run' && q.t < 400) q.step(H, { steer: 0, thr: 0, brk: 1 }); ok(q.state === 'run' && q.t >= 400 || full(q).pos === N1, '停着不动'); }

/* 真的开：自动驾驶按 120 赫兹跑完，看名次、用时和计时准不准 */
const drive = (q, sk) => { const B = {}; while (q.state === 'run' && q.t < 900) { q.step(H, G.botInput(q, sk, B)); q.ev.length = 0; if (!isFinite(q.P.x)) { bad.push('坐标坏了'); break; } } return q; };
/* 每档各跑三站，水平从低到高。站点固定，三个赛季的数字才能互相比；新赛道由 season22.js 跑 */
for (const [name, skills] of [['新手', [.74, .77, .82]], ['标准', [.78, .83, .87]], ['进阶', [.84, .895, .92]], ['硬核', [.84, .91, .94]]]) {
  const P = skills.map(sk => { const st = fresh(), out = []; for (const r of ['r1', 'r2', 'r4'].map(i => se.rounds.find(q => q.id === i))) { const q = drive(make(st, r, name), sk); if (q.state === 'run') { bad.push(name + r.id + ' 没跑完'); break; } full(q); ok(q.lapTs.length + q.voids <= 4, '超过 4 圈'); R.recordQuali(st, r, q.result); st.res[r.id] = { rows: [] }; out.push(q.finalPos); if (V) console.log(name, sk, r.id, q.t.toFixed(0) + ' 秒', q.reason, q.lapTs.map(G.fmtLap).join(' '), '作废' + q.voids, q.result.sky); } return out; });
  console.log(name + '排位，由慢到快三种水平，各三站：' + P.map((A, i) => skills[i] + ' 第 ' + A.join('、')).join('；')); const m = P.map(A => A.reduce((a, b) => a + b) / A.length);
  ok(m[0] > m[1] && m[1] > m[2], name + ' 开得好反而排得后'); ok(m[1] > 1.5 && m[1] < N1 - .5, name + ' 中等水平总是杆位或总是垫底：' + P[1]); ok(m[0] > N1 * .66 && m[2] < N1 / 3, name + ' 太慢或太快时名次拉不开');
}
console.log(bad.length ? bad.map(t => '   !! ' + t).join('\n') : '排位赛规则都对'); process.exit(bad.length ? 1 : 0);
