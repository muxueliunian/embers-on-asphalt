/* 维修人员：一套蒙皮网格，每人一行骨骼矩阵放在浮点贴图里，每档精度一次画完。
   姿势用关键姿势混合，手脚再按轮胎、风炮、千斤顶的真实位置反算。网格和贴图由 tools/people/crew.c 离线生成。 */
"use strict";
(() => {
  const VC = "#include <common>",
    BV = "#include <begin_vertex>",
    CF = "#include <color_fragment>",
    RF = "#include <roughnessmap_fragment>",
    NF = "#include <normal_fragment_maps>",
    AF = "#include <aomap_fragment>";
  const NB = 16,
    THI = 0.43,
    SHI = 0.41,
    UPA = 0.29,
    FOA = 0.255,
    W = NB * 3 + 5, // 一行：16 根骨头各 3 个像素，加上三种颜色、遮挡、地面阴影位置
    { smooth, clamp, lerp } = G;

  /* ---------- 坐标架：12 个数，原点、X、Y、Z ---------- */
  const F = n => new Float32Array(12 * n);
  /* 先侧倾，再俯仰（正数往前弯），再转向 */
  const setF = (o, k, x, y, z, yaw, pit, rol) => {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pit),
      sp = Math.sin(pit),
      cr = Math.cos(rol),
      sr = Math.sin(rol);
    o[k] = x;
    o[k + 1] = y;
    o[k + 2] = z;
    let vy = sr * cp,
      vz = -sr * sp;
    o[k + 3] = cr * cy + vz * sy;
    o[k + 4] = vy;
    o[k + 5] = -cr * sy + vz * cy;
    vy = cr * cp;
    vz = -cr * sp;
    o[k + 6] = -sr * cy + vz * sy;
    o[k + 7] = vy;
    o[k + 8] = sr * sy + vz * cy;
    o[k + 9] = cp * sy;
    o[k + 10] = sp;
    o[k + 11] = cp * cy;
  };
  const at = (f, k, x, y, z, o) => {
    for (let i = 0; i < 3; i++) o[i] = f[k + i] + f[k + 3 + i] * x + f[k + 6 + i] * y + f[k + 9 + i] * z;
    return o;
  };
  /* 从 a 到 b 的一根骨头，(fx, fy, fz) 是它的正面 */
  const boneF = (o, k, a, b, fx, fy, fz) => {
    let yx = a[0] - b[0],
      yy = a[1] - b[1],
      yz = a[2] - b[2],
      l = 1 / (Math.hypot(yx, yy, yz) || 1);
    yx *= l;
    yy *= l;
    yz *= l;
    const d = fx * yx + fy * yy + fz * yz;
    let zx = yx * d - fx,
      zy = yy * d - fy,
      zz = yz * d - fz;
    l = 1 / (Math.hypot(zx, zy, zz) || 1);
    zx *= l;
    zy *= l;
    zz *= l;
    o[k] = a[0];
    o[k + 1] = a[1];
    o[k + 2] = a[2];
    o[k + 3] = yy * zz - yz * zy;
    o[k + 4] = yz * zx - yx * zz;
    o[k + 5] = yx * zy - yy * zx;
    o[k + 6] = yx;
    o[k + 7] = yy;
    o[k + 8] = yz;
    o[k + 9] = zx;
    o[k + 10] = zy;
    o[k + 11] = zz;
  };
  /* 两段肢体反算：a 到 t，中间关节朝 (px, py, pz) 弯，结果写进 q；够不着就把 t 拉回来 */
  const ik = (a, t, l1, l2, px, py, pz, q) => {
    let dx = t[0] - a[0],
      dy = t[1] - a[1],
      dz = t[2] - a[2],
      D = Math.hypot(dx, dy, dz) || 1e-4;
    const m = clamp(D, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.998) / D;
    dx *= m;
    dy *= m;
    dz *= m;
    D *= m;
    t[0] = a[0] + dx;
    t[1] = a[1] + dy;
    t[2] = a[2] + dz;
    dx /= D;
    dy /= D;
    dz /= D;
    const c = (l1 * l1 + D * D - l2 * l2) / (2 * D),
      h = Math.sqrt(Math.max(l1 * l1 - c * c, 0)),
      e = px * dx + py * dy + pz * dz;
    px -= dx * e;
    py -= dy * e;
    pz -= dz * e;
    const l = h / (Math.hypot(px, py, pz) || 1);
    q[0] = a[0] + dx * c + px * l;
    q[1] = a[1] + dy * c + py * l;
    q[2] = a[2] + dz * c + pz * l;
  };

  /* ---------- 关键姿势。人朝 -z，单位米；手的 f 是手指方向，n 是掌心方向，e 是手肘外张程度；脚写踝关节 ---------- */
  const KEYS = ["px", "py", "pz", "lean", "bend", "twist", "roll", "hy", "hp"],
    HAND = ["x", "y", "z", "fx", "fy", "fz", "nx", "ny", "nz", "e"],
    FOOT = ["x", "y", "z", "yaw", "pit", "kx", "ky", "kz"],
    LH = 9,
    RH = 19,
    LF = 29,
    RFo = 37,
    NP = 45;
  const pose = (b, l, r, lf, rf) => new Float32Array([...b, ...l, ...r, ...lf, ...rf]);
  if (KEYS.length + 2 * HAND.length + 2 * FOOT.length !== NP) throw new Error("姿势字段数不对");
  const POSE = {
    // 站着，手自然下垂
    stand: pose(
      [0, 0.955, 0, 0.02, 0.05, 0, 0, 0, 0.02],
      [-0.27, 0.9, -0.06, 0.05, -1, -0.18, 1, 0, 0, 1],
      [0.27, 0.9, -0.06, -0.05, -1, -0.18, -1, 0, 0, 1],
      [-0.13, 0.09, 0.01, 0.18, 0, -0.2, 0, -1],
      [0.13, 0.09, 0.03, -0.18, 0, 0.2, 0, -1],
    ),
    // 抱臂
    arms: pose(
      [0.02, 0.95, 0.02, -0.04, 0.02, 0.06, 0.02, 0.1, 0.04],
      [0.1, 1.2, -0.22, 0.9, 0.25, -0.2, 0, 0, 1, 1.3],
      [-0.08, 1.16, -0.25, -0.95, 0.1, -0.1, 0, 0, 1, 1.3],
      [-0.17, 0.09, -0.02, 0.25, 0, -0.25, 0, -1],
      [0.15, 0.09, 0.05, -0.3, 0, 0.3, 0, -1],
    ),
    // 叉腰，重心在一条腿上
    hips: pose(
      [-0.05, 0.945, 0.01, 0, 0.04, -0.08, -0.05, -0.15, 0],
      [-0.23, 1.02, -0.03, 0.6, -0.55, -0.5, 1, 0, 0.3, 1.8],
      [0.2, 1.01, -0.02, -0.6, -0.55, -0.5, -1, 0, 0.3, 1.8],
      [-0.12, 0.09, 0.02, 0.15, 0, -0.2, 0, -1],
      [0.21, 0.09, -0.09, -0.45, 0, 0.35, 0, -1],
    ),
    // 背手
    back: pose(
      [0, 0.955, -0.01, -0.03, 0.0, 0, 0, 0.1, 0.06],
      [-0.03, 0.96, 0.2, 0.8, -0.5, 0, 0, 0, -1, 0.9],
      [0.05, 0.93, 0.21, -0.8, -0.5, 0, 0, 0, -1, 0.9],
      [-0.16, 0.09, 0, 0.22, 0, -0.2, 0, -1],
      [0.16, 0.09, 0, -0.22, 0, 0.2, 0, -1],
    ),
    // 单膝跪地：右膝着地，左脚在前。端风炮
    kneel: pose(
      [0.02, 0.5, 0.1, 0.22, 0.34, -0.1, 0, 0, 0.22],
      [-0.07, 0.5, -0.5, 0.35, 0.1, -0.9, 0.1, 1, 0.1, 1],
      [0.1, 0.45, -0.24, 0, 0.1, -1, -1, 0, 0, 1.1],
      [-0.2, 0.09, -0.3, 0.15, 0, -0.35, 0.3, -1],
      [0.16, 0.11, 0.47, -0.05, 1.12, 0.1, -0.7, -0.75],
    ),
    // 深蹲，双手在前。拆装轮胎
    squat: pose(
      [0, 0.44, 0.2, 0.42, 0.52, 0, 0, 0, 0.25],
      [-0.2, 0.55, -0.45, 0.4, 0.2, -0.8, 0.9, 0, -0.4, 1],
      [0.2, 0.55, -0.45, -0.4, 0.2, -0.8, -0.9, 0, -0.4, 1],
      [-0.24, 0.09, -0.02, 0.35, 0.05, -0.55, 0.3, -1],
      [0.25, 0.09, 0.06, -0.35, 0.12, 0.55, 0.3, -1],
    ),
    // 弯腰压千斤顶
    jack: pose(
      [0, 0.86, 0.12, 0.36, 0.42, 0, 0, 0, -0.05],
      [-0.17, 0.95, -0.45, 0.2, -0.3, -0.9, 0, -1, 0, 1.2],
      [0.17, 0.95, -0.45, -0.2, -0.3, -0.9, 0, -1, 0, 1.2],
      [-0.17, 0.09, -0.22, 0.15, 0, -0.2, 0, -1],
      [0.18, 0.1, 0.4, -0.3, 0.32, 0.25, 0, -1],
    ),
    // 前倾扶住车身
    brace: pose(
      [0, 0.86, 0.2, 0.34, 0.3, 0, 0, 0, -0.1],
      [-0.18, 0.9, -0.5, 0.1, 0, -1, 0, -1, 0, 1],
      [0.18, 0.9, -0.5, -0.1, 0, -1, 0, -1, 0, 1],
      [-0.18, 0.09, -0.12, 0.15, 0, -0.25, 0, -1],
      [0.2, 0.1, 0.42, -0.25, 0.3, 0.25, 0, -1],
    ),
    // 高跪，调前翼
    wing: pose(
      [0, 0.5, 0.08, 0.3, 0.52, 0.1, 0, 0, 0.3],
      [-0.16, 0.3, -0.5, 0.3, -0.5, -0.8, 0.8, 0, -0.4, 1],
      [0.05, 0.34, -0.52, 0, -0.45, -0.9, -1, 0, 0, 1.2],
      [-0.2, 0.09, -0.26, 0.15, 0, -0.4, 0.3, -1],
      [0.16, 0.11, 0.45, 0, 1.12, 0.1, -0.7, -0.75],
    ),
  };
  const mixP = (o, a, b, t) => {
    for (let i = 0; i < NP; i++) o[i] = a[i] + (b[i] - a[i]) * t;
  };

  /* 车队配色：赛服、撞色、头盔、头盔条纹。都是虚构的搭配。第 4 个是玩家的车队 */
  const TEAM = [
    [0x8e1f1f, 0x17181b, 0x9c2322, 0xd8d6d0],
    [0x23262b, 0xc96a26, 0xc96a26, 0x23262b],
    [0x1a1c20, 0x9da3a7, 0xa9aeb1, 0x2f6f73],
    [0x243357, 0x90493a, 0x24355f, 0xa04a38],
    [0xd3d3cf, 0x23262b, 0xe0dfda, 0x9a2b2b],
    [0x1c4a40, 0xb7bd3a, 0x1d5347, 0xd6d6d0],
    [0x1d3566, 0xdedcd6, 0xdcdad4, 0x1d3566],
    [0x3a3f44, 0xb23a35, 0x2c3034, 0xb23a35],
    [0x2b5f96, 0x16181c, 0x2f67a2, 0xe0dfda],
    [0x1f2126, 0x4d9a6a, 0x22252a, 0x4d9a6a],
    [0xdad8d2, 0x34373b, 0x34373b, 0xc99a2c],
  ];
  G.PIT_TEAM = TEAM;

  /* 一群人。人数固定，每人占骨骼贴图的一行 */
  class People {
    constructor(w, X, n, o) {
      const J = X.crewG,
        P = o.scene,
        q = w.q;
      this.w = w;
      this.n = n;
      this.o = o;
      this.data = new Float32Array(W * n * 4);
      const t = (this.tex = new THREE.DataTexture(this.data, W, n, THREE.RGBAFormat, THREE.FloatType));
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      this.who = Array.from({ length: n }, () => ({ on: false, x: 0, y: 0, z: 0 }));
      // 绑定姿势的逆：只存旋转和原点，用的时候现乘
      this.bind = new Float32Array(J.bind);
      const U = (this.U = { tBone: { value: t }, tCN: { value: X.crewN }, tCM: { value: X.crewM }, uOpen: { value: new THREE.Vector3(0, 1, 0) } }), // uOpen：天光从哪边来
        head = `
uniform highp sampler2D tBone;attribute float iR;attribute vec3 bw;
vec4 bt(float b,float i){return texelFetch(tBone,ivec2(int(b)*3+int(i),int(iR+.5)),0);}
vec4 b0,b1,b2;void bones(){b0=mix(bt(bw.x,0.),bt(bw.y,0.),bw.z);b1=mix(bt(bw.x,1.),bt(bw.y,1.),bw.z);b2=mix(bt(bw.x,2.),bt(bw.y,2.),bw.z);}`,
        skin = "vec4 p4=vec4(position,1.);vec3 transformed=vec3(dot(b0,p4),dot(b1,p4),dot(b2,p4));",
        m = (this.mat = w.std(
          { roughness: 0.8 },
          s => {
            Object.assign(s.uniforms, U);
            s.vertexShader = s.vertexShader
              .replace(VC, VC + head + "varying vec2 vK;varying vec3 vC0,vC1,vC2,vC3,vP0;")
              .replace("#include <beginnormal_vertex>", "bones();vec3 objectNormal=vec3(dot(b0.xyz,normal),dot(b1.xyz,normal),dot(b2.xyz,normal));")
              .replace(
                BV,
                skin +
                  "vK=uv;vP0=position;vec4 c0=bt(16.,0.),c1=bt(16.,1.),c2=bt(16.,2.),c3=bt(17.,0.);vC0=c0.rgb;vC1=c1.rgb;vC2=c2.rgb;vC3=c3.rgb;vOc=c0.a;",
              );
            s.fragmentShader = s.fragmentShader
              .replace(
                VC,
                VC +
                  "\n" +
                  G.GLSL +
                  "uniform sampler2D tCN,tCM,tMac;uniform vec3 uOpen;uniform float uWet,uNight;varying vec2 vK;varying vec3 vC0,vC1,vC2,vC3,vP0;vec3 cN,cM;",
              )
              .replace(
                CF,
                `cN=texture2D(tCN,vK).rgb;cM=texture2D(tCM,vK).rgb;float hel=step(.5,vK.x)*step(.36,vK.y)*step(vK.y,.64);vec3 mc=texture2D(tMac,vP0.xy*1.3+vP0.z*.7).rgb,mf=texture2D(tMac,vP0.xy*7.+vP0.zx*5.).rgb;
vec3 cc=mix(mix(vC0,vC1,cM.r),mix(vC2,vC3,cM.r),hel);cc=mix(cc,vec3(.017,.018,.020)*(.8+.5*mf.g),cM.g);
float low=sst(.55,.10,vP0.y);cc*=mix(1.,.80+.36*mc.g,1.-hel*.7);cc=mix(cc,vec3(.09,.085,.075),(1.-hel)*.10*sst(.45,.75,mc.b+low*.3));diffuseColor.rgb=cc*mix(1.,.62,uWet*(1.-hel)*(1.-cM.g*.6));`,
              )
              .replace(RF, "float roughnessFactor=mix(mix(.86,.30,sst(.0,.6,cM.b)),.055,sst(.75,1.,cM.b));roughnessFactor=mix(roughnessFactor,roughnessFactor*.62,uWet);")
              .replace(
                NF,
                `{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vK),s1=dFdy(vK);float dt=s0.x*s1.y-s1.x*s0.y;float sg=dt<0.?-1.:1.;vec3 T=(q0*s1.y-q1*s0.y)*sg,B=(q1*s0.x-q0*s1.x)*sg;T-=normal*dot(T,normal);B-=normal*dot(B,normal);
vec2 n2=(cN.rg*2.-1.)*mix(1.6,1.,hel);n2*=min(1.,.96/max(length(n2),1e-4));float wv=sst(3.2,.8,length(vViewPosition))*(1.-hel)*(1.-cM.b);n2+=(mf.rb-.5)*.22*wv;normal=normalize(T*(n2.x/max(length(T),1e-9))+B*(n2.y/max(length(B),1e-9))+normal*sqrt(max(1.-dot(n2,n2),.05)));}`,
              )
              .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*uNight*.02;")
              .replace(AF, AF + "\n{float ao=cN.b,op=dot(inverseTransformDirection(normal,viewMatrix),uOpen)*.5+.5;ao*=mix(.7,1.,ao);reflectedLight.indirectDiffuse*=ao*mix(.38,1.45,op*op*(3.-2.*op));reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=.45+.55*ao;}");
          },
          "crew4",
        ));
      const dm = (this.dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
      dm.onBeforeCompile = s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = s.vertexShader.replace(VC, VC + head).replace(BV, "bones();" + skin);
      };
      dm.customProgramCacheKey = () => "crewD";
      // 三档精度
      this.lod = J.lod.map(l => {
        const p = G.b64(l.pos, Uint16Array),
          a = new Float32Array(l.n * 3),
          g = new THREE.InstancedBufferGeometry();
        for (let i = 0; i < l.n * 3; i++) a[i] = l.lo[i % 3] + ((l.hi[i % 3] - l.lo[i % 3]) * p[i]) / 65535;
        g.setAttribute("position", new THREE.BufferAttribute(a, 3));
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(G.b64(l.nrm, Int8Array)).map(v => v / 127), 3));
        g.setAttribute("uv", new THREE.BufferAttribute(G.b64(l.uv, Uint16Array), 2, true));
        const b = G.b64(l.bw, Uint8Array),
          c = new Float32Array(l.n * 3);
        for (let i = 0; i < l.n * 3; i++) c[i] = i % 3 === 2 ? b[i] / 255 : b[i];
        g.setAttribute("bw", new THREE.BufferAttribute(c, 3));
        g.setIndex(new THREE.BufferAttribute(G.b64(l.idx, Uint16Array), 1));
        const r = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
        r.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute("iR", r);
        g.instanceCount = 0;
        const e = new THREE.Mesh(g, m);
        e.customDepthMaterial = dm;
        e.castShadow = e.receiveShadow = true;
        e.frustumCulled = false;
        P.add(e);
        return { e, r, k: 0 };
      });
      // 脚下的软阴影
      {
        const g = new THREE.InstancedBufferGeometry(),
          c = new THREE.PlaneGeometry(2, 2),
          fog = w.scene.fog;
        g.index = c.index;
        g.setAttribute("position", c.attributes.position);
        this.blobR = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
        g.setAttribute("iR", this.blobR);
        g.instanceCount = 0;
        const e = (this.blob = new THREE.Mesh(
          g,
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
            uniforms: {
              tBone: U.tBone,
              k: { value: w.E.sunC[0] > 0 ? 0.42 : 0.62 },
              fd: {
                get value() {
                  return fog.density;
                },
                set value(v) {},
              },
            },
            vertexShader: `uniform highp sampler2D tBone;attribute float iR;varying vec2 u;varying vec3 p;
void main(){vec4 g=texelFetch(tBone,ivec2(${W - 1},int(iR+.5)),0);u=position.xy;vec4 q=viewMatrix*vec4(g.x+u.x*g.w,g.y+.024,g.z-u.y*g.w,1.);p=q.xyz;gl_Position=projectionMatrix*q;}`,
            fragmentShader: `uniform float k,fd;varying vec2 u;varying vec3 p;
void main(){float r=dot(u,u);if(r>1.)discard;float a=(1.-r)*(1.-r);gl_FragColor=vec4(0.,0.,0.,k*a*exp(-fd*length(p)));}`,
          }),
        ));
        e.frustumCulled = false;
        e.renderOrder = 1;
        P.add(e);
      }
      this.fr = F(NB); // 临时：当前各骨头的坐标架
      this.a = [0, 0, 0];
      this.t = [0, 0, 0];
      this.q = [0, 0, 0];
      this.b = [0, 0, 0];
      this.near = q.hi ? [8, 26] : q.msaa ? [4.5, 16] : [2.6, 10];
    }
    /* 衣服颜色和受遮挡的程度，只在换人时写 */
    paint(i, team, oc) {
      const D = this.data,
        c = (this.col = this.col || new THREE.Color()),
        k = i * W * 4 + NB * 12;
      TEAM[team % TEAM.length].forEach((h, j) => {
        c.set(h).convertSRGBToLinear();
        D[k + j * 4] = c.r;
        D[k + j * 4 + 1] = c.g;
        D[k + j * 4 + 2] = c.b;
        D[k + j * 4 + 3] = j ? 1 : oc;
      });
    }
    /* 按姿势 p 解出全身，写进第 i 行。R 是人的脚底坐标架（世界坐标），k 是身高比例 */
    put(i, p, R, k) {
      const f = this.fr,
        a = this.a,
        t = this.t,
        q = this.q,
        b = this.b,
        L = p[3],
        Bn = p[4];
      setF(f, 0, p[0], p[1], p[2], p[5] * -0.3, L, p[6]);
      at(f, 0, 0, 0.11, 0, a);
      setF(f, 12, a[0], a[1], a[2], p[5] * 0.3, L + Bn * 0.42, p[6] * 0.4);
      at(f, 12, 0, 0.17, 0, a);
      setF(f, 24, a[0], a[1], a[2], p[5], L + Bn, -p[6] * 0.4);
      at(f, 24, 0, 0.235, 0.01, a);
      setF(f, 36, a[0], a[1], a[2], p[7], p[8], 0);
      for (let e = 0; e < 2; e++) {
        const s = e ? 1 : -1,
          h = e ? RH : LH,
          g = e ? RFo : LF,
          ua = (e ? 7 : 4) * 12,
          th = (e ? 13 : 10) * 12;
        // 手臂
        at(f, 24, s * 0.18, 0.165, 0, a);
        t[0] = p[h];
        t[1] = p[h + 1];
        t[2] = p[h + 2];
        const px = s * 0.75 * p[h + 9],
          py = -0.6,
          pz = 0.45;
        ik(a, t, UPA, FOA, px, py, pz, q);
        boneF(f, ua, a, q, -px, -py, -pz);
        boneF(f, ua + 12, q, t, -px, -py, -pz);
        // 手：掌心和手指方向，手腕最多折到一定角度
        {
          const wx = t[0] - q[0],
            wy = t[1] - q[1],
            wz = t[2] - q[2],
            wl = 1 / (Math.hypot(wx, wy, wz) || 1);
          let fx = p[h + 3],
            fy = p[h + 4],
            fz = p[h + 5],
            l = 1 / (Math.hypot(fx, fy, fz) || 1);
          fx = fx * l + wx * wl * 0.7;
          fy = fy * l + wy * wl * 0.7;
          fz = fz * l + wz * wl * 0.7;
          l = 1 / (Math.hypot(fx, fy, fz) || 1);
          const yx = -fx * l,
            yy = -fy * l,
            yz = -fz * l;
          let X = -s * p[h + 6],
            Y = -s * p[h + 7],
            Z = -s * p[h + 8];
          const d = X * yx + Y * yy + Z * yz;
          X -= yx * d;
          Y -= yy * d;
          Z -= yz * d;
          l = 1 / (Math.hypot(X, Y, Z) || 1);
          X *= l;
          Y *= l;
          Z *= l;
          const o = ua + 24;
          f[o] = t[0];
          f[o + 1] = t[1];
          f[o + 2] = t[2];
          f[o + 3] = X;
          f[o + 4] = Y;
          f[o + 5] = Z;
          f[o + 6] = yx;
          f[o + 7] = yy;
          f[o + 8] = yz;
          f[o + 9] = Y * yz - Z * yy;
          f[o + 10] = Z * yx - X * yz;
          f[o + 11] = X * yy - Y * yx;
        }
        // 腿
        at(f, 0, s * 0.092, -0.045, 0, a);
        t[0] = p[g];
        t[1] = p[g + 1];
        t[2] = p[g + 2];
        ik(a, t, THI, SHI, p[g + 5], p[g + 6], p[g + 7], q);
        boneF(f, th, a, q, p[g + 5], p[g + 6], p[g + 7]);
        boneF(f, th + 12, q, t, p[g + 5], p[g + 6], p[g + 7]);
        setF(f, th + 24, t[0], t[1], t[2], p[g + 3], p[g + 4], 0);
        b[e] = p[g + 2];
      }
      // 世界矩阵 = 脚底坐标架 × 当前骨头 × 绑定姿势的逆，按行写进贴图
      const D = this.data,
        Bd = this.bind,
        row = i * W * 4;
      for (let j = 0; j < NB; j++) {
        const c = j * 12;
        for (let r = 0; r < 3; r++) {
          const R0 = R[3 + r] * k,
            R1 = R[6 + r] * k,
            R2 = R[9 + r] * k,
            x = R0 * f[c + 3] + R1 * f[c + 4] + R2 * f[c + 5],
            y = R0 * f[c + 6] + R1 * f[c + 7] + R2 * f[c + 8],
            z = R0 * f[c + 9] + R1 * f[c + 10] + R2 * f[c + 11],
            o = row + (j * 3 + r) * 4,
            m0 = x * Bd[c + 3] + y * Bd[c + 6] + z * Bd[c + 9],
            m1 = x * Bd[c + 4] + y * Bd[c + 7] + z * Bd[c + 10],
            m2 = x * Bd[c + 5] + y * Bd[c + 8] + z * Bd[c + 11];
          D[o] = m0;
          D[o + 1] = m1;
          D[o + 2] = m2;
          D[o + 3] = R[r] + R0 * f[c] + R1 * f[c + 1] + R2 * f[c + 2] - m0 * Bd[c] - m1 * Bd[c + 1] - m2 * Bd[c + 2];
        }
      }
      const zc = (b[0] + b[1] + p[2]) / 3,
        g = row + (W - 1) * 4,
        w = this.who[i];
      D[g] = R[0] + R[9] * zc;
      D[g + 1] = R[1] + R[10] * zc;
      D[g + 2] = R[2] + R[11] * zc;
      D[g + 3] = (0.42 + Math.abs(b[0] - b[1]) * 0.45 + (p[1] < 0.7 ? 0.12 : 0)) * k;
      w.on = true;
      w.x = R[0];
      w.y = R[1];
      w.z = R[2];
      this.dirty = true;
    }
    hide(i) {
      this.who[i].on = false;
    }
    /* 按到镜头的距离分到三档里 */
    sort(c) {
      const L = this.lod,
        N = this.near;
      let nb = 0;
      for (const l of L) l.k = 0;
      for (let i = 0; i < this.n; i++) {
        const w = this.who[i];
        if (!w.on) continue;
        const d = Math.hypot(w.x - c.x, w.y + 0.9 - c.y, w.z - c.z);
        if (d > 230) continue;
        const l = L[d < N[0] ? 0 : d < N[1] ? 1 : 2];
        l.r.array[l.k++] = i;
        if (d < 70) this.blobR.array[nb++] = i;
      }
      for (const l of L) {
        l.e.geometry.instanceCount = l.k;
        l.e.visible = l.k > 0;
        l.r.needsUpdate = true;
      }
      this.blob.geometry.instanceCount = nb;
      this.blob.visible = nb > 0;
      this.blobR.needsUpdate = true;
      if (this.dirty) this.tex.needsUpdate = true;
      this.dirty = false;
    }
  }

  /* ---------- 工具：风炮、千斤顶、气管 ---------- */
  G.crewTools = mergeC => {
    const L = [],
      K = 0x0d0e10,
      D = 0x26292d,
      M = 0x8b9095,
      cyl = (r0, r1, z0, z1, n) => new THREE.CylinderGeometry(r1, r0, z1 - z0, n || 14).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2),
      box = (x, y, z, a, b, c) => new THREE.BoxGeometry(x, y, z).translate(a, b, c);
    // 风炮：套筒朝 -z，原点在套筒口
    L.push([cyl(0.036, 0.04, 0, 0.075), M], [cyl(0.03, 0.03, 0.075, 0.115), K], [cyl(0.05, 0.047, 0.115, 0.27), D], [cyl(0.047, 0.036, 0.27, 0.335), K]);
    L.push([cyl(0.0515, 0.0515, 0.15, 0.162), 0xb8432c], [cyl(0.0505, 0.0505, 0.24, 0.246), M]);
    L.push([box(0.036, 0.135, 0.044, 0, -0.095, 0.295).rotateX(0), K], [box(0.03, 0.02, 0.05, 0, -0.05, 0.262), D], [box(0.022, 0.035, 0.1, 0, 0.056, 0.2), D]);
    const gun = mergeC(L.splice(0));
    // 千斤顶：原点在支点，横梁朝 +z 伸到把手
    L.push([box(0.06, 0.05, 1.25, 0, 0.02, 0.62), D], [box(0.17, 0.03, 0.2, 0, 0.05, -0.12), K], [box(0.05, 0.05, 0.3, 0.075, 0.02, 0.05), D], [box(0.05, 0.05, 0.3, -0.075, 0.02, 0.05), D]);
    L.push([new THREE.CylinderGeometry(0.017, 0.017, 0.5, 10).rotateZ(Math.PI / 2).translate(0, 0.02, 1.26), K]);
    for (const s of [-1, 1]) {
      L.push([new THREE.CylinderGeometry(0.055, 0.055, 0.035, 16).rotateZ(Math.PI / 2).translate(s * 0.125, -0.02, 0.06), K]);
      L.push([new THREE.CylinderGeometry(0.03, 0.03, 0.037, 10).rotateZ(Math.PI / 2).translate(s * 0.126, -0.02, 0.06), M]);
      L.push([new THREE.CylinderGeometry(0.024, 0.024, 0.1, 10).rotateZ(Math.PI / 2).translate(s * 0.2, 0.02, 1.26), 0xb8432c]);
    }
    return { gun, jack: mergeC(L) };
  };
  /* 气管：从风炮尾部垂到龙门架，顶点着色器里算三次曲线 */
  G.hoseGeo = n => {
    const c = new THREE.CylinderGeometry(1, 1, 1, 7, 18, true).translate(0, 0.5, 0),
      g = new THREE.InstancedBufferGeometry();
    g.index = c.index;
    g.setAttribute("position", c.attributes.position);
    g.setAttribute("normal", c.attributes.normal);
    g.setAttribute("uv", c.attributes.uv);
    for (const k of ["iA", "iB"]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    return g;
  };
  G.hoseMat = w =>
    w.std(
      { color: 0x0b0c0d, roughness: 0.5 },
      s => {
        s.vertexShader = s.vertexShader
          .replace(
            VC,
            VC +
              "\nattribute vec4 iA,iB;vec3 hz(float t){vec3 a=iA.xyz,d=iB.xyz,b=a+vec3(0.,-.30,0.)+(d-a)*vec3(.55,0.,.55),c=d+vec3(0.,-1.35,0.);float u=1.-t;return a*u*u*u+b*3.*u*u*t+c*3.*u*t*t+d*t*t*t;}",
          )
          .replace(
            "#include <beginnormal_vertex>",
            "float ht=position.y;vec3 hp=hz(ht),hd=normalize(hz(ht+.01)-hz(ht-.01)),hx=normalize(cross(hd,vec3(.31,.2,.93))),hy=cross(hx,hd);vec3 objectNormal=hx*position.x+hy*position.z;",
          )
          .replace(BV, "vec3 transformed=hp+objectNormal*.0125;vOc=.3;");
      },
      "hose",
    );

  G.People = People;
  G.CREW = { POSE, LH, RH, LF, RF: RFo, NP, mixP, setF, at, F, lerp, smooth };
})();
