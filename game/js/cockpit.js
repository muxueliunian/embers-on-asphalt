/* 玩家座舱：全部是实时 PBR。几何带材质号与顶点遮蔽（离线算好的白天穹可见度），
   漫反射与镜面反射来自当关天空的环境贴图，太阳或泛光灯、阴影、湿润、脏污、动画都在这里实时计算，
   因此视角、座椅位置和灯光可以任意变化。 */
"use strict";
(() => {
  const COM = `
precision highp sampler2DArray;
uniform sampler2D tMat,tMac,envMap;uniform sampler2DArray tDet;uniform mat3 uCar,uLoc;uniform vec3 uLocC;uniform float uEnvK,uWet,uDirt,uTime,uDetK;uniform vec3 uEyeN,uSun,uSunC,uLampP[4],uLampC[4];uniform float uShK;
varying vec3 vP,vR,vN,vNr;varying float vAO;flat varying vec4 vM0,vM1,vM2;flat varying float vId;
#ifdef SHADOW
uniform highp sampler2D tSh;uniform mat4 uShM;uniform float uShPx;
float shade(vec3 p,vec3 n){vec4 q=uShM*vec4(p+n*.004,1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)return 1.;float r=0.;float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.28;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));for(int i=0;i<SHN;i++){float t=(float(i)+.5)/float(SHN);vec2 o=R*vec2(cos(float(i)*2.4),sin(float(i)*2.4))*sqrt(t)*uShPx*2.6;r+=step(s.z-.0011,textureLod(tSh,s.xy+o,0.).r);}return r/float(SHN);}
#endif
#include <cube_uv_reflection_fragment>
vec3 envS(vec3 d,float r){return textureCubeUV(envMap,uCar*d,r).rgb*uEnvK;}
float ggxd(float nh,float a){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d);}
vec3 brdf(vec3 l,vec3 n,vec3 V,float nv,vec3 alb,vec3 f0,float a,float coat,float ca,vec3 nc){float nl=dot(n,l);vec3 H=normalize(V+l);float vh=max(dot(V,H),0.);float fr=pow(1.-vh,5.);vec3 o=vec3(0.);if(nl>0.){vec3 F=f0+(1.-f0)*fr;float g=ggxd(max(dot(n,H),0.),a)*.7854/mix(max(nl,nv),1.,.4);o=(alb+min(g,24.)*F)*nl;}float cl=dot(nc,l);if(coat>0.&&cl>0.){float Fc=(.04+.96*fr)*coat;o=o*(1.-Fc)+min(ggxd(max(dot(nc,H),0.),ca)*.7854/mix(max(cl,nv),1.,.4),40.)*Fc*cl;}return o;}
/* 水珠：格子里一颗，返回坡度与覆盖 */
vec3 drops(vec2 p,float th){vec2 c=floor(p),f=fract(p)-.5;vec2 r=h22(c);if(r.x<th)return vec3(0.);vec2 o=f-(h22(c+7.7)-.5)*.45;float R=.12+.30*r.y*r.y;float d=length(o)/R;if(d>1.)return vec3(0.);return vec3(o/R*(.35+.65*d),sst(1.,.8,d));}
`;
  const VS = `
attribute vec4 nm,mt;
#ifdef HAND
attribute vec3 da,db;uniform float uK1,uK2,uMir,uDk;varying vec2 vUv;
#endif
uniform sampler2D tMat;uniform vec3 uC,uAx;uniform float uTh;uniform vec4 uSus;uniform vec3 uPiv;uniform float uPad;uniform vec3 uVib;uniform mat3 uLoc;uniform vec3 uLocC;
varying vec3 vP,vR,vN,vNr;varying float vAO;flat varying vec4 vM0,vM1,vM2;flat varying float vId;
vec3 rot(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
void main(){vec3 p=position,n=normalize(nm.xyz);vAO=nm.w*nm.w;int id=int(mt.x*255.+.5);vId=float(id);vM0=texelFetch(tMat,ivec2(id,0),0);vM1=texelFetch(tMat,ivec2(id,1),0);vM2=texelFetch(tMat,ivec2(id,2),0);
#ifdef HAND
vUv=uv;p+=(da*uK1+db*uK2)*uDk;vR=uLoc*(position-uLocC);vNr=uLoc*n;p.x*=uMir;n.x*=uMir;
#else
vR=uLoc*(p-uLocC);vNr=uLoc*n;
#endif
#ifdef PADDLE
p+=uAx*uPad*max(abs(vR.x)-.050,0.)*.070;
#endif
#ifdef TURN
float th=uTh*mt.y;p=uC+rot(p-uC,uAx,th);n=rot(n,uAx,th);
#endif
#ifdef SUSP
{float R=step(0.,p.x);float hv=mix(uSus.x,uSus.y,R),st=mix(uSus.z,uSus.w,R)*mt.z;vec3 pv=vec3(R>.5?uPiv.x:-uPiv.x,0.,uPiv.z);p=pv+rot(p-pv,vec3(0.,1.,0.),st);n=rot(n,vec3(0.,1.,0.),st);p.y+=hv*mt.y;}
#endif
#ifdef MIRR
p+=uVib;
#endif
vP=p;vN=n;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
  const FS = COM + `
#ifdef HAND
varying vec2 vUv;uniform sampler2D tGc,tGn;
#endif
#ifdef DECAL
uniform sampler2D tWhl;
#endif
uniform float uAlpha;
#ifdef NOSE
uniform sampler2D tNum;uniform vec3 uBandC;uniform float uP1;
#endif
void main(){
 vec3 V=normalize(uEyeN-vP),N=normalize(vN);if(dot(N,V)<-.05)N=-N;vec3 alb=vM0.rgb;float ro=vM0.a,me=vM1.x,coat=vM1.y,cr=vM1.z,ao=clamp(vAO,0.,1.);
 vec3 dX=dFdx(vR),dY=dFdy(vR);vec3 Ng=N;float dist=length(uEyeN-vP);
 // 主轴投影的细节层：碳布、皮纹、织物、金属
 vec3 an=abs(vNr);vec2 q,qx,qy;vec3 T,B;mat3 L=transpose(uLoc);if(an.z>=an.x&&an.z>=an.y){q=vR.xy;qx=dX.xy;qy=dY.xy;T=L[0];B=L[1];}else if(an.y>=an.x){q=vR.xz;qx=dX.xz;qy=dY.xz;T=L[0];B=L[2];}else{q=vR.zy;qx=dX.zy;qy=dY.zy;T=L[2];B=L[1];}
 if(vM1.w>.5&&vM1.w<1.5){const mat2 r45=mat2(.7071,.7071,-.7071,.7071);q=r45*q;qx=r45*qx;qy=r45*qy;vec3 t=T;T=(T+B)*.7071;B=(B-t)*.7071;}
 vec3 de=textureGrad(tDet,vec3(q*vM2.x,vM1.w),qx*vM2.x,qy*vM2.x).rgb;vec2 dn=(de.xy*2.-1.)*vM2.y*uDetK;vec3 mc=texture2D(tMac,q*3.1).rgb,mf=texture2D(tMac,q*17.).rgb;
 #ifdef TURN
 {vec3 d1=dn.x*T+dn.y*B;T=T;}
 #endif
 vec3 Tn=normalize(T-N*dot(T,N)),Bn=normalize(B-N*dot(B,N));vec3 nd=normalize(N+Tn*dn.x+Bn*dn.y);
 float carb=step(.5,vM1.w)*step(vM1.w,1.5);alb*=mix(1.,.55+1.35*de.z,carb);float cav=mix(1.,.55+.9*de.z,step(1.5,vM1.w)*step(vM1.w,4.5)*.7);alb*=mix(1.,cav,.8);
 #ifdef NOSE
 if(abs(vId-uP1)<.5&&vR.z<-1.02&&N.y>.15){float w=.052+.012*(-vR.z-1.02);float ax=abs(vR.x);float k=sst(w,w-.0015,ax);alb=mix(alb,uBandC,k*sst(-2.05,-2.048,vR.z));float e=sst(.0022,.0012,abs(ax-w-.006));alb=mix(alb,uBandC*.9,e*.7);vec2 u=vec2(.5-vR.x/.15,.5-(vR.z+2.20)/.17);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)alb=mix(alb,vec3(.68),texture2D(tNum,u).r);}
 #endif
 #ifdef HAND
 if(vM2.y<.001){vec3 gc=pow(texture2D(tGc,vUv).rgb,vec3(2.2));vec3 gn=texture2D(tGn,vUv).rgb;alb=gc;ro=gn.b;vec2 g=(gn.xy*2.-1.);vec3 q0=dFdx(vP),q1=dFdy(vP);vec2 s0=dFdx(vUv),s1=dFdy(vUv);vec3 c1=cross(q1,N),c0=cross(N,q0);vec3 t=c1*s0.x+c0*s1.x,b=c1*s0.y+c0*s1.y;float iv=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-20));nd=normalize(N*sqrt(max(1.-dot(g,g),.05))+(t*g.x-b*g.y)*iv*1.25);}
 #endif
 #ifdef DECAL
 {vec2 u=vec2(vR.x/.30+.5,.5-vR.y/.20);if(vR.z>.001&&vNr.z>.45){vec4 pt=texture2D(tWhl,vec2(u.x,u.y*.5)),pa=texture2D(tWhl,vec2(u.x,.5+u.y*.5));float k=pa.r*step(.6,vNr.z);alb=mix(alb,pow(pt.rgb,vec3(2.2))*.72,k);ro=mix(ro,.46,k);me*=1.-k;coat*=1.-.8*k;float t=pa.g*pa.g;ao=mix(ao,t,sst(.45,.75,vNr.z));}}
 #endif
 // 使用痕迹：棱边磨亮、凹处积灰、比赛中慢慢落上的橡胶末
 float up=clamp(N.y*.6+.4,0.,1.);float du=vM2.w*(.35*sst(.45,.85,mc.r*.6+mf.g*.4)+.55*sst(.55,.10,ao)*mf.r);du+=uDirt*(.10+.5*sst(.42,.75,mc.b*.55+mf.b*.45))*(.35+.65*up)*(1.-carb*.3);vec3 dc=mix(vec3(.052,.047,.040),vec3(.012),sst(.5,.7,mf.r)*uDirt);du=clamp(du*(1.-.7*uWet),0.,.85);alb=mix(alb,dc,du*.75);ro=mix(ro,.92,du*.6);coat*=1.-.75*du;cr+=du*.25+.10*mf.g*vM2.w;
 ro=clamp(ro+(mf.g-.5)*.12,.05,1.);vec3 nc=normalize(mix(N,nd,.22));
 #ifdef RAIN
 {float fab=step(2.5,vM1.w)*step(vM1.w,4.5);fab=max(fab,step(vM2.y,.001)*1.);alb*=mix(.80,.58,fab);if(fab<.5){ro=mix(ro,.32,.55);coat=max(coat,.75);cr=min(cr,.10);float nr=sst(1.6,.5,dist);vec3 d1=drops(q*210.,.45),d2=drops(q*430.+3.1,.35);vec3 dd=(d1*step(.1,d1.z)+d2*(1.-d1.z))*nr*sst(-.55,.15,N.y);nc=normalize(nc+Tn*dd.x*1.25+Bn*dd.y*1.25);nd=normalize(mix(nd,nc,dd.z*.8));alb*=1.-.35*dd.z;cr=mix(cr,.02,dd.z);}else{ro*=.86;coat=max(coat,.12);cr=.45;}}
 #endif
 float nv=max(dot(nd,V),.04);vec3 f0=mix(vec3(.04),alb,me);vec3 df=alb*(1.-me);float a=max(ro*ro,.02);
 // 环境光：漫反射乘遮蔽，镜面按粗糙度折算遮蔽
 vec3 E=envS(nd,1.);vec3 o=df*E*ao;vec3 R=reflect(-V,nd);float so=clamp(pow(nv+ao,exp2(-12.*ro-1.))-1.+ao,0.,1.);vec2 fb;{vec4 r=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;fb=vec2(-1.04,1.04)*a4+r.zw;}
 o+=envS(R,ro)*(f0*fb.x+fb.y)*so;o+=df*E*ao*vM2.z*pow(1.-nv,3.)*2.2;
 float nvc=max(dot(nc,V),.04);if(coat>.02){float Fc=(.04+.96*pow(1.-nvc,5.))*coat;float sc=clamp(pow(nvc+ao,exp2(-12.*cr-1.))-1.+ao,0.,1.);o=o*(1.-Fc)+envS(reflect(-V,nc),clamp(cr,.03,1.))*Fc*sc;}
 #ifdef SUNL
 if(dot(N,uSun)>-.1){float s=shade(vP,Ng);if(s>0.)o+=uSunC*s*brdf(uSun,nd,V,nv,df,f0,a,coat,max(cr*cr,.006),nc);}
 #endif
 #ifdef LAMPS
 for(int i=0;i<4;i++){vec3 l=uLampP[i]-vP;float d2=dot(l,l);l*=inversesqrt(d2);float s=1.;if(i==0)s=mix(1.,shade(vP,Ng),uShK);else s=mix(1.,ao,.6);o+=uLampC[i]*(s/d2)*brdf(l,nd,V,nv,df,f0,max(a,.05),coat,max(cr*cr,.03),nc);}
 #endif
 #ifdef GHOST
 gl_FragColor=vec4(o*uAlpha,uAlpha);
 #else
 gl_FragColor=vec4(o,0.);
 #endif
}`;
  const attr = (g, n, a, k, nrm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, nrm));
  const geo = j => {
    const p = G.b64(j.p, Uint16Array), n = j.n, a = new Float32Array(n * 3), lo = j.lo, hi = j.hi; for (let i = 0; i < n * 3; i++) a[i] = lo[i % 3] + (hi[i % 3] - lo[i % 3]) * p[i] / 65535; const g = new THREE.BufferGeometry(); attr(g, "position", a, 3); attr(g, "nm", G.b64(j.nm, Int8Array), 4, true); attr(g, "mt", G.b64(j.mt, Uint8Array), 4, true); g.setIndex(new THREE.BufferAttribute(j.w32 ? G.b64(j.i, Uint32Array) : G.b64(j.i, Uint16Array), 1));
    if (j.d) { const d = G.b64(j.d, Int8Array), x = new Int8Array(n * 4), y = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { x[i * 4 + k] = d[i * 6 + k]; y[i * 4 + k] = d[i * 6 + 3 + k]; } attr(g, "da", x, 4, true); attr(g, "db", y, 4, true); attr(g, "uv", G.b64(j.uv, Uint16Array), 2, true); } return g;
  };
  /* 细节层：一张竖排的图拆成纹理数组 */
  G.detailTex = im => { const w = im.width, n = im.height / w; let d; if (im.data) d = im.data; else { const c = G.canvas(w, im.height), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0); d = g.getImageData(0, 0, w, im.height).data; } const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d), w, w, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };

  class Cockpit {
    /* A: 几何与材质表，T: 贴图，L: 关卡，o: 选项 */
    constructor(A, T, L, o) {
      this.g = new THREE.Group(); this.A = A; this.o = o; this.L = L; const eye = this.eye = new THREE.Vector3(...A.eye), sw = A.sw, C = this.C = new THREE.Vector3(sw[0], sw[1], sw[2]), cs = Math.cos(sw[3]), sn = Math.sin(sw[3]), ax = this.ax = new THREE.Vector3(0, -sn, cs), wet = L.wet > 0, I = A.info, B = I.tub, W = I.wheel;
      const v = x => ({ value: x }), V3 = (x, y, z) => new THREE.Vector3(x, y, z), nM = A.mats.length, md = new Float32Array(nM * 3 * 4); A.mats.forEach((m, i) => { md.set([...m.c, m.r], i * 4); md.set([m.m, m.k, m.kr, m.t], (nM + i) * 4); md.set([m.s, m.b, m.sh, m.d], (nM * 2 + i) * 4); }); const tM = this.tM = new THREE.DataTexture(md, nM, 3, THREE.RGBAFormat, THREE.FloatType); tM.needsUpdate = true;
      this.det = G.detailTex(T.detail); this.det.anisotropy = o.aniso || 4; const env = o.env, eh = env.image ? env.image.height : env.source.data.height, mip = Math.log2(eh) - 2;
      const U = this.U = { tMat: v(tM), tMac: v(T.macro), envMap: v(env), tDet: v(this.det), uCar: v(new THREE.Matrix3()), uEnvK: v(1), uWet: v(wet ? 1 : 0), uDirt: v(0), uTime: v(0), uDetK: v(1), uEyeN: v(eye.clone()), uSun: v(V3(0, 1, 0)), uSunC: v(new THREE.Color(0, 0, 0)), uLampP: v([0, 1, 2, 3].map(() => V3(0, 50, 0))), uLampC: v([0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0))), uShK: v(1), tSh: v(null), uShM: v(new THREE.Matrix4()), uShPx: v(1 / (o.sh || 1024)), uC: v(C), uAx: v(ax), uTh: v(0), uSus: v(new THREE.Vector4()), uPiv: v(V3(...B.fw)), uVib: v(V3(0, 0, 0)), uAlpha: v(.32) };
      this.uSun = U.uSun; this.uSunC = U.uSunC; this.uLampP = U.uLampP; this.uLampC = U.uLampC; this.uEyeN = U.uEyeN;
      const defs = { ENVMAP_TYPE_CUBE_UV: 1, CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(Math.pow(2, mip), 112))).toFixed(10), CUBEUV_TEXEL_HEIGHT: (1 / eh).toFixed(10), CUBEUV_MAX_MIP: mip.toFixed(1), SHN: o.shn || 8 }; if (o.sun) { defs.SHADOW = 1; defs.SUNL = 1; } if (o.lamps) { defs.SHADOW = 1; defs.LAMPS = 1; } if (wet) defs.RAIN = 1; this.lit = o.sun || o.lamps;
      const id3 = new THREE.Matrix3(), wl = new THREE.Matrix3().set(1, 0, 0, 0, cs, sn, 0, -sn, cs), z0 = V3(0, 0, 0); if (o.sh) this.ssc = new THREE.Scene(); this.parts = {}; const geos = this.geos = {};
      const add = (k, name, d, ex) => { const j = A.g[k]; if (!j) return null; const g = geos[k] = geos[k] || geo(j), turn = d.TURN, u = Object.assign({}, U, { uLoc: v(turn ? wl : id3), uLocC: v(turn ? C : z0), uPad: v(0) }, ex || {}), D = Object.assign({}, defs, d), m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: "#include <common>\n" + G.GLSL + FS, uniforms: u, defines: D, side: THREE.DoubleSide, fog: false }); const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = -6; this.g.add(q); this.parts[name] = q; if (this.lit) { const s = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: "varying vec3 vP;void main(){gl_FragColor=vec4(1.);}", uniforms: u, defines: D, side: THREE.DoubleSide })); s.frustumCulled = false; this.ssc.add(s); q.userData.sh = s; } return q; };
      this.ssc = new THREE.Scene(); const T1 = { TURN: 1 }; add("tub", "tub", { NOSE: 1 }, { tNum: v(G.numTex(L.livery.num)), uP1: v(A.mats.findIndex(m => m.n === "paint1")), uBandC: v(new THREE.Color(...(A.mats.find(m => m.n === "paint2") || A.mats[0]).c)) }); add("susp", "susp", { SUSP: 1 }); add("pillar", "pillar", {}); add("mirL", "mirL", { MIRR: 1 }); add("mirR", "mirR", { MIRR: 1 }); add("wheel", "wheel", { TURN: 1, DECAL: 1 }, { tWhl: v(T.whl) }); add("padL", "padL", { TURN: 1, PADDLE: 1 }); add("padR", "padR", { TURN: 1, PADDLE: 1 }); const H = s => ({ uMir: v(s), uK1: v(0), uK2: v(0), uDk: v(A.g.hand.dk), tGc: v(T.gloveC), tGn: v(T.gloveN) }); add("hand", "handR", { TURN: 1, HAND: 1 }, H(1)); add("hand", "handL", { TURN: 1, HAND: 1 }, H(-1));
      { const b = this.back = new THREE.Mesh(new THREE.PlaneGeometry(.44, .23), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "void main(){gl_FragColor=vec4(.0012,.0012,.0013,0.);}" })); b.position.set(0, .525, -.672); b.renderOrder = -5; this.g.add(b); }
      this.halo(o.halo || 0);
      if (this.lit) { const n = o.sh || 1024; this.srt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.srt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); U.tSh.value = this.srt.depthTexture; this.scam = new THREE.OrthographicCamera(-1.05, 1.05, 1.05, -1.05, .1, 6); }
      // 屏幕与灯：装在方向盘坐标系里；2008 年装在车身上
      const wg = this.wg = new THREE.Group(); wg.position.copy(C); wg.quaternion.setFromEuler(new THREE.Euler(sw[3], 0, 0)); this.spin = new THREE.Group(); wg.add(this.spin); this.g.add(wg);
      const cv = this.cv = G.canvas(o.dash, o.dash / 2); this.ctx = cv.getContext("2d", { willReadFrequently: true }); const dt = this.dt = new THREE.DataTexture(new Uint8Array(o.dash * o.dash / 2 * 4), o.dash, o.dash / 2, THREE.RGBAFormat); dt.encoding = THREE.sRGBEncoding; dt.magFilter = THREE.LinearFilter; dt.minFilter = THREE.LinearMipmapLinearFilter; dt.generateMipmaps = true; dt.anisotropy = 8; const AB = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
      this.dash = new THREE.ShaderMaterial(Object.assign({}, AB, { uniforms: { t: v(dt), k: v(o.dashK) }, vertexShader: "varying vec2 u;varying vec3 e;void main(){u=uv;vec4 q=modelViewMatrix*vec4(position,1.);e=normalize((vec4(normalize(q.xyz),0.)*modelViewMatrix).xyz);gl_Position=projectionMatrix*q;}", fragmentShader: "uniform sampler2D t;uniform float k;varying vec2 u;varying vec3 e;void main(){vec2 p=vec2(u.x,1.-u.y);float v=pow(clamp(-normalize(e).z,0.,1.),1.6);gl_FragColor=vec4(texture2D(t,p).rgb*k*(.25+.75*v),0.);}" }));
      const quad = (w, h) => new THREE.PlaneGeometry(w, h); let S = W.screen, par = this.spin, leds = W.leds; if (!S && B.dash) { const q = B.dash, dg = new THREE.Group(); dg.position.set(q[0], q[1], q[2]); dg.rotation.x = q[3]; this.g.add(dg); par = dg; S = [q[4], q[5], q[6], q[7], q[8]]; leds = B.dleds; }
      if (S) { const m = new THREE.Mesh(quad(S[3], S[4]), this.dash); m.position.set(S[0], S[1], S[2] + .0006); m.renderOrder = 3; m.frustumCulled = false; par.add(m); }
      this.nled = leds.length; this.nshift = W.nshift || leds.length; { const r = W.screen ? .0021 : .0033, p = [], c = [], i0 = [], uv = []; leds.forEach((l, i) => { const e = r * 3.4, b = i * 4; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { p.push(l[0] + x * e, l[1] + y * e, l[2] + .0009); uv.push(x, y); c.push(0, 0, 0); } i0.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); this.lc = new THREE.Float32BufferAttribute(c, 3); g.setAttribute("c", this.lc); g.setIndex(i0); const m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({}, AB, { polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: "attribute vec3 c;varying vec3 k;varying vec2 u;void main(){k=c;u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec3 k;varying vec2 u;void main(){float d=length(u)*3.4;float a=smoothstep(1.08,.85,d)*(.75+.5*smoothstep(.6,0.,d))+.09*exp(-(d-1.)*1.5)*step(1.,d)*smoothstep(3.4,2.4,d);gl_FragColor=vec4(k*a,0.);}" }))); m.frustumCulled = false; m.renderOrder = 4; par.add(m); }
      // 后视镜镜面：两块各自成像，雨天有独立的积水与折射
      this.mir = []; this.mirG = B.mir; for (const [x, y, z, yaw, w, h] of B.mir) { const s = x < 0 ? 0 : 1, m = new THREE.Mesh(quad(w, h), new THREE.ShaderMaterial({ uniforms: { t: v(o.mirror), wet: v(wet ? 1 : 0), n: v(T.macro), sk: v(o.sky), tm: U.uTime, vb: U.uVib }, vertexShader: "varying vec2 u;uniform vec3 vb;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+vb,1.);}", fragmentShader: G.GLSL + `uniform sampler2D t,n;uniform float wet,tm;uniform vec3 sk;varying vec2 u;
vec4 dr(vec2 p,vec2 g,float th,float sl){vec2 q=p*g;q.x+=tm*sl*h12(vec2(floor(q.y),${s + 3}.));vec2 c=floor(q),r=h22(c+${s}.*17.),f=fract(q)-.5-(h22(c+5.)-.5)*.45;float R=.14+.30*r.x*r.x;float d=length(f*vec2(.8,1.))/R;return r.y>th&&d<1.?vec4(f/R,sst(1.,.75,d),d):vec4(0.);}
void main(){vec2 p=u,o=vec2(0.);float e=0.,fg=0.;if(wet>.5){vec4 a=dr(p,vec2(27.,10.),.62,.25),b=dr(p+.37,vec2(58.,21.),.45,.05);vec4 k=a.z>0.?a:b;o=-k.xy*k.z*vec2(.09,.16);e=k.z*k.w*k.w;fg=.16*sst(.35,.7,texture2D(n,p*vec2(.7,.3)+${s}.3).r)*(1.-k.z);}
vec2 s=vec2(1.-p.x,p.y)+o;s=clamp(s,.012,.988);vec3 c=texture2D(t,vec2(s.x*.5+${s ? ".5" : "0."},s.y)).rgb;c*=1.-.5*e;float g=texture2D(n,p*vec2(.9,.4)+${s}.3).g;c=mix(c,sk*.55,.03+.07*sst(.5,.85,g)+fg);float ed=sst(0.,.03,min(min(p.x,1.-p.x),min(p.y,1.-p.y)*.35));gl_FragColor=vec4(c*vec3(.86,.90,.93)*(.6+.4*ed),0.);}` })); m.position.set(x, y, z); m.rotation.y = yaw; m.translateZ(.0068); m.frustumCulled = false; this.g.add(m); this.mir.push(m); }
      // 前轮
      const F = B.fw, tg = this.tg = G.tyreGeo2(o.tyre.w, F[1], o.tyre.kind, o.seg || 128); this.tm = {}; const mat = G.tyreMat(T, Object.assign({ wet: L.wet, mask: 0, ao: .55, U: this.tm, r: F[1], def: true, full: true }, o.tyre)); this.wheels = []; const rg = this.rg = G.rimGeo2(o.tyre.w, F[1]), dm = this.dm = G.rimMat(0, 0x8a8f94); for (const s of [-1, 1]) { const piv = new THREE.Group(), w = new THREE.Mesh(tg, mat), rm = new THREE.Mesh(rg, dm); if (s > 0) w.scale.x = -1; w.add(rm); piv.position.set(s * F[0], F[1], F[2]); piv.add(w); w.castShadow = w.receiveShadow = true; this.g.add(piv); this.wheels.push({ piv, w, r: F[1] }); }
      this.k1 = [0, 0]; this.k2 = [0, 0];
    }
    /* 中柱：0 完整，1 半透明，2 隐藏 */
    halo(m) { const p = this.parts.pillar; if (!p) return; p.visible = m !== 2; if (p.userData.sh) p.userData.sh.visible = m === 0; const t = p.material, gh = m === 1; if (!!t.defines.GHOST !== gh) { if (gh) t.defines.GHOST = 1; else delete t.defines.GHOST; t.needsUpdate = true; } t.transparent = gh; t.depthWrite = !gh; t.side = gh ? THREE.FrontSide : THREE.DoubleSide; t.blending = gh ? THREE.CustomBlending : THREE.NoBlending; t.blendSrc = THREE.OneFactor; t.blendDst = THREE.OneMinusSrcAlphaFactor; t.blendSrcAlpha = THREE.ZeroFactor; t.blendDstAlpha = THREE.OneFactor; p.renderOrder = gh ? 6 : -6; }
    /* 画仪表。两代屏幕各有版式；所有数字都来自比赛状态 */
    drawDash(R) {
      const g = this.ctx, W = this.cv.width, H = this.cv.height, P = R.P, L = R.L, k = W / 512, F = "'Saira Condensed',WQY,'PingFang SC','Microsoft YaHei',sans-serif", t = (s, x, y, z, c, al, w) => { g.font = (w || 700) + " " + z * k + "px " + F; g.textAlign = al || "center"; g.fillStyle = c; g.fillText(s, x * k, y * k); }, box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * k, y * k, w * k, h * k); }, cl = G.clamp; g.textBaseline = "middle"; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
      const v = Math.round(P.u * 3.6), tm = G.fmtTime(R.t), red = P.sp.red, bk = (R.t * 4 | 0) & 1, soc = this.soc(R), flag = R.flag ? R.flag() : null, gp = L.id === "gb20" ? R.gapV : L.id === "ad21" ? R.gapH : R.focusGap ? R.focusGap() : null, gs = gp == null || !isFinite(gp) || Math.abs(gp) > 99 ? "--.-" : (gp > 0 ? "+" : "−") + Math.abs(gp).toFixed(1);
      if (L.year < 2009) { g.fillStyle = "#6f7f5e"; g.fillRect(0, 0, W, H); const c = "#10160e"; t(P.gear, 256, 132, 210, c); t(v, 96, 84, 96, c); t("km/h", 96, 150, 34, c, "center", 600); t("P" + R.position, 418, 84, 96, c); t(Math.round(P.rpm / 100) * 100, 418, 156, 50, c); box(24, 206, 464 * cl(P.rpm / red, 0, 1), 26, c); }
      else {
        const wh = "#eef2f0", dim = "#8b979c", gn = "#3fe08a", yl = "#ffd23c", rd = "#ff4b3a", bl = "#58b4ff", pk = "#d77bff", gc = P.rpm > red * .965 ? rd : L.year === 2016 ? wh : yl, line = c => { g.strokeStyle = c; g.lineWidth = 2 * k; }, cell = (x, y, w, h, lab, val, c, z) => { line("#2b343a"); g.strokeRect(x * k, y * k, w * k, h * k); t(lab, x + 8, y + 13, 17, dim, "left", 600); t(val, x + w - 8, y + h / 2 + 7, z || 34, c, "right"); };
        if (L.year === 2016) { // 五列格子，挡位居中，上方转速条
          for (let i = 0; i < 24; i++) box(10 + i * 20.6, 6, 17, 14, (i + .5) / 24 < cl(P.rpm / red * 1.0, 0, 1) ? i < 14 ? gn : i < 20 ? rd : bl : "#14191c");
          line("#5a666c"); g.strokeRect(192 * k, 30 * k, 128 * k, 150 * k); t(P.gear, 256, 110, 168, gc); cell(8, 30, 176, 54, "SPEED", v, wh, 46); cell(328, 30, 176, 54, "POS", "P" + R.position, wh, 46); cell(8, 92, 176, 42, "LAP T", tm, wh, 30); cell(328, 92, 176, 42, "GAP", gs, gp != null && Math.abs(gp) < 1.5 ? gn : wh, 32); cell(8, 142, 176, 38, "RPM", Math.round(P.rpm / 50) * 50, wh, 28); cell(328, 142, 176, 38, "TYRE", "WET", bl, 28);
          box(8, 192, 496, 20, "#12181b"); box(8, 192, 496 * soc.e, 20, soc.d ? rd : soc.h ? gn : bl); t("SOC", 14, 203, 17, "#050708", "left"); t(Math.round(soc.e * 100), 498, 203, 18, wh, "right"); t(soc.d ? "DEPLOY" : soc.h ? "HARVEST" : "BALANCED", 256, 203, 17, wh);
        } else { // 2020 之后：满屏挡位，左电量竖条，右侧差值
          box(0, 0, 512, 30, "#171c20"); t("RACE", 12, 16, 22, wh, "left"); t(tm, 256, 16, 24, wh); t("P" + R.position, 500, 16, 24, yl, "right"); t(P.gear, 256, 108, 190, gc);
          box(10, 40, 34, 172, "#12181b"); const e = L.id === "gb20" ? soc.e : soc.e; box(10, 40 + 172 * (1 - e), 34, 172 * e, soc.d ? pk : soc.h ? gn : bl); t(Math.round(e * 100), 27, 200, 22, wh); t(v, 118, 74, 62, wh); t("km/h", 118, 110, 20, dim, "center", 600); t(soc.d ? "ERS OT" : soc.h ? "ERS CHG" : "ERS", 118, 146, 24, soc.d ? pk : soc.h ? gn : dim); t(Math.round(P.rpm / 50) * 50, 118, 184, 28, wh); t(gs, 418, 74, 58, gp != null && Math.abs(gp) < 1 ? gn : wh); t(L.id === "ad21" ? "DELTA 44" : "DELTA 33", 418, 110, 20, dim, "center", 600);
          if (L.id === "gb20") { t("FL " + Math.round(R.tyre * 100) + "%", 418, 150, 32, R.tyre < .35 ? rd : yl); t("PUNCTURE", 418, 184, 24, bk ? rd : "#5b1c17"); } else { t("LAP 58/58", 418, 150, 28, wh); t("SOFT", 418, 184, 26, rd); }
        }
        box(8, 222, 244 * P.thr, 26, gn); box(504 - 244 * P.brk, 222, 244 * P.brk, 26, rd); line("#2b343a"); g.strokeRect(8 * k, 222 * k, 244 * k, 26 * k); g.strokeRect(260 * k, 222 * k, 244 * k, 26 * k);
        if (R.limiter && bk) { box(0, 0, 512, 256, "#1f5fd0"); t("PIT LIMITER", 256, 88, 64, "#fff"); t(v, 256, 180, 110, "#fff"); }
        else if (flag) { const f = { yellow: ["#ffd21f", "#111", "YELLOW FLAG"], blue: ["#1f6be0", "#fff", "BLUE FLAG"], green: ["#19b04a", "#fff", "TRACK CLEAR"] }[flag]; if (flag !== "yellow" || bk) { box(0, 0, 512, 32, f[0]); t(f[2], 256, 17, 27, f[1]); } }
      }
      this.dt.image.data.set(g.getImageData(0, 0, W, H).data); this.dt.needsUpdate = true; this.leds(R, flag);
    }
    /* 换挡灯：按该挡位的转速逐颗点亮，到换挡点整排闪；两侧小灯显示旗语与电量 */
    leds(R, flag) {
      const P = R.P, L = R.L, f = G.clamp((P.rpm / P.sp.red - .80) / .175, 0, 1), n = this.nshift, a = this.lc.array, old = L.year < 2009, fl = P.rpm > P.sp.red * .972, blink = (R.t * 14 | 0) & 1, K = this.o.ledK, GR = [.05, 1, .2], RD = [1, .05, .025], BL = [.10, .18, 1], PU = [.8, .1, 1], YE = [1, .62, .02], set = (i, c) => { for (let q = 0; q < 4; q++) for (let e = 0; e < 3; e++) a[(i * 4 + q) * 3 + e] = c ? c[e] * K : 0; };
      for (let i = 0; i < n; i++) { const z = i / n, on = fl ? blink : (i + .5) / n < f, c = old ? (z < .4 ? GR : z < .8 ? RD : BL) : z < .33 ? GR : z < .66 ? RD : BL; set(i, on ? (fl && !old ? BL : c) : null); }
      const s = this.soc(R); for (let i = n; i < this.nled; i++) { const j = (i - n) % 3; set(i, flag === "yellow" ? ((R.t * 5 | 0) & 1 ? YE : null) : flag === "blue" ? BL : flag === "green" ? GR : s.d ? (j <= 3 * s.e ? PU : null) : R.battery < .15 && L.ers ? (blink ? RD : null) : null); } this.lc.needsUpdate = true;
    }
    /* 电量。有加速玩法的关卡直接用比赛里的电量；其余关卡由当前油门、刹车和车速推算回收与释放（只供显示） */
    soc(R) { const P = R.P; if (R.L.ers) return { e: R.battery, d: !!P.boost, h: !P.boost && P.brk > .3 && P.u > 15 }; const s = this._soc = this._soc || { e: .62, t: 0, d: false, h: false }; if (R.t < s.t) { s.e = .62; s.t = R.t; } const dt = Math.min(.5, R.t - s.t); if (dt > 0) { s.t = R.t; const h = P.brk > .1 && P.u > 15 ? .030 * P.brk : P.thr < .1 && P.u > 20 ? .012 : 0, d = P.thr > .85 && P.u > 22 && P.u < 78 && s.e > .1 ? .016 : 0; s.e = G.clamp(s.e + (h - d) * dt, 0, 1); s.d = d > 0; s.h = h > 0; } return s; }
    /* 环境：u.k 环境亮度，sun 座舱坐标系里的太阳方向 */
    shadow(r, dir) { if (!this.srt) return; const c = this.scam; c.position.copy(dir).multiplyScalar(3); c.position.y += .5; c.position.z -= .55; c.up.set(0, 0, -1); c.lookAt(new THREE.Vector3(0, .5, -.55)); c.updateMatrixWorld(); c.updateProjectionMatrix(); this.U.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); r.setRenderTarget(this.srt); r.clear(); r.render(this.ssc, c); r.setRenderTarget(null); }
    /* 每帧：方向盘角、悬挂、手指、振动 */
    pose(o) {
      const U = this.U; U.uTh.value = o.th; this.spin.rotation.z = o.th; U.uSus.value.set(o.hl, o.hr, o.st, o.st); U.uDirt.value = o.dirt; U.uTime.value = o.t; U.uVib.value.copy(o.vib);
      const p = this.parts; if (p.padL) { p.padL.material.uniforms.uPad.value = o.pl; p.padR.material.uniforms.uPad.value = o.pr; } p.handL.material.uniforms.uK1.value = o.pl; p.handR.material.uniforms.uK1.value = o.pr; p.handL.material.uniforms.uK2.value = o.tl; p.handR.material.uniforms.uK2.value = o.tr;
    }
    dispose() { this.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.ssc.traverse(o => { if (o.material) o.material.dispose(); }); if (this.srt) { this.srt.depthTexture.dispose(); this.srt.dispose(); } this.dt.dispose(); this.tM.dispose(); this.det.dispose(); }
  }
  G.Cockpit = Cockpit;
})();
