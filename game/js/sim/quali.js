/* 排位赛：每节跑一圈，Q1、Q2 各淘汰几个人，留下的在 Q3 争杆位。成绩决定这一站正赛的发车顺序。
   真实规则和这里的差别写在 docs/history.md，人数和补跑圈数写在赛季文件的 quali 里。
   玩家一个人在赛道上跑，对手每一节的圈速由种子、车手快慢和同一辆车空跑一圈的时间算出来，所以重开也不会变。
   和 sprint.js 一样不依赖画面，可以单独在 Node 里跑。 */
"use strict";
(() => {
  const ms = v => Math.round(v * 1000) / 1000,
    NAME = ["Q1", "Q2", "Q3"],
    SLOW = 12, // 比目标慢这么多秒，这一圈不用跑完了
    WIDE = 2, // 整辆车出了白线这么多米才作废，路肩宽 1.2 米
    CALM = { react: 0, jump: 1, bog: 0, aggr: 0.5, guard: 0, sure: 1.5, bend: 0, late: 0, lane: 0, taste: 0, wob: 0, ph: 0 };

  class Quali extends G.Sprint {
    setup() {
      super.setup();
      const Q = (this.Q = this.L.quali),
        T = this.T;
      this.gridN = null; // 起跑时就在行车线上
      this.startU = T.at(this.prof.v, this.start) * 0.9;
      this.spare = Q.spare;
      this.laps = NAME.length + Q.spare;
      this.dist = this.laps * T.len;
      this.solo();
      this.rivals = this.times();
      this.mine = [];
      this.best = Infinity;
      this.voids = 0;
      this.enter(0, Object.keys(this.rivals));
    }
    /* 一辆不快不慢的对手车，用同样的胎和天气空跑一圈，记下到每个位置的时间 */
    solo() {
      const T = this.T,
        h = 1 / 60,
        tr = (this.trace = new Float32Array(T.N + 1)),
        keep = [this.cars, this.all, this.t],
        ty = this.pl.ty;
      this.cars = [];
      const c = this.addCar(this.L.sprint.rivals[0], this.start, 1, {
        y: CALM,
        ty,
        life: 1,
        used: {},
        stops: 0,
        tac: 0,
        tn: 0,
        cool: 0,
        lift: 0,
        errT: 0,
        off: 0,
        lap: 0,
      });
      c.v = this.startU;
      this.all = this.cars;
      let t = 0,
        k = 0;
      for (let i = 0; i < 2e4 && k <= T.N; i++) {
        const s = c.s;
        this.t = 99 + t;
        this.racer(c, h);
        while (k <= T.N && c.s >= k * T.ds) tr[k++] = t + (h * (k * T.ds - s)) / (c.s - s || 1);
        t += h;
      }
      const t0 = tr[0];
      for (let i = 0; i <= T.N; i++) tr[i] -= t0;
      [this.cars, this.all, this.t] = keep;
    }
    /* 对手三节的圈速：快慢表和正赛是同一张，每圈有一点起伏，偶尔失误；赛道越跑越快。
       正赛里新手和标准档的对手会迁就玩家，这里照玩家上一次排位的快慢迁就，进场时就定好，跑的时候不变 */
    times() {
      const { ease, evo, dev, slip, band } = this.Q,
        ids = this.L.sprint.rivals,
        pace = this.S.pace,
        rn = G.rng(this.seed),
        mid = ids.reduce((s, id) => s + pace[id], 0) / ids.length + ease[this.pace],
        was = this.L.form[this.pace],
        [up, down] = band[this.pace],
        adj = ease[this.pace] + (was == null ? 0 : G.clamp((was - mid) * 0.7, -up, down)),
        out = {};
      for (const id of ids)
        out[id] = evo.map(e => {
          const miss = rn() < slip[0] ? slip[1] * (0.5 + rn()) : 0;
          return ms(this.trace[this.T.N] * (1 + pace[id] + adj + e + (rn() + rn() - 1) * dev + miss));
        });
      return out;
    }
    /* 进入第 k 节。field 是还在的对手 */
    enter(k, field) {
      this.seg = k;
      this.field = this.rank4(k, field);
      const out = this.Q.out[k];
      this.cut = out ? field.length + 1 - out : 1; // 第几名以内晋级；Q3 只看杆位
      this.target = this.rivals[this.field[this.cut - 1]][k];
      this.mine[k] = null;
      this.position = this.place(null);
      this.tag = NAME[k]; // 界面左上角写它，不写名次
    }
    rank4(k, field) {
      return field.slice().sort((a, b) => this.rivals[a][k] - this.rivals[b][k]);
    }
    /* 这一节里跑出 t 能排第几。同样的时间，先跑出来的在前，对手都算先跑 */
    place(t) {
      if (t == null) return this.field.length + 1;
      let p = 1;
      for (const id of this.field) if (this.rivals[id][this.seg] <= t) p++;
      return p;
    }
    calcPos() {
      return this.position || 1;
    }
    /* 这一圈到现在比目标快多少慢多少，还没开始计时是 null */
    delta() {
      if (!this.timing) return null;
      const T = this.T,
        u = (((this.pAbs % T.len) + T.len) % T.len) / T.ds,
        i = Math.min(T.N - 1, Math.floor(u)),
        w = this.trace[i] + (this.trace[i + 1] - this.trace[i]) * (u - i);
      return this.t - this.lapT0 - (w / this.trace[T.N]) * this.target;
    }
    /* 整辆车都冲出路肩才算离开赛道。真实规则到白线为止，这里放宽，手机上不至于总是作废 */
    outside() {
      const P = this.P,
        sp = this.sp,
        a = G.wrapPi(P.psi - P.loc.psi) * Math.sign(P.loc.n || 1),
        s = Math.sin(a);
      return Math.abs(P.loc.n) - this.hwCar * Math.abs(Math.cos(a)) - (s > 0 ? (sp.L - sp.a) * s : -sp.a * s) > this.T.hw[P.loc.i] + WIDE;
    }
    /* 每次过线都当成重新出站：新胎、满电、车修好 */
    renew() {
      this.pl.life = 1;
      this.battery = 1;
      this.P.damage = 0;
    }
    myLap() {
      const T = this.T,
        n = Math.floor(this.pAbs / T.len);
      if (n <= (this.lapN == null ? -1 : this.lapN)) {
        if (!this.timing) return;
        if (this.outside()) return this.scrap("出界，这一圈作废");
        if (this.delta() < SLOW) return;
        this.best = Math.min(this.best, this.target + SLOW);
        return this.scrap("慢太多，放弃这一圈");
      }
      this.lapN = n;
      const at = this.t - (this.pAbs - n * T.len) / Math.max(5, this.pl.v), // 过线的准确时刻
        t = ms(at - this.lapT0);
      this.lapT0 = at;
      if (this.timing) {
        this.lapTs.push(t);
        this.best = Math.min(this.best, t);
        this.score(t);
        if (this.state !== "run") return;
      }
      this.timing = true;
      this.lap = Math.min(this.laps, this.lapTs.length + this.voids + 1);
      this.renew();
    }
    /* 跑完一圈有效的 */
    score(t) {
      const k = this.seg,
        better = this.mine[k] == null || t < this.mine[k];
      if (better) this.mine[k] = t;
      const p = (this.position = this.place(this.mine[k])),
        head = G.fmtLap(t) + "，" + (better ? NAME[k] + " 第 " + p : "没有更快");
      if (this.Q.out[k] && p <= this.cut) {
        this.enter(k + 1, this.field.slice(0, this.cut - 1));
        this.tell(head + "，晋级", 1);
        this.say(
          "in" + this.seg,
          "车队",
          this.seg === 2 ? "进 Q3 了。这一圈争杆位，全力跑。" : "晋级 Q2，前 " + this.cut + " 名进 Q3。接着跑。",
        );
      } else if (this.spare && p > 1) {
        this.spare--;
        this.tell(head + "，再跑一圈", 0);
        this.say(
          "again",
          "车队",
          k === 2 ? "补跑那圈还在，再来一次，只算快的。" : "还差一点。补跑只有这一圈，进前 " + this.cut + " 名就晋级。",
        );
      } else this.finish();
    }
    /* 作废或放弃。还有补跑就放回起跑点马上再来，不用慢慢开完这一圈 */
    scrap(why) {
      this.timing = false;
      this.voids++;
      if (!this.spare) return this.finish(why);
      this.spare--;
      const T = this.T,
        s = (Math.floor(this.pAbs / T.len) + 1) * T.len + this.start;
      this.P.place(s, T.at(this.lineArr, s), this.startU);
      this.pAbs = s;
      this._ls = this.P.loc.s;
      this.lap = Math.min(this.laps, this.lapTs.length + this.voids + 1);
      this.renew();
      this.selfAs(this.pl);
      this.tell(why, 0);
      this.say("off" + this.voids, "车队", "这圈不算，回到起跑点。补跑只有这一圈，车身别全出白线。");
    }
    tell(text, good) {
      this.emit("quali", { text, good });
    }
    radio() {
      if (this.t > 0.6)
        this.say("go", "车队", (this.wet > 0.2 ? "路面是湿的，换了半雨胎。" : "软胎。") + "前 " + this.cut + " 名晋级，过线开始计时。");
    }
    /* 收尾：没跑到的几节也替对手排完，得出全部人的名次 */
    finish(why) {
      const rows = [],
        me = this.L.me,
        last = this.seg;
      let field = Object.keys(this.rivals),
        on = true;
      for (let k = 0; k < NAME.length; k++) {
        const A = this.rank4(k, field),
          out = this.Q.out[k] || 0;
        if (on) {
          const t = this.mine[k];
          let p = 0;
          while (p < A.length && t != null && this.rivals[A[p]][k] <= t) p++;
          A.splice(t == null ? A.length : p, 0, me);
        }
        const keep = A.length - out;
        rows.unshift(...A.splice(out ? keep : 0).map(id => ({ driver: id, me: id === me, n: k + 1 })));
        if (on && (k === last || !A.includes(me))) on = false;
        field = A.filter(id => id !== me);
      }
      rows.forEach((r, i) => {
        r.pos = i + 1;
        r.q = r.me ? this.mine.slice(0, r.n).map(t => (t == null ? null : t)) : this.rivals[r.driver].slice(0, r.n);
        delete r.n;
      });
      const r = rows.find(q => q.me),
        t = this.mine[last],
        pole = rows[0],
        form = isFinite(this.best) ? ms(this.best / this.trace[this.T.N] - 1) : null; // 比那辆空跑的车慢几成，下一站的对手照它迁就
      this.position = this.finalPos = r.pos;
      this.result = {
        level: this.L.id,
        track: this.L.track,
        sky: this.wet > 0.2 ? "wet" : "dry",
        diff: this.opt.diff,
        seed: this.seed,
        form,
        rows,
      };
      const text =
        t == null
          ? (why ? why + "。" : "") + NAME[last] + " 没有有效成绩，排在这一节最后。"
          : r.pos === 1
            ? G.fmtLap(t) + "，比第 2 名快 " + (rows[1].q[2] - t).toFixed(3) + " 秒。"
            : last === 2
              ? G.fmtLap(t) + "，离杆位 " + (t - pole.q[2]).toFixed(3) + " 秒。"
              : NAME[last] + " 差 " + (t - this.target).toFixed(3) + " 秒晋级。";
      this.win_ = last === 2;
      this.end(this.win_, text);
    }
    /* 不跑：没有成绩，对手照常比完 */
    skip() {
      this.skipped = true;
      this.finish();
      return this.result;
    }
  }
  G.Quali = Quali;
})();
