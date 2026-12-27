/* 赛季规则：下一站、发车顺序、积分榜。只算数据，不碰页面。
   赛季进度 st 是能直接存成 JSON 的对象：{ id 赛季代号, born 开始的时刻, res: { 分站代号: 成绩 }, tries: { 分站代号: 开过几次 } }。
   只存每站的成绩，积分每次现算。 */
"use strict";
(() => {
  const ms = v => (v == null ? null : Math.round(v * 1000) / 1000);
  const Season = (G.Season = {
    fresh: (id, born) => ({ id, born: born || 0, res: {}, tries: {} }),
    of: st => G.SEASONS[st.id],
    /* 下一站，跑完了是 null */
    next: st => Season.of(st).rounds.find(r => !st.res[r.id]) || null,
    done: st => Season.of(st).rounds.filter(r => st.res[r.id]),
    /* 一行成绩算不算完赛：没退赛，并且跑完了规定的圈数 */
    classified: (se, res, q) => q.status === "fin" && res.laps - q.lapsDown >= Math.floor(res.laps * se.full),
    points: (se, res, q) => (Season.classified(se, res, q) ? se.points[q.pos - 1] || 0 : 0),

    /* 积分榜。同分先比第 1 名的次数，再比第 2 名，依次往下；全都一样时，最近一站名次好的在前 */
    drivers(st) {
      const se = Season.of(st),
        A = se.grid.map((id, i) => ({ id, i, team: se.teams.find(t => t.drivers.includes(id)), pts: 0, n: [], last: 99 }));
      for (const r of Season.done(st)) {
        const res = st.res[r.id];
        for (const q of res.rows) {
          const a = A.find(d => d.id === q.driver);
          a.pts += Season.points(se, res, q);
          a.last = q.pos;
          if (Season.classified(se, res, q)) a.n[q.pos] = (a.n[q.pos] || 0) + 1;
        }
      }
      return Season.sort(A);
    },
    /* 车队榜：两辆车的积分相加，同分时两辆车的名次一起比 */
    teams(st) {
      const se = Season.of(st),
        D = Season.drivers(st);
      return Season.sort(
        se.teams.map((team, i) => {
          const M = D.filter(d => d.team === team),
            n = [];
          for (const d of M) d.n.forEach((c, p) => (n[p] = (n[p] || 0) + c));
          return { id: team.id, i, team, n, pts: M.reduce((s, d) => s + d.pts, 0), last: Math.min(...M.map(d => d.last)) };
        }),
      );
    },
    sort(A) {
      const tie = (a, b) => {
        for (let p = 1; p <= Math.max(a.n.length, b.n.length); p++) {
          const d = (b.n[p] || 0) - (a.n[p] || 0);
          if (d) return d;
        }
        return a.last - b.last || a.i - b.i;
      };
      return A.sort((a, b) => b.pts - a.pts || tie(a, b)).map((a, i) => Object.assign(a, { pos: i + 1 }));
    },
    /* 下一站的发车顺序：第 1 站照赛季文件里的，之后按积分榜，前 flip 名倒过来 */
    grid(st) {
      const se = Season.of(st);
      if (!Season.done(st).length) return se.grid.slice();
      const A = Season.drivers(st).map(d => d.id);
      return [...A.slice(0, se.flip).reverse(), ...A.slice(se.flip)];
    },
    /* 某一站的关卡和比赛选项 */
    level(st, r) {
      const se = Season.of(st),
        grid = Season.grid(st).map(id => (id === se.me ? "me" : id));
      return G.shortLevel(
        G.SHORTS.find(l => l.track === r.track),
        { sky: r.sky, grid, pace: se.pace },
      );
    },
    /* 记下一站的成绩，返回存进去的那一份。已经有成绩的站不改 */
    record(st, r, res) {
      if (st.res[r.id]) return st.res[r.id];
      const { laps, sky, diff, seed } = res;
      st.res[r.id] = {
        laps,
        sky,
        diff,
        seed,
        tries: Math.max(1, st.tries[r.id] || 1),
        rows: res.rows.map(q => ({
          driver: q.driver,
          pos: q.pos,
          status: q.status,
          time: ms(q.time),
          gap: ms(q.gap),
          lapsDown: q.lapsDown,
          stops: q.stops,
          best: ms(q.best),
          penalty: q.penalty,
        })),
      };
      delete st.tries[r.id];
      return st.res[r.id];
    },
  });
})();
