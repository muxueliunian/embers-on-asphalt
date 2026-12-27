/* 对手怎么开车。单圈关卡（race.js）和多圈比赛（sprint.js）共用这里的动作：看路况、跟车、变线、被撞后打滑和找回车头。
   Sprint 的战术（起步选线、进攻、防守、放弃）也在这里，进站和规则仍在 sprint.js。
   对手在赛道坐标里运动：s 里程，n 横向位置，v 沿赛道速度，nv 横向速度，yaw 相对赛道方向的偏航，yr 偏航角速度。 */
"use strict";
(() => {
  const LEN = 5.4,
    SEP = 2.22,
    R = G.Race.prototype,
    clamp = G.clamp,
    sat = x => x / Math.sqrt(1 + x * x);

  /* 从速度曲线里找出每个弯：b 刹车点、a 弯心、x 出弯，dir 方向（右为 1），drop 要刹掉多少速度。nxt[i] 是第 i 个样本之后（含弯内）的那个弯 */
  G.corners = (T, prof) => {
    if (prof.cor) return prof.cor;
    const N = T.N,
      v = prof.v,
      w = T.w,
      L = [],
      ds = T.ds;
    for (let i = 0; i < N; i++) {
      let mn = true;
      for (let j = 1; j <= 7 && mn; j++) mn = v[i] <= v[w(i - j)] && v[i] < v[w(i + j)];
      if (!mn) continue;
      let b = 0;
      while (b < N / 3 && v[w(i - b - 1)] >= v[w(i - b)] - 0.02) b++;
      const top = v[w(i - b)],
        drop = top - v[i];
      while (b > 0 && v[w(i - b + 1)] > top - 0.6) b--;
      if (drop < 5) continue;
      let k = 0;
      for (let j = -6; j <= 6; j++) k += T.lineK[w(i + j)];
      let x = 0;
      while (x < 60 && Math.abs(T.lineK[w(i + x)]) > 0.0035) x++;
      L.push({ a: i, b: i - b, x: i + Math.max(5, x), dir: Math.sign(k) || 1, drop, v: v[i] });
    }
    const nxt = new Int16Array(N);
    for (let i = 0; i < N; i++) {
      let best = 0,
        bd = 1e9;
      L.forEach((c, q) => {
        const d = (((c.x - i) % N) + N) % N;
        if (d < bd) {
          bd = d;
          best = q;
        }
      });
      nxt[i] = best;
    }
    return (prof.cor = { L, nxt, ds });
  };
  /* 离 s 最近的下一个弯，写进 o：db 到刹车点、da 到弯心（进弯后为负） */
  const ahead = (T, C, s, o) => {
    const u = (((s % T.len) + T.len) % T.len) / T.ds,
      q = (o.c = C.L[C.nxt[Math.floor(u) % T.N]]),
      h = T.N / 2,
      f = i => {
        let d = i - u;
        while (d > h) d -= T.N;
        while (d < -h) d += T.N;
        return d * T.ds;
      };
    let dx = q.x - u;
    while (dx < 0) dx += T.N;
    while (dx >= T.N) dx -= T.N;
    const dX = dx * T.ds;
    o.da = dX - (q.x - q.a) * T.ds;
    o.db = dX - (q.x - q.b) * T.ds;
    return o;
  };

  /* ---------- 共用动作 ---------- */
  /* 新建对手时的初始状态。性格由 Sprint 另外赋值 */
  R.fresh = function (c) {
    c.yaw = c.yr = 0;
    c.loose = 0;
    c.dmg = 0;
    c.nb = [];
    c.look = 0;
    c.nt = c.n;
    c.skid = 0;
    c.lo = -99;
    c.hi = 99;
    c.K = { c: null, da: 0, db: 0 };
  };
  /* 刹得住多少（m/s²）：轮胎抓地加下压力，速度越低刹得越慢 */
  R.stopA = function (v, g) {
    const sp = this.sp;
    return this.L.mu * g * (9.81 + sp.kd * v * v) * 0.92 + sp.drag * v * v;
  };
  /* 跟车：不能撞上（按前车现在的速度和自己的制动力算出安全速度），也不想贴得太近。返回允许的速度，soft 是只需松油门的那部分 */
  const F = { hard: 0, soft: 0 };
  R.follow = function (c, o, q, th, g) {
    const gap = q - LEN,
      vo = Math.max(0, o.v),
      b = this.stopA(c.v, g) * 0.72;
    F.hard = Math.sqrt(vo * vo + 2 * b * Math.max(0, gap - 0.7));
    if (gap < 0.7) F.hard = Math.min(F.hard, Math.max(0, vo - (0.7 - gap) * 4));
    const want = 0.9 + th * c.v;
    F.soft = vo + (gap - want) * (gap < want ? 0.55 : 1.5);
    return F;
  };
  /* 纵向：按目标速度踩油门和刹车。acc 是此刻的最大加速度，soft 是跟车想要的速度，只用松油门和轻刹去满足 */
  R.pedal = function (c, dt, vt, soft, acc, g) {
    const v = c.v;
    let a = clamp((vt - v) * 9, -this.stopA(v, g), acc);
    if (soft < vt) a = Math.min(a, clamp((soft - v) * 2.2, -9, acc));
    c.v = Math.max(0, v + a * dt);
    c.brk = G.damp(c.brk, a < -9 ? 1 : 0, 14, dt);
    c.thr = a > 0.5 ? 1 : 0;
  };
  /* 横向：往 nt 走，横移速度和加速度都有限，快到旁边那辆车（lo、hi）时提前收住。车头跟着走向转，被轻碰后像弹簧一样回正 */
  R.steerTo = function (c, dt, nt) {
    const v = c.v,
      T = this.T,
      lim = Math.min(5.2, 0.4 + v * 0.19),
      A = 11,
      want = clamp(
        (nt - c.n) * 2.2,
        -Math.min(lim, c.n > c.lo ? Math.sqrt(2 * A * (c.n - c.lo)) : 0),
        Math.min(lim, c.n < c.hi ? Math.sqrt(2 * A * (c.hi - c.n)) : 0),
      ),
      halt = Math.abs(want) < Math.abs(c.nv) || want * c.nv < 0,
      da = (v < 12 ? 9 : halt ? 24 : 16) * dt;
    c.nv += clamp((want - c.nv) * Math.min(1, (halt ? 16 : 9) * dt), -da, da);
    c.n += c.nv * dt;
    const yt = Math.atan2(c.nv, Math.max(v, 7));
    c.yr += ((yt - c.yaw) * 70 - c.yr * 15) * dt;
    c.yaw += c.yr * dt;
    if (Math.abs(c.yaw - yt) > 0.24) c.loose = 1e-3;
    const k = T.at(T.k, c.s);
    c.s += (c.v * dt) / Math.max(0.4, 1 - k * c.n);
    c.wheel += (c.v * dt) / 0.34;
    c.steer = G.damp(c.steer, k * 3.4 + c.nv * 0.02 - (c.yaw - yt) * 1.2, 10, dt);
    c.skid = G.damp(c.skid, 0, 6, dt);
  };
  /* 失去控制：前后轴各自的侧偏力推着车走，车手反打方向；侧滑角太大就锁死四轮打转，停下后等空档再掉头归队 */
  R.slideOut = function (c, dt, nt, g) {
    const T = this.T,
      sp = this.sp,
      k = T.at(T.k, c.s),
      hw = T.at(T.hw, c.s);
    c.loose += dt;
    c.rear = Math.max(0, (c.rear || 0) - dt * 0.55);
    const b = sp.L - sp.a,
      off = Math.abs(c.n) - hw;
    if (c.stop > 0) {
      // 停在原地，看后面没车再掉头
      c.stop -= dt;
      c.v = 0;
      c.nv = 0;
      c.brk = 1;
      c.thr = 0;
      if (c.stop <= 0) {
        let clear = true;
        if ((c.waitT = (c.waitT || 0) + 0.4) < 5)
          for (const o of this.pack())
            if (o !== c && !o.out && !o.pit) {
              const q = this.near(o.s - c.s);
              if (q < 3 && q > -Math.max(12, o.v * 1.6)) clear = false;
            }
        if (clear) {
          c.stop = 0;
          c.turn = 1;
          c.waitT = 0;
        } else c.stop = 0.4;
      }
      return;
    }
    if (c.turn) {
      const d = clamp(-c.yaw, -2.0 * dt, 2.0 * dt);
      c.yaw += d;
      c.yr = 0;
      c.brk = 0;
      c.thr = 1;
      c.v = G.damp(c.v, 6 * Math.max(0.15, Math.cos(c.yaw)), 3, dt);
      c.n += c.v * Math.sin(c.yaw) * dt;
      c.s += c.v * Math.cos(c.yaw) * dt;
      c.wheel += (c.v * dt) / 0.34;
      c.steer = clamp(-c.yaw, -0.4, 0.4);
      c.skid = 0.25;
      if (Math.abs(c.yaw) < 0.05) {
        c.turn = 0;
        c.loose = 0;
        c.nv = 0;
      }
      return;
    }
    const cy = Math.cos(c.yaw),
      sy = Math.sin(c.yaw),
      ub = c.v * cy + c.nv * sy,
      wb = c.nv * cy - c.v * sy,
      spd = Math.hypot(ub, wb),
      w = c.yr + k * c.v,
      mu = this.L.mu * g * (off > 0.5 ? 0.5 : 1),
      N = 9.81 + sp.kd * ub * ub * 0.8,
      be = Math.atan2(wb, Math.abs(ub) + 0.5);
    let al, aw, dw;
    if (Math.abs(be) < 0.62 && ub > 4) {
      // 还能救：顺着滑动方向反打，松油门
      const den = Math.abs(ub) + 1,
        st = clamp(be * 0.95 + clamp((nt - c.n) * 0.02 - c.yaw, -0.2, 0.2) * 0.5 + sp.L * k, -0.42, 0.42) * G.smooth(0.08, 0.34, c.loose),
        ff = -mu * N * 0.47 * sat((Math.atan2(wb + sp.a * w, den) - st) / 0.09),
        fr = -mu * N * 0.53 * (1 - c.rear) * sat(Math.atan2(wb - b * w, den) / 0.09);
      al = -4 - sp.drag * ub * ub;
      aw = ff + fr;
      dw = (sp.a * ff - b * fr) / sp.inertia - w * 0.9;
      c.steer = clamp(st, -0.45, 0.45);
    } else {
      // 打转：四轮抱死，摩擦力和运动方向相反
      const q = (mu * 9.81 * 0.82) / Math.max(spd, 0.8);
      al = -ub * q;
      aw = -wb * q;
      dw = -Math.sign(w) * Math.min(Math.abs(w) / dt, 7.4 * mu * Math.min(1, (Math.abs(w) * 1.7) / Math.max(spd, 1))) - w * 0.15;
      c.steer = 0;
    }
    c.v += (al * cy - aw * sy + k * c.v * c.nv) * dt;
    c.nv += (al * sy + aw * cy - k * c.v * c.v) * dt;
    c.yr += dw * dt;
    c.yaw = G.wrapPi(c.yaw + c.yr * dt);
    c.n += c.nv * dt;
    c.s += (c.v * dt) / Math.max(0.4, 1 - k * c.n);
    c.wheel += Math.abs(be) < 0.62 ? (ub * dt) / 0.34 : 0;
    c.brk = 1;
    c.thr = 0;
    c.skid = G.damp(c.skid, clamp(Math.abs(be) * 3 + Math.abs(c.yr) * 0.2, 0, 1) * G.smooth(2, 9, spd), 12, dt);
    const hit = this.wallAI(c);
    if (hit > 7) this.hurt(c, hit);
    if (spd < 2.2) {
      c.v = c.nv = c.yr = 0;
      if (Math.abs(c.yaw) < 0.5) {
        c.turn = 1;
      } else c.stop = 0.7 + this.rnd() * 1.3;
    } else if (c.loose > 0.25 && c.rear < 0.2 && Math.abs(be) < 0.09 && Math.abs(c.yaw) < 0.22 && Math.abs(c.yr) < 0.45) c.loose = 0;
  };
  R.wallAI = function (c) {
    const T = this.T,
      wl = T.at(T.wl, c.s),
      wr = T.at(T.wr, c.s);
    if (c.n > -wl + 3.2 && c.n < wr - 3.2) return 0;
    const W = G.WALL,
      k = T.at(T.k, c.s) * c.v,
      f = G.wallHit(c.n, c.yaw, c.v, c.nv, c.yr + k, this.sp.inertia, this.hwCar, wl, wr);
    c.n += W.dn;
    c.v = Math.max(-4, W.vt);
    c.nv = W.vn;
    c.yr = W.w - k;
    return f;
  };
  R.rnd = function () {
    return (this.rn || (this.rn = G.rng(this.seed)))();
  };
  /* 场上所有车，玩家也在里面，写成和对手一样的 {s,n,v,nv} */
  R.pack = function () {
    if (!this.pk || this.pk.length !== this.cars.length + 1)
      this.pk = [this.pl || (this.ego = { me: true, s: 0, n: 0, v: 0, nv: 0, yaw: 0 }), ...this.cars];
    return this.pk;
  };
  /* 每 0.1 秒更新一次附近的车，各车错开 */
  R.nearby = function (c, A) {
    const nb = c.nb;
    nb.length = 0;
    for (const o of A) {
      if (o === c || o.out || (o.pit && !o.merge)) continue;
      const q = this.near(o.s - c.s);
      if (q > -32 && q < 90) nb.push(o);
    }
  };

  /* ---------- 单圈关卡 ---------- */
  R.stepAI = function (c, dt) {
    const T = this.T,
      P = this.P,
      f = typeof c.f === "function" ? c.f(c.s) : c.f,
      ds = this.pAbs - c.s,
      me = this.pack()[0];
    if ((c.look -= dt) <= 0) {
      c.look = 0.1;
      this.nearby(c, this.pack());
    }
    let vt = T.at(this.aiProf.v, c.s + c.v * 0.07) * f * (1 + (c.push || 0)) * (1 - 0.06 * c.dmg),
      nt = T.at(T.line, c.s + c.v * 0.3) + c.bias,
      soft = 1e3;
    const lim = T.at(T.hw, c.s) - 1.25;
    // 与玩家并排时让出一个车位；玩家在前且同线时跟车或变线
    if (Math.abs(ds) < 7.5) {
      const side = P.loc.n > c.n ? 1 : -1,
        room = P.loc.n - side * 2.55;
      if (side > 0 ? nt > room : nt < room) nt = room;
    } else if (ds > 0 && ds < 38 && c.v > P.u - 3 && Math.abs(P.loc.n - nt) < 2.3 && c.attack) nt = P.loc.n + (c.sideWant || 0) * 2.7;
    for (const o of c.nb) {
      const q = o.s - c.s;
      if (q > 3.5 && q < 80 && Math.abs(o.n - c.n) < 2.1) {
        this.follow(c, o, q, o === me ? 0.06 : 0.16, 1);
        vt = Math.min(vt, F.hard);
        soft = Math.min(soft, F.soft);
      }
    }
    if (c.loose) {
      this.slideOut(c, dt, clamp(nt, -lim, lim), 1);
      return;
    }
    if (Math.abs(c.n) > lim + 1.6) vt = Math.min(vt, 38);
    const pw = Math.min(16, this.sp.power / Math.max(c.v, 10)) - this.sp.drag * c.v * c.v * (c.towed ? 0.72 : 1);
    this.pedal(c, dt, Math.max(4, vt), soft, Math.max(1.5, pw), 1);
    this.steerTo(c, dt, clamp(nt, -lim, lim));
  };

  /* ---------- 多圈比赛：车手性格 ---------- */
  /* 每个人不一样：反应、起步、进攻欲、防守、稳定性、弯快还是直道快、习惯的走线 */
  G.driverStyle = rn => {
    const n = () => (rn() + rn() + rn()) / 1.5 - 1;
    return {
      react: Math.max(0.13, 0.205 + n() * 0.09),
      jump: clamp(0.985 + n() * 0.08, 0.88, 1.06),
      bog: rn() < 0.05 ? 1.1 : 0,
      aggr: clamp(0.5 + n() * 0.5, 0.05, 0.95),
      guard: clamp(0.5 + n() * 0.5, 0.05, 0.95),
      sure: clamp(0.6 + n() * 0.4, 0.1, 1),
      bend: n() * 0.009,
      late: n() * 0.5,
      lane: n() * 0.45,
      taste: n(),
      wob: 0,
      ph: rn() * 100,
    };
  };

  G.wireSprint = P => {
    P.near = P.wrap;
    /* 在路面上挑一条最空的线：越挤、越远、越慢的线代价越大。start 时更看重往前钻 */
    P.pickLane = function (c, lim, line, inside, wIn) {
      let best = c.n,
        bc = 1e9;
      for (let i = 0; i < 9; i++) {
        const m = -lim + (2 * lim * i) / 8;
        let co = Math.abs(m - c.n) * 0.55 + Math.abs(m - (c.nt || 0)) * 0.25 + Math.abs(m - line) * 0.1 - ((inside * m) / lim) * wIn;
        for (const o of c.nb) {
          const q = this.wrap(o.s - c.s),
            on = o.n + clamp(o.nv, -3, 3) * 0.3,
            g = Math.abs(on - m);
          if (q > -6.6 && q < 6.6) {
            if (g < SEP) co += 40;
            else if ((on - c.n) * (on - m) < 0) co += 40;
          } else if (q >= 6.6 && q < 50 && g < SEP + 0.4) co += (1 - q / 50) * (2.4 + Math.max(0, c.v - o.v) * 1.2);
          else if (q <= -6.6 && q > -16 && g < 2 && Math.abs(m - c.n) > 1.5) co += 1.5 + Math.max(0, o.v - c.v) * 0.8;
        }
        if (co < bc) {
          bc = co;
          best = m;
        }
      }
      c.laneCost = bc;
      return best;
    };
    /* 思考，每 0.1 秒一次：看周围，决定走常规线、进攻、防守还是放弃 */
    P.think = function (c, line, lim) {
      const T = this.T,
        t = this.t,
        y = c.y;
      this.nearby(c, this.all);
      const K = ahead(T, G.corners(T, this.aiProf), c.s, c.K),
        cor = K.c,
        inside = cor.dir,
        v = c.v;
      let lead = null,
        lq = 1e9,
        back = null,
        bq = -1e9,
        side = false,
        duel = null;
      for (const o of c.nb) {
        const q = this.wrap(o.s - c.s),
          dn = Math.abs(o.n - c.n);
        if (q > 4.5 && q < lq && (dn < 2.1 || Math.abs(o.n - line) < 1.9)) {
          lead = o;
          lq = q;
        }
        if (q < -4.5 && q > bq && dn < 3.4) {
          back = o;
          bq = q;
        }
        if (Math.abs(q) < 6.2) {
          side = true;
          if (dn < 4.6 && (q > 0.8 || (q > -0.8 && Math.abs(c.n - line) > Math.abs(o.n - line)))) duel = o;
        }
      }
      // 并排又落后半个车位、也不是在进攻：坚持一会儿就收油让出来，进攻欲强的多撑一个弯
      if (duel && c.tac !== 1 && c.tac !== 3) {
        c.duelT = (c.duelT || 0) + 0.1;
        if (c.duelT > 0.6 + 3.2 * y.aggr * y.aggr) {
          c.tuck = duel;
        }
      } else c.duelT = Math.max(0, (c.duelT || 0) - 0.05);
      if (c.tuck) {
        const q = this.wrap(c.tuck.s - c.s);
        if (q > 6.8 || q < -1 || c.tuck.tuck === c || c.tuck.pit || c.tuck.out) {
          c.tuck = null;
          c.duelT = 0;
          c.cool = t + 1.2;
        }
      }
      c.lead = lead;
      c.lq = lq;
      const early = t < 40 && c.s < T.len * 0.35 && !this.S.roll;
      // 前面有车打转、停下或慢得多：不等它，直接找空当绕过去
      let jam = null;
      for (const o of c.nb) {
        const q = this.wrap(o.s - c.s);
        if (
          q > 2 &&
          q < 30 + v * 1.1 &&
          !o.pit &&
          (o.loose || (o.v < 9 && v < 30 + q) || (o.v < v - 22 && K.db > 60)) &&
          Math.abs(o.n - c.n) < 3.4
        )
          jam = o;
      }
      if (jam && t > 4) {
        c.tac = 4;
        c.tn = this.pickLane(c, lim, line, inside, 0);
        return;
      }
      if (c.tac === 4) c.tac = 0;
      // 刚起步到一号弯：各找各的空当，靠前的先占线，后面的分成内外两三路
      if (early && c.lap < 1 && c.s < this.t1x) {
        if (t < 1.2) {
          c.tac = 3;
          c.tn = c.n;
        } else if (K.db > 25 && K.da > 0) {
          c.tac = 3;
          const w = 1.1 + y.taste * 1.3;
          c.tn = clamp(this.pickLane(c, lim, line, inside, K.db < 260 ? w : w * 0.3) + y.lane, -lim, lim);
        } else if (c.tac === 3 && K.da < -8) c.tac = 0;
        return;
      }
      if (c.tac === 3) c.tac = 0;
      if (c.tac === 1) {
        // 进攻中
        const o = c.tgt,
          q = o ? this.wrap(o.s - c.s) : 99;
        if (!o || o.pit || o.out || q > 45 || t > c.tacT) {
          c.tac = 0;
          c.cool = t + 1.5;
        } else if (q < -6.5) {
          c.tac = 0;
          c.cool = t + 0.8;
        } else if (K.db < 6 + v * 0.1 && K.da > 0 && q > 3.6) {
          c.tac = 0;
          c.cool = t + 2 + 4 * (1 - y.aggr);
          c.lift = t + 0.5;
          c.gave = (c.gave || 0) + 1;
        } // 到刹车点还没并排，收手
        else if (K.da < -20 && Math.abs(q) > 6.2) c.tac = 0;
        else if (K.db > 25 || Math.abs(q) < 6.2) {
          const m = o.n + c.side * 2.55;
          if (Math.abs(m) <= lim + 0.15) c.tn = clamp(m, -lim, lim);
          else {
            c.tac = 0;
            c.cool = t + 1.2;
          }
        }
        return;
      }
      if (c.tac === 2) {
        if (K.da < -5 || t > c.tacT) c.tac = 0;
        else return;
      }
      const str = K.db > 0 && T.at(T.corner, c.s) < 0.3;
      if (lead && !c.yield && str && t > (c.cool || 0)) {
        const o = lead,
          tg = lq / Math.max(v, 10),
          faster = c.vf - o.v,
          edge =
            (o.f ? c.f / o.f - 1 : 0.01) +
            (c.push || 0) -
            (o.push || 0) +
            (c.om && !o.om ? 0.02 : 0) +
            (o.life != null ? (G.tyreGrip(c.ty, c.life, this.wet) - G.tyreGrip(o.ty, o.life, this.wet)) * 0.3 : 0),
          will = y.aggr * 0.012 + edge,
          heavy = cor.drop > 22;
        // 够近、有速度优势或足够想超，并且前面有像样的刹车区，才动手
        if (tg < 0.3 + 0.25 * y.aggr && (faster > 1.2 || will > 0.008) && ((heavy && K.db < 420) || faster > 5) && K.db > 40) {
          let bs = 0,
            bc = 9;
          for (const d of [inside, -inside]) {
            const m = o.n + d * 2.55;
            if (Math.abs(m) > lim) continue;
            let co = d === inside ? 0 : 2.6 - 2.2 * y.aggr;
            co += Math.abs(m - c.n) * 0.25;
            for (const p of c.nb)
              if (p !== o) {
                const q = this.wrap(p.s - c.s);
                if (q > -7.5 && q < lq + 12 && Math.abs(p.n - m) < 2.2) co += 9;
              }
            if (co < bc) {
              bc = co;
              bs = d;
            }
          }
          if (bs) {
            c.tac = 1;
            c.tgt = o;
            c.side = bs;
            c.tn = o.n + bs * 2.55;
            c.tacT = t + 7;
            return;
          }
          c.cool = t + 0.4;
        }
      }
      // 防守：直道上后车逼近，在它抽头之前往内线让半条车道，一条直道只动一次
      if (
        back &&
        str &&
        cor !== c.defC &&
        K.db > 60 &&
        K.db < 300 &&
        cor.drop > 22 &&
        -bq / Math.max(v, 10) < 0.32 &&
        bq < -6 &&
        back.v > v - 2 &&
        !side &&
        this.rnd() < 0.12 + y.guard * 0.35
      ) {
        c.defC = cor;
        if (y.guard > 0.35) {
          c.tac = 2;
          c.tn = clamp(line + inside * (2.2 + y.guard), -lim, lim);
          c.tacT = t + 6;
        }
      }
      if (K.db > 0 && c.errC !== cor && K.db < 30) {
        c.errC = cor;
        const press = back && bq > -16 ? 1.6 : 1;
        if (this.rnd() < 0.022 * press * (1.5 - y.sure) * (1 + (this.wet > 0.15 ? 1.2 : 0))) {
          c.errT = t + 1.6 + this.rnd();
          c.errK = 0.4 + this.rnd() * 0.6;
        }
      }
    };
    /* 出维修区汇入赛道：旁边或身后马上有车到，就先让一让。返回允许的加速度 */
    P.giveWay = function (c) {
      let a = 99;
      if (c.v < 15) return a;
      for (const o of this.all) {
        if (o === c || o.out || o.pit) continue;
        const q = this.wrap(o.s - c.s);
        if (q > -7 && q < 9 && Math.abs(o.n - c.n) < 4) a = Math.min(a, clamp((o.v - 3 - c.v) * 2, -16, 4));
      }
      return a;
    };
    /* 换完胎出车位：快车道上正好有车经过就等一下 */
    P.laneBusy = function (c) {
      const p = c.pit;
      const far = this.S.dense ? 2 : 0; // 车多的时候按来车几秒后到来算，不只看近处
      if (p.t > p.dur + 2.6 + far) return false;
      for (const o of this.all)
        if (o !== c && o.pit && !o.out && o.pit.st !== 2 && o.v > 2 && !(far && o.pit.box === p.box)) {
          const q = this.wrap(o.s - c.s);
          if (q > -Math.max(20, o.v * far) && q < 5) return true;
        }
      return false;
    };
    /* 每一步：目标速度、跟车、让位、踩踏板、打方向 */
    P.racer = function (c, dt) {
      const T = this.T,
        sp = this.sp,
        s = c.s,
        v = c.v,
        t = this.t,
        y = c.y,
        idx = T.w(Math.floor((((s % T.len) + T.len) % T.len) / T.ds)),
        lim = T.hw[idx] - 1.2,
        cn = T.corner[idx],
        g = G.tyreGrip(c.ty, c.life, this.wet * (this.wetUp ? 1 : 0.86));
      if (t < y.react && !this.S.roll) {
        c.v = 0;
        return;
      }
      const line = T.at(T.line, s + v * 0.3),
        x = clamp((1.012 - g) / 0.2, -0.15, 2.3),
        sv = s + v * (0.075 + y.late * 0.012),
        va = T.at(this.aiProf.v, sv),
        vb = T.at(this.wetProf.v, sv),
        cold = this.S.roll ? 1 : 1 - 0.03 * G.smooth(T.len * 0.45, 0, s);
      // 自由速度：速度曲线 × 车手和车 × 弯道长处 × 状态起伏 × 冷胎 × 损伤
      let vt =
          Math.max(7, va + (vb - va) * x) *
          c.f *
          (1 + (c.push || 0)) *
          cold *
          (1 + y.bend * (cn > 0.4 ? 1 : -0.5) + 0.004 * Math.sin(t * 0.21 + y.ph) * (1.4 - y.sure)) *
          (1 - 0.07 * c.dmg),
        soft = 1e3,
        nt = line + c.off;
      c.vf = vt;
      if ((c.look -= dt) <= 0) {
        c.look = 0.1;
        this.think(c, line, lim);
      }
      const K = c.K;
      if (c.tac) nt = (c.tac === 1 && K.da < 0) || (c.tac === 3 && K.da < 6) ? line + c.off : c.tn;
      if (t < c.lift) vt *= 0.965;
      if (t < c.errT) {
        vt *= 1 - 0.05 * c.errK;
        nt -= K.c.dir * 2.6 * c.errK * (K.da < 25 ? 1 : 0);
      }
      if (c.yield) {
        vt *= 0.9;
        nt = G.lerp(nt, -Math.sign(this.P.loc.n || 1) * lim * 0.8, 0.8);
      }
      let lo = -lim,
        hi = lim,
        wake = 0,
        by = 0,
        crowd = 0;
      const t1 = c.lap < 1 && s < this.t1x && !this.S.roll && K.db < 150;
      const th = c.tac === 1 ? 0.03 : c.lap < 1 && s < this.t1x ? 0.1 : 0.2 - 0.08 * y.aggr;
      for (const o of c.nb) {
        const q = this.wrap(o.s - s);
        if (q > 85 || q < -7) continue;
        const on = o.n + clamp(o.nv, -4, 4) * 0.24,
          dn = on - c.n,
          sep = SEP + (o.me ? 0.16 : 0);
        const qs = q + (o.v - v) * 0.5;
        if (((q < 6.1 && q > -6.1) || (qs < 5.8 && qs > -5.8 && q < 14 && q > -14)) && Math.abs(o.n - c.n) > 1.55) {
          if (dn > 0) hi = Math.min(hi, on - sep);
          else lo = Math.max(lo, on + sep);
          if (q > -2) by = Math.max(by, G.smooth(-2, 3, q));
        } // 并排：给对方留一个车位
        else if (q > 0) {
          const same = Math.min(Math.abs(o.n - c.n), Math.abs(dn)) < 2.08,
            soon = !same && q < 5.5 + v * 0.3 && Math.abs(on - clamp(nt, -lim, lim)) < 2.12;
          if (same || soon) {
            this.follow(c, o, q, th, g);
            vt = Math.min(vt, F.hard + (same || q < 8.5 ? 0 : 3));
            soft = Math.min(soft, F.soft + (same ? 0 : 2));
          }
          if (t1 && q > 2 && q < 45) {
            crowd++;
            if (!same && Math.abs(dn) < 4.2) soft = Math.min(soft, o.v + (q - 2.6 - (0.24 - 0.06 * y.aggr) * v) * 1.1);
          }
          if (Math.abs(dn) < 2.4 && q < 1.0 * v) wake = Math.max(wake, G.smooth(1.0 * v, 0.25 * v, q));
        }
      }
      // 尾流里弯道下压力少一点，自然拉开距离；并排过弯走不了最佳线，也要慢一点；被夹在中间的收油
      c.lo = Math.min(lo, c.n);
      c.hi = Math.max(hi, c.n);
      vt *= 1 - 0.02 * wake * cn - 0.013 * Math.min(5, Math.abs(c.n - T.at(T.line, s))) * cn - 0.012 * by * cn - 0.011 * Math.min(7, crowd);
      if (c.tuck) soft = Math.min(soft, Math.max(9, c.tuck.v - 3.5));
      if (lo > hi) {
        nt = (lo + hi) / 2;
        vt *= 0.93;
      } else nt = clamp(nt, lo, hi);
      nt = clamp(nt, -lim, lim);
      if (c.slowT > 0) {
        c.slowT -= dt;
        vt = Math.min(vt, 13);
      }
      if (c.loose) {
        this.slideOut(c, dt, nt, Math.min(1, g));
      } else {
        const out = Math.abs(c.n) - lim - 1.4;
        if (out > 0) {
          vt = Math.min(vt, this.env.tarmac ? 55 : 36);
          for (const o of c.nb) {
            const q = this.wrap(o.s - s);
            if (q < 4 && q > -8 - Math.max(0, o.v - v) * 2.2 && Math.abs(o.n) < lim + 1) {
              nt = Math.sign(c.n) * (lim + 1.9);
              vt = Math.min(vt, 22);
              break;
            }
          }
        }
        const opn = this.sm[idx] && c.brk < 0.1 && t > 2;
        c.flap = G.damp(c.flap || 0, opn ? 1 : 0, 7, dt);
        const lg = v < 48 && s < 400 && c.lap < 1 && !this.S.roll ? y.jump * (t < y.bog ? 0.72 : 1) : 1,
          bo = (c.om ? 1.1 : 1) * (c.tac === 1 ? 1.03 : 1),
          acc =
            Math.min((9.9 + 0.1 * v) * lg, (sp.power * 0.97 * bo) / Math.max(v, 10)) * Math.min(1, 0.55 + 0.45 * g) -
            sp.drag * v * v * (opn ? sp.smD || 1 : 1) * (1 - 0.28 * wake) -
            (T.def.grade ? 9.81 * T.slope[idx] : 0);
        this.pedal(c, dt, vt, soft, Math.max(out > 0 ? 3 : 1.5, acc), Math.min(1.02, g));
        this.steerTo(c, dt, nt);
      }
      c.nt = nt;
      const ds = c.s - s;
      c.life = Math.max(
        0,
        c.life - (Math.max(0, ds) / this.wearD / G.COMP[c.ty].life) * (G.COMP[c.ty].slick ? 1 : 1 + 2.2 * G.smooth(0.3, 0.05, this.wet)),
      );
      this.pitCheck(c, ds);
    };
  };
})();
