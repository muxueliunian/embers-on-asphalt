/* 赛道场景（下）：护栏、横幅、围网、轮胎墙、树、草丛、看台、维修区、酒店、灯柱、起点。 */
"use strict";
(() => {
  const PAL = {
    interlagos: [
      ["#16513f", "#e9e6da"],
      ["#e7e4da", "#1d5a45"],
      ["#c9a01c", "#17191b"],
      ["#2a4a66", "#e9e9e4"],
      ["#e7e4da", "#33383c"],
    ],
    silverstone: [
      ["#eef0ee", "#15324d"],
      ["#15324d", "#eef0ee"],
      ["#a92b22", "#f0eeea"],
      ["#d9dcdc", "#2b3338"],
      ["#24523f", "#eceeea"],
    ],
    yas: [
      ["#101a34", "#dfe6ee"],
      ["#e4e7ea", "#132243"],
      ["#17707c", "#eef2f2"],
      ["#c86a22", "#101318"],
      ["#2b2f36", "#e6e8ea"],
    ],
  };
  const WORD = {
    interlagos: ["INTERLAGOS", "SÃO PAULO", "GP DO BRASIL", "INTERLAGOS", "SÃO PAULO"],
    silverstone: ["SILVERSTONE", "BRITISH GP", "SILVERSTONE", "NORTHAMPTONSHIRE", "BRITISH GP"],
    yas: ["YAS MARINA", "ABU DHABI", "YAS ISLAND", "ABU DHABI GP", "YAS MARINA"],
  };
  const P0 = G.World.prototype,
    VC = "#include <common>",
    BV = "#include <begin_vertex>",
    CF = "#include <color_fragment>",
    RF = "#include <roughnessmap_fragment>",
    NF = "#include <normal_fragment_maps>",
    FONT = "'Saira Condensed',Inter,'Arial Narrow',Arial,sans-serif";
  const noA = m => {
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
    return m;
  };
  /* 实例化网格默认不做视野剔除：按实例的真实分布算出包围球，看不见的整组跳过。r 是单个实例的半径 */
  const sphere = (im, r) => {
    const m = im.instanceMatrix.array,
      n = im.count,
      c = new THREE.Vector3();
    for (let i = 0; i < n; i++) c.add(new THREE.Vector3(m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14]));
    c.multiplyScalar(1 / n);
    let d = 0;
    for (let i = 0; i < n; i++) d = Math.max(d, Math.hypot(m[i * 16 + 12] - c.x, m[i * 16 + 13] - c.y, m[i * 16 + 14] - c.z));
    im.geometry.boundingSphere = new THREE.Sphere(c, d + r);
    im.frustumCulled = true;
  };
  /* 同一材质给普通网格和实例化网格轮流用，three.js 每次都要重新比对着色器，各用一份就没有这笔开销 */
  const twin = m => {
    const c = m.clone();
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    return c;
  };
  /* 合并静态几何，减少绘制次数 */
  const merge = L => {
    let nv = 0,
      ni = 0;
    for (const g of L) {
      nv += g.attributes.position.count;
      ni += g.index.count;
    }
    const p = new Float32Array(nv * 3),
      n = new Float32Array(nv * 3),
      u = new Float32Array(nv * 2),
      x = new Uint32Array(ni),
      oc = L[0].attributes.oc ? new Float32Array(nv) : null;
    let a = 0,
      b = 0;
    for (const g of L) {
      if (oc) oc.set(g.attributes.oc.array, a);
      p.set(g.attributes.position.array, a * 3);
      n.set(g.attributes.normal.array, a * 3);
      u.set(g.attributes.uv.array, a * 2);
      const I = g.index.array;
      for (let i = 0; i < I.length; i++) x[b + i] = I[i] + a;
      a += g.attributes.position.count;
      b += I.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(u, 2));
    if (oc) g.setAttribute("oc", new THREE.BufferAttribute(oc, 1));
    g.setIndex(new THREE.BufferAttribute(x, 1));
    return g;
  };

  /* 有维修区的关卡：右侧护墙在通道进出口断开，通道范围内的灯柱和路牌挪到左边。没有维修区的关卡原样返回 */
  P0.wallSeg = function (a, b, s) {
    const P = this.pit,
      T = this.T;
    if (!P || s < 0) return [[a, b]];
    const out = [];
    let o = null;
    for (let i = a; i <= b; i++) {
      const c = P.isCut(P.z(i * T.ds));
      if (!c && o == null) o = i;
      if ((c || i === b) && o != null) {
        const e = c ? i - 1 : i;
        if (e > o) out.push([o, e]);
        o = null;
      }
    }
    return out;
  };
  P0.inPit = function (i, s) {
    const P = this.pit;
    return !!P && s > 0 && P.on(P.z(i * this.T.ds));
  };
  P0.buildWalls = function () {
    const T = this.T,
      id = this.level.track,
      X = this.X,
      q = this.q,
      night = !!this.E.night,
      grp = (this.wallG = new THREE.Group());
    // 横幅：只有赛道与地名，没有赞助商
    const P = PAL[id],
      c = G.canvas(2048, 640),
      g = c.getContext("2d");
    P.forEach((p, i) => {
      const y = i * 128;
      g.fillStyle = p[0];
      g.fillRect(0, y, 2048, 128);
      g.fillStyle = p[1];
      g.font = "700 84px " + FONT;
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (let k = 0; k < 2; k++) g.fillText(WORD[id][i], 512 + k * 1024, y + 60);
      g.globalAlpha = 0.85;
      for (let k = 0; k < 2; k++) g.fillRect(k * 1024 + 8, y + 108, 1008, 7);
      g.globalAlpha = 1;
    });
    const bt = (this.tBan = G.canvasTex(c, { aniso: q.aniso }));
    const U = { tB: { value: bt }, tCC: { value: X.concC }, tCN: { value: X.concN } };
    // 三波形钢护栏的截面 [突出, 高度]
    const prof = [];
    for (let k = 0; k < 3; k++) {
      const y = 0.1 + k * 0.31;
      prof.push(
        [0.0, y],
        [0.045, y + 0.035],
        [0.055, y + 0.075],
        [0.012, y + 0.115],
        [0.0, y + 0.145],
        [0.012, y + 0.175],
        [0.055, y + 0.215],
        [0.045, y + 0.255],
        [0.0, y + 0.29],
      );
    }
    const steel = this.std(
      { metalness: 1, roughness: 0.5, side: THREE.DoubleSide },
      s => {
        s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec2 vK;").replace(BV, BV + "\nvK=uv;");
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tMac;uniform float uWet;varying vec2 vK;")
          .replace(
            CF,
            "vec3 m=texture2D(tMac,vK*vec2(1.7,.23)).rgb,m2=texture2D(tMac,vK*vec2(.3,2.1)).rgb;vec3 col=vec3(.46,.47,.47)*(.72+.45*m.g);float jo=sst(.02,.008,abs(fract(vK.y/4.)-.5)*4.);col*=1.-.55*jo;float rust=sst(.66,.86,m2.b*.6+m.r*.4);col=mix(col,vec3(.17,.085,.04),rust*.55);float gm=sst(.30,.05,vK.x);col=mix(col,vec3(.10,.085,.065),gm*.7);diffuseColor.rgb=col;",
          )
          .replace(RF, "float roughnessFactor=mix(.42+.25*m.b+.25*rust,.28,uWet*.7);")
          .replace("#include <metalnessmap_fragment>", "float metalnessFactor=1.-.75*max(rust*.8,gm*.7);");
      },
      "steel",
    );
    const ban = this.std(
      { roughness: 0.55, side: THREE.DoubleSide },
      s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = s.vertexShader.replace(VC, VC + "\nattribute float aB;varying vec3 vK;").replace(BV, BV + "\nvK=vec3(uv,aB);");
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tB,tMac;uniform float uWet;varying vec3 vK;")
          .replace(
            CF,
            "float bi=floor(vK.z+.5);vec3 m=texture2D(tMac,vK.xy*vec2(.13,.6)).rgb,m2=texture2D(tMac,vK.xy*vec2(.9,.12)).rgb;vec2 u=vec2(vK.x/8.6,(bi+1.-clamp(vK.y,.01,.99))/5.);vec3 col=texture2D(tB,u).rgb*.80;float sd=sst(.02,.006,fract(vK.x/4.3));col*=1.-.4*sd;col*=.80+.28*m.g;col=mix(col,vec3(.12,.105,.085),sst(.42,.0,vK.y)*(.35+.5*m2.r)*.75);col=mix(col,vec3(.05),sst(.62,.85,m2.g)*sst(.5,.1,vK.y)*.5);diffuseColor.rgb=col;",
          )
          .replace(RF, "float roughnessFactor=mix(.5+.25*m.b,.22,uWet*.8);")
          .replace(NF, "normal=normalize(normal+(viewMatrix*vec4((m.r-.5)*.10,(m2.b-.5)*.08,(m.b-.5)*.10,0.)).xyz);");
      },
      "ban",
    );
    const conc = (this.conc = this.std(
      { roughness: 0.85 },
      s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = s.vertexShader
          .replace(VC, VC + "\nvarying vec3 vW;varying vec3 vWn;")
          .replace(
            BV,
            BV +
              "\n{mat4 mm=modelMatrix;\n#ifdef USE_INSTANCING\nmm=modelMatrix*instanceMatrix;\n#endif\nvW=(mm*vec4(position,1.)).xyz;vWn=mat3(mm)*normal;}",
          );
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tCC,tCN,tMac;uniform float uWet;varying vec3 vW,vWn;")
          .replace(
            CF,
            "vec3 an=abs(vWn);vec2 cu=an.y>max(an.x,an.z)?vW.xz:an.x>an.z?vW.zy:vW.xy;vec3 col=texture2D(tCC,cu/3.1).rgb;vec3 m=texture2D(tMac,cu/13.).rgb;col*=.75+.4*m.g;col*=mix(1.,.6,uWet*(.5+.6*m.r));vec3 cn=texture2D(tCN,cu/3.1).rgb;diffuseColor.rgb*=col*1.3;",
          )
          .replace(RF, "float roughnessFactor=mix(.86,.42,uWet);")
          .replace(NF, "normal=normalize(normal+(viewMatrix*vec4((cn.x-.5)*.5,(cn.y-.5)*.5,(cn.x-.5)*.3,0.)).xyz);");
      },
      "conc",
    ));
    const metal = (this.metal = this.std({ color: 0x8d9296, metalness: 0.9, roughness: 0.45 }, null, "met")),
      metalI = (this.metalI = twin(metal)),
      cable = (this.cable = this.std({ color: 0x55595c, metalness: 0.8, roughness: 0.5, side: THREE.DoubleSide }, null, "met"));
    // 围网
    const fc = G.canvas(256, 256),
      fg = fc.getContext("2d");
    fg.clearRect(0, 0, 256, 256);
    fg.strokeStyle = "rgba(168,172,174,1)";
    fg.lineWidth = 3;
    for (let i = 0; i <= 256; i += 32) {
      fg.beginPath();
      fg.moveTo(i, 0);
      fg.lineTo(i, 256);
      fg.stroke();
      fg.beginPath();
      fg.moveTo(0, i);
      fg.lineTo(256, i);
      fg.stroke();
    }
    {
      const im = fg.getImageData(0, 0, 256, 256),
        d = im.data;
      for (let i = 0; i < d.length; i += 4)
        if (d[i + 3] < 20) {
          d[i] = d[i + 1] = d[i + 2] = 150;
          d[i + 3] = Math.max(d[i + 3], 1);
        }
      fg.putImageData(im, 0, 0);
    }
    const ft = (this.tFen = G.canvasTex(fc, { aniso: q.aniso }));
    const fm = noA(
      this.std(
        {
          map: ft,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          forceSinglePass: true,
          metalness: 0.4,
          roughness: 0.6,
          color: night ? 0x9a9a9a : 0x777777,
        },
        s => {
          s.fragmentShader = s.fragmentShader.replace("#include <alphatest_fragment>", "diffuseColor.a=clamp(diffuseColor.a*.6,0.,.55);");
        },
        "fen",
      ),
    );
    const vs = (a, b, W, s, y0, y1, off) => {
      const g = this.strip(a, b, i => [
          [s * (W[i] + off), y0],
          [s * (W[i] + off), y1],
        ]),
        u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, -u.getY(i) * s, i & 1);
      return g;
    };
    const kindAt = (a, s) => {
      const h = Math.floor(a / 24) * 7 + (s > 0 ? 3 : 0),
        n = Math.min(a, T.N - a);
      if (n < 70) return 1;
      return h % 5 < (id === "yas" ? 4 : 2) ? 1 : 0;
    };
    const post = [],
      o = {};
    this.chunks(24, (a, b) => {
      for (const s of [-1, 1])
        for (const [p, e] of this.wallSeg(a, b, s)) {
          const W = s < 0 ? T.wl : T.wr;
          if (kindAt(a, s)) {
            // 混凝土墙 + 横幅
            const g = vs(p, e, W, s, -0.15, 0.98, 0),
              n = g.attributes.uv.count;
            g.setAttribute("aB", new THREE.BufferAttribute(new Float32Array(n).fill((Math.floor(a / 24) * 3 + (s > 0 ? 1 : 0)) % 5), 1));
            const m = new THREE.Mesh(g, ban);
            m.castShadow = m.receiveShadow = true;
            grp.add(m);
            const t = new THREE.Mesh(
              this.strip(p, e, i =>
                [
                  [s * W[i], 0.98],
                  [s * (W[i] + 0.26), 0.98],
                ].sort((x, y) => x[0] - y[0]),
              ),
              conc,
            );
            t.receiveShadow = true;
            grp.add(t);
          } else {
            const g = this.strip(p, e, i => prof.map(([d, y]) => [s * (W[i] - d), y, y]));
            const m = new THREE.Mesh(g, steel);
            m.castShadow = m.receiveShadow = true;
            grp.add(m);
            for (let i = p; i < e; i++)
              for (const h of [0, 0.5]) {
                T.pos((i + h) * T.ds, s * (W[i] + 0.09), o);
                post.push([o.x, o.y + 0.45, o.z, o.psi, 1.25, 0.1]);
              }
          }
          const mid = T.w((a + b) >> 1),
            ns = Math.min(mid, T.N - mid) < 110;
          if (ns || ((a / 24) | 0) % 5 !== 2) {
            const g = vs(p, e, W, s, 0.92, 3.6, 0.3),
              u = g.attributes.uv;
            for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i), u.getY(i) * 2.7);
            const f = new THREE.Mesh(g, fm);
            f.renderOrder = 6;
            grp.add(f);
            for (let i = p; i < e; i++) {
              T.pos(i * T.ds, s * (W[i] + 0.34), o);
              post.push([o.x, o.y + 1.8, o.z, o.psi, 3.8, 0.075]);
            }
            const cb = [1.55, 2.25, 2.95, 3.58].map(y =>
              this.strip(p, e, i => [
                [s * (W[i] + 0.29), y - 0.009],
                [s * (W[i] + 0.29), y + 0.009],
              ]),
            );
            grp.add(new THREE.Mesh(merge(cb), cable));
          }
        }
    });
    {
      const M = new THREE.Matrix4(),
        Q = new THREE.Quaternion(),
        Y = new THREE.Vector3(0, 1, 0),
        bx = new THREE.BoxGeometry(1, 1, 1),
        by = {};
      for (const p of post) {
        const k = Math.floor(p[0] / 160) + "_" + Math.floor(p[2] / 160);
        (by[k] = by[k] || []).push(p);
      }
      for (const k in by) {
        const A = by[k],
          im = new THREE.InstancedMesh(bx.clone(), metalI, A.length);
        A.forEach((p, i) => {
          Q.setFromAxisAngle(Y, -p[3]);
          M.compose(new THREE.Vector3(p[0], p[1], p[2]), Q, new THREE.Vector3(p[5], p[4], p[5]));
          im.setMatrixAt(i, M);
        });
        sphere(im, 3);
        im.castShadow = q.hi;
        grp.add(im);
      }
    }
    // 弯道外侧轮胎墙：真实轮胎截面，外面包一层输送带
    const tg = new THREE.TorusGeometry(0.235, 0.105, q.hi ? 8 : 5, q.hi ? 16 : 10);
    tg.rotateX(Math.PI / 2);
    const tmt = this.std(
        { color: 0x0d0d0e, roughness: 0.82 },
        s => {
          s.fragmentShader = s.fragmentShader
            .replace(VC, VC + "\nuniform float uWet;")
            .replace(RF, "float roughnessFactor=mix(.82,.3,uWet);");
        },
        "tw",
      ),
      mm = new THREE.Matrix4();
    const belt = this.std(
      { roughness: 0.7, side: THREE.DoubleSide, vertexColors: true },
      s => {
        s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec2 vK;").replace(BV, BV + "\nvK=uv;");
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tMac;uniform float uWet;varying vec2 vK;")
          .replace(
            CF,
            CF +
              "\nvec3 m=texture2D(tMac,vK*vec2(.6,.11)).rgb;diffuseColor.rgb*=.62+.5*m.g;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.09,.075),sst(.4,.0,vK.x)*.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02),sst(.60,.78,m.b)*.6);",
          )
          .replace(RF, "float roughnessFactor=mix(.72,.22,uWet);");
      },
      "belt",
    );
    const bc = [new THREE.Color(P[0][0]).convertSRGBToLinear(), new THREE.Color(0xd8d8d2).convertSRGBToLinear()];
    this.chunks(16, (a, b) => {
      const A = [];
      for (let i = a; i < b; i++) {
        if (T.corner[i] < 0.55) continue;
        const s = T.k[i] > 0 ? -1 : 1;
        if (this.inPit(i, s)) continue;
        const W = s < 0 ? T.wl : T.wr;
        for (let k = 0; k < 6; k++) for (let h = 0; h < 5; h++) A.push([i * T.ds + k * 0.68, s * (W[i] - 0.48), 0.1 + h * 0.205]);
      }
      if (!A.length) return;
      const im = new THREE.InstancedMesh(tg.clone(), tmt, A.length);
      A.forEach((p, i) => {
        T.pos(p[0], p[1], o);
        mm.makeTranslation(o.x, o.y + p[2], o.z);
        im.setMatrixAt(i, mm);
      });
      sphere(im, 1);
      im.receiveShadow = true;
      im.castShadow = q.hi;
      im.userData.near = q.hi ? 200 : 90;
      im.userData.c = im.geometry.boundingSphere.center;
      this.near.push(im);
      grp.add(im);
      const sg = T.k[c] > 0 ? -1 : 1,
        W = sg < 0 ? T.wl : T.wr;
      if (T.corner[T.w(a)] > 0.55 && T.corner[T.w(b)] > 0.55 && !this.inPit(a, sg) && !this.inPit(b, sg)) {
        const g = this.strip(a, b, i => [
            [sg * (W[i] - 0.84), 0.0, 0],
            [sg * (W[i] - 0.85), 0.5, 0.5],
            [sg * (W[i] - 0.82), 1.05, 1],
          ]),
          n = g.attributes.position.count,
          cl = new Float32Array(n * 3),
          k = bc[Math.floor(a / 16) & 1];
        for (let i = 0; i < n; i++) cl.set([k.r * 0.8, k.g * 0.8, k.b * 0.8], i * 3);
        g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
        const m = new THREE.Mesh(g, belt);
        m.castShadow = m.receiveShadow = true;
        grp.add(m);
      }
    });
    this.scene.add(grp);
  };

  /* 植被公告板：贴图自带离线算好的明暗，实时补上太阳和雾 */
  P0.foliage = function (tex, ntex, o) {
    const E = this.E,
      fog = this.scene.fog,
      U = Object.assign(
        {
          tC: { value: tex },
          tN: { value: ntex },
          uL: { value: new THREE.Color(...o.amb) },
          uS: { value: new THREE.Color(...E.sunC) },
          uSd: { value: this.sunDir },
          uBend: { value: o.bend || 0 },
          uGain: { value: o.gain || 1.6 },
          fogColor: { value: fog.color },
          fogDensity: {
            get value() {
              return fog.density;
            },
            set value(v) {},
          },
        },
        this.U,
        G.FOG,
      );
    const m = new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.DoubleSide,
      fog: false,
      defines: Object.assign(
        { USE_FOG: 1, CELLS: (o.cells || 4).toFixed(1) },
        o.bill ? { BILL: 1 } : {},
        o.tuft ? { TUFT: 1 } : {},
        E.sunC[0] > 0 ? { SUNL: 1 } : {},
      ),
      vertexShader: `attribute vec4 iA,iB;varying vec2 vUv2;varying vec3 vFogV,vB;uniform float uTime,uBend;void main(){vec3 c=iA.xyz;vec3 toC=cameraPosition-c;toC.y=0.;
#ifdef BILL
vec3 f=normalize(toC);
#else
vec3 f=vec3(sin(iB.x),0.,cos(iB.x));
#endif
vec3 rt=vec3(f.z,0.,-f.x);float fl=iB.w>.5?-1.:1.;float sw=(sin(uTime*2.1+c.x*.7+c.z*.4)+.5*sin(uTime*4.3+c.x))*uBend*uv.y*uv.y;vec3 p=c+rt*(position.x*iA.w+sw)+vec3(0.,position.y*iB.y,0.);vB=vec3(f.x,f.z,fl);vUv2=vec2((iB.z+(fl>0.?uv.x:1.-uv.x))/CELLS,1.-uv.y);vFogV=cameraPosition-p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        G.GLSL +
        THREE.ShaderChunk.fog_pars_fragment +
        `
uniform sampler2D tC,tN;uniform vec3 uL,uS,uSd;uniform float uWet,uGain;varying vec2 vUv2;varying vec3 vB;void main(){vec4 c=texture2D(tC,vUv2);float a=(c.a-.42)/max(fwidth(c.a),.0001)+.5;
#ifdef TUFT
a*=sst(1.,.62,vUv2.y+.25*fract(vUv2.x*91.7));
#endif
if(a<.05)discard;vec3 al=c.rgb*uGain;
#ifdef TUFT
al=mix(al,vec3(dot(al,vec3(.34))),.12)*vec3(1.12,1.,.80);
#endif
vec3 col=al*uL;
#ifdef SUNL
vec3 n=texture2D(tN,vUv2).rgb*2.-1.;n.x*=vB.z;vec3 rt=vec3(vB.y,0.,-vB.x),f=vec3(vB.x,0.,vB.y);vec3 N=normalize(rt*n.x+vec3(0.,n.y,0.)+f*n.z);float nl=dot(N,uSd);float occ=sst(.02,.20,dot(al,vec3(.33)));
#ifdef TUFT
nl=mix(max(nl,0.),uSd.y,.75)*1.5;occ=.7+.3*occ;
#endif
col+=al*uS*(max(nl,0.)*.55+max(-nl,0.)*.16*(.5+.5*max(dot(-f,uSd),0.)))*.62*(.35+.65*occ);
#endif
col*=mix(1.,.72,uWet);gl_FragColor=vec4(fogApply(col),clamp(a,0.,1.));}`,
    });
    m.alphaToCoverage = this.q.msaa > 0;
    return m;
  };
  /* A: [x,y,z,宽,偏航,高,格,翻转]，按区块实例化 */
  P0.cards = function (mat, A, cell, geo) {
    const by = {};
    for (const a of A) {
      const k = Math.floor(a[0] / cell) + "_" + Math.floor(a[2] / cell);
      (by[k] = by[k] || []).push(a);
    }
    const out = [];
    for (const k in by) {
      const B = by[k],
        g = new THREE.InstancedBufferGeometry();
      g.index = geo.index;
      g.setAttribute("position", geo.attributes.position);
      g.setAttribute("uv", geo.attributes.uv);
      const p = new Float32Array(B.length * 4),
        q = new Float32Array(B.length * 4);
      let cx = 0,
        cy = 0,
        cz = 0;
      B.forEach((b, i) => {
        p.set([b[0], b[1], b[2], b[3]], i * 4);
        q.set([b[4], b[5], b[6], b[7]], i * 4);
        cx += b[0];
        cy += b[1];
        cz += b[2];
      });
      g.setAttribute("iA", new THREE.InstancedBufferAttribute(p, 4));
      g.setAttribute("iB", new THREE.InstancedBufferAttribute(q, 4));
      g.instanceCount = B.length;
      const c = new THREE.Vector3(cx / B.length, cy / B.length, cz / B.length);
      g.boundingSphere = new THREE.Sphere(c, cell * 0.75 + 14);
      const m = new THREE.Mesh(g, mat);
      m.userData.c = c;
      out.push(m);
    }
    return out;
  };

  P0.buildScenery = function () {
    const T = this.T,
      E = this.E,
      id = this.level.track,
      R = this.rnd,
      o = {},
      X = this.X,
      q = this.q,
      grp = (this.sceneryG = new THREE.Group()),
      night = !!E.night,
      yas = id === "yas";
    const M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      Y = new THREE.Vector3(0, 1, 0),
      P = new THREE.Vector3(),
      S = new THREE.Vector3();
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    const skyA = night ? [0.42, 0.4, 0.4] : E.rain ? [0.95, 1.0, 1.0] : [1.0, 1.02, 1.05];
    // 先放看台和维修区，树避开它们
    this.obst = [];
    this.buildStands(grp);
    this.buildPits(grp);
    if (this.pit) this.pitObst();
    const free = (x, z) => {
      for (const b of this.obst) if ((b[0] - x) ** 2 + (b[1] - z) ** 2 < b[2] * b[2]) return false;
      return true;
    };
    // 树
    const HT = { interlagos: [16.8, 13.7, 18.5, 5.4], silverstone: [12.4, 12.9, 13.5, 5.6], yas: [8.35, 8.4, 8.2] }[id],
      tm = this.foliage(X.treeC, X.treeN, { cells: yas ? 3 : 4, amb: skyA, bend: 0.1, bill: true }),
      A = [];
    const pick = () => (yas ? (R() * 3) | 0 : [0, 0, 1, 1, 2, 3][(R() * 6) | 0]),
      put = (x, z, k, s) => {
        const h = HT[k] * s;
        A.push([x, this.height(x, z) - 0.15, z, h * 0.75 * (0.82 + R() * 0.5), 0, h, k, R() < 0.5 ? 1 : 0]);
        if (!yas && k < 3 && R() < 0.55) {
          const b = HT[3] * (0.6 + R() * 0.6),
            bx = x + (R() - 0.5) * 7,
            bz = z + (R() - 0.5) * 7;
          if (this.clear(bx, bz, 24)) A.push([bx, this.height(bx, bz) - 0.3, bz, b * 0.95, 0, b, 3, R() < 0.5 ? 1 : 0]);
        }
      };
    const cnt = Math.round((yas ? 460 : 2100) * q.trees);
    for (let n = 0, tr = 0; n < cnt && tr < cnt * 5; tr++) {
      const i = (R() * T.N) | 0,
        s = R() < 0.5 ? -1 : 1,
        W = s < 0 ? T.wl : T.wr,
        d = W[i] + 10 + Math.pow(R(), 1.7) * (yas ? 40 : 230),
        x = T.x[i] - T.tz[i] * s * d,
        z = T.z[i] + T.tx[i] * s * d;
      if (!yas && G.noise.n2(x / 60 + 90, z / 60 + 90, 512, 512) < 0.4) continue;
      if (!this.clear(x, z, 25) || !free(x, z)) continue;
      put(x, z, pick(), 0.7 + R() * 0.55);
      n++;
    }
    if (!yas) {
      const B = this.bounds,
        far = Math.round(1500 * q.trees);
      for (let n = 0; n < far; n++) {
        const x = G.lerp(B.x0 + 60, B.x1 - 60, R()),
          z = G.lerp(B.z0 + 60, B.z1 - 60, R());
        if (G.noise.n2(x / 110 + 30, z / 110 + 30, 512, 512) < 0.52 || !this.clear(x, z, 120)) continue;
        put(x, z, pick(), 0.8 + R() * 0.6);
      }
    }
    for (const m of this.cards(tm, A, 240, quad)) grp.add(m);
    // 路边草丛
    if (!yas && q.grass) {
      const B = [],
        per = Math.max(1, Math.round(q.grass / 26)),
        gm = this.foliage(X.tuftC, X.tuftN, { cells: 4, amb: skyA.map(v => v * 1.05), bend: 0.03, gain: 1.75, tuft: true });
      this.chunks(6, (a, b) => {
        for (let k = 0; k < per; k++) {
          const i = T.w(a + ((R() * (b - a)) | 0)),
            s = R() < 0.5 ? -1 : 1,
            W = s < 0 ? T.wl : T.wr;
          if (this.runAt(i) > 0.3 || this.inPit(i, s)) continue;
          const d0 = T.hw[i] + 1.5,
            sp = W[i] - d0;
          if (sp < 1) continue;
          const e = R() < 0.3 ? sp - R() * 0.5 : Math.pow(R(), 1.6) * sp * 0.98;
          if (id === "interlagos" && T.corner[i] > 0.6 && e > 2.6 && e < sp - 0.6) continue;
          T.pos((i + R()) * T.ds, s * (d0 + e), o);
          const tall = e > sp - 0.7,
            c = tall ? 2 : R() < 0.6 ? 0 : R() < 0.7 ? 3 : 1,
            z = tall ? 0.8 + R() * 0.5 : 0.26 + R() * 0.3;
          B.push([o.x, o.y - (tall ? 0.11 : 0.07), o.z, tall ? z : z * 1.7, R() * 6.28, z, c, R() < 0.5 ? 1 : 0]);
        }
      });
      for (const m of this.cards(gm, B, 40, quad)) {
        m.userData.near = q.hi ? 95 : 60;
        this.near.push(m);
        grp.add(m);
      }
    }
    // 城市与远处建筑
    if (id !== "silverstone") {
      const wc = G.canvas(512, 512),
        wg = wc.getContext("2d"),
        r2 = G.rng(21);
      wg.fillStyle = night ? "#0c0f16" : "#8b8f8e";
      wg.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 24; x++) {
          const v = r2();
          wg.fillStyle = night
            ? v < 0.34
              ? ["#c9a468", "#b98f4c", "#8fa8c4", "#e0c48c"][(r2() * 4) | 0]
              : "#141a26"
            : v < 0.5
              ? "#4b5357"
              : v < 0.8
                ? "#5d666a"
                : "#788184";
          wg.fillRect(x * 21.3 + 3, y * 16 + 4, 14, 8);
          if (!night) {
            wg.fillStyle = "rgba(60,55,48,.25)";
            wg.fillRect(x * 21.3, y * 16 + 12, 21, 2);
          }
        }
      const wt = (this.tWin = G.canvasTex(wc, { aniso: 4 })),
        bm = (this.bm = this.std(
          {
            map: wt,
            roughness: 0.7,
            metalness: 0,
            emissive: night ? 0xffffff : 0,
            emissiveMap: night ? wt : null,
            emissiveIntensity: night ? 0.55 : 0,
          },
          null,
          "bld" + (night ? 1 : 0),
        )),
        n = yas ? 130 : 420,
        B = this.bounds,
        cx = (B.x0 + B.x1) / 2,
        cz = (B.z0 + B.z1) / 2,
        im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), twin(bm), n);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283,
          d = (yas ? 980 : 760) + R() * 700,
          h = 12 + Math.pow(R(), 2.6) * (yas ? 170 : 105),
          w = 11 + R() * 15;
        Q.setFromAxisAngle(Y, R() * 3);
        M.compose(P.set(cx + Math.cos(a) * d, h / 2 - 14, cz + Math.sin(a) * d * 1.15), Q, S.set(w, h, w * (0.6 + R() * 0.8)));
        im.setMatrixAt(i, M);
        const t = 0.35 + R() * 0.5;
        im.setColorAt(i, new THREE.Color(t, t * (0.93 + R() * 0.07), t * (0.84 + R() * 0.14)));
      }
      im.frustumCulled = false;
      grp.add(im);
    }
    if (yas) this.buildHotel(grp);
    if (night) this.buildLamps(grp);
    this.scene.add(grp);
    this.buildBoards();
  };

  /* 看台截面里挡光的东西：台阶、前后墙、顶棚，还有每排观众的身体（漏两成光） */
  const standVis = (W, rowN, cov) => {
    const S = [],
      top = 1.7 + rowN * 0.46,
      depth = rowN * 0.85 + 0.6;
    for (let r = 0; r < rowN; r++) {
      const y = 1.7 + r * 0.46,
        z = -0.6 - r * 0.85;
      S.push([z + 0.425, y, z - 0.425, y], [z + 0.425, y - 0.46, z + 0.425, y], [z + 0.05, y, z + 0.05, y + 1.1, 0.2, 0.05]);
    }
    S.push([0, 0, 0, 1.7], [-depth - 0.2, 0, -depth - 0.2, top + (cov ? 4.6 : 1.1)]);
    if (cov) {
      const half = (depth + 3.4) / 2,
        c = Math.cos(0.1) * half,
        s = Math.sin(0.1) * half,
        z = -depth / 2 + 0.9;
      S.push([z - c, top + 4.3 + s, z + c, top + 4.3 - s, 0, 0.035]);
    }
    return G.skyVis(S, W.q.hi ? 96 : 40, W.E);
  };
  P0.buildStands = function (grp) {
    const T = this.T,
      id = this.level.track,
      L = T.len,
      X = this.X,
      wet = this.level.wet > 0,
      o = {},
      R = this.rnd,
      conc = this.conc,
      metal = this.metal,
      rows = wet ? 1 : 2;
    // 每排观众一条竖立的贴图带，逐排抬高，和真实看台一样有纵深
    const cm = this.std(
      { roughness: 0.8, side: THREE.DoubleSide },
      s => {
        s.uniforms.tCr = { value: X.crowd };
        s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec2 vK;").replace(BV, BV + "\nvK=uv;");
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tCr;uniform float uNight;varying vec2 vK;")
          .replace(
            CF,
            "vec4 cr=texture2D(tCr,vK);if(cr.a<.4)discard;vec3 cc=cr.rgb;float cl=dot(cc,vec3(.3,.6,.1));diffuseColor.rgb=mix(vec3(cl),cc,.62)*.85;",
          )
          .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*uNight*.30;")
          .replace(NF, "normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz*.8+normal*.4);");
      },
      "crowd",
    );
    const roof = (this.roofM = this.std(
        { color: id === "silverstone" ? 0xc9cdd0 : 0xa8adb0, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide },
        null,
        "met",
      )),
      parts = {};
    const ocs = {},
      stand = (s0, side, len, rowN, cov) => {
        const n = Math.max(1, Math.round(len / 16)),
          OC = (ocs[rowN + "," + cov] = ocs[rowN + "," + cov] || []);
        const vis = (OC.vis = OC.vis || standVis(this, rowN, cov));
        for (let u = 0; u < n; u++) {
          const s = s0 + u * 16,
            ii = T.w(Math.round(s / T.ds)),
            W = side < 0 ? T.wl : T.wr,
            d = W[ii] + 5.5;
          T.pos(s, side * d, o);
          const cx = o.x + Math.cos(o.psi) * side * rowN * 0.45,
            cz = o.z + Math.sin(o.psi) * side * rowN * 0.45;
          if (!this.clear(cx, cz, 17)) continue;
          this.obst.push([cx, cz, 19]);
          const mt = new THREE.Matrix4().makeRotationY(-o.psi + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
          mt.setPosition(o.x, o.y - 0.3, o.z);
          let oi = 0;
          const dp = 0.85,
            rh = 0.46,
            kk = Math.floor(o.x / 260) + "_" + Math.floor(o.z / 260);
          const add = (ge, m, k, x, y, z, rx) => {
            const e = new THREE.Matrix4().makeRotationX(rx || 0);
            e.setPosition(x, y, z);
            ge.applyMatrix4(e);
            if (OC[oi]) ge.setAttribute("oc", new THREE.BufferAttribute(OC[oi], 1));
            else OC[oi] = G.setOc(ge, vis, k === "p" ? [0, 0.55, 0.83] : null);
            oi++;
            ge.applyMatrix4(mt);
            k += kk;
            (parts[k] = parts[k] || { m, l: [] }).l.push(ge);
          };
          for (let r = 0; r < rowN; r++) {
            const y = 1.7 + r * rh,
              z = -0.6 - r * dp;
            add(new THREE.BoxGeometry(16, rh + 0.1, 0.1), conc, "c", 0, y - rh / 2, z + 0.42);
            add(new THREE.PlaneGeometry(16, dp), conc, "c", 0, y, z, -Math.PI / 2);
            const pl = new THREE.PlaneGeometry(15.6, 1.78),
              a = pl.attributes.uv,
              off = R(),
              rr = rows === 2 ? (R() < 0.5 ? 0 : 0.5) : 0;
            for (let i = 0; i < 4; i++) a.setXY(i, off + a.getX(i) * (15.6 / 9.92), rr + (1 - a.getY(i)) / rows);
            add(pl, cm, "p", 0, y + 0.87, z + 0.05);
          }
          const hg = 1.7 + rowN * rh,
            dep = rowN * dp + 0.6,
            bh = hg + (cov ? 4.6 : 1.1);
          add(new THREE.BoxGeometry(16, 1.7, 0.25), conc, "c", 0, 0.85, 0);
          add(new THREE.BoxGeometry(16, bh, 0.25, 1, 6, 1), conc, "c", 0, bh / 2, -dep - 0.2);
          for (const y of [0.55, 1.0]) add(new THREE.BoxGeometry(16, 0.05, 0.05), metal, "m", 0, 1.7 + y, 0.1);
          for (let x = -8; x <= 6; x += 2) add(new THREE.BoxGeometry(0.05, 1.0, 0.05), metal, "m", x, 2.2, 0.1);
          if (cov) {
            add(new THREE.BoxGeometry(16, 0.16, dep + 3.4, 1, 1, 6), roof, "r", 0, hg + 4.3, -dep / 2 + 0.9, 0.1);
            for (const x of [-7.9, -2.6, 2.6]) {
              add(new THREE.BoxGeometry(0.18, 0.42, dep + 3), metal, "m", x, hg + 4.0, -dep / 2 + 0.9, 0.1);
              add(new THREE.CylinderGeometry(0.13, 0.13, hg + 4.2, 10), metal, "m", x, (hg + 4.2) / 2, -dep * 0.62);
            }
            for (let k = 0; k < 4; k++)
              add(new THREE.BoxGeometry(16, 0.1, 0.1), metal, "m", 0, hg + 4.15 + 0.28 * (k / 3 - 0.5), -dep + (k * dep) / 3 + 0.8);
          }
        }
      };
    const SR = {
      interlagos: [
        [-230, -1, 420, 15, 1],
        [0.1 * L, 1, 90, 10, 0],
        [0.3 * L, 1, 130, 12, 0],
        [0.745 * L, 1, 80, 11, 0],
        [0.86 * L, -1, 260, 12, 1],
      ],
      silverstone: [
        [-150, -1, 260, 13, 1],
        [60, -1, 220, 13, 1],
        [0.335 * L, -1, 110, 12, 0],
        [0.375 * L, -1, 130, 12, 1],
        [0.515 * L, -1, 180, 14, 1],
        [0.65 * L, -1, 140, 11, 0],
        [0.845 * L, -1, 170, 14, 1],
        [0.935 * L, -1, 90, 12, 1],
        [0.965 * L, -1, 120, 13, 1],
      ],
      yas: [
        [-230, -1, 420, 14, 1],
        [0.045 * L, 1, 90, 12, 1],
        [0.235 * L, 1, 190, 15, 1],
        [0.47 * L, -1, 120, 13, 1],
        [0.655 * L, 1, 170, 14, 1],
        [0.8 * L, -1, 70, 11, 1],
      ],
    }[id];
    for (const a of SR) {
      stand(...a);
      const h = 1.7 + a[3] * 0.46 + (a[4] ? 4.6 : 2),
        off = 5.5 + (a[4] ? 0 : a[3] * 0.85);
      this.sides.push({ s: (a[0] + L) % L, len: a[2], side: a[1], h, off });
    }
    for (const k in parts) {
      const m = new THREE.Mesh(merge(parts[k].l), parts[k].m);
      m.castShadow = k[0] !== "p";
      m.receiveShadow = true;
      grp.add(m);
    }
  };

  P0.buildPits = function (grp) {
    const T = this.T,
      id = this.level.track,
      night = !!this.E.night,
      o = {},
      conc = this.conc,
      metal = this.metal,
      c = G.canvas(1024, 384),
      g = c.getContext("2d"),
      r2 = G.rng(5);
    g.fillStyle = "#b9bcbc";
    g.fillRect(0, 0, 1024, 384);
    for (let i = 0; i < 4; i++) {
      const x = i * 256,
        gr = g.createLinearGradient(0, 190, 0, 384);
      gr.addColorStop(0, night ? "#fff2d8" : "#3b4146");
      gr.addColorStop(0.35, night ? "#cdbb98" : "#1c2023");
      gr.addColorStop(1, night ? "#8c8272" : "#0e1012");
      g.fillStyle = gr;
      g.fillRect(x + 16, 190, 224, 194);
      for (let j = 0; j < 14; j++) {
        g.fillStyle = ["#2a3036", "#6b7278", "#a33a2c", "#31465c", "#d9d9d2"][(r2() * 5) | 0];
        const w = 8 + r2() * 26,
          h = 30 + r2() * 80;
        g.globalAlpha = 0.75;
        g.fillRect(x + 22 + r2() * 190, 384 - h, w, h);
      }
      g.globalAlpha = 1;
      g.fillStyle = "#7d8285";
      g.fillRect(x, 0, 256, 8);
      g.fillRect(x + 6, 172, 244, 16);
      for (let j = 0; j < 4; j++) {
        const wg = g.createLinearGradient(0, 40, 0, 150);
        wg.addColorStop(0, night ? "#c9d7e4" : "#7f929c");
        wg.addColorStop(1, night ? "#8ea0b0" : "#3b484f");
        g.fillStyle = wg;
        g.fillRect(x + 12 + j * 60, 40, 52, 112);
      }
      g.fillStyle = "rgba(40,36,30,.35)";
      for (let j = 0; j < 8; j++) g.fillRect(x + r2() * 250, 150 + r2() * 30, 2 + r2() * 3, 40);
    }
    const t = (this.tPit = G.canvasTex(c, { aniso: 8 })),
      gm = this.std(
        {
          map: t,
          roughness: 0.4,
          metalness: 0,
          emissive: night ? 0xffffff : 0,
          emissiveMap: night ? t : null,
          emissiveIntensity: night ? 1.1 : 0,
        },
        null,
        "bld" + (night ? 1 : 0),
      ),
      parts = { g: { m: gm, l: [] }, c: { m: conc, l: [] }, r: { m: this.roofM, l: [] }, m: { m: metal, l: [] } };
    // 截面：楼面、阳台、挑出的屋顶。站在下面能看到多少天空，决定车库门口和窗户有多暗
    const sil = id === "silverstone",
      ra = sil ? 0.16 : 0,
      ry = sil ? 11.4 : 9.4,
      pv = (this.pitVis = G.skyVis(
        [
          [0, 0, 0, 9],
          [-0.1, 4.55, 2.3, 4.55],
          [-4 - 8.5 * Math.cos(ra), ry + 8.5 * Math.sin(ra), -4 + 8.5 * Math.cos(ra), ry - 8.5 * Math.sin(ra), 0, 0.035],
        ],
        this.q.hi ? 128 : 56,
        this.E,
      )),
      PO = [];
    const pit = (s0, side, len) => {
      (this.pitR = this.pitR || []).push([s0, s0 + len]);
      this.sides.push({ s: (s0 + T.len) % T.len, len, side, h: ry + 1, off: 14 });
      for (let s = s0; s < s0 + len; s += 24) {
        const ii = T.w(Math.round(s / T.ds)),
          W = side < 0 ? T.wl : T.wr;
        T.pos(s, side * (W[ii] + 15), o);
        if (!this.clear(o.x, o.z, 21)) continue;
        this.obst.push([o.x + Math.cos(o.psi) * side * 5, o.z + Math.sin(o.psi) * side * 5, 24]);
        const mt = new THREE.Matrix4().makeRotationY(-o.psi + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
        mt.setPosition(o.x, o.y - 0.2, o.z);
        let oi = 0;
        const add = (ge, k, x, y, z, rx) => {
          const e = new THREE.Matrix4().makeRotationX(rx || 0);
          e.setPosition(x, y, z);
          ge.applyMatrix4(e);
          if (PO[oi]) ge.setAttribute("oc", new THREE.BufferAttribute(PO[oi], 1));
          else PO[oi] = G.setOc(ge, pv);
          oi++;
          ge.applyMatrix4(mt);
          parts[k].l.push(ge);
        };
        const pl = new THREE.PlaneGeometry(24, 9, 1, 14),
          u = pl.attributes.uv;
        for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i));
        add(pl, "g", 0, 4.5, 0);
        add(new THREE.BoxGeometry(24, 9, 12), "c", 0, 4.5, -6.05);
        add(new THREE.BoxGeometry(24, 0.3, 2.4, 1, 1, 3), "c", 0, 4.55, 1.1);
        add(new THREE.BoxGeometry(24, 0.35, 17, 1, 1, 8), "r", 0, id === "silverstone" ? 11.4 : 9.4, -4, id === "silverstone" ? 0.16 : 0);
        add(new THREE.PlaneGeometry(24, 13, 1, 8), "c", 0, 0.06, 6.5, -Math.PI / 2);
        for (let x = -12; x < 12; x += 1.5) add(new THREE.BoxGeometry(0.05, 1, 0.05), "m", x, 5.2, 2.2);
        add(new THREE.BoxGeometry(24, 0.06, 0.06), "m", 0, 5.7, 2.2);
      }
    };
    if (id === "interlagos") pit(-150, 1, 300);
    else if (id === "silverstone") pit(-120, 1, 312);
    else pit(-170, 1, 336);
    for (const k in parts)
      if (parts[k].l.length) {
        const m = new THREE.Mesh(merge(parts[k].l), parts[k].m);
        m.castShadow = k !== "g" && !(night && this.pit);
        m.receiveShadow = true;
        grp.add(m);
      }
  };

  P0.buildHotel = function (grp) {
    const T = this.T,
      i0 = T.w(Math.round((0.862 * T.len) / T.ds)),
      ps = Math.atan2(T.tx[i0], -T.tz[i0]),
      g = new THREE.Group();
    g.position.set(T.x[i0], T.y[i0], T.z[i0]);
    g.rotation.y = -ps;
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 24, 48), this.bm);
      b.scale.set(19, 1, 40);
      b.position.set(s * 47, 12, 0);
      g.add(b);
    }
    const br = new THREE.Mesh(new THREE.BoxGeometry(70, 5, 11), this.bm);
    br.position.set(0, 13.5, 0);
    g.add(br);
    // 网壳：菱形钢架，节点带灯
    const p = [],
      c = [],
      N1 = 46,
      N2 = 12,
      at = (i, j) => {
        const a = (i / N1) * Math.PI * 2,
          e = (j / N2) * Math.PI * 0.5;
        return [Math.cos(a) * Math.cos(e) * 74, 9 + Math.sin(e) * 30 + 2 * Math.sin(a * 2 + e * 3), Math.sin(a) * Math.cos(e) * 52];
      };
    for (let j = 0; j < N2; j++)
      for (let i = 0; i < N1; i++) {
        const o = j & 1 ? 0.5 : 0;
        for (const d of [-0.5, 0.5]) {
          p.push(...at(i + o, j), ...at(i + o + d, j + 1));
          const k = 0.5 + 0.5 * Math.sin(i * 0.4 + j * 0.5);
          for (let q = 0; q < 2; q++) c.push(0.1 + 0.28 * k, 0.08 + 0.1 * k, 0.55 + 0.25 * (1 - k));
        }
      }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    lg.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    g.add(
      new THREE.LineSegments(
        lg,
        noA(G.patch(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }), null, "ln")),
      ),
    );
    grp.add(g);
  };

  P0.buildLamps = function (grp) {
    const T = this.T,
      sp = 42,
      n = Math.floor(T.len / sp),
      o = {},
      M = new THREE.Matrix4(),
      q2 = new THREE.Quaternion(),
      P = new THREE.Vector3(),
      S = new THREE.Vector3(1, 1, 1),
      im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.24, 21, 10), this.metalI, n),
      fr = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 1.5, 0.25), this.metalI, n),
      hd = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          vertexShader:
            "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}",
          fragmentShader:
            "varying vec2 u;void main(){vec2 g=fract(u*vec2(5.,2.))-.5;float d=max(abs(g.x)*.9,abs(g.y));float k=smoothstep(.44,.34,d);gl_FragColor=vec4(vec3(1.,.965,.89)*(k*26.+.05),1.);}",
        }),
        n,
      );
    for (let i = 0; i < n; i++) {
      const s = i * sp,
        ii = T.w(Math.round(s / T.ds)),
        sd = i & 1 && !this.inPit(ii, 1) ? 1 : -1,
        W = sd < 0 ? T.wl : T.wr;
      T.pos(s, sd * (W[ii] + 2.8), o);
      M.makeTranslation(o.x, o.y + 10.3, o.z);
      im.setMatrixAt(i, M);
      const nx = -Math.cos(o.psi) * sd,
        nzv = -Math.sin(o.psi) * sd;
      q2.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx * 0.74, -0.67, nzv * 0.74).normalize());
      const ly = o.y + 20.9;
      M.compose(P.set(o.x, ly, o.z), q2, S);
      fr.setMatrixAt(i, M);
      M.compose(P.set(o.x + nx * 0.2, ly - 0.15, o.z + nzv * 0.2), q2, new THREE.Vector3(3.2, 1.35, 1));
      hd.setMatrixAt(i, M);
      const pz = this.pit && this.pit.z(s);
      if (this.pit && i & 1 && pz > this.pit.a - 20 && pz < this.pit.b + 20) {
        T.pos(s, this.pit.nb + 1.5, o);
        this.lamps.push([o.x, o.y + 13, o.z, s]);
      } else this.lamps.push([o.x + nx * 0.3, ly, o.z + nzv * 0.3, s]);
    }
    for (const m of [im, fr, hd]) {
      m.frustumCulled = false;
      grp.add(m);
    }
  };

  P0.buildBoards = function () {
    const T = this.T,
      vp = this.guideV,
      o = {},
      bd = new THREE.Group(),
      mk = txt => {
        const c = G.canvas(256, 256),
          g = c.getContext("2d");
        g.fillStyle = "#e9e9e4";
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = "#141619";
        g.font = "800 132px " + FONT;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(txt, 128, 136);
        g.fillStyle = "rgba(60,52,42,.25)";
        g.fillRect(0, 200, 256, 56);
        return this.std({ map: G.canvasTex(c, { aniso: 8 }), roughness: 0.6, side: THREE.DoubleSide }, null, "bdd");
      },
      bm = { 150: mk("150"), 100: mk("100"), 50: mk("50") },
      bg = new THREE.PlaneGeometry(1.1, 1.1),
      pg = new THREE.BoxGeometry(0.06, 1.4, 0.06);
    {
      const u = bg.attributes.uv;
      for (let i = 0; i < 4; i++) u.setY(i, 1 - u.getY(i));
    }
    let lastB = -999;
    for (let i = 0; i < T.N; i++) {
      const a = vp[T.w(i - 6)],
        b = vp[T.w(i + 24)];
      if (a - b > 17 && vp[i] >= vp[T.w(i + 1)] && vp[T.w(i - 1)] <= vp[i] + 0.3 && (i - lastB) * T.ds > 220) {
        lastB = i;
        let e = i;
        while (vp[T.w(e + 1)] < vp[T.w(e)] - 0.01 && e < i + 60) e++;
        const turn = e * T.ds,
          sd0 = T.at(T.k, turn) > 0 ? -1 : 1;
        for (const d of [150, 100, 50]) {
          const sd = this.inPit(Math.round((turn - d) / T.ds), sd0) ? -1 : sd0;
          const s = turn - d,
            ii = T.w(Math.round(s / T.ds)),
            W = sd < 0 ? T.wl : T.wr;
          T.pos(s, sd * Math.min(W[ii] - 0.3, T.hw[ii] + 5), o);
          const m = new THREE.Mesh(bg, bm[d]);
          m.position.set(o.x, o.y + 1.35, o.z);
          m.rotation.y = -o.psi;
          m.castShadow = true;
          const p = new THREE.Mesh(pg, this.metal);
          p.position.set(o.x - Math.sin(o.psi) * -0.06, o.y + 0.6, o.z - Math.cos(o.psi) * 0.06);
          bd.add(m, p);
        }
      }
    }
    this.scene.add(bd);
  };

  P0.buildStart = function () {
    const T = this.T,
      sc = this.scene,
      o = {},
      E = this.E,
      X = this.X,
      c = G.canvas(512, 128),
      g = c.getContext("2d");
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 16; x++) {
        g.fillStyle = (x + y) & 1 ? "#d4d2ca" : "#1b1c1e";
        g.fillRect(x * 32, y * 32, 32, 32);
      }
    const ct = G.canvasTex(c, { aniso: 16 });
    const paint = (map, col) =>
      noA(
        this.std(
          {
            map: map || null,
            color: col || 0xffffff,
            roughness: 0.6,
            transparent: true,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -4,
            depthWrite: false,
          },
          s => {
            s.uniforms.tAN = { value: X.aspN };
            s.vertexShader = s.vertexShader
              .replace(VC, VC + "\nvarying vec3 vW;")
              .replace(BV, BV + "\nvW=(modelMatrix*vec4(position,1.)).xyz;");
            s.fragmentShader = s.fragmentShader
              .replace(VC, VC + "\n" + G.GLSL + "uniform sampler2D tAN,tMac;uniform float uWet;varying vec3 vW;")
              .replace(
                CF,
                "float ph=texture2D(tAN,vW.xz/2.4).b;float pm=texture2D(tMac,vW.xz/5.).g;diffuseColor.rgb*=.72*mix(1.,.5,uWet);diffuseColor.a*=sst(.10,.5,ph+pm*.45)*.92;",
              )
              .replace(RF, "float roughnessFactor=mix(.65,.14,uWet);");
          },
          "pnt" + (map ? 1 : 0),
        ),
      );
    T.pos(0, 0, o);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(T.hw[0] * 2, 1.4), paint(ct));
    f.rotation.order = "YXZ";
    f.rotation.set(-Math.PI / 2, -o.psi, 0);
    f.position.set(o.x, o.y + 0.018, o.z);
    f.receiveShadow = true;
    sc.add(f);
    // 龙门架：桁架结构
    const gm = this.std({ color: 0x24282c, metalness: 0.7, roughness: 0.45 }, null, "met"),
      w = T.hw[0] + 3.5,
      L = [],
      add = (ge, x, y, z, rz) => {
        const e = new THREE.Matrix4().makeRotationZ(rz || 0);
        e.setPosition(x, y, z);
        ge.applyMatrix4(e);
        L.push(ge);
      };
    for (const s of [-1, 1]) for (const z of [-0.45, 0.45]) add(new THREE.CylinderGeometry(0.11, 0.11, 8, 12), s * w, 4, z);
    for (const y of [6.9, 8]) for (const z of [-0.45, 0.45]) add(new THREE.BoxGeometry(w * 2, 0.12, 0.12), 0, y, z);
    for (let x = -w, k = 0; x < w; x += 1.1, k++)
      for (const z of [-0.45, 0.45]) add(new THREE.BoxGeometry(0.06, 1.56, 0.06), x + 0.55, 7.45, z, (k & 1 ? 1 : -1) * 0.78);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.42, 1.1, 0.3), (i - 2) * 0.62, 6.2, 0.5);
    const gr = new THREE.Group(),
      gt = new THREE.Mesh(merge(L), gm);
    gt.castShadow = true;
    gr.add(gt);
    const bp = new THREE.PlaneGeometry(w * 1.5, 1.0);
    {
      const u = bp.attributes.uv;
      for (let i = 0; i < 4; i++) u.setY(i, 1 - u.getY(i));
    }
    const bf = new THREE.Mesh(
      bp,
      this.std(
        {
          map: ct,
          roughness: 0.6,
          emissive: E.night ? 0xffffff : 0,
          emissiveMap: E.night ? ct : null,
          emissiveIntensity: E.night ? 0.6 : 0,
        },
        null,
        "bld" + (E.night ? 1 : 0),
      ),
    );
    bf.position.set(0, 7.45, 0.54);
    gr.add(bf);
    gr.position.set(o.x, o.y, o.z);
    gr.rotation.y = -o.psi;
    sc.add(gr);
    const wm = (this.gridM = paint(null, 0xd9d7cf));
    for (let i = 0; i < (this.pit ? 22 : 20); i++) {
      const s = -9 - i * 8,
        sd = i & 1 ? 1 : -1;
      T.pos(s, sd * 3.1, o);
      const m = new THREE.Group(),
        a = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.14), wm);
      a.position.z = -2.6;
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.6), wm),
        r = l.clone();
      l.position.set(-1.25, 0, -1.8);
      r.position.set(1.25, 0, -1.8);
      a.rotation.x = l.rotation.x = r.rotation.x = -Math.PI / 2;
      m.add(a, l, r);
      m.position.set(o.x, o.y + 0.015, o.z);
      m.rotation.y = -o.psi;
      m.traverse(e => {
        e.receiveShadow = true;
      });
      sc.add(m);
    }
  };
  /* 把零散的立柱、围网钢索和发车格线按 160 米一块合并，外观不变，少很多次绘制。会动或会隐藏的维修区物件不参与 */
  G.World.prototype.bake = function () {
    const C = new Map(),
      S = this.scene,
      c = new THREE.Vector3(),
      drop = new Set();
    S.updateMatrixWorld(true);
    S.traverse(o => {
      const g = o.geometry;
      if (
        !o.isMesh ||
        o.isInstancedMesh ||
        !(o.material === this.metal || o.material === this.cable || o.material === this.gridM) ||
        !g.index ||
        !g.attributes.uv ||
        !g.attributes.normal ||
        Object.keys(g.attributes).length !== 3
      )
        return;
      for (let q = o; q; q = q.parent) if (!q.visible || q === this.box || q === this.crewFar) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
      const k =
        o.material.uuid +
        ((c.x / 160) | 0) +
        "," +
        ((c.z / 160) | 0) +
        (o.castShadow ? "c" : "") +
        (o.receiveShadow ? "r" : "") +
        o.renderOrder;
      if (!C.has(k)) C.set(k, []);
      C.get(k).push(o);
    });
    for (const L of C.values()) {
      if (L.length < 2) continue;
      const cl = L.map(o => o.geometry.clone().applyMatrix4(o.matrixWorld)),
        m = new THREE.Mesh(merge(cl), L[0].material);
      for (const g of cl) g.dispose();
      m.castShadow = L[0].castShadow;
      m.receiveShadow = L[0].receiveShadow;
      m.renderOrder = L[0].renderOrder;
      for (const o of L) {
        drop.add(o.geometry);
        o.parent.remove(o);
      }
      S.add(m);
    }
    if (drop.size) {
      const keep = new Set();
      S.traverse(o => {
        if (o.geometry) keep.add(o.geometry);
      });
      for (const g of drop) if (!keep.has(g)) g.dispose();
    }
  };
})();
