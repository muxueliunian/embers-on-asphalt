/* 车内视角：把比赛状态画成画面。相机在头盔位置，负责后视镜、对手车、天气和每帧的渲染顺序。 */
"use strict";
(() => {
  /* 每关的轮胎：配方词、颜色、规格与新旧。2008 年用半雨胎，格洛克仍是四槽干胎；2016 年巴西终点段是全雨胎；2021 年末圈红胎对旧白胎 */
  const TY = {
    INT08: { kind: "inter", band: 0x2f8a4e, word: "WET", wear: 0.4 },
    DRY08: { kind: "dry08", band: 0xd9d9d6, word: "DRY", wear: 0.7 },
    HARD: { kind: "slick", band: 0xdedfdc, word: "HARD", wear: 0.9 },
    SOFT: { kind: "slick", band: 0xc4231c, word: "SOFT", wear: 0.25 },
    MED: { kind: "slick", band: 0xe0b91c, word: "MEDIUM", wear: 0.6 },
    WET: { kind: "wet", band: 0x1f62c4, word: "WET", wear: 0.35 },
    INT: { kind: "inter", band: 0x2f9a50, word: "INTER", wear: 0.35 },
  };
  const TYRE = {
    br08: { me: "INT08", GLO: "DRY08" },
    gb20: { me: "HARD", VER: "SOFT" },
    br16: { me: "WET" },
    ad21: { me: "SOFT", HAM: "HARD" },
  };
  /* 多圈比赛的轮胎随进站变化，按比赛里的配方代号查 */
  const CK = { S: "SOFT", M: "MED", H: "HARD", I: "INT", W: "WET" },
    tyOf = (R, c) => (R.L.sprint ? TY[CK[(c || R.pl).ty]] : TY[TYRE[R.L.id][c ? c.id : "me"] || TYRE[R.L.id].me]);
  /* 各年代车轮尺寸（米，2016 年这一关是全雨胎，直径比干胎大 10 毫米）：fx/rx 轮心到车中线，fw/rw 胎宽，fr/rr 半径。2017 年起整车加宽到 2 米；2026 年收窄到 1.9 米，换 18 英寸轮胎，轴距 3.40 米（rz 是后轴位置） */
  G.DIM = y =>
    y >= 2026
      ? { fx: 0.785, fw: 0.33, fr: 0.3525, rx: 0.735, rw: 0.43, rr: 0.355, rz: 1.68, sf: "280/705-18", sr: "375/710-18" }
      : y >= 2017
        ? { fx: 0.8125, fw: 0.36, fr: 0.335, rx: 0.77, rw: 0.46, rr: 0.335, sf: "305/670-13", sr: "405/670-13" }
        : {
            fx: 0.745,
            fw: 0.305,
            fr: y === 2016 ? 0.335 : 0.33,
            rx: 0.71,
            rw: 0.37,
            rr: y === 2016 ? 0.335 : 0.33,
            sf: y === 2016 ? "245/670-13" : "245/660-13",
            sr: y === 2016 ? "325/670-13" : "325/660-13",
          };
  /* 花纹排水能力：带起多少水 */
  const TREAD = { wet: 1, inter: 0.74, dry08: 0.5, slick: 0.45 };
  const META = { fov: 50, pitch: -0.135 };
  /* 下载并准备一关的素材。onp(0..1) 汇报进度 */
  G.loadLevel = async (L, q, onp) => {
    const t = q.hi ? "hi" : "lo",
      E = G.ENVS[L.env],
      def = G.TRACKS[L.track],
      an = q.aniso,
      id = L.id,
      era = L.year < 2009 ? 2008 : L.year < 2017 ? 2016 : L.year < 2026 ? 2020 : 2026,
      tree = "tree_" + def.trees.set,
      desert = def.ground.desert;
    const n = (f, o) => () => G.tex("tex/" + f + "_" + t + ".webp", o),
      S = o => Object.assign({ srgb: true, aniso: an }, o),
      D = o => Object.assign({ aniso: an }, o),
      C = { clamp: true };
    const jobs = {
      sky: () => G.tex("tex/sky_" + E.sky + "_" + t + ".webp", { clamp: true, wrapS: true, mip: true }),
      aspC: n("asp_c", S()),
      aspN: n("asp_n", D()),
      macro: n("macro", D()),
      concC: n("conc_c", S()),
      concN: n("conc_n", D()),
      gravC: n("grav_c", S()),
      gravN: n("grav_n", D()),
      grassC: n("grass_c", S()),
      grassN: n("grass_n", D()),
      crowdC: n("crowd_c", S(C)),
      crowdN: n("crowd_n", D(C)),
      crewG: L.sprint ? () => G.loadJSON("geo/crew.json") : () => null,
      crewN: L.sprint ? n("crew_n", D(C)) : () => null,
      crewM: L.sprint ? n("crew_m", D(C)) : () => null,
      crowdV: () => G.loadJSON("geo/crowd.json"),
      treeC: n(tree + "_c", S(C)),
      treeN: n(tree + "_n", D(C)),
      tuftC: desert ? () => null : n("tuft_c", S(C)),
      tuftN: desert ? () => null : n("tuft_n", D(C)),
      whl: n((L.glove || id) + "_whl", D(C)),
      gloveC: n((L.glove || id) + "_glove_c", D(C)),
      gloveN: n("glove_n", D(C)),
      detail: () => G.loadImage("tex/detail_" + t + ".webp"),
      geo: () => G.loadJSON("geo/cp_" + (L.geo || id) + "_" + t + ".json"),
      car: () => G.loadJSON("geo/car_" + era + ".json"),
      shade: () => G.tex("tex/shade_" + era + ".png", { clamp: true, aniso: Math.min(8, an) }),
    };
    const K = Object.keys(jobs),
      X = {};
    let done = 0,
      idx = 0,
      dead = false;
    const retry = async fn => {
      for (let i = 0; ; i++)
        try {
          return await fn();
        } catch (e) {
          if (i >= 2 || dead) throw e;
          await new Promise(r => setTimeout(r, i ? 500 : 200));
          if (dead) throw e;
        }
    };
    const worker = async () => {
      while (!dead && idx < K.length) {
        const k = K[idx++];
        try {
          X[k] = await retry(jobs[k]);
          done++;
          onp && onp(done / K.length);
        } catch (e) {
          dead = true;
          throw e;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, K.length) }, worker));
    X.era = era;
    return X;
  };
  class View {
    constructor(renderer, race, q, X) {
      this.r = renderer;
      this.race = race;
      this.q = q;
      this.X = X;
      const L = (this.L = race.L),
        era = (this.era = X.era),
        r = renderer;
      r.outputEncoding = THREE.LinearEncoding;
      r.toneMapping = THREE.NoToneMapping;
      r.shadowMap.enabled = true;
      r.shadowMap.type = q.hi ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      r.setClearColor(0, 1);
      this.pipe = new G.Pipe(r, q);
      const w = (this.w = new G.World(L, q, r, X)),
        E = w.E,
        U = this.pipe.mComp.uniforms;
      this.pipe.exposure = E.exp;
      this.pipe.bloomK = E.bloom;
      U.con.value = E.con;
      U.sat.value = E.sat;
      U.tint.value.setRGB(...E.tint);
      U.fogc.value.copy(w.scene.fog.color);
      this.lit = E.sunC[0] > 0;
      this.cam = new THREE.PerspectiveCamera(META.fov, 1.8, 0.06, 2700);
      this.eye = new THREE.Vector3(...X.geo.eye);
      const mw = q.mirW || 512;
      this.mw = mw;
      this.mrt = new THREE.WebGLRenderTarget(mw, (mw / 6) | 0, {
        type: this.pipe.type,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
      this.mcam = new THREE.PerspectiveCamera(17, 6, 0.6, 2700);
      this.mp = new THREE.Vector3();
      this.md = new THREE.Vector3();
      this.mn = new THREE.Vector3();
      this.mm = new THREE.Matrix4();
      this.mt = [null, null];
      this.carG = new THREE.Group();
      w.scene.add(this.carG);
      const cp = (this.cp = new G.Cockpit(X.geo, X, L, {
        env: w.sky.env,
        aniso: q.aniso,
        shn: q.hi ? 14 : 6,
        tyre: Object.assign({ w: G.DIM(L.year).fw, size: G.DIM(L.year).sf }, tyOf(race)),
        tyres: L.sprint && E.rain > 0 ? [TY.SOFT, TY.INT, TY.WET] : null,
        seg: q.hi ? 160 : 112,
        sun: this.lit && !E.night,
        lamps: !!E.night,
        night: !!E.night,
        aniso2: q.ao > 0,
        skn: q.hi ? 10 : q.ao ? 6 : 4,
        sks: q.hi ? 768 : 384,
        hi: q.hi,
        sh: q.hi ? 2048 : 1024,
        dash: q.hi ? 1024 : 512,
        dashK: E.night ? 0.62 : (0.95 / E.exp) * 0.62,
        ledK: E.night ? 7 : 5 / E.exp,
        mirror: this.mrt.texture,
        sky: w.scene.fog.color,
        side: E.side,
      }));
      this.carG.add(cp.g);
      if (this.lit) {
        const zm = this.proxy();
        this.carG.add(zm);
      }
      const seg = q.hi ? 96 : 48,
        dm = (this.dim = G.DIM(L.year)),
        ks = new Set([null, ...race.cars].map(k => tyOf(race, k).kind));
      this.sp = !!L.sprint;
      if (this.sp && E.rain > 0) for (const k of ["slick", "inter", "wet"]) ks.add(k);
      this.tg = {};
      for (const k of ks) this.tg[k] = { f: G.tyreGeo2(dm.fw, dm.fr, k, seg), r: G.tyreGeo2(dm.rw, dm.rr, k, seg) };
      this.rg = { f: G.rimGeo2(dm.fw, dm.fr), r: G.rimGeo2(dm.rw, dm.rr) };
      {
        const g0 = G.carGeo(X.car);
        this.cgeo = [g0, G.lodGeo(g0, 0.022), G.lodGeo(g0, 0.055)];
      }
      this.sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), (this.blob = new THREE.MeshBasicMaterial()));
      if (race.cars.length > 8) this.farG = G.farCar(this.cgeo[2], dm);
      this.rivals = race.cars.map(k => {
        const ty = tyOf(race, k),
          m = new G.Rival(w, this.cgeo, X, k.d, era, {
            tg: this.tg[ty.kind],
            rg: this.rg,
            lod: q.hi ? 45 : 14,
            dim: dm,
            tyre: ty,
            far: this.farG,
            fd: q.hi ? 120 : 48,
          });
        w.scene.add(m.g);
        this.shade(m.g);
        return m;
      });
      this.shade((this.under = new THREE.Group()));
      w.scene.add(this.under);
      this.tyK = race.cars.map(k => tyOf(race, k).kind);
      this.tyN = race.cars.map(k => k.ty);
      this.tyMe = this.sp ? race.pl.ty : null;
      this.cars = this.rivals.map(m => m.g);
      {
        const me = tyOf(race);
        this.self = new G.Rival(
          w,
          this.cgeo,
          X,
          { c1: L.livery.c1, c2: L.livery.c2, helmet: L.livery.helmet || L.livery.c2, num: L.livery.num, gloss: L.livery.gloss },
          era,
          { tg: this.tg[me.kind], rg: this.rg, lod: 1e4, dim: dm, tyre: me },
        );
        this.self.g.visible = false;
        this.self.body.geometry = this.cgeo[q.hi ? 0 : 1];
        this.self.body.castShadow = false;
        this.self.wheels[0].piv.visible = this.self.wheels[1].piv.visible = false;
        this.self.U.uVel.value = 0;
        this.carG.add(this.self.g);
      }
      this.seat = { fov: 1, h: 0, z: 0, halo: 0 };
      this.fx = new G.FX(w, q);
      if (E.rain > 0) {
        this.visor = new G.Visor(r, q);
        this.pipe.visor = this.visor;
      }
      G.FOG.uWkN.value = 0;
      this.yaw = 0;
      this.camK = 1;
      this.hd = { s: [0, 1, 2, 3, 4].map(() => [0, 0]) };
      this.fr = 0;
      this.shk = 0;
      this.o = {};
      this.dt = 9;
      this.tmp = new THREE.Vector3();
      this.inv = new THREE.Quaternion();
      this.lampK = 1;
      if (L.id === "gb20") {
        const strip = (w0, l0, lift, x0) => {
          const n = 14,
            p = [],
            ix = [],
            uv = [];
          for (let i = 0; i <= n; i++) {
            const t = i / n,
              a = t * l0,
              r = dm.fr - 0.0035 + 0.006 * Math.min(1, t * 6) + lift * Math.pow(t, 2.6),
              w = w0 * (1 - 0.35 * t * t) * (1 + 0.05 * Math.sin(i * 2.3));
            for (const e of [-0.5, 0.5])
              for (const h of [0, 0.011]) {
                p.push(x0 + e * w + 0.006 * Math.sin(i * 0.9), Math.cos(a) * (r - h), Math.sin(a) * (r - h));
                uv.push(e, t);
              }
            if (i < n) {
              const b = i * 4;
              for (const [q, s] of [
                [0, 2],
                [3, 1],
                [2, 3],
                [1, 0],
              ])
                ix.push(b + q, b + s, b + q + 4, b + s, b + s + 4, b + q + 4);
            }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
          g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(ix);
          g.computeVertexNormals();
          return g;
        };
        const m = G.patch(
          new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, envMapIntensity: 0.5, side: THREE.DoubleSide }),
          s => {
            s.fragmentShader = s.fragmentShader.replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.a=0.;");
          },
          "flap",
        );
        this.flap = new THREE.Group();
        [
          [0.052, 0.55, 0.05, -0.09, 0.2],
          [0.03, 0.36, 0.085, 0.06, 1.1],
          [0.07, 0.7, 0.03, 0.01, 1.9],
          [0.022, 0.3, 0.1, 0.12, 2.7],
          [0.045, 0.5, 0.045, -0.05, 3.4],
          [0.028, 0.42, 0.07, 0.02, 4.3],
          [0.06, 0.6, 0.035, -0.11, 5.2],
        ].forEach(([w0, l0, lf, x0, a]) => {
          const f = new THREE.Mesh(strip(w0, l0, lf, x0), m);
          f.rotation.x = a;
          f.castShadow = true;
          this.flap.add(f);
        });
        this.flap.visible = false;
        cp.wheels[0].w.add(this.flap);
      }
      this.cd = race.cars.map(() => 0);
      this.still();
      this.resize(1280, 640);
    }
    /* 帧率调节给的省电级别：1 后视镜刷新慢一半，2 再把阴影贴图减半、远处细节收近。都不用重新编译着色器 */
    eco(v) {
      if (v === this.ec) return;
      this.ec = v;
      const w = this.w,
        s = w.sun.shadow,
        n = (w.shadowN = w.shadowN || s.mapSize.x),
        m = v > 1 ? n >> 1 : n;
      w.nearK = v > 1 ? 0.6 : 1;
      if (s.mapSize.x !== m) {
        s.mapSize.set(m, m);
        if (s.map) {
          s.map.dispose();
          s.map = null;
        }
      }
    }
    /* 开场前把所有东西画一遍（只画 16×16 个像素）：着色器、几何和贴图一次送进显卡，跑起来第一次看见某个弯时就不会顿 */
    prime() {
      const S = this.w.scene,
        r = this.r,
        L = [],
        t = this.pipe.cur,
        M = r.shadowMap,
        tmp = new THREE.Group();
      this.primed = true;
      // 投影用的深度材质全场共用一个，按“是否实例化 × 单双面”分成六种着色器。临时放六个小方块轮流投影，六种都先编译好
      {
        const g = new THREE.BoxGeometry(0.01, 0.01, 0.01);
        for (const side of [0, 1, 2])
          for (const n of [0, 1]) {
            const m = new THREE.MeshBasicMaterial({ side }),
              q = n ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m);
            q.castShadow = true;
            tmp.add(q);
          }
        S.add(tmp);
      }
      S.traverse(o => {
        L.push([o, o.visible, o.frustumCulled]);
        o.visible = !o.isMesh || !!o.material;
        o.frustumCulled = false;
      });
      S.updateMatrixWorld(true);
      this.cam.updateMatrixWorld();
      t.viewport.set(0, 0, 16, 16);
      t.scissor.set(0, 0, 16, 16);
      t.scissorTest = true;
      const rd = r.renderBufferDirect;
      r.renderBufferDirect = function (c, sc, g, m, o, k) {
        if (m.isMeshDepthMaterial) m.needsUpdate = true;
        rd.call(r, c, sc, g, m, o, k);
      };
      for (let i = 0; i < 3; i++) {
        for (const v of [...this.rivals, this.self]) v.body.geometry = v.geos[(v.gi = i)];
        r.setRenderTarget(t);
        r.clear();
        r.render(S, this.cam); // 第一遍投影时灯光数据还没建好，编译出的是另一套；第二遍只留会投影的物体，补上正式那套
        if (!i) {
          for (const q of L) if (q[0].isMesh && !q[0].castShadow) q[0].visible = false;
        } else for (const o of S.children) if (!o.isLight && !this.cars.includes(o)) o.visible = false;
      }
      t.viewport.set(0, 0, t.width, t.height);
      t.scissor.set(0, 0, t.width, t.height);
      t.scissorTest = false;
      for (const [o, v, f] of L) {
        o.visible = v;
        o.frustumCulled = f;
      }
      this.self.body.geometry = this.cgeo[this.q.hi ? 0 : 1];
      r.renderBufferDirect = rd;
      S.remove(tmp);
      for (const q of tmp.children) {
        q.geometry.dispose();
        q.material.dispose();
        if (q.dispose) q.dispose();
      }
      r.setRenderTarget(null);
      this.pipe.first = true;
    }
    /* 省掉每帧的重复劳动：不动的物体不再逐个重算矩阵，整个场景每帧只更新一次；画阴影时对手车换粗一级的外形 */
    still() {
      const S = this.w.scene,
        mv = new Set([this.carG, this.under, ...this.cars]);
      if (this.w.pit) mv.add(this.w.box);
      S.updateMatrixWorld(true);
      S.matrixWorldAutoUpdate = false;
      const go = o => {
        for (const c of o.children) {
          if (mv.has(c) || c === this.w.dome || c.isLight || c === this.w.sun.target) continue;
          c.matrixAutoUpdate = false;
          go(c);
        }
      };
      go(S);
      const M = this.r.shadowMap,
        f = (M.render0 = M.render0 || M.render);
      M.render = (l, s, c) => {
        if (s !== S || !M.autoUpdate) return f.call(M, l, s, c);
        this.rivals.forEach((v, i) => v.cast(true, this.cd[i]));
        f.call(M, l, s, c);
        this.rivals.forEach(v => v.cast(false));
      };
    }
    /* 只投影、不可见的整车外形，用来得到完整的地面阴影 */
    proxy() {
      const g = new THREE.Group(),
        m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
        add = (ge, x, y, z) => {
          const q = new THREE.Mesh(ge, m);
          q.position.set(x, y, z);
          q.castShadow = true;
          q.frustumCulled = false;
          g.add(q);
        };
      add(new THREE.BoxGeometry(1.36, 0.06, 2.6), 0, 0.1, 0.3);
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.36, 0.3, 1.6), s * 0.52, 0.4, 0.6);
        add(new THREE.BoxGeometry(0.03, 0.5, 0.5), s * 0.47, 0.62, 2.2);
        const c = new THREE.CylinderGeometry(0.33, 0.33, 0.36, 20);
        c.rotateZ(Math.PI / 2);
        add(c, s * 0.8, 0.33, 1.62);
      }
      add(new THREE.BoxGeometry(0.95, 0.06, 0.4), 0, 0.8, 2.2);
      add(new THREE.BoxGeometry(0.3, 0.5, 1.2), 0, 0.55, 1.25);
      add(new THREE.BoxGeometry(0.44, 0.28, 2.2), 0, 0.5, -1.6);
      add(new THREE.BoxGeometry(1.9, 0.04, 0.5), 0, 0.12, -2.75);
      if (this.L.halo) {
        const t = new THREE.TorusGeometry(0.3, 0.026, 8, 30, Math.PI);
        t.rotateX(-Math.PI / 2);
        add(t, 0, 0.94, -0.33);
        add(new THREE.BoxGeometry(0.02, 0.3, 0.06), 0, 0.8, -0.72);
      }
      return g;
    }
    /* 车底和车轮周围的软阴影：按这一代车的真实外形离线算出“路面还能看到多少天空”（tools/shade/bake.js），直接乘到路面上。
       阴天没有太阳影子，这就是全部的影子；晴天和夜里它只挡环境光，所以轻一些。远处按雾的浓度减淡 */
    shade(g) {
      const fog = this.w.scene.fog,
        density = {
          get value() {
            return fog.density;
          },
          set value(v) {},
        };
      const m = (this.blobM =
        this.blobM ||
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
          blending: THREE.CustomBlending,
          blendSrc: THREE.ZeroFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
          uniforms: { k: { value: 1 }, t: { value: this.X.shade }, fd: density },
          vertexShader: `varying vec2 u;varying vec3 p;
void main(){u=vec2(uv.x,1.-uv.y);vec4 q=modelViewMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*q;}`,
          fragmentShader: `uniform sampler2D t;uniform float k,fd;varying vec2 u;varying vec3 p;
void main(){float v=texture2D(t,u).r;v=.03+.97*v*v;gl_FragColor=vec4(0.,0.,0.,k*(1.-v)*exp(-fd*length(p)));}`,
        }));
      this.blobG = this.blobG || new THREE.PlaneGeometry(3.4, 7.4);
      const q = new THREE.Mesh(this.blobG, m);
      q.rotation.x = -Math.PI / 2;
      q.position.y = 0.022;
      q.renderOrder = 1;
      g.add(q);
    }
    reset(race) {
      this.race = race;
      this.w0 = 0;
      if (this.sp) this.dress(race, true);
      this.yaw = this.shk = 0;
      this.am = null;
      this.ordL = null;
      this.hd.s.forEach(s => {
        s[0] = s[1] = 0;
      });
      this.fx.reset();
      if (this.visor) this.visor.reset();
      this.cp.wheels.forEach(q => {
        q.w.scale.set(Math.sign(q.w.scale.x) || 1, 1, 1);
        q.w.rotation.set(0, 0, 0);
      });
      if (this.flap) this.flap.visible = false;
      this.pipe.first = true;
    }
    /* 多圈比赛每帧：对手换过胎就换外观；自己停在车位时，把车轮卸下、换新、装回 */
    dress(R, now) {
      R.cars.forEach((c, i) => {
        const ty = c.pit && c.pit.st === 2 && c.pit.t > 0.9 && c.pit.to ? c.pit.to : c.ty;
        if (this.tyN[i] === ty) return;
        this.tyN[i] = ty;
        const y = ty === c.ty ? tyOf(R, c) : TY[CK[ty]];
        this.tyK[i] = y.kind;
        this.rivals[i].setTyre(y, this.tg[y.kind]);
      });
      const p = R.pl.pit,
        st = p && p.st === 2,
        t = st ? p.t : 0,
        k = (this.stK = G.stopAt(st ? t : -1, st ? p.dur : 2, this.stK || {})),
        a = st ? k.out - k.on : 0,
        want = st && t > 0.9 ? p.to : R.pl.ty;
      if (want !== this.tyMe) {
        this.tyMe = want;
        const y = TY[CK[want]];
        this.cp.setTyre(y);
        this.self.setTyre(y, this.tg[y.kind]);
        this.dry0 = 0;
      }
      if (this.w.pit) {
        this.w.pitTick(R, R.wrap(this.w.pit.box(3) - this.w.pit.z(R.pAbs)), this.dtc || 0, this.cg0 || this.tmp);
        this.held(p);
      }
      this.wOff = now ? 0 : a;
      // 车轮往外拉到头，就换成人手里抱着的那一只
      const off = st && k.away > 0.001 && k.on < 0.001;
      for (let i = 0; i < 2; i++) {
        const w = this.cp.wheels[i].w;
        w.position.x = (i ? 1 : -1) * a * 0.44;
        w.visible = !off;
      }
      if (this.w.pit) this.dressR(R);
    }
    /* 对手停在车位里时，把他的轮子拉出来、换掉、推回去 */
    dressR(R) {
      const o = (this.stR = this.stR || {});
      R.cars.forEach((c, i) => {
        const on = c.pit && c.pit.st === 2,
          v = this.rivals[i];
        if (!on && !v.pitting) return;
        v.pitting = on;
        const k = G.stopAt(on ? c.pit.t : -1, on ? c.pit.dur : 2, o),
          off = on && k.away > 0.001 && k.on < 0.001;
        v.wheels.forEach((q, j) => {
          q.w.position.x = (j & 1 ? 1 : -1) * (on ? k.out - k.on : 0) * (j > 1 ? 0.47 : 0.44);
          q.w.visible = !off;
        });
      });
    }
    /* 自己车位上，技工抱着的轮胎。位置由 pitcrew.js 算：旧轮从轴头拉出来放到一旁，新轮从车尾一侧送上去 */
    held(p) {
      const w = this.w,
        dm = this.dim;
      if (!w.crewG.visible) return;
      const H = (this.hd2 =
          this.hd2 ||
          (() => {
            const A = [];
            for (let c = 0; c < 4; c++)
              for (const k of [0, 1]) {
                const f = c < 2,
                  m = new THREE.Mesh(f ? this.tg.slick.f : this.tg.slick.r, null);
                m.scale.x = c & 1 ? -1 : 1;
                m.castShadow = true;
                m.add(new THREE.Mesh(f ? this.rg.f : this.rg.r, this.self.rim));
                w.box.add(m);
                A.push({ m, f, k, c });
              }
            return A;
          })()),
        R = this.race,
        S = w.sqMe,
        st = p && p.st === 2,
        nw = st ? p.to : R.req || R.pl.ty,
        old = (this.heldT = !p ? R.pl.ty : st && p.t < 0.1 ? R.pl.ty : this.heldT || R.pl.ty);
      for (const { m, f, k, c } of H) {
        const q = S.tyre[c],
          pos = k ? q.old : q.nu;
        m.visible = S.out > 0.93 && (k ? q.showOld : q.showNew);
        if (!m.visible) continue;
        const y = TY[CK[k ? old : nw]],
          T0 = (this.hM = this.hM || {}),
          e =
            T0[k ? old : nw] ||
            (T0[k ? old : nw] = G.tyreMat(this.X, Object.assign({ wet: 0, mask: 0.25, ao: 0, U: {}, r: dm.fr, size: dm.sr }, y)));
        m.material = e;
        m.geometry = (this.tg[y.kind] || this.tg.slick)[f ? "f" : "r"];
        m.position.set(pos[0], pos[1], pos[2]);
      }
    }
    /* 开场头两帧把别的花纹各画一次，让显卡先编译好 */
    warm(R) {
      if (!this.sp || !R.cars.length || Object.keys(this.tg).length < 2) return;
      if (this.fr === 1) this.cp.warmTyres(true);
      else if (this.fr === 3) this.cp.warmTyres(false);
      if (this.fr > 2) return;
      let b = 0,
        d = 1e9;
      R.cars.forEach((c, i) => {
        const q = Math.abs(R.rel(c));
        if (q < d) {
          d = q;
          b = i;
        }
      });
      const o = ["I", "W", "S"].filter(k => TY[CK[k]].kind !== tyOf(R, R.cars[b]).kind)[this.fr - 1];
      if (o) {
        const y = TY[CK[o]];
        this.rivals[b].setTyre(y, this.tg[y.kind]);
        this.tyN[b] = o;
      }
    }
    /* 前臂比方向盘慢半拍：弹簧跟随手的角度，差值就是肘部的弯；拉拨片、压路肩时前臂跟着动一下 */
    arm(dt, kb, d, t) {
      const a = (this.am = this.am || [0, 0]),
        n = this.noise,
        g = this.gA,
        m = Math.max(1, Math.ceil(dt * 120)),
        h = dt / m;
      for (let j = 0; j < m; j++) {
        a[1] += (150 * (this.swr - a[0]) - 19 * a[1]) * h;
        a[0] += a[1] * h;
      }
      this.aL = G.clamp(a[0] - this.swr, -0.24, 0.24);
      const L = (this.jL = this.jL || new THREE.Vector3()),
        Q = (this.jR = this.jR || new THREE.Vector3()),
        up = Math.abs(this.swr) * 0.01;
      L.set(-0.004 * g.vl, up + n(d / 0.45, 61) * 0.0042 * kb + n(t * 27, 63) * 0.0005 - 0.004 * g.vl, 0.003 * g.vl);
      Q.set(0.004 * g.vr, up + n(d / 0.45, 62) * 0.0042 * kb + n(t * 27, 64) * 0.0005 - 0.004 * g.vr, 0.003 * g.vr);
    }
    noise(a, k) {
      const i = Math.floor(a),
        f = a - i,
        h = j => {
          const v = Math.sin((j + k) * 127.1) * 43758.5453;
          return (v - Math.floor(v)) * 2 - 1;
        },
        e = f * f * (3 - 2 * f);
      return h(i) * (1 - e) + h(i + 1) * e;
    }
    /* 视角设置：fov 倍率，h 座椅高低、z 前后（米），halo 0 完整 1 半透明 2 隐藏 */
    setSeat(o) {
      this.seat = Object.assign(this.seat || { fov: 1, h: 0, z: 0, halo: 0 }, o);
      this.cp.halo(this.seat.halo);
      if (this.W) this.resize(this.W, this.H, this.pr0);
    }
    /* 头部动态：五个带阻尼的弹簧，由加减速、侧向力、路面、路肩和换挡推动。座舱不动，动的是眼睛 */
    head(dt, R, P) {
      const H = this.hd,
        S = H.s,
        on = P.u > 1 ? 1 : 0,
        ax = G.clamp(P.ax, -50, 20) * on,
        ay = G.clamp(P.ay, -45, 45) * on,
        q = P.u / 75,
        t = R.t,
        d = P.loc.s;
      this.shk = Math.max(0, this.shk - dt * 1.8);
      const sh = this.shk * this.shk;
      // 路面起伏按里程走，车越快抖得越密；高频部分来自机械振动
      const n = this.noise;
      const road = P.surf === "grass" ? 3.2 : P.surf === "gravel" ? 4 : P.surf === "runoff" ? 1.2 : 1,
        kerb = P.surf === "kerb" ? G.smooth(4, 20, P.u) : 0,
        flat = P.flat ? Math.min(1, P.flat) * G.smooth(3, 25, P.u) : 0;
      const b1 = n(d / 7.5, 1) * 0.003 * Math.min(1.2, q * 1.6) * road,
        b2 = n(d / 2.3, 7) * 0.0011 * q * road,
        kb = kerb * n(d / 0.62, 3) * 0.005,
        fl = flat * Math.sin(P.wheel) * 0.0032,
        hf = n(t * 38, 5) * (0.00035 * q * q + sh * 0.018),
        hf2 = n(t * 31, 11) * (0.00045 * q * q + sh * 0.02);
      const T = [
          G.clamp(-ay * 0.00095, -0.036, 0.036) + kb * 0.3,
          b1 + b2 + kb + fl + ax * 0.00016,
          ax * 0.00072,
          ax * 0.00042 + (b1 + b2) * 0.35 + kb * 0.5 + fl * 0.4,
          ay * 0.001 + n(d / 11, 9) * 0.0012 * q * road + kb * 0.35,
        ],
        W = [15, 24, 13, 15, 13],
        Z = [0.8, 0.55, 0.72, 0.7, 0.85];
      if (P.shiftT > 0 && !(this.shT > 0)) {
        S[2][1] += P.gear > (this.gr0 || 0) ? 0.085 : -0.05;
        S[3][1] += P.gear > (this.gr0 || 0) ? 0.05 : -0.03;
      }
      this.shT = P.shiftT;
      this.gr0 = P.gear;
      const m = Math.max(1, Math.ceil(dt * 120)),
        h = dt / m;
      for (let j = 0; j < m; j++)
        for (let i = 0; i < 5; i++) {
          const s = S[i],
            w = W[i];
          s[1] += (w * w * (T[i] - s[0]) - 2 * Z[i] * w * s[1]) * h;
          s[0] += s[1] * h;
        }
      H.x = S[0][0] + hf2 * 0.3;
      H.y = S[1][0] + hf;
      H.z = S[2][0];
      H.p = S[3][0] + hf2 * 0.8;
      H.r = S[4][0];
    }
    /* w,h 为 CSS 像素；pr 为实际渲染倍率 */
    resize(w, h, pr) {
      const a = w / h;
      this.W = w;
      this.H = h;
      this.asp = a;
      pr = this.pr0 = pr || 1;
      const S = this.seat || { fov: 1 };
      this.pipe.resize(Math.round(w * pr), Math.round(h * pr));
      this.cam.aspect = a;
      let v = META.fov;
      if (a > 2.05) v = Math.max(43, (2 * Math.atan(Math.tan((META.fov * Math.PI) / 360) * Math.pow(2.05 / a, 0.55)) * 180) / Math.PI);
      else v = Math.min(62, (2 * Math.atan(Math.tan((META.fov * Math.PI) / 360) * Math.pow(2.05 / a, 0.8)) * 180) / Math.PI);
      v = G.clamp(v * S.fov, 34, 72);
      this.baseFov = v;
      this.cam.fov = v;
      this.cam.updateProjectionMatrix();
      this.pipe.first = true;
    }
    tear() {
      return !!(this.visor && this.visor.tear() && ((this.shk = Math.max(this.shk, 0.12)), true));
    }
    bump(v) {
      this.shk = Math.min(1, this.shk + v);
    }
    event(e) {
      const P = this.race.P,
        f = this.fx,
        sp = n => f.sparks(P.x, P.y, P.z, Math.sin(P.psi) * P.u, -Math.cos(P.psi) * P.u, n);
      if (e.type === "wall") {
        this.bump(0.2 + e.v * 0.05);
        sp(26);
      }
      if (e.type === "hit") {
        this.bump(0.06 + e.v * 0.035);
        if (e.v > 2.2)
          f.sparks(
            this.race.hitX,
            P.y + 0.12,
            this.race.hitZ,
            Math.sin(P.psi) * P.u,
            -Math.cos(P.psi) * P.u,
            Math.min(30, 4 + e.v * 3) | 0,
          );
      }
      if (e.type === "burst") {
        this.bump(0.7);
        if (this.flap) this.flap.visible = true;
      }
      if (e.type === "shred") {
        this.bump(0.8);
        sp(40);
      }
    }
    render(dt) {
      const R = this.race,
        P = R.P,
        T = R.T,
        w = this.w,
        cam = this.cam,
        cp = this.cp,
        fx = this.fx,
        r = this.r,
        E = w.E,
        U = w.U,
        pipe = this.pipe,
        real = Math.max(dt, 0.0001),
        dyn = this.sp,
        wet = dyn ? R.wet : w.wet,
        rl = R.rainLevel;
      this.fr++;
      if (dyn) {
        this.dtc = Math.min(dt, 0.1);
        this.cg0 = this.cg0 || new THREE.Vector3();
        this.cg0.set(P.x, P.y + this.eye.y, P.z);
        this.dress(R);
        this.warm(R);
      }
      dt = Math.min(dt, 0.1);
      r.info.reset();
      const cg = this.carG,
        gA = (this.gA = this.gA || { pl: 0, pr: 0, tl: 0, tr: 0, vl: 0, vr: 0 });
      {
        const u = this.under;
        u.position.set(P.x, P.y, P.z);
        u.rotation.set(P.slopeA || 0, -P.psi, -(P.bankA || 0), "YXZ");
        this.blobM.uniforms.k.value = this.lit ? 0.6 : 1 - 0.16 * wet;
      }
      cg.position.set(P.x, P.y + P.heave * 0.5 - 0.02 * (P.flat || 0), P.z);
      cg.rotation.order = "YXZ";
      cg.rotation.set((P.slopeA || 0) - P.pitch * 0.6, -P.psi, -(P.bankA || 0) - P.roll * 0.6 + (P.flat ? 0.01 * P.flat : 0));
      const st = P.delta,
        spin = G.smooth(3, 16, P.u),
        n1 = this.noise,
        d0 = P.loc.s,
        on = P.u > 1 ? 1 : 0,
        kb = P.surf === "kerb" ? G.smooth(4, 20, P.u) : 0,
        rz = cg.rotation.z + (P.bankA || 0),
        rx = cg.rotation.x - (P.slopeA || 0);
      cp.tm.uSpin.value = spin;
      cp.tm.uRot.value = -P.wheel % 6.28318;
      cp.tm.uLoad.value = G.clamp(0.35 + P.u / 160 + P.brk * 0.25, 0, 1);
      cp.tm.uLock.value = G.damp(cp.tm.uLock.value, P.lock > 0.35 ? 1 : 0, P.lock > 0.35 ? 6 : 0.15, dt);
      if (P.lock > 0.35 && P.u > 6) cp.tm.uSpin.value *= 0.35;
      // 车轮贴着路面走，车身在动：悬挂行程 = 车身姿态的反向 + 路面起伏 + 路肩齿
      const hv = (this.hv = this.hv || [
          [0, 0],
          [0, 0],
        ]),
        hh = Math.max(1, Math.ceil(dt * 120));
      [-1, 1].forEach((s, i) => {
        const side = P.loc.n * s > 0 ? 1 : 0.15,
          tg = G.clamp(
            -(P.heave * 0.5 + s * cp.A.info.tub.fw[0] * rz + 1.72 * rx) +
              on * (n1(d0 / 3.1, 20 + i) * 0.0035 + n1(d0 / 0.9, 30 + i) * 0.0016) * Math.min(1.3, P.u / 50) +
              kb * side * n1(d0 / 0.55, 40) * 0.012,
            -0.032,
            0.032,
          ),
          q = hv[i];
        for (let j = 0; j < hh; j++) {
          q[1] += ((3600 * (tg - q[0]) - 54 * q[1]) * dt) / hh;
          q[0] += (q[1] * dt) / hh;
        }
      });
      cp.wheels.forEach((q, i) => {
        const sx = i ? -1 : 1;
        q.w.rotation.x = -P.wheel;
        if (i === 0 && P.flat) {
          q.w.scale.set(1.1, 1 - 0.16 * P.flat, 1 - 0.02 * P.flat);
          q.w.rotation.x = 0;
          q.w.rotation.z = Math.sin(P.wheel) * 0.07 * P.flat;
          hv[0][0] = -0.045 * P.flat;
          if (this.flap) this.flap.rotation.x = -P.wheel;
        } else q.w.scale.x = sx;
      });
      // 手指：升挡右手拉右拨片，降挡左手拉左拨片；放电时右拇指压住按钮，车手说话时左拇指按无线电
      if (this.gr1 && P.gear !== this.gr1 && P.u > 8) {
        if (P.gear > this.gr1) gA.pr = 1;
        else gA.pl = 1;
      }
      this.gr1 = P.gear;
      const pulse = (k, v) => {
        gA[k] = Math.max(0, gA[k] - dt * 6.5);
        gA[v] = G.damp(gA[v], gA[k] > 0.35 ? 1 : 0, gA[k] > 0.35 ? 60 : 24, dt);
      };
      pulse("pr", "vr");
      pulse("pl", "vl");
      gA.tr = G.damp(gA.tr, P.boost ? 1 : 0, 22, dt);
      gA.tl = G.damp(gA.tl, this.talk > 0 ? 1 : 0, 18, dt);
      if (R.said !== this.sd0) {
        this.sd0 = R.said;
        this.sn0 = 0;
      }
      {
        const k = Object.keys(R.said).length;
        if (k > this.sn0) {
          this.sn0 = k;
          this.tkT = 3.7;
        }
        if (this.tkT > 0 && (this.tkT -= dt) <= 0) this.talk = 1.1;
      }
      this.talk = Math.max(0, (this.talk || 0) - dt);
      this.swr = G.damp(this.swr || 0, 1.3 * Math.tanh(-st * 4.6), 22, dt);
      this.arm(dt, kb, d0, R.t);
      {
        const vb = Math.min(1.4, P.u / 60),
          hz = cp.U.uVib.value;
        hz.set(0, (n1(R.t * 34, 3) * 0.0007 + kb * n1(d0 / 0.5, 6) * 0.0022) * vb, n1(R.t * 29, 4) * 0.0006 * vb);
        cp.pose({
          th: this.swr + n1(R.t * 22, 8) * 0.0035 * vb + kb * n1(d0 / 0.7, 2) * 0.016,
          hl: hv[0][0],
          hr: hv[1][0],
          st: -st,
          dirt: G.clamp(P.dust || (P.dust = 0), 0, 1),
          t: R.t % 1000,
          vib: hz,
          vibR: this.mvb(R.t, vb, kb, d0),
          pl: gA.vl,
          pr: gA.vr,
          tl: gA.tl,
          tr: gA.tr,
          lag: this.aL,
          jl: this.jL,
          jr: this.jR,
          flap: P.aero,
        });
        P.dust = Math.min(1, P.dust + dt * (0.0035 + 0.01 * (P.surf === "grass" || P.surf === "gravel" ? 4 : 0) + 0.01 * fx.sprayK) * on);
      }
      // 相机：看向弯心、头部惯性、颠簸
      const look = T.at(T.k, P.loc.s + 14 + P.u * 0.55) * (P.u > 5 ? 1 : 0);
      this.yaw = G.damp(this.yaw, G.clamp(look * 6.0, -0.15, 0.15), 3.2, dt);
      this.head(dt, R, P);
      const H = this.hd,
        K = this.camK;
      cam.fov = G.damp(cam.fov, this.baseFov + (K ? 4 * G.smooth(30, 88, P.u) + (P.boost ? 1.5 : 0) : 0), 4, dt);
      cam.updateProjectionMatrix();
      cam.rotation.order = "YXZ";
      const Q = this.seat;
      cam.position.set(this.eye.x + H.x * K, this.eye.y + Q.h + H.y * K, this.eye.z + Q.z + H.z * K);
      cam.rotation.set(META.pitch - Q.h * 0.55 + H.p * K, -this.yaw * (K ? 0.4 + 0.6 * K : 0), H.r * K);
      if (cam.parent !== cg) cg.add(cam);
      cg.updateMatrixWorld(true);
      cp.uEyeN.value.copy(cam.position);
      // 对手
      const drt = G.dirtAt(this.L, wet, dyn ? G.clamp(1 - R.left / (R.laps || 1), 0, 1) : 0);
      if (dyn) this.self.U.uDirt.value = drt;
      let tow = 0;
      const ord = (this.ordL = this.ordL && this.ordL.length === R.cars.length ? this.ordL : R.cars.map(() => [0, 0, 0, 0, null, 0, 0, 0]));
      R.cars.forEach((c, i) => {
        const m = this.cars[i],
          q = T.pos(c.s, c.n, this.o),
          d = Math.hypot(q.x - P.x, q.z - P.z);
        m.visible = d < 1100 && !c.out;
        m.position.set(q.x, q.y, q.z);
        m.rotation.set(Math.atan(q.slope) - c.brk * 0.012, -q.psi - c.yaw, -q.bank, "YXZ");
        const v = this.rivals[i];
        v.wheels.forEach((k, j) => {
          k.w.rotation.x = -c.wheel;
          if (j < 2) k.piv.rotation.y = -c.steer;
        });
        const bk = (dyn ? wet > 0.25 : w.wet > 0) ? ((R.t * 7) | 0) & 1 : c.brk > 0.3 ? 0.8 : 0;
        v.set(bk, G.smooth(3, 16, c.v));
        this.cd[i] = d;
        v.U.uVel.value = G.clamp(Math.abs(c.v - P.u) / 30, 0.06, 1);
        if (dyn) {
          v.U.uFlap.value = c.flap || 0;
          v.U.uDirt.value = drt;
          v.U.uWetC.value = wet;
          v.tm.uWetT.value = wet;
          if (c.pit && c.pit.st === 2) m.position.y += 0.05 * G.smooth(0.05, 0.3, c.pit.t) * G.smooth(c.pit.dur, c.pit.dur - 0.15, c.pit.t);
        }
        const O = ord[i],
          wt = fx.rain ? this.water(c.s, c.n) : 0;
        O[0] = d;
        O[1] = q.x;
        O[2] = q.z;
        O[3] = bk;
        O[4] = c;
        O[5] = q.y;
        O[6] = q.psi;
        {
          const k = fx.rain ? Math.pow(G.clamp(c.v / 62, 0, 1.4), 1.5) * wt * TREAD[this.tyK[i]] : 0;
          O[7] = c.wk = c.wk == null ? k : G.damp(c.wk, k, 2.2, dt);
        }
        if (d < 160 && !c.pit) {
          if (c.spark) {
            fx.sparks(c.spX, q.y + 0.14, c.spZ, Math.sin(q.psi) * c.v, -Math.cos(q.psi) * c.v, Math.min(24, 4 + c.spark * 3) | 0);
            c.spark = 0;
          }
          if (c.skid > 0.35 && c.v > 3 && (!fx.rain || (dyn && wet < 0.25))) {
            const a = q.psi + c.yaw;
            for (const e of [-0.8, 0.8])
              fx.smoke(
                q.x + Math.cos(a) * e - Math.sin(a) * 1.6,
                q.y + 0.1,
                q.z + Math.sin(a) * e + Math.cos(a) * 1.6,
                Math.min(1, c.skid),
              );
          }
        } else if (c.spark) c.spark = 0;
        const ds = R.rel(c);
        if (fx.rain && d < 170) fx.spray(q.x, q.y, q.z, q.psi, c.v, (d < 70 ? 1 : 0.55) * wt * TREAD[this.tyK[i]], dt, d);
        if (ds > 0 && ds < 55)
          tow = Math.max(tow, G.smooth(55, 7, ds) * G.smooth(4.6, 0.8, Math.abs(c.n - P.loc.n)) * G.smooth(14, 50, c.v));
      });
      ord.sort((this.ordS = this.ordS || ((a, b) => a[0] - b[0])));
      if (fx.rain) this.wakes(R, ord);
      for (let i = 0; i < 4; i++) {
        const e = ord[i];
        if (e && e[0] < 260) {
          U.uCar.value[i].set(e[1], e[2], e[3], 0);
          U.uCarC.value[i].copy(this.rivals[R.cars.indexOf(e[4])].U.cA.value);
        } else U.uCar.value[i].y = -999;
      }
      if (ord[0] && fx.rain) {
        const e = ord[0];
        fx.pU.uRed.value.set(e[1] - Math.sin(e[6]) * 2.4, e[5] + 0.32, e[2] + Math.cos(e[6]) * 2.4, e[3]);
      }
      // 进尾流：面罩很快糊上，离开后水汽慢慢散。全局雾只略微变浓，主要的遮挡来自有形状的尾流
      {
        const k = fx.rain ? tow * G.clamp((ord[0] ? ord[0][7] : 0) * 1.25, 0, 1) : 0;
        fx.sprayK = G.damp(fx.sprayK, k, k > fx.sprayK ? 3 : 0.75, dt);
      }
      if (fx.rain)
        w.scene.fog.density = w.fogBase * (dyn ? 0.28 + 0.42 * wet + 0.6 * rl : 0.75 + 0.5 * R.rainLevel) * (1 + 0.25 * fx.sprayK);
      // 自己的水雾、锁死烟、火花
      const sn = Math.sin(P.psi),
        cs = Math.cos(P.psi),
        wo = (this.wpo = this.wpo || [0, 0, 0]),
        wp = (sx, f) => {
          wo[0] = P.x + cs * sx + sn * f;
          wo[1] = P.y;
          wo[2] = P.z + sn * sx - cs * f;
          return wo;
        };
      const dr = !fx.rain || (dyn && wet < 0.2);
      if (fx.rain && !dr && P.u > 12 && this.fr & 1)
        for (const s of [-1, 1]) {
          const q = wp(s * 0.95, 1.4);
          fx.emit(
            q[0],
            q[1] + 0.12,
            q[2],
            sn * P.u * 0.72 + cs * s * 3.4,
            1.8 + Math.random() * 1.4,
            -cs * P.u * 0.72 + sn * s * 3.4,
            0.2,
            1.6,
            0.34,
            0.16 * G.clamp(P.u / 60, 0, 1),
            0,
          );
        }
      if (fx.rain && !dr && P.u > 7) {
        const dm = this.dim,
          wk = { wet: 1, inter: 0.7 }[tyOf(R).kind] || 0.5,
          lv = this.water(P.loc.s, P.loc.n);
        for (const s of [-1, 1]) {
          const q = wp(s * dm.fx, 1.72);
          fx.wheelSpray(q[0], q[1], q[2], P.psi, s, P.u, wk * lv, dm.fw, dm.fr, dt);
        }
      }
      if (P.lock > 0.3 && dr)
        for (const s of [-1, 1]) {
          const q = wp(s * 0.8, 1.5);
          fx.smoke(q[0], q[1], q[2], P.lock);
        }
      if (P.flat && P.u > 14) {
        const q = wp(-0.85, 1.65);
        if (this.fr % 2) fx.sparks(q[0], q[1], q[2], sn * P.u, -cs * P.u, 1 + (P.flat > 1 ? 3 : 0));
        if (this.fr % 3 === 0) fx.smoke(q[0], q[1], q[2], 0.55);
      } else if (dr && this.era > 2008 && P.u > 66 && Math.random() < dt * (E.night ? 5 : 1.2)) {
        const q = wp(0, 0.4);
        fx.sparks(q[0], q[1], q[2], sn * P.u, -cs * P.u, 5);
      }
      fx.update(dt, P, this.pipe.h, cam.fov, dyn ? (rl * 1.5 - 0.55) / 0.45 : R.rainLevel, P);
      if (dyn && fx.rain) {
        if (fx.rainM) fx.rainM.visible = rl > 0.02;
        U.uRain.value = fx.rain * Math.min(1, rl * 1.4);
        const cw = cp.U.uWet,
          tw = G.clamp(rl * 1.5 + wet * 0.5, 0, 1);
        cw.value = this.w0 ? G.damp(cw.value, tw, 0.6, dt) : tw;
        this.w0 = 1;
        cp.mirU[0].wet.value = cp.mirU[1].wet.value = cw.value > 0.35 ? 1 : 0;
        cp.tm.uWetT.value = this.self.tm.uWetT.value = this.self.U.uWetC.value = wet;
      }
      U.uPS.value = P.loc.s;
      U.uPV.value = P.u;
      U.uTime.value = R.t % 100;
      w.crowdTick(dt, dyn ? rl : R.rainLevel, wet);
      U.uWet.value = dyn ? wet : w.wet ? G.lerp(w.wet, Math.max(w.wet, R.rainLevel), 0.8) : 0;
      w.follow(P.x, P.y, P.z, P.psi);
      this.dt += dt;
      if (this.dt > 0.066) {
        this.dt = 0;
        cp.drawDash(R);
      }
      w.scene.updateMatrixWorld();
      // 座舱受光：太阳方向或最近的四盏泛光灯，换算到车身坐标
      {
        const h = w.sideAt(P.loc.s, P.loc.n),
          z = cp.U.uHz.value;
        z.x = G.damp(z.x, h[0], 6, dt);
        z.y = G.damp(z.y, h[1], 6, dt);
      }
      cg.getWorldQuaternion(this.inv).invert();
      cp.U.uCar.value.setFromMatrix4(cg.matrixWorld);
      if (this.lit && !E.night) {
        cp.uSun.value.copy(w.sunDir).applyQuaternion(this.inv);
        cp.uSunC.value.setRGB(...E.sunC);
        cp.shadow(r, cp.uSun.value);
      }
      if (E.night) {
        const s = P.loc.s,
          L = w.lamps,
          n = L.length,
          i0 = Math.round(s / 42);
        const C = (this.lmC = this.lmC || Array.from({ length: 6 }, () => [0, new THREE.Vector3()]));
        for (let k = 0; k < 6; k++) {
          const l = L[(((i0 + k - 2) % n) + n) % n],
            q = C[k];
          q[1].set(l[0] - P.x, l[1] - P.y, l[2] - P.z);
          q[0] = q[1].lengthSq();
        }
        C.sort((this.lmS = this.lmS || ((a, b) => a[0] - b[0])));
        for (let k = 0; k < 4; k++) {
          cp.uLampP.value[k].copy(C[k][1].applyQuaternion(this.inv));
          const f = 1 - G.smooth(0.7, 1, C[k][0] / C[4][0]);
          cp.uLampC.value[k].setRGB(470 * f, 455 * f, 420 * f);
        }
        cp.U.uShK.value = G.smooth(1, 0.72, C[0][0] / C[1][0]);
        this.tmp.copy(C[0][1]).normalize();
        cp.shadow(r, this.tmp);
      }
      cp.contact(r);
      if (this.visor) {
        this.visor.update(
          real > 0.08 ? 0.016 : real,
          (dyn ? rl * 1.15 : 0.35 + 0.65 * R.rainLevel) * fx.rain,
          fx.sprayK,
          P.u,
          P.ay,
          this.asp,
        );
        this.visor.render(this.X.macro, R.t);
        pipe.mComp.uniforms.wash.value = this.visor.wash;
      }
      if (this.skip) return;
      // 后视镜
      const every = this.q.mirror + (this.ec ? 1 : 0);
      if (this.fr % every === 0 || this.fr < 3) {
        cp.g.visible = false;
        this.self.g.visible = true;
        if (dyn) this.self.U.uFlap.value = P.aero;
        this.cull(R, 1);
        const rm = fx.rainM,
          rmv = rm && rm.visible;
        if (rm) rm.visible = false;
        const sa = r.shadowMap.autoUpdate;
        r.shadowMap.autoUpdate = false;
        const ss = U.uSSR.value;
        U.uSSR.value = 0;
        const fg = (this.fgv = this.fgv || []);
        w.near.forEach((m, i) => {
          fg[i] = m.visible;
          m.visible = false;
        });
        this.wakeOwn(true);
        fx.pU.uSoft.value = 0;
        const both = this.fr < 3 || (this.q.mirBoth && !this.ec),
          one = (this.msd = 1 - (this.msd || 0));
        for (const s of both ? [0, 1] : [one]) this.mirrorPass(s);
        r.setRenderTarget(null);
        this.self.g.visible = false;
        w.near.forEach((m, i) => {
          m.visible = fg[i];
        });
        this.wakeOwn(false);
        r.shadowMap.autoUpdate = sa;
        cp.g.visible = true;
        if (rm) rm.visible = rmv;
        U.uSSR.value = ss;
      }
      // 主画面
      this.cull(R, 0);
      pipe.begin(cam);
      if (pipe.main.length > 1) {
        U.tPrev.value = pipe.prev.texture;
        U.tPrevD.value = pipe.prev.depthTexture;
        U.uPVP.value.copy(pipe.pvp);
        U.uSSR.value = this.fr > 2 ? 1 : 0;
        fx.pU.tPrevD.value = pipe.prev.depthTexture;
        fx.pU.uRes.value.set(pipe.w, pipe.h);
        fx.pU.uSoft.value = this.fr > 2 ? 1 : 0;
      }
      r.setRenderTarget(pipe.cur);
      r.clear();
      r.render(w.scene, cam);
      pipe.end(cam, real, null);
    }
    /* 每个机位只画它看得见的一侧，并按车在这个画面里占多少像素选模型精度。镜子里的车更小，用粗一级就够 */
    cull(R, back) {
      const hi = this.q.hi,
        px = back ? this.mrt.height / 10.6 : this.pipe.h / this.cam.fov,
        e2 = this.ec > 1 ? 0.6 : 1,
        L = (hi ? (back ? px : Math.min(45, 1.5 * px)) : back ? 7 : 14) * e2,
        fd = (hi ? L * 2.7 : back ? 30 : 48) * e2;
      const most = this.sp && R.S.dense ? (hi ? 8 : 4) : 99; // 车多时只有最近的几辆保持原来的精度，往后排的当成更远的车画
      for (let i = 0; i < R.cars.length; i++) {
        const c = R.cars[i],
          e = R.rel(c),
          d = this.cd[i],
          v = (this.cars[i].visible = !c.out && d < 1000 && (back ? e < 3 : e > -9));
        if (!v) continue;
        let k = 1 - most;
        if (most < 99) for (let j = 0; j < R.cars.length; j++) if (this.cd[j] < d && (back ? R.rel(R.cars[j]) < 3 : R.rel(R.cars[j]) > -9)) k++;
        this.rivals[i].lod(k > 0 ? d * (1 + 0.4 * k) : d, L, fd);
      }
    }
    /* 某处路面的积水深浅 0..1.4：雨量、沿赛道的高低起伏，加上几处明显的积水 */
    water(s, n) {
      const R = this.race,
        T = R.T,
        b =
          (this.sp ? R.wet * (0.62 + 0.38 * R.rainLevel) : this.w.wet * (0.5 + 0.5 * R.rainLevel)) * (0.92 + 0.22 * this.noise(s / 85, 51));
      let k = 0;
      for (const p of T.puddles) {
        const q = ((s - p[0] + T.len * 1.5) % T.len) - T.len / 2;
        k = Math.max(k, G.smooth(p[2] + 12, p[2], Math.abs(q)) * G.smooth(p[3] + 1.6, p[3], Math.abs(n - p[1])));
      }
      return G.clamp(b * (1 + 0.55 * k), 0, 1.4);
    }
    /* 把最近几辆车的水雾写进雾函数：近处一团又浓又窄，远处一团拉长、变宽、变淡，沿车辆刚走过的路线弯 */
    wakes(R, ord) {
      const F = G.FOG,
        A = F.uWkA.value,
        B = F.uWkB.value,
        T = R.T,
        o = (this.wko = this.wko || {}),
        o2 = (this.wko2 = this.wko2 || {}),
        most = this.q.hi ? 4 : 2,
        fc = this.w.scene.fog.color;
      let n = 0;
      F.uWkC.value.setRGB(fc.r * 1.02, fc.g * 1.02, fc.b * 1.02);
      F.uWkR.value.w = 0;
      const put = (c, a, b, den, lat, y) => {
        const p = T.pos(c.s - a, c.n, o),
          q = T.pos(c.s - b, c.n, o2);
        let dx = p.x - q.x,
          dz = p.z - q.z;
        const l = Math.hypot(dx, dz) || 1,
          v = A[n],
          u = B[n];
        v.set((p.x + q.x) / 2, (p.y + q.y) / 2 + y, (p.z + q.z) / 2, den);
        u.set(dx / l, dz / l, 2.1 / l, 1 / lat);
        n++;
      };
      for (let i = 0; i < ord.length && n < most; i++) {
        const e = ord[i],
          c = e[4];
        if (e[0] > 190 || e[7] < 0.02) continue;
        const L = 14 + c.v * 0.62;
        put(c, 1.6, 13, 0.085 * e[7], 1.25, 0.75);
        if (n < most) put(c, 9, 9 + L, 0.027 * e[7], 2.6, 1.2);
        if (i === 0) {
          const sn = Math.sin(e[6]),
            cs = Math.cos(e[6]);
          F.uWkR.value.set(e[1] - sn * 2.45, e[5] + 0.32, e[2] + cs * 2.45, e[3] * (0.03 + 0.115 * e[7]));
        }
      }
      F.uWkN.value = this.wkn = n;
    }
    /* 后视镜里能看到自己掀起的水雾；正前方画面不需要它 */
    wakeOwn(on) {
      const F = G.FOG,
        R = this.race,
        P = R.P;
      if (!this.fx.rain) return;
      if (!on) {
        F.uWkN.value = this.wkn || 0;
        return;
      }
      const n = Math.min(this.wkn || 0, 4),
        sn = Math.sin(P.psi),
        cs = Math.cos(P.psi),
        k = (this.own = G.damp(
          this.own || 0,
          Math.pow(G.clamp(P.u / 62, 0, 1.4), 1.5) * this.water(P.loc.s, P.loc.n) * (TREAD[tyOf(R).kind] || 0.5),
          5,
          0.05,
        )),
        L = 16 + P.u * 0.35;
      F.uWkA.value[n].set(P.x - sn * (2.6 + L * 0.55), P.y + 0.95, P.z + cs * (2.6 + L * 0.55), 0.06 * k);
      F.uWkB.value[n].set(sn, -cs, 2.1 / L, 1 / 1.9);
      F.uWkN.value = n + 1;
    }
    /* 镜壳的高频抖动：支架的弹性让镜面除了平移还有很小的转动，画面会跟着放大一倍地抖 */
    mvb(t, vb, kb, d) {
      const o = (this.mvo = this.mvo || new THREE.Vector3()),
        n = this.noise,
        a = vb * vb * 0.0011 + kb * 0.003;
      for (let s = 0; s < 2; s++) {
        const U = this.cp.mirU[s];
        U.uTilt.value.set(
          this.mt[s] ? this.mt[s][0] + n(t * 47, 21 + s) * a * 0.7 : 0,
          this.mt[s] ? this.mt[s][1] + n(t * 53, 25 + s) * a : 0,
        );
        U.uBl.value = a * 0.8;
        U.uFl.value = Math.min(1, vb);
      }
      return o.set(n(t * 34, 13) * 0.0012 * vb, 0, n(t * 29, 14) * 0.001 * vb);
    }
    /* 一侧后视镜：机位在镜面处，朝眼睛看镜面中心的反射方向。镜片像真车那样按坐姿调好俯仰，着色器再按镜面曲率逐像素取反射方向 */
    mirrorPass(s) {
      const M = this.cp.mirG.find(q => (q[0] > 0 ? 1 : 0) === s),
        mc = this.mcam,
        r = this.r,
        p = this.mp,
        d = this.md,
        n = this.mn,
        Q = this.seat;
      p.set(M[0], M[1], M[2]);
      d.set(this.eye.x, this.eye.y + Q.h, this.eye.z + Q.z);
      d.subVectors(p, d).normalize();
      n.set(Math.sin(M[3]), 0, Math.cos(M[3]));
      const k = -2 * d.dot(n),
        tl = (-0.03 - d.y) / k;
      this.mt[s] = this.mt[s] || [0, 0];
      this.mt[s][1] = tl;
      this.cp.mirU[s].uTilt.value.y = tl;
      n.y = tl;
      n.normalize();
      d.addScaledVector(n, -2 * d.dot(n));
      if (mc.parent !== this.carG) this.carG.add(mc);
      mc.position.copy(p);
      mc.up.set(0, 1, 0);
      this.mm.lookAt(p, n.copy(p).add(d), mc.up);
      mc.quaternion.setFromRotationMatrix(this.mm);
      mc.aspect = 3;
      mc.fov = 10.6;
      mc.near = 0.45;
      mc.updateProjectionMatrix();
      mc.updateMatrixWorld(true);
      this.cp.mirU[s].uMV.value.makeRotationFromQuaternion(mc.quaternion).transpose().premultiply(mc.projectionMatrix);
      const t = this.mrt,
        w = t.width >> 1,
        h = t.height;
      t.viewport.set(s * w, 0, w, h);
      t.scissor.set(s * w, 0, w, h);
      t.scissorTest = true;
      r.setRenderTarget(t);
      r.clear();
      r.render(this.w.scene, mc);
    }
    dispose() {
      const M = this.r.shadowMap;
      if (M.render0) M.render = M.render0;
      this.cp.dispose();
      this.rivals.forEach(m => m.dispose());
      this.w.dispose();
      this.mrt.dispose();
      this.pipe.dispose();
      if (this.visor) this.visor.dispose();
      for (const k in this.tg) {
        this.tg[k].f.dispose();
        this.tg[k].r.dispose();
      }
      for (const g of [this.rg.f, this.rg.r, ...this.cgeo]) g.dispose();
      if (this.farG) this.farG.dispose();
      if (this.hM) for (const k in this.hM) this.hM[k].dispose();
      this.self.dispose();
      if (this.blobM) {
        this.blobM.dispose();
        this.blobG.dispose();
      }
    }
  }
  G.View = View;
})();
