/* 公共工具：数学、随机数、噪声。所有脚本共用全局对象 G。 */
"use strict";
var G = (globalThis.G = globalThis.G || {});
G.BASE = G.BASE || ""; // 素材地址的前缀
G.TRACKS = {}; // 赛道，每条在 data/tracks/ 里一个文件，自己登记进来
G.SEASONS = {}; // 赛季，每个在 data/seasons/ 里一个文件
G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
G.lerp = (a, b, t) => a + (b - a) * t;
G.smooth = (a, b, x) => {
  const t = G.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
G.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
G.wrapPi = a => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
G.rng = seed => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/* 可平铺的值噪声（px, py 为周期） */
G.noise = (() => {
  const P = new Float32Array(65536),
    r = G.rng(7);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const h = (x, y) => P[(x * 73 + y * 9151 + ((x * y) & 255) * 31) & 65535];
  const n2 = (x, y, px, py) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    let fx = x - xi,
      fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const m = (a, p) => ((a % p) + p) % p;
    const x0 = m(xi, px),
      x1 = m(xi + 1, px),
      y0 = m(yi, py),
      y1 = m(yi + 1, py);
    return G.lerp(G.lerp(h(x0, y0), h(x1, y0), fx), G.lerp(h(x0, y1), h(x1, y1), fx), fy);
  };
  const fbm = (x, y, px, py, oct) => {
    let s = 0,
      a = 0.5,
      t = 0;
    for (let i = 0; i < oct; i++) {
      s += a * n2(x, y, px, py);
      t += a;
      a *= 0.5;
      x *= 2;
      y *= 2;
      px *= 2;
      py *= 2;
    }
    return s / t;
  };
  return { n2, fbm };
})();
G.fmtTime = t => {
  t = Math.round(Math.max(0, t) * 10) / 10;
  const m = Math.floor(t / 60),
    s = t - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
};
/* 排位赛的圈速，写到毫秒 */
G.fmtLap = t => {
  t = Math.round(t * 1000);
  const m = Math.floor(t / 60000);
  return m + ":" + ((t - m * 60000) / 1000).toFixed(3).padStart(6, "0");
};
