/* 碰撞：车与车、车与护墙。
   每辆车是一个有质量、转动惯量、朝向的矩形。接触时在接触点上算冲量（弹性、摩擦、力臂），所以追尾、蹭侧面、点到后轮的结果各不相同：
   会推开、会被带偏，也会打转。玩家的车用 physics.js 的世界坐标，对手用赛道坐标（s、n、相对赛道的偏航 yaw），这里负责换算。
   单位：质量都取 1，冲量就是速度变化（m/s）。 */
"use strict";
(() => {
  /* 车身矩形：HL 半长；中心比车辆原点（重心）靠前 OFF；半宽按年代。前后轮所在的两段更宽、更黏：轮胎碰轮胎会互相咬住 */
  const HL = 2.7,
    OFF = 0.25,
    HW = y => (y >= 2026 ? 0.95 : y >= 2017 ? 1.0 : 0.9);
  const E_CAR = 0.16,
    MU_BODY = 0.28,
    MU_TYRE = 0.75,
    E_WALL = 0.14,
    MU_WALL = 0.32;
  const mk = () => ({ x: 0, z: 0, psi: 0, vx: 0, vz: 0, w: 0, fx: 0, fz: 0, rx: 0, rz: 0, cx: 0, cz: 0, I: 1.7, hw: 0.95, im: 1 }),
    A = mk(),
    B = mk(),
    Q = {},
    H = { d: 0, nx: 0, nz: 0, px: 0, pz: 0 };
  const axes = b => {
    b.fx = Math.sin(b.psi);
    b.fz = -Math.cos(b.psi);
    b.rx = Math.cos(b.psi);
    b.rz = Math.sin(b.psi);
    b.cx = b.x + b.fx * OFF;
    b.cz = b.z + b.fz * OFF;
  };
  const NX = [0, 0, 0, 0],
    NZ = [0, 0, 0, 0];
  /* 分离轴检测。重叠时写入 H：最浅的一条轴（法线从 a 指向 b）、深度和接触点 */
  const sat = (a, b) => {
    const dx = b.cx - a.cx,
      dz = b.cz - a.cz;
    let best = 1e9,
      k = -1,
      sg = 1;
    NX[0] = a.fx;
    NZ[0] = a.fz;
    NX[1] = a.rx;
    NZ[1] = a.rz;
    NX[2] = b.fx;
    NZ[2] = b.fz;
    NX[3] = b.rx;
    NZ[3] = b.rz;
    for (let i = 0; i < 4; i++) {
      const nx = NX[i],
        nz = NZ[i],
        d = dx * nx + dz * nz,
        ra = HL * Math.abs(a.fx * nx + a.fz * nz) + a.hw * Math.abs(a.rx * nx + a.rz * nz),
        rb = HL * Math.abs(b.fx * nx + b.fz * nz) + b.hw * Math.abs(b.rx * nx + b.rz * nz),
        o = ra + rb - Math.abs(d);
      if (o <= 0) return false;
      if (o < best - 1e-4) {
        best = o;
        k = i;
        sg = d < 0 ? -1 : 1;
      }
    }
    H.d = best;
    H.nx = NX[k] * sg;
    H.nz = NZ[k] * sg;
    // 接触点：互相插进对方的顶点取平均；一个都没有时取两车中心连线上的中点
    let n = 0,
      px = 0,
      pz = 0;
    for (let q = 0; q < 2; q++) {
      const u = q ? b : a,
        v = q ? a : b;
      for (let i = 0; i < 4; i++) {
        const l = i < 2 ? HL : -HL,
          w = i & 1 ? u.hw : -u.hw,
          x = u.cx + u.fx * l + u.rx * w,
          z = u.cz + u.fz * l + u.rz * w,
          ex = x - v.cx,
          ez = z - v.cz;
        if (Math.abs(ex * v.fx + ez * v.fz) <= HL + 0.02 && Math.abs(ex * v.rx + ez * v.rz) <= v.hw + 0.02) {
          px += x;
          pz += z;
          n++;
        }
      }
    }
    if (n) {
      H.px = px / n;
      H.pz = pz / n;
    } else {
      H.px = (a.cx + b.cx) / 2;
      H.pz = (a.cz + b.cz) / 2;
    }
    return true;
  };
  /* 接触点落在车轮那两段，且靠外侧，就是轮胎碰到东西 */
  const atWheel = b => {
    const ex = H.px - b.x,
      ez = H.pz - b.z,
      l = ex * b.fx + ez * b.fz,
      s = Math.abs(ex * b.rx + ez * b.rz);
    return s > b.hw * 0.72 && ((l > 1.2 && l < 2.2) || (l < -1.2 && l > -2.2));
  };
  /* 在 H 的接触点上求解一次冲量，返回撞击前的接近速度 */
  const solve = (a, b, e, mu) => {
    const ax = H.px - a.x,
      az = H.pz - a.z,
      bx = H.px - b.x,
      bz = H.pz - b.z,
      nx = H.nx,
      nz = H.nz,
      tx = -nz,
      tz = nx;
    const vx = b.vx - bz * b.w - a.vx + az * a.w,
      vz = b.vz + bx * b.w - a.vz - ax * a.w,
      vn = vx * nx + vz * nz;
    if (vn >= 0) return 0;
    const an = ax * nz - az * nx,
      bn = bx * nz - bz * nx,
      at = ax * tz - az * tx,
      bt = bx * tz - bz * tx,
      jn = (-(1 + e) * vn) / (a.im + b.im + (a.im * an * an) / a.I + (b.im * bn * bn) / b.I),
      jt = G.clamp(-(vx * tx + vz * tz) / (a.im + b.im + (a.im * at * at) / a.I + (b.im * bt * bt) / b.I), -mu * jn, mu * jn),
      jx = nx * jn + tx * jt,
      jz = nz * jn + tz * jt;
    a.vx -= jx * a.im;
    a.vz -= jz * a.im;
    a.w -= ((ax * jz - az * jx) * a.im) / a.I;
    b.vx += jx * b.im;
    b.vz += jz * b.im;
    b.w += ((bx * jz - bz * jx) * b.im) / b.I;
    return -vn;
  };

  const R = G.Race.prototype;
  /* ---------- 换算 ---------- */
  const loadP = (r, b) => {
    const P = r.P;
    b.x = P.x;
    b.z = P.z;
    b.psi = P.psi;
    axes(b);
    b.vx = b.fx * P.u + b.rx * P.v;
    b.vz = b.fz * P.u + b.rz * P.v;
    b.w = P.r;
    b.I = P.sp.inertia;
    b.hw = r.hwCar;
  };
  /* 玩家的车有辅助时，被撞后的横摆打点折扣：手机上没法像真车手那样瞬间反打 */
  const saveP = (r, b, dx, dz) => {
    const P = r.P;
    P.x += dx;
    P.z += dz;
    P.u = Math.max(0.3, b.vx * b.fx + b.vz * b.fz);
    P.v = b.vx * b.rx + b.vz * b.rz;
    P.r += (b.w - P.r) * [1, 0.8, 0.6][r.aid];
  };
  const loadC = (r, c, b) => {
    const T = r.T,
      q = T.pos(c.s, c.n, Q),
      tx = Math.sin(q.psi),
      tz = -Math.cos(q.psi);
    b.x = q.x;
    b.z = q.z;
    b.psi = q.psi + c.yaw;
    axes(b);
    b.vx = tx * c.v - tz * c.nv;
    b.vz = tz * c.v + tx * c.nv;
    b.w = c.yr + T.at(T.k, c.s) * c.v;
    b.w0 = b.w;
    b.tx = tx;
    b.tz = tz;
    b.I = r.sp.inertia;
    b.hw = r.hwCar;
  };
  const saveC = (r, c, b, dx, dz, kick) => {
    const v = b.vx * b.tx + b.vz * b.tz,
      nv = b.vz * b.tx - b.vx * b.tz,
      dn = nv - c.nv,
      dw = b.w - b.w0;
    c.v = Math.max(-6, v);
    c.nv = nv;
    c.yr += dw;
    c.s += dx * b.tx + dz * b.tz;
    c.n += dz * b.tx - dx * b.tz;
    // 被撞得够重，车手就失去控制，交给 brain.js 里的打滑动力学
    if (kick && (Math.abs(dw) > 0.75 || Math.abs(dn) > 1.8)) {
      c.loose = c.loose || 1e-3;
    }
  };

  /* ---------- 车与车 ---------- */
  R.carBody = function () {
    this.hwCar = HW(this.L.year);
    this.aiHits = this.aiHeavy = 0;
  };
  R.hurt = function (c, f) {
    if (f > 5) c.dmg = Math.min(1, (c.dmg || 0) + (f - 5) * 0.035);
  };
  /* 后轮一带被点到：轮胎被顶歪，后轴有一小会儿抓不住地，所以同样的力道打在后面比打在中间容易转 */
  const rearHit = (c, b, f) => {
    const l = (H.px - b.x) * b.fx + (H.pz - b.z) * b.fz;
    if (l < -1.1 && Math.abs(H.nx * b.rx + H.nz * b.rz) > 0.6 && f > 2.8) return Math.min(0.75, (f - 2.8) * 0.17);
    return 0;
  };
  R.touchMe = function (c) {
    loadP(this, A);
    loadC(this, c, B);
    if (!sat(A, B)) return;
    const tyre = atWheel(A) && atWheel(B),
      u0 = this.P.u,
      ex = (H.px - A.x) * A.fx + (H.pz - A.z) * A.fz,
      mine = A.vx * H.nx + A.vz * H.nz,
      his = -(B.vx * H.nx + B.vz * H.nz),
      tan = Math.abs(H.nx * A.fx + H.nz * A.fz),
      f = solve(A, B, E_CAR, tyre ? MU_TYRE : MU_BODY),
      p = Math.max(0, H.d - 0.01) * 0.5;
    saveP(this, A, -H.nx * p, -H.nz * p);
    saveC(this, c, B, H.nx * p, H.nz * p, true);
    if (f <= 0) return;
    const kc = rearHit(c, B, f),
      kp = rearHit(null, A, f);
    if (kc > (c.rear || 0)) {
      c.rear = kc;
      c.loose = c.loose || 1e-3;
    }
    if (kp) this.P.tap = Math.max(this.P.tap, kp * [0.7, 0.4, 0.2][this.aid]);
    // 责任：追尾算后车的；并排时看谁在往对方身上靠
    const fault = tan > 0.7 ? ex > 0 : mine > his;
    if (ex > 1.2 && tan > 0.5 && f > 7) this.P.damage = Math.min(1, this.P.damage + f * 0.02);
    else if (f > 9) this.P.damage = Math.min(1, this.P.damage + (f - 9) * 0.012);
    this.hurt(c, f);
    c.hitBy = this.t;
    // 一直蹭着只算一次；其间撞得明显更重才再报一次，给震动和声音用
    const fresh = this.t - (c.rubT == null ? -9 : c.rubT) > 0.6;
    c.rubT = this.t;
    if (fresh && f > 0.35) {
      this.contact++;
      c.hitF = 0;
    }
    if (f > 0.35 && (fresh || (f > 1.5 && f > c.hitF * 1.5))) {
      if (f > 7 && fault && (fresh || c.hitF <= 7)) this.heavy++;
      c.hitF = f;
      this.hitX = H.px;
      this.hitZ = H.pz;
      this.emit("hit", f);
    }
  };
  R.touch = function (a, b) {
    loadC(this, a, A);
    loadC(this, b, B);
    if (!sat(A, B)) return;
    const tyre = atWheel(A) && atWheel(B),
      f = solve(A, B, E_CAR, tyre ? MU_TYRE : MU_BODY),
      p = Math.max(0, H.d - 0.01) * 0.5;
    saveC(this, a, A, -H.nx * p, -H.nz * p, true);
    saveC(this, b, B, H.nx * p, H.nz * p, true);
    if (f <= 0) return;
    const ka = rearHit(a, A, f),
      kb = rearHit(b, B, f);
    if (ka > (a.rear || 0)) {
      a.rear = ka;
      a.loose = a.loose || 1e-3;
    }
    if (kb > (b.rear || 0)) {
      b.rear = kb;
      b.loose = b.loose || 1e-3;
    }
    this.hurt(a, f);
    this.hurt(b, f);
    if (this.t - Math.max(a.aiT || -9, b.aiT || -9) > 0.7) {
      this.aiHits++;
      if (f > 5) this.aiHeavy++;
      if (f > 2) {
        a.spark = f;
        a.spX = H.px;
        a.spZ = H.pz;
      }
    }
    a.aiT = b.aiT = this.t;
  };
  /* 找出靠在一起的车，逐对求解。先用赛道坐标粗筛，绝大多数车对在这里就排除了 */
  R.collide = function () {
    const C = this.cars,
      me = !this.noHit;
    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      if (c.out || c.pit) continue;
      const d = this.rel(c);
      if (me && d < 5.9 && d > -5.9 && Math.abs(c.n - this.P.loc.n) < 5.9) this.touchMe(c);
      for (let j = i + 1; j < C.length; j++) {
        const o = C[j];
        if (o.out || o.pit) continue;
        const q = this.near(o.s - c.s);
        if (
          q < 5.9 &&
          q > -5.9 &&
          Math.abs(o.n - c.n) < 5.9 &&
          (Math.abs(o.n - c.n) < 2.1 || c.loose || o.loose || Math.abs(c.yaw - o.yaw) > 0.05)
        )
          this.touch(c, o);
      }
    }
  };
  /* 两个里程之差，取最近的一侧。单圈关卡直接相减，多圈由 Sprint 改写 */
  R.near = d => d;

  /* ---------- 护墙 ---------- */
  /* 以赛道坐标求解：rel 朝向与护墙的夹角，vt 沿墙速度，vn 横向速度（右为正），w 横摆角速度。返回撞击速度，结果写回 W */
  const W = (G.WALL = { dn: 0, vt: 0, vn: 0, w: 0 });
  G.wallHit = (n, rel, vt, vn, w, I, hw, wl, wr) => {
    const c = Math.cos(rel),
      s = Math.sin(rel);
    let f = 0;
    W.dn = 0;
    W.vt = vt;
    W.vn = vn;
    W.w = w;
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      // 四个角逐个检查，两侧的墙都算
      const l = (i < 2 ? HL : -HL) + OFF,
        q = i & 1 ? hw : -hw,
        rt = l * c - q * s,
        rn = l * s + q * c,
        side = n + rn > 0 ? 1 : -1,
        pen = side > 0 ? n + rn - wr : -(n + rn) - wl;
      if (pen <= 0) continue;
      if (pen > Math.abs(worst)) worst = -side * pen;
      const pn = (W.vn + rt * W.w) * side;
      if (pn <= 0) continue;
      const pt = W.vt - rn * W.w,
        im = 1 + (rt * rt) / I,
        jn = ((1 + E_WALL) * pn) / im,
        jt = G.clamp(-pt / (1 + (rn * rn) / I), -MU_WALL * jn, MU_WALL * jn);
      W.vn -= side * jn;
      W.vt += jt;
      W.w += (rt * -side * jn - rn * jt) / I;
      f = Math.max(f, pn);
    }
    W.dn = worst;
    return f;
  };
  G.CARBOX = { HL, OFF, HW };
})();
