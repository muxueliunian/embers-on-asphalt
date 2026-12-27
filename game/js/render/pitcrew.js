/* 进站的人怎么站、怎么动。一组技工对应一个停车位：四个角各三人（拿枪、拆胎、装胎），前后千斤顶，扶车、调前翼和放行的人。
   时间全部由规则里的停车计时推出来，这里不改规则。坐标是停车位的：x 向右，-z 朝前，原点是停好的车。 */
"use strict";
(() => {
  const P0 = G.World.prototype,
    { smooth, clamp, lerp, damp } = G,
    C = G.CREW,
    { POSE, LH, RH, LF, NP } = C,
    ME = 3; // 玩家的停车位
  /* 停稳后 t 秒、总共 d 秒：各个动作做到几成。车轮画面（view.js）和人用同一份 */
  G.stopAt = (t, d, o) => {
    o.up = smooth(0.05, 0.3, t) * smooth(d + 0.02, d - 0.16, t); // 车被顶起
    o.gun1 = smooth(-0.06, 0.06, t) * smooth(0.36, 0.3, t); // 第一次上枪
    o.out = smooth(0.32, 0.6, t); // 旧轮往外拉
    o.away = smooth(0.58, 1.05, t); // 抱到旁边
    o.come = smooth(d - 1.32, d - 0.98, t); // 新轮送到轴头前
    o.on = smooth(d - 1.0, d - 0.72, t); // 推上去
    o.gun2 = smooth(d - 0.74, d - 0.66, t) * smooth(d - 0.2, d - 0.27, t); // 第二次上枪
    o.done = smooth(d - 0.24, d + 0.02, t); // 收手
    return o;
  };

  /* 角色表：前面的先占名额，低画质少排几个站在外围的人 */
  const ROLES = [];
  for (let c = 0; c < 4; c++) for (const k of ["gun", "off", "on"]) ROLES.push({ k, s: c & 1 ? 1 : -1, r: c >> 1 });
  ROLES.push({ k: "jackF", s: -1 }, { k: "jackR", s: 1 }, { k: "go", s: 1 }, { k: "hold", s: -1 }, { k: "hold", s: 1 }, { k: "wing", s: -1 }, { k: "wing", s: 1 });

  const v3 = () => [0, 0, 0];
  class Squad {
    constructor(w, pp, row, n, dm) {
      this.w = w;
      this.pp = pp;
      this.row = row;
      this.n = n;
      this.dm = dm;
      this.roles = ROLES;
      this.box = -1;
      this.out = 0; // 出场了几成
      this.gone = 9; // 放行后过了几秒
      this.R = C.F(1);
      this.K = {};
      this.rf = C.F(1);
      this.p = new Float32Array(NP);
      this.tyre = [0, 1, 2, 3].map(() => ({ old: v3(), nu: v3(), gun: v3(), gk: 0, showOld: false, showNew: false }));
      this.jf = { x: 0, z: 0, yaw: 0, pit: 0 };
      this.jr = { x: 0, z: 0, yaw: 0, pit: 0 };
      this.seed = Array.from({ length: n }, (_, i) => {
        const r = G.rng(row * 31 + i * 7 + 5);
        return { k: 0.955 + r() * 0.075, a: r(), b: r(), c: r(), lag: r() * 0.35 };
      });
    }
    /* 换到第 i 个停车位 */
    at(i, R, oc) {
      if (this.box !== i) {
        this.box = i;
        this.out = 0;
        this.gone = 9;
        for (let j = 0; j < this.n; j++) this.pp.paint(this.row + j, i, oc * (0.7 + 0.3 * (ROLES[j].s > 0 ? 1 : 0.6)));
      }
      this.R.set(R);
    }
    clear() {
      for (let j = 0; j < this.n; j++) this.pp.hide(this.row + j);
      this.box = -1;
    }
    /* st：0 车还没来或正在进来，2 停着，3 走了；near 车离停车点还有几米；dz 停偏了多少 */
    tick(dt, want, st, t, d, near, dz) {
      const K = G.stopAt(st === 2 ? t : st === 3 ? d + 1 : -1, d, this.K),
        dm = this.dm;
      this.out = clamp(this.out + (want ? dt / 2.6 : -dt / 3.4), 0, 1);
      if (st === 3) this.gone += dt;
      else if (st === 2 || want) this.gone = 0;
      this.time = (this.time || 0) + dt;
      this.st = st;
      this.t = t;
      this.d = d;
      this.dz = damp(this.dz || 0, dz, 6, dt);
      // 头看向哪里：车来的方向，停稳后看手上的活，放行后目送
      this.see = st === 0 ? clamp(near, 0, 60) : st === 3 ? -clamp(this.gone * this.gone * 5, 0, 60) : 0;
      const go = st === 3 ? 1 : 0;
      for (let c = 0; c < 4; c++) {
        const s = c & 1 ? 1 : -1,
          r = c >> 1,
          q = this.tyre[c],
          tx = r ? dm.rx : dm.fx,
          tw = r ? dm.rw : dm.fw,
          tr = r ? dm.rr : dm.fr,
          z0 = (r ? dm.rz || 1.62 : -1.72) + this.dz,
          lag = r ? 0.03 : 0,
          back = go * smooth(0.1, 0.9, this.gone);
        // 旧轮：轴头 → 往外拉 → 往车头方向挪，放到地上扶着
        q.old[0] = s * (tx + K.out * (0.44 + lag) + K.away * 0.16 + back * 0.25);
        q.old[1] = tr + 0.05 * K.up * (1 - K.away);
        q.old[2] = z0 - K.away * 0.66;
        q.showOld = (st === 2 && K.away > 0.001) || (st === 3 && this.gone < 7);
        // 新轮：在车尾一侧等着 → 送到轴头前 → 推上去
        const idle = 1 - K.come;
        q.nu[0] = s * (tx + (1 - K.on) * (0.44 + lag) + idle * 0.2);
        q.nu[1] = tr + 0.05 * K.up * K.come + idle * 0.02 * Math.sin(this.time * 1.3 + c);
        q.nu[2] = z0 + idle * 0.7;
        q.showNew = st < 2 || (st === 2 && K.on < 0.999);
        // 风炮：离轮毂的距离
        const eng = Math.max(K.gun1, K.gun2),
          rest = st === 0 ? lerp(0.12, 0.36, smooth(1.5, 9, near)) : lerp(0.62, 0.34, K.on);
        q.gk = eng;
        q.gun[0] = s * (tx + tw / 2 - 0.05 + (1 - eng) * (rest + go * 0.15) + eng * 0.004 * Math.sin(this.time * 190 + c));
        q.gun[1] = tr + 0.05 * K.up + (1 - eng) * (0.05 * K.out * (1 - K.on) + 0.16 * K.done) + eng * 0.003 * Math.cos(this.time * 230 + c);
        q.gun[2] = z0;
      }
      // 前千斤顶：车停稳就压下去；0.8 秒后人往侧面让开，手里还压着；放车后整个拖走
      const J = this.jf,
        side = st === 2 ? smooth(0.75, Math.min(1.5, d - 0.5), t) : go,
        pull = go * smooth(0, 0.45, this.gone) + (st === 2 ? 0.35 * smooth(d - 0.12, d + 0.3, t) : 0);
      J.x = 0.8 * pull; // 往车库那一侧拖，不从车头前面过
      J.z = -2.74 + this.dz - 0.25 * pull;
      J.yaw = Math.PI - side * 0.72;
      J.pit = lerp(0.8, 0.5, K.up);
      const Q = this.jr,
        in2 = st === 0 ? smooth(0.5, 5, near) : 0;
      Q.x = in2 * 1.7 + go * smooth(0.25, 1, this.gone) * 0.5;
      Q.z = 2.34 + this.dz + in2 * 0.35 + (go * smooth(0, 0.5, this.gone) + (st === 2 ? K.done * 0.4 : 0)) * 0.5;
      Q.yaw = in2 * 0.35;
      Q.pit = lerp(0.8, 0.5, K.up);
      for (let j = 0; j < this.n; j++) this.one(j, dt);
    }
    /* 把世界里的一点换成某人自己的坐标，写进姿势里手的位置 */
    grab(p, h, k, x, y, z, fx, fy, fz, nx, ny, nz) {
      const r = this.rf,
        s = 1 / this.sz,
        dx = (x - r[0]) * s,
        dy = (y - r[1]) * s,
        dz = (z - r[2]) * s,
        L = (o, v) => (p[h + o] += (v - p[h + o]) * k);
      L(0, dx * r[3] + dy * r[4] + dz * r[5]);
      L(1, dx * r[6] + dy * r[7] + dz * r[8]);
      L(2, dx * r[9] + dy * r[10] + dz * r[11]);
      L(3, fx * r[3] + fy * r[4] + fz * r[5]);
      L(4, fx * r[6] + fy * r[7] + fz * r[8]);
      L(5, fx * r[9] + fy * r[10] + fz * r[11]);
      L(6, nx * r[3] + ny * r[4] + nz * r[5]);
      L(7, nx * r[6] + ny * r[7] + nz * r[8]);
      L(8, nx * r[9] + ny * r[10] + nz * r[11]);
    }
    /* 头转向世界里的一点 */
    look(p, k, x, y, z) {
      const r = this.rf,
        dx = x - r[0],
        dz = z - r[2],
        a = dx * r[3] + dz * r[5],
        b = dx * r[9] + dz * r[11],
        yaw = clamp(Math.atan2(-a, -b), -1.25, 1.25),
        h = p[1] + 0.6;
      p[7] += (yaw * 0.92 - p[7]) * k;
      p[8] += (clamp(Math.atan2(h - (y - r[1]), Math.hypot(a, b)), -0.5, 0.9) - p[8]) * k;
      p[5] += clamp(yaw * 0.25, -0.35, 0.35) * k * 0.6;
    }
    one(j) {
      const o = ROLES[j],
        e = this.seed[j],
        K = this.K,
        dm = this.dm,
        p = this.p,
        s = o.s,
        T = this.time,
        st = this.st,
        go = st === 3 ? this.gone : 0,
        q = o.r != null ? this.tyre[o.r * 2 + (s > 0 ? 1 : 0)] : null,
        z0 = o.r != null ? (o.r ? dm.rz || 1.62 : -1.72) + this.dz : 0,
        wx = o.r ? dm.rx + dm.rw / 2 : dm.fx + dm.fw / 2;
      let x,
        z,
        yaw,
        A,
        B = POSE.stand,
        m = 0, // 从 A 到 B 的程度
        gait = 0; // 边干活边挪步
      const rise = smooth(0.9 + e.lag, 1.9 + e.lag, go);
      this.sz = e.k;
      if (o.k === "gun") {
        x = s * (wx + 0.86);
        z = z0 + 0.03;
        yaw = (s * Math.PI) / 2;
        A = POSE.kneel;
        m = rise;
      } else if (o.k === "off") {
        x = s * (wx + 0.34 + 0.12 * K.away);
        z = z0 - 0.8 - (o.r ? 0.28 : 0.33) * K.away; // 别退到扶车和调前翼的人身上
        yaw = Math.PI + s * 0.32 * (1 - K.away) + s * 0.1;
        yaw = Math.PI - s * 0.32 * (1 - K.away) - s * 0.05;
        A = POSE.squat;
        m = rise * 0.55;
      } else if (o.k === "on") {
        x = s * (wx + 0.36 + 0.1 * (1 - K.come));
        z = z0 + 0.8 + 0.5 * (1 - K.come);
        yaw = s * (0.32 * K.come + 0.05);
        A = POSE.squat;
        m = rise;
      } else if (o.k === "jackF" || o.k === "jackR") {
        const J = o.k === "jackF" ? this.jf : this.jr,
          c = Math.cos(J.pit) * 1.26,
          a = c + 0.42;
        x = J.x + Math.sin(J.yaw) * a;
        z = J.z + Math.cos(J.yaw) * a;
        yaw = J.yaw;
        A = POSE.jack;
        m = 0.35 * smooth(0.95, 0.75, J.pit) * 0;
      } else if (o.k === "hold") {
        const k = st === 0 ? smooth(0.3, 3.5, this.see) : st === 3 ? smooth(0, 0.35, go) : 0;
        x = s * (1.32 + (st === 3 ? 0.3 : 0.58) * k);
        z = (s > 0 ? 0.1 : 0.02) + this.dz + (st === 3 ? -0.22 : 0.16) * k;
        yaw = (s * Math.PI) / 2;
        A = POSE.brace;
        m = k * 0.8;
      } else if (o.k === "wing") {
        // 右边那位干完就起身退到车库一侧，把路让给前千斤顶
        const w = s > 0 ? smooth(this.d - 0.5, this.d + 0.35, st === 2 ? this.t : st === 3 ? 9 : -1) : 0;
        x = s * (1.36 + 0.3 * smooth(0, 0.3, go) + 0.95 * w);
        z = -3.6 + this.dz + 0.19 * w;
        yaw = s * (2.5 - 0.5 * smooth(0, 0.6, go));
        A = POSE.wing;
        m = Math.max(rise, w);
        gait = 4 * w * (1 - w);
      } else {
        x = 3.0;
        z = -5.1;
        yaw = Math.PI - 0.55;
        A = POSE.hips;
      }
      // 没有车要来时在车库门口站着，来了再走出来
      const u = clamp(this.out * 1.35 - e.lag, 0, 1),
        walk = u * u * (3 - 2 * u),
        hx = 3.7 + e.a * 0.9,
        hz = ((j % 7) - 3) * 1.25 + e.b * 0.5;
      if (walk < 1) {
        const ang = Math.atan2(-(x - hx), -(z - hz)),
          mv = Math.sin(walk * Math.PI);
        x = lerp(hx, x, walk);
        z = lerp(hz, z, walk);
        const w0 = Math.PI / 2 + (e.c - 0.5) * 0.9,
          to = walk < 0.5 ? lerp(w0, ang, smooth(0, 0.2, walk)) : yaw + Math.atan2(Math.sin(ang - yaw), Math.cos(ang - yaw)) * smooth(1, 0.8, walk);
        yaw = to;
        C.mixP(p, A, B, m);
        C.mixP(p, idleOf(e.a), p, smooth(0.72, 1, walk));
        stride(p, T * 8.5 + e.b * 6, clamp(mv * 2.4, 0, 1));
      } else {
        C.mixP(p, A, B, m);
        if (gait > 0.01) stride(p, T * 9, gait * 0.7);
      }
      // 呼吸和重心
      p[1] += 0.004 * Math.sin(T * 1.7 + e.a * 9);
      p[4] += 0.012 * Math.sin(T * 1.7 + e.a * 9 + 0.6);
      p[0] += 0.006 * Math.sin(T * 0.7 + e.b * 9);
      C.setF(this.rf, 0, x, 0, z, yaw, 0, 0);
      const hk = smooth(0.8, 1, walk),
        see = this.see,
        busy = st === 2 ? 1 : 0;
      if (o.k === "gun") {
        const g = q.gun,
          k = hk * (1 - rise);
        // 右手握枪尾，左手托枪身
        this.grab(p, RH, k, g[0] + s * 0.315, g[1] - 0.055, g[2] + s * 0.045, 0, -0.9, -s * 0.3, -0, 0, -s);
        this.grab(p, LH, k * (1 - 0.0 * K.done), g[0] + s * 0.17, g[1] - 0.075, g[2] - s * 0.045, -s * 0.5, 0.1, s, 0, 1, 0);
        p[3] += 0.1 * q.gk * k;
        p[2] -= 0.05 * q.gk * k;
        this.look(p, 0.9, busy ? s * 0.8 : 0, busy ? 0.3 : 0.7, busy ? z0 : see + z0 * 0.4);
      } else if (o.k === "off" || o.k === "on") {
        const on = o.k === "on",
          c = on ? q.nu : q.old,
          r = (o.r ? dm.rr : dm.fr) + 0.045,
          f = on ? 1 : -1, // 人在轮子的哪一侧
          w = (o.r ? dm.rw : dm.fw) * 0.34,
          free = on ? smooth(this.d - 0.7, this.d - 0.45, st === 2 ? this.t : st === 3 ? 9 : -1) : smooth(0.1, -0.05, st === 0 ? -1 : 1) + (st === 0 ? 0 : 0),
          k = hk * (1 - (on ? free : 0)) * (1 - (on ? rise : 0)),
          a1 = 0.85,
          a2 = 0.12;
        // 外侧的手在上，内侧的手在下，手掌贴着胎面
        const outH = s * f > 0 ? RH : LH,
          inH = outH === RH ? LH : RH;
        this.grab(p, outH, k, c[0] + s * w, c[1] + r * Math.sin(a1), c[2] + f * r * Math.cos(a1), -s * 0.7, 0.5, -f * 0.5, 0, -Math.sin(a1), -f * Math.cos(a1));
        this.grab(p, inH, k, c[0] - s * w * (on || K.away > 0.2 ? 1 : 0.2), c[1] + r * Math.sin(a2), c[2] + f * r * Math.cos(a2), s * 0.5, 0.2, -f * 0.2, 0, -Math.sin(a2), -f * Math.cos(a2));
        if (on && free > 0) p[3] -= 0.2 * free * (1 - m);
        this.look(p, 0.85, busy ? c[0] : 0, busy ? 0.35 : 0.7, busy ? lerp(z0, c[2], 0.5) : see + z0 * 0.4);
      } else if (o.k === "jackF" || o.k === "jackR") {
        const J = o.k === "jackF" ? this.jf : this.jr,
          c = Math.cos(J.pit) * 1.26,
          h = 0.09 + Math.sin(J.pit) * 1.26 + 0.05,
          X = J.x + Math.sin(J.yaw) * c,
          Z = J.z + Math.cos(J.yaw) * c,
          rx = Math.cos(J.yaw),
          rz = -Math.sin(J.yaw),
          lo = smooth(0.8, 0.5, J.pit);
        p[1] -= 0.10 * lo;
        p[3] += 0.12 * lo;
        const dx = -Math.sin(J.yaw),
          dz = -Math.cos(J.yaw);
        this.grab(p, RH, hk, X + rx * 0.19 - dx * 0.05, h + 0.035, Z + rz * 0.19 - dz * 0.05, dx, -0.25, dz, 0, -1, 0);
        this.grab(p, LH, hk, X - rx * 0.19 - dx * 0.05, h + 0.035, Z - rz * 0.19 - dz * 0.05, dx, -0.25, dz, 0, -1, 0);
        this.look(p, 0.9, 0, 0.6, busy ? 0 : see);
      } else if (o.k === "hold") {
        const k = hk * (1 - clamp(m * 1.6, 0, 1));
        this.grab(p, s > 0 ? RH : LH, k, s * 0.64, 0.74, -0.26 + this.dz, -s, 0, 0, 0, -1, 0);
        this.grab(p, s > 0 ? LH : RH, k, s * 0.5, 0.86, 0.26 + this.dz, -s, 0.1, 0, 0, -1, 0);
        this.look(p, 0.8, 0, 0.8, busy ? -0.6 : see);
      } else if (o.k === "wing") {
        const k = hk * (1 - m) * busy * smooth(0.25, 0.5, this.t) * smooth(this.d - 0.35, this.d - 0.6, this.t);
        this.grab(p, RH, k, s * 0.86, 0.3, -2.72 + this.dz, -s, -0.5, 0, 0, -0.3, -1);
        this.look(p, 0.9, busy ? s * 0.6 : 0, busy ? 0.2 : 0.7, busy ? -2.6 : see);
      } else {
        // 放行的人：右手按着灯的按钮，绿灯时左手往前一挥
        this.look(p, 0.9, 0, 0.7, busy ? 0 : see || 6);
        const k = hk * smooth(this.d - 0.05, this.d + 0.15, st === 2 ? this.t : st === 3 ? 9 : -1) * smooth(1.6, 1.1, go);
        this.grab(p, LH, k, x - 0.55, 1.5, z - 0.3, -0.3, 0.6, -0.8, 0, 0, -1);
      }
      // 停车位坐标 → 世界
      const R = this.R,
        w = this.wf || (this.wf = C.F(1)),
        r = this.rf;
      C.at(R, 0, r[0], r[1], r[2], w);
      for (let a = 3; a < 12; a += 3)
        for (let i = 0; i < 3; i++) w[a + i] = R[3 + i] * r[a] + R[6 + i] * r[a + 1] + R[9 + i] * r[a + 2];
      this.pp.put(this.row + j, p, w, e.k);
    }
  }
  const IDLE = [POSE.arms, POSE.hips, POSE.stand, POSE.back],
    idleOf = a => IDLE[(a * 3.999) | 0];
  /* 走路：两腿前后摆，手臂反向 */
  const stride = (p, f, k) => {
    const s = Math.sin(f),
      c = Math.cos(f);
    for (const [g, q] of [
      [LF, 1],
      [LF + 8, -1],
    ]) {
      p[g] = lerp(p[g], -q * 0.1, k);
      p[g + 1] = lerp(p[g + 1], 0.09 + 0.13 * Math.max(0, q * c), k);
      p[g + 2] = lerp(p[g + 2], -q * s * 0.34, k);
      p[g + 3] = lerp(p[g + 3], 0, k);
      p[g + 4] = lerp(p[g + 4], q * s < 0 ? 0.5 * Math.abs(s) : -0.15 * Math.abs(s), k);
      p[g + 6] = lerp(p[g + 6], 0, k);
    }
    p[1] = lerp(p[1], 0.92 + 0.02 * Math.abs(c), k);
    for (const [h, q] of [
      [LH, -1],
      [RH, 1],
    ]) {
      p[h] = lerp(p[h], q * 0.25, k);
      p[h + 1] = lerp(p[h + 1], 0.98, k);
      p[h + 2] = lerp(p[h + 2], q * s * 0.24 - 0.12, k);
    }
  };

  /* ---------- 接到场景里 ---------- */
  P0.buildCrew = function (grp, mergeC) {
    const P = this.pit,
      q = this.q,
      T = this.T,
      o = {},
      dm = G.DIM(this.level.year),
      hi = q.hi,
      lo = !q.msaa,
      nMe = lo ? 15 : ROLES.length,
      nG = hi ? 2 : 1,
      nO = lo ? 12 : hi ? 19 : 15,
      per = lo ? 2 : 4,
      N = nMe + nG * nO + 11 * per,
      pp = (this.crew = new G.People(this, this.X, N, { scene: grp }));
    const mk = (row, n) => new Squad(this, pp, row, n, dm);
    this.sqMe = mk(0, nMe);
    this.sqO = Array.from({ length: nG }, (_, i) => mk(nMe + i * nO, nO));
    // 每个车位的坐标架，和各队站在车库门口的人
    this.boxF = [];
    for (let i = 0; i < 11; i++) {
      T.pos(P.box(i), P.nb, o);
      const f = C.F(1);
      C.setF(f, 0, o.x, o.y, o.z, -o.psi, -Math.atan(o.slope), 0);
      this.boxF.push(f);
    }
    {
      const f = this.boxF[ME];
      pp.U.uOpen.value.set(-0.8 * f[3] + 0.6 * f[6], -0.8 * f[4] + 0.6 * f[7], -0.8 * f[5] + 0.6 * f[8]);
    }
    this.boxOc = this.pitOc(P.box(5), P.nb, 0.9, 0.6, 0);
    this.idle = [];
    const R = G.rng(77),
      base = nMe + nG * nO;
    for (let i = 0; i < 11; i++)
      for (let k = 0; k < per; k++) {
        const x = 3.5 + R() * 1.6,
          z = 4.2 + k * 1.15 + R() * 0.7 - (k > 1 ? 9.5 : 0),
          e = { row: base + i * per + k, i, x, z, yaw: Math.PI / 2 + (R() - 0.5) * 1.6, p: IDLE[(R() * 4) | 0], a: R(), k: 0.95 + R() * 0.08, ph: (i * per + k) % 4 };
        this.idle.push(e);
        pp.paint(e.row, i, this.pitOc(P.box(i), P.nb + x, 1.1, 0.4, 0.9));
      }
    // 工具
    const tools = G.crewTools(mergeC),
      nT = (1 + nG) * 4,
      mat = (this.toolM = this.std({ vertexColors: true, roughness: 0.42, metalness: 0.25 }, null, "tool")),
      IM = (g, n) => {
        const e = new THREE.InstancedMesh(g, mat, n);
        e.castShadow = e.receiveShadow = true;
        e.frustumCulled = false;
        e.count = 0;
        grp.add(e);
        return e;
      };
    this.guns = IM(tools.gun, nT);
    this.jacks = IM(tools.jack, (1 + nG) * 2);
    this.hoses = new THREE.Mesh(G.hoseGeo(nT), G.hoseMat(this));
    this.hoses.frustumCulled = false;
    grp.add(this.hoses);
    // 别的车队换胎时手里的轮胎
    {
      const L = [],
        ring = (r0, r1, x0, x1, c, n) => L.push([new THREE.CylinderGeometry(r1, r0, x1 - x0, n || 26, 1, true).translate(0, (x0 + x1) / 2, 0).rotateZ(-Math.PI / 2), c]),
        disc = (r0, r1, x, c) => L.push([new THREE.RingGeometry(r0, r1, 26).rotateY(Math.PI / 2).translate(x, 0, 0), c]);
      ring(1, 1, -0.42, 0.42, 0x141517);
      ring(1, 0.94, 0.42, 0.5, 0x141517);
      ring(0.94, 1, -0.5, -0.42, 0x141517);
      disc(0.69, 0.94, 0.5, 0x17181a);
      disc(0.74, 0.8, 0.503, 0x8c8a84);
      disc(0.05, 0.69, 0.4, 0x2b2e32);
      disc(0.0, 0.12, 0.42, 0x8b9095);
      L.push([new THREE.CircleGeometry(0.94, 26).rotateY(-Math.PI / 2).translate(-0.5, 0, 0), 0x101113]);
      this.spare = IM(mergeC(L), nG * 8);
    }
    this.buildBooms(grp, mergeC);
    this.gm = C.F(1);
    this.idT = 0;
  };
  /* 龙门架：每个车位前后两根横梁，从车库伸出来，气管从上面垂下 */
  P0.buildBooms = function (grp, mergeC) {
    const L = [],
      M = new THREE.Matrix4(),
      f = C.F(1);
    for (let i = 0; i < 11; i++) {
      const F = this.boxF[i];
      f.set(F);
      M.set(f[3], f[6], f[9], f[0], f[4], f[7], f[10], f[1], f[5], f[8], f[11], f[2], 0, 0, 0, 1);
      const add = (w, h, d, x, y, z, c) => L.push([new THREE.BoxGeometry(w, h, d).translate(x, y, z).applyMatrix4(M), c]);
      for (const z of [-1.7, 1.75]) {
        add(8.2, 0.13, 0.16, 1.75, 2.78, z, 0x1b1d20);
        add(8.2, 0.03, 0.17, 1.75, 2.69, z, G.PIT_TEAM[i][1]);
        for (const s of [-1, 1]) add(0.14, 0.12, 0.2, s * 1.24, 2.66, z, 0x2b2e32);
      }
      add(0.12, 0.1, 3.6, 5.2, 2.78, 0.02, 0x1b1d20);
    }
    const e = new THREE.Mesh(mergeC(L), this.toolM);
    e.castShadow = true;
    grp.add(e);
  };
  const setM = (im, i, R, f) => {
    // 停车位坐标架 × 局部坐标架 → 实例矩阵
    const m = im.instanceMatrix.array,
      o = i * 16;
    for (let c = 0; c < 3; c++) {
      const a = f[3 + c * 3],
        b = f[4 + c * 3],
        d = f[5 + c * 3];
      for (let r = 0; r < 3; r++) m[o + c * 4 + r] = R[3 + r] * a + R[6 + r] * b + R[9 + r] * d;
      m[o + c * 4 + 3] = 0;
    }
    for (let r = 0; r < 3; r++) m[o + 12 + r] = R[r] + R[3 + r] * f[0] + R[6 + r] * f[1] + R[9 + r] * f[2];
    m[o + 15] = 1;
  };
  /* 每帧。me 是玩家的进站状态，cam 是镜头的世界坐标 */
  P0.crewTick = function (R, dt, cam) {
    const P = this.pit,
      pp = this.crew,
      f = this.gm;
    // 玩家的一组
    {
      const p = R.pl.pit,
        st = p ? (p.st < 2 ? 0 : p.st) : R.pl.stops && this.sqMe.gone < 6 ? 3 : 0,
        near = p && p.st < 2 ? P.box(ME) - P.z(R.pAbs) : 60,
        dz = p && (p.st === 2 || near < 1.2) ? clamp(near === 60 ? P.box(ME) - P.z(R.pAbs) : near, -0.2, 1.2) : 0;
      this.sqMe.at(ME, this.boxF[ME], this.boxOc);
      const d = p ? p.dur : 2.4;
      this.sqMe.tick(dt, !!(R.req || (p && p.st < 3) || (st === 3 && this.sqMe.gone < 2.6)), st, p ? p.t : 0, d, near, p && p.st === 2 ? dz : 0);
    }
    // 离玩家最近的、正在进站的对手
    for (let i = 0; i < this.sqO.length; i++) this.sqO[i].want = null;
    for (const c of R.cars) {
      if (!c.pit || c.out || c.team == null || c.team === ME) continue;
      const near = P.box(c.team) - P.z(c.s);
      if (c.pit.st === 3 && near < -45) continue;
      let q = this.sqO.find(k => k.box === c.team);
      if (!q) q = this.sqO.find(k => !k.want && (k.box < 0 || k.gone > 4));
      if (!q) continue;
      // 同队两辆车前后脚进来，先招呼停在车位里的那辆，后面排队的不管
      if (q.want && (q.want.pit.st === 2 || c.held || (c.pit.st !== 2 && !q.want.held))) continue;
      q.want = c;
      q.idle = 0;
    }
    for (const q of this.sqO) {
      const c = q.want;
      if (c) {
        const near = P.box(c.team) - P.z(c.s),
          st = c.pit.st < 2 ? 0 : c.pit.st;
        q.at(c.team, this.boxF[c.team], this.boxOc);
        if (q.out < 0.05 && near < 50) q.out = 1;
        q.car = c;
        q.tick(dt, st < 3 || q.gone < 2.5, st, c.pit.t, c.pit.dur, near, st === 2 ? clamp(near, -0.2, 1.2) : 0);
        q.ty = c.pit.to || c.ty;
      } else if (q.box >= 0) {
        q.idle += dt;
        if (q.out > 0) q.tick(dt, false, 3, 0, 2.4, 60, 0);
        else q.clear();
      }
    }
    // 门口站着的人：轮流更新，四帧一轮
    this.idT += dt;
    const turn = (this.idN = ((this.idN || 0) + 1) & 3),
      p = (this.idP = this.idP || new Float32Array(C.NP)),
      rf = (this.idF = this.idF || C.F(1)),
      w = (this.idW = this.idW || C.F(1));
    for (const e of this.idle) {
      if (e.ph !== turn && e.ok) continue;
      e.ok = 1;
      const t = this.idT,
        B = this.boxF[e.i];
      C.mixP(p, e.p, POSE.stand, 0.12 + 0.12 * Math.sin(t * 0.23 + e.a * 20));
      p[0] += 0.025 * Math.sin(t * 0.5 + e.a * 9);
      p[4] += 0.02 * Math.sin(t * 1.6 + e.a * 5);
      p[7] += 0.5 * Math.sin(t * 0.31 + e.a * 40) * Math.sin(t * 0.17 + e.a * 11);
      p[5] += 0.12 * Math.sin(t * 0.31 + e.a * 40);
      C.setF(rf, 0, e.x, 0, e.z, e.yaw, 0, 0);
      C.at(B, 0, rf[0], 0, rf[2], w);
      for (let a = 3; a < 12; a += 3)
        for (let i = 0; i < 3; i++) w[a + i] = B[3 + i] * rf[a] + B[6 + i] * rf[a + 1] + B[9 + i] * rf[a + 2];
      pp.put(e.row, p, w, e.k);
    }
    // 工具跟着手走
    let g = 0,
      j = 0,
      n = 0;
    const HA = this.hoses.geometry.attributes.iA.array,
      HB = this.hoses.geometry.attributes.iB.array,
      put = (S, own) => {
        const B = S.R;
        for (let c = 0; c < 4; c++) {
          const q = S.tyre[c],
            s = c & 1 ? 1 : -1,
            wk = smooth(0.75, 1, S.out),
            low = 1 - wk + (S.st === 3 ? smooth(0.9, 1.7, S.gone) : 0);
          C.setF(f, 0, q.gun[0] + s * low * 0.35, lerp(q.gun[1], 0.12, clamp(low, 0, 1)), q.gun[2], (s * Math.PI) / 2, S.st === 2 ? 0 : -0.12, 0);
          setM(this.guns, g, B, f);
          C.at(B, 0, f[0] + s * 0.3, f[1] - 0.16, f[2], HA.subarray(g * 4));
          C.at(B, 0, s * 1.24, 2.62, c >> 1 ? 1.75 : -1.7, HB.subarray(g * 4));
          g++;
          if (!own) {
            const r = c >> 1 ? S.dm.rr : S.dm.fr,
              tw = c >> 1 ? S.dm.rw : S.dm.fw;
            for (const [v, a] of [
              [q.showNew && wk > 0.9, q.nu],
              [q.showOld, q.old],
            ])
              if (v) {
                C.setF(f, 0, a[0], a[1], a[2], s > 0 ? 0 : Math.PI, 0, 0);
                for (let i = 3; i < 6; i++) f[i] *= tw;
                for (let i = 6; i < 12; i++) f[i] *= r;
                setM(this.spare, n++, B, f);
              }
          }
        }
        for (const J of [S.jf, S.jr]) {
          C.setF(f, 0, J.x, 0.09, J.z, J.yaw, -J.pit * -1, 0);
          setM(this.jacks, j++, B, f);
        }
      };
    put(this.sqMe, true);
    for (const S of this.sqO) if (S.box >= 0) put(S, false);
    for (const [m, k] of [
      [this.guns, g],
      [this.jacks, j],
      [this.spare, n],
    ]) {
      m.count = k;
      m.visible = k > 0;
      m.instanceMatrix.needsUpdate = true;
    }
    this.hoses.geometry.instanceCount = g;
    this.hoses.geometry.attributes.iA.needsUpdate = this.hoses.geometry.attributes.iB.needsUpdate = true;
    pp.sort(cam);
  };
})();
