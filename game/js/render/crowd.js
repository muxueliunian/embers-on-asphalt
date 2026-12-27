/* 看台观众：每人一张面向镜头的小图，三个朝向，衣服颜色逐人染。小图由 tools/people/crowd.c 离线渲染。
   下雨时按人陆续换成雨披、雨衣和伞；座位有空着的，前面几个站着的会挥手。 */
"use strict";
(() => {
  const P0 = G.World.prototype,
    VC = "#include <common>",
    BV = "#include <begin_vertex>",
    CF = "#include <color_fragment>",
    RF = "#include <roughnessmap_fragment>",
    NF = "#include <normal_fragment_maps>";
  const PITCH = 0.53, // 座位间距
    ROW = 29,
    CELL_H = 1.357; // 小图一格的高度，米
  /* 看台上的衣服颜色：深色最多，其次白灰，鲜艳的是少数 */
  const CLOTH = [
      [0x15171c, 20],
      [0x1f2a40, 16],
      [0x33373c, 12],
      [0xc9c8c2, 12],
      [0x868b90, 9],
      [0xaeb0ad, 5],
      [0x8a2325, 6],
      [0xa8683c, 4],
      [0x35608f, 6],
      [0x1c6b60, 4],
      [0x86a3b8, 4],
      [0x3d5a3c, 3],
      [0x94835f, 4],
      [0xc2a344, 1],
      [0x7a3f5c, 2],
      [0xc98b95, 2],
    ],
    // 雨披多是透明的或白的
    RAINWEAR = [
      [0xa9b3b8, 26],
      [0xc3c9ca, 12],
      [0x47637f, 9],
      [0x253045, 16],
      [0xa8924e, 5],
      [0x7f3633, 6],
      [0x42604f, 6],
      [0x24282d, 20],
    ],
    FAN = [0xb5673a, 0x842b2c, 0x1f5f56, 0x1f2a40, 0xc9c8c2],
    SEAT = [0x27405f, 0x5c6166, 0x2f5a4c, 0x7c2a26];
  const deck = L => {
    const c = new THREE.Color(),
      o = [];
    for (const [h, n] of L) {
      c.set(h).convertSRGBToLinear();
      for (let i = 0; i < n; i++) o.push([c.r, c.g, c.b]);
    }
    return o;
  };
  /* 观众的位置先记下来，全部看台搭完再按区块做成实例 */
  P0.crowdRow = function (key, mt, y, z, oc, o) {
    const C = (this.crowdQ = this.crowdQ || { by: {}, seat: {}, rnd: G.rng(4177), n: 0 }),
      R = C.rnd,
      V = this.X.crowdV.v,
      wetOnly = this.level.wet > 0 && !this.level.sprint;
    if (!C.kinds) {
      const k = (C.kinds = { sit: [], up: [], cheer: [], wet: [], cover: [] });
      V.forEach((v, i) => {
        if (v[4]) (v[0] === 16 ? k.wet : k.cover).push(i);
        else if (v[0] === 8 || v[0] === 13) k.cheer.push(i);
        else if (v[0] === 9 || v[0] === 14) return;
        else (v[1] > 0.5 ? k.up : k.sit).push(i);
      });
      C.cloth = deck(CLOTH);
      C.rain = deck(RAINWEAR);
      C.fan = deck(FAN.map(h => [h, 1]));
    }
    const K = C.kinds,
      L = (C.by[key] = C.by[key] || []),
      e = mt.elements,
      face = Math.atan2(e[8], e[10]),
      pick = a => a[(R() * a.length) | 0];
    C.n++;
    for (let i = 0; i < ROW; i++) {
      const x = (i - (ROW - 1) / 2) * PITCH,
        wx = e[0] * x + e[8] * z + e[12],
        wz = e[2] * x + e[10] * z + e[14],
        clump = G.noise.n2(wx / 3.1 + 500, wz / 3.1 + 500 + y, 1024, 1024),
        r = R();
      // 空位成片出现，后排和两头多一些
      if (r < 0.05 + 0.5 * G.smooth(0.62, 0.86, clump) + 0.08 * (o.r / o.rows)) continue;
      const stand = R(),
        lively = G.noise.n2(wx / 9 + 100, wz / 9 + 100, 1024, 1024),
        kind = stand < 0.03 + 0.1 * lively ? (R() < 0.4 ? K.cheer : K.up) : K.sit,
        club = G.noise.n2(wx / 14 + 40, wz / 14 + 40, 1024, 1024),
        fan = R() < 0.38 * G.smooth(0.58, 0.78, club),
        c = fan ? C.fan[(club * 37) % C.fan.length | 0] : pick(C.cloth),
        k = 0.75 + R() * 0.5,
        open = !o.cov || o.r < 2,
        umb = open && R() < 0.12;
      L.push({
        p: [wx + e[8] * (R() - 0.5) * 0.12, e[13] + y - 0.02, wz + e[10] * (R() - 0.5) * 0.12, face + (R() - 0.5) * 0.5],
        v: [pick(kind), pick(umb ? K.wet : K.cover), wetOnly && open ? R() * 0.8 : R() * (open ? 1.12 : 4), R()],
        c: [c[0] * k, c[1] * k, c[2] * k, oc],
        w: pick(C.rain),
      });
      if (kind === K.cheer && R() < 0.3)
        (C.flags = C.flags || []).push([wx, e[13] + y + 1.55, wz, face, pick(C.fan), pick(C.cloth), R(), oc]);
    }
    // 椅背：一排一条，图案在着色器里画
    const g = new THREE.PlaneGeometry(ROW * PITCH, 0.44);
    g.translate(0, y + 0.66, z - 0.3);
    g.setAttribute("oc", new THREE.BufferAttribute(new Float32Array(4).fill(Math.min(1, oc + 0.25)), 1));
    g.applyMatrix4(mt);
    (C.seat[key] = C.seat[key] || []).push(g);
  };
  P0.buildCrowd = function (grp, merge) {
    const C = this.crowdQ;
    if (!C) return;
    const X = this.X,
      V = X.crowdV,
      cols = V.cols,
      rows = V.h / V.ch,
      msaa = this.q.msaa > 0,
      U = (this.crowdU = {
        tCC: { value: X.crowdC },
        tCN: { value: X.crowdN },
        uV: { value: V.v.map(v => new THREE.Vector4(v[1], v[2], v[3], v[0] === 8 || v[0] === 13 ? 2 : v[1] > 0.5 ? 1 : 0)) },
        uCoat: { value: this.level.wet > 0 ? 1 : 0 },
      }),
      m = this.std(
        { roughness: 0.85, side: THREE.DoubleSide },
        s => {
          Object.assign(s.uniforms, U);
          s.vertexShader = s.vertexShader
            .replace(
              VC,
              VC +
                `
attribute vec4 iP,iV,iC;attribute vec3 iW;uniform vec4 uV[${V.v.length}];uniform float uCoat,uTime;varying vec2 vK;varying vec3 vT,vBr,vBf;varying float vCt;`,
            )
            .replace(
              BV,
              `
vOc=iC.a;float ct=step(iV.z,uCoat*.999+.0005);float vi=mix(iV.x,iV.y,ct);vec4 q=uV[int(vi+.5)];vCt=ct;vT=mix(iC.rgb,iW,ct);
vec3 tc=cameraPosition-iP.xyz;tc.y=0.;vec3 f=normalize(tc),rt=vec3(f.z,0.,-f.x),fc=vec3(sin(iP.w),0.,cos(iP.w));float a=acos(clamp(dot(f,fc),-1.,1.));
float ix=a<.35?0.:a<1.03?1.:2.;float fl=ix<.5?(iV.w>.5?1.:-1.):(dot(fc,rt)>0.?1.:-1.);
if(q.w>1.5)vi+=step(.5,fract(uTime*(.7+.5*iV.w)+iV.w*7.));
float up=uv.y*q.z,sz=.95+.1*fract(iV.w*13.);float ph=iV.w*40.;float sw=(sin(uTime*(.7+iV.w)+ph)*.014+sin(uTime*2.3+ph*3.)*.004)*(1.+q.w)*up;
vec3 transformed=iP.xyz+rt*((uv.x-.5)*2.*q.y*sz+sw)+vec3(0.,(q.x+up*${CELL_H.toFixed(3)})*sz+step(1.5,q.w)*.035*abs(sin(uTime*(3.+2.*iV.w)+ph)),0.);
float c=vi*3.+ix;vK=vec2((mod(c,${cols}.)+.5+(uv.x-.5)*2.*q.y*fl)/${cols}.,(floor(c/${cols}.)+1.-up)/${rows}.);vBr=rt*fl;vBf=f;`,
            )
            .replace("#include <beginnormal_vertex>", "vec3 objectNormal=vec3(0.,1.,0.);");
          s.fragmentShader = s.fragmentShader
            .replace(
              VC,
              VC +
                "\n" +
                G.GLSL +
                "uniform sampler2D tCC,tCN;uniform float uNight,uWet;varying vec2 vK;varying vec3 vT,vBr,vBf;varying float vCt;",
            )
            .replace(
              CF,
              `vec4 cr=texture2D(tCC,vK);float ca=${msaa ? "clamp((cr.a-.42)/max(fwidth(cr.a),.0001)+.5,0.,1.)" : "step(.4,cr.a)"};if(ca<.05)discard;vec3 cn=texture2D(tCN,vK).rgb;
diffuseColor=vec4(mix(cr.rgb,cr.rgb*2.*vT,cn.b)*.92,ca);`,
            )
            .replace(RF, "float roughnessFactor=mix(.82,.38,vCt*cn.b);")
            .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*uNight*.26;")
            .replace(
              NF,
              "{vec2 n2=cn.rg*2.-1.;vec3 wn=vBr*n2.x+vec3(0.,n2.y+.12,0.)+vBf*sqrt(max(1.-dot(n2,n2),.02));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}",
            );
        },
        "crowd" + (msaa ? 1 : 0),
      );
    m.alphaToCoverage = msaa;
    const quad = new THREE.PlaneGeometry(1, 1);
    for (const k in C.by) {
      const L = C.by[k],
        n = L.length,
        g = new THREE.InstancedBufferGeometry();
      if (!n) continue;
      g.index = quad.index;
      g.setAttribute("position", quad.attributes.position);
      g.setAttribute("uv", quad.attributes.uv);
      const p = new Float32Array(n * 4),
        v = new Float32Array(n * 4),
        c = new Uint8Array(n * 4),
        w = new Uint8Array(n * 4),
        b8 = x => Math.min(255, Math.round(x * 255)),
        box = new THREE.Box3(),
        q = new THREE.Vector3();
      L.forEach((a, i) => {
        p.set(a.p, i * 4);
        v.set(a.v, i * 4);
        c.set(a.c.map(b8), i * 4);
        w.set(a.w.map(b8), i * 4);
        box.expandByPoint(q.set(a.p[0], a.p[1] + 1, a.p[2]));
      });
      g.setAttribute("iP", new THREE.InstancedBufferAttribute(p, 4));
      g.setAttribute("iV", new THREE.InstancedBufferAttribute(v, 4));
      g.setAttribute("iC", new THREE.InstancedBufferAttribute(c, 4, true));
      g.setAttribute("iW", new THREE.InstancedBufferAttribute(w, 4, true));
      g.instanceCount = n;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      g.boundingSphere.radius += 1.5;
      const e = new THREE.Mesh(g, m);
      e.receiveShadow = true;
      grp.add(e);
    }
    const seat = this.std(
      { roughness: 0.5, side: THREE.DoubleSide, color: SEAT[(this.T.N * 7) % SEAT.length] },
      s => {
        s.vertexShader = s.vertexShader.replace(VC, VC + "\nvarying vec2 vK;").replace(BV, BV + "\nvK=uv;");
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "varying vec2 vK;")
          .replace(
            CF,
            `vec2 k=vec2((fract(vK.x*${ROW}.)-.5)*${PITCH},(vK.y-.5)*.44);vec2 d=abs(k)-vec2(.155,.15);if(length(max(d,0.))>.06)discard;diffuseColor.rgb*=.7+.5*vK.y+.25*h12(vec2(floor(vK.x*${ROW}.),3.));`,
          );
      },
      "seat",
    );
    for (const k in C.seat) {
      const e = new THREE.Mesh(merge(C.seat[k]), seat);
      e.receiveShadow = true;
      grp.add(e);
    }
    if (C.flags) this.buildFlags(grp, C.flags);
    this.crowdN = C.n;
    this.crowdQ = null;
  };
  /* 旗子：双色布，没有任何队标 */
  P0.buildFlags = function (grp, L) {
    const hi = this.q.hi,
      g0 = new THREE.PlaneGeometry(1.15, 0.72, hi ? 12 : 6, hi ? 5 : 3),
      g = new THREE.InstancedBufferGeometry(),
      n = L.length,
      p = new Float32Array(n * 4),
      a = new Float32Array(n * 4),
      b = new Float32Array(n * 4);
    g.index = g0.index;
    g.setAttribute("position", g0.attributes.position);
    g.setAttribute("normal", g0.attributes.normal);
    g.setAttribute("uv", g0.attributes.uv);
    L.forEach((f, i) => {
      p.set(f.slice(0, 4), i * 4);
      a.set([...f[4], f[6]], i * 4);
      b.set([...f[5], f[7]], i * 4);
    });
    g.setAttribute("iP", new THREE.InstancedBufferAttribute(p, 4));
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = n;
    const m = this.std(
      { roughness: 0.8, side: THREE.DoubleSide },
      s => {
        s.vertexShader = s.vertexShader
          .replace(VC, VC + "\nattribute vec4 iP,iA,iB;uniform float uTime;varying vec2 vK;varying vec3 vA,vB2;varying float vS;")
          .replace(
            "#include <beginnormal_vertex>",
            `float ph=iA.w*30.,tt=uTime*(4.5+2.*iA.w);float w=uv.x;float an=iP.w+1.1+iA.w*.9+.45*sin(uTime*1.1+ph);vec3 ax=vec3(cos(an),0.,-sin(an)),nn=vec3(sin(an),0.,cos(an));
float th=w*7.-tt+ph+uv.y*1.3;float dz=cos(th)*.62*w;vec3 objectNormal=normalize(nn-ax*dz);`,
          )
          .replace(
            BV,
            "vK=uv;vA=iA.rgb;vB2=iB.rgb;vS=iA.w;vOc=iB.a;vec3 transformed=iP.xyz+ax*(w*1.08+.02)+nn*(sin(th)*.09*w)+vec3(0.,uv.y*.72-.16*w*w,0.);",
          );
        s.fragmentShader = s.fragmentShader
          .replace(VC, VC + "\n" + G.GLSL + "uniform float uNight;varying vec2 vK;varying vec3 vA,vB2;varying float vS;")
          .replace(
            CF,
            `float k=vS<.3?step(.5,vK.y):vS<.5?step(.5,abs(vK.x-.5)*3.):vS<.7?mod(floor(vK.x*6.)+floor(vK.y*4.),2.):step(vK.x*.8,vK.y);
vec3 x=vA,y=vB2;if(vS>=.5&&vS<.7){x=vec3(.62);y=vec3(.012);}diffuseColor.rgb=mix(x,y,k);`,
          )
          .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*uNight*.26;");
      },
      "flag",
    );
    const e = new THREE.Mesh(g, m);
    e.frustumCulled = false;
    e.receiveShadow = true;
    grp.add(e);
  };
  /* 雨下起来以后，大家陆续穿上雨衣；停了再陆续脱掉 */
  P0.crowdTick = function (dt, rain, wet) {
    const U = this.crowdU;
    if (!U) return;
    const to = this.level.wet > 0 && !this.level.sprint ? 1 : rain > 0.12 ? 1 : wet > 0.5 ? 0.75 : 0;
    U.uCoat.value = G.damp(U.uCoat.value, to, to > U.uCoat.value ? 0.16 : 0.03, dt);
  };
})();
