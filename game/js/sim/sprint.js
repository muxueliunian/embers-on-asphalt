/* 多圈比赛：短赛模式和 2026 年的两场历史关卡都用它。
   在单圈规则（race.js 的 Race）上加了多圈计时、轮胎配方与磨损、天气变化、进站、2026 年的电能和主动空力、会互相超车的对手，以及完赛名次。
   和 race.js 一样不依赖画面，可以单独在 Node 里跑。 */
"use strict";
(() => {
  /* 轮胎配方。g 新胎抓地力倍率；life 能跑完全程的多少倍才磨光；ty 对应 view.js 里的外观 */
  const COMP = (G.COMP = {
    S: { name: "软胎", en: "SOFT", col: "#e8483a", g: 1.034, life: 0.66, slick: 1 },
    M: { name: "中性胎", en: "MEDIUM", col: "#f3c62f", g: 1.014, life: 0.98, slick: 1 },
    H: { name: "硬胎", en: "HARD", col: "#ecece6", g: 0.998, life: 1.45, slick: 1 },
    I: { name: "半雨胎", en: "INTER", col: "#46b862", g: 0.935, life: 1.05 },
    W: { name: "全雨胎", en: "WET", col: "#4a8fee", g: 0.885, life: 1.2 },
  });
  const DRY = ["S", "M", "H"],
    ALL = ["S", "M", "H", "I", "W"];
  /* 路面湿度 w（0 干，1 积水）下的抓地力。干胎在 0.2 左右开始不如半雨胎，半雨胎在 0.75 以上不如全雨胎 */
  G.tyreGrip = (k, life, w) => {
    const c = COMP[k];
    let g = c.g;
    if (c.slick) g *= 1 - 0.44 * G.smooth(0.08, 0.55, w);
    else if (k === "I") g *= 1 - 0.1 * G.smooth(0.45, 1, w);
    else g *= 0.955 + 0.045 * G.smooth(0.2, 0.8, w);
    const l = Math.max(0, life);
    return g * (1 - 0.05 * (1 - l) - 0.105 * G.smooth(0.24, 0, l));
  };
  const ease = (a, b, x) => G.smooth(a, b, x);

  class Sprint extends G.Race {
    /* 由 Race 的构造函数通过 SETUP.sprint.init 调用 */
    setup() {
      const L = this.L,
        S = (this.S = L.sprint),
        T = this.T,
        o = this.opt,
        sp = this.sp,
        rn = (this.rn = G.rng(this.seed));
      this.laps = o.laps || S.laps;
      this.dist = this.laps * T.len;
      this.wearD = (S.wearLaps || this.laps) * T.len;
      this.hist = !!S.script;
      this.script = SCRIPTS[S.script];
      this.goal = S.goal || 3;
      this.mustPit = !!S.mustPit;
      this.pit = S.noPit ? null : G.pitLane(L.track);
      // 直道模式的区段：行车线几乎是直的、够长的地方
      const sm = (this.sm = new Uint8Array(T.N));
      {
        let i = 0;
        const fast = T.def.fastBends || [], // 全油门过的快弯，不许放平前后翼
          ok = j => Math.abs(T.lineK[T.w(j)]) < 0.0032 && !fast.some(q => T.w(j) >= q[0] * T.N && T.w(j) <= q[1] * T.N);
        let s0 = 0;
        while (s0 < T.N && ok(s0)) s0++;
        for (i = 0; i < T.N;) {
          if (!ok(s0 + i)) {
            i++;
            continue;
          }
          let j = i;
          while (j < T.N && ok(s0 + j)) j++;
          if ((j - i) * T.ds > 190) for (let q = i + 5; q < j - 4; q++) sm[T.w(s0 + q)] = 1;
          i = j;
        }
      }
      const kk = [0.92, 0.85, 0.8][this.pace],
        prof = (mu, K) => {
          const p = G.profParams(sp, mu);
          p.sm = sm;
          return G.speedProfile(T, p, K || T.lineK);
        };
      this.prof = prof(L.mu * 0.97 * (this.pace === 2 ? 1.02 : 1), this.lineK);
      this.aiProf = prof(L.mu * 0.97 * kk * kk);
      this.ref = this.aiProf;
      this.wetProf = prof(L.mu * 0.97 * kk * kk * 0.8);
      this.lapRef = this.ref.lap;
      // 差距太大时拉近一点：落在后面的对手跑得快些，遥遥领先的慢些；真实节奏（进阶、硬核）几乎不拉
      this.band = [
        [0.018, 0.008],
        [0.075, 0.045],
        [0.075, 0.05],
      ][this.pace];
      this.env.tarmac = this.T.def.runoffType !== "grass";
      // 天气：按领先者跑过的圈数插值 [圈, 路面湿度, 雨量]
      this.wxK = S.wx ? S.wx : o.sky === "rain" ? this.makeSky(rn) : [[0, 0, 0]];
      this.prog = 0;
      this.weather(0, true);
      // 发车顺序
      const wet = this.wet > 0.25,
        grid = S.grid,
        me = (this.gridMe = grid.indexOf("me")),
        roll = S.roll,
        rainy = this.wxK.length > 1;
      let k = 0;
      this.pl = { id: "VER", me: true, s: 0, n: 0, v: 0, pit: null, f: 1, bestLap: null, ty: "S", life: 1, stops: 0, used: {}, team: 3 };
      grid.forEach((id, i) => {
        if (!id) return;
        const s = roll ? roll.at + (roll.gap[i] || 0) : -11.5 - i * 8,
          side = roll ? 0 : (i & 1 ? 1 : -1) * 3.1;
        if (id === "me") {
          this.start = s;
          this.startU = roll ? roll.u : 0.3;
          this.gridN = side;
          return;
        }
        const base = (S.pace && S.pace[id] != null ? S.pace[id] : 0.002 + 0.0042 * k) + (S.ease ? S.ease[this.pace] : 0),
          c = this.addCar(id, s, 1, {
            n: side,
            team: (S.box || TEAM)[id] || 0,
            pace: base + (rn() - 0.5) * (this.hist ? 0.002 : 0.006),
            off: (rn() - 0.5) * 0.7,
            y: G.driverStyle(rn),
            tac: 0,
            tn: 0,
            cool: 0,
            lift: 0,
            errT: 0,
            vf: 0,
            om: false,
            bat: 0.7,
            life: 1,
            stops: 0,
            used: {},
            lap: 0,
            lapT: 0,
            best: null,
            fin: null,
            sharp: rn(),
            pit: null,
            out: false,
            s0: s,
            own: 0, // 跑到现在用的时间，扣掉了拉近差距时加快、放慢的那部分
          });
        k++;
        if (!roll) {
          c.n = side;
          c.v = 0;
        } else c.v = roll.u;
        c.f = 1 / (1 + c.pace);
        c.ty = wet ? "I" : S.ty ? S.ty[id] || S.ty.all : DRY[Math.min(2, (rn() * (this.laps > 6 ? 2.6 : 2.2)) | 0)];
        if (S.life) c.life = S.life[id] || S.life.all;
        c.used[c.ty] = 1;
        c.plan = this.mustPit ? ((c.ty === "S" ? 0.42 : c.ty === "M" ? 0.55 : 0.66) * this.laps + (rn() - 0.5) * 1.2) | 0 : 99;
        c.plan = G.clamp(c.plan, 1, this.laps - 1);
        if (rainy && this.wet < 0.2) c.plan = Math.max(c.plan, this.laps - 1);
      });
      const pl = this.pl;
      pl.ty = o.tyre && o.tyre !== "auto" ? o.tyre : (S.ty && S.ty.me) || (wet ? "I" : "M");
      if (wet && COMP[pl.ty].slick) pl.ty = "I";
      pl.life = (S.life && S.life.me) || 1;
      pl.used[pl.ty] = 1;
      this.startTy = pl.ty;
      this.all = [pl, ...this.cars];
      this.pos0 = 1;
      this.pAbs = this.start;
      this.stops = 0;
      this.pen = 0;
      this.penN = 0;
      this.req = null;
      this.lap = 1;
      this.lapT0 = 0;
      this.lapTs = [];
      this.battery = 1;
      this.om = false;
      this.omArm = false;
      this.launchK = 1;
      this.launch = roll ? 9 : 0;
      this.done = false;
      this.ordT = 0;
      this.order = [];
      this.box = null;
      this.omZ = -Math.min(140, T.len * 0.03);
      this.lastPit = -1;
      {
        const c = G.corners(T, this.aiProf)
          .L.map(q => q.a * T.ds)
          .sort((a, b) => a - b);
        const f = G.corners(T, this.aiProf).L.find(q => q.a * T.ds === c[0]);
        this.t1x = f.x * T.ds;
      }
      this.rank();
    }
    /* 变天：开始是干的，中途下雨；也可能一开始就是湿的，然后变干 */
    makeSky(rn) {
      const N = this.laps,
        a = N * (0.3 + rn() * 0.28),
        w = 0.62 + rn() * 0.34;
      return rn() < 0.6
        ? [
            [0, 0, 0],
            [a - 0.25, 0, 0],
            [a, 0.04, 0.35],
            [a + 0.35, 0.3, 0.75],
            [a + 0.9, w, 0.9],
            [N, w, 0.8],
          ]
        : [
            [0, 0.85, 0.7],
            [a - 0.5, 0.8, 0.55],
            [a, 0.55, 0.1],
            [a + 0.8, 0.22, 0],
            [a + 1.4, 0.05, 0],
            [N, 0, 0],
          ];
    }
    wxAt(p) {
      const K = this.wxK;
      if (p <= K[0][0]) return [K[0][1], K[0][2]];
      for (let i = 0; i < K.length - 1; i++)
        if (p <= K[i + 1][0]) {
          const t = (p - K[i][0]) / (K[i + 1][0] - K[i][0]);
          return [G.lerp(K[i][1], K[i + 1][1], t), G.lerp(K[i][2], K[i + 1][2], t)];
        }
      const k = K[K.length - 1];
      return [k[1], k[2]];
    }
    weather(dt, now) {
      const [w, r] = this.wxAt(this.prog);
      this.wetUp = w > (this.wet || 0) + 1e-5;
      this.wet = w;
      this.rain = now ? r : G.damp(this.rain, r, 0.8, dt);
      this.rainLevel = this.rain;
    }
    wrap(d) {
      const l = this.T.len;
      if (d > l / 2) d -= l * Math.ceil((d - l / 2) / l);
      else if (d < -l / 2) d += l * Math.ceil((-d - l / 2) / l);
      return d;
    }
    rel(c) {
      return this.wrap(c.s - this.pAbs);
    }
    timeAt(abs) {
      const T = this.T,
        p = this.ref,
        laps = Math.floor(abs / T.len),
        r = abs - laps * T.len,
        u = r / T.ds,
        i = Math.min(T.N - 1, Math.floor(u));
      return laps * p.lap + p.t[i] + (p.t[i + 1] - p.t[i]) * (u - i);
    }
    calcPos() {
      let p = 1;
      for (const c of this.cars) if (!c.out && c.s > this.pAbs) p++;
      return p;
    }
    rank() {
      const A = this.order;
      A.length = 0;
      for (const c of this.all) if (!c.out) A.push(c);
      this.pl.s = this.pAbs;
      A.sort((a, b) => b.s - a.s);
      const i = A.indexOf(this.pl);
      this.ahead = A[i - 1] || null;
      this.behind = A[i + 1] || null;
      this.focus = this.ahead || this.behind;
    }
    focusGap() {
      return this.focus ? this.gapTo(this.focus) : null;
    }
    /* 某处的抓地力：轮胎、磨损、湿度。干燥过程中行车线先干，赛道低处有积水 */
    muAt(s, n) {
      const T = this.T,
        pl = this.pl;
      let w = this.wet,
        m = this.launchK;
      if (w > 0.02) {
        const d = Math.abs(n - T.at(T.line, s));
        w = G.clamp(w * (this.wetUp ? 1 : d < 1.9 ? 0.8 : 1.16), 0, 1);
        if (w > 0.4)
          for (const p of T.puddles) {
            const q = ((s - p[0] + T.len * 1.5) % T.len) - T.len / 2;
            if (Math.abs(q) < p[2] && Math.abs(n - p[1]) < p[3]) m *= COMP[pl.ty].slick ? 0.72 : 0.88;
          }
      }
      return m * G.tyreGrip(pl.ty, pl.life, w);
    }
    /* 此刻最合适的轮胎。look 是往后看多少圈的天气 */
    bestTyre(used, left, life) {
      const w = Math.max(this.wet * 0.92, this.wxAt(this.prog + 0.55)[0] * 0.9),
        wd = w > 0.82 ? "W" : w > 0.2 ? "I" : null;
      if (wd) return wd;
      const f = left / (this.wearD / this.T.len),
        c = f > 0.62 ? ["M", "H", "S"] : ["S", "M", "H"];
      return c.find(k => !used[k]) || c[0];
    }
    get left() {
      return Math.max(0, (this.dist - this.pAbs) / this.T.len);
    }

    /* ---------- 进站操作 ---------- */
    /* 按一次请求进站，再按换一种胎，轮完一遍取消 */
    pitKey(dir) {
      if (!this.pit || this.state !== "run") return;
      const pl = this.pl;
      if (pl.pit) {
        if (pl.pit.st < 2) this.req = this.next(dir || 1, true);
        return;
      }
      const b = this.bestTyre(pl.used, this.left),
        first = this.req == null;
      if (first) {
        this.req = b;
        this.reqB = b;
      } else {
        const n = this.next(dir || 1);
        this.req = n === this.reqB ? null : n;
      }
      this.emit("pitreq", this.req);
    }
    pickTyre(k) {
      if (!this.pit || this.state !== "run" || !COMP[k]) return;
      if (this.req === k && !this.pl.pit) this.req = null;
      else {
        this.req = k;
        if (this.reqB == null) this.reqB = k;
      }
      this.emit("pitreq", this.req);
    }
    choices() {
      return this.wet > 0.1 || this.wxK.length > 1 ? ALL : DRY;
    }
    next(d, keep) {
      const A = this.choices(),
        i = A.indexOf(this.req);
      return A[(i + d + A.length) % A.length];
    }

    step(dt, inp) {
      if (this.state !== "run") return;
      const T = this.T,
        P = this.P,
        pl = this.pl;
      this.t += dt;
      this.weather(dt);
      if (pl.pit) this.railMe(dt, inp);
      else this.drive(dt, inp);
      this.selfAs(pl);
      const t0 = this.timeAt(this.pAbs),
        bk = this.band;
      let lead = this.pAbs;
      for (const c of this.cars) {
        if (c.out) continue;
        if (bk && this.S.band !== 0) {
          const g = t0 - this.timeAt(c.s);
          c.push = g > 0 ? bk[0] * ease(1.5, 13, g) : -bk[1] * (c.id === "NOR" && this.script ? 0.5 : 1) * ease(2.5, 17, -g);
        }
        c.own += dt * (c.pit ? 1 : 1 + (c.push || 0));
        if (c.pit) this.rail(c, dt);
        else this.racer(c, dt);
        if (c.s > lead) lead = c.s;
      }
      this.prog = Math.max(this.prog, lead / T.len);
      this.collide(dt);
      for (const c of this.cars) this.lapsOf(c);
      if ((this.ordT -= dt) <= 0) {
        this.ordT = 0.1;
        this.rank();
      }
      const p = this.calcPos();
      if (this.t > 2) {
        if (p < this.position) {
          this.passed++;
          this.emit("pass", p);
        } else if (p > this.position) this.emit("lost", p);
      }
      this.position = p;
      this.radio(dt);
      this.myLap();
    }
    /* 起步：灯灭后越快给油越好；灯灭前就踩着油门，后轮会打滑 */
    startK(inp) {
      if (this.launch > 2) {
        this.launchK = 1;
        return;
      }
      if (this.launch === 0) {
        if (this.t < 0.03 && inp.thr > 0.5) {
          this.launch = 1;
          this.lk = inp.auto ? 0.97 : 0.9;
          if (!inp.auto) this.emit("launch", "踩早了");
        } else if (inp.thr > 0.4) {
          this.launch = 1;
          this.lk = this.t < 0.38 ? 1.1 : this.t < 0.7 ? 1.04 : 1;
          if (this.t < 0.7) this.emit("launch", this.t < 0.38 ? "起步漂亮" : "起步不错");
        }
      }
      this.launchK = this.launch === 1 ? this.lk : 1;
      if (this.t > 3) this.launch = 9;
    }
    drive(dt, inp) {
      const T = this.T,
        P = this.P,
        pl = this.pl,
        L = this.L;
      if (this.launch < 9) {
        this.startK(inp);
        P.time = 0;
        P.stuck = 0;
      }
      let tow = 0;
      for (const c of this.cars) {
        if (c.pit || c.out) continue;
        const d = this.rel(c);
        if (d > 4 && d < 55 && Math.abs(c.n - P.loc.n) < 2.4)
          tow = Math.max(tow, G.smooth(55, 12, d) * G.smooth(2.4, 0.8, Math.abs(c.n - P.loc.n)));
      }
      P.tow = G.damp(P.tow, tow, 5, dt);
      // 电能：普通放电过了 290 公里每小时逐渐减弱，355 为零；超车模式到 337 才开始减弱
      const v = P.u * 3.6,
        tp = this.om ? 1 - ease(337, 355, v) : 1 - G.clamp((v - 290) / 65, 0, 1),
        on = inp.ers && this.battery > 0 && P.thr > 0.5 && this.t > 1;
      P.boost = on ? 0.15 + 0.85 * tp : 0;
      if (on) this.battery = Math.max(0, this.battery - (dt * (0.25 + 0.75 * tp)) / 11);
      else
        this.battery = Math.min(
          1,
          this.battery + dt * (P.brk > 0.25 && P.u > 14 ? 0.085 * P.brk : P.thr < 0.15 && P.u > 20 ? 0.035 : 0.0075),
        );
      // 直道模式：只在规定的区段、油门踩住、没在刹车时自动打开；湿地上只放平前翼，效果减半
      const z = this.sm[P.loc.i],
        open = z && P.thr > 0.55 && P.brk < 0.05 && P.u > 30 && !(P.flat > 0) && this.t > 2;
      this.zone = z;
      this.open = open;
      P.aero = G.damp(P.aero, open ? (this.wet > 0.2 ? 0.5 : 1) : 0, open ? 5 : 16, dt);
      this.env.mu = this._mu || (this._mu = (s, n) => this.muAt(s, n));
      P.step(dt, inp, this.env, this._ev || (this._ev = (e, q) => this.emit(e, q)));
      let d = P.loc.s - this._ls;
      if (d < -T.len / 2) d += T.len;
      else if (d > T.len / 2) d -= T.len;
      this.pAbs += d;
      this._ls = P.loc.s;
      // 磨损：滑移、抱死、出赛道都会加快；半雨胎在干地上磨得很快
      const sl = Math.max(0, P.slide - 0.75),
        dryI = COMP[pl.ty].slick ? 1 : 1 + 2.4 * G.smooth(0.3, 0.05, this.wet),
        k =
          0.93 +
          0.32 * Math.min(1.6, sl) +
          0.7 * P.lock * (P.lock > 0.2 ? 1 : 0) +
          Math.min(1, P.spin) * 0.8 +
          (P.surf === "grass" || P.surf === "runoff" ? 0.5 : 0);
      pl.life = Math.max(0, pl.life - (Math.max(0, d) / this.wearD / COMP[pl.ty].life) * k * dryI);
      this.wearRate = k;
      const off = Math.abs(P.loc.n) - T.hw[P.loc.i];
      if (off > 1.4) {
        this.offT += dt;
        if (P.surf === "runoff") P.u -= 3.2 * dt;
      }
      this.maxSlide = Math.max(this.maxSlide, Math.abs(P.beta || 0));
      // 到了入口，交给进站路线
      const q = this.pit;
      if (q && this.req && this.t > 5) {
        const zz = q.z(this.pAbs);
        if (zz >= q.in && zz < q.in + 40 && this.lastPit !== Math.floor((this.pAbs + 600) / T.len)) this.enter(pl, zz);
      }
    }

    /* ---------- 维修区：沿固定路线走，限速 80 ---------- */
    enter(e, z) {
      const q = this.pit;
      e.pit = {
        st: 0,
        z0: z,
        dn: e.n - q.n(z),
        box: q.box(e.team),
        t: 0,
        dur: 2.15 + this.rn() * 0.75 + (e.me ? 0 : this.rn() < 0.08 ? 1.6 : 0),
      };
      if (e.me) {
        this.lastPit = Math.floor((this.pAbs + 600) / this.T.len);
        e.pit.dn = this.P.loc.n - q.n(z);
        e.pit.dur += this.pen;
        this.emit("pitin");
      }
    }
    pathN(e, z) {
      const q = this.pit,
        p = e.pit,
        b = p.box,
        q2 = this.S.dense, // 后面车位可能有人排队，出来时要早点拐回快车道
        s = p.st < 2 ? ease(b - 24, b - 5, z) : p.st === 2 ? 1 : q2 ? ease(b + 16, b + 3, z) : ease(b + 24, b + 5, z);
      return q.n(z) + p.dn * ease(p.z0 + 60, p.z0, z) + (q.nb - q.nf) * s;
    }
    /* 车多的维修区里能开多快：前面的车按刹车距离留空，刚出车位、正在并进来的也要让；车位被队友占着就停在后面等。j 把里程换成米 */
    pitLine(e, j) {
      let vt = 99;
      const st = e.pit.st,
        merge = this.pit.z(e.s) < this.pit.a;
      e.held = false;
      for (const o of this.all) {
        if (o === e || !o.pit || o.out) continue;
        const d = this.wrap(o.s - e.s);
        if (d <= 0 || d > 70) continue;
        const mate = st < 2 && o.pit.box === e.pit.box;
        // 入口路上不管横着差多少都跟，因为马上要并成一列；进了维修区只跟同一条道上的
        if (!mate && (o.pit.st === 2 || (!merge && Math.abs(o.n - e.n) > (o.held ? 2.4 : 3.3)))) continue;
        const gap = d * j,
          more = gap - 7 - 0.2 * o.v; // 比该留的距离多出多少米
        vt = Math.min(vt, more > 0 ? Math.sqrt(o.v * o.v + 14 * more) : Math.max(0, o.v + more * 1.5));
        if (mate) e.held = e.v < 4 && gap < 12;
      }
      return vt;
    }
    railV(e, dt) {
      const q = this.pit,
        p = e.pit,
        T = this.T,
        z = q.z(e.s),
        v = e.v;
      let vt = z < q.a ? Math.min(96, Math.sqrt(q.lim * q.lim + 2 * 25 * Math.max(0, q.a - 5 - z))) : z < q.b ? q.lim : 96,
        up = 8.5,
        dn = z < q.a ? 36 : this.S.dense ? 16 : 10;
      // 弯着的维修区里，里程走得比车快或慢，刹车距离要按车真正走的米数算
      const j = this.S.dense ? Math.max(0.4, 1 - T.at(T.k, e.s) * e.n) : 1;
      if (p.st < 2) vt = Math.min(vt, Math.sqrt(2 * 7 * Math.max(0, p.box - z) * j) + 0.15);
      if (p.st === 2) vt = 0;
      if (z > q.b - 30) {
        for (let d = 0; d < 70; d += 10) {
          const k = Math.abs(T.at(T.k, z + d)),
            r = 1 / Math.max(k, 1e-4) + q.n(z + d);
          vt = Math.min(vt, Math.sqrt(13.5 * r * (0.75 + 0.25 * (1 - Math.min(1, this.wet))) + 2 * 9 * d));
        }
        if (z > q.b) up = Math.min(11, (this.sp.power * 0.9) / Math.max(v, 10));
      }
      if (this.S.dense) vt = Math.min(vt, this.pitLine(e, j));
      else
        for (const o of this.all)
          if (o !== e && o.pit && !o.out && o.pit.st !== 2) {
            const d = this.wrap(o.s - e.s);
            if (d > 0 && d < 16 && Math.abs(o.n - e.n) < 2.4) vt = Math.min(vt, Math.max(0, o.v + (d - 7.5) * 1.2));
          }
      return G.clamp((vt - v) * 7, -dn, up);
    }
    serve(e, k) {
      e.dmg = 0;
      e.ty = k;
      e.life = 1;
      e.used[k] = 1;
      e.stops++;
    }
    rail(c, dt) {
      const q = this.pit,
        p = c.pit,
        T = this.T;
      let z = q.z(c.s);
      if (p.st === 2) {
        p.t += dt;
        c.v = 0;
        c.brk = 1;
        if (p.t > p.dur && !this.laneBusy(c)) {
          if (c.retire) {
            c.out = true;
            return;
          }
          this.serve(c, p.to);
          p.st = 3;
        }
        return;
      }
      let a = this.railV(c, dt);
      if (c.merge) a = Math.min(a, this.giveWay(c));
      c.v = Math.max(0, c.v + a * dt);
      c.yaw = Math.atan2(c.nv, Math.max(c.v, 7));
      c.brk = G.damp(c.brk, a < -7 ? 1 : 0, 12, dt);
      c.thr = a > 0.5 ? 1 : 0;
      const k = T.at(T.k, c.s);
      c.s += (c.v * dt) / Math.max(0.4, 1 - k * c.n);
      z = q.z(c.s);
      const n = this.pathN(c, z);
      c.nv = (n - c.n) / dt;
      c.n = n;
      c.wheel += (c.v * dt) / 0.34;
      c.steer = G.damp(c.steer, k * 3.4 + G.clamp(c.nv / Math.max(c.v, 4), -0.4, 0.4) * 0.6, 8, dt);
      if (p.st === 0 && c.v < 0.5 && z > p.box - 1) {
        p.st = 2;
        p.t = 0;
      }
      c.merge = z > q.out - 90;
      if (z >= q.out) {
        c.pit = null;
        c.nv = 0;
        c.yaw = c.yr = 0;
        c.lap = Math.floor(c.s / T.len);
      }
    }
    /* 玩家在维修区：方向和速度自动，换胎后看绿灯自己给油 */
    railMe(dt, inp) {
      const q = this.pit,
        pl = this.pl,
        p = pl.pit,
        T = this.T,
        P = this.P,
        ob = pl.n,
        s0 = this.pAbs;
      pl.s = s0;
      pl.v = P.u;
      let a = 0;
      this.open = this.zone = 0;
      P.aero = G.damp(P.aero, 0, 12, dt);
      P.boost = 0;
      P.tow = 0;
      this.battery = Math.min(1, this.battery + dt * 0.012);
      if (p.st === 2) {
        const t0 = p.t;
        p.t += dt;
        P.u = 0;
        if (t0 < 0.25 && p.t >= 0.25) this.emit("gun");
        if (t0 < p.dur - 0.7 && p.t >= p.dur - 0.7) this.emit("gun");
        const press = inp.thr > 0.5 || inp.ers;
        if (!p.go) {
          if (!inp.auto && press && !p.hold && p.t > 0.5 && !p.early) {
            p.early = 1;
          }
          if (!press) p.hold = false;
          if (p.t >= p.dur) {
            p.go = p.t;
            if (this.state === "run") {
              this.serve(pl, p.to);
              P.damage = 0;
              this.stops++;
              if (this.pen) {
                this.pen = 0;
                this.penServed = 1;
              }
              this.emit("green");
            }
          }
        } else if (inp.auto) {
          if (!p.wait && p.t - p.go >= 0.38) {
            p.wait = 1e-3;
            p.r = 0.38;
            p.at = p.t;
            this.emit("release", "出发");
          }
        } else if (press && !p.wait) {
          const r = p.t - p.go;
          p.wait = p.early ? 0.45 : 0;
          p.r = r;
          this.emit("release", p.early ? "按早了，慢了一点" : r < 0.3 ? "起步漂亮" : r < 0.6 ? "起步不错" : "出发");
          if (!p.wait) p.wait = 1e-3;
          p.at = p.t;
        } else if (p.t - p.go > 2.5 && !p.wait) {
          p.wait = 1e-3;
          p.at = p.t;
        }
        if (p.wait && p.t - p.at >= p.wait) {
          p.st = 3;
          this.req = null;
          this.reqB = null;
        }
        a = 0;
      } else {
        a = this.railV(pl, dt);
        if (pl.held) this.say("held" + pl.stops, "车队", "队友还在车位里，停在后面等他出来。");
        if (p.st === 3 && p.r != null && p.r < 0.3 && !p.early && q.z(s0) < p.box + 26) a *= 1.25;
        P.u = Math.max(0, P.u + a * dt);
      }
      const k = T.at(T.k, s0),
        ds = (P.u * dt) / Math.max(0.4, 1 - k * ob);
      this.pAbs += ds;
      const z = q.z(this.pAbs),
        n = this.pathN(pl, z),
        n1 = this.pathN(pl, z + 1),
        n2 = this.pathN(pl, z + 5),
        sl = n1 - n,
        o = T.pos(this.pAbs, n, this._po || (this._po = {})),
        cur = T.at(T.k, z + 3) / Math.max(0.4, 1 - T.at(T.k, z + 3) * n) + (this.pathN(pl, z + 6) - 2 * this.pathN(pl, z + 3) + n) / 9;
      pl.n = n;
      const psi = o.psi + Math.atan2(sl, 1);
      P.r = P.u * cur;
      P.x = o.x;
      P.z = o.z;
      P.psi = psi;
      P.v = 0;
      P.y = o.y;
      P.slopeA = Math.atan(o.slope);
      P.bankA = o.bank;
      P.delta = G.damp(P.delta, Math.atan(this.sp.L * cur) * 1.2, 10, dt);
      P.steer = G.damp(P.steer, G.clamp(cur * 12, -1, 1), 10, dt);
      P.ax = G.damp(P.ax, a, 14, dt);
      P.ay = G.damp(P.ay, P.u * P.u * cur, 14, dt);
      P.thr = G.damp(P.thr, a > 0.3 ? Math.min(1, 0.25 + a / 11) : 0, 12, dt);
      P.brk = G.damp(P.brk, p.st === 2 ? 0.6 : a < -1 ? Math.min(1, -a / 34) : 0, 14, dt);
      P.spin = G.damp(P.spin, 0, 8, dt);
      P.lock = P.slide = P.alphaF = P.alphaR = P.beta = 0;
      P.surf = "road";
      P.wheel += (P.u * dt) / 0.34;
      P.wheelR += (P.u * dt) / 0.34;
      P.time += dt;
      P.stuck = 0;
      T.locate(P.x, P.z, P.loc.i, P.loc);
      this._ls = P.loc.s;
      this.jack = p.st === 2 ? ease(0.05, 0.3, p.t) * ease(p.dur + 0.02, p.dur - 0.16, p.t) : 0;
      const tops = this.sp.tops;
      if (P.shiftT > 0) P.shiftT -= dt;
      if (P.gear < tops.length && P.u > tops[P.gear - 1] * 0.95) {
        P.gear++;
        P.shiftT = 0.035;
        this.emit("up");
      } else if (P.gear > 1 && P.u < tops[P.gear - 2] * 0.74) {
        P.gear--;
        P.shiftT = 0.02;
        this.emit("down");
      }
      this.limiter = z > q.a && z < q.b;
      const rp = (this.sp.red * P.u) / tops[P.gear - 1],
        rev = p.st === 2 ? (p.go ? 9200 : 5200) + 900 * Math.sin(p.t * 40) : 0;
      P.rpm = G.damp(P.rpm, Math.max(this.sp.idle, rp, rev), 25, dt);
      for (const [n_, v_, tg] of [
        ["pitch", "pv", -P.ax * 0.00042],
        ["roll", "rv", P.ay * 0.00035],
        ["heave", "hv", this.jack * 0.075],
      ]) {
        P[v_] += ((tg - P[n_]) * 420 - P[v_] * 34) * dt;
        P[n_] += P[v_] * dt;
      }
      if (p.st === 0 && P.u < 0.5 && z > p.box - 1) {
        p.st = 2;
        p.t = 0;
        p.to = this.req || this.bestTyre(pl.used, this.left);
        p.hold = inp.thr > 0.5;
        this.emit("box", p.to);
      }
      if (z >= q.out) {
        pl.pit = null;
        this.limiter = false;
        this.jack = 0;
        P.v = 0;
        P.heave = 0;
        this.emit("pitout");
      }
    }

    /* ---------- 对手 ---------- */
    /* 驾驶和战术在 brain.js 的 racer；这里只在经过维修区入口时问一次要不要进站 */
    pitCheck(c, ds) {
      const q = this.pit;
      if (!q || c.fin || c.s <= 0 || c.loose) return;
      const z = q.z(c.s);
      if (z >= q.in && z - ds < q.in) {
        const k = this.want(c);
        if (k) {
          this.enter(c, z);
          c.pit.to = k;
        }
      }
    }
    /* 对手的进站判断：计划圈数、磨损、天气。每个人对天气的反应快慢不同 */
    want(c) {
      const lap = Math.floor(c.s / this.T.len) + 1,
        left = this.laps - lap;
      if (c.retire && this.prog > c.retire) return c.ty;
      if (left < 0) return null;
      const w = this.wet,
        best = this.bestTyre(c.used, left),
        nowG = G.tyreGrip(c.ty, c.life, w),
        bg = G.tyreGrip(best, 1, w),
        slick = COMP[c.ty].slick,
        sB = COMP[best].slick,
        afterLine = !c.me && this.pit && c.team != null && this.pit.box(c.team) > 0;
      if (left <= 0 && afterLine) return null;
      if (!!slick !== !!sB && left > 0 && bg - nowG > 0.015 + 0.07 * c.sharp) return best;
      if (left <= 0 && !(this.mustPit && !c.stops)) return null;
      if (this.mustPit && !c.stops && (lap >= c.plan || left <= (afterLine ? 1 : 0))) return left > 1 && this.S.dense && this.mateSoon(c) ? null : best;
      return left > 0 && (c.life < 0.1 || c.dmg > 0.45) ? best : null; // 磨光了，或者前翼撞坏了
    }
    /* 队友正在进站，或者马上要进：晚一圈再进，免得排队 */
    mateSoon(c) {
      return this.all.some(o => o !== c && o.team === c.team && !o.out && ((o.pit && o.pit.st < 3) || (o.me && this.req && !o.pit)));
    }
    /* 每圈的结算：圈速、超车模式检测、冲线 */
    lapsOf(c) {
      if (c.out || c.fin) return;
      const T = this.T,
        z = this.wrap(c.s % T.len),
        L = Math.floor(c.s / T.len);
      if (z > this.omZ && (c.zo == null || c.zo <= this.omZ) && z < 0) {
        const i = this.order.indexOf(c),
          o = this.order[i - 1];
        c.om = !!o && this.wet < 0.35 && this.timeAt(o.s) - this.timeAt(c.s) < 1;
      }
      c.zo = z;
      if (L > c.lap && L > 0) {
        if (c.lapT) {
          const t = this.t - c.lapT;
          if (c.best == null || t < c.best) c.best = t;
        }
        c.lapT = this.t;
        c.lap = L;
        if (c.s >= this.dist || this.done) {
          c.fin = this.t;
          c.finS = c.s;
          this.done = true;
        }
      }
    }
    myLap() {
      const T = this.T,
        z = this.wrap(this.pAbs % T.len),
        n = Math.floor(this.pAbs / T.len);
      if (this._z != null && this._z <= this.omZ && z > this.omZ && z < 0) {
        const a = this.ahead,
          ok = !!a && !a.pit && this.wet < 0.35 && this.timeAt(a.s) - this.timeAt(this.pAbs) < 1;
        if (ok) {
          this.omArm = true;
        }
      }
      this._z = z;
      if (n >= this.lap || (n === this.lap - 1 && n > 0 && this._n !== n)) {
        this._n = n;
      }
      if (n > (this.lapN || 0)) {
        this.lapN = n;
        const t = this.t - this.lapT0;
        this.lapT0 = this.t;
        this.lapTs.push(t);
        this.best = Math.min(this.best, t);
        this.lap = Math.min(this.laps, n + 1);
        if (this.pAbs >= this.dist || this.done) return this.finish();
        this.om = this.omArm;
        this.omArm = false;
        if (this.om) {
          this.battery = Math.min(1, this.battery + 0.22);
          this.emit("om");
        }
        this.emit("lap", n + 1);
      }
      if (this.done && this.t - (this.doneT || (this.doneT = this.t)) > this.lapRef * 1.6) this.finish();
    }
    finish() {
      const pl = this.pl,
        miss = this.mustPit && (!this.stops || (!pl.used.I && !pl.used.W && Object.keys(pl.used).length < 2)),
        add = this.pen + (miss ? 30 : 0),
        me = this.pAbs,
        rows = [];
      this.miss = miss;
      const lapsMe = Math.floor(me / this.T.len + 1e-6);
      for (const c of this.cars) {
        // 玩家退赛时别人还在跑，推算的是他们跑到终点的样子，不是现在少几圈
        const down = c.out ? 99 : this.quit && !this.done ? 0 : Math.max(0, this.laps - Math.floor((c.fin ? c.finS : c.s) / this.T.len + 1e-6) - (c.fin ? 0 : 1)),
          t = c.out
            ? 1e6
            : c.fin != null
              ? c.fin
              : this.t +
                Math.max(
                  0,
                  (this.quit && this.mustPit && !c.stops ? 21 : 0) +
                    ((this.done || me >= this.dist ? Math.ceil(c.s / this.T.len) * this.T.len - c.s : this.dist - c.s) / this.T.len) *
                    this.lapRef *
                    (1 + c.pace),
                );
        rows.push({ c, id: c.id, name: c.d.name, num: c.d.num, t, down, stops: c.stops, best: c.best, key: down * 1e4 + t });
      }
      const down = this.quit ? 99 : Math.max(0, this.laps - lapsMe),
        D = G.DRIVERS[this.L.me];
      rows.push({
        me: true,
        id: this.L.me,
        name: D.name,
        num: D.num,
        t: this.t + add,
        down,
        stops: this.stops,
        best: this.lapTs.length ? this.best : null,
        key: down * 1e4 + this.t + add,
      });
      rows.sort((a, b) => a.key - b.key);
      rows.forEach((r, i) => {
        r.pos = i + 1;
      });
      this.table = rows;
      const r = rows.find(q => q.me),
        w = rows[0];
      r.gap = r.t - w.t;
      for (const q of rows) q.gap = q.t - w.t;
      this.finalPos = r.pos;
      this.result = this.sheet(rows, lapsMe, add);
      this.margin = r.pos === 1 ? rows[1].t - r.t : -(r.t - w.t);
      this.win_ = r.pos <= this.goal;
      const nm = r.pos === 1 ? rows[1].name : w.name,
        dt = Math.abs(this.margin);
      let why =
        "第 " +
        r.pos +
        " 名冲线，" +
        (r.down
          ? "被套 " + r.down + " 圈。"
          : r.pos === 1
            ? "领先" + nm + " " + dt.toFixed(3) + " 秒。"
            : "落后" + nm + " " + dt.toFixed(3) + " 秒。");
      if (miss) why = (this.stops ? "两次用的是同一种干胎" : "没有进站") + "，加罚 30 秒，排在第 " + r.pos + " 名。";
      else if (this.pen) why += "已包含碰撞罚时 " + this.pen + " 秒。";
      if (this.quit) why = "第 " + this.lap + " 圈退赛，算作没有完赛。";
      if (this.S.end) why = this.S.end(this, why) || why;
      this.end(this.win_, why);
    }
    /* 纯数据的成绩，结算页和积分榜都读它。只有数字和代号，能直接存成 JSON。
       status：fin 跑到了终点或被套圈后收车，dnf 退赛。算不算完赛由积分规则按 lapsDown 决定 */
    sheet(rows, lapsMe, add) {
      return {
        level: this.L.id,
        track: this.L.track,
        laps: this.laps,
        sky: this.wxK.length > 1 ? "rain" : "dry",
        diff: this.opt.diff,
        seed: this.seed,
        form: this.quit ? null : this.form(add),
        rows: rows.map(q => {
          const out = q.down > 50;
          return {
            driver: q.id,
            me: !!q.me,
            pos: q.pos,
            status: out ? "dnf" : "fin",
            time: out ? null : q.t,
            gap: out ? null : q.gap,
            lapsDown: out ? this.laps - G.clamp(q.me ? lapsMe : Math.floor(q.c.s / this.T.len), 0, this.laps) : q.down,
            stops: q.stops,
            best: q.best,
            penalty: q.me && !out ? add : 0,
          };
        }),
      };
    }
    /* 玩家整场的平均速度，相当于快慢表里的多少：0.01 就是每圈比参考圈速慢百分之一。
       拿同场的对手当尺子，天气、进站和赛道都一样；对手这一站被调快、调慢了多少不影响它。下一站的对手照它迁就 */
    form(add) {
      const A = [];
      for (const c of this.cars) if (!c.out) A.push(c.own / (c.s - c.s0) / (1 + c.pace));
      if (!A.length) return null;
      A.sort((a, b) => a - b);
      return Math.round(((this.t + add) / (this.pAbs - this.start) / A[A.length >> 1] - 1) * 1e4) / 1e4;
    }
    /* 玩家主动退赛：其他车按当前位置、剩余圈数和各自的快慢推算到终点，还没进站的加上进站时间 */
    retire() {
      if (this.state !== "run") return;
      this.quit = true;
      this.finish();
    }
    coast(dt) {
      const P = this.P;
      this.t += dt;
      if (this.pl.pit) {
        if (this.pl.pit.st === 2) {
          P.u = 0;
        } else {
          this.railMe(dt, { thr: 0, brk: 0, steer: 0, ers: false });
        }
        this.pl.s = this.pAbs;
        this.pl.n = P.loc.n;
        this.pl.v = P.u;
      } else {
        const i = G.autopilot(P, this.prof, this.lineArr, 0.72, { k: this.lineK, tc: this.aid === 0 });
        P.aero = G.damp(P.aero, 0, 5, dt);
        P.boost = 0;
        P.step(dt, i, Object.assign({}, this.env, { aid: 1 }), () => {});
        let d = P.loc.s - this._ls;
        if (d < -this.T.len / 2) d += this.T.len;
        this.pAbs += d;
        this._ls = P.loc.s;
        this.pl.s = this.pAbs;
        this.pl.n = P.loc.n;
        this.pl.v = P.u;
      }
      for (const c of this.cars)
        if (!c.out) {
          if (c.pit) this.rail(c, dt);
          else this.racer(c, dt);
        }
    }
    /* 碰撞在 contact.js，跳过维修区里的车。责任在玩家的重撞满三次罚 5 秒，可以在进站时一起执行 */
    collide() {
      this.noHit = !!this.pl.pit;
      const n0 = this.heavy;
      super.collide();
      if (this.heavy > n0 && ++this.penN >= 3) {
        this.penN = 0;
        this.pen += 5;
        this.emit("penalty");
        this.say("pen" + this.t, "赛会", "维斯塔潘多次造成碰撞，罚 5 秒。" + (this.pit ? "进站时会一起执行。" : ""));
      }
    }
    flag() {
      if (!this.S.roll ? this.t < 4 : false) return "green";
      if (this.t < 5 || this.pl.pit) return null;
      if (this.P.u < 6) return "yellow";
      for (const c of this.cars) {
        if (c.pit || c.out) continue;
        const d = this.rel(c);
        if (d > 0 && d < 400 && c.v < 10) return "yellow";
      }
      return null;
    }
    /* ---------- 车队无线电 ---------- */
    radio(dt) {
      const S = this.S,
        pl = this.pl,
        T = this.T,
        lap = this.lap,
        left = this.laps - lap;
      if (this.script) this.script(this, dt);
      if (!this.pit || pl.pit) return;
      const w1 = this.wxAt(this.prog + 0.8),
        k = COMP[pl.ty],
        z = this.pit.z(this.pAbs);
      if (k.slick && this.wet < 0.1 && w1[1] > 0.3 && this.rain < 0.2) this.say("rain" + lap, "车队", "雷达上有雨，大约一圈后到。");
      if (k.slick && this.wet > 0.22) this.say("toI" + lap, "车队", "路面已经湿了，该换半雨胎。");
      if (!k.slick && this.wet < 0.2 && !this.wetUp) this.say("toS" + lap, "车队", "行车线干了，可以换干胎。");
      if (this.mustPit && !this.stops && left === 0 && z > -T.len * 0.45 && z < this.pit.in)
        this.say("last", "车队", "最后机会，这圈必须进站，不然要加罚 30 秒。");
      else if (this.mustPit && !this.stops && lap === Math.ceil(this.laps * 0.5)) this.say("win", "车队", "进站窗口开了，按“进站”选轮胎。");
      if (k.slick && pl.life < 0.22) this.say("worn" + pl.stops, "车队", k.name + "快磨光了，抓地力会突然掉下去。");
      if (left === 0 && this.t - this.lapT0 > 2)
        this.say("fl", "车队", this.position === 1 ? "最后一圈，守住第 1。" : "最后一圈，全力去追。");
      if (this.req && z > this.pit.in - 330 && z < this.pit.in - 40 && !this.said["box" + lap])
        this.say("box" + lap, "车队", "进站，进站。换" + COMP[this.req].name + "，到入口会自动开进去。", 2.6);
    }
  }
  G.Sprint = Sprint;
  G.wireSprint(Sprint.prototype);
  G.SETUP.sprint = {
    init(r) {
      r.setup();
    },
    tick() {},
    finish(r) {
      r.finish();
    },
  };
  /* ---------- 两场历史关卡的剧情。台词是创作 ---------- */
  const pick = (r, id) => r.cars.find(c => c.id === id);
  const SCRIPTS = {
    br26(r, dt) {
      const P = r.position,
        ANT = pick(r, "ANT"),
        HAD = pick(r, "HAD"),
        STR = pick(r, "STR");
      STR.retire = 2.5;
      pick(r, "NOR").sharp = 0;
      if (r.t > 2) r.say("a", "车队", "全场都是半雨胎。前面乱，先别碰到人。");
      if (P <= 12) r.say("b", "车队", "第 " + P + " 了，节奏很好，继续。");
      if (P <= 7) r.say("c", "车队", "已经是第 " + P + "，前面几辆都追得上。");
      if (!r.antSpin && !ANT.pit && ANT.s > r.T.len * 2) {
        const z = r.wrap(ANT.s % r.T.len);
        if (z > 285 && z < 330) {
          r.antSpin = 1;
          ANT.slowT = 1.5;
          ANT.loose = 1e-3;
          ANT.yr = -3.2;
          ANT.rear = 0.75;
          r.say("ant", "车队", "安东内利在 1 号弯打转了，诺里斯领跑。");
        }
      }
      const d = r.rel(HAD);
      HAD.yield = r.prog > 2.4 && !r.gave && !HAD.pit && d > 0 && d < 70 && r.ahead === HAD;
      if (HAD.yield) r.say("had", "车队", "哈贾尔会让你过去，从他旁边走。");
      if (r.said.had && d < -8) r.gave = 1;
      if (r.pAbs > r.T.len * 4.2) r.say("rain", "车队", "雨要回来了，大概在最后两圈。准备半雨胎。");
      if (r.pAbs > r.T.len * 4.62 && r.pAbs < r.T.len * 4.85 && COMP[r.pl.ty].slick) r.say("rain2", "车队", "这圈结束就进站，换半雨胎。");
      if (P === 2) r.say("p2", "车队", "第 2！前面只剩诺里斯。");
      if (P === 1) r.say("p1", "车队", "你在领跑！这比当年还好。");
    },
    ad26(r, dt) {
      const N = pick(r, "NOR"),
        A = pick(r, "PIA");
      if (r.t > 0.8) r.say("a", "车队", "软胎对中性胎。诺里斯在前面，皮亚斯特里再前面一点。");
      if (r.om) r.say("om", "车队", "超车模式可以用了，直道按住电能。");
      if (N.s < r.pAbs && r.t > 3) r.say("b", "车队", "过了诺里斯。现在去追皮亚斯特里。");
      if (N.s < r.pAbs && A.s < r.pAbs && r.t > 3) r.say("c", "车队", "你领先了！后面的人也有超车模式，守住 5 号弯和 9 号弯。");
      const g = r.timeAt(A.s) - r.timeAt(r.pAbs);
      if (g > 0 && g < 1 && N.s < r.pAbs) r.say("d", "车队", "离皮亚斯特里不到 1 秒。");
      // 领先的人跑得太远就收一点，被超后会反击
      for (const c of [A, N]) {
        const q = r.rel(c);
        c.push = c.s > r.pAbs ? -0.03 * G.smooth(90, 330, q) : 0.012 + 0.042 * G.smooth(-20, -200, q);
      }
    },
  };
  /* 车队的停车位编号，同队两辆车共用一个 */
  const TEAM = {
    NOR: 0,
    PIA: 0,
    ANT: 1,
    RUS: 1,
    LEC: 4,
    H26: 4,
    HAD: 3,
    LAW: 5,
    LIN: 5,
    ALO: 6,
    STR: 6,
    ALB: 7,
    S26: 7,
    HU2: 8,
    BOR: 8,
    GAS: 9,
    COL: 9,
    BEA: 10,
    CAM: 10,
    P26: 2,
  };
})();
