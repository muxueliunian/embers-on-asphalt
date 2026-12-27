// 22 辆车的赛季：用自动驾驶跑完一整季，每站一个进程。查排位、发车、维修区里有没有叠车或堵死、成绩能不能存。不对就以失败退出
// node season22.js [难度编号 水平 种子 赛季]，默认标准档 0.84。换赛季代号可以和 12 辆车的比，只看结果，不查维修区
const G = require('./load')(); require('./sprint.js');
const [, , dn = '1', sk = '.84', sd = '1', id = G.Season.open(), one] = process.argv;
const R = G.Season, se = G.SEASONS[id], D = G.diff(+dn), H = 1 / 120, N = se.grid.length, born = 1e12 + sd * 7.7e9;

/* 一站：排位加正赛，结果打成一行 JSON */
if (one) {
  const r = se.rounds.find(q => q.id === one), st = R.fresh(id, born), bad = [], o = { aid: D.aid, pace: D.pace, diff: D.id }, A = {}, B = {};
  const QL = R.qualiLevel(st, r), Q = G.newRace(QL, { ...o, seed: QL.seed });
  while (Q.state === 'run' && Q.t < 900) { Q.step(H, G.botInput(Q, +sk, A)); Q.ev.length = 0; }
  R.recordQuali(st, r, Q.result);
  const slot = R.grid(st, r).indexOf(se.me) + 1, L = R.level(st, r), race = G.newRace(L, { ...o, laps: r.laps, sky: r.sky, seed: 40 + +r.id.slice(1) + sd * 100 }), T = race.T, still = {}, t1 = {};
  if (race.position !== slot || race.cars.length !== N - 1) bad.push('发车位置不对：' + race.position + '，应该是 ' + slot);
  let lap = 0, box = 0, road = 0, most = 0, k = 0;
  while (race.state === 'run' && race.t < 1500) {
    race.step(H, G.botInput(race, +sk, B)); race.ev.length = 0;
    for (const c of race.cars) {
      still[c.id] = c.v < 1.5 && race.t > 5 && !c.out && !(c.pit && c.pit.st === 2) ? (still[c.id] || 0) + H : 0;
      if (still[c.id] > 15 && still[c.id] < 15 + H * 1.5) bad.push(c.id + ' 在第 ' + race.t.toFixed(0) + ' 秒停了 15 秒' + (c.pit ? '，维修区里' : ''));
      if (!t1[c.id] && c.s >= T.len) t1[c.id] = race.t;
    }
    if (k++ & 3) continue;
    const P = race.all.filter(c => !c.out); most = Math.max(most, P.filter(c => c.pit).length);
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j]; if (Math.abs(race.wrap(a.s - b.s)) > 4.8 || Math.abs(a.n - b.n) > 1.7) continue;
      if (a.pit && b.pit) { lap += H * 4; if (a.pit.st === 2 && b.pit.st === 2) box += H * 4; }
      else if (!a.pit && !b.pit && !a.me && !b.me && Math.abs(a.yaw) < .2 && Math.abs(b.yaw) < .2) road += H * 4;
    }
  }
  if (race.state === 'run') bad.push('没跑完');
  else for (const q of race.table) if (!q.stops && !q.me && q.down < 50) bad.push(q.name + ' 没有进站');
  if (se.dense) { // 单位是车秒。以前同队两车会停在同一个位置上，22 辆车一起进站时接近 100
    if (lap > 12) bad.push(`维修区里叠了 ${lap.toFixed(1)} 车秒`); if (box > .5) bad.push(`两辆车同时停在一个车位上 ${box.toFixed(1)} 车秒`); if (road > 2.5) bad.push(`赛道上叠了 ${road.toFixed(1)} 车秒`);
  }
  console.log(JSON.stringify({ quali: st.quali[r.id], res: race.result, slot, margin: race.margin, hit: race.contact, lap, road, most, bad }));
  process.exit(0);
}

const { spawn } = require('child_process'), out = {}, queue = se.rounds.map(r => r.id); let fail = 0;
const ok = (c, t) => { if (!c) { fail++; console.log('   !! ' + t); } };
const next = () => { const rid = queue.shift(); if (!rid) return;
  let s = ''; const p = spawn(process.execPath, [__filename, dn, sk, sd, id, rid]); p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { s += d; });
  p.on('close', () => { try { out[rid] = JSON.parse(s); } catch (e) { ok(0, rid + ' ' + s.slice(-800)); } if (Object.keys(out).length === se.rounds.length) done(); else next(); }); };
for (let i = 0; i < Math.min(4, require('os').cpus().length); i++) next();

function done() {
  const st = R.fresh(id, born), eq = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), t); let sum = 0;
  if (id === R.open()) {
    eq([N, se.teams.length, se.quali.out], [22, 11, [6, 6]], '不是 11 队 22 辆车'); ok(new Set(se.teams.map(t => t.box)).size === 11 && se.teams.every(t => t.box >= 0 && t.box < 11), '停车位有重复的'); ok(se.teams.find(t => t.drivers.includes(se.me)).box === 3, '玩家的车队要在 3 号车位');
    ok(G.SHORTS.every(l => !l.sprint.dense && !l.sprint.box) && !R.level({ quali: { r1: { rows: G.SEASONS.s26.grid.map(driver => ({ driver })) } }, id: 's26' }, G.SEASONS.s26.rounds[0]).sprint.dense, '短赛或旧赛季用上了 22 辆车的规则');
  }
  for (const r of se.rounds) {
    const o = out[r.id]; for (const b of o.bad) ok(0, r.id + '：' + b); if (!o.res) return process.exit(1);
    st.quali[r.id] = o.quali; const q = R.record(st, r, o.res); sum += q.rows.reduce((s, d) => s + R.points(se, q, d), 0);
    eq([[...q.rows.map(d => d.driver)].sort(), [...o.quali.rows.map(d => d.driver)].sort()], [[...se.grid].sort(), [...se.grid].sort()], r.id + ' 的名次表人不齐');
  }
  const P = R.drivers(st), M = R.teams(st); eq([P.reduce((s, d) => s + d.pts, 0), M.reduce((s, t) => s + t.pts, 0)], [sum, sum], '总分对不上');
  require('./load')(['save']); const f = G.Save.pack({ season: st, past: [], best: {} }, 1, ''); ok(G.Save.read(f).data, '存成文件后读不回来');
  const O = se.rounds.map(r => out[r.id]), me = P.find(d => d.id === se.me);
  console.log(`${id}，${N} 辆车，${D.name} ${sk}：发车→完赛 ` + O.map(o => `${o.slot}→${o.res.rows.find(q => q.me).pos}`).join('，') + `。年度第 ${me.pos}，${me.pts} 分；第一是${G.DRIVERS[P[0].id].name}`);
  console.log('  领先或落后第一（秒）' + O.map(o => o.margin.toFixed(1)).join(' ') + '；碰到我 ' + O.map(o => o.hit).join(' ') + ' 次；维修区同时最多 ' + Math.max(...O.map(o => o.most)) + ' 辆，叠车 ' + O.map(o => o.lap.toFixed(1)).join(' ') + ` 车秒；存档文件 ${(f.length / 1024).toFixed(0)} KB`);
  process.exit(fail ? 1 : 0);
}
