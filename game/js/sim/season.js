/* 赛季规则：下一站、发车顺序、积分榜。只算数据，不碰页面。
   赛季进度 st 是能直接存成 JSON 的对象：{ id 赛季代号, born 开始的时刻, res: { 分站代号: 正赛成绩 }, tries: { 分站代号: 正赛开过几次 },
   quali: { 分站代号: 排位赛成绩 }, qtries: { 分站代号: 排位赛开过几次 } }。
   只存每站的成绩，积分每次现算。 */
"use strict";
(() => {
  const ms = v => (v == null ? null : Math.round(v * 1000) / 1000);
  const Season = (G.Season = {
    fresh: (id, born) => ({ id, born: born || 0, res: {}, tries: {}, quali: {}, qtries: {} }),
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
    /* 某一站的发车顺序，就是排位赛的名次。还没跑排位赛是 null */
    grid: (st, r) => (st.quali[r.id] ? st.quali[r.id].rows.map(q => q.driver) : null),
    /* 现在新开的是哪个赛季 */
    open: () => Object.keys(G.SEASONS).find(id => !G.SEASONS[id].closed),
    /* 旧赛季怎么换成现在的：一场都没跑过的重新开；跑到一半、并且新赛季写了能接的，成绩原样带过去。
       跑完的、接不过去的返回 null，照旧赛季跑完 */
    move(st, id) {
      if (!Season.of(st).closed) return null;
      if (!Season.done(st).length && !Object.keys(st.quali).length) return Season.fresh(id, st.born);
      return Season.next(st) && (G.SEASONS[id].takes || []).includes(st.id) ? Object.assign({}, st, { id }) : null;
    },
    /* 各车手的停车位编号。没写的赛季用 sprint.js 里的 */
    box(se) {
      if (se.teams.some(t => t.box == null)) return undefined;
      const o = {};
      for (const t of se.teams) for (const id of t.drivers) o[id] = t.box;
      return o;
    },
    short: r => G.SHORTS.find(l => l.track === r.track),
    /* 某一站的关卡和比赛选项 */
    level(st, r) {
      const se = Season.of(st),
        grid = Season.grid(st, r).map(id => (id === se.me ? "me" : id));
      const L = G.shortLevel(Season.short(r), { sky: r.sky, grid, pace: se.pace, box: Season.box(se), dense: se.dense });
      return se.adapt ? Object.assign({}, L, { sprint: Object.assign({}, L.sprint, { ease: Season.ease(st, L.sprint.ease) }) }) : L;
    },
    /* 正赛里各种节奏的对手整体放慢多少：照玩家同一种节奏下最近一站的快慢调一点，进场时就定好。
       赛季没写 adapt、还没跑过、或者成绩里没有 form（旧存档、退赛）时，就是短赛原来的 ease */
    ease(st, ease) {
      const { mid, gain, band } = Season.of(st).adapt,
        form = Season.form(st, "res");
      return band.map(([up, down], i) => {
        const e = ease ? ease[i] : 0;
        return form[i] == null ? e : e + G.clamp((form[i] - mid) * gain, -up, down);
      });
    },
    /* 同一种对手节奏下，玩家最近一次有多快。part 是 quali 或 res */
    form(st, part) {
      const form = {};
      for (const p of Season.of(st).rounds) {
        const w = st[part][p.id];
        if (w && w.form != null) form[G.diff(w.diff).pace] = w.form;
      }
      return form;
    },
    /* 某一站排位赛的关卡。种子由赛季的 born 和分站代号里的数字定死，重开不会换一批对手成绩，也不会换天气 */
    qualiLevel(st, r) {
      const se = Season.of(st),
        q = se.quali,
        seed = (Math.imul(st.born % 2147483647, 31) + +r.id.slice(1) * 7919) | 0,
        wet = r.sky === "rain" && G.rng(seed ^ 0x5bd1)() < q.wet[0],
        L = G.shortLevel(Season.short(r), { sky: wet ? "rain" : "dry", grid: ["me"], pace: se.pace }),
        sprint = Object.assign({}, L.sprint, {
          rivals: se.grid.filter(id => id !== se.me),
          roll: { at: q.at, u: 60, gap: [0] },
          ty: { me: "S" }, // 湿地会自动换成半雨胎
          noPit: true,
          mustPit: false,
          wearLaps: 1e6,
          wx: [wet ? [0, q.wet[1], q.wet[2]] : [0, 0, 0]],
        });
      return Object.assign({}, L, { quali: q, seed, form: Season.form(st, "quali"), sprint });
    },
    /* 记下排位赛的成绩，返回存进去的那一份。已经有成绩的不改 */
    recordQuali(st, r, res) {
      if (st.quali[r.id]) return st.quali[r.id];
      const { sky, diff, seed, form } = res;
      st.quali[r.id] = {
        sky,
        diff,
        seed,
        form,
        tries: st.qtries[r.id] || 0, // 0 是没有跑
        rows: res.rows.map(q => ({ driver: q.driver, pos: q.pos, q: q.q })),
      };
      delete st.qtries[r.id];
      return st.quali[r.id];
    },
    /* 记下一站的成绩，返回存进去的那一份。已经有成绩的站不改 */
    record(st, r, res) {
      if (st.res[r.id]) return st.res[r.id];
      const { laps, sky, diff, seed, form } = res;
      st.res[r.id] = {
        laps,
        sky,
        diff,
        seed,
        ...(form == null ? {} : { form }),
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
