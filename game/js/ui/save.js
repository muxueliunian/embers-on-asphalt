/* 存档：格式、旧格式升级、浏览器里的存取、存档文件的打包和检查。加载时不碰页面，能在 Node 里测。
   规则见 docs/architecture.md 的“存档”。 */
"use strict";
(() => {
  const VER = 3, // 格式版本。改格式就加 1，并在 UP 里加一段，旧的段落不删
    KEY = "lastkm.v1"; // 键名里的 v1 是老名字，不是版本号，改了会丢玩家的成绩
  /* 第 0 版的 at 是关卡序号，按当时的顺序换成代号。这张表写死，以后加关卡也不改 */
  const OLD = "br08 gb20 br16 ad21 br26 ad26 sp_int sp_sil sp_yas".split(" ");
  const defaults = () => ({
    aid: 1,
    auto: 0,
    sens: 1,
    line: 1,
    snd: 1,
    bgm: 0.7,
    cam: 1,
    halo: 0,
    fov: 1,
    sh: 0,
    sz: 0,
    steer: "touch",
    rum: 1,
    keysSeen: 0,
    keysPit: 0,
    sl: 5,
    sw: "dry",
    st: "auto",
    gc: 0,
    gq: "auto",
    fps: 0,
    best: {},
    season: null,
    past: [],
    seen: {},
    at: 0,
    atId: OLD[0],
    v: VER,
  });
  const plain = o => !!o && typeof o === "object" && !Array.isArray(o);
  const withQuali = se => Object.assign({ quali: {}, qtries: {} }, se);
  /* UP[n] 把第 n 版改成第 n + 1 版。浏览器存档和存档文件都走这里，文件里只有一部分字段，所以要能容忍缺字段 */
  const UP = [
    o => {
      o.atId = OLD[o.at] || OLD[0];
    },
    /* 第 2 版加了排位赛。跑过的站保持原样、没有排位成绩，还没跑的站从下一站起先排位 */
    o => {
      if (plain(o.season)) o.season = withQuali(o.season);
    },
    /* 第 3 版的正赛成绩多了 form。以前跑的站没有，下一站的对手就不迁就 */
    () => {},
  ];
  const upgrade = o => {
    let v = Number.isInteger(o.v) && o.v >= 0 ? o.v : 0;
    for (; v < VER; v++) UP[v](o);
    o.v = v; // 比这里新的存档保留它自己的版本号
    return o;
  };
  /* 原文 → 存档。读不出来时 bad 为真，调用的人先备份原文。不认识的字段原样留着 */
  const parse = raw => {
    if (raw == null) return { S: defaults() };
    let o = null;
    try {
      o = JSON.parse(raw);
    } catch (e) {}
    if (!plain(o)) return { S: defaults(), bad: true };
    let bad = false;
    for (const k of ["best", "seen"])
      if (o[k] !== undefined && !plain(o[k])) {
        delete o[k];
        bad = true;
      }
    return { S: Object.assign(defaults(), upgrade(o)), bad };
  };

  /* ---------- 检查。从文件或浏览器里读到的赛季和成绩都要过这里，逐项照抄成新对象，格式不对就抛错 ---------- */
  const need = (ok, t) => {
    if (!ok) throw new Error(t || "damaged");
  };
  const num = (v, a, b) => {
    need(Number.isFinite(v) && v >= a && v <= b);
    return v;
  };
  const int = (v, a, b) => {
    need(Number.isInteger(v));
    return num(v, a, b);
  };
  const opt = (v, a, b) => (v == null ? null : num(v, a, b));
  const diffOf = v => {
    need(G.DIFF.some(d => d.id === v), "newer");
    return v;
  };
  const bestOk = (k, b) =>
    /^[a-z][a-z0-9_]{1,30}(@\d{1,2})?$/.test(k) && plain(b) && Number.isFinite(b.score) && typeof b.text === "string" && b.text.length <= 60;
  /* 文件里有一条不对就整份不收；浏览器里自己的成绩只丢坏的那一条 */
  const cleanBest = (o, lax) => {
    need(plain(o));
    const out = {};
    for (const [k, b] of Object.entries(o)) {
      if (bestOk(k, b)) out[k] = { score: b.score, text: b.text };
      else need(lax);
    }
    return out;
  };
  const cleanRound = (se, o) => {
    need(plain(o) && Array.isArray(o.rows) && o.rows.length === se.grid.length);
    const seen = new Set(),
      laps = int(o.laps, 1, 99);
    need(o.sky === "dry" || o.sky === "rain");
    const form = opt(o.form, -1, 10);
    return {
      laps,
      sky: o.sky,
      diff: diffOf(o.diff),
      seed: num(o.seed, -1e10, 1e10),
      ...(form == null ? {} : { form }), // 可选：退赛的和以前跑的站没有
      tries: int(o.tries, 1, 1e4),
      rows: o.rows.map((q, i) => {
        need(plain(q) && se.grid.includes(q.driver) && !seen.has(q.driver) && q.pos === i + 1);
        need(q.status === "fin" || q.status === "dnf");
        seen.add(q.driver);
        return {
          driver: q.driver,
          pos: q.pos,
          status: q.status,
          time: opt(q.time, 0, 1e5),
          gap: opt(q.gap, -1e5, 1e5),
          lapsDown: int(q.lapsDown, 0, laps),
          stops: int(q.stops, 0, 99),
          best: opt(q.best, 0, 1e5),
          penalty: num(q.penalty, 0, 1e4),
        };
      }),
    };
  };
  /* 排位赛的一份成绩。q 是参加过的每一节的圈速，null 是那一节没有有效成绩；节数从名次表的前面往后只减不增 */
  const cleanQuali = (se, o) => {
    need(plain(o) && Array.isArray(o.rows) && o.rows.length === se.grid.length);
    need(o.sky === "dry" || o.sky === "wet");
    const seen = new Set();
    let n = se.quali.out.length + 1;
    return {
      sky: o.sky,
      diff: diffOf(o.diff),
      seed: num(o.seed, -1e10, 1e10),
      form: opt(o.form, -1, 10),
      tries: int(o.tries, 0, 1e4),
      rows: o.rows.map((q, i) => {
        need(plain(q) && se.grid.includes(q.driver) && !seen.has(q.driver) && q.pos === i + 1);
        need(Array.isArray(q.q) && q.q.length >= 1 && q.q.length <= n);
        seen.add(q.driver);
        n = q.q.length;
        return { driver: q.driver, pos: q.pos, q: q.q.map(t => opt(t, 0, 1e4)) };
      }),
    };
  };
  const cleanSeason = o => {
    if (o == null) return null;
    if (plain(o)) o = withQuali(o); // 旧版页面打开过第 2 版存档的话，会留着版本号、丢掉排位赛
    need(plain(o) && typeof o.id === "string" && ["res", "tries", "quali", "qtries"].every(k => plain(o[k])));
    need(Object.hasOwn(G.SEASONS, o.id), "newer");
    const se = G.SEASONS[o.id],
      ids = se.rounds.map(r => r.id),
      st = { id: o.id, born: num(o.born, 0, 8e15), res: {}, tries: {}, quali: {}, qtries: {} };
    for (const part of [o.res, o.tries, o.quali, o.qtries]) for (const k of Object.keys(part)) need(ids.includes(k), "newer");
    // 要一站接一站。接过旧赛季的不查：新加的站插在前面，旧的站已经跑过，中间会有空
    const inRow = i => !i || !!st.res[ids[i - 1]] || !!se.takes;
    ids.forEach((k, i) => {
      for (const T of ["tries", "qtries"]) if (o[T][k] !== undefined) st[T][k] = int(o[T][k], 0, 1e4);
      if (o.quali[k] !== undefined) {
        need(inRow(i)); // 前一站跑完才轮到这一站排位
        st.quali[k] = cleanQuali(se, o.quali[k]);
      }
      if (o.res[k] === undefined) return;
      need(inRow(i));
      st.res[k] = cleanRound(se, o.res[k]);
    });
    return st;
  };
  const cleanPast = A => {
    need(Array.isArray(A) && A.length <= 200);
    return A.map(p => {
      need(plain(p) && typeof p.id === "string" && /^\w{1,20}$/.test(p.id) && Number.isFinite(p.end));
      need(Array.isArray(p.diffs) && p.diffs.length <= 40);
      return { id: p.id, end: p.end, pos: int(p.pos, 1, 99), pts: num(p.pts, 0, 1e5), diffs: p.diffs.map(diffOf) };
    });
  };
  /* 进度：赛季、以前的赛季、最好成绩。存档文件只带这些，画质、转向这类设置留在各自的设备上 */
  const progress = S => ({ season: S.season || null, past: S.past || [], best: S.best });
  const cleanProgress = o => {
    need(plain(o));
    return { season: cleanSeason(o.season), past: cleanPast(o.past || []), best: cleanBest(o.best || {}) };
  };

  /* ---------- 存档文件 ---------- */
  const APP = "embers-on-asphalt",
    MAX = 2e6; // 字节。正常的存档几十 KB
  const pack = (S, now, stamp) => JSON.stringify({ app: APP, kind: "save", v: VER, savedAt: now, stamp, data: progress(S) }, null, 1);
  const ERR = {
    empty: "这个文件是空的。",
    big: "这个文件太大了，不是《胎痕未冷》的存档。",
    json: "这个文件读不出来，可能没有下载完整，或者被改过。",
    foreign: "这不是《胎痕未冷》的存档。",
    newer: "这份存档来自更新的版本。先刷新网页，更新游戏后再读。",
    damaged: "这份存档的内容不完整，或者被改过。",
  };
  /* 文件原文 → { data, savedAt, stamp } 或 { err, text }。只当数据解析，里面的东西不会被执行 */
  const read = text => {
    const no = k => ({ err: k, text: ERR[k] + "现在的进度没有改动。" });
    if (typeof text !== "string" || !text.trim()) return no("empty");
    if (text.length > MAX) return no("big");
    let o;
    try {
      o = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (e) {
      return no("json");
    }
    if (!plain(o) || o.app !== APP || o.kind !== "save") return no("foreign");
    if (!Number.isInteger(o.v) || o.v < 1) return no("damaged");
    if (o.v > VER) return no("newer");
    try {
      need(plain(o.data) && plain(o.data.best) && o.data.season !== undefined);
      const at = Number.isFinite(o.savedAt) && Math.abs(o.savedAt) < 8e15 ? o.savedAt : null;
      return { data: cleanProgress(upgrade(Object.assign({}, o.data, { v: o.v }))), savedAt: at, stamp: typeof o.stamp === "string" ? o.stamp.slice(0, 60) : "" };
    } catch (e) {
      return no(e.message === "newer" ? "newer" : "damaged");
    }
  };
  /* 读入的进度和现有的合并：赛季换成文件里的，最好成绩和以前的赛季两边都留，同一项留更好的 */
  const merge = (S, d) => {
    const best = Object.assign({}, S.best);
    for (const k in d.best) if (!best[k] || d.best[k].score > best[k].score) best[k] = d.best[k];
    const past = (S.past || []).slice();
    for (const p of d.past) if (!past.some(q => q.id === p.id && q.end === p.end)) past.push(p);
    return { season: d.season, past: past.sort((a, b) => a.end - b.end), best };
  };

  /* 浏览器存档。S 是全局共用的一份，改完调 save() */
  class Store {
    constructor(ls) {
      this.ls = ls;
      this.ok = true; // 浏览器有没有让我们存
      this.note = "";
      this.found = false; // 这次打开找回了丢掉的赛季
      const raw = this.get(KEY),
        r = parse(raw);
      this.S = r.S;
      let bad = r.bad;
      for (const [k, f] of [["season", cleanSeason], ["past", cleanPast], ["best", o => cleanBest(o, true)]])
        if (this.S[k] != null) {
          try {
            const n = f(this.S[k]);
            if (k === "best" && Object.keys(n).length < Object.keys(this.S.best).length) bad = true;
            this.S[k] = n;
          } catch (e) {
            this.S[k] = k === "past" ? [] : k === "best" ? {} : null;
            bad = true;
          }
        }
      if (bad) {
        this.put(KEY + ".bad", raw);
        this.note = "浏览器里的存档有一部分读不出来，原文已经另存一份，读得出的部分照常使用。";
      }
      this.rescue();
    }
    /* 2026-12-28 之前的版本，旧赛季接到新赛程以后，第二次打开会当成坏存档，赛季就不见了，原文在 .bad 里。
       现在的赛季还没跑过时，把它找回来。找回以后原文挪到 .old，免得以后又找一次 */
    rescue() {
      const ran = st => !!st && Object.keys(st.res).length + Object.keys(st.quali).length > 0,
        raw = this.get(KEY + ".bad");
      if (!raw || ran(this.S.season)) return;
      try {
        const st = cleanSeason(upgrade(JSON.parse(raw)).season);
        if (!ran(st) || !this.put(KEY + ".old", raw)) return;
        this.S.season = st;
        this.save();
        this.put(KEY + ".bad", "");
        this.note = "上次没读出来的赛季已经找回来了。";
        this.found = true;
      } catch (e) {}
    }
    get(k) {
      try {
        return this.ls.getItem(k);
      } catch (e) {
        this.ok = false;
        return null;
      }
    }
    put(k, t) {
      try {
        this.ls.setItem(k, t);
        return true;
      } catch (e) {
        return false;
      }
    }
    save() {
      return (this.ok = this.put(KEY, JSON.stringify(this.S)));
    }
    /* 换掉进度之前先备份。备份不成就不换 */
    replace(d, now) {
      if (!this.put(KEY + ".bak", JSON.stringify({ at: now, v: VER, data: progress(this.S) }))) return false;
      const old = progress(this.S);
      Object.assign(this.S, d);
      if (this.save()) return true;
      Object.assign(this.S, old);
      return false;
    }
    backup() {
      try {
        const o = JSON.parse(this.get(KEY + ".bak"));
        need(plain(o.data));
        // 第 1 版留的备份没有写版本号
        return { at: num(o.at, 0, 8e15), data: cleanProgress(upgrade(Object.assign({}, o.data, { v: o.v || 1 }))) };
      } catch (e) {
        return null;
      }
    }
    /* 回到替换之前。现在的进度成为新的备份，所以还能再换回来 */
    restore(now) {
      const b = this.backup();
      return !!b && this.replace(b.data, now);
    }
    /* 另一个标签页存了新的进度：跟着用，免得这边拿旧的盖回去 */
    follow(raw) {
      const S = parse(raw).S;
      try {
        Object.assign(this.S, cleanProgress(progress(S)));
        return true;
      } catch (e) {
        return false;
      }
    }
    /* 选中的关卡。旧的序号照样写，万一退回旧版页面还能读 */
    pick(id) {
      this.S.atId = id;
      this.S.at = Math.max(0, OLD.indexOf(id));
    }
  }
  G.Save = { VER, KEY, MAX, ERR, parse, progress, pack, read, merge, Store };
})();
