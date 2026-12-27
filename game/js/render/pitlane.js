/* 维修区的画面：通道路面、标线、停车位、技工、信号灯。路线和车位来自 pits.js，没有维修区的关卡不会用到。 */
"use strict";
(() => {
  const P0 = G.World.prototype,
    VC = "#include <common>",
    BV = "#include <begin_vertex>",
    CF = "#include <color_fragment>",
    RF = "#include <roughnessmap_fragment>";
  const TEAMS = [0xb01f1c, 0xe07a1c, 0xb4babd, 0x16295e, 0xe8e9ea, 0x1d5a4a, 0x1c3f8f, 0x9aa0a4, 0x2f66b8, 0xe4e4e0, 0x34373b];
  /* 合并带顶点色的几何。L: [几何, 颜色, 亮度倍数] */
  const mergeC = L => {
    let nv = 0,
      ni = 0;
    for (const [g] of L) {
      nv += g.attributes.position.count;
      ni += g.index.count;
    }
    const p = new Float32Array(nv * 3),
      n = new Float32Array(nv * 3),
      c = new Float32Array(nv * 3),
      x = new Uint32Array(ni),
      q = new THREE.Color();
    let a = 0,
      b = 0;
    for (const [g, col, mul] of L) {
      p.set(g.attributes.position.array, a * 3);
      n.set(g.attributes.normal.array, a * 3);
      q.set(col)
        .convertSRGBToLinear()
        .multiplyScalar(mul || 1);
      const m = g.attributes.position.count;
      for (let i = 0; i < m; i++) c.set([q.r, q.g, q.b], (a + i) * 3);
      const I = g.index.array;
      for (let i = 0; i < I.length; i++) x[b + i] = I[i] + a;
      a += m;
      b += I.length;
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.setIndex(new THREE.BufferAttribute(x, 1));
    return g;
  };
  /* 一段肢体：从 a 到 b 的圆柱 */
  const limb = (a, b, r0, r1, n) => {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A),
      l = d.length(),
      g = new THREE.CylinderGeometry(r1, r0, l, n || 7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return g;
  };
  const ball = (c, r, sy) => {
    const g = new THREE.SphereGeometry(r, 9, 7);
    if (sy) g.scale(1, sy, 1);
    g.translate(...c);
    return g;
  };
  /* 技工：防火服、头盔和护目镜。面向 -z。kneel 跪在车轮边用风炮，stand 站着抱轮胎，jack 弯腰压千斤顶。白色部分会乘上车队颜色 */
  const crew = kind => {
    const W = 0xffffff,
      D = 0x1b1d20,
      K = 0x0c0d0f,
      L = [],
      add = (g, c, k) => L.push([g, c, k]);
    if (kind === "kneel") {
      add(limb([-0.13, 0.47, 0.05], [-0.16, 0.5, -0.32], 0.085, 0.075), W);
      add(limb([-0.16, 0.5, -0.32], [-0.16, 0.08, -0.3], 0.07, 0.055), W);
      add(limb([0.13, 0.45, 0.05], [0.17, 0.08, -0.02], 0.085, 0.07), W);
      add(limb([0.17, 0.08, -0.02], [0.17, 0.07, 0.38], 0.065, 0.05), W);
      add(new THREE.BoxGeometry(0.1, 0.09, 0.26).translate(-0.16, 0.045, -0.35), K);
      add(new THREE.BoxGeometry(0.1, 0.1, 0.22).translate(0.17, 0.06, 0.42), K);
      add(limb([0, 0.44, 0.06], [0, 0.92, -0.12], 0.155, 0.175, 9), W);
      add(limb([-0.2, 0.88, -0.12], [-0.22, 0.66, -0.36], 0.062, 0.052), W);
      add(limb([-0.22, 0.66, -0.36], [-0.05, 0.58, -0.58], 0.05, 0.042), W);
      add(limb([0.2, 0.88, -0.12], [0.24, 0.64, -0.32], 0.062, 0.052), W);
      add(limb([0.24, 0.64, -0.32], [0.06, 0.5, -0.54], 0.05, 0.042), W);
      add(ball([-0.05, 0.58, -0.6], 0.048), K);
      add(ball([0.06, 0.5, -0.56], 0.048), K);
      add(limb([0, 0.54, -0.42], [0, 0.54, -0.84], 0.055, 0.04, 9), D);
      add(limb([0, 0.54, -0.52], [0.02, 0.36, -0.5], 0.026, 0.03), D);
      add(limb([0, 0.54, -0.42], [0.1, 0.3, 0.3], 0.012, 0.012, 5), K);
      add(ball([0, 1.09, -0.2], 0.145, 1.08), W, 3.2);
      add(new THREE.BoxGeometry(0.21, 0.075, 0.09).translate(0, 1.1, -0.305), K);
    } else if (kind === "stand") {
      for (const s of [-1, 1]) {
        add(limb([s * 0.11, 0.86, 0], [s * 0.15, 0.46, -0.06], 0.09, 0.075), W);
        add(limb([s * 0.15, 0.46, -0.06], [s * 0.16, 0.08, 0.04], 0.07, 0.052), W);
        add(new THREE.BoxGeometry(0.11, 0.09, 0.28).translate(s * 0.16, 0.045, -0.02), K);
        add(limb([s * 0.21, 1.38, -0.02], [s * 0.3, 1.1, -0.12], 0.062, 0.052), W);
        add(limb([s * 0.3, 1.1, -0.12], [s * 0.22, 0.92, -0.36], 0.05, 0.042), W);
        add(ball([s * 0.21, 0.91, -0.39], 0.05), K);
      }
      add(limb([0, 0.84, 0.02], [0, 1.42, -0.03], 0.15, 0.18, 9), W);
      add(limb([0, 1.16, 0.0], [0, 1.24, -0.01], 0.176, 0.18, 9), W, 3.2);
      add(ball([0, 1.62, -0.05], 0.145, 1.08), W, 3.2);
      add(new THREE.BoxGeometry(0.21, 0.075, 0.09).translate(0, 1.63, -0.155), K);
    } else {
      for (const s of [-1, 1]) {
        add(limb([s * 0.11, 0.84, 0.3], [s * 0.16, 0.46, 0.12], 0.09, 0.075), W);
        add(limb([s * 0.16, 0.46, 0.12], [s * 0.18, 0.08, 0.26 + s * 0.14], 0.07, 0.052), W);
        add(new THREE.BoxGeometry(0.11, 0.09, 0.28).translate(s * 0.18, 0.045, 0.2 + s * 0.14), K);
        add(limb([s * 0.19, 1.2, -0.16], [s * 0.2, 0.92, -0.34], 0.062, 0.05), W);
        add(limb([s * 0.2, 0.92, -0.34], [s * 0.13, 0.74, -0.52], 0.05, 0.042), W);
        add(ball([s * 0.13, 0.73, -0.54], 0.05), K);
      }
      add(limb([0, 0.84, 0.32], [0, 1.24, -0.14], 0.15, 0.175, 9), W);
      add(ball([0, 1.38, -0.28], 0.145, 1.05), W, 3.2);
      add(new THREE.BoxGeometry(0.21, 0.075, 0.09).translate(0, 1.37, -0.385), K);
      add(limb([-0.17, 0.73, -0.54], [0.17, 0.73, -0.54], 0.018, 0.018, 6), D);
      add(limb([0, 0.73, -0.54], [0, 0.14, -1.05], 0.024, 0.024, 6), D);
      add(new THREE.BoxGeometry(0.34, 0.07, 0.62).translate(0, 0.09, -1.28), D);
      for (const s of [-1, 1])
        add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10).rotateZ(Math.PI / 2).translate(s * 0.19, 0.07, -1.1), K);
    }
    return mergeC(L);
  };

  /* 树和草避开通道 */
  P0.pitObst = function () {
    const T = this.T,
      P = this.pit,
      o = {};
    for (let z = P.in; z <= P.out; z += 8) {
      T.pos(z, P.n(z) + (z > P.a && z < P.b ? 5 : 0), o);
      this.obst.push([o.x, o.z, z > P.a && z < P.b ? 15 : 9]);
    }
  };

  /* 维修区楼下的地面和人少看到多少天空：z 沿赛道，w 是到赛道中线的距离 */
  P0.pitOc = function (z, w, y, ny, nz) {
    let k = 0;
    for (const [a, b] of this.pitR || []) k = Math.max(k, G.smooth(-5, 5, Math.min(z - a, b - z)));
    const d = 15 - (w - this.T.at(this.T.wr, z)); // 到楼面的距离
    if (!k || d < 0.1 || d > 40) return 0;
    return k * (1 - this.pitVis(y || 0.03, d, 0, ny == null ? 1 : ny, nz || 0));
  };
  P0.buildPitLane = function () {
    const T = this.T,
      P = this.pit,
      E = this.E,
      X = this.X,
      night = !!E.night,
      hi = this.q.hi,
      o = {},
      grp = (this.pitG = new THREE.Group());
    // ---- 路面：和赛道共用沥青材质，横坐标以快车道中线为零 ----
    {
      const st = 3,
        n = Math.round((P.out - P.in) / st),
        K = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1],
        m = K.length + 2,
        p = [],
        uv = [],
        ix = [],
        oc = [],
        A = { aLine: [], aHw: [], aCor: [], aGuide: [], aV: [], aB: [], aTx: [], aTz: [] };
      for (let j = 0; j <= n; j++) {
        const z = P.in + j * st,
          i = T.w(Math.round(z / T.ds));
        let [l, r] = P.edge(z);
        l = Math.max(l, T.at(T.hw, z) + 0.24);
        r = Math.max(r, l + 0.05);
        const c = P.n(z),
          W = [l - 0.5, ...K.map(k => l + (r - l) * k), r + 0.5];
        W.forEach((w, k) => {
          T.pos(z, w, o);
          const sh = k === 0 || k === m - 1;
          if (k === 0 && l < T.at(T.hw, z) + 0.3) {
            T.pos(z, l, o);
          }
          p.push(o.x, o.y + (sh && !(k === 0 && l < T.at(T.hw, z) + 0.3) ? -0.26 : 0.004), o.z);
          uv.push(w - c, z + 4000);
          A.aLine.push(0);
          A.aHw.push(P.half + 0.02);
          A.aCor.push(0.25);
          A.aGuide.push(99);
          A.aV.push(90);
          A.aB.push(z > P.a - 90 && z < P.a ? 0.5 : 0);
          A.aTx.push(T.tx[i]);
          A.aTz.push(T.tz[i]);
          oc.push(this.pitOc(z, w));
          if (j < n && k < m - 1) {
            const e = j * m + k;
            ix.push(e, e + 1, e + m, e + 1, e + m + 1, e + m);
          }
        });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      for (const k in A) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], 1));
      g.setAttribute("oc", new THREE.Float32BufferAttribute(oc, 1));
      g.setIndex(ix);
      g.computeVertexNormals();
      const q = new THREE.Mesh(g, this.roadMat);
      q.receiveShadow = true;
      grp.add(q);
    }
    // ---- 标线：全部合并成一个网格 ----
    {
      const L = [],
        quad = (z0, z1, n0, n1, c) => {
          const d = Math.max(1, Math.ceil(Math.abs(z1 - z0) / 6)),
            p = [],
            ix = [];
          for (let j = 0; j <= d; j++) {
            const z = z0 + ((z1 - z0) * j) / d;
            for (const w of [n0, n1]) {
              T.pos(z, typeof w === "function" ? w(z) : w, o);
              p.push(o.x, o.y + 0.019, o.z);
            }
            if (j < d) {
              const e = j * 2;
              ix.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
            }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
          g.setIndex(ix);
          g.computeVertexNormals();
          L.push([g, c]);
        },
        W = 0xd9d7cf,
        x1 = P.wall + 14.0;
      quad(P.a, P.b, P.nf + 2.0, P.nf + 2.14, W);
      for (const z of [P.a, P.b]) quad(z - 0.3, z + 0.3, z => T.at(T.wr, z) + 0.7, x1, 0xd23a2c);
      quad(P.a + 8, P.b - 8, x1 - 0.7, x1 - 0.55, W);
      for (let i = 0; i < 11; i++) {
        const b = P.box(i),
          n = P.nb,
          c = TEAMS[i];
        quad(b + 3.02, b + 3.16, n - 1.15, n + 1.15, W);
        for (const s of [-1, 1]) {
          quad(b + 0.5, b + 3.1, n + s * 1.12, n + s * 1.22, W);
          quad(b + 1.35, b + 2.05, n + s * 1.4 - 0.25, n + s * 1.4 + 0.25, c);
        }
        quad(b - 7.2, b + 6.2, x1 - 2.3, x1 - 2.0, c);
        quad(b - 9.8, b - 9.68, P.nf + 2.14, x1 - 0.7, 0x8f8f89);
      }
      const m = this.std(
        {
          vertexColors: true,
          roughness: 0.6,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -4,
          side: THREE.DoubleSide,
        },
        s => {
          s.uniforms.tAN = { value: X.aspN };
          s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec3 vW;").replace(BV, BV + "\nvW=position;");
          s.fragmentShader = s.fragmentShader
            .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tAN,tMac;uniform float uWet;varying vec3 vW;")
            .replace(
              CF,
              CF +
                "\nfloat ph=texture2D(tAN,vW.xz/2.4).b,pm=texture2D(tMac,vW.xz/5.).g;if(sst(.08,.42,ph+pm*.45)<.5)discard;diffuseColor.rgb*=.70*mix(1.,.5,uWet);",
            )
            .replace(RF, "float roughnessFactor=mix(.65,.14,uWet);");
        },
        "pitpaint",
      );
      const q = new THREE.Mesh(mergeC(L), m);
      q.receiveShadow = true;
      grp.add(q);
    }
    // ---- 进出口外侧的护栏、限速牌 ----
    {
      const wall = (z0, z1) => {
        const p = [],
          uv = [],
          ix = [];
        const d = Math.round((z1 - z0) / 4),
          S = [
            [0.0, -0.2],
            [0.0, 0.95],
            [0.28, 0.95],
            [0.28, -0.2],
          ];
        for (let j = 0; j <= d; j++) {
          const z = z0 + ((z1 - z0) * j) / d,
            r = Math.max(P.edge(z)[1], P.n(z) + P.half) + 0.9;
          for (const [a, y] of S) {
            T.pos(z, r + a, o);
            p.push(o.x, o.y + y, o.z);
            uv.push(a, z);
          }
          if (j < d)
            for (let k = 0; k < 3; k++) {
              const e = j * 4 + k;
              ix.push(e, e + 1, e + 4, e + 1, e + 5, e + 4);
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(ix);
        const h = g.toNonIndexed();
        g.dispose();
        h.computeVertexNormals();
        const q = new THREE.Mesh(h, this.conc);
        q.castShadow = q.receiveShadow = true;
        grp.add(q);
      };
      // 护墙朝维修区的一面是素混凝土，场边横幅只朝赛道
      {
        const p = [],
          ix = [],
          z0 = Math.ceil(P.cut[0][1]) + 1,
          z1 = Math.floor(P.cut[P.cut.length - 1][0]) - 1,
          d = Math.round((z1 - z0) / 4);
        for (let j = 0; j <= d; j++) {
          const z = z0 + ((z1 - z0) * j) / d;
          for (const y of [-0.2, 0.98]) {
            T.pos(z, T.at(T.wr, z) + 0.262, o);
            p.push(o.x, o.y + y, o.z);
          }
          if (j < d) {
            const e = j * 2;
            ix.push(e, e + 2, e + 1, e + 1, e + 2, e + 3);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
        g.setIndex(ix);
        g.computeVertexNormals();
        const q = new THREE.Mesh(g, this.conc);
        q.receiveShadow = true;
        grp.add(q);
      }
      // 夜里车库门口有一排顶灯
      if (night) {
        const L = [];
        for (let z = P.a + 6; z < P.b - 6; z += 12) {
          T.pos(z, P.wall + 13.2, o);
          const g = new THREE.BoxGeometry(0.16, 0.1, 9);
          g.rotateY(-o.psi);
          g.translate(o.x, o.y + 4.15, o.z);
          L.push([g, 0xffffff]);
        }
        const q = new THREE.Mesh(mergeC(L), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13.2, 11.6), toneMapped: false }));
        grp.add(q);
      }
      const c0 = P.cut[0],
        c1 = P.cut[P.cut.length - 1];
      wall(c0[0] + 2, P.a - 14);
      wall(P.b + 16, c1[1] - 2);
      const sign = (txt, sub, z, n, col) => {
        const c = G.canvas(256, 256),
          g = c.getContext("2d");
        g.fillStyle = col;
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = "#f4f3ee";
        g.beginPath();
        g.arc(128, 128, 112, 0, 7);
        g.fill();
        g.lineWidth = 20;
        g.strokeStyle = sub ? "#8b9094" : "#c62d22";
        g.stroke();
        g.fillStyle = "#141619";
        g.font = "800 126px 'Saira Condensed',Inter,'Arial Narrow',Arial,sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(txt, 128, 138);
        if (sub) {
          g.lineWidth = 16;
          g.strokeStyle = "#8b9094";
          g.beginPath();
          g.moveTo(52, 204);
          g.lineTo(204, 52);
          g.stroke();
        }
        const t = G.canvasTex(c, { aniso: 8 });
        (this.pitT = this.pitT || []).push(t);
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(1.1, 1.1),
          this.std(
            {
              map: t,
              roughness: 0.6,
              side: THREE.DoubleSide,
              emissive: night ? 0xffffff : 0,
              emissiveMap: night ? t : null,
              emissiveIntensity: night ? 0.5 : 0,
            },
            null,
            "bld" + (night ? 1 : 0),
          ),
        );
        {
          const u = m.geometry.attributes.uv;
          for (let i = 0; i < 4; i++) u.setY(i, 1 - u.getY(i));
        }
        T.pos(z, n, o);
        m.position.set(o.x, o.y + 2.2, o.z);
        m.rotation.y = -o.psi;
        grp.add(m);
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.3, 0.07), this.metal);
        p.position.set(o.x + Math.sin(o.psi) * 0.06, o.y + 1.1, o.z - Math.cos(o.psi) * 0.06);
        grp.add(p);
      };
      sign("80", 0, P.a - 1, P.edge(P.a - 1)[1] + 0.5, "#e9e9e4");
      sign("80", 1, P.b + 1, P.edge(P.b + 1)[1] + 0.5, "#e9e9e4");
    }
    // ---- 技工 ----
    const cm = (this.crewM = this.std(
      { vertexColors: true, roughness: 0.72 },
      s => {
        s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec3 vW;").replace(BV, BV + "\nvW=position;");
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tMac;uniform float uWet;varying vec3 vW;")
          .replace(CF, CF + "\nvec3 m=texture2D(tMac,vW.xy*1.7+vW.z*.6).rgb;diffuseColor.rgb*=(.62+.55*m.g)*mix(1.,.72,uWet);")
          .replace(RF, "float roughnessFactor=mix(.72,.42,uWet);");
      },
      "crew",
    ));
    const M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      Y = new THREE.Vector3(0, 1, 0),
      S = new THREE.Vector3(1, 1, 1),
      V = new THREE.Vector3(),
      C = new THREE.Color();
    this.crewG = { kneel: crew("kneel"), stand: crew("stand"), jack: crew("jack") };
    // 别的车队：站在车库门口等着
    {
      const R = G.rng(77),
        A = [];
      for (let i = 0; i < 11; i++) {
        if (i === 3) continue;
        const b = P.box(i),
          k = hi ? 7 : 4;
        for (let j = 0; j < k; j++) A.push([b + (j - (k - 1) / 2) * 1.15 + R() * 0.5, P.wall + 12.6 + R() * 0.9, R() * 0.9 - 0.45, i]);
      }
      const im = new THREE.InstancedMesh(this.crewG.stand, cm, A.length);
      A.forEach(([z, n, a, i], j) => {
        T.pos(z, n, o);
        Q.setFromAxisAngle(Y, -o.psi + Math.PI / 2 + a);
        const h = 0.95 + ((j * 7) % 5) * 0.02;
        M.compose(V.set(o.x, o.y, o.z), Q, S.set(1, h, 1));
        im.setMatrixAt(j, M);
        im.setColorAt(
          j,
          C.set(TEAMS[i])
            .convertSRGBToLinear()
            .multiplyScalar(night ? 0.9 : 0.95 * (1 - this.pitOc(z, n, 1.2, 0.5, 0.87))),
        );
      });
      S.set(1, 1, 1);
      im.frustumCulled = false;
      im.castShadow = hi;
      grp.add(im);
      this.crewFar = im;
    }
    // 自己的车位：坐标系和车身一致（x 右，-z 前方），原点在停车点
    const g = (this.box = new THREE.Group());
    {
      const b = P.box(3);
      T.pos(b, P.nb, o);
      g.position.set(o.x, o.y, o.z);
      g.rotation.set(Math.atan(o.slope), -o.psi, 0, "YXZ");
    }
    const fw = G.DIM(this.level.year),
      put = (im, i, x, z, yaw) => {
        Q.setFromAxisAngle(Y, yaw);
        M.compose(V.set(x, 0, z), Q, S);
        im.setMatrixAt(i, M);
      },
      IM = (k, n) => {
        const im = new THREE.InstancedMesh(this.crewG[k], cm, n);
        C.set(TEAMS[3]).convertSRGBToLinear();
        C.multiplyScalar(1.7);
        for (let i = 0; i < n; i++) im.setColorAt(i, C);
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        g.add(im);
        return im;
      };
    const kn = IM("kneel", 4),
      sd = IM("stand", 8),
      jk = (this.jackMen = IM("jack", 2));
    let a = 0,
      b = 0;
    const wx = fw.fx + fw.fw / 2;
    for (const s of [-1, 1])
      for (const z of [-1.72, fw.rz || 1.68]) {
        put(kn, a++, s * (wx + 0.98), z, (s * Math.PI) / 2);
        put(sd, b++, s * (wx + 1.1), z - 0.95, s * (Math.PI / 2 + 0.25));
        put(sd, b++, s * (wx + 1.1), z + 0.95, s * (Math.PI / 2 - 0.25));
      }
    this.putJack = (f, r) => {
      put(jk, 0, f, -4.35 + Math.abs(f) * 0.3, Math.PI);
      put(jk, 1, r, 3.95, 0);
      jk.instanceMatrix.needsUpdate = true;
    };
    this.putJack(0, 0);
    // 信号灯：前方右上，红灯等待，绿灯出发
    {
      const U = (this.pitU = { k: { value: 0 } }),
        p = new THREE.Mesh(
          new THREE.PlaneGeometry(0.52, 0.3),
          new THREE.ShaderMaterial({
            uniforms: U,
            side: THREE.DoubleSide,
            vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
            fragmentShader:
              "uniform float k;varying vec2 u;void main(){vec2 g=fract(u*vec2(14.,8.))-.5;float d=smoothstep(.46,.2,length(g));vec2 e=min(u,1.-u);float b=smoothstep(.0,.03,min(e.x*1.7,e.y));vec3 c=k>.5?vec3(.05,1.,.18):vec3(1.,.04,.02);gl_FragColor=vec4((vec3(.01)+c*d*6.)*b,1.);}",
          }),
        );
      p.position.set(0.78, 1.42, -5.6);
      g.add(p);
      const bd = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.38, 0.05), this.metal);
      bd.position.set(0.78, 1.42, -5.64);
      const po = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.6), this.metal);
      po.rotation.y = Math.PI / 2;
      po.position.set(2.05, 1.6, -5.64);
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.7, 0.07), this.metal);
      up.position.set(3.35, 0.85, -5.64);
      g.add(bd, po, up);
    }
    grp.add(g);
    this.scene.add(grp);
  };
  /* 每帧：st 停车阶段计时 t、总时长 d；go 绿灯。远离维修区时整组不画 */
  P0.pitTick = function (R, d) {
    const p = R.pl.pit,
      me = p && p.st === 2,
      near = Math.abs(d) < 260;
    this.box.visible = near;
    this.crewFar.visible = Math.abs(d) < 420;
    if (!near) return;
    this.pitU.k.value = p && (p.go || p.st === 3) ? 1 : 0;
    const away = p && p.st === 3 ? 1 : me ? G.smooth(p.dur - 0.05, p.dur + 0.35, p.t) : p ? 0.0 : 1;
    const k = (this.jkA = G.damp(this.jkA == null ? 1 : this.jkA, away, 9, 0.016));
    if (Math.abs(k - (this.jkB || -1)) > 0.002) {
      this.jkB = k;
      this.putJack(-1.9 * k, 1.7 * k);
    }
  };
})();
