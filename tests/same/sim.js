// 跑一批比赛，每一步的全部状态压成指纹，每 5 秒一段。由 run.js 调用
const load = require('../logic/load'); load(); require('../logic/sprint.js'); require('../logic/sim.js');
const { Recorder } = require('./hash'), G = globalThis.G;
const ME = ['x', 'z', 'y', 'psi', 'u', 'v', 'r', 'delta', 'steer', 'gear', 'rpm', 'thr', 'brk', 'ax', 'ay', 'pitch', 'roll', 'heave', 'wheel', 'wheelR', 'flat', 'damage',
  'spin', 'lock', 'slide', 'surf', 'tow', 'boost', 'aero'];
const CAR = ['id', 's', 'n', 'v', 'yaw', 'yr', 'brk', 'thr', 'steer', 'wheel', 'ty', 'life', 'stops', 'out', 'om'];
const RACE = ['t', 'state', 'pAbs', 'position', 'battery', 'rainLevel', 'wet', 'contact', 'heavy', 'lap', 'req', 'pen'];
const take = (o, K) => K.map(k => o[k]);

module.exports = quick => {
  const rec = new Recorder(), H = 1 / 120;
  const watch = (name, r) => {
    let part = -1; return () => {
      const p = Math.floor(r.t / 5); if (p !== part) { part = p; rec.next(name + ' ' + p * 5 + ' 秒'); }
      rec.add('race', take(r, RACE)); rec.add('me', take(r.P, ME)); for (const c of r.cars) rec.add('car', take(c, CAR));
      for (const m of r.msgs) rec.add('msg', [m.who, m.text, m.dur]); r.msgs.length = 0; for (const e of r.ev) rec.add('ev', [e.type, e.v]);
    };
  };
  const end = r => {
    rec.add('end', [r.state, r.reason, r.finalPos, r.margin, r.best, r.passed, r.startPos]);
    for (const q of r.table || []) rec.add('row', [q.pos, q.name, q.num, q.t, q.gap, q.down, q.stops, q.best]);
  };
  // 赛道几何
  for (const id of ['interlagos', 'silverstone', 'yas']) {
    rec.next('赛道 ' + id); const T = G.getTrack(id), p = G.pitLane(id);
    for (const k of Object.keys(T).sort()) if (typeof T[k] === 'number' || ArrayBuffer.isView(T[k])) rec.add(k, [T[k]]);
    for (let z = p.in; z <= p.out; z += 5) rec.add('pit', [p.n(z), ...p.edge(z), p.isCut(z)]);
  }
  // 单圈关：自动驾驶、乱开、不动，各个辅助档
  // 旧提交没有难度表时，用当时的三档
  const diffs = (G.DIFF || [0, 1, 2].map(i => ({ id: i, name: '辅助' + i, aid: i }))).slice().sort((a, b) => a.id - b.id), D = i => ({ aid: diffs[i].aid, pace: diffs[i].pace });
  for (const id of ['br08', 'gb20', 'br16', 'ad21']) for (const d of quick ? [diffs[1]] : diffs) for (const how of quick ? ['bot'] : ['bot', 'wild', 'idle']) {
    const r = G.newRace(G.LEVELS.find(l => l.id === id), D(diffs.indexOf(d))), aid = d.aid, w = watch(`${id} ${d.name} ${how}`, r), T = r.T;
    const pf = G.speedProfile(T, G.profParams(r.sp, r.L.mu * .97 * .85), r.lineK);
    while (r.state === 'run' && r.t < 200) {
      const i = how === 'bot' ? G.autopilot(r.P, pf, r.lineArr, 1, { k: r.lineK, tc: aid === 0, bias: 2 * Math.sin(r.t * .3), vcap: id === 'gb20' ? 55 : 999 })
        : how === 'wild' ? { steer: Math.sin(r.t * .7), thr: 1, brk: r.t % 9 > 8 ? 1 : 0 } : { steer: 0, thr: 0, brk: 0 };
      if (how === 'idle' && r.t > 60) break; i.ers = r.t > 3 && how === 'bot'; r.step(H, i); w(); r.ev.length = 0;
    }
    end(r); if (r.state !== 'run') for (let k = 0; k < 240; k++) { r.coast(H); w(); r.ev.length = 0; }
  }
  // 多圈赛：不同种子、天气、圈数
  const S = quick ? [['sp_int', { sky: 'rain', seed: 3 }], ['br26', { seed: 4 }]] : [];
  if (!quick) {
    for (const id of ['sp_int', 'sp_sil', 'sp_yas']) for (const seed of [1, 2, 3]) S.push([id, { seed, ...D(seed - 1), skill: .86 + seed * .02, laps: seed === 2 ? 8 : 5, tyre: ['S', 'M', 'H'][seed - 1] }]);
    for (const id of ['sp_int', 'sp_sil']) for (const seed of [4, 5]) S.push([id, { seed, sky: 'rain', laps: 5, ...D(seed === 5 ? diffs.length - 1 : 1) }]);
    for (const id of ['br26', 'ad26']) for (const seed of [6, 7]) S.push([id, { seed, ...D(seed === 7 ? diffs.length - 1 : 0), skill: .92 }]);
  }
  for (const [id, o] of S) {
    let w = null, last; const { r } = G.runSprint(id, { ...o, each: q => { if (!w) w = watch(id + ' ' + JSON.stringify(o), q); w(); last = q; } });
    end(last || r); for (let k = 0; k < 240; k++) { r.coast(H); w(); r.ev.length = 0; }
  }
  return rec.close();
};
