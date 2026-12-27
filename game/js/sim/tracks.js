/* 赛道几何：中心线重采样、曲率、行车线、雨线、高程、护墙距离。
   坐标：x 向东，z 向南，y 向上；横向偏移 n 以向右为正；曲率 k 以右弯为正。 */
"use strict";
(() => {
  const DEF = {
    /* 高程为手工近似（控制点：赛道进度 0..1 → 米），不是测绘数据 */
    interlagos: {
      name: "英特拉格斯",
      width: 12.5,
      start: 0,
      runoff: [9, 24],
      kerb: ["#d9b21c", "#1f6f58"],
      elev: [
        [0, 0],
        [0.05, -2],
        [0.085, -9],
        [0.12, -14],
        [0.2, -19],
        [0.29, -27],
        [0.335, -29],
        [0.4, -20],
        [0.47, -13],
        [0.52, -16],
        [0.57, -20],
        [0.62, -14],
        [0.66, -12],
        [0.7, -16],
        [0.75, -27],
        [0.8, -29],
        [0.85, -20],
        [0.92, -7],
        [0.97, -1],
      ],
      corners: [
        [0.075, "塞纳 S 弯"],
        [0.17, "太阳弯"],
        [0.33, "湖畔下坡弯"],
        [0.45, "费拉杜拉"],
        [0.57, "小松树弯"],
        [0.63, "鸭嘴弯"],
        [0.7, "俯冲弯"],
        [0.77, "容克奥弯"],
      ],
    },
    silverstone: {
      name: "银石",
      width: 13.5,
      start: null,
      runoff: [11, 38],
      kerb: ["#c8262c", "#eceae4"],
      elev: [
        [0, 0],
        [0.06, -1],
        [0.12, -3],
        [0.2, -1],
        [0.3, 1],
        [0.38, 5],
        [0.45, 7],
        [0.52, 5],
        [0.6, 3],
        [0.7, 1],
        [0.78, -2],
        [0.86, -5],
        [0.93, -4],
      ],
      corners: [],
    },
    yas: {
      name: "亚斯码头",
      width: 13.5,
      start: 0,
      runoff: [10, 26],
      kerb: ["#2a63b8", "#e9ecef"],
      elev: [
        [0, 0],
        [0.06, 1],
        [0.12, 4],
        [0.2, 3],
        [0.3, 0],
        [0.5, -1],
        [0.7, 1],
        [0.85, 0],
      ],
      corners: [],
    },
  };
  const cr = (p0, p1, p2, p3, t) => {
    // 向心 Catmull-Rom
    const d = (a, b) => Math.max(1e-3, Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1]), 0.5));
    const t0 = 0,
      t1 = d(p0, p1),
      t2 = t1 + d(p1, p2),
      t3 = t2 + d(p2, p3),
      u = t1 + (t2 - t1) * t;
    const L = (a, b, ta, tb) => [(a[0] * (tb - u) + b[0] * (u - ta)) / (tb - ta), (a[1] * (tb - u) + b[1] * (u - ta)) / (tb - ta)];
    const A1 = L(p0, p1, t0, t1),
      A2 = L(p1, p2, t1, t2),
      A3 = L(p2, p3, t2, t3);
    return L(L(A1, A2, t0, t2), L(A2, A3, t1, t3), t1, t2);
  };
  const DS = 4;
  function build(id) {
    const def = DEF[id],
      raw = G.TRACK_DATA[id],
      P = [];
    for (let i = 0; i < raw.pts.length; i += 2) P.push([raw.pts[i], -raw.pts[i + 1]]);
    const M = P.length;
    // 密采样后等距重采样
    let fine = [];
    for (let i = 0; i < M; i++) {
      const a = P[(i + M - 1) % M],
        b = P[i],
        c = P[(i + 1) % M],
        d = P[(i + 2) % M];
      const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5));
      for (let j = 0; j < n; j++) fine.push(cr(a, b, c, d, j / n));
    }
    const resample = pts => {
      const K = pts.length,
        cum = [0];
      for (let i = 0; i < K; i++) {
        const a = pts[i],
          b = pts[(i + 1) % K];
        cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
      }
      const len = cum[K],
        N = Math.round(len / DS),
        out = [];
      let j = 0;
      for (let i = 0; i < N; i++) {
        const s = (i * len) / N;
        while (cum[j + 1] < s) j++;
        const t = (s - cum[j]) / (cum[j + 1] - cum[j]),
          a = pts[j],
          b = pts[(j + 1) % K];
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
      return { out, len };
    };
    let R = resample(fine),
      pts = R.out;
    for (let it = 0; it < 14; it++) {
      // 平滑掉 1 米取整带来的抖动
      const N = pts.length,
        q = pts.map((p, i) => {
          const a = pts[(i + N - 1) % N],
            b = pts[(i + 1) % N];
          return [(a[0] + b[0] + 2 * p[0]) / 4, (a[1] + b[1] + 2 * p[1]) / 4];
        });
      pts = q;
    }
    R = resample(pts);
    pts = R.out;
    if (id === "silverstone") {
      // 起终点移到 Club 弯之后的汉密尔顿直道
      let best = 0,
        bd = 1e9;
      const tx = -540,
        tz = 1145;
      pts.forEach((p, i) => {
        const d = Math.hypot(p[0] - tx, p[1] - tz);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      pts = pts.slice(best).concat(pts.slice(0, best));
    }
    const N = pts.length,
      len = R.len,
      ds = len / N,
      f = () => new Float32Array(N);
    const T = {
      id,
      name: def.name,
      def,
      N,
      len,
      ds,
      x: f(),
      z: f(),
      y: f(),
      tx: f(),
      tz: f(),
      k: f(),
      hw: f(),
      line: f(),
      rain: f(),
      slope: f(),
      bank: f(),
      wl: f(),
      wr: f(),
      corner: f(),
    };
    const w = i => ((i % N) + N) % N;
    for (let i = 0; i < N; i++) {
      T.x[i] = pts[i][0];
      T.z[i] = pts[i][1];
    }
    for (let i = 0; i < N; i++) {
      const a = w(i - 1),
        b = w(i + 1),
        dx = T.x[b] - T.x[a],
        dz = T.z[b] - T.z[a],
        l = Math.hypot(dx, dz);
      T.tx[i] = dx / l;
      T.tz[i] = dz / l;
    }
    const psi = i => Math.atan2(T.tx[w(i)], -T.tz[w(i)]);
    for (let i = 0; i < N; i++) T.k[i] = G.wrapPi(psi(i + 1) - psi(i - 1)) / (2 * ds);
    const blur = (a, r, n) => {
      for (let q = 0; q < n; q++) {
        const b = a.slice();
        for (let i = 0; i < N; i++) {
          let s = 0;
          for (let j = -r; j <= r; j++) s += b[w(i + j)];
          a[i] = s / (2 * r + 1);
        }
      }
    };
    blur(T.k, 1, 2);
    for (let i = 0; i < N; i++) {
      const s = i / N;
      T.hw[i] = def.width / 2 + 1.0 * G.smooth(0.05, 0, Math.min(s, 1 - s));
      // 高程：周期性余弦插值
      const E = def.elev;
      let j = E.length - 1;
      for (let q = 0; q < E.length; q++) if (E[q][0] <= s) j = q;
      const a = E[j],
        b = E[(j + 1) % E.length],
        b0 = b[0] <= a[0] ? b[0] + 1 : b[0];
      T.y[i] = G.lerp(a[1], b[1], G.smooth(0, 1, (s - a[0]) / (b0 - a[0])));
    }
    blur(T.y, 9, 3);
    for (let i = 0; i < N; i++) T.slope[i] = (T.y[w(i + 1)] - T.y[w(i - 1)]) / (2 * ds);
    // 倾角：路面在弯道略向内倾；亚斯码头 9 号弯按 2021 年改造后的倾斜弯处理
    for (let i = 0; i < N; i++) {
      const s = i / N,
        t9 = id === "yas" ? G.smooth(0.655, 0.665, s) * G.smooth(0.722, 0.71, s) : 0;
      T.bank[i] = G.lerp(G.clamp(T.k[i] * 1.6, -0.035, 0.035), (Math.sign(T.k[i]) || -1) * 0.087, t9);
    }
    // 弯道外侧缓冲区宽度
    const cn = f();
    for (let i = 0; i < N; i++) cn[i] = G.smooth(0.002, 0.014, Math.abs(T.k[i]));
    blur(cn, 7, 3);
    T.corner = cn;
    T.kerbL = new Uint8Array(N);
    T.kerbR = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const k = T.k[i];
      if (Math.abs(k) > 0.0045)
        for (let q = -5; q <= 9; q++) {
          const j = w(i + q);
          if (q < 6) (k > 0 ? T.kerbR : T.kerbL)[j] = 1;
          if (q > 1) (k > 0 ? T.kerbL : T.kerbR)[j] = 1;
        }
    }
    T.gravel = new Uint8Array(N);
    if (id === "interlagos") for (let i = 0; i < N; i++) if (cn[i] > 0.55) T.gravel[i] = 1;
    const sg = f();
    for (let i = 0; i < N; i++) sg[i] = G.clamp(T.k[i] * 90, -1, 1);
    blur(sg, 10, 3);
    const [ra, rb] = def.runoff;
    for (let i = 0; i < N; i++) {
      // 右弯(sg>0)外侧在左边
      T.wl[i] = T.hw[i] + ra + (rb - ra) * G.clamp(sg[i] * 1.3, 0, 1);
      T.wr[i] = T.hw[i] + ra + (rb - ra) * G.clamp(-sg[i] * 1.3, 0, 1);
    }
    // 避免与另一段赛道重叠：按 Voronoi 裁剪
    const clip = (arr, sgn) => {
      for (let i = 0; i < N; i++) {
        let lim = arr[i] + 6;
        const nx = -T.tz[i] * sgn,
          nz = T.tx[i] * sgn;
        for (let d = 6; d < lim; d += 3) {
          const px = T.x[i] + nx * d,
            pz = T.z[i] + nz * d;
          let hit = false;
          for (let j = 0; j < N; j += 2) {
            const di = Math.min(w(i - j), w(j - i));
            if (di * ds < 45) continue;
            const q = Math.hypot(T.x[j] - px, T.z[j] - pz);
            if (q < d + 2.5) {
              hit = true;
              break;
            }
          }
          if (!hit)
            for (let j = -30; j <= 30; j++) {
              const q = w(i + j * 2);
              if (Math.hypot(T.x[q] - px, T.z[q] - pz) < d - 3) {
                hit = true;
                break;
              }
            }
          if (hit) {
            lim = d;
            break;
          }
        }
        arr[i] = Math.max(T.hw[i] + 1.6, Math.min(arr[i], lim - 1.5));
      }
      for (let q = 0; q < 6; q++) {
        const b = arr.slice();
        for (let i = 0; i < N; i++) arr[i] = Math.min(b[i], (b[w(i - 1)] + b[i] * 2 + b[w(i + 1)]) / 4 + 0.02);
      }
    };
    clip(T.wl, -1);
    clip(T.wr, 1);
    // 最小曲率行车线
    const st = 4,
      m = Math.floor(N / st),
      nv = new Float64Array(m),
      X = i => {
        const q = (((i % m) + m) % m) * st;
        return [T.x[q] - T.tz[q] * nv[((i % m) + m) % m], T.z[q] + T.tx[q] * nv[((i % m) + m) % m]];
      };
    for (let it = 0; it < 2600; it++)
      for (let i = 0; i < m; i++) {
        const a = X(i - 2),
          b = X(i - 1),
          c = X(i),
          d = X(i + 1),
          e = X(i + 2),
          q = i * st;
        const gx = a[0] - 4 * b[0] + 6 * c[0] - 4 * d[0] + e[0],
          gz = a[1] - 4 * b[1] + 6 * c[1] - 4 * d[1] + e[1];
        const sx = b[0] - 2 * c[0] + d[0],
          sz = b[1] - 2 * c[1] + d[1]; // 少量缩短路径
        const g = gx * -T.tz[q] + gz * T.tx[q] - 0.03 * (sx * -T.tz[q] + sz * T.tx[q]);
        nv[i] = G.clamp(nv[i] - 0.11 * g, -(T.hw[q] - 1.5), T.hw[q] - 1.5);
      }
    for (let i = 0; i < N; i++) {
      const u = i / st,
        j = Math.floor(u),
        t = u - j;
      T.line[i] = G.lerp(nv[j % m], nv[(j + 1) % m], t);
    }
    blur(T.line, 2, 2);
    // 雨线：避开被磨光的干地行车线，弯中走外侧
    for (let i = 0; i < N; i++) {
      const L = T.hw[i] - 1.7,
        c = G.clamp(-T.k[i] * 160, -1, 1);
      T.rain[i] = G.clamp(T.line[i] + c * 6.2 + (1 - Math.abs(c)) * (T.line[i] > 0 ? -3.6 : 3.6), -L, L);
    }
    blur(T.rain, 8, 3);
    // 行车线自身的曲率，用于算极速
    const lk = off => {
      const o = f(),
        px = f(),
        pz = f();
      for (let i = 0; i < N; i++) {
        px[i] = T.x[i] - T.tz[i] * off[i];
        pz[i] = T.z[i] + T.tx[i] * off[i];
      }
      for (let i = 0; i < N; i++) {
        const a = w(i - 2),
          b = w(i + 2),
          x1 = px[i] - px[a],
          z1 = pz[i] - pz[a],
          x2 = px[b] - px[i],
          z2 = pz[b] - pz[i];
        o[i] = (x1 * z2 - z1 * x2) / ((Math.hypot(x1, z1) * Math.hypot(x2, z2) * (Math.hypot(x1, z1) + Math.hypot(x2, z2))) / 2);
      }
      blur(o, 2, 2);
      return o;
    };
    T.lineK = lk(T.line);
    T.rainK = lk(T.rain);
    T.w = w;
    T.at = (arr, s) => {
      let u = s / ds;
      u -= Math.floor(u / N) * N;
      const i = Math.floor(u) % N,
        t = u - Math.floor(u);
      return arr[i] + (arr[(i + 1) % N] - arr[i]) * t;
    };
    T.pos = (s, n, o) => {
      o = o || {};
      let u = s / ds;
      u -= Math.floor(u / N) * N;
      const i = Math.floor(u) % N,
        j = (i + 1) % N,
        t = u - Math.floor(u);
      let tx = G.lerp(T.tx[i], T.tx[j], t),
        tz = G.lerp(T.tz[i], T.tz[j], t);
      const l = Math.hypot(tx, tz);
      tx /= l;
      tz /= l;
      o.x = G.lerp(T.x[i], T.x[j], t) - tz * n;
      o.z = G.lerp(T.z[i], T.z[j], t) + tx * n;
      o.psi = Math.atan2(tx, -tz);
      o.slope = G.lerp(T.slope[i], T.slope[j], t);
      const b = G.lerp(T.bank[i], T.bank[j], t);
      o.bank = b;
      o.y = G.lerp(T.y[i], T.y[j], t) - b * G.clamp(n, -T.hw[i], T.hw[i]);
      return o;
    };
    /* 投影到中心线；hint 为上次的样本下标 */
    T.locate = (x, z, hint, o) => {
      let bi = hint,
        bd = 1e18;
      const r = hint == null ? N : 14;
      if (hint == null) hint = 0;
      for (let j = -r; j <= r; j++) {
        const i = w(hint + j),
          d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2;
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      const dx = x - T.x[bi],
        dz = z - T.z[bi];
      o = o || {};
      const along = dx * T.tx[bi] + dz * T.tz[bi];
      o.i = bi;
      o.s = (((bi * ds + along) % len) + len) % len;
      const q = T.pos(o.s, 0, T._tmp || (T._tmp = {}));
      o.n = (x - q.x) * Math.cos(q.psi) + (z - q.z) * Math.sin(q.psi);
      o.psi = q.psi;
      return o;
    };
    return T;
  }
  const cache = {};
  G.getTrack = id => cache[id] || (cache[id] = build(id));
  /* 按抓地力参数算每个位置的可达速度与累计时间 */
  G.speedProfile = (T, p, lineK) => {
    const N = T.N,
      v = new Float32Array(N),
      ds = T.ds,
      K = lineK || T.lineK;
    for (let i = 0; i < N; i++) {
      const k = Math.max(1e-5, Math.abs(K[i])),
        d = k - p.mu * p.kd;
      v[i] = Math.min(p.vmax, d <= 0 ? p.vmax : Math.sqrt((p.mu * 9.81) / d));
    }
    for (let r = 0; r < 2; r++) {
      for (let q = N * 2 - 1; q >= 0; q--) {
        const i = q % N,
          j = (i + 1) % N,
          vv = v[j],
          g = p.mu * (9.81 + p.kd * vv * vv),
          lat = vv * vv * Math.abs(K[j]),
          a = Math.sqrt(Math.max(0, g * g - lat * lat)) * p.brake + p.drag * vv * vv + 9.81 * T.slope[j];
        v[i] = Math.min(v[i], Math.sqrt(vv * vv + 2 * Math.max(2, a) * ds));
      }
      for (let q = 0; q < N * 2; q++) {
        const i = q % N,
          j = (i + 1) % N,
          vv = v[i],
          g = p.mu * (9.81 + p.kd * vv * vv),
          lat = vv * vv * Math.abs(K[i]),
          tr = Math.sqrt(Math.max(0, g * g - lat * lat)) * 0.62;
        const a = Math.min(tr, p.power / Math.max(vv, 8)) - p.drag * (p.sm && p.sm[i] ? p.smD : 1) * vv * vv - 9.81 * T.slope[i];
        v[j] = Math.min(v[j], Math.sqrt(Math.max(25, vv * vv + 2 * a * ds)));
      }
    }
    const t = new Float32Array(N + 1);
    for (let i = 0; i < N; i++) t[i + 1] = t[i] + ds / ((v[i] + v[(i + 1) % N]) / 2);
    return { v, t, lap: t[N] };
  };
})();
