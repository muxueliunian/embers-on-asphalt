/* 画面管线：画质档位、素材加载、HDR 渲染目标、泛光、环境光遮蔽、运动模糊、面罩雨水、色调映射。 */
"use strict";
(() => {
  /* 画质档。0-2 面向手机，3-4 面向带独立显卡的电脑。hi 决定是否下载大贴图。 */
  G.QUALITY = [
    {
      name: "流畅",
      pr: 1,
      cap: 1280,
      msaa: 0,
      shadow: 1024,
      ssr: 0,
      ao: 0,
      grass: 0,
      mb: 5,
      bloom: 4,
      aniso: 4,
      trees: 0.45,
      mirror: 4,
      mirW: 256,
      visor: 512,
      drops: 260,
      rain: 0.5,
      spray: 0.55,
      hi: false,
    },
    {
      name: "均衡",
      pr: 1.5,
      cap: 1600,
      msaa: 2,
      shadow: 2048,
      ssr: 10,
      ao: 0,
      grass: 2600,
      mb: 6,
      bloom: 5,
      aniso: 8,
      trees: 0.7,
      mirror: 3,
      mirW: 384,
      visor: 768,
      drops: 460,
      rain: 0.8,
      spray: 0.8,
      hi: false,
    },
    {
      name: "精细",
      pr: 2,
      cap: 2200,
      msaa: 4,
      shadow: 2048,
      ssr: 16,
      ao: 1,
      grass: 7000,
      mb: 8,
      bloom: 5,
      aniso: 8,
      trees: 1,
      mirror: 2,
      mirW: 512,
      visor: 1024,
      drops: 760,
      rain: 1,
      spray: 1,
      hi: false,
    },
    {
      name: "极高",
      pr: 2,
      cap: 2560,
      msaa: 4,
      shadow: 4096,
      ssr: 26,
      ao: 1,
      grass: 20000,
      mb: 11,
      bloom: 6,
      aniso: 16,
      trees: 1.4,
      mirror: 1,
      mirW: 1024,
      visor: 1536,
      drops: 1300,
      rain: 1.5,
      spray: 1.5,
      hi: true,
    },
    {
      name: "极致",
      pr: 2,
      cap: 3840,
      ss: 1.25,
      msaa: 4,
      shadow: 6144,
      ssr: 44,
      ao: 2,
      grass: 46000,
      mb: 16,
      bloom: 7,
      aniso: 16,
      trees: 1.9,
      mirror: 1,
      mirW: 1536,
      mirBoth: true,
      visor: 2048,
      drops: 2000,
      rain: 2.2,
      spray: 2.2,
      hi: true,
    },
  ];
  /* ---------- 素材 ---------- */
  G.loadImage =
    G.loadImage ||
    (url =>
      new Promise((ok, no) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => no(new Error("素材没有下载成功：" + url));
        im.src = G.BASE + url;
      }));
  G.loadJSON =
    G.loadJSON ||
    (url =>
      fetch(G.BASE + url).then(r => {
        if (!r.ok) throw new Error("素材没有下载成功：" + url);
        return r.json();
      }));
  const cache = new Map();
  /* 贴图约定：v=0 是图片顶边。srgb 贴图由显卡解码 */
  G.tex = (url, o) => {
    if (cache.has(url)) return cache.get(url);
    o = o || {};
    const p = G.loadImage(url).then(im => {
      const t = im.data ? new THREE.DataTexture(im.data, im.width, im.height, THREE.RGBAFormat) : new THREE.Texture(im);
      t.flipY = false;
      t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.wrapS = o.clamp && !o.wrapS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = o.mip !== false;
      t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
      t.anisotropy = o.aniso || 1;
      if (o.srgb) t.encoding = THREE.sRGBEncoding;
      t.needsUpdate = true;
      return t;
    });
    cache.set(url, p);
    p.catch(() => cache.delete(url));
    return p;
  };
  G.freeTex = keep => {
    for (const [k, p] of cache)
      if (!keep(k)) {
        cache.delete(k);
        p.then(t => t.dispose()).catch(() => {});
      }
  };
  G.b64 = (s, T) => {
    const b = atob(s),
      n = b.length,
      u = new Uint8Array(n);
    for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i);
    return new T(u.buffer);
  };

  /* ---------- 公共着色器片段 ---------- */
  G.GLSL = `
float sst(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
`;
  /* 大气透视：按距离衰减，并朝太阳方向带一点散射色 */
  const FC = THREE.ShaderChunk;
  G.FOG = {
    uFogSun: { value: new THREE.Vector3(0, 1, 0) },
    uFogSunC: { value: new THREE.Color(0, 0, 0) },
    uWkN: { value: 0 },
    uWkA: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
    uWkB: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1, 0, 1, 1)) },
    uWkR: { value: new THREE.Vector4() },
    uWkC: { value: new THREE.Color(0, 0, 0) },
  };
  /* 车后的水雾是有位置和形状的：每辆车后面挂两团长条形的高斯密度，沿视线积分有解析解，不用步进。
     A = 中心和密度，B = 朝向 (x,z)、纵向和横向的 1/尺度；R = 尾灯位置和强度，雾里的红光按视线到灯的距离散开 */
  G.WAKE = `uniform int uWkN;uniform vec4 uWkA[5],uWkB[5],uWkR;uniform vec3 uWkC;
float wkE(float x){return sign(x)*sqrt(1.-exp(-1.2732*x*x));}
vec3 wake(vec3 c,vec3 r,float D){float od=0.;for(int i=0;i<5;i++){if(i>=uWkN)break;vec4 A=uWkA[i],B=uWkB[i];vec3 o=cameraPosition-A.xyz,k=vec3(B.z,B.w,B.w*1.55);vec3 q=vec3(o.x*B.x+o.z*B.y,o.z*B.x-o.x*B.y,o.y)*k,e=vec3(r.x*B.x+r.z*B.y,r.z*B.x-r.x*B.y,r.y)*k;float a=max(dot(e,e),1e-5),b=dot(q,e),s=sqrt(a),m=dot(q,q)-b*b/a;if(m<7.)od+=A.w*exp(-m)*.8862/s*(wkE(s*D+b/s)-wkE(b/s));}
c=mix(uWkC,c,exp(-od));if(uWkR.w>0.){vec3 L=uWkR.xyz-cameraPosition;float t=dot(L,r),h=sqrt(max(dot(L,L)-t*t,0.)+.03);c+=vec3(1.,.055,.035)*uWkR.w*max(atan((D-t)/h)+atan(t/h),0.)/h*exp(-h*1.15);}return c;}
`;
  FC.fog_pars_vertex = "#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif";
  FC.fog_vertex = "#ifdef USE_FOG\nvFogV=(vec4(-mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif";
  FC.fog_pars_fragment =
    "#ifdef USE_FOG\n" +
    G.WAKE +
    "uniform vec3 fogColor;varying vec3 vFogV;uniform float fogDensity;uniform vec3 uFogSun,uFogSunC;\nvec3 fogApply(vec3 c){float d=length(vFogV);float f=1.-exp(-fogDensity*d);float s=pow(max(dot(-vFogV/max(d,.01),uFogSun),0.),6.);c=mix(c,fogColor+uFogSunC*s,f);return uWkN>0?wake(c,-vFogV/max(d,.01),d):c;}\n#endif";
  FC.fog_fragment = "#ifdef USE_FOG\ngl_FragColor.rgb=fogApply(gl_FragColor.rgb);\n#endif";
  G.patch = (m, fn, key) => {
    m.onBeforeCompile = (s, r) => {
      Object.assign(s.uniforms, G.FOG);
      if (fn) fn(s, r);
    };
    m.customProgramCacheKey = () => key || "p";
    return m;
  };

  const FSV = "varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}";
  const tri = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    return g;
  };
  const T0 = () => ({ value: null }),
    V2 = () => ({ value: new THREE.Vector2() });
  G.fsPass = (frag, uni, defs) =>
    new THREE.ShaderMaterial({
      vertexShader: FSV,
      fragmentShader: "varying vec2 vUv;\n" + G.GLSL + frag,
      uniforms: uni,
      defines: defs || {},
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      toneMapped: false,
      fog: false,
    });

  class Pipe {
    constructor(r, q) {
      this.r = r;
      this.q = q;
      r.outputEncoding = THREE.LinearEncoding;
      r.toneMapping = THREE.NoToneMapping;
      r.autoClear = false;
      r.info.autoReset = false;
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.sc = new THREE.Scene();
      this.mesh = new THREE.Mesh(tri());
      this.mesh.frustumCulled = false;
      this.sc.add(this.mesh);
      const f = r.extensions.has("EXT_color_buffer_float") || r.extensions.has("EXT_color_buffer_half_float");
      this.type = f ? THREE.HalfFloatType : THREE.UnsignedByteType;
      this.pvp = new THREE.Matrix4();
      this.vp = new THREE.Matrix4();
      this.ivp = new THREE.Matrix4();
      this.first = true;
      this.frame = 0;
      this.exposure = 1;
      this.bloomK = 0.05;
      this.visor = null;
      this.mats();
    }
    rt(w, h, o) {
      return new THREE.WebGLRenderTarget(
        Math.max(1, w | 0),
        Math.max(1, h | 0),
        Object.assign(
          { type: this.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false },
          o,
        ),
      );
    }
    draw(mat, target) {
      this.mesh.material = mat;
      this.r.setRenderTarget(target);
      this.r.render(this.sc, this.cam);
    }
    resize(w, h) {
      if (this.w === w && this.h === h) return;
      this.free();
      this.w = w;
      this.h = h;
      const q = this.q,
        U8 = { type: THREE.UnsignedByteType };
      this.main = (q.ssr ? [0, 1] : [0]).map(() => {
        const t = this.rt(w, h, { depthBuffer: true, samples: q.msaa, stencilBuffer: false });
        t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
        return t;
      });
      this.B = [];
      let s = q.bloom < 5 ? 2 : 1,
        bw = w >> s,
        bh = h >> s;
      for (let i = 0; i < q.bloom && Math.min(bw, bh) > 3; i++) {
        this.B.push([this.rt(bw, bh), this.rt(bw, bh)]);
        bw >>= 1;
        bh >>= 1;
      }
      this.bn = this.rt(this.B[0][0].width, this.B[0][0].height);
      if (q.ao) {
        const k = 2;
        this.A = [this.rt(w / k, h / k, U8), this.rt(w / k, h / k, U8)];
      }
      this.ldr = this.rt(w, h, U8);
      this.first = true;
    }
    free() {
      for (const t of [].concat(this.main || [], ...(this.B || []), this.A || [], this.ldr || [], this.bn || [])) {
        if (t.depthTexture) t.depthTexture.dispose();
        t.dispose();
      }
      this.w = this.h = 0;
    }
    get cur() {
      return this.main[this.frame % this.main.length];
    }
    get prev() {
      return this.main[(this.frame + 1) % this.main.length];
    }
    mats() {
      const P = G.fsPass;
      this.mDown = P(
        `uniform sampler2D t;uniform vec2 px;uniform float k0;vec3 s(vec2 o){return min(texture2D(t,vUv+o*px).rgb,vec3(60.));}
void main(){vec3 a=s(vec2(-2.,2.)),b=s(vec2(0.,2.)),c=s(vec2(2.,2.)),d=s(vec2(-2.,0.)),e=s(vec2(0.)),f=s(vec2(2.,0.)),g=s(vec2(-2.,-2.)),h=s(vec2(0.,-2.)),i=s(vec2(2.,-2.)),j=s(vec2(-1.,1.)),k=s(vec2(1.,1.)),l=s(vec2(-1.,-1.)),m=s(vec2(1.,-1.));vec3 o=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;if(k0>0.){float L=max(o.r,max(o.g,o.b));o*=1./(1.+L*.02);}gl_FragColor=vec4(o,1.);}`,
        { t: T0(), px: V2(), k0: { value: 0 } },
      );
      this.mUp = P(
        `uniform sampler2D t,u;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,vUv).rgb;vec3 s=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);s+=texture2D(u,vUv+vec2(x,y)*px*1.1).rgb*w;}gl_FragColor=vec4(c+s/16.*k,1.);}`,
        { t: T0(), u: T0(), px: V2(), k: { value: 0.92 } },
      );
      this.mNorm = P("uniform sampler2D t;uniform float k;void main(){gl_FragColor=vec4(texture2D(t,vUv).rgb*k,1.);}", {
        t: T0(),
        k: { value: 1 },
      });
      // 地平线环境光遮蔽
      this.mAO = P(
        `uniform sampler2D d,c;uniform mat4 iP;uniform vec2 px;uniform float R,asp,fy;vec3 vp(vec2 u){u=(floor(u/px+.01)+.5)*px;float z=textureLod(d,u,0.).r;vec4 p=iP*vec4(vec3(u,z)*2.-1.,1.);return p.xyz/p.w;}
void main(){float m=textureLod(c,vUv,0.).a;vec3 P=vp(vUv);if(m<.05||-P.z>160.){gl_FragColor=vec4(1.);return;}vec3 dx=vp(vUv+vec2(px.x,0.))-P,dx2=P-vp(vUv-vec2(px.x,0.)),dy=vp(vUv+vec2(0.,px.y))-P,dy2=P-vp(vUv-vec2(0.,px.y));dx=abs(dx.z)<abs(dx2.z)?dx:dx2;dy=abs(dy.z)<abs(dy2.z)?dy:dy2;vec3 N=normalize(cross(dx,dy));
float rad=clamp(R*fy/-P.z,px.y*3.,.18);float nz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float ao=0.;for(int s=0;s<SL;s++){float a=(float(s)+nz)*3.14159/float(SL);vec2 o=vec2(cos(a),sin(a))*vec2(1./asp,1.)*rad;for(int k=-1;k<2;k+=2){float hz=.08;for(int i=1;i<=ST;i++){float t=(float(i)-.5*nz)/float(ST);vec3 q=vp(vUv+o*t*t*float(k))-P;float l=length(q);float h=dot(q/max(l,1e-4),N);hz=max(hz,mix(h,0.,sst(R*.5,R*1.4,l)));}ao+=1.-hz*hz-hz*.12;}}ao/=float(SL)*2.;gl_FragColor=vec4(vec3(clamp(ao,0.,1.)),1.);}`,
        { d: T0(), c: T0(), iP: { value: new THREE.Matrix4() }, px: V2(), R: { value: 1.1 }, asp: { value: 1 }, fy: { value: 1 } },
        { SL: this.q.ao > 1 ? 4 : 2, ST: this.q.ao > 1 ? 6 : 4 },
      );
      this.mAOb = P(
        `uniform sampler2D t,d;uniform vec2 dir;uniform float zn,zf;float lz(vec2 u){float z=textureLod(d,u,0.).r*2.-1.;return 2.*zn*zf/(zf+zn-z*(zf-zn));}void main(){float z=lz(vUv),s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 u=vUv+dir*float(i);float k=exp(-float(i*i)*.18)*max(0.,1.-abs(lz(u)-z)/(z*.04+.05));s+=textureLod(t,u,0.).r*k;w+=k;}gl_FragColor=vec4(vec3(s/max(w,1e-3)),1.);}`,
        { t: T0(), d: T0(), dir: V2(), zn: { value: 0.06 }, zf: { value: 2700 } },
      );
      // 合成：运动模糊、泛光、面罩水、曝光与 AgX 色调映射
      this.mComp = P(
        `uniform sampler2D c,d,bl,ao,vz,vb;uniform mat4 iVP,pVP;uniform vec2 px;uniform float ex,shut,bk,aoK,asp,tm,vig,film,wash,sat,con;uniform vec3 fogc,tint;
vec3 agx(vec3 v){const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);v=M*max(v,vec3(1e-6));v=clamp((log2(v)+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;v=pow(max(v,vec3(0.)),vec3(con));float l=dot(v,vec3(.2126,.7152,.0722));v=l+sat*(v-l);return clamp(I*v,0.,1.);}
vec4 mb(vec2 uv,float nz){vec4 c0=textureLod(c,uv,0.);if(c0.a<.03)return c0;float z=textureLod(d,uv,0.).r;vec4 w=iVP*vec4(vec3(uv,z)*2.-1.,1.);vec4 p=pVP*vec4(w.xyz/w.w,1.);vec2 v=(uv-(p.xy/p.w*.5+.5))*shut*c0.a;float l=length(v*vec2(asp,1.));if(l<px.y*.7)return c0;v*=min(1.,.085/l);vec3 s=c0.rgb;float n=1.;for(int i=0;i<MB;i++){float t=(float(i)+nz)/float(MB)-.5;vec4 q=textureLod(c,uv+v*t,0.);float k=step(.03,q.a);s+=min(q.rgb,vec3(40.))*k;n+=k;}return vec4(s/n,c0.a);}
vec3 scene(vec2 uv,float nz){vec4 a=mb(uv,nz);vec3 o=a.rgb;if(aoK>0.)o*=mix(1.,textureLod(ao,uv,0.).r,aoK*step(.03,a.a));return o;}
void main(){vec2 uv=vUv;float nz=fract(52.9829189*fract(dot(gl_FragCoord.xy+tm*vec2(17.3,9.1),vec2(.06711056,.00583715))));vec3 o;vec2 q=uv-.5;float r2=dot(q*vec2(asp,1.),q*vec2(asp,1.));
#ifdef VISOR
vec4 W=texture2D(vz,uv);vec2 n=(W.xy-.5)*2.;float th=W.z,fm=W.w;float drop=sst(.02,.16,th);
o=scene(uv+n*film*.012*(1.-drop)*sst(.03,.12,length(n)),nz);
if(drop>.003){float m=length(n);vec2 ru=clamp(uv-n*(.16+.30*th)*vec2(1.,asp*.62),vec2(.004),vec2(.996));vec3 rf=texture2D(vb,ru).rgb*.62+texture2D(vb,mix(uv,ru,.55)).rgb*.38;float e=sst(.62,1.02,m);rf*=mix(1.12,.20,e*e);float up=sst(.25,.95,n.y);rf+=fogc*(.42*pow(up,3.)*sst(.55,.95,m));vec2 hp=n-vec2(-.36,.52);rf+=(fogc*1.7+.10)*exp(-dot(hp,hp)*34.);o=mix(o,rf,drop);}
vec3 blur=texture2D(vb,uv+n*.01).rgb;float fogA=clamp(fm*.34+wash*.10,0.,.5);o=mix(o,mix(blur,fogc*.92,.35+.35*wash),fogA*(1.-drop*.35));
#else
o=scene(uv,nz);
#endif
o=mix(o,textureLod(bl,uv,0.).rgb,bk);o*=1.-vig*r2*1.05;gl_FragColor=vec4(agx(o*ex*tint),1.);}`,
        {
          c: T0(),
          d: T0(),
          bl: T0(),
          ao: T0(),
          vz: T0(),
          vb: T0(),
          iVP: { value: this.ivp },
          pVP: { value: this.pvp },
          px: V2(),
          ex: { value: 1 },
          shut: { value: 0.5 },
          bk: { value: 0.06 },
          aoK: { value: 0 },
          asp: { value: 1 },
          tm: { value: 0 },
          vig: { value: 0.42 },
          film: { value: 1 },
          wash: { value: 0 },
          sat: { value: 1.18 },
          con: { value: 1.22 },
          fogc: { value: new THREE.Color(0.5, 0.5, 0.5) },
          tint: { value: new THREE.Color(1, 1, 1) },
        },
        { MB: this.q.mb },
      );
      // 收尾：边缘抗锯齿、轻锐化、色散、颗粒
      this.mFin = P(
        `uniform sampler2D t;uniform vec2 px;uniform float tm,gr,sh,ca;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec2 q=vUv-.5;vec2 k=q*dot(q,q)*ca;vec3 m=texture2D(t,vUv).rgb;vec3 nw=texture2D(t,vUv+vec2(-1.,1.)*px).rgb,ne=texture2D(t,vUv+px).rgb,sw=texture2D(t,vUv-px).rgb,se=texture2D(t,vUv+vec2(1.,-1.)*px).rgb;float lm=L(m),a=L(nw),b=L(ne),c=L(sw),d=L(se),mn=min(lm,min(min(a,b),min(c,d))),mx=max(lm,max(max(a,b),max(c,d)));vec3 o;
if(mx-mn>max(.045,mx*.13)){vec2 dr=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float rd=max((a+b+c+d)*.03125,.0078);dr=clamp(dr/(min(abs(dr.x),abs(dr.y))+rd),-6.,6.)*px;vec3 A=.5*(texture2D(t,vUv+dr*(1./3.-.5)).rgb+texture2D(t,vUv+dr*(2./3.-.5)).rgb);vec3 B=A*.5+.25*(texture2D(t,vUv-dr*.5).rgb+texture2D(t,vUv+dr*.5).rgb);float lb=L(B);o=(lb<mn||lb>mx)?A:B;}
else o=max(vec3(0.),m+(m*4.-nw-ne-sw-se)*sh);
o.r+=texture2D(t,vUv+k).r-m.r;o.b+=texture2D(t,vUv-k).b-m.b;float g=h12(gl_FragCoord.xy+fract(tm)*vec2(91.7,53.3))+h12(gl_FragCoord.yx+fract(tm*1.7)*vec2(37.1,71.9))-1.;o+=g*gr*(.35+.65*(1.-L(o)));gl_FragColor=vec4(o,1.);}`,
        { t: T0(), px: V2(), tm: { value: 0 }, gr: { value: 0.015 }, sh: { value: 0.1 }, ca: { value: 0.008 * 0.4 } },
      );
    }
    /* 场景渲染前调用：记录相机矩阵 */
    begin(cam) {
      this.frame++;
      if (!this.first) this.pvp.copy(this.vp);
      this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this.ivp.copy(this.vp).invert();
      if (this.first) {
        this.pvp.copy(this.vp);
        this.first = false;
      }
    }
    end(cam, dt, out) {
      const src = this.cur,
        U = this.mComp.uniforms,
        w = this.w,
        h = this.h,
        n = this.B.length;
      if (this.A) {
        const a = this.mAO.uniforms,
          A = this.A,
          b = this.mAOb.uniforms;
        a.d.value = src.depthTexture;
        a.c.value = src.texture;
        a.iP.value.copy(cam.projectionMatrix).invert();
        a.px.value.set(1 / w, 1 / h);
        a.asp.value = w / h;
        a.fy.value = cam.projectionMatrix.elements[5] * 0.5;
        this.draw(this.mAO, A[0]);
        b.d.value = src.depthTexture;
        b.zn.value = cam.near;
        b.zf.value = cam.far;
        b.t.value = A[0].texture;
        b.dir.value.set(1.5 / A[0].width, 0);
        this.draw(this.mAOb, A[1]);
        b.t.value = A[1].texture;
        b.dir.value.set(0, 1.5 / A[0].height);
        this.draw(this.mAOb, A[0]);
        U.ao.value = A[0].texture;
        U.aoK.value = 0.9;
      }
      const D = this.mDown.uniforms,
        V = this.mUp.uniforms;
      let s = src;
      this.B.forEach((b, i) => {
        D.t.value = s.texture;
        D.px.value.set(1 / s.width, 1 / s.height);
        D.k0.value = i ? 0 : 1;
        this.draw(this.mDown, b[0]);
        s = b[0];
      });
      let up = this.B[n - 1][0],
        sum = 1;
      for (let i = n - 2; i >= 0; i--) {
        V.t.value = this.B[i][0].texture;
        V.u.value = up.texture;
        V.px.value.set(1 / up.width, 1 / up.height);
        this.draw(this.mUp, this.B[i][1]);
        up = this.B[i][1];
        sum = 1 + sum * 0.92;
      }
      this.mNorm.uniforms.t.value = up.texture;
      this.mNorm.uniforms.k.value = 1 / sum;
      this.draw(this.mNorm, this.bn);
      const von = !!(this.visor && this.visor.on);
      if (von !== !!this.mComp.defines.VISOR) {
        if (von) this.mComp.defines.VISOR = 1;
        else delete this.mComp.defines.VISOR;
        this.mComp.needsUpdate = true;
      }
      if (von) {
        U.vz.value = this.visor.tex;
        U.vb.value = this.B[Math.min(this.q.hi ? 1 : 0, n - 1)][0].texture;
      }
      U.c.value = src.texture;
      U.d.value = src.depthTexture;
      U.bl.value = this.bn.texture;
      U.bk.value = this.bloomK;
      U.px.value.set(1 / w, 1 / h);
      U.asp.value = w / h;
      U.ex.value = this.exposure;
      U.shut.value = G.clamp(0.0105 / Math.max(dt, 0.001), 0, 1.2);
      U.tm.value = this.frame % 64;
      this.draw(this.mComp, this.ldr);
      const F = this.mFin.uniforms;
      F.t.value = this.ldr.texture;
      F.px.value.set(1 / w, 1 / h);
      F.tm.value = (this.frame % 97) * 0.137;
      this.draw(this.mFin, out || null);
    }
    dispose() {
      this.free();
      for (const k of ["mDown", "mUp", "mNorm", "mAO", "mAOb", "mComp", "mFin"]) this[k].dispose();
      this.mesh.geometry.dispose();
    }
  }
  G.Pipe = Pipe;

  /* 天空与环境光：同一张天空图，既是背景也是反射源 */
  G.makeSky = (r, tex, S) => {
    const U = {
      t: { value: tex },
      sc: { value: S.scale },
      fc: { value: new THREE.Color(...S.fog) },
      fk: { value: S.haze },
      sd: { value: new THREE.Vector3(...S.sun) },
      sc2: { value: new THREE.Color(...(S.disc || [0, 0, 0])) },
      br: { value: 1 },
      gc: { value: new THREE.Color(...S.ground) },
      tl: { value: new THREE.Color(...S.treeline) },
      uWkN: G.FOG.uWkN,
      uWkA: G.FOG.uWkA,
      uWkB: G.FOG.uWkB,
      uWkR: G.FOG.uWkR,
      uWkC: G.FOG.uWkC,
    };
    const F = `uniform sampler2D t;uniform float sc,fk,br;uniform vec3 fc,sd,sc2,gc,tl;vec3 sky(vec3 n,float lod){float el=asin(clamp(n.y,-1.,1.))/1.5707963;float u=atan(n.x,-n.z)/6.2831853+.5;vec3 c=pow(textureLod(t,vec2(u,1.-sqrt(max(el,.00002))),lod).rgb,vec3(2.2))*sc;return mix(c,fc,exp(-max(n.y,0.)*fk));}`;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2400, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: U,
        vertexShader: "varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}",
        fragmentShader:
          G.GLSL +
          G.WAKE +
          F +
          "varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=sky(n,0.);float m=dot(n,sd);c+=sc2*(sst(.99996,.999985,m)*60.+pow(max(m,0.),1800.)*3.+pow(max(m,0.),90.)*.10);if(n.y<0.)c=mix(c,fc,sst(0.,-.03,n.y));c*=br;if(uWkN>0)c=wake(c,n,900.);gl_FragColor=vec4(c,1.);}",
      }),
    );
    dome.renderOrder = 9;
    dome.frustumCulled = false;
    // 反射用等距柱状图：下半球是地面与树线
    const rt = new THREE.WebGLRenderTarget(512, 256, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    const m = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: U,
      vertexShader: "varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader:
        G.GLSL +
        F +
        `varying vec2 v;void main(){float lo=(v.x-.5)*6.2831853,la=(v.y-.5)*3.14159265;vec3 n=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo));vec3 c=sky(vec3(n.x,max(n.y,.001),n.z),3.);float tr=sst(.13,.03,n.y+.03*sin(lo*7.)+.02*sin(lo*23.)+.012*sin(lo*61.));c=mix(c,tl,tr*step(0.,n.y));if(n.y<0.)c=mix(tl,gc,sst(0.,-.10,n.y));gl_FragColor=vec4(min(c,vec3(30.)),1.);}`,
    });
    const q = new THREE.Mesh(tri(), m);
    q.frustumCulled = false;
    const s = new THREE.Scene();
    s.add(q);
    r.setRenderTarget(rt);
    r.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    r.setRenderTarget(null);
    rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(r),
      env = pm.fromEquirectangular(rt.texture);
    pm.dispose();
    rt.dispose();
    q.geometry.dispose();
    m.dispose();
    return { dome, env: env.texture, rt: env, U };
  };
})();
