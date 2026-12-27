/* 比赛逻辑：对手 AI、四关各自的规则、胜负判定。不依赖画面，可以单独在 Node 里跑测试。 */
"use strict";
(() => {
  G.newRace = (L, o) => (L.sprint ? new G.Sprint(L, o) : new G.Race(L, o));
  class Race {
    constructor(level, opt) {
      this.opt = opt || {};
      this.L = level;
      this.T = G.getTrack(level.track);
      this.aid = opt && opt.aid != null ? opt.aid : 1;
      // aid 管驾驶辅助，pace 管对手节奏和抓地力加成，各有 0 到 2 三级，见 levels.js 的 G.DIFF
      this.pace = opt && opt.pace != null ? opt.pace : this.aid;
      this.seed = this.opt.seed != null ? this.opt.seed : 11; // 比赛里的随机都从这个种子来
      const T = this.T,
        sp = G.SPEC[level.spec];
      this.ev = [];
      this.t = 0;
      this.state = "run";
      this.P = new G.Car(T, sp, level.mu * [1, 1.06, 1.1][this.pace]);
      this.cars = [];
      this.msgs = [];
      this.said = {};
      this.contact = 0;
      this.heavy = 0;
      this.battery = 1;
      this.rainLevel = level.wet;
      this.pos0 = 1;
      this.lineArr = T[level.line];
      this.lineK = T[level.line + "K"];
      this.prof = G.speedProfile(T, G.profParams(sp, level.mu * 0.97 * (this.pace === 2 ? 1.02 : 1)), this.lineK);
      this.aiProf = G.speedProfile(T, G.profParams(sp, level.mu * 0.97), T.lineK);
      const kk = [0.92, 0.85, 0.8][this.pace];
      this.ref = G.speedProfile(T, G.profParams(sp, level.mu * 0.97 * kk * kk), this.lineK); // 该节奏等级下的参考圈速，用来定对手节奏
      this.carBody();
      this.env = { hw: this.hwCar, aid: this.aid, line: this.lineArr, tarmac: level.track !== "interlagos", mu: () => 1 };
      this.sp = sp;
      this.best = 99;
      this.passed = 0;
      this.offT = 0;
      this.maxSlide = 0;
      SETUP[level.sprint ? "sprint" : level.id].init(this);
      const u = this.startU;
      let s0 = this.start;
      this.P.place(s0, this.gridN != null ? this.gridN : T.at(this.lineArr, s0) * (level.id === "ad21" ? 0.3 : 1), u);
      this.pAbs = s0;
      this._ls = this.P.loc.s;
      this.position = this.calcPos();
      this.startPos = this.position;
    }
    say(key, who, text, dur) {
      if (this.said[key]) return;
      this.said[key] = 1;
      this.msgs.push({ who, text, dur: dur || 3.6 });
    }
    emit(type, v) {
      this.ev.push({ type, v });
    }
    addCar(id, s, f, o) {
      const T = this.T,
        c = Object.assign(
          { id, d: G.DRIVERS[id], s, f, bias: 0, side: 0, v: 0, n: 0, nv: 0, brk: 0, thr: 1, psi: 0, wheel: 0, passed: false, steer: 0 },
          o || {},
        );
      c.n = T.at(T.line, s);
      c.v = T.at(this.aiProf.v, s) * (typeof f === "function" ? f(s) : f);
      this.fresh(c);
      this.cars.push(c);
      return c;
    }
    calcPos() {
      let p = this.pos0;
      for (const c of this.cars) if (c.s > this.pAbs) p++;
      return p;
    }
    timeAt(abs, prof) {
      prof = prof || this.aiProf;
      const T = this.T,
        laps = Math.floor(abs / T.len),
        r = abs - laps * T.len,
        u = r / T.ds,
        i = Math.min(T.N - 1, Math.floor(u));
      return laps * prof.lap + prof.t[i] + (prof.t[i + 1] - prof.t[i]) * (u - i);
    }
    step(dt, inp) {
      if (this.state !== "run") return;
      const T = this.T,
        P = this.P,
        S = SETUP[this.L.id];
      this.t += dt;
      // 尾流
      let tow = 0;
      for (const c of this.cars) {
        const d = c.s - this.pAbs;
        if (d > 4 && d < 55 && Math.abs(c.n - P.loc.n) < 2.4)
          tow = Math.max(tow, G.smooth(55, 12, d) * G.smooth(2.4, 0.8, Math.abs(c.n - P.loc.n)));
      }
      P.tow = G.damp(P.tow, tow, 5, dt);
      const ers = this.L.ers && inp.ers && this.battery > 0 && P.thr > 0.5;
      P.boost = ers ? 1 : 0;
      if (ers) this.battery = Math.max(0, this.battery - dt / 17);
      else if (this.L.ers && P.brk > 0.3) this.battery = Math.min(1, this.battery + dt * 0.03);
      this.env.mu = S.mu ? (s, n) => S.mu(this, s, n) : () => 1;
      P.step(dt, inp, this.env, (e, v) => this.emit(e, v));
      let d = P.loc.s - this._ls;
      if (d < -T.len / 2) d += T.len;
      else if (d > T.len / 2) d -= T.len;
      this.pAbs += d;
      this._ls = P.loc.s;
      const off = Math.abs(P.loc.n) - T.hw[P.loc.i];
      if (off > 1.4) {
        this.offT += dt;
        if (P.surf === "runoff") P.u -= 3.2 * dt;
      }
      this.maxSlide = Math.max(this.maxSlide, Math.abs(P.beta || 0));
      this.selfAs(this.pack()[0]);
      for (const c of this.cars) this.stepAI(c, dt);
      this.collide(dt);
      const p = this.calcPos();
      if (p < this.position) {
        this.passed++;
        this.emit("pass", p);
      } else if (p > this.position) this.emit("lost", p);
      this.position = p;
      S.tick(this, dt);
      if (this.state === "run" && this.pAbs >= T.len) S.finish(this);
    }
    /* 把玩家的车写成和对手一样的赛道坐标 */
    selfAs(e) {
      const P = this.P,
        a = G.wrapPi(P.psi - P.loc.psi);
      e.s = this.pAbs;
      e.n = P.loc.n;
      e.v = P.u * Math.cos(a) - P.v * Math.sin(a);
      e.nv = P.u * Math.sin(a) + P.v * Math.cos(a);
      e.yaw = a;
    }
    /* 单独试跑对手，解出速度系数，使其在目标时刻冲线 */
    calib(c, target, mk) {
      const keep = { s: c.s, v: c.v, n: c.n },
        cars = this.cars,
        pa = this.pAbs,
        L = this.T.len;
      this.cars = [c];
      this.pAbs = -9999;
      let a = 0.4,
        b = 1.4;
      for (let i = 0; i < 11; i++) {
        const m = (a + b) / 2;
        Object.assign(c, keep, { nv: 0, yaw: 0, yr: 0, look: 0 });
        c.f = mk(m);
        let t = 0;
        while (c.s < L && t < 200) {
          this.stepAI(c, 1 / 30);
          t += 1 / 30;
        }
        if (t > target) a = m;
        else b = m;
      }
      Object.assign(c, keep, { nv: 0, wheel: 0, yaw: 0, yr: 0, look: 0 });
      this.cars = cars;
      this.pAbs = pa;
      return mk((a + b) / 2);
    }
    /* 冲线后的滑行画面：由自动驾驶接手，不再判定胜负 */
    coast(dt) {
      const P = this.P,
        i = G.autopilot(P, this.prof, this.lineArr, 0.8, { k: this.lineK, tc: this.aid === 0 });
      this.t += dt;
      P.step(dt, i, Object.assign({}, this.env, { aid: 1 }), () => {});
      let d = P.loc.s - this._ls;
      if (d < -this.T.len / 2) d += this.T.len;
      this.pAbs += d;
      this._ls = P.loc.s;
      this.selfAs(this.pack()[0]);
      for (const c of this.cars) this.stepAI(c, dt);
      this.collide(dt);
    }
    end(win, reason) {
      this.state = win ? "win" : "lose";
      this.reason = reason;
      this.emit(win ? "win" : "lose");
    }
    /* 对手的驾驶 stepAI 在 brain.js，碰撞 collide 在 contact.js */
    /* 仪表上的旗语：重启后的绿旗；前方 400 米内有车几乎停下，或自己停在赛道上，出黄旗 */
    flag() {
      if (this.L.id === "ad21" && this.t < 4) return "green";
      if (this.t < 5) return null;
      if (this.P.u < 6 && this.state === "run") return "yellow";
      for (const c of this.cars) {
        const d = c.s - this.pAbs;
        if (d > 0 && d < 400 && c.v < 10) return "yellow";
      }
      return null;
    }
    gapTo(c) {
      return this.timeAt(c.s) - this.timeAt(this.pAbs);
    }
    focusGap() {
      return this.focus ? this.gapTo(this.focus) : null;
    }
  }
  const pick = (r, id) => r.cars.find(c => c.id === id);
  /* 解出初始位置：让对手在距离 D 处被“标准速度”的玩家追上 */
  const placeFor = (r, D, f, tp) => {
    const need = tp / 1;
    let s = D,
      t = 0;
    const T = r.T;
    while (t < need) {
      s -= 4;
      t += 4 / (T.at(r.aiProf.v, s) * f);
    }
    return s;
  };
  const SETUP = {
    br08: {
      init(r) {
        const T = r.T;
        r.pos0 = 4;
        r.start = 0;
        r.startU = 62;
        const ease = Math.max(0, r.ref.lap * 1.035 + 1 - 90.9);
        // 维特尔：历史上在汉密尔顿前 0.896 秒冲线，汉密尔顿这圈约 85.4 秒；格洛克约 90.9 秒冲线
        r.tVet = 84.5;
        r.tGlo = 90.9 + ease;
        const lap = r.aiProf.lap;
        const vet = r.addCar("VET", 46, 1);
        vet.f = r.calib(vet, r.tVet + ease * 0.55, q => q);
        const dec = s => 1.16 - 0.42 * G.clamp(s / T.len, 0, 1);
        // 先算格洛克在 13.144 秒里跑到的位置，再把整圈速度缩放到目标冲线时间
        let s0 = 0,
          t = 0;
        const k0 = (lap / 104) * 1.02;
        while (t < 13.144) {
          s0 += 2;
          t += 2 / Math.max(20, T.at(r.aiProf.v, s0) * k0 * dec(s0));
        }
        let I = 0;
        for (let s = s0; s < T.len; s += 4) I += 4 / (T.at(r.aiProf.v, s) * dec(s));
        const k = I / r.tGlo;
        const glo = r.addCar("GLO", s0, s => k * dec(s));
        const q = r.calib(glo, r.tGlo, q => s => q * dec(s));
        glo.f = q;
      },
      mu(r, s, n) {
        const w = r.pAbs / r.T.len;
        return 1.03 - 0.1 * w - (Math.abs(n - r.T.at(r.T.line, s)) > 5 ? 0.03 : 0);
      },
      tick(r) {
        const g = pick(r, "GLO"),
          v = pick(r, "VET");
        r.rainLevel = 0.5 + 0.5 * G.clamp(r.pAbs / r.T.len, 0, 1);
        r.gapGlo = r.gapTo(g);
        r.focus = g;
        if (r.t > 1.2) r.say("a", "车队", "格洛克还在用干胎，差 13 秒。他越跑越慢，追上他。");
        if (r.t > 14) r.say("m", "场边", "马萨已经冲线，他现在暂列冠军。");
        if (r.pAbs > r.T.len * 0.36) r.say("b", "车队", "雨更大了，出弯油门轻一点。");
        if (r.gapGlo < 6) r.say("c", "车队", "格洛克就在前面，不到 6 秒。");
        if (r.gapGlo < 2 && r.gapGlo > 0) r.say("d", "车队", "看到他了，别碰到他。");
        if (g.s < r.pAbs && r.position <= 5) r.say("e", "车队", "第 5 名，稳住，把车带回家！");
        if (r.position > 5 && g.s >= r.T.len && v.s >= r.T.len) r.end(false, "格洛克先一步冲线，你是第 6 名。冠军属于马萨。");
      },
      finish(r) {
        const g = pick(r, "GLO");
        r.finalPos = r.calcPos();
        if (r.finalPos <= 5) {
          r.margin = r.timeAt(r.pAbs) - r.timeAt(g.s);
          r.end(true, "第 " + r.finalPos + " 名冲线，" + (r.finalPos === 4 ? 99 : 98) + " 比 97，你是世界冠军。");
        } else r.end(false, "第 6 名冲线，差 1 分丢掉冠军。");
      },
    },
    gb20: {
      init(r) {
        r.pos0 = 1;
        r.start = 2020;
        r.startU = 30;
        r.tyre = 1;
        const lap = r.aiProf.lap,
          real = 87.1; // 维斯塔潘最快圈 1:27.097
        const tl = (r.timeAt(r.start) / lap) * 88.0;
        r.gap0 = 34 + (r.pace === 2 ? 4 : 0);
        let tv = tl - r.gap0;
        const k = lap / real;
        let s = 0; // tv 为负：还在上一圈
        const at = tt => {
          const L = tt / real,
            laps = Math.floor(L),
            q = (L - laps) * lap;
          let i = 0;
          while (i < r.T.N && r.aiProf.t[i + 1] < q) i++;
          return laps * r.T.len + (i + (q - r.aiProf.t[i]) / (r.aiProf.t[i + 1] - r.aiProf.t[i])) * r.T.ds;
        };
        r.addCar("VER", at(tv), k);
        r.verK = k;
        r.flatOn = 0;
      },
      tick(r, dt) {
        const P = r.P,
          v = pick(r, "VER");
        r.focus = v;
        r.gapV = (r.timeAt(r.pAbs) - r.timeAt(v.s)) / r.verK;
        if (r.t > 0.9 && !r.flatOn) {
          r.flatOn = 1;
          r.emit("burst");
          r.say("a", "车队", "左前胎没气了！慢一点，把车开回来。");
        }
        if (r.flatOn) {
          const u = P.u,
            over = Math.max(0, u - 52) / 24,
            load = Math.max(0, P.ay - 6) / 30; // 右弯压左前轮
          const w =
            0.0036 +
            0.034 * over * over +
            0.016 * load * load * Math.min(1, u / 35) +
            (P.brk > 0.55 ? 0.032 * (P.brk - 0.4) * Math.min(1, u / 40) : 0) +
            (P.surf === "kerb" ? 0.02 : P.surf !== "road" ? 0.035 : 0);
          r.wearRate = w;
          r.tyre = Math.max(0, r.tyre - w * dt * (r.pace === 2 ? 0.8 : 1));
          P.flat = G.damp(P.flat, 0.62 + 0.38 * (1 - r.tyre) + (r.tyre <= 0 ? 0.55 : 0), 2.5, dt);
          if (r.tyre <= 0) {
            if (!r.said.x) {
              r.emit("shred");
              P.damage = Math.max(P.damage, 0.5);
            }
            r.say("x", "车队", "轮胎整个散了，前翼也断了……");
            P.u -= Math.max(0, P.u - 21) * 0.9 * dt;
          }
          if (r.tyre < 0.45) r.say("w", "车队", "轮胎快撑不住了，直道别太快。");
        }
        if (r.t > 6) r.say("g0", "车队", "维斯塔潘落后 " + Math.round(r.gapV) + " 秒，他在全速追。");
        for (const q of [19, 10, 9, 8, 7, 6, 5, 4, 3])
          if (r.gapV < q + 0.3 && r.pAbs < r.T.len - 60) r.say("g" + q, "车队", q === 19 ? "差距 19 秒。" : q + " 秒。", 1.4);
        if (r.gapV < 0) r.end(false, r.tyre <= 0 ? "轮胎散架，维斯塔潘从旁边开了过去。" : "维斯塔潘在终点前追上了你。");
      },
      finish(r) {
        r.margin = r.gapV;
        r.finalPos = 1;
        r.end(true, "三个轮子冲线，领先 " + r.gapV.toFixed(1) + " 秒。");
      },
    },
    br16: {
      init(r) {
        r.pos0 = 3;
        r.start = 0;
        r.startU = 58;
        const T = r.T,
          L = T.len;
        const list = [
          ["RIC", 250, 0.74],
          ["KVY", 600, 0.73],
          ["OCO", 960, 0.72],
          ["NAS", 1340, 0.73],
          ["HUL", 1780, 0.74],
          ["SFV", 2220, 0.745],
          ["SAI", 2560, 0.75],
          ["PER", 2920, 0.755],
        ];
        const e = (r.aiProf.lap / r.ref.lap) * 1.15;
        for (const [id, D, f] of list) {
          const tp = r.timeAt(D, r.ref) * 1.03 + 1;
          r.addCar(id, placeFor(r, D, f * e, tp), f * e);
        }
        for (const c of r.cars) {
          const f = c.f;
          c.f = () => f * (1 - G.clamp((r.gapTo(c) - 5) * 0.02, 0, 0.09));
          c.bias = 0;
        }
      },
      mu(r, s, n) {
        // 橡胶磨光的行车线更滑，外侧粗糙路面更抓地；低洼处有积水
        const T = r.T,
          d = Math.abs(n - T.at(T.line, s));
        let m = G.lerp(0.8, 1.06, G.smooth(1.4, 3.4, d));
        const st = T.at(T.corner, s);
        m = G.lerp(0.97, m, G.clamp(st * 1.3 + 0.25, 0, 1));
        for (const p of PUDDLES) {
          const q = ((s - p[0] + T.len * 1.5) % T.len) - T.len / 2;
          if (Math.abs(q) < p[2] && Math.abs(n - p[1]) < p[3]) m *= 0.72;
        }
        return m;
      },
      tick(r) {
        let nx = null;
        for (const c of r.cars) if (c.s > r.pAbs && (!nx || c.s < nx.s)) nx = c;
        r.focus = nx;
        if (r.t > 1.2) r.say("a", "车队", "全雨胎，路面积水很多。找外侧的线，抓地力在那边。");
        if (r.position <= 9) r.say("b", "车队", "漂亮，外线有抓地力，继续。");
        if (r.position <= 6) r.say("c", "车队", "第 6 了，前面是维特尔。");
        if (r.position <= 4) r.say("d", "车队", "只剩佩雷兹，他后面就是领奖台。");
        if (r.position <= 3) r.say("e", "车队", "第 3！把车带回来。");
        if (r.t > 118) return r.end(false, "领先的车已经走远，你停在第 " + r.position + " 名。");
        const p = pick(r, "PER");
        if (p.s >= r.T.len && r.pAbs < r.T.len) r.end(false, "佩雷兹先冲线，你停在第 " + r.position + " 名。");
      },
      finish(r) {
        r.finalPos = r.calcPos();
        r.finalPos <= 3
          ? r.end(true, "第 3 名冲线，8 次超车，站上领奖台。")
          : r.end(false, "第 " + r.finalPos + " 名冲线，离领奖台还差 " + (r.finalPos - 3) + " 个位置。");
      },
    },
    ad21: {
      init(r) {
        r.pos0 = 1;
        r.start = -120;
        r.startU = 48;
        r.hamF = r.aiProf.lap / (r.ref.lap * 1.02);
        const c = r.addCar("HAM", -108, 1, { v: 48 });
        c.v = 48;
        r.phase = 0;
        c.f = s => r.hamF * (r.phase === 2 ? 0.955 : 1) * (1.012 - 0.055 * r.T.at(r.T.corner, s)); // 旧硬胎弯里慢，直道不慢
        r.t5 = 0.254 * r.T.len;
        r.t6 = 0.479 * r.T.len;
        r.t9 = 0.665 * r.T.len;
      },
      tick(r, dt) {
        const h = pick(r, "HAM"),
          d = h.s - r.pAbs,
          T = r.T;
        r.focus = h;
        r.gapH = r.gapTo(h);
        if (r.t > 0.8) r.say("a", "车队", "绿旗！只有这一圈，你换了软胎。");
        if (r.pAbs > T.len * 0.13 && d > 0) r.say("b", "车队", "5 号弯是机会，内线晚刹车。");
        h.attack = false;
        h.push = 0;
        h.towed = false;
        h.bias = 0;
        if (d > 0) {
          // 领先时：直道上小幅防守，入弯走常规线，内侧留空
          r.phase = r.phase === 1 ? 1 : 0;
          if (d < 26 && Math.abs(T.at(T.k, h.s)) < 0.003) h.bias = G.clamp((r.P.loc.n - h.n) * 0.22, -1.2, 1.2);
          if (d > 18) h.push = -G.smooth(18, 60, d) * 0.05;
        } else {
          if (r.pAbs > r.t9 + 260) r.phase = 2;
          else r.phase = 1;
          const b = -d;
          if (r.phase === 1) {
            if (b > 6 && r.pAbs > T.len * 0.06) r.say("c", "车队", "超过去了！他还会反击，守住内线。");
            const onStraight = r.pAbs > r.t5 + 80;
            if (onStraight) {
              h.attack = true;
              h.towed = b < 45;
              h.push = b < 70 ? 0.045 * G.smooth(70, 10, b) + 0.02 : 0.015 * (r.pace === 0 ? 1.6 : 1);
              if (b > 45) h.push = Math.max(h.push, 0.04 + 0.12 * G.smooth(45, 110, b));
              // 反应有延迟：每 0.7 秒重新选一侧
              if (!h.nextT || r.t > h.nextT) {
                h.nextT = r.t + 0.7;
                const pn = r.P.loc.n;
                const left = pn + T.hw[r.P.loc.i],
                  right = T.hw[r.P.loc.i] - pn;
                const nk = r.pAbs < r.t6 ? 1 : -1;
                const inside = nk;
                h.sideWant = Math.abs(left - right) < 2.2 ? inside : left > right ? -1 : 1;
              }
            }
          } else r.say("d", "车队", "他掉队了。最后几个弯，稳稳开回来。");
        }
        if (r.said.c && d > 0 && r.pAbs < T.len * 0.95) r.say("f", "车队", "他又超回来了，还有机会，跟紧。");
        if (r.heavy >= 2 && !r.pen) {
          r.pen = 5;
          r.emit("penalty");
          r.say("p", "赛会", "维斯塔潘造成碰撞，罚 5 秒。");
        }
        if (h.s >= T.len && r.pAbs < T.len) r.end(false, "汉密尔顿先冲线，第八个世界冠军是他的。");
      },
      finish(r) {
        const h = pick(r, "HAM"),
          m = (r.timeAt(r.pAbs) - r.timeAt(h.s)) / r.hamF;
        r.margin = m;
        r.finalPos = r.calcPos();
        if (r.finalPos > 1) r.end(false, "第 2 名冲线，冠军属于汉密尔顿。");
        else if (r.pen && m < r.pen) r.end(false, "你先冲线，但 5 秒罚时让冠军回到汉密尔顿手里。");
        else r.end(true, "第 1 名冲线，领先 " + m.toFixed(1) + " 秒，你是世界冠军。");
      },
    },
  };
  const PUDDLES = (G.PUDDLES = [
    [300, 3.5, 14, 2.2],
    [520, -4.5, 22, 1.8],
    [880, 1.0, 16, 2.4],
    [1300, -1.5, 14, 2.4],
    [1640, 3.8, 20, 1.8],
    [2100, -3.2, 16, 2.0],
    [2560, 0, 14, 2.4],
    [2960, 3.6, 18, 2.0],
    [3180, -4.2, 14, 1.6],
    [3560, 1.6, 26, 2.2],
    [3980, -2.6, 22, 2.4],
  ]);
  /* 与某辆车的前后距离（米，正为在前）。单圈关卡直接相减，多圈时由 Sprint 改写成最近的一侧 */
  Race.prototype.rel = function (c) {
    return c.s - this.pAbs;
  };
  G.Race = Race;
  G.SETUP = SETUP;
})();
