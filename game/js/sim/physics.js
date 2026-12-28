/* 车辆动力学：双轨简化的自行车模型 + 魔术公式轮胎。
   下压力随速度平方增加、纵向载荷转移、纵横向抓地力共用一个摩擦圆、抱死与空转、尾流减阻、坡度与倾角。
   所有力都除以质量，单位 m/s²。 */
"use strict";
(() => {
  const g0 = 9.81;
  G.SPEC = {
    v8_2008: {
      L: 3.1,
      a: 1.7,
      h: 0.28,
      inertia: 1.62,
      kd: 0.0031,
      bal: 0.45,
      drag: 0.00112,
      power: 905,
      brake: 0.96,
      alphaPk: 0.11,
      red: 19000,
      idle: 5000,
      tops: [30, 42, 53, 63, 73, 82, 91],
      cyl: 8,
      name: "V8",
    },
    v6_2016: {
      L: 3.45,
      a: 1.88,
      h: 0.29,
      inertia: 1.75,
      kd: 0.0033,
      bal: 0.45,
      drag: 0.00115,
      power: 930,
      brake: 0.96,
      alphaPk: 0.115,
      red: 12600,
      idle: 4500,
      tops: [27, 37, 47, 57, 66, 75, 84, 95],
      cyl: 6,
      name: "V6",
    },
    v6_2020: {
      L: 3.7,
      a: 2.02,
      h: 0.29,
      inertia: 1.9,
      kd: 0.0039,
      bal: 0.45,
      drag: 0.00118,
      power: 960,
      brake: 0.97,
      alphaPk: 0.1,
      red: 12600,
      idle: 4500,
      tops: [27, 37, 47, 57, 66, 75, 84, 95],
      cyl: 6,
      name: "V6",
    },
    /* 2026：轴距 3.4 米、更轻更窄，下压力更小；内燃机和电机各约一半功率。sm 是直道模式下阻力和下压力剩下的比例 */
    v6_2026: {
      L: 3.4,
      a: 1.86,
      h: 0.285,
      inertia: 1.72,
      kd: 0.0034,
      bal: 0.45,
      drag: 0.00106,
      power: 935,
      brake: 0.97,
      alphaPk: 0.1,
      red: 12600,
      idle: 4500,
      tops: [27, 37, 47, 57, 66, 75, 85, 97],
      cyl: 6,
      name: "V6",
      vmax: 97,
      smD: 0.7,
      smL: 0.64,
    },
  };
  G.profParams = (spec, mu) => ({
    mu,
    kd: spec.kd,
    drag: spec.drag,
    power: spec.power * 0.97,
    brake: spec.brake * 0.9,
    vmax: spec.vmax || 93,
    smD: spec.smD,
  });
  class Car {
    constructor(T, spec, mu) {
      this.T = T;
      this.sp = spec;
      this.mu = mu;
      this.x = this.z = this.psi = 0;
      this.u = 0;
      this.v = 0;
      this.r = 0;
      this.delta = 0;
      this.steer = 0;
      this.ax = 0;
      this.ay = 0;
      this.thr = 0;
      this.brk = 0;
      this.gear = 1;
      this.rpm = 8000;
      this.shiftT = 0;
      this.loc = { i: 0, s: 0, n: 0, psi: 0 };
      this.spin = 0;
      this.lock = 0;
      this.slide = 0;
      this.surf = "road";
      this.pitch = 0;
      this.roll = 0;
      this.heave = 0;
      this.pv = this.rv = this.hv = 0;
      this.wheel = 0;
      this.wheelR = 0;
      this.flat = 0;
      this.tow = 0;
      this.boost = 0;
      this.stuck = 0;
      this.y = 0;
      this.gripNow = mu;
      this.damage = 0;
      this.time = 0;
      this.reset = 0;
      this.aero = 0;
      this.tap = 0;
    }
    place(s, n, u) {
      const q = this.T.pos(s, n);
      this.x = q.x;
      this.z = q.z;
      this.psi = q.psi;
      this.u = u;
      this.v = 0;
      this.r = 0;
      this.steer = 0;
      this.delta = 0;
      this.T.locate(q.x, q.z, null, this.loc);
      this.y = q.y;
      this.gear = 1;
      while (this.gear < this.sp.tops.length && u > this.sp.tops[this.gear - 1] * 0.97) this.gear++;
      this.rpm = (this.sp.red * u) / this.sp.tops[this.gear - 1];
    }
    /* env: {mu(s,n)->倍率, aid:0|1|2, line:Float32Array} */
    step(dt, inp, env, ev) {
      const T = this.T,
        sp = this.sp,
        L = sp.L,
        a = sp.a,
        b = L - a,
        loc = this.loc;
      this.time += dt;
      T.locate(this.x, this.z, loc.i, loc);
      const hw = T.hw[loc.i],
        off = Math.abs(loc.n) - hw,
        hasKerb = !T.kerbL || (loc.n < 0 ? T.kerbL[loc.i] : T.kerbR[loc.i]) > 0;
      let surf = off > 1.3 ? "grass" : off > -0.3 ? (hasKerb ? "kerb" : off <= 0.25 ? "road" : "grass") : "road";
      if (surf === "grass" && env.tarmac) surf = "runoff";
      else if (surf === "grass" && T.gravel && T.gravel[loc.i] && off > 3.5 && loc.n * T.k[loc.i] < 0) surf = "gravel";
      const wasGrass = this.surf;
      this.surf = surf;
      if (surf !== wasGrass && ev) ev("surface", surf);
      let mu =
        this.mu *
        env.mu(loc.s, loc.n) *
        (surf === "gravel" ? 0.42 : surf === "grass" ? 0.52 : surf === "runoff" ? 0.8 : surf === "kerb" ? 0.93 : 1) *
        (1 - 0.1 * this.damage);
      this.gripNow = mu;
      const u = Math.max(this.u, 0.5),
        bank = T.steep ? T.bank[loc.i] * G.smooth(T.hw[loc.i] + 2.2, T.hw[loc.i] + 0.4, Math.abs(loc.n)) : T.bank[loc.i], // 陡弯只有路面是斜的，两边是平的
        press = (this.press = T.steep ? Math.max(0, u * this.r * bank) : 0), // 陡弯把车往路面上压，多出来的抓地力
        df = sp.kd * u * u * (1 - 0.3 * this.damage) * (1 - 0.12 * this.tow) * (1 - (1 - (sp.smL || 1)) * this.aero) + press;
      const slope = T.slope[loc.i];
      // 载荷（每单位质量）
      const lt = (G.clamp(this.ax, -45, 16) * sp.h) / L;
      const Nf = Math.max(0.6, (g0 * b) / L + df * sp.bal - lt),
        Nr = Math.max(0.6, (g0 * a) / L + df * (1 - sp.bal) + lt);
      // 踏板
      this.thr = G.damp(this.thr, inp.thr, inp.thr > this.thr ? 11 : 26, dt);
      this.brk = G.damp(this.brk, inp.brk, inp.brk > this.brk ? 16 : 30, dt);
      // 转向：手指位置对应期望曲率，再由前馈 + 横摆反馈算出前轮转角；转角始终限制在前轮抓地力峰值附近
      const pk = sp.alphaPk * (1 + 0.5 * (1.75 - Math.min(1.75, this.mu))),
        kg = (mu * (g0 + df)) / (u * u),
        kFull = Math.min(0.36 / L, kg * 1.12);
      this.kFull = kFull;
      const sRaw = G.clamp(inp.steer, -1, 1);
      this.steer = G.damp(this.steer, sRaw, 20, dt);
      let kd = Math.sign(this.steer) * Math.pow(Math.abs(this.steer), 1.6) * kFull;
      const ld = Math.max(7, u * 0.4),
        beta = Math.atan2(this.v, u),
        hdg = G.wrapPi(this.psi + beta);
      if (env.aid === 2) {
        // 新手：沿参考线行驶，玩家只需修正
        const q = T.pos(loc.s + ld, T.at(env.line, loc.s + ld)),
          e = G.wrapPi(Math.atan2(q.x - this.x, -(q.z - this.z)) - hdg);
        kd += ((2 * Math.sin(e)) / ld) * (1 - 0.6 * Math.abs(this.steer));
      } else if (env.aid === 1) {
        // 标准：补一部分弯道转角，并轻微回正到赛道方向
        const q = T.pos(loc.s + ld, 0);
        kd += (T.at(T.k, loc.s + u * 0.12) * 0.5 + (G.wrapPi(q.psi - hdg) / ld) * 0.3) * (1 - 0.45 * Math.abs(this.steer));
      }
      if (this.flat > 0) {
        const wob = Math.sin(this.wheel * 0.25) * 0.5 + Math.sin(this.wheel * 0.57) * 0.3;
        kd -= this.flat * kFull * (0.17 + 0.12 * wob) * G.smooth(5, 40, u);
      }
      kd = G.clamp(kd, -kFull, kFull);
      const thF = Math.atan2(this.v + a * this.r, u),
        lim = pk * (env.aid === 0 ? 1.7 : 1.15),
        kr = env.aid === 0 ? 0.09 : env.aid === 1 ? 0.17 : 0.2;
      let d =
        Math.atan(L * kd) +
        kr * (kd * u - this.r) +
        (env.aid === 0 ? 0.35 : 0.75) * Math.sign(beta) * Math.max(0, Math.abs(beta) - pk * 0.6);
      d = G.clamp(G.clamp(d, thF - lim, thF + lim), -0.46, 0.46);
      this.delta = G.damp(this.delta, d, 30, dt);
      // 前轮瘪胎：右弯时载荷压在左前轮，前轴抓地力损失更大；拖滞把车头拉向左
      let muF = mu,
        pull = 0,
        drg = 0;
      if (this.flat > 0) {
        const ll = G.clamp(0.5 + (this.ay / Math.max(8, mu * (g0 + df))) * 0.5, 0, 1);
        muF = mu * (1 - this.flat * (0.1 + 0.34 * ll));
        drg = this.flat * (0.9 + 0.012 * u);
        pull = ((drg * 0.8) / sp.inertia) * 0.32;
      }
      const aR0 = -Math.atan2(this.v - b * this.r, u) / pk;
      // 驱动
      if (this.shiftT > 0) this.shiftT -= dt;
      const pw = sp.power * (1 + this.boost * 0.17) * (1 - 0.25 * this.damage);
      let drive = this.shiftT > 0 ? 0 : this.thr * Math.min(pw / Math.max(u, 9), 17.5);
      if (this.thr < 0.05) drive -= 1.6 * Math.min(1, u / 30);
      const capF = muF * Nf,
        capR = mu * Nr * 1.07 * (1 - this.tap);
      if (this.tap > 0) this.tap = Math.max(0, this.tap - dt * 0.5);
      // 制动力按前后轴载荷分配，后轴略少，避免带刹车入弯甩尾
      const req = this.brk * 58,
        sf = G.clamp(Nf / (Nf + Nr) + 0.05, 0.5, 0.8);
      let bf = req * sf,
        br = req * (1 - sf);
      // 辅助限制空转与抱死；关闭辅助时超限会真的打滑
      const tc = env.aid > 0 ? 0.86 : 9,
        abs = env.aid > 0 ? 0.93 : 0.99;
      const uR = Math.min(0.96, Math.abs(this._fyr || 0) / capR);
      if (env.aid > 0) drive = Math.min(drive, capR * Math.max(0.18, tc * Math.sqrt(1 - uR * uR * (env.aid === 2 ? 1 : 0.82))));
      let lockF = 0;
      if (bf > capF * abs) {
        if (env.aid === 0) lockF = G.clamp((bf / capF - 1) * 0.9, 0, 1) * (this.brk > 0.93 ? 1 : 0.25);
        bf = capF * (abs - 0.12 * lockF);
      }
      br = Math.min(br, capR * 0.74 * Math.sqrt(1 - uR * uR * (env.aid > 0 ? 1 : 0.55)));
      const exc = env.aid > 0 ? G.clamp(Math.abs(aR0) - 0.95, 0, 1.6) : 0;
      if (exc > 0) {
        drive *= Math.max(0, 1 - exc * 1.4);
        br *= Math.max(0, 1 - exc);
      } // 车身稳定辅助
      let fxR = drive - br,
        spin = 0;
      if (fxR > capR * 0.97) {
        spin = G.clamp(fxR / (capR * 0.97) - 1, 0, 1.4);
        fxR = capR * (0.95 - 0.1 * spin);
      }
      this.spin = G.damp(this.spin, spin, 14, dt);
      this.lock = G.damp(this.lock, Math.max(lockF, this.brk > 0.8 && u > 15 ? 0.12 : 0), 18, dt);
      const fR = Math.max(0.3, Math.sqrt(Math.max(0.02, 1 - (fxR / capR) ** 2)) * (1 - 0.45 * Math.min(1, spin))),
        fF = Math.max(0.22, Math.sqrt(Math.max(0.02, 1 - (bf / capF) ** 2 * 0.8)) * (1 - 0.75 * lockF));
      const B = 1.62 / pk,
        C = 1.46,
        slipCurve = al => Math.sin(C * Math.atan(B * al));
      const aF = this.delta - Math.atan2(this.v + a * this.r, u),
        aR = -Math.atan2(this.v - b * this.r, u);
      const low = G.smooth(5, 11, u);
      let fyF = capF * fF * slipCurve(aF),
        fyR = capR * fR * slipCurve(aR);
      this._fyr = G.damp(this._fyr || 0, fyR, 30, dt);
      const dragA =
        sp.drag * u * u * (1 - 0.36 * this.tow) * (1 - (1 - (sp.smD || 1)) * this.aero) * (1 + 0.15 * this.damage) +
        0.12 +
        drg +
        (surf === "gravel" ? 3.6 + 0.1 * u : surf === "grass" ? 2.2 + 0.07 * u : surf === "runoff" ? 0.8 : 0);
      const fx = fxR - bf - dragA - fyF * Math.sin(this.delta) - g0 * slope;
      const fy = fyF * Math.cos(this.delta) + fyR + g0 * bank;
      let du = fx + this.v * this.r,
        dv = fy - u * this.r,
        dr = (a * fyF * Math.cos(this.delta) - b * fyR) / sp.inertia - pull - this.r * 2.2 + beta * exc * (env.aid === 2 ? 60 : 38);
      this.u += du * dt;
      this.v += dv * dt;
      this.r += dr * dt;
      if (this.u < 0.3) this.u = 0.3;
      if (low < 1) {
        const rk = (u * Math.tan(this.delta)) / L;
        this.r = G.lerp(rk, this.r, low);
        this.v *= G.lerp(Math.exp(-8 * dt), 1, low);
      }
      this.ax = G.damp(this.ax, fx, 14, dt);
      this.ay = G.damp(this.ay, fy, 14, dt);
      this.slide = G.damp(this.slide, Math.max(Math.abs(aF) / pk, Math.abs(aR) / pk), 12, dt);
      this.beta = beta;
      this.alphaF = aF / pk;
      this.alphaR = aR / pk;
      this.psi += this.r * dt;
      const sn = Math.sin(this.psi),
        cs = Math.cos(this.psi);
      this.x += (sn * this.u + cs * this.v) * dt;
      this.z += (-cs * this.u + sn * this.v) * dt;
      this.wheel += ((this.u * dt) / 0.33) * (1 - this.lock * (lockF > 0.3 ? 0.9 : 0));
      this.wheelR += ((this.u * dt) / 0.33) * (1 + this.spin * 0.6);
      T.locate(this.x, this.z, loc.i, loc);
      // 护墙：按车的四个角算撞击（contact.js），斜着蹭会被带正，正着撞会停住，撞到一头会把车打横
      const wl = T.wl[loc.i],
        wr = T.wr[loc.i],
        hwc = env.hw || 0.95;
      if (loc.n > wr - 3.2 || loc.n < -wl + 3.2) {
        const q = T.pos(loc.s, 0, this._w || (this._w = {})),
          rel = G.wrapPi(this.psi - q.psi),
          cr = Math.cos(rel),
          sr = Math.sin(rel),
          W = G.WALL,
          vn = G.wallHit(loc.n, rel, this.u * cr - this.v * sr, this.u * sr + this.v * cr, this.r, sp.inertia, hwc, wl, wr);
        if (W.dn) {
          this.x += Math.cos(q.psi) * W.dn;
          this.z += Math.sin(q.psi) * W.dn;
          loc.n += W.dn;
        }
        if (vn > 0) {
          this.u = Math.max(0.3, W.vt * cr + W.vn * sr);
          this.v = W.vn * cr - W.vt * sr;
          this.r = W.w * (env.aid ? 0.75 : 1);
          if (vn > 3) {
            this.damage = Math.min(1, this.damage + vn * 0.018);
            ev && ev("wall", vn);
          }
        }
      }
      // 换挡与转速
      const top = sp.tops[this.gear - 1];
      let rpm = ((sp.red * this.u) / top) * (1 + this.spin * 0.12);
      if (this.shiftT <= 0) {
        if (rpm > sp.red * 0.985 && this.gear < sp.tops.length) {
          this.gear++;
          this.shiftT = 0.035;
          ev && ev("up");
        } else if (this.gear > 1 && this.u < sp.tops[this.gear - 2] * (this.brk > 0.2 ? 0.86 : 0.74)) {
          this.gear--;
          this.shiftT = 0.02;
          ev && ev("down");
        }
      }
      rpm = Math.max(sp.idle, Math.min(sp.red * 1.02, ((sp.red * this.u) / sp.tops[this.gear - 1]) * (1 + this.spin * 0.12)));
      this.rpm = G.damp(this.rpm, rpm, 45, dt);
      // 车身姿态（弹簧阻尼）
      const sprg = (p, vname, target, k, c) => {
        this[vname] += ((target - this[p]) * k - this[vname] * c) * dt;
        this[p] += this[vname] * dt;
      };
      sprg("pitch", "pv", -this.ax * 0.00042, 420, 26);
      sprg("roll", "rv", this.ay * 0.00035, 420, 26);
      const bump =
        (G.noise.n2(loc.s * 0.35, 3.3, 4096, 64) - 0.5) * 0.01 * G.smooth(5, 60, u) +
        (surf === "kerb"
          ? Math.sin(loc.s * 2.6) * 0.012
          : surf === "grass" || surf === "gravel"
            ? (G.noise.n2(loc.s * 0.9, 9.1, 4096, 64) - 0.5) * 0.09
            : 0) +
        (this.flat ? Math.sin(this.wheel) * 0.009 * this.flat : 0);
      sprg("heave", "hv", bump, 900, 34);
      const q = T.pos(loc.s, loc.n, this._q || (this._q = {}));
      this.y = q.y;
      this.slopeA = Math.atan(slope);
      this.bankA = bank;
      // 卡住或掉头后复位
      if ((this.u < 3.5 && this.time > 1.5) || Math.abs(G.wrapPi(this.psi - loc.psi)) > 1.9) this.stuck += dt;
      else this.stuck = Math.max(0, this.stuck - dt * 2);
      if (this.stuck > 0.9) {
        this.stuck = 0;
        const dm = this.damage;
        this.place(loc.s, G.clamp(loc.n, -hw + 2, hw - 2) * 0.5, 14);
        this.damage = dm;
        this.reset++;
        ev && ev("reset");
      }
    }
  }
  G.Car = Car;
  /* 自动驾驶：只用于计算参考圈速、难度校准和自动化测试 */
  G.autopilot = (car, prof, line, skill, o) => {
    const T = car.T,
      s = car.loc.s,
      u = car.u,
      mu = car.gripNow,
      df = car.sp.kd * u * u + (car.press || 0),
      W = (o && o.w) || 2.1;
    o = o || {};
    const s1 = s + u * 0.1,
      e = car.loc.n - T.at(line, s) - (o.bias || 0),
      dn = (T.at(line, s + 4) - T.at(line, s - 4)) / 8,
      hdg = G.wrapPi(car.psi + Math.atan2(car.v, u) - car.loc.psi) - dn;
    const kk = T.at(o.k || T.lineK, s1 + 2) - (W * W * e + 2 * 0.85 * W * u * Math.sin(hdg)) / (u * u + 60);
    const sr = G.clamp(kk / Math.min(0.36 / car.sp.L, ((mu * (g0 + df)) / (u * u)) * 1.12), -1, 1),
      vt = Math.min(T.at(prof.v, s + u * 0.06 + 2), o.vcap || 999) * skill;
    const nr = 9.81 * 0.55 + df * 0.55 + car.ax * 0.09,
      uR = Math.min(0.95, Math.abs(car._fyr || 0) / (mu * nr)),
      tmax = o.tc ? G.clamp((mu * nr * 0.8 * Math.sqrt(1 - uR * uR)) / Math.min(car.sp.power / Math.max(u, 9), 17.5), 0.05, 1) : 1;
    return {
      steer: Math.sign(sr) * Math.pow(Math.abs(sr), 1 / 1.6),
      thr: u < vt ? G.clamp((vt - u) * 0.6 + 0.2, 0, tmax) : 0,
      brk: u > vt + 0.8 ? G.clamp((u - vt) * 0.22, 0, 1) : 0,
    };
  };
})();
