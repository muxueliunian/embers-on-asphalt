/* 地标：8 字形赛道的立交桥、蒙扎的旧倾斜赛道、铃鹿的摩天轮、奥斯汀的观景塔、上海跨过主直道的两座翼形楼，还有看台上方的膜顶。全部现场生成几何，没有贴图素材。
   在 scenery.js 种树之前建好，位置登记进 this.obst，树会避开。 */
"use strict";
(() => {
  const P0 = G.World.prototype;
  /* 攒四边形，正反两面都画。a、b、c、d 依次绕一圈，oc 是被挡掉的天空比例 */
  const sheet = () => {
    const p = [],
      n = [],
      u = [],
      oc = [],
      x = [];
    const side = (q, k, dark) => {
      const [a, b, c] = q,
        e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
        l = Math.hypot(...m) || 1,
        o = p.length / 3;
      for (const v of q) {
        p.push(v[0], v[1], v[2]);
        n.push(m[0] / l, m[1] / l, m[2] / l);
        u.push(0, 0);
        oc.push(dark);
      }
      x.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    return {
      quad(a, b, c, d, dark, back) {
        side([a, b, c, d], 0, dark || 0);
        side([d, c, b, a], 0, back == null ? dark || 0 : back);
      },
      mesh(mat) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
        g.setAttribute("oc", new THREE.Float32BufferAttribute(oc, 1));
        g.setIndex(x);
        const m = new THREE.Mesh(g, mat);
        m.castShadow = m.receiveShadow = true;
        return m;
      },
    };
  };

  /* ---------- 立交桥 ---------- */
  const NEAR = 130, // 桥两头这么多米以内，路基两侧是直立的挡墙
    LIP = 0.6, // 挡墙在护墙外多远
    DECK = 1.25; // 桥面到梁底多厚
  /* 桥面路段离交叉点多少米，不在附近时返回 1e9 */
  P0.overAt = function (i) {
    const C = this.T.cross;
    if (!C) return 1e9;
    const d = this.T.w(i - C.over);
    return Math.min(d, this.T.N - d) * this.T.ds;
  };
  /* 桥下的路面有多暗：桥的正下方最暗，往两头变亮 */
  P0.underDark = function (i) {
    const C = this.T.cross;
    if (!C) return 0;
    const d = this.T.w(i - C.under),
      m = Math.min(d, this.T.N - d) * this.T.ds;
    return 0.86 * G.smooth(C.half + 9, C.half - 3, m);
  };
  P0.buildCrossing = function (grp) {
    const T = this.T,
      C = T.cross,
      S = sheet(),
      sO = C.over * T.ds,
      sU = C.under * T.ds,
      low = {},
      a = {},
      b = {};
    /* 某个点在下层赛道的走廊里吗 */
    const inside = (x, z) => {
      T.locate(x, z, C.under, low);
      const W = low.n < 0 ? T.wl : T.wr;
      return Math.abs(low.n) < W[low.i] + 0.35 && Math.abs(T.wrapS(low.s - sU)) < 40;
    };
    const span = [
      [1e9, -1e9],
      [1e9, -1e9],
    ];
    [-1, 1].forEach((sd, k) => {
      const W = sd < 0 ? T.wl : T.wr,
        at = (s, o) => {
          T.pos(s, sd * (T.at(W, s) + LIP), o);
          o.y0 = this.height(o.x, o.z) - 0.8;
          return o;
        };
      for (let d = -NEAR; d < NEAR; d++) {
        at(sO + d, a);
        at(sO + d + 1, b);
        const hole = inside((a.x + b.x) / 2, (a.z + b.z) / 2),
          ya = a.y - 0.3,
          yb = b.y - 0.3;
        if (hole) {
          span[k][0] = Math.min(span[k][0], d);
          span[k][1] = Math.max(span[k][1], d + 1);
        }
        const la = hole ? ya - DECK + 0.3 : Math.min(ya, a.y0),
          lb = hole ? yb - DECK + 0.3 : Math.min(yb, b.y0);
        S.quad([a.x, ya, a.z], [b.x, yb, b.z], [b.x, lb, b.z], [a.x, la, a.z], hole ? 0.1 : 0.25);
      }
    });
    // 梁底，左右两侧的洞口错开，斜着连起来
    const n = 24,
      row = q => {
        const o = [];
        [-1, 1].forEach((sd, k) => {
          const s = sO + G.lerp(span[k][0], span[k][1], q),
            W = sd < 0 ? T.wl : T.wr;
          T.pos(s, sd * (T.at(W, s) + LIP), a);
          o.push([a.x, a.y - DECK, a.z]);
        });
        return o;
      };
    for (let i = 0; i < n; i++) {
      const p = row(i / n),
        q = row((i + 1) / n);
      S.quad(p[0], p[1], q[1], q[0], 0.93);
    }
    // 桥台：沿洞口两边从梁底落到地面
    for (const q of [0, 1]) {
      const p = row(q);
      for (let i = 0; i < 8; i++) {
        const v = t => [G.lerp(p[0][0], p[1][0], t), G.lerp(p[0][1], p[1][1], t), G.lerp(p[0][2], p[1][2], t)],
          e = v(i / 8),
          f = v((i + 1) / 8),
          y = T.y[C.under] - 1.2,
          dark = 0.55 + 0.3 * Math.sin((Math.PI * (i + 0.5)) / 8);
        S.quad(e, f, [f[0], y, f[2]], [e[0], y, e[2]], dark);
      }
    }
    grp.add(S.mesh(this.conc));
    // 梁侧面的赛道名，来车方向都能看到
    const def = T.def,
      c = G.canvas(1024, 96),
      g = c.getContext("2d");
    g.fillStyle = def.boards[0][1];
    g.fillRect(0, 0, 1024, 96);
    g.fillStyle = def.boards[0][2];
    g.font = "800 74px 'Saira Condensed',Inter,'Arial Narrow',Arial,sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(def.boards[0][0] + " CIRCUIT", 512, 52);
    const t = (this.tSign = G.canvasTex(c, { aniso: 8 })),
      sm = this.std({ map: t, roughness: 0.6 }, null, "bdd");
    [-1, 1].forEach((sd, k) => {
      const s = sO + (span[k][0] + span[k][1]) / 2,
        W = sd < 0 ? T.wl : T.wr;
      T.pos(s, sd * (T.at(W, s) + LIP + 0.06), a);
      const pg = new THREE.PlaneGeometry(11, 1.05),
        uv = pg.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setY(i, 1 - uv.getY(i));
      const m = new THREE.Mesh(pg, sm);
      m.position.set(a.x, a.y - 0.72, a.z);
      m.rotation.y = -a.psi + (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
      grp.add(m);
    });
  };

  /* ---------- 旧的倾斜赛道，从现在的赛道上方跨过去 ---------- */
  P0.buildBanking = function (grp, L) {
    const T = this.T,
      S = sheet(),
      o = {},
      s0 = L.at * T.len,
      R = 318;
    T.pos(s0, 0, o);
    const base = o.y + 6.6,
      ph = o.psi + L.turn, // 旧赛道在交叉处的方向
      cx = o.x - R * Math.cos(ph),
      cz = o.z - R * Math.sin(ph);
    /* 截面：离内沿多远、比内沿高多少。越往外越陡 */
    const prof = [
      [0, 0],
      [2.2, 0.35],
      [4.4, 1.25],
      [6.6, 2.75],
      [8.6, 4.55],
      [9.0, 5.35],
    ];
    const ring = q => {
        const e = ph - q / R,
          out = [];
        for (const [d, h] of prof) {
          const r = R - 4.5 + d;
          out.push([cx + r * Math.cos(e), 0, cz + r * Math.sin(e), h]);
        }
        // 两头慢慢沉进地里，藏在树后面
        const y = this.height(out[2][0], out[2][2]),
          f = G.lerp(y - 7, Math.max(y + 0.9, base), G.smooth(L.from, L.from + 70, q) * G.smooth(L.to, L.to - 90, q));
        for (const v of out) v[1] = f + v[3];
        return out;
      },
      step = 5;
    const over = v => {
      for (let i = -14; i <= 14; i++) {
        const j = T.w(Math.round(s0 / T.ds) + i);
        if ((T.x[j] - v[0]) ** 2 + (T.z[j] - v[2]) ** 2 < (Math.max(T.wl[j], T.wr[j]) + 1.2) ** 2) return true;
      }
      return false;
    };
    for (let q = L.from; q < L.to; q += step) {
      const a = ring(q),
        b = ring(q + step),
        dn = (v, h) => [v[0], v[1] - h, v[2]];
      for (let i = 0; i < prof.length - 1; i++) {
        S.quad(a[i], a[i + 1], b[i + 1], b[i], 0.05);
        S.quad(dn(a[i], 0.45), dn(b[i], 0.45), dn(b[i + 1], 0.45), dn(a[i + 1], 0.45), 0.7);
      }
      for (const i of [0, prof.length - 1]) S.quad(a[i], b[i], dn(b[i], 0.45), dn(a[i], 0.45), 0.2);
      this.obst.push([a[2][0], a[2][2], 15]);
      // 混凝土排架：每 5 米一道，从板底落到地面
      const I = [0, 2, 4],
        gy = v => this.height(v[0], v[2]) - 0.6;
      for (const i of I) {
        if (over(a[i])) continue;
        const v = a[i],
          w = [a[i + 1][0] - v[0], a[i + 1][2] - v[2]],
          l = Math.hypot(...w),
          e = 0.35 / l,
          k = [v[0] + w[0] * e * 2, v[1], v[2] + w[1] * e * 2],
          t = [-w[1] * e, w[0] * e],
          y = gy(v),
          c4 = [
            [v[0] + t[0], v[2] + t[1]],
            [k[0] + t[0], k[2] + t[1]],
            [k[0] - t[0], k[2] - t[1]],
            [v[0] - t[0], v[2] - t[1]],
          ];
        for (let j = 0; j < 4; j++) {
          const m = c4[j],
            n = c4[(j + 1) % 4];
          S.quad([m[0], v[1], m[1]], [n[0], v[1], n[1]], [n[0], y, n[1]], [m[0], y, m[1]], 0.3);
        }
      }
    }
    grp.add(S.mesh(this.conc));
  };

  /* ---------- 摩天轮 ---------- */
  P0.buildWheel = function (grp, L) {
    const T = this.T,
      o = {},
      R = L.size,
      H = R + 6,
      N = 28,
      M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      Z = new THREE.Vector3(0, 0, 1),
      bars = [],
      add = (x0, y0, z0, x1, y1, z1, w) => {
        const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0),
          l = d.length();
        Q.setFromUnitVectors(Z, d.multiplyScalar(1 / l));
        bars.push(
          new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Q, new THREE.Vector3(w, w, l)),
        );
      },
      g = new THREE.Group();
    T.pos(L.at, L.side * (T.at(L.side < 0 ? T.wl : T.wr, L.at) + L.dist), o);
    g.position.set(o.x, this.height(o.x, o.z) - 0.5, o.z);
    g.rotation.y = L.yaw - o.psi; // 轮面朝着开过来的车
    this.obst.push([o.x, o.z, R + 8]);
    const at = (i, r) => {
      const a = (i / N) * Math.PI * 2;
      return [Math.cos(a) * r, H + Math.sin(a) * r];
    };
    for (let i = 0; i < N; i++) {
      const [x0, y0] = at(i, R),
        [x1, y1] = at(i + 1, R),
        [x2, y2] = at(i, R * 0.9),
        [x3, y3] = at(i + 1, R * 0.9);
      for (const z of [-1.3, 1.3]) {
        add(x0, y0, z, x1, y1, z, 0.34);
        add(x2, y2, z, x3, y3, z, 0.22);
        add(x0, y0, z, x3, y3, z, 0.14);
        add(0, H, z * 0.8, x0, y0, z, 0.12);
      }
      add(x0, y0, -1.3, x0, y0, 1.3, 0.16);
    }
    for (const z of [-3.6, 3.6]) for (const x of [-R * 0.42, R * 0.42]) add(x, 0, z * 1.5, 0, H, z * 0.55, 0.85);
    add(0, H, -2.4, 0, H, 2.4, 1.5);
    const bx = new THREE.BoxGeometry(1, 1, 1),
      white = this.std({ color: 0xd9dde0, roughness: 0.5, metalness: 0.1 }, null, "std"),
      im = new THREE.InstancedMesh(bx, white, bars.length);
    bars.forEach((m, i) => im.setMatrixAt(i, m));
    const cab = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.15, 0.95, 2.1, 10), this.std({ roughness: 0.45 }, null, "std"), N),
      col = [0xc23a35, 0xe0b02c, 0x2f72b8, 0x3a9160, 0xd9dde0, 0xd4702a, 0x7a55a8].map(c => new THREE.Color(c).convertSRGBToLinear());
    for (let i = 0; i < N; i++) {
      const [x, y] = at(i, R);
      cab.setMatrixAt(i, M.makeTranslation(x, y - 1.7, 0));
      cab.setColorAt(i, col[i % col.length]);
    }
    for (const m of [im, cab]) {
      m.frustumCulled = false;
      g.add(m);
    }
    grp.add(g);
  };

  /* ---------- 观景塔 ---------- */
  /* 白色塔身，顶上是平台，一排红色钢管从塔顶垂下来，在地面附近张开，成为舞台的顶棚 */
  P0.buildTower = function (grp, L) {
    const T = this.T,
      o = {},
      H = L.height,
      F = H * 0.9, // 平台的高度
      Z = new THREE.Vector3(0, 0, 1),
      Q = new THREE.Quaternion(),
      white = [],
      red = [],
      g = new THREE.Group();
    const add = (to, a, b, w) => {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        l = d.length();
      Q.setFromUnitVectors(Z, d.multiplyScalar(1 / l));
      to.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
          Q,
          new THREE.Vector3(w, w, l),
        ),
      );
    };
    const at = L.at * T.len;
    T.pos(at, L.side * (T.at(L.side < 0 ? T.wl : T.wr, at) + L.dist), o);
    g.position.set(o.x, this.height(o.x, o.z) - 0.4, o.z);
    g.rotation.y = -o.psi + (L.side * Math.PI) / 2; // 舞台朝着赛道
    this.obst.push([o.x, o.z, 46]);
    // 塔身：四根柱子，每层一圈横梁和斜撑
    const R = 3.2,
      C = [
        [-R, -R],
        [R, -R],
        [R, R],
        [-R, R],
      ],
      N = 14;
    for (let j = 0; j < 4; j++) {
      const a = C[j],
        b = C[(j + 1) % 4];
      add(white, [a[0], 0, a[1]], [a[0], F + 6, a[1]], 0.5);
      for (let i = 0; i < N; i++) {
        const y0 = (i / N) * F,
          y1 = ((i + 1) / N) * F,
          k = (i + j) & 1;
        add(white, [a[0], y1, a[1]], [b[0], y1, b[1]], 0.26);
        add(white, [a[0], k ? y0 : y1, a[1]], [b[0], k ? y1 : y0, b[1]], 0.18);
      }
    }
    // 红色钢管：先贴着塔身下来，再往外张开成顶棚
    const M = 18;
    for (let i = 0; i < M; i++) {
      const q = (i / (M - 1)) * 2 - 1,
        P = [
          [q * 5.2, H, 4.6],
          [q * 5.4, H * 0.55, 5],
          [q * 6.4, H * 0.3, 6],
          [q * 9, H * 0.19, 9.5],
          [q * 14, H * 0.135, 17],
          [q * 19, H * 0.115, 28],
          [q * 23, H * 0.118, 40],
        ];
      for (let k = 0; k < P.length - 1; k++) add(red, P[k], P[k + 1], 0.42);
    }
    for (const [y, z, x] of [
      [0.135, 17, 14],
      [0.115, 28, 19],
      [0.118, 40, 23],
    ])
      add(red, [-x, H * y - 0.4, z], [x, H * y - 0.4, z], 0.34);
    for (const x of [-17, 17]) add(white, [x, 0, 29], [x, H * 0.113, 29], 0.6);
    const bx = new THREE.BoxGeometry(1, 1, 1);
    for (const [list, color] of [
      [white, 0xe4e6e6],
      [red, 0xa3161d],
    ]) {
      const m = new THREE.InstancedMesh(bx, this.std({ color, roughness: 0.45, metalness: 0.1 }, null, "std"), list.length);
      list.forEach((q, i) => m.setMatrixAt(i, q));
      m.frustumCulled = false;
      g.add(m);
    }
    const slab = (w, h, d, y, z, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.std({ color, roughness: 0.5 }, null, "std"));
      m.position.set(0, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    slab(12.5, 0.6, 9.5, F, 0.4, 0xd8dbdc);
    slab(12.2, 1.2, 9.2, F + 0.9, 0.4, 0x54707c); // 平台一圈玻璃
    slab(36, 1.4, 14, 0.7, 24, 0x3a3d40); // 舞台
    grp.add(g);
  };

  /* ---------- 跨过赛道的翼形楼 ---------- */
  /* at 是几座楼各在哪里，height 楼底离路面多高，half 楼的一半有多长。一头架在看台外的红色圆楼梯塔上，一头架在维修区后面的玻璃塔上 */
  P0.buildWings = function (grp, L) {
    const T = this.T,
      o = {},
      std = (color, rough, metal) =>
        this.std({ color: new THREE.Color(color).convertSRGBToLinear(), roughness: rough, metalness: metal }, null, "std"),
      shell = std(0xdfe3e5, 0.35, 0.3),
      glass = std(0x3d5866, 0.3, 0.1),
      red = std(0xa8262a, 0.6, 0),
      ball = new THREE.SphereGeometry(1, 40, 14),
      tube = new THREE.CylinderGeometry(1, 1, 1, 22);
    for (const at of L.at) {
      T.pos(at, 0, o);
      const g = new THREE.Group(),
        add = (geo, mat, x, y, z, a, b, c) => {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x, y, z);
          m.scale.set(a, b, c);
          m.castShadow = m.receiveShadow = true;
          g.add(m);
        };
      g.position.set(o.x, o.y, o.z);
      g.rotation.y = -o.psi; // x 横过赛道，右边为正
      const H = L.height,
        W = L.half,
        x0 = 8; // 看台一侧近，维修区一侧远，中点往右偏一点
      add(ball, shell, x0, H + 4.2, 0, W, 4.4, 13);
      add(ball, glass, x0, H + 5, 0, W * 0.97, 2.1, 13.5);
      add(ball, shell, x0, H + 8.1, 0, W * 0.82, 1.7, 11);
      for (const [x, mat, r] of [
        [x0 - W * 0.8, red, 4.6],
        [x0 + W * 0.8, glass, 5.2],
      ]) {
        const y0 = this.height(o.x + Math.cos(o.psi) * x, o.z + Math.sin(o.psi) * x) - o.y - 0.5;
        add(tube, mat, x, (y0 + H + 3) / 2, 0, r, H + 3 - y0, r);
        this.obst.push([o.x + Math.cos(o.psi) * x, o.z + Math.sin(o.psi) * x, 16]);
      }
      grp.add(g);
    }
  };

  /* ---------- 看台上方的膜顶 ---------- */
  /* 赛道数据里 canopies 的每一项是一排圆顶：at、len、side 和看台的写法一样，off 离护墙多远，step 间隔，r 半径，h 边沿多高，
     rise 中间比边沿高多少，负数就是中间凹下去的盘子。和赛道的其他路段太近的不放 */
  P0.buildCanopies = function (grp, list) {
    const T = this.T,
      o = {},
      M = new THREE.Matrix4(),
      pole = this.std({ color: 0xc9cdd0, roughness: 0.5, metalness: 0.3 }, null, "std");
    for (const c of list) {
      const P = [],
        a = Math.abs(c.at) < 1 ? c.at * T.len : c.at;
      for (let s = a; s <= a + c.len - c.step * 0.5; s += c.step) {
        T.pos(s, c.side * (T.at(c.side < 0 ? T.wl : T.wr, s) + c.off), o);
        if (this.clear(o.x, o.z, 17)) P.push([o.x, o.y, o.z]);
      }
      if (!P.length) continue;
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const q = i / 6;
        pts.push(new THREE.Vector2(Math.max(0.02, q * c.r), c.h + c.rise * (1 - q) ** 1.6));
      }
      const cloth = this.std({ color: c.color, roughness: 0.75, side: THREE.DoubleSide }, null, "std"),
        top = new THREE.InstancedMesh(new THREE.LatheGeometry(pts, 20), cloth, P.length),
        leg = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.32, 1, 8), pole, P.length),
        tall = c.h + c.rise;
      P.forEach((p, i) => {
        top.setMatrixAt(i, M.makeTranslation(p[0], p[1], p[2]));
        leg.setMatrixAt(i, M.makeScale(1, tall + 1, 1).setPosition(p[0], p[1] + (tall - 1) / 2, p[2]));
      });
      for (const m of [top, leg]) {
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        grp.add(m);
      }
    }
  };

  /* ---------- 网格球 ---------- */
  /* 钢管搭的球形网架，像蒙特利尔的生物圈。at、side、dist 和摩天轮一样，size 是半径 */
  P0.buildDome = function (grp, L) {
    const T = this.T,
      o = {},
      R = L.size,
      Z = new THREE.Vector3(0, 0, 1),
      Q = new THREE.Quaternion();
    T.pos(L.at, L.side * (T.at(L.side < 0 ? T.wl : T.wr, L.at) + L.dist), o);
    this.obst.push([o.x, o.z, R + 6]);
    const g = new THREE.Group(),
      E = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(R, 7), 0).attributes.position,
      bars = [];
    g.position.set(o.x, this.height(o.x, o.z) + R * 0.62, o.z);
    for (let i = 0; i < E.count; i += 2) {
      const a = new THREE.Vector3().fromBufferAttribute(E, i),
        d = new THREE.Vector3().fromBufferAttribute(E, i + 1),
        c = a.clone().add(d).multiplyScalar(0.5);
      if (c.y < -R * 0.66) continue;
      d.sub(a);
      const l = d.length();
      Q.setFromUnitVectors(Z, d.multiplyScalar(1 / l));
      bars.push(new THREE.Matrix4().compose(c, Q, new THREE.Vector3(0.42, 0.42, l)));
    }
    const im = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      this.std({ color: 0xaab2b6, roughness: 0.5, metalness: 0.5 }, null, "std"),
      bars.length,
    );
    bars.forEach((m, i) => im.setMatrixAt(i, m));
    im.frustumCulled = false;
    g.add(im);
    grp.add(g);
  };

  /* ---------- 湖和水道 ---------- */
  /* 每一圈顶点一片水面，高度 lakeY 和水底的地形在 world.js 里算好 */
  P0.buildWater = function (grp, list) {
    const m = this.std(
      { color: 0x16323a, roughness: 0.1, metalness: 0 },
      s => {
        s.vertexShader = s.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec2 vWa;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWa=position.xz;");
        s.fragmentShader = s.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform sampler2D tMac;uniform float uTime;varying vec2 vWa;")
          .replace(
            "#include <normal_fragment_maps>",
            "vec3 w1=texture2D(tMac,vWa/9.+uTime*.012).rgb,w2=texture2D(tMac,vWa/23.-uTime*.008).rgb;" +
              "normal=normalize(normal+(viewMatrix*vec4((w1.r+w2.g-1.)*.16,0.,(w1.b+w2.r-1.)*.16,0.)).xyz);",
          );
      },
      "water",
    );
    list.forEach((P, i) => {
      const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(p[0], -p[1]))));
      g.rotateX(-Math.PI / 2);
      g.translate(0, this.lakeY[i], 0);
      const w = new THREE.Mesh(g, m);
      w.receiveShadow = true;
      grp.add(w);
    });
  };
})();
