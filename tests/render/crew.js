// 进站人员有没有互相穿过去：node crew.js 关卡 档位 [对手车队]
// 从车进维修区到开走后 2 秒，每 1/60 秒把每个人看成一串球，量两两重叠多深。超过 LIM 米（默认 0.06）就以失败退出
// 只算到了位置以后的。从车库走出来和走回去的路上会互相擦到，只报个数
const E = require("./env");
require("../logic/sprint");
const [, , id = "sp_int", q0 = "3", team] = process.argv,
  LIM = +(process.env.LIM || 0.06);
(async () => {
  const { r } = E.renderer(64, 36),
    Q = G.QUALITY[+q0],
    L0 = G.find(id),
    L = L0.sprint ? G.shortLevel(L0, {}) : L0,
    R = G.newRace(L, { aid: 1, seed: 2 }),
    X = await G.loadLevel(L, Q),
    V = new G.View(r, R, Q, X),
    pp = V.w.crew,
    put = pp.put.bind(pp),
    B = {},
    S = [];
  V.resize(64, 36, 1);
  // [骨头, 沿骨头往下多远, 半径]
  const BALL = [
    [3, -0.14, 0.14],
    [2, -0.06, 0.13],
    [1, -0.06, 0.12],
    [0, 0, 0.13],
    ...[4, 7].flatMap(a => [[a, 0.15, 0.05], [a + 1, 0, 0.05], [a + 1, 0.13, 0.04], [a + 2, 0.05, 0.04]]),
    ...[10, 13].flatMap(a => [[a, 0.2, 0.07], [a + 1, 0, 0.06], [a + 1, 0.2, 0.05], [a + 2, 0.03, 0.05]]),
  ];
  pp.put = (i, p, F, k) => {
    put(i, p, F, k);
    S[i] = BALL.map(([b, d, rad]) => {
      const f = pp.fr,
        c = b * 12,
        q = [0, 1, 2].map(j => (f[c + j] - f[c + 6 + j] * d) * k);
      return [0, 1, 2].map(j => F[j] + F[3 + j] * q[0] + F[6 + j] * q[1] + F[9 + j] * q[2]).concat(rad * k);
    });
  };
  while (R.t < 6) R.step(1 / 120, G.botInput(R, 0.9, B));
  const T = R.T,
    P = R.pit;
  R.P.u = 22;
  let c = null;
  if (team) {
    R.pAbs = T.len + P.box(+team) - 80;
    c = R.cars.find(k => k.team === +team);
    c.s = T.len + P.box(+team) - 60;
    c.n = P.n(P.box(+team) - 60);
    c.v = 20;
    R.enter(c, P.box(+team) - 60);
    c.pit.to = "S";
  } else {
    R.pAbs = T.len + P.box(3) - 60;
    R.req = "S";
  }
  R.enter(R.pl, team ? P.box(+team) - 80 : P.box(3) - 60);
  const worst = {},
    who = () => (team ? c : R.pl).pit;
  let gone = 0,
    n = 0,
    last = "";
  while (gone < 2 && n++ < 60 * 30) {
    for (let i = 0; i < 2; i++) R.step(1 / 120, G.botInput(R, 0.9, B));
    R.ev.length = 0;
    V.skip = true;
    V.render(1 / 60);
    const p = who();
    if (!p || p.st === 3) gone += 1 / 60;
    if (p && p.st < 2 && !V.w.crew.who.some(w => w.on)) continue;
    last = !p ? "走后" : p.st < 2 ? "进站" : p.st === 2 ? "停车 " + p.t.toFixed(2) + "/" + p.dur.toFixed(2) : "离开 " + gone.toFixed(2);
    const on = S.map((s, i) => (pp.who[i].on ? i : -1)).filter(i => i >= 0);
    for (let a = 0; a < on.length; a++)
      for (let b = a + 1; b < on.length; b++) {
        const A = S[on[a]],
          C = S[on[b]];
        if (Math.hypot(A[3][0] - C[3][0], A[3][2] - C[3][2]) > 2.2) continue;
        let m = 0;
        for (const x of A) for (const y of C) m = Math.max(m, x[3] + y[3] - Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]));
        const sq = [V.w.sqMe, ...V.w.sqO].find(q => on[a] >= q.row && on[a] < q.row + q.n),
          k = (sq && sq.out < 1 ? "走动 " : "") + on[a] + "-" + on[b],
          w = worst[k];
        if (m > 0 && (!w || m > w.m)) worst[k] = { m, when: last, out: V.w.sqMe.out };
      }
  }
  const L1 = Object.entries(worst).sort((a, b) => b[1].m - a[1].m),
    nm = i => {
      const g = [V.w.sqMe, ...V.w.sqO].find(q => i >= q.row && i < q.row + q.n);
      return g ? g.roles[i - g.row].k + (g.roles[i - g.row].r == null ? "" : "前后"[g.roles[i - g.row].r]) + (g.roles[i - g.row].s > 0 ? "右" : "左") : "门口" + i;
    };
  const at = L1.filter(e => e[0][0] !== "走");
  for (const [k, w] of at.slice(0, 20)) console.log(k.split("-").map(nm).join(" 和 "), (w.m * 100).toFixed(1) + " 厘米", w.when);
  const bad = at.filter(e => e[1].m > LIM).length;
  const mv = L1.length - at.length;
  console.log(`共 ${n} 步，到位以后重叠超过 ${LIM * 100} 厘米的有 ${bad} 对；从车库走出来、走回去的路上碰到过的有 ${mv} 对（不算失败）`);
  process.exit(bad ? 1 : 0);
})().catch(e => {
  console.log(e.stack.slice(0, 2000));
  process.exit(1);
});
