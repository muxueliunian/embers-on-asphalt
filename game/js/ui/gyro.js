/* 陀螺仪转向：把手机当方向盘。由设备姿态算出“世界的上方”在屏幕里的方向，
   竖着握、平着握、两种横屏方向、系统锁定竖屏（界面自己转了 90 度）都用同一套算法。 */
"use strict";
(() => {
  const D = Math.PI / 180;
  /* 欧拉角（度）→ 世界上方在设备坐标系里的方向：x 右，y 上，z 出屏幕 */
  const upOf = (b, g) => {
    b *= D;
    g *= D;
    return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
  };
  /* ang：屏幕方向角 0/90/180/270；rot：界面是否自己顺时针转了 90 度。返回向右转为正的角度（度） */
  const rollOf = (b, g, ang, rot) => {
    const u = upOf(b, g),
      a = ang * D,
      c = Math.cos(a),
      s = Math.sin(a);
    let ux = u[0] * c - u[1] * s,
      uy = u[0] * s + u[1] * c; // 屏幕坐标：右、上
    if (rot) {
      const x = -uy,
        y = ux;
      ux = x;
      uy = y;
    }
    const h = Math.hypot(ux, uy),
      wheel = Math.atan2(-ux, uy),
      tilt = Math.asin(G.clamp(-ux, -1, 1)); // 立着握按方向盘算，放平了按左右倾斜算
    return G.lerp(tilt, Math.abs(wheel) > 2 ? tilt : wheel, G.smooth(0.35, 0.7, h)) / D;
  };
  class Gyro {
    constructor() {
      this.on = false;
      this.center = 0;
      this.sens = 1;
      this.raw = 0;
      this.v = 0;
      this.at = -1e9;
      this.n = 0;
      this.rot = false;
      this.h = e => this.read(e);
    }
    get live() {
      return this.on && performance.now() - this.at < 700;
    }
    static angle() {
      const o = globalThis.screen && screen.orientation;
      const a = o && typeof o.angle === "number" ? o.angle : +globalThis.orientation || 0;
      return (a + 360) % 360;
    }
    read(e) {
      if (e.beta == null || e.gamma == null) return;
      const r = rollOf(e.beta, e.gamma, Gyro.angle(), this.rot);
      if (!isFinite(r)) return;
      if (!this.n || performance.now() - this.at > 700) this.v = r;
      this.m = this.n && performance.now() - this.at < 700 ? this.m + (r - this.m) * 0.15 : r;
      this.raw = r;
      this.at = performance.now();
      this.n++;
    }
    listen() {
      if (!this.on) {
        this.on = true;
        addEventListener("deviceorientation", this.h);
      }
    }
    stop() {
      if (this.on) {
        this.on = false;
        removeEventListener("deviceorientation", this.h);
      }
      this.n = 0;
      this.at = -1e9;
    }
    /* iOS 要求在点击里申请；返回 false 表示被拒 */
    ask() {
      const E = globalThis.DeviceOrientationEvent;
      if (!E) return Promise.resolve(false);
      if (typeof E.requestPermission !== "function") return Promise.resolve(true);
      try {
        return E.requestPermission().then(
          r => r === "granted",
          () => false,
        );
      } catch (e) {
        return Promise.resolve(false);
      }
    }
    heard(ms) {
      return new Promise(res => {
        const t0 = performance.now(),
          k = () => {
            if (this.n > 1) res(true);
            else if (performance.now() - t0 > ms) res(false);
            else setTimeout(k, 60);
          };
        k();
      });
    }
    calibrate() {
      this.center = G.clamp(this.m || 0, -45, 45);
      return this.center;
    }
    /* 每个物理步调用一次。小幅抖动滤掉，快速转动几乎不延迟 */
    step(dt) {
      const d = this.raw - this.v,
        k = 5 + Math.min(22, Math.abs(d) * 5);
      this.v += d * (1 - Math.exp(-k * dt));
      const full = 30 / this.sens,
        dz = 1.1;
      let q = this.v - this.center;
      q = Math.abs(q) < dz ? 0 : (q - Math.sign(q) * dz) / (full - dz);
      q = G.clamp(q, -1, 1);
      return Math.sign(q) * Math.pow(Math.abs(q), 1.18);
    }
  }
  Gyro.rollOf = rollOf;
  G.Gyro = Gyro;
})();
