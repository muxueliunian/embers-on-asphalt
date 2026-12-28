/* 赛道场景（上）：环境、路面、草地、路肩。全部用基于物理的材质，环境光来自当关的天空。 */
"use strict";
(() => {
  const nz = v => {
    const l = Math.hypot(...v);
    return v.map(q => q / l);
  };
  /* 环境。天空亮度已统一到同一尺度；sunC 是太阳（夜关为泛光灯）照度，exp 是相机曝光 */
  G.ENVS = {
    rain08: {
      sky: "rain08",
      scale: 3.4688,
      sun: nz([-0.45, 0.62, 0.35]),
      sunC: [0, 0, 0],
      fog: [0.62, 0.67, 0.7],
      fogD: 0.0025,
      haze: 13,
      ground: [0.115, 0.12, 0.11],
      tl: [0.085, 0.105, 0.085],
      exp: 1.95,
      side: [0.115, 0.12, 0.12],
      rain: 0.62,
      con: 1.62,
      sat: 1.3,
      tint: [1.0, 1.0, 0.99],
      bloom: 0.07,
    },
    sun20: {
      sky: "sun20",
      scale: 10.82,
      sun: nz([0.55, 0.66, 0.42]),
      sunC: [10.6, 9.9, 8.7],
      disc: [9, 8.6, 7.8],
      fog: [0.92, 1.02, 1.12],
      fogSun: [0.55, 0.48, 0.36],
      fogD: 0.00036,
      haze: 20,
      ground: [0.36, 0.36, 0.28],
      tl: [0.16, 0.21, 0.11],
      exp: 0.65,
      side: [0.3, 0.29, 0.27],
      rain: 0,
      con: 1.42,
      sat: 1.32,
      tint: [1.01, 1, 0.985],
      bloom: 0.045,
    },
    rain16: {
      sky: "rain16",
      scale: 2.0156,
      sun: nz([0.3, 0.75, -0.3]),
      sunC: [0, 0, 0],
      fog: [0.7, 0.75, 0.79],
      fogD: 0.0046,
      haze: 9,
      ground: [0.135, 0.14, 0.135],
      tl: [0.13, 0.15, 0.14],
      exp: 2.05,
      side: [0.15, 0.16, 0.165],
      rain: 1,
      con: 1.62,
      sat: 1.28,
      tint: [0.985, 1, 1.02],
      bloom: 0.08,
    },
    night21: {
      sky: "night21",
      scale: 0.24,
      sun: nz([0.35, 0.86, 0.3]),
      sunC: [2.7, 2.62, 2.42],
      fog: [0.04, 0.036, 0.056],
      fogD: 0.0007,
      haze: 26,
      ground: [0.16, 0.155, 0.145],
      tl: [0.05, 0.05, 0.055],
      exp: 1.3,
      side: [0.055, 0.05, 0.06],
      rain: 0,
      con: 1.34,
      sat: 1.22,
      tint: [1, 1, 1],
      bloom: 0.1,
      night: true,
    },
  };
  /* 2026 年和短赛用：晴天的英特拉格斯和银石沿用同一片天空；变天用阴天，雨量和路面湿度由比赛实时给出 */
  Object.assign(G.ENVS, {
    sun26: Object.assign({}, G.ENVS.sun20, { ground: [0.33, 0.34, 0.27], tl: [0.12, 0.16, 0.1], fogD: 0.00045 }),
    sun26s: G.ENVS.sun20,
    cloud26: Object.assign({}, G.ENVS.rain08, { rain: 0, fogD: 0.0008, exp: 1.9, con: 1.5, ground: [0.13, 0.14, 0.12], tl: [0.06, 0.08, 0.07] }), // 阴天，路面是干的
    mixed26: Object.assign({}, G.ENVS.rain08, { rain: 0.85, fogD: 0.0036, exp: 2.08, con: 1.6, ground: [0.085, 0.088, 0.078] }),
  });
  G.canvas =
    G.canvas ||
    ((w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    });
  G.canvasTex = (c, o) => {
    const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height),
      t = new THREE.DataTexture(new Uint8Array(d.data.buffer.slice(0)), c.width, c.height, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = (o && o.aniso) || 4;
    if (!o || o.srgb !== false) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  };
  /* 屏幕空间反射：用上一帧画面做光线步进 */
  const SSR = `
uniform sampler2D tPrev,tPrevD;uniform mat4 uPVP;uniform vec2 uNF;uniform float uSSR;
float plz(float z){z=z*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
vec4 ssr(vec3 P,vec3 R,float rough,float nz){
#if SSRN > 0
 float t=.35+.5*nz,st=.55;vec2 uv=vec2(0.);float hit=0.;float pt=0.;for(int i=0;i<SSRN;i++){vec4 c=uPVP*vec4(P+R*t,1.);if(c.w<.1)break;uv=c.xy/c.w*.5+.5;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;float zs=plz(textureLod(tPrevD,uv,0.).r);float dz=c.w-zs;if(dz>0.&&dz<st*1.6+.5+t*.05){hit=1.;break;}pt=t;t+=st;st*=SSRG;}
 if(hit<.5)return vec4(0.);for(int k=0;k<5;k++){float m=(pt+t)*.5;vec4 c=uPVP*vec4(P+R*m,1.);vec2 u=c.xy/c.w*.5+.5;if(c.w>plz(textureLod(tPrevD,u,0.).r)){t=m;uv=u;}else pt=m;}
 vec4 col=textureLod(tPrev,uv,0.);if(col.a<.03)return vec4(0.);float bl=(rough*.05+.0012)*min(t*.12,1.);vec3 s=min(col.rgb,vec3(24.));float n=1.;for(int k=0;k<6;k++){float a=float(k)*1.0472+nz*6.28;vec4 c=textureLod(tPrev,uv+vec2(cos(a),sin(a)*2.6)*bl*(.5+.5*fract(nz+float(k)*.618)),0.);if(c.a>.03){s+=min(c.rgb,vec3(24.));n+=1.;}}
 vec2 e=abs(uv-.5)*2.;return vec4(s/n,sst(1.,.86,e.x)*sst(1.,.90,e.y)*sst(150.,90.,t)*uSSR);
#else
 return vec4(0.);
#endif
}`;
  const VC = "#include <common>",
    BV = "#include <begin_vertex>",
    CF = "#include <color_fragment>",
    RF = "#include <roughnessmap_fragment>",
    NF = "#include <normal_fragment_maps>",
    AF = "#include <aomap_fragment>";
  /* 天空可见度。看台和维修区楼沿赛道方向很长，截面不变，所以只在截面上判断遮挡：S 是截面里的线段 [z0, y0, z1, y1, 透过率, 反光]，
     对每个点按法线方向的余弦分布投光线，天空按阴天的亮度分布，碰到结构就换成结构自己的微弱反光。
     返回这个点实际收到的环境光占“四周全空”时的比例。开场算一次，写进顶点属性 oc（被挡掉的比例，没有这个属性的物体按 0 处理） */
  G.skyVis = (S, n, E) => {
    const D = [],
      count = n || 64,
      lit = !!(E && E.sunC[0]);
    // 有太阳时，被照亮的地面和前排会往暗处反光，阴天几乎没有
    const ground = !lit ? 0.09 : E.night ? 0.35 : 0.42,
      bounce = lit ? 3.6 : 1;
    const sky = y => (y > 0 ? (1 + 2 * y) * 0.4286 : ground);
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count,
        a = i * 2.399963,
        r = Math.sqrt(u);
      D.push([r * Math.cos(a), Math.sqrt(1 - u), r * Math.sin(a)]);
    }
    /* 一条光线最后看到多亮。x 方向没有遮挡，只看 (y, z) 分量 */
    const trace = (y, z, vy, vz) => {
      let t = 1,
        sum = 0;
      for (const q of S) {
        const ey = q[3] - q[1],
          ez = q[2] - q[0],
          k = vz * ey - vy * ez;
        if (Math.abs(k) < 1e-9) continue;
        const oz = q[0] - z,
          oy = q[1] - y;
        const a = (oz * ey - oy * ez) / k,
          b = (oz * vy - oy * vz) / k;
        if (a <= 0.001 || b < 0 || b > 1) continue;
        const pass = q[4] || 0;
        sum += t * (1 - pass) * (q[5] == null ? 0.045 : q[5]) * bounce;
        t *= pass;
        if (t < 0.02) break;
      }
      return sum + t * sky(vy);
    };
    return (y, z, nx, ny, nz) => {
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      // 以法线为轴的坐标架：a、b 是两条切线
      const flat = Math.abs(ny) < 0.9,
        tx = flat ? nz : 0,
        ty = flat ? 0 : -nz,
        tz = flat ? -nx : ny,
        tl = Math.hypot(tx, ty, tz) || 1;
      const ax = tx / tl,
        ay = ty / tl,
        az = tz / tl,
        by = nz * ax - nx * az,
        bz = nx * ay - ny * ax;
      let seen = 0,
        open = 0;
      y += ny * 0.06;
      z += nz * 0.06;
      for (const d of D) {
        const vy = ay * d[0] + ny * d[1] + by * d[2],
          vz = az * d[0] + nz * d[1] + bz * d[2];
        open += sky(vy);
        seen += trace(y, z, vy, vz);
      }
      return Math.min(1, seen / open);
    };
  };
  /* 给一块几何写入 oc。坐标是截面坐标系：y 向上，z 朝赛道。n 给定时全部顶点用同一个法线 */
  G.setOc = (g, vis, n) => {
    const p = g.attributes.position.array,
      q = g.attributes.normal.array,
      m = p.length / 3,
      a = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const k = i * 3,
        y = p[k + 1],
        z = p[k + 2];
      a[i] = 1 - (n ? vis(y, z, n[0], n[1], n[2]) : vis(y, z, q[k], q[k + 1], q[k + 2]));
    }
    g.setAttribute("oc", new THREE.BufferAttribute(a, 1));
    return a;
  };
  /* 让材质认得 oc：环境光和环境反射按比例减掉 */
  G.occ = s => {
    s.vertexShader = s.vertexShader.replace(VC, VC + "\nattribute float oc;varying float vOc;").replace(BV, BV + "\nvOc=oc;");
    const dim = "\nreflectedLight.indirectDiffuse*=1.-vOc;reflectedLight.indirectSpecular*=1.-vOc;";
    s.fragmentShader = s.fragmentShader.replace(VC, VC + "\nvarying float vOc;").replace(AF, AF + dim);
  };
  class World {
    constructor(level, q, r, X) {
      this.level = level;
      const T = (this.T = G.getTrack(level.track)),
        E = (this.E = G.ENVS[level.env]);
      this.q = q;
      this.X = X;
      const sc = (this.scene = new THREE.Scene());
      this.rnd = G.rng(T.N * 13 + level.year);
      this.wet = level.wet;
      this.pit = level.pit ? G.pitLane(level.track) : null;
      sc.fog = new THREE.FogExp2(0, E.fogD);
      sc.fog.color.setRGB(...E.fog);
      this.fogBase = E.fogD;
      G.FOG.uFogSun.value.set(...E.sun);
      G.FOG.uFogSunC.value.setRGB(...(E.fogSun || [0, 0, 0]));
      const sky = (this.sky = G.makeSky(r, X.sky, {
        scale: E.scale,
        fog: E.fog,
        haze: E.haze,
        sun: E.sun,
        disc: E.disc,
        ground: E.ground,
        treeline: E.tl,
      }));
      sc.add(sky.dome);
      this.dome = sky.dome;
      sc.environment = sky.env;
      const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 1)),
        lit = E.sunC[0] > 0;
      sun.color.setRGB(...E.sunC);
      sun.castShadow = lit;
      const sm = Math.min(q.shadow, r.capabilities.maxTextureSize);
      sun.shadow.mapSize.set(sm, sm);
      const R = (this.shR = q.hi ? 62 : 40),
        c = sun.shadow.camera;
      c.left = -R;
      c.right = R;
      c.top = R;
      c.bottom = -R;
      c.near = 5;
      c.far = 190;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      sun.shadow.radius = E.night ? 4 : 1.8;
      if (lit) sc.add(sun, sun.target);
      this.sunDir = new THREE.Vector3(...E.sun);
      this.U = {
        tMac: { value: X.macro },
        uWet: { value: level.wet },
        uTime: { value: 0 },
        uRain: { value: E.rain },
        tPrev: { value: null },
        tPrevD: { value: null },
        uPVP: { value: new THREE.Matrix4() },
        uNF: { value: new THREE.Vector2(0.06, 2700) },
        uSSR: { value: 0 },
        uNight: { value: E.night ? 1 : 0 },
      };
      this.lamps = [];
      this.near = [];
      this.sides = [];
      this.buildRoad();
      this.buildGround();
      this.buildKerbs();
      this.buildWalls();
      this.buildScenery();
      this.buildStart();
      if (this.pit) this.buildPitLane();
      this.bake();
    }
    std(o, fn, key) {
      return G.patch(
        new THREE.MeshStandardMaterial(o),
        s => {
          Object.assign(s.uniforms, this.U);
          fn && fn(s);
          G.occ(s);
        },
        key || "std",
      );
    }
    chunks(step, fn) {
      const N = this.T.N;
      for (let a = 0; a < N; a += step) fn(a, Math.min(N, a + step));
    }
    /* 沿赛道生成条带。cols: i => [[n, y偏移, u], ...] */
    strip(a, b, cols, extra) {
      const T = this.T,
        p = [],
        uv = [],
        idx = [],
        ex = {};
      if (extra) for (const k in extra) ex[k] = [];
      let m = 0;
      for (let j = a; j <= b; j++) {
        const i = T.w(j),
          C = cols(i, j);
        m = C.length;
        for (let k = 0; k < m; k++) {
          const [n, dy, u] = C[k],
            nn = G.clamp(n, -T.hw[i], T.hw[i]);
          p.push(T.x[i] - T.tz[i] * n, T.y[i] - T.bank[i] * nn + dy, T.z[i] + T.tx[i] * n);
          uv.push(u == null ? n : u, j * T.ds);
          if (extra) for (const q in extra) ex[q].push(extra[q](i, n, k));
        }
      }
      for (let j = 0; j < b - a; j++)
        for (let k = 0; k < m - 1; k++) {
          const q = j * m + k;
          idx.push(q, q + 1, q + m, q + 1, q + m + 1, q + m);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      if (extra) for (const k in ex) g.setAttribute(k, new THREE.Float32BufferAttribute(ex[k], 1));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }
    buildRoad() {
      const T = this.T,
        L = this.level,
        X = this.X,
        q = this.q,
        vp = (this.guideV = G.speedProfile(T, G.profParams(G.SPEC[L.spec], L.mu * 0.92), T[L.line + "K"]).v);
      const brk = new Float32Array(T.N);
      {
        const D = Math.max(1, Math.round(26 / T.ds));
        for (let i = 0; i < T.N; i++) {
          const a = vp[i],
            b = vp[T.w(i + D)];
          brk[i] = G.smooth(5, 26, (a * a - b * b) / 52);
        }
        for (let k = 0; k < 2; k++) for (let i = T.N - 1; i >= 0; i--) brk[i] = Math.max(brk[i], brk[T.w(i + 1)] * 0.93 - 0.004, 0);
      }
      const U = (this.roadU = Object.assign(this.U, {
        tAC: { value: X.aspC },
        tAN: { value: X.aspN },
        uGuide: { value: 1 },
        uPV: { value: 60 },
        uPS: { value: 0 },
        uLen: { value: T.len },
        uRainLine: { value: L.line === "rain" ? 1 : 0 },
        uCar: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 0)) },
        uCarC: { value: [0, 1, 2, 3].map(() => new THREE.Color(0.05, 0.05, 0.05)) },
      }));
      const mat = (this.roadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }));
      mat.defines = Object.assign(mat.defines || {}, {
        SSRN: L.wet ? q.ssr : 0,
        SSRG: q.ssr > 30 ? "1.13" : q.ssr > 20 ? "1.22" : q.ssr > 12 ? "1.38" : "1.62",
      });
      G.patch(
        mat,
        s => {
          Object.assign(s.uniforms, U);
          s.vertexShader = s.vertexShader
            .replace(
              VC,
              VC +
                "\nattribute float aLine,aHw,aCor,aGuide,aV,aTx,aTz,aB,oc;varying float vB,vOc;varying vec2 vR;varying vec4 vA;varying float vVp;varying vec3 vWP;varying vec2 vTg;",
            )
            .replace(BV, BV + "\nvR=uv;vA=vec4(aLine,aHw,aCor,aGuide);vVp=aV;vB=aB;vOc=oc;vWP=position;vTg=vec2(aTx,aTz);");
          s.fragmentShader = s.fragmentShader
            .replace(
              VC,
              VC +
                "\n" +
                G.GLSL +
                SSR +
                `
uniform sampler2D tAC,tAN,tMac;uniform float uWet,uGuide,uPV,uPS,uLen,uTime,uRainLine,uRain,uNight;uniform vec4 uCar[4];uniform vec3 uCarC[4];varying vec2 vR;varying vec4 vA;varying float vVp;varying vec3 vWP;varying vec2 vTg;varying float vB,vOc;float gWet,gPud,gGroove,gH,gRough;vec3 gGl;vec3 gN;`,
            )
            .replace(
              CF,
              `
float n=vR.x,sm=vR.y;vec2 p1=vec2(n,sm)/2.4;float dist=length(vViewPosition);p1*=1.35;
vec3 a1=texture2D(tAC,p1).rgb*.35;vec3 a2=texture2D(tAC,mat2(.87,.5,-.5,.87)*vec2(n,sm)/5.7+.31).rgb*.35;vec3 mA=texture2D(tMac,vec2(n,sm)/19.).rgb,mB=texture2D(tMac,vec2(n*.6,sm)/83.+.37).rgb,mC=texture2D(tMac,vec2(n/7.,sm/230.)).rgb;vec4 an=texture2D(tAN,p1);gH=an.b;
vec3 col=mix(a1,a2,.35)*(.82+.34*mB.g)*(.90+.2*mA.b);col=mix(col,vec3(dot(col,vec3(.35,.5,.15))),.55);col*=mix(vec3(1.02,1.,.97),vec3(.97,1.,1.03),mB.r);
// 摊铺接缝、修补块、细裂缝
float lf=(n+40.)/3.9;float lane=floor(lf);float sd=fract(lf)*3.9;float seam=sst(.050,.014,abs(sd-.05*mA.r-.02))*(.45+.55*mB.b);col*=1.-.42*seam;col*=.90+.20*h12(vec2(lane,floor(sm/190.+h12(vec2(lane,3.))*3.)));
{float tj=fract(sm/63.+.013*mA.g)*63.;float tk=step(.45,h12(vec2(floor(sm/63.),9.)));col*=1.-.34*tk*sst(.07,.02,abs(tj-1.));}
vec2 pc=vec2(lane,floor(sm/47.));vec2 ph=h22(pc+3.7);if(ph.x>.80){vec2 pf=vec2(fract(lf),fract(sm/47.));float ed=min(min(pf.x,1.-pf.x)*3.9,min(pf.y-.2,.2+.5*ph.y-pf.y)*47.);col*=mix(1.,ph.y>.62?1.16:.68,sst(0.,.05,ed));col*=1.-.55*sst(.08,.0,abs(ed));}
float cr=abs(texture2D(tMac,vec2(n,sm)/6.3+.13*mA.rg).b-.5);float ck=sst(.010,.0,cr)*sst(.55,.75,mB.b);col*=1.-.5*ck;
// 灌缝胶：弯弯曲曲的深色细带
float tc=abs(texture2D(tMac,vec2(n/9.,sm/21.)+.21).r+.35*(mA.g-.5)-.52);float tar=sst(.016,.007,tc)*sst(.50,.62,mC.g);col=mix(col,vec3(.017),tar*.72);
// 橡胶行车线与胎痕
float dl=(n-vA.x)/1.45;gGroove=exp(-dl*dl)*(.60+.40*vA.z);float sk=texture2D(tMac,vec2(n/1.9,sm/310.)).g;float st2=0.;for(int i=0;i<2;i++){float f=float(i);float o=vA.x+(f*1.45-.72)+(texture2D(tMac,vec2(.13+f*.3,sm/190.)).r-.5)*2.6;st2+=sst(.21,.12,abs(n-o))*sst(.50,.66,texture2D(tMac,vec2(.7+f*.21,sm/75.)).g);}
// 重刹区：几条错开的长黑印，越靠近入弯点越密
float bz=vB*sst(3.4,1.2,abs(n-vA.x));if(bz>.02){for(int i=0;i<4;i++){float f=float(i);float o=vA.x+(h12(vec2(f,2.))-.5)*3.4+(texture2D(tMac,vec2(.4+f*.19,sm/140.)).g-.5)*1.3;float w=.13+.07*h12(vec2(f,8.));float e=sst(.38,.60,texture2D(tMac,vec2(.05+f*.23,sm/52.)).r);st2+=bz*e*(sst(w,w*.55,abs(n-o))+sst(w,w*.55,abs(n-o-1.42)))*(.55+.45*texture2D(tMac,vec2(n*3.1,sm/9.)).b);}}
float rub=clamp(gGroove*(.62+.80*sk),0.,1.);float ply=sst(.0,.9,gGroove);col*=1.+.10*(1.-ply)*(mB.g-.2);col=mix(col,vec3(.0165,.0160,.0158)*(.7+.9*gH),rub*.70);col=mix(col,vec3(.0105),clamp(st2,0.,1.)*.62);
// 橡胶屑与灰
float mar=sst(1.6,4.2,abs(n-vA.x))*sst(.62,.80,h12(floor(vR*38.)))*vA.z*sst(14.,5.,dist);col*=1.-.55*mar;
float edge=abs(n);float grow=sst(vA.y-1.6,vA.y+.1,edge);col=mix(col,vec3(.115,.105,.088)*(.6+.6*gH),grow*.30*(.4+.8*mA.g));
// 边线
float wl=sst(vA.y-.36,vA.y-.35,edge)*sst(vA.y-.18,vA.y-.19,edge);float worn=sst(.22,.62,gH+.35*mA.r)*(1.-.45*rub);vec3 pw=vec3(.56,.555,.53)*(.72+.35*mA.g);col=mix(col,pw,wl*mix(.55,1.,worn)*.95);
gRough=mix(.93,.64,rub*.75)-.10*wl-.30*tar;
float low=mB.r*.55+mA.r*.30+.15*mC.b;gPud=sst(.57,.645,low+vA.z*.02+sst(vA.y-2.4,vA.y-.2,edge)*.07-gGroove*.03+(uWet-.6)*.10)*sst(.05,.5,uWet);gWet=clamp(uWet*(.80+.4*gPud),0.,1.);
if(uRainLine>.5)gWet=max(gWet,uWet*(.55+.45*gGroove));
float film=clamp(gWet*1.25-gH*.55*(1.-gPud),0.,1.);col*=mix(1.,.36,sst(0.,.5,gWet));
float ds=mod(sm-uPS+uLen,uLen);float ahead=sst(4.,16.,ds)*sst(150.,70.,ds)*step(ds,uLen*.5);float gd=abs(n-vA.w);float dash=sst(.44,.46,fract(sm/6.));float gl=sst(.16,.11,gd)*dash*ahead*uGuide*(.55+.45*worn);
float need=sqrt(max(vVp*vVp+2.*24.*max(ds-6.,0.),0.));vec3 gc=uRainLine>.5?vec3(.10,.50,.86):vec3(.08,.46,.24);float over=uPV/max(need,1.);gc=mix(gc,vec3(.62,.38,.04),sst(.98,1.06,over));gc=mix(gc,vec3(.62,.05,.03),sst(1.08,1.22,over));col=mix(col,gc,gl*.70);
gGl=gc*gl*uWet*.42;
diffuseColor.rgb=col;`,
            )
            .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=gGl;")
            .replace(RF, "float roughnessFactor=mix(gRough,mix(.34,.045,sst(.2,.95,film)),sst(.04,.35,gWet));")
            .replace(
              NF,
              `
vec3 wn=normalize(inverseTransformDirection(normal,viewMatrix));vec2 nm=(an.xy-.5)*2.;float nk=(1.-film*.93)*sst(38.,5.,dist);vec3 Tn=normalize(vec3(-vTg.y,0.,vTg.x)),Tt=vec3(vTg.x,0.,vTg.y);vec3 dn=(Tn*nm.x-Tt*nm.y)*.85*nk;
if(uRain>0.){float nr=sst(15.,3.5,dist);if(nr>0.){vec2 acc=vec2(0.);for(int k=0;k<2;k++){vec2 rp=vWP.xz*(k==0?5.2:8.3)+float(k)*5.3;vec2 ic=floor(rp),f=fract(rp)-.5;vec2 r=h22(ic+float(k)*17.);float t=fract(uTime*(1.3+.5*r.x)+r.y);vec2 o=f-(r-.5)*.55;float d=length(o);float w=(d-t*.42)*38.;float rg=sin(w)*exp(-w*w*.035)*(1.-t)*step(d,.48);acc+=o/(d+1e-3)*rg;}dn.xz+=acc*.26*nr*uRain*(.25+.75*gPud)*gWet;}
float wv=sst(60.,10.,dist);vec2 w2=vec2(texture2D(tMac,vWP.xz/1.7+uTime*vec2(.21,.13)).g,texture2D(tMac,vWP.zx/1.9-uTime*vec2(.17,.19)).g)-.5;dn.xz+=w2*.026*gPud*wv;}
gN=normalize(wn+dn);normal=normalize((viewMatrix*vec4(gN,0.)).xyz);`,
            )
            .replace(
              "#include <lights_fragment_maps>",
              `#include <lights_fragment_maps>
{vec3 V=normalize(cameraPosition-vWP);vec3 Nr=normalize(mix(wn,gN,.75));vec3 R=reflect(-V,Nr);R.y=max(R.y,.012);float nz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
#if SSRN > 0
if(gWet>.05){vec4 h=ssr(vWP+vec3(0.,.02,0.),normalize(R+Tn*(nz-.5)*roughnessFactor*.10),roughnessFactor,nz);radiance=mix(radiance,h.rgb,h.a);}
#endif
float Rl=max(length(R.xz),.05);for(int i=0;i<4;i++){if(uCar[i].y<-900.)continue;vec2 c=uCar[i].xy-vWP.xz;float t=dot(c,R.xz)/Rl;if(t<.5)continue;float ms=abs(dot(c,vec2(-R.z,R.x)/Rl));float hh=R.y/Rl*t;float sp=.05+roughnessFactor*.5*min(t*.1,1.);
#if SSRN == 0
radiance=mix(radiance,uCarC[i]*.25,sst(.95+sp,.85-sp,ms)*sst(.95+sp,.8,hh)*sst(.05,.3,gWet));
#endif
float lamp=sst(.07+sp,0.,ms)*sst(.42+sp*2.5,.30,hh)*uCar[i].z*sst(.05,.3,gWet);radiance+=vec3(7.,.22,.10)*lamp;}}`,
            )
            .replace(
              AF,
              "float cavity=mix(1.,.66+.45*gH,sst(20.,3.,dist)*(1.-film));reflectedLight.indirectDiffuse*=cavity;reflectedLight.indirectSpecular*=mix(.45*cavity,1.,sst(.05,.5,gWet));reflectedLight.indirectDiffuse*=1.-vOc;reflectedLight.indirectSpecular*=1.-.8*vOc;",
            );
        },
        "road" + (L.wet ? q.ssr : 0),
      );
      const grp = (this.road = new THREE.Group());
      this.chunks(48, (a, b) => {
        const g = this.strip(
          a,
          b,
          i => {
            const h = T.hw[i] + 0.25;
            return [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(k => [k * h, 0]);
          },
          {
            aLine: i => T.line[i],
            aHw: i => T.hw[i],
            aCor: i => T.corner[i],
            aGuide: i => T[L.line][i],
            aV: i => vp[i],
            aB: i => brk[i],
            aTx: i => T.tx[i],
            aTz: i => T.tz[i],
            ...(T.cross ? { oc: i => this.underDark(i) } : {}),
          },
        );
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        m.renderOrder = -3;
        grp.add(m);
      });
      this.scene.add(grp);
    }
    buildGround() {
      const T = this.T,
        L = this.level,
        sc = this.scene,
        X = this.X,
        { ground, gravel, runoffType, paint, water } = T.def,
        { sand, turf } = ground;
      const U = {
        tGC: { value: X.grassC },
        tGN: { value: X.grassN },
        tVC: { value: X.gravC },
        tVN: { value: X.gravN },
        tAC: { value: X.aspC },
        tAN: { value: X.aspN },
        uDes: { value: ground.desert ? 1 : 0 },
        uDry: { value: ground.dry },
      };
      // 弯外侧铺装区的彩色斜条
      if (paint) [U.uPa, U.uPb] = paint.map(c => ({ value: new THREE.Color(c).convertSRGBToLinear() }));
      const inj = verge => s => {
        Object.assign(s.uniforms, this.U, U);
        s.vertexShader = s.vertexShader
          .replace(
            VC,
            VC +
              "\n" +
              (verge ? "attribute float aRun,aD,aBed,oc;varying float vRun,vD,vBed,vOc;" : "") +
              "varying vec2 vG;varying vec2 vS;",
          )
          .replace(BV, BV + "\n" + (verge ? "vRun=aRun;vD=aD;vBed=aBed;vOc=oc;" : "") + "vG=position.xz;vS=uv;");
        s.fragmentShader = s.fragmentShader
          .replace(
            VC,
            VC +
              "\n" +
              G.GLSL +
              "uniform sampler2D tGC,tGN,tVC,tVN,tAC,tAN,tMac;uniform float uDes,uDry,uWet;varying vec2 vG,vS;" +
              (verge && paint ? "uniform vec3 uPa,uPb;" : "") +
              (verge ? "varying float vRun,vD,vBed,vOc;" : "") +
              "vec3 gNm;float gRo,gAO;",
          )
          .replace(
            CF,
            `
float dist=length(vViewPosition);vec3 m1=texture2D(tMac,vG/71.).rgb,m2=texture2D(tMac,vG/11.3+.2).rgb,m3=texture2D(tMac,vG/330.).rgb;float far=sst(12.,60.,dist);
vec3 g1=texture2D(tGC,vG/1.6).rgb,g2=texture2D(tGC,mat2(.6,.8,-.8,.6)*vG/4.9).rgb;vec3 n1=texture2D(tGN,vG/1.6).rgb;vec3 gr=mix(g1,g2,.3+.4*far);gAO=mix(.35+.9*n1.b,1.,far*.7);
gr*=.55+1.05*m2.g;gr*=vec3(.86,1.,.86);gr=mix(gr,gr*vec3(1.9,1.45,.95),sst(.42,.80,m1.g*.6+m2.r*.4)*uDry*1.6);gr*=mix(vec3(.92,1.,.9),vec3(1.12,1.04,.9),m3.r);float stripe=sst(-.10,.10,sin(dot(vG,vec2(.52,.31))));gr*=1.-.12*stripe*(1.-uDes);{float fi=texture2D(tMac,vG/2.7).g;gr*=.70+.62*fi;}gr=mix(gr,vec3(dot(gr,vec3(.36,.52,.12))),.26)*1.10;
vec3 dirt=texture2D(tVC,vG/1.9).rgb*vec3(.62,.50,.38);float bare=sst(.66,.78,m2.b*.6+m1.b*.4);gr=mix(gr,dirt,bare*.55);gNm=vec3(n1.xy*2.-1.,0.);gRo=.88;
${sand ? "{float sa=sst(.44,.62,m1.b*.45+m2.r*.35+m3.g*.2);vec3 sc=texture2D(tVC,vG/2.6).rgb;gr=mix(gr,mix(vec3(.50,.42,.30),sc*vec3(1.2,1.02,.78),.35)*(.75+.45*m2.g),sa*.9);gAO=mix(gAO,1.,sa);}" : ""}
if(uDes>.5${verge && turf ? "&&vD>14." : ""}){vec3 v=texture2D(tVC,vG/2.6).rgb;gr=mix(vec3(.36,.27,.18),v*vec3(1.05,.84,.62),.45)*(.72+.5*m2.g);gNm=vec3(texture2D(tVN,vG/2.6).xy*2.-1.,0.)*.5;gAO=1.;}
${
  verge
    ? `vec3 v=texture2D(tVC,vG/1.35).rgb;vec3 vn=texture2D(tVN,vG/1.35).rgb;float bed=sst(.45,.55,vBed+(m2.r-.5)*.25);vec3 as=texture2D(tAC,vS/2.4).rgb*.35;as=mix(as,texture2D(tAC,vS/6.1).rgb*.35,.4)*(.95+.4*m1.g);vec3 an=texture2D(tAN,vS/2.4).rgb;float sk=0.;for(int i=0;i<2;i++){float o=(texture2D(tMac,vec2(.2+float(i)*.37,vS.y/120.)).r-.5)*34.;sk+=sst(.24,.13,abs(vD-7.-o))*sst(.5,.62,texture2D(tMac,vec2(float(i)*.4,vS.y/60.)).g);}as=mix(as,vec3(.014),clamp(sk,0.,1.)*.6);
float run=sst(.35,.65,vRun+(m2.b-.5)*.10);
if(uDes>.5${turf ? "&&false" : ""}){float blue=sst(1.05,1.12,vD)*sst(9.,8.9,vD);float st=step(.5,fract(vS.y*.055+vD*.03));vec3 pc=mix(vec3(.030,.075,.20),vec3(.060,.155,.32),st);as=mix(as,pc*(.75+.7*an.b),blue*(.70+.3*sst(.3,.7,an.b+m2.g*.3)));}${paint ? "{float on=sst(1.05,1.12,vD)*sst(11.,10.9,vD),st=fract(vS.y*.05+vD*.05);vec3 pc=st<.42?uPa:st<.5?vec3(.55):st<.92?uPb:vec3(.55);as=mix(as,pc*(.72+.7*an.b),on*(.72+.28*sst(.3,.7,an.b+m2.g*.3)));}" : ""}
float eg=vD+(m2.g-.5)*.9+(m1.b-.5)*.8;float earth=sst(1.5,.15,eg)*(1.-run);gr=mix(gr,dirt*1.15,earth*.85);gNm=mix(gNm,vec3(vn.xy*2.-1.,0.),max(earth*.8,bed));gAO=mix(gAO,.35+.8*vn.b,max(earth,bed));gr=mix(gr,v*1.05,bed*(1.-run));
gr=mix(gr,as,run);gNm=mix(gNm,vec3(an.xy*2.-1.,0.)*.8,run);gRo=mix(gRo,.9,run);gAO=mix(gAO,1.,run);float pud=sst(.56,.68,m2.r*.5+m1.r*.5+earth*.10+bed*.04)*uWet;gr*=mix(1.,.50,uWet*(.6+.4*pud));gRo=mix(gRo,mix(.45,.07,pud),uWet*mix(.55,1.,run));gNm*=1.-.9*pud;`
    : "gr*=mix(1.,.62,uWet);gRo=mix(gRo,.6,uWet);"
}
diffuseColor.rgb=gr;`,
          )
          .replace(RF, "float roughnessFactor=gRo;")
          .replace(
            NF,
            "{vec3 wn=normalize(inverseTransformDirection(normal,viewMatrix));wn=normalize(wn+vec3(gNm.x,0.,-gNm.y)*.75*sst(55.,8.,dist));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}",
          )
          .replace(
            AF,
            "reflectedLight.indirectDiffuse*=clamp(gAO,0.,1.2);reflectedLight.directDiffuse*=mix(1.,clamp(gAO,0.,1.1),.5);reflectedLight.indirectSpecular*=mix(.35*gAO,1.,uWet*.8);" +
              (verge ? "reflectedLight.indirectDiffuse*=1.-vOc;reflectedLight.indirectSpecular*=1.-vOc;" : ""),
          );
      };
      const mat = G.patch(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), inj(false), "gnd2" + (sand ? "s" : "")),
        vm = G.patch(
          new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
          inj(true),
          (paint ? "verge2p" : "verge2") + (sand ? "s" : "") + (turf ? "t" : ""),
        ),
        grp = new THREE.Group();
      const run = (this.runAt = i => {
          const c = T.corner[i];
          return runoffType === "grass" ? 0 : runoffType === "paved" ? 1 : G.smooth(0.25, 0.6, c);
        }),
        bed = (i, d) => (gravel ? G.smooth(0.55, 0.8, T.corner[i]) * G.smooth(3.5, 5, d) : 0);
      this.chunks(48, (a, b) => {
        for (const s of [-1, 1]) {
          const W = s < 0 ? T.wl : T.wr;
          const g = this.strip(
            a,
            b,
            i => {
              const h = T.hw[i] + 0.2,
                w = W[i];
              const r = [
                [s * h, -0.02],
                [s * (h + 1.2), -0.05],
                [s * (h + Math.min(5, (w - h) * 0.3) + 0.1), -0.08],
                [s * (h + Math.max(1.6, (w - h) * 0.55)), -0.1],
                [s * Math.min(w - 0.02, Math.max(h + Math.max(1.6, (w - h) * 0.55) + 0.05, w - 1.1)), -0.115],
                [s * w, -0.12],
                [s * (w + (this.overAt(i) < 134 ? 0.6 : 5)), -0.35], // 桥面路段两侧是挡墙，不往外铺
              ];
              return s < 0 ? r.reverse() : r;
            },
            {
              aRun: i => run(i),
              aD: (i, n) => Math.abs(n) - T.hw[i],
              aBed: (i, n) => bed(i, Math.abs(n) - T.hw[i]),
              oc: (i, n) => Math.max(Math.abs(Math.abs(n) - W[i]) < 0.05 ? 0.55 : 0, this.underDark(i)),
            },
          );
          const m = new THREE.Mesh(g, vm);
          m.receiveShadow = true;
          m.renderOrder = -2;
          grp.add(m);
        }
      });
      // 远处地形：由赛道高程反距离加权插值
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
      const pad = 620,
        cell = 22;
      x0 -= pad;
      x1 += pad;
      z0 -= pad;
      z1 += pad;
      const nx = Math.ceil((x1 - x0) / cell),
        nzz = Math.ceil((z1 - z0) / cell);
      // 湖和水道：water 的每一项是一圈 [x, z] 顶点，z 向南
      this.inWater = (x, z) =>
        (water || []).findIndex(P => {
          let c = false;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++)
            if (P[i][1] > z !== P[j][1] > z && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
          return c;
        }) + 1; // 在第几片水里，0 是不在水里
      const H = (this.height = (x, z, raw) => {
        let s = 0,
          w = 0,
          md = 1e9,
          near1 = 0;
        for (let i = 0; i < T.N; i += 6) {
          const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2;
          if (d < md) {
            md = d;
            near1 = i;
          }
          // 立交桥附近的地面跟下层走，桥面路段慢慢退出加权
          const q = (T.cross ? G.smooth(50, 110, this.overAt(i)) : 1) / ((d + 60) * (d + 60));
          s += T.y[i] * q;
          w += q;
        }
        const d = Math.sqrt(md),
          amp = ground.hills,
          near = ground.near || 60; // 起伏从离赛道多远开始，沙丘贴着赛道就写小一点
        if (raw) return s / w; // 只按赛道高程，不管湖和起伏
        if (T.steep) {
          // 很陡的倾斜弯，路面内侧低好几米，内侧和路底下的地跟着低，不然会盖住路
          const q = near1,
            n = ((z - T.z[q]) * T.tx[q] - (x - T.x[q]) * T.tz[q]) * Math.sign(T.bank[q]);
          s -= w * Math.abs(T.bank[q]) * T.hw[q] * 1.15 * G.smooth(-T.hw[q] - 12, -T.hw[q] - 4, n) * G.smooth(110, 60, Math.sqrt(md));
        }
        const lake = this.inWater(x, z);
        if (lake) return this.lakeY[lake - 1] - 2.5;
        return (
          s / w -
          0.55 -
          G.smooth(34, 12, d) * 0.5 +
          (ground.near
            ? G.smooth(near, near + 70, d) * amp * G.noise.fbm(x / 95 + 40, z / 95 + 40, 256, 256, 3)
            : G.smooth(60, 420, d) * amp * (G.noise.fbm(x / 260 + 40, z / 260 + 40, 256, 256, 3) - 0.32))
        );
      });
      // 水面比旁边最低的赛道低 1.5 米
      this.lakeY = (water || []).map(P => Math.min(...P.map(q => H(q[0], q[1], true))) - 1.5);
      const p = [],
        idx = [],
        uv = [];
      for (let j = 0; j <= nzz; j++)
        for (let i = 0; i <= nx; i++) {
          const x = x0 + i * cell,
            z = z0 + j * cell;
          p.push(x, H(x, z), z);
          uv.push(0, 0);
          if (i < nx && j < nzz) {
            const q = j * (nx + 1) + i;
            idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      {
        const far = new THREE.Mesh(g, mat);
        far.renderOrder = 8;
        grp.add(far);
      }
      if (water) this.buildWater(grp, water);
      sc.add(grp);
      this.bounds = { x0, x1, z0, z1 };
    }
    buildKerbs() {
      const T = this.T,
        c = T.def.kerb.map(h => new THREE.Color(h).convertSRGBToLinear()),
        p = [],
        uv = [],
        idx = [];
      let kl = T.kerbL,
        kr = T.kerbR;
      if (!kl || !kr) {
        kl = new Uint8Array(T.N);
        kr = new Uint8Array(T.N);
        for (let i = 0; i < T.N; i++) {
          const k = T.k[i];
          if (Math.abs(k) > 0.0045)
            for (let q = -5; q <= 9; q++) {
              const j = T.w(i + q);
              if (q < 6) (k > 0 ? kr : kl)[j] = 1;
              if (q > 1) (k > 0 ? kl : kr)[j] = 1;
            }
        }
      }
      const o = {},
        W = [
          [0.0, 0.004],
          [0.1, 0.02],
          [0.45, 0.055],
          [0.85, 0.072],
          [1.05, 0.07],
          [1.2, -0.03],
        ],
        m = W.length;
      for (let sd = 0; sd < 2; sd++) {
        const sg = sd ? 1 : -1,
          on = sd ? kr : kl;
        let i = 0;
        while (i < T.N) {
          if (!on[i]) {
            i++;
            continue;
          }
          let j = i;
          while (j < T.N && on[j]) j++;
          const b0 = p.length / 3,
            n = Math.floor((j - i) * T.ds);
          for (let q = 0; q <= n; q++) {
            const s = i * T.ds + q,
              tp = Math.min(1, Math.min(q, n - q) / 4),
              h = T.hw[T.w(Math.round(s / T.ds))];
            W.forEach(([w, y], k) => {
              T.pos(s, sg * (h + w), o);
              p.push(o.x, o.y + y * tp + 0.004, o.z);
              uv.push(w, q);
              if (q < n && k < m - 1) {
                const e = b0 + q * m + k;
                sg > 0 ? idx.push(e, e + 1, e + m, e + 1, e + m + 1, e + m) : idx.push(e, e + m, e + 1, e + 1, e + m, e + m + 1);
              }
            });
          }
          i = j;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const U = { cA: { value: c[0] }, cB: { value: c[1] }, tCN: { value: this.X.concN }, tAN: { value: this.X.aspN } };
      const mat = this.std(
        { roughness: 0.75 },
        s => {
          Object.assign(s.uniforms, U);
          s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec2 vK;").replace(BV, BV + "\nvK=uv;");
          s.fragmentShader = s.fragmentShader
            .replace(
              VC,
              VC + "\n" + G.GLSL + "uniform vec3 cA,cB;uniform sampler2D tCN,tMac,tAN;uniform float uWet;varying vec2 vK;vec2 kN;",
            )
            .replace(
              CF,
              "float dist=length(vViewPosition);float u=vK.y*.5;float f=fract(u);float tw=fwidth(u);float st=clamp((abs(f-.5)-.25)/max(tw,.002)+.5,0.,1.);vec3 col=mix(cA,cB,st)*.72;vec3 m=texture2D(tMac,vec2(vK.x*.9,vK.y/6.)).rgb;vec4 a=texture2D(tAN,vK/2.);vec4 cn=texture2D(tCN,vK/1.7);kN=(cn.xy-.5)*1.2+(a.xy-.5)*.5;float chip=sst(.55,.75,m.b*.55+a.b*.45);col=mix(col,vec3(.30,.29,.27),chip*.75);float rb=sst(.95,.15,vK.x)*sst(.30,.62,m.g);col=mix(col,vec3(.028),rb*.72);col*=.78+.4*m.r;float rib=sst(.10,.0,abs(fract(vK.y*4.)-.5))*sst(18.,6.,dist);col*=1.-.35*rib;col*=mix(1.,.62,uWet);diffuseColor.rgb=col;",
            )
            .replace(RF, "float roughnessFactor=mix(.72+.2*a.b,.13,uWet);")
            .replace(NF, "normal=normalize(normal+(viewMatrix*vec4(kN.x,0.,kN.y,0.)).xyz*.4*sst(30.,6.,dist)*(1.-uWet*.6));");
        },
        "kerb",
      );
      const me = new THREE.Mesh(g, mat);
      me.receiveShadow = true;
      this.scene.add(me);
    }
    /* 两侧看台和维修楼的仰角（高度/横向距离），给座舱的反射用 */
    sideAt(s, n) {
      const o = (this.sdO = this.sdO || [0, 0]),
        T = this.T,
        L = T.len;
      o[0] = o[1] = 0;
      for (const b of this.sides) {
        const q = (((s - b.s) % L) + L) % L,
          edge = Math.min(q, b.len - q);
        if (edge < 0) continue;
        const i = b.side < 0 ? 0 : 1,
          dist = T.at(i ? T.wr : T.wl, s) + b.off - n * b.side;
        o[i] = Math.max(o[i], ((b.h - 1) / Math.max(dist, 4)) * G.smooth(0, 18, edge));
      }
      return o;
    }
    clear(x, z, r) {
      const T = this.T;
      for (let i = 0; i < T.N; i += 3) if ((T.x[i] - x) ** 2 + (T.z[i] - z) ** 2 < r * r) return false;
      return true;
    }
    /* 阴影相机跟随车辆，按像素对齐避免抖动 */
    follow(x, y, z, psi) {
      const R = this.shR,
        d = R * 0.55,
        cx = x + Math.sin(psi) * d,
        cz = z - Math.cos(psi) * d,
        tx = ((2 * R) / this.sun.shadow.mapSize.x) * 4,
        X = Math.round(cx / tx) * tx,
        Z = Math.round(cz / tx) * tx;
      this.sun.target.position.set(X, y, Z);
      this.sun.position.set(X + this.sunDir.x * 95, y + this.sunDir.y * 95, Z + this.sunDir.z * 95);
      this.sun.target.updateMatrixWorld();
      this.dome.position.set(x, y, z);
      for (const c of this.near) {
        const b = c.userData.c,
          n = c.userData.near * (this.nearK || 1);
        c.visible = (b.x - x) ** 2 + (b.z - z) ** 2 < n * n;
      }
    }
    dispose() {
      this.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        const m = o.material;
        if (m) for (const q of [].concat(m)) q.dispose();
      });
      for (const k of ["tBan", "tFen", "tWin", "tPit", "tSign"]) if (this[k]) this[k].dispose();
      if (this.pitT) this.pitT.forEach(t => t.dispose());
      this.sky.rt.dispose();
      if (this.sun.shadow.map) this.sun.shadow.map.dispose();
    }
  }
  G.World = World;
})();
