/* 游戏内界面与输入（触屏、键盘）。界面画在一张 2D 画布上，坐标是横屏的 #app 坐标。 */
"use strict";
(() => {
  const F = "'Saira Condensed',WQY,'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif";
  /* 触屏：左侧滑动转向，右侧油门 / 刹车 / 电能；键盘也可以用 */
  class Input {
    constructor() {
      this.steer = 0;
      this.thr = 0;
      this.brk = 0;
      this.ers = false;
      this.keys = {};
      this.pt = {};
      this.sPt = null;
      this.lay = null;
      this.auto = false;
      this.sens = 1;
      this.kS = 0;
      this.kT = 0;
      this.kB = 0;
      this.mode = "touch";
      this.gyro = null;
      this.pad = null;
    }
    layout(w, h, sa, ers, tear, pit) {
      const p = w < h,
        u = Math.min(w, h) / 100;
      const L = (this.lay = { w, h, u, p, sa });
      const m = Math.max(10, u * 3.2),
        bot = h - sa.b - m;
      const bw = p ? u * 23 : u * 25,
        bh = p ? u * 40 : u * 42,
        gap = u * 2.6;
      const right = w - sa.r - m;
      L.gas = { x: right - bw, y: bot - bh, w: bw, h: bh };
      L.brk = { x: right - bw * 2 - gap, y: bot - bh * 0.82, w: bw, h: bh * 0.82 };
      L.tear = tear
        ? pit
          ? { x: right - bw * 2 - gap, y: bot - bh * 0.82 - gap * 2 - u * 28, w: bw, h: u * 13 }
          : { x: right - bw, y: bot - bh - gap - u * 13 - (ers ? gap + u * 15 : 0), w: bw, h: u * 13 }
        : null;
      L.pit = pit ? { x: right - bw * 2 - gap, y: bot - bh * 0.82 - gap - u * 15, w: bw, h: u * 15 } : null;
      L.ers = ers ? { x: right - bw, y: bot - bh - gap - u * 15, w: bw, h: u * 15 } : null;
      const sw = Math.min(p ? w * 0.44 : w * 0.34, u * 74);
      L.st = { x: sa.l + m, y: bot - u * 17, w: sw, h: u * 17 };
      L.stZone = { x: 0, y: h * (p ? 0.55 : 0.28), w: Math.max(L.st.x + sw, L.brk.x - gap * 2), h: h };
      L.pause = { x: w - sa.r - m - 44, y: sa.t + (p ? m : Math.max(8, u * 2)), w: 44, h: 44 };
      return L;
    }
    hit(b, x, y, g) {
      g = g || 0;
      return b && x >= b.x - g && x <= b.x + b.w + g && y >= b.y - g && y <= b.y + b.h + g;
    }
    down(id, x, y) {
      const L = this.lay;
      if (!L) return null;
      if (this.hit(L.pause, x, y, 6)) return "pause";
      if (this.hit(L.tear, x, y, 4)) {
        this.pt[id] = "tear";
        this.tearReq = true;
      } else if (this.hit(L.ers, x, y, 4)) {
        this.pt[id] = "ers";
      } else if (this.hit(L.pit, x, y, 4)) {
        this.pt[id] = "pit";
        this.pitReq = 1;
      } else if (x > L.brk.x - L.u * 3 && y > L.h * (L.p ? 0.5 : 0.3)) {
        this.pt[id] = x < L.gas.x - L.u * 1.3 ? "brk" : "gas";
      } else if (x < L.stZone.x + L.stZone.w) {
        this.pt[id] = "st";
        this.sPt = { id, x0: x, x };
      }
      this.sync();
      return null;
    }
    move(id, x, y) {
      const L = this.lay,
        k = this.pt[id];
      if (!k) return;
      if (k === "st" && this.sPt && this.sPt.id === id) {
        this.sPt.x = x;
        const R = (L.st.w * 0.42) / this.sens;
        if (x - this.sPt.x0 > R) this.sPt.x0 = x - R;
        if (this.sPt.x0 - x > R) this.sPt.x0 = x + R;
      } else if (k === "gas" || k === "brk") this.pt[id] = this.hit(L.ers, x, y, 0) ? k : x < L.gas.x - L.u * 1.3 ? "brk" : "gas";
      this.sync();
    }
    up(id) {
      if (this.pt[id] === "st") this.sPt = null;
      delete this.pt[id];
      this.sync();
    }
    clear() {
      this.pt = {};
      this.sPt = null;
      this.keys = {};
      this.kS = this.kT = this.kB = 0;
      this.sync();
    }
    sync() {
      const v = Object.values(this.pt);
      this.tG = v.includes("gas");
      this.tB = v.includes("brk");
      this.tE = v.includes("ers");
    }
    key(c, d) {
      if (c === "KeyT" && d && !this.keys[c]) this.tearReq = true;
      if (d && !this.keys[c]) {
        if (c === "KeyQ") this.pitReq = 1;
        else if (/^Digit[1-5]$/.test(c)) this.tyReq = "SMHIW"[c[5] - 1];
      }
      this.keys[c] = d;
    }
    /* u 为车速：键盘转向是渐进的，高速时最大角度更小，松手自动回正 */
    update(dt, u) {
      const K = this.keys,
        L = this.lay,
        kx = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0),
        lim = G.lerp(1, 0.74, G.smooth(18, 80, u || 0)),
        tg = kx * lim,
        back = !kx || kx * this.kS < 0,
        rate = (back ? 6.5 : 2.7) * (0.7 + 0.3 * this.sens) * dt;
      this.kS += G.clamp(tg - this.kS, -rate, rate);
      let s = this.kS;
      this.gOn = !!(this.gyro && this.mode === "touch" && this.gyro.live);
      if (this.gOn && !this.sPt && !kx) s = this.gyro.step(dt);
      if (this.sPt) {
        const R = (L.st.w * 0.42) / this.sens;
        let q = (this.sPt.x - this.sPt.x0) / R;
        const dz = 0.03;
        q = Math.abs(q) < dz ? 0 : (q - Math.sign(q) * dz) / (1 - dz);
        s = G.clamp(q, -1, 1);
      }
      if (this.mode === "pad" && this.pad && this.pad.live) {
        const t = this.pad.steer * G.lerp(1, 0.84, G.smooth(18, 80, u || 0)),
          r = 9 * dt;
        this.pS = (this.pS || 0) + G.clamp(t - (this.pS || 0), -r, r);
        s = this.pS;
      }
      this.steer = s;
      const kb = K.ArrowDown || K.KeyS || K.Space,
        kg = K.ArrowUp || K.KeyW || K.ShiftLeft || K.ShiftRight || K.KeyE;
      this.kB = G.clamp(this.kB + (kb ? 9 : -14) * dt, 0, 1);
      this.kT = G.clamp(this.kT + (kg ? 7 : -12) * dt, 0, 1);
      this.brk = this.tB ? 1 : this.kB;
      this.thr = this.brk > 0.02 ? 0 : this.tG || this.tE || this.auto ? 1 : this.kT;
      this.ers = !!(this.tE || K.ShiftLeft || K.ShiftRight || K.KeyE);
      if (this.mode === "pad" && this.pad && this.pad.live) {
        const p = this.pad;
        this.brk = p.brk;
        this.thr = p.brk > 0.06 ? 0 : p.ers || this.auto ? 1 : p.thr;
        this.ers = p.ers;
      }
      return this;
    }
  }
  G.Input = Input;
  const rr = (g, x, y, w, h, r) => {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  };
  class HUD {
    constructor(race, view, input) {
      this.R = race;
      this.V = view;
      this.I = input || new Input();
      this.t = 0;
      this.msg = null;
      this.q = [];
      this.toast = null;
      this.sa = { t: 0, r: 0, b: 0, l: 0 };
      const T = race.T;
      let x0 = 1e9,
        x1 = -1e9,
        z0 = 1e9,
        z1 = -1e9;
      for (let i = 0; i < T.N; i++) {
        x0 = Math.min(x0, T.x[i]);
        x1 = Math.max(x1, T.x[i]);
        z0 = Math.min(z0, T.z[i]);
        z1 = Math.max(z1, T.z[i]);
      }
      this.bb = [x0, z0, x1 - x0, z1 - z0];
      this.v3 = new THREE.Vector3();
      this.count = 0;
      this.hint = 0;
    }
    event(e) {
      const n = this.R;
      if (n.L.sprint && this.eventS(e)) return;
      if (e.type === "pass") this.toast = { t: 1.3, text: "P" + e.v, c: "#8df0b4" };
      else if (e.type === "lost") this.toast = { t: 1.3, text: "P" + e.v, c: "#ff8a78" };
      else if (e.type === "penalty") this.toast = { t: 2.2, text: "罚时 5 秒", c: "#ff8a78" };
      else if (e.type === "reset") this.toast = { t: 1.3, text: "车已扶正", c: "#ffe08a" };
    }
    update(dt) {
      this.t += dt;
      this.dt = dt;
      const R = this.R;
      while (R.msgs.length) this.q.push(Object.assign(R.msgs.shift(), { at: this.t }));
      this.q = this.q.filter(m => this.t - m.at < 2.4);
      if (this.msg) {
        this.msg.t -= dt;
        if (this.msg.t <= 0 || (this.q.length && this.msg.t < this.msg.dur - 1.6)) this.msg = null;
      }
      if (!this.msg && this.q.length) {
        if (this.q.length > 2) this.q.splice(0, this.q.length - 2);
        const m = this.q.shift();
        this.msg = { who: m.who, text: m.text, dur: m.dur, t: m.dur };
        this.newMsg = true;
      }
      if (this.toast) {
        this.toast.t -= dt;
        if (this.toast.t <= 0) this.toast = null;
      }
    }
    text(g, s, x, y, size, col, al, w) {
      g.font = (w || 600) + " " + size + "px " + F;
      g.textAlign = al || "left";
      g.textBaseline = "alphabetic";
      g.lineWidth = Math.max(2, size * 0.12);
      g.strokeStyle = "rgba(6,10,14,.55)";
      g.lineJoin = "round";
      g.strokeText(s, x, y);
      g.fillStyle = col;
      g.fillText(s, x, y);
    }
    draw(g, W, H, dpr) {
      const R = this.R,
        P = R.P,
        I = this.I,
        sa = this.sa;
      g.save();
      g.scale(dpr || 1, dpr || 1);
      const w = W / (dpr || 1),
        h = H / (dpr || 1);
      const L = I.layout(w, h, sa, R.L.ers, !!(this.V && this.V.visor), !!R.pit),
        u = L.u,
        p = L.p;
      const top = sa.t + Math.max(8, u * 2.2),
        lx = sa.l + Math.max(12, u * 3.4),
        f = G.clamp(u * 4.2, 13, 27);
      // 对手名牌
      const cam = this.V && this.V.cam;
      if (cam) {
        const v = this.v3,
          boxes = [],
          ord = R.cars.map((c, i) => i).sort((a, b) => R.cars[a].s - R.cars[b].s);
        for (const i of ord) {
          if (boxes.length > 3) break;
          const c = R.cars[i],
            m = this.V.cars[i],
            ds = R.rel(c);
          if (ds < 7 || ds > 170 || c.out) continue;
          v.set(m.position.x, m.position.y + 1.5, m.position.z).project(cam);
          if (v.z > 1 || Math.abs(v.x) > 0.95) continue;
          const a = G.smooth(170, 110, ds) * (R.L.wet > 0 ? 0.8 : 1);
          g.globalAlpha = a;
          const fs = G.clamp(f * 1.02 - ds * 0.02, 12, 19),
            x = (v.x * 0.5 + 0.5) * w,
            y = (-v.y * 0.5 + 0.5) * h - 6;
          if (R.L.sprint && !p && x < lx + f * 10.6 && y > f * 5) continue;
          if (this.warn > 0.1 && Math.abs(x - w / 2) < f * 5 && y < h * 0.235 + f * 2 && y > h * 0.235 - f * 2.4) continue;
          g.font = "700 " + fs + "px " + F;
          const tw = g.measureText(c.d.name).width;
          if (boxes.some(b => Math.abs(b[0] - x) < (b[1] + tw) / 2 + 16 && Math.abs(b[2] - y) < fs + 10)) {
            g.globalAlpha = 1;
            continue;
          }
          boxes.push([x, tw, y]);
          g.fillStyle = "rgba(8,12,16,.72)";
          rr(g, x - tw / 2 - 7, y - fs - 4, tw + 14, fs + 9, 4);
          g.fill();
          g.fillStyle = "#" + c.d.c2.toString(16).padStart(6, "0");
          g.fillRect(x - tw / 2 - 7, y + 3, tw + 14, 2.5);
          g.fillStyle = "#fff";
          g.textAlign = "center";
          g.textBaseline = "alphabetic";
          g.fillText(c.d.name, x, y - 1);
          g.globalAlpha = 1;
        }
      }
      // 左上：名次与关键差距
      const big = f * 2.7;
      const tag = R.tag || "P" + R.position; // 排位赛写的是第几节
      this.text(g, tag, lx, top + big * 0.84, big, "#fff", "left", 800);
      const gw = g.measureText(tag).width + f * 0.7;
      const info = this.info();
      this.text(g, info[0], lx + gw, top + f * 1.0, f * 0.92, "#d5dde0", "left", 500);
      this.text(g, info[1], lx + gw, top + f * 2.32, f * 1.38, info[2] || "#fff", "left", 700);
      // 小地图
      const T = R.T,
        ms = p ? u * 25 : u * 27,
        bb = this.bb,
        sc = Math.min((ms * 0.78) / bb[2], ms / bb[3]),
        mx = p ? w - sa.r - Math.max(12, u * 3) - bb[2] * sc : L.pause.x - 16 - bb[2] * sc,
        my = p ? L.pause.y + 58 : top;
      const mp = i => [mx + (T.x[i] - bb[0]) * sc, my + (T.z[i] - bb[1]) * sc];
      g.drawImage(this.map(sc, dpr || 1), mx - 6, my - 6, bb[2] * sc + 12, bb[3] * sc + 12);
      const dot = (s, c, r) => {
        const q = mp(T.w(Math.round(s / T.ds)));
        g.fillStyle = "rgba(6,10,14,.8)";
        g.beginPath();
        g.arc(q[0], q[1], r + 1.6, 0, 7);
        g.fill();
        g.fillStyle = c;
        g.beginPath();
        g.arc(q[0], q[1], r, 0, 7);
        g.fill();
      };
      if (R.L.sprint) {
        for (const c of R.cars)
          if (!c.out) dot(c.s, c === R.ahead || c === R.behind ? "#ff6a55" : "#aeb9bd", c === R.ahead || c === R.behind ? 3.2 : 2.3);
      } else for (const c of R.cars) if (c.s > -T.len && c.s < T.len * 1.02) dot(c.s, "#ff6a55", 3.4);
      dot(R.pAbs, "#ffe04a", 4.6);
      // 特殊仪表
      const bw = p ? w * 0.34 : Math.min(120, w * 0.125);
      let by = top + big * 0.84 + f * 0.85;
      if (R.L.id === "gb20") {
        this.bar(
          g,
          lx,
          by,
          bw,
          f * 0.5,
          R.tyre,
          R.tyre < 0.3 ? "#ff5a45" : R.tyre < 0.6 ? "#ffc44a" : "#7fe3a8",
          "左前胎",
          f * 0.8,
          R.wearRate > 0.022,
        );
        by += f * 1.15;
      }
      if (R.L.ers) {
        this.bar(g, lx, by, bw, f * 0.5, R.battery, R.om ? "#c78bff" : "#7db4ff", R.om ? "超车模式" : "电能", f * 0.8);
        by += f * 1.15;
      }
      if (R.L.sprint && !R.L.quali) {
        const y = G.COMP[R.pl.ty],
          q = R.pl.life;
        this.bar(g, lx, by, bw, f * 0.5, q, q < 0.2 ? "#ff5a45" : y.col, y.name + " " + Math.round(q * 100) + "%", f * 0.8, q < 0.12);
        by += f * 1.15;
      }
      if (P.damage > 0.05)
        this.bar(
          g,
          lx,
          by,
          bw,
          f * 0.5,
          Math.max(0, 1 - P.damage),
          P.damage > 0.45 ? "#ff5a45" : "#ffc44a",
          "车况",
          f * 0.8,
          P.damage > 0.6,
        );
      if (R.L.sprint) this.drawS(g, w, h, L, lx, by + (P.damage > 0.05 ? f * 1.15 : 0), f);
      // 无线电
      this.msgB = 0;
      if (this.msg) {
        const m = this.msg,
          a = Math.min(1, m.t * 4, (m.dur - m.t) * 6 + 0.15),
          fs = f * 1.06,
          nar = R.L.sprint && !p,
          mw = p ? w - lx * 2 : nar ? Math.min(w * 0.485, u * 118) : Math.min(w * 0.5, u * 118);
        g.font = "500 " + fs + "px " + F;
        const lines = this.wrap(g, m.text, mw - fs * 1.6);
        const bh = lines.length * fs * 1.32 + fs * 1.75,
          bx = p ? lx : nar ? Math.max(w * 0.335, w / 2 - mw / 2) : w / 2 - mw / 2,
          by = p ? top + big + f * 2.6 : top;
        this.msgB = by + bh;
        g.globalAlpha = a;
        g.fillStyle = "rgba(9,14,19,.74)";
        rr(g, bx, by, mw, bh, 6);
        g.fill();
        g.fillStyle = m.who === "赛会" || m.who === "场边" ? "#ffc44a" : "#7fe3a8";
        g.fillRect(bx, by + 6, 3.5, bh - 12);
        g.textAlign = "left";
        g.textBaseline = "alphabetic";
        g.font = "700 " + fs * 0.8 + "px " + F;
        g.fillText(m.who === "车队" ? "车队无线电" : m.who, bx + fs * 0.8, by + fs * 1.05);
        g.fillStyle = "#fff";
        g.font = "500 " + fs + "px " + F;
        lines.forEach((s, i) => g.fillText(s, bx + fs * 0.8, by + fs * 2.28 + i * fs * 1.32));
        g.globalAlpha = 1;
      }
      if (this.toast) {
        const a = Math.min(1, this.toast.t * 3);
        g.globalAlpha = a;
        this.text(g, this.toast.text, w / 2, h * (p ? 0.36 : 0.42), f * (this.toast.k || 2.9), this.toast.c, "center", 800);
        g.globalAlpha = 1;
      }
      // 刹车提示
      const vA = this.V ? T.at(this.V.w.guideV, P.loc.s + P.u * 0.55 + 6) : 999,
        over = P.u / Math.max(vA, 1);
      this.warn = G.damp(this.warn || 0, over > 1.07 && P.brk < 0.3 && !(R.pl && R.pl.pit) ? 1 : 0, 12, this.dt || 0.016);
      if (this.warn > 0.1 && R.state === "run") {
        g.globalAlpha = this.warn;
        const bx = w / 2,
          by = Math.max(h * 0.235, (this.msgB || 0) + f * 1.9);
        g.fillStyle = "#e23b2a";
        rr(g, bx - f * 2.1, by - f * 1.25, f * 4.2, f * 1.8, 5);
        g.fill();
        g.fillStyle = "#fff";
        g.font = "700 " + f * 1.2 + "px " + F;
        g.textAlign = "center";
        g.fillText("刹车", bx, by);
        g.globalAlpha = 1;
      }
      // 操作区：触屏画按钮，键盘只在开头提示按键
      if (I.mode === "touch") {
        const S = L.st,
          on = !!I.sPt;
        if (I.gOn && !on) {
          const cx = S.x + S.w / 2,
            r = S.h * 0.62,
            cy = S.y + S.h * 0.55,
            a = I.steer * 1.0;
          g.save();
          g.globalAlpha = 0.75;
          g.translate(cx, cy);
          g.lineWidth = 1;
          g.strokeStyle = "rgba(255,255,255,.35)";
          g.beginPath();
          g.moveTo(-r * 2.1, 0);
          g.lineTo(-r * 1.35, 0);
          g.moveTo(r * 1.35, 0);
          g.lineTo(r * 2.1, 0);
          g.stroke();
          g.rotate(a);
          g.lineWidth = Math.max(2.5, r * 0.13);
          g.strokeStyle = "rgba(255,255,255,.85)";
          g.lineCap = "round";
          g.beginPath();
          g.arc(0, 0, r, Math.PI * 0.8, Math.PI * 2.2);
          g.stroke();
          g.beginPath();
          g.moveTo(-r * 0.92, r * 0.04);
          g.lineTo(r * 0.92, r * 0.04);
          g.moveTo(0, r * 0.04);
          g.lineTo(0, r * 0.55);
          g.stroke();
          g.restore();
        } else {
          const cx = on ? G.clamp(I.sPt.x0, S.x + S.w * 0.3, w * 0.6) : S.x + S.w / 2,
            cy = S.y + S.h / 2;
          g.globalAlpha = on ? 0.9 : 0.6;
          g.fillStyle = "rgba(10,13,15,.40)";
          rr(g, cx - S.w / 2, S.y, S.w, S.h, S.h / 2);
          g.fill();
          g.lineWidth = 1;
          g.strokeStyle = "rgba(255,255,255,.45)";
          g.stroke();
          g.fillStyle = "rgba(255,255,255,.35)";
          g.fillRect(cx - 0.75, S.y + S.h * 0.28, 1.5, S.h * 0.44);
          const kx = cx + I.steer * (S.w / 2 - S.h / 2);
          g.fillStyle = on ? "#fff" : "rgba(255,255,255,.75)";
          g.beginPath();
          g.arc(kx, cy, S.h * 0.33, 0, 7);
          g.fill();
        }
        const btn = (b, t, v, c) => {
          g.globalAlpha = v > 0 ? 0.95 : 0.6;
          g.fillStyle = "rgba(10,13,15,.44)";
          const q = Math.min(8, b.w * 0.1);
          rr(g, b.x, b.y, b.w, b.h, q);
          g.fill();
          if (v > 0) {
            g.save();
            g.clip();
            g.fillStyle = c;
            g.globalAlpha = 0.55;
            g.fillRect(b.x, b.y, b.w, b.h);
            g.restore();
          }
          g.strokeStyle = v > 0 ? "#fff" : "rgba(255,255,255,.45)";
          g.lineWidth = 1;
          g.stroke();
          g.fillStyle = "#fff";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.font = "600 " + G.clamp(b.w * 0.22, 14, 22) + "px " + F;
          g.fillText(t, b.x + b.w / 2, b.y + b.h / 2);
        };
        btn(L.gas, I.auto ? "自动" : "油门", I.thr, "#2c7d52");
        btn(L.brk, "刹车", I.brk, "#a93226");
        if (L.ers) btn(L.ers, "电能", I.ers && R.battery > 0 ? 1 : 0, "#2f5fa8");
        if (L.pit) btn(L.pit, R.req ? "进站 " + G.COMP[R.req].name : "进站", R.req || R.pl.pit ? 1 : 0, "#8a6d1f");
        if (L.tear) {
          const n = this.V.visor.left;
          btn(L.tear, n ? "撕膜 " + n : "膜用完了", this.V.visor.tT > 0 ? 1 : 0, "#5b6b74");
        }
        g.globalAlpha = 1;
      } else if (R.t < (this.hintT || 7)) {
        const N = I.mode === "pad" && I.pad ? I.pad.names : null,
          K = N
            ? [
                ["左摇杆", "转向"],
                [N.RT, "油门"],
                [N.LT, "刹车"],
              ]
            : [
                ["←", "→", "转向"],
                ["↑", "油门"],
                ["↓", "刹车"],
              ];
        if (R.L.ers) K.push([N ? N.A : "Shift", "电能"]);
        if (R.pit) K.push([N ? N.Y : "Q", "进站和换胎"]);
        if (this.V && this.V.visor) K.push([N ? N.X : "T", "撕面罩膜"]);
        K.push([N ? N.BACK : "R", "重来"], [N ? N.START : "Esc", "暂停"]);
        const fs = f * 0.82,
          H0 = fs * 1.75;
        g.font = "600 " + fs + "px " + F;
        const W0 = t => Math.max(H0, g.measureText(t).width + fs * 0.9);
        let tot = 0;
        for (const k of K) {
          for (let i = 0; i < k.length - 1; i++) tot += W0(k[i]) + 5;
          tot += g.measureText(k[k.length - 1]).width + fs * 1.5;
        }
        let x = (w - tot) / 2 + fs * 0.4;
        const y = h - sa.b - H0 - u * 2.4;
        g.globalAlpha = G.smooth(this.hintT || 7, (this.hintT || 7) - 1, R.t);
        g.fillStyle = "rgba(10,13,15,.62)";
        rr(g, x - fs * 0.8, y - fs * 0.5, tot + fs * 0.4, H0 + fs, 5);
        g.fill();
        g.textBaseline = "middle";
        for (const k of K) {
          for (let i = 0; i < k.length - 1; i++) {
            const z = W0(k[i]);
            g.strokeStyle = "rgba(255,255,255,.7)";
            g.lineWidth = 1;
            rr(g, x, y, z, H0, 4);
            g.stroke();
            g.fillStyle = "#fff";
            g.textAlign = "center";
            g.fillText(k[i], x + z / 2, y + H0 / 2 + 1);
            x += z + 5;
          }
          g.textAlign = "left";
          g.fillStyle = "#e6e9ea";
          g.fillText(k[k.length - 1], x + 2, y + H0 / 2 + 1);
          x += g.measureText(k[k.length - 1]).width + fs * 1.5;
        }
        g.globalAlpha = 1;
      }
      if (this.fps) {
        g.textBaseline = "alphabetic";
        this.text(g, this.fps + " 帧", L.pause.x + 44, L.pause.y + 44 + f * 1.2 + u * 27, f * 0.8, "#cfd6d8", "right", 600);
      }
      g.globalAlpha = 0.8;
      const b = L.pause;
      g.fillStyle = "rgba(8,12,16,.5)";
      rr(g, b.x, b.y, b.w, b.h, 9);
      g.fill();
      g.fillStyle = "#fff";
      g.fillRect(b.x + 15, b.y + 13, 5, 18);
      g.fillRect(b.x + 24, b.y + 13, 5, 18);
      g.globalAlpha = 1;
      g.restore();
    }
    info() {
      const R = this.R,
        id = R.L.id,
        s = v => (v == null || !isFinite(v) ? "--" : Math.abs(v).toFixed(1)) + " 秒";
      if (R.L.quali) {
        const d = R.delta(),
          k = (R.seg < 2 ? "晋级线 " : "杆位 ") + G.fmtLap(R.target);
        return [
          k,
          d == null ? "过线后计时" : (d > 0 ? "+" : "-") + Math.abs(d).toFixed(2) + " 秒",
          d == null ? "#fff" : d > 0 ? "#ff8a78" : "#8df0b4",
        ];
      }
      if (R.L.sprint) {
        const a = R.ahead,
          k = "第 " + R.lap + "/" + R.laps + " 圈，";
        if (!a) return [k + "后车 " + (R.behind ? R.behind.d.name : "无"), R.behind ? s(R.gapTo(R.behind)) : "领跑", "#8df0b4"];
        const v = Math.abs(R.gapTo(a));
        return [k + "前车 " + a.d.name, v > 99 ? "一圈以上" : s(v), v < 1 ? "#8df0b4" : "#fff"];
      }
      if (id === "br08")
        return R.gapGlo > 0
          ? ["距格洛克", s(R.gapGlo), R.gapGlo < 3 ? "#8df0b4" : "#fff"]
          : ["已超过格洛克", "领先 " + s(R.gapGlo), "#8df0b4"];
      if (id === "gb20") return ["维斯塔潘落后", s(R.gapV), R.gapV < 8 ? "#ff8a78" : "#fff"];
      if (id === "br16") return R.focus ? ["前车 " + R.focus.d.name, s(R.gapTo(R.focus)), "#fff"] : ["目标 P3", "前方无车", "#8df0b4"];
      const g = R.gapH == null ? 0 : R.gapH;
      return g > 0 ? ["距汉密尔顿", s(g), "#fff"] : ["领先汉密尔顿", s(g), -g < 0.8 ? "#ffc44a" : "#8df0b4"];
    }
    /* ---------- 多圈比赛 ---------- */
    eventS(e) {
      const R = this.R,
        T = (text, c, t, k) => {
          this.toast = { t: t || 1.6, text, c: c || "#fff", k: k || 2 };
          return true;
        },
        C = G.COMP;
      switch (e.type) {
        case "quali":
          return T(e.v.text, e.v.good ? "#8df0b4" : "#ff8a78", 2.4, 1.5);
        case "pitreq":
          return e.v ? T("进站，换" + C[e.v].name, C[e.v].col, 1.5) : T("取消进站", "#d5dde0", 1.1);
        case "pitin":
          return T("进入维修区，限速 80", "#ffe08a", 1.8, 1.7);
        case "release":
          return T(e.v, /慢/.test(e.v) ? "#ff8a78" : "#8df0b4", 1.4);
        case "launch":
          return T(e.v, /早/.test(e.v) ? "#ff8a78" : "#8df0b4", 1.4);
        case "om":
          return T("超车模式", "#c78bff", 1.5);
        case "lap": {
          const l = R.lapTs[R.lapTs.length - 1];
          return T(R.lap === R.laps ? "最后一圈" : "上一圈 " + G.fmtTime(l), R.lap === R.laps ? "#ffe08a" : "#d5dde0", 1.8, 1.7);
        }
        case "pass":
        case "lost":
          if (R.t < 6 || R.pl.pit) return true;
          return false;
        case "box":
        case "gun":
        case "green":
        case "pitout":
          return true;
      }
      return false;
    }
    chip(g, x, y, t, bg, fg, fs) {
      g.font = "700 " + fs + "px " + F;
      const w = g.measureText(t).width + fs * 1.1,
        h = fs * 1.62;
      g.fillStyle = bg;
      rr(g, x, y, w, h, 4);
      g.fill();
      g.fillStyle = fg;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(t, x + fs * 0.55, y + h / 2 + 1);
      g.textBaseline = "alphabetic";
      return w + 6;
    }
    drawS(g, w, h, L, lx, by, f) {
      const R = this.R,
        pl = R.pl,
        C = G.COMP,
        fs = f * 0.8,
        p = pl.pit,
        touch = this.I.mode === "touch";
      let x = lx,
        y = by + f * 0.1;
      // 状态：进站请求、直道模式、天气
      if (R.req && !p) x += this.chip(g, x, y, "进站换" + C[R.req].name, "#e0a81e", "#14171a", fs);
      else if (R.pit && R.S.mustPit && !R.stops && !p) x += this.chip(g, x, y, "还要进站", "rgba(8,12,16,.66)", "#ffe08a", fs);
      if (R.L.quali && R.spare) x += this.chip(g, x, y, "补跑 " + R.spare + " 圈", "rgba(8,12,16,.66)", "#ffe08a", fs);
      if (R.pen) x += this.chip(g, x, y, "罚 " + R.pen + " 秒", "#a93026", "#fff", fs);
      if (R.zone)
        x += this.chip(g, x, y, "直道模式", R.P.aero > 0.4 ? "#1f9a55" : "rgba(8,12,16,.66)", R.P.aero > 0.4 ? "#fff" : "#8df0b4", fs);
      if (R.wet > 0.06 || R.rain > 0.05)
        x += this.chip(
          g,
          x,
          y,
          R.rain > 0.55 ? "大雨" : R.rain > 0.15 ? "下雨" : R.wet > 0.55 ? "路面很湿" : R.wet > 0.2 ? "路面潮湿" : "路面渐干",
          "rgba(8,12,16,.66)",
          "#9cc8ff",
          fs,
        );
      y += fs * 2.1;
      if (R.L.quali) this.board(g, h, L, lx, y, fs);
      // 附近几辆车：名次、名字、差距、轮胎
      else {
        const O = R.order,
          i = O.indexOf(pl),
          lh = fs * 1.42,
          lim = touch && L.st ? L.st.y - fs * 1.2 : h - fs * 5,
          n = Math.max(1, Math.min(touch ? 5 : 7, Math.floor((lim - y) / lh))),
          a = G.clamp(i - (n >> 1), 0, Math.max(0, O.length - n)),
          W = fs * 11.6;
        if (n > 2 && !L.p) {
          g.fillStyle = "rgba(8,12,16,.46)";
          rr(g, lx - 4, y - 3, W, lh * Math.min(n, O.length) + 6, 5);
          g.fill();
          for (let k = 0; k < n && a + k < O.length; k++) {
            const c = O[a + k],
              me = c === pl,
              yy = y + lh * (k + 0.74);
            if (me) {
              g.fillStyle = "rgba(255,255,255,.16)";
              g.fillRect(lx - 4, y + lh * k, W, lh);
            }
            g.font = "700 " + fs + "px " + F;
            g.textAlign = "right";
            g.fillStyle = me ? "#ffe04a" : "#cfd6d8";
            g.fillText(a + k + 1, lx + fs * 1.35, yy);
            g.fillStyle = C[me ? pl.ty : c.ty].col;
            g.beginPath();
            g.arc(lx + fs * 2.15, yy - fs * 0.34, fs * 0.27, 0, 7);
            g.fill();
            g.textAlign = "left";
            g.fillStyle = "#fff";
            g.font = "600 " + fs + "px " + F;
            g.fillText(me ? "你" : c.d.name, lx + fs * 2.8, yy);
            g.textAlign = "right";
            g.fillStyle = "#d5dde0";
            const q = me ? null : R.gapTo(c);
            g.fillText(
              me ? "" : (me ? pl : c).pit ? "进站" : (q > 0 ? "-" : "+") + (Math.abs(q) > 99 ? "1圈" : Math.abs(q).toFixed(1)),
              lx + W - fs * 0.75,
              yy,
            );
          }
        }
      }
      // 停车换胎：计时、绿灯
      if (p && p.st === 2) {
        const go = p.go,
          t = go ? go : p.t,
          au = this.I.auto;
        this.text(g, t.toFixed(1), w / 2, h * 0.3, f * 3.4, go ? "#8df0b4" : "#fff", "center", 800);
        this.text(
          g,
          go ? (p.wait ? "出发" : au ? "绿灯，即将出发" : "绿灯，给油") : au ? "换胎中，绿灯自动出发" : "松开油门，等绿灯再踩",
          w / 2,
          h * 0.3 + f * 1.8,
          f * 1.25,
          go ? "#8df0b4" : "#ffe08a",
          "center",
          700,
        );
      }
      // 起步灯
      if (this.lights) {
        const r = f * 0.95,
          n = this.lights,
          x0 = w / 2 - r * 5.6,
          yy = h * 0.24;
        g.fillStyle = "rgba(8,10,12,.82)";
        rr(g, x0 - r * 0.5, yy - r * 1.5, r * 12.2, r * 3, 8);
        g.fill();
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.arc(x0 + r * (1.2 + k * 2.2), yy, r * 0.86, 0, 7);
          g.fillStyle = k < n ? "#ff2a1c" : "#2a1614";
          g.fill();
        }
        this.text(g, this.I.auto ? "灯全灭后自动起步" : "灯全灭后再踩油门", w / 2, yy + r * 3.2, f * 1.0, "#fff", "center", 600);
      }
    }
    /* 排位赛这一节的成绩表。自己那行按现在的快慢推算，位置跟着变；黄线以上晋级 */
    board(g, h, L, lx, y, fs) {
      const R = this.R,
        A = R.field,
        d = R.delta(),
        best = R.mine[R.seg],
        now = d == null ? null : R.target + d,
        t = now == null || (best != null && best < now) ? best : now,
        i = R.place(t) - 1,
        lh = fs * 1.42,
        lim = this.I.mode === "touch" && L.st ? L.st.y - fs * 1.2 : h - fs * 5,
        n = Math.max(1, Math.min(this.I.mode === "touch" ? 5 : 9, Math.floor((lim - y) / lh), A.length + 1)),
        a = G.clamp(i - (n >> 1), 0, A.length + 1 - n),
        W = fs * 13;
      if (n < 3 || L.p) return;
      g.fillStyle = "rgba(8,12,16,.46)";
      rr(g, lx - 4, y - 3, W, lh * n + 6, 5);
      g.fill();
      for (let k = a; k < a + n; k++) {
        const me = k === i,
          id = me ? null : A[k < i ? k : k - 1],
          v = me ? t : R.rivals[id][R.seg],
          yy = y + lh * (k - a + 0.74);
        if (me) {
          g.fillStyle = "rgba(255,255,255,.16)";
          g.fillRect(lx - 4, y + lh * (k - a), W, lh);
        }
        if (k === R.cut && k > a) {
          g.fillStyle = "#ffc44a";
          g.fillRect(lx - 4, y + lh * (k - a) - 1, W, 2);
        }
        g.font = "700 " + fs + "px " + F;
        g.textAlign = "right";
        g.fillStyle = me ? "#ffe04a" : "#cfd6d8";
        g.fillText(k + 1, lx + fs * 1.35, yy);
        g.textAlign = "left";
        g.fillStyle = "#fff";
        g.font = "600 " + fs + "px " + F;
        g.fillText(me ? "你" : G.DRIVERS[id].name, lx + fs * 2, yy);
        g.textAlign = "right";
        g.fillStyle = "#d5dde0";
        g.fillText(v == null ? "--" : me && v === now ? G.fmtTime(v) : G.fmtLap(v), lx + W - fs * 0.75, yy);
      }
    }
    /* 小地图的赛道线只画一次，存成一张小图，之后每帧直接贴 */
    map(sc, r) {
      const k = sc * r;
      if (this.mapK === k) return this.mapC;
      this.mapK = k;
      const T = this.R.T,
        bb = this.bb,
        c = (this.mapC = G.canvas(Math.ceil((bb[2] * sc + 12) * r), Math.ceil((bb[3] * sc + 12) * r))),
        g = c.getContext("2d");
      g.scale(c.width / (bb[2] * sc + 12), c.height / (bb[3] * sc + 12));
      g.translate(6, 6);
      g.lineJoin = "round";
      for (const [lw, col] of [
        [5, "rgba(6,10,14,.5)"],
        [2.2, "rgba(255,255,255,.88)"],
      ]) {
        g.lineWidth = lw;
        g.strokeStyle = col;
        g.beginPath();
        for (let i = 0; i <= T.N; i += 6) {
          const j = i % T.N,
            x = (T.x[j] - bb[0]) * sc,
            y = (T.z[j] - bb[1]) * sc;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath();
        g.stroke();
      }
      g.fillStyle = "#fff";
      g.fillRect((T.x[0] - bb[0]) * sc - 4, (T.z[0] - bb[1]) * sc - 1.2, 8, 2.4);
      return c;
    }
    bar(g, x, y, w, h, v, c, t, fs, flash) {
      g.fillStyle = "rgba(8,12,16,.6)";
      rr(g, x - 2, y - 2, w + 4, h + 4, h / 2 + 2);
      g.fill();
      if (v > 0.01) {
        g.fillStyle = flash && ((this.t * 6) | 0) & 1 ? "#ff5a45" : c;
        rr(g, x, y, Math.max(h, w * v), h, h / 2);
        g.fill();
      }
      this.text(g, t, x + w + 9, y + h * 0.95, fs, "#fff", "left", 600);
    }
    wrap(g, t, w) {
      const o = [];
      let l = "";
      for (const c of t) {
        if (g.measureText(l + c).width > w && l && !"，。！？、".includes(c)) {
          o.push(l);
          l = c;
        } else l += c;
      }
      if (l) o.push(l);
      return o;
    }
  }
  G.HUD = HUD;
})();
