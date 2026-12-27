/* 玩家座舱：全部是实时 PBR。几何带材质号与顶点遮蔽（离线算好的白天穹可见度），
   漫反射与镜面反射来自当关天空的环境贴图，太阳或泛光灯、阴影、湿润、脏污、动画都在这里实时计算，
   因此视角、座椅位置和灯光可以任意变化。 */
"use strict";
(() => {
  const COM = `
precision highp sampler2DArray;
uniform sampler2D tMat,tMac,envMap;uniform sampler2DArray tDet;uniform mat3 uCar,uLoc;uniform vec3 uLocC;uniform float uEnvK,uWet,uDirt,uTime,uDetK;uniform vec3 uEyeN,uSun,uSunC,uLampP[4],uLampC[4],uHzC;uniform float uShK;uniform vec2 uHz;
varying vec3 vP,vR,vN,vNr;varying float vAO,vWr;flat varying vec4 vM0,vM1,vM2;flat varying float vId;
#ifdef SHADOW
uniform highp sampler2D tSh;uniform mat4 uShM;uniform float uShPx;
float shade(vec3 p,vec3 n){vec4 q=uShM*vec4(p+n*.004,1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)return 1.;float r=0.;float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.28;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));for(int i=0;i<SHN;i++){float t=(float(i)+.5)/float(SHN);vec2 o=R*vec2(cos(float(i)*2.4),sin(float(i)*2.4))*sqrt(t)*uShPx*2.6;r+=step(s.z-.0011,textureLod(tSh,s.xy+o,0.).r);}return r/float(SHN);}
#endif
#ifdef CONTACT
/* 接触阴影：方向盘、手和拨片从正上方投到车身上的软阴影。遮挡物越近越黑，阴天也有 */
uniform highp sampler2D tSk;uniform mat4 uSkM;uniform float uSkK;
float contact(vec3 p,vec3 n){vec3 s=(uSkM*vec4(p+n*.004,1.)).xyz*.5+.5;if(s.x<.01||s.x>.99||s.y<.01||s.y>.99)return 1.;float o=0.;float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.28;for(int i=0;i<SKN;i++){float t=(float(i)+.5)/float(SKN),b=a+float(i)*2.4;float d=(s.z-textureLod(tSk,s.xy+vec2(cos(b),sin(b))*sqrt(t)*.030,0.).r)*3.;o+=d>.004?.30+.70*exp(-d*14.):0.;}return 1.-uSkK*o/float(SKN);}
#endif
#include <cube_uv_reflection_fragment>
/* 环境反射。两侧有看台或楼时，低处的反射是看台而不是天空：uHz 是左右两侧“高度/距离”，uHzC 是看台的平均颜色 */
vec3 envS(vec3 d,float r){vec3 w=uCar*d,c=textureCubeUV(envMap,w,r).rgb*uEnvK;float q=d.x<0.?uHz.x:uHz.y,k=w.y/max(abs(d.x),.03),s=.12+.5*r;return mix(c,uHzC,sst(q+s,q-s,k)*sst(-.10-.3*r,.05,w.y)*sst(0.,.15,q));}
float ggxd(float nh,float a){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d);}
vec3 brdf(vec3 l,vec3 n,vec3 V,float nv,vec3 alb,vec3 f0,float a,float coat,float ca,vec3 nc){float nl=dot(n,l);vec3 H=normalize(V+l);float vh=max(dot(V,H),0.);float fr=pow(1.-vh,5.);vec3 o=vec3(0.);if(nl>0.){vec3 F=f0+(1.-f0)*fr;float g=ggxd(max(dot(n,H),0.),a)*.7854/mix(max(nl,nv),1.,.4);o=(alb+min(g,24.)*F)*nl;}float cl=dot(nc,l);if(coat>0.&&cl>0.){float Fc=(.04+.96*fr)*coat;o=o*(1.-Fc)+min(ggxd(max(dot(nc,H),0.),ca)*.7854/mix(max(cl,nv),1.,.4),40.)*Fc*cl;}return o;}
/* 水珠：格子里一颗，返回坡度与覆盖 */
vec3 drops(vec2 p,float th){vec2 c=floor(p),f=fract(p)-.5;vec2 r=h22(c);if(r.x<th)return vec3(0.);vec2 o=f-(h22(c+7.7)-.5)*.45;float R=.12+.30*r.y*r.y;float d=length(o)/R;if(d>1.)return vec3(0.);return vec3(o/R*(.35+.65*d),sst(1.,.8,d));}
`;
  const VS = `
attribute vec4 nm,mt;
#ifdef HAND
attribute vec3 da,db;uniform float uK1,uK2,uMir,uDk,uLag;uniform vec3 uJit;varying vec2 vUv;varying vec3 vAx;
#endif
uniform sampler2D tMat;uniform vec3 uC,uAx;uniform float uTh;uniform float uPad;uniform vec3 uVib,uVibR;
#ifdef FLAP
uniform float uFlap;uniform vec2 uFh;
#endif
#ifdef SUSP
uniform mat4 uBn[12];
#endif
#ifdef LABEL
varying vec2 vUv;
#endif
uniform mat3 uLoc;uniform vec3 uLocC;
varying vec3 vP,vR,vN,vNr;varying float vAO,vWr;flat varying vec4 vM0,vM1,vM2;flat varying float vId;
vec3 rot(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
void main(){vec3 p=position,n=normalize(nm.xyz);vAO=nm.w*nm.w;int id=int(mt.x*255.+.5);vId=float(id);vM0=texelFetch(tMat,ivec2(id,0),0);vM1=texelFetch(tMat,ivec2(id,1),0);vM2=texelFetch(tMat,ivec2(id,2),0);vWr=mt.w;
#ifdef LABEL
vUv=uv;
#endif
#ifdef HAND
vUv=vec2(uv.x,1.-uv.y);p+=(da*uK1+db*uK2)*uDk;vR=uLoc*(position-uLocC);vNr=uLoc*n;p.x*=uMir;n.x*=uMir;
#else
vR=uLoc*(p-uLocC);vNr=uLoc*n;
#endif
#ifdef PADDLE
p+=uAx*uPad*max(abs(vR.x)-.050,0.)*.070;
#endif
#ifdef TURN
float th=uTh*mt.y;
#ifdef HAND
/* 袖子从手腕到肘部转得越来越少（mt.y 沿转轴每米变 3.864），是扭转形变，法线要按形变的逆转置修正，否则大转角时明暗是错的。
   uLag 是前臂比手慢的角度，小臂中段最大，袖口（mt.y 约 .76 以上）和肘部为零，袖口才不会和手套脱开 */
float bt=min(mt.y/.76,1.),bw=6.75*bt*bt*(1.-bt),dt=uTh+uLag*(13.5-20.25*bt)*bt/.76*step(bt,.999);th+=uLag*bw;
if(mt.y<.998)n=normalize(n+uAx*3.864*dt*dot(cross(uAx,p-uC),n));
vec3 el=vec3(.262*uMir,.535,-.150),wr=vec3(.193*uMir,.590,-.390);vAx=normalize(uC+rot(el-uC,uAx,uTh*.15)-uC-rot(wr-uC,uAx,uTh));
#endif
p=uC+rot(p-uC,uAx,th);n=rot(n,uAx,th);
#ifdef HAND
p+=uJit*bw;
#endif
#endif
#ifdef SUSP
/* 每个零件属于一个刚体（车身、叉臂、立柱、推杆、拉杆），矩阵由连杆解算给出；软管在两个刚体之间过渡 */
{mat4 A=uBn[int(mt.y*255.+.5)],Bm=uBn[int(mt.z*255.+.5)];vec3 a=(A*vec4(p,1.)).xyz;p=mix(a,(Bm*vec4(p,1.)).xyz,mt.w);n=normalize(mix(mat3(A)*n,mat3(Bm)*n,mt.w));vWr=0.;}
#endif
#ifdef FLAP
{float c=cos(uFlap),s=sin(uFlap);vec2 h=uFh,q=p.yz-h;p.yz=h+vec2(q.x*c-q.y*s,q.x*s+q.y*c);q=n.yz;n.yz=vec2(q.x*c-q.y*s,q.x*s+q.y*c);}
#endif
#ifdef MIRR
p+=uVib+cross(uVibR,p-uC);
#endif
vP=p;vN=n;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
  const FS =
    COM +
    `
#ifdef HAND
varying vec2 vUv;varying vec3 vAx;uniform sampler2D tGc,tGn;
#endif
#ifdef DECAL
uniform sampler2D tWhl;
#endif
#ifdef LABEL
varying vec2 vUv;uniform sampler2D tLbl;
#endif
#ifdef TURN
uniform vec3 uAx;uniform float uTh;
#endif
uniform vec3 uGlP,uGlN,uGlC;
uniform float uAlpha;
#ifdef NOSE
uniform sampler2D tNum;uniform vec3 uBandC;uniform float uP1;
#endif
void main(){
 vec3 V=normalize(uEyeN-vP),N=normalize(vN);
 #ifdef HAND
 if(dot(N,V)<0.){vec3 A=normalize(vAx),v=V-A*dot(V,A);N=normalize(N-2.*dot(N,v)/max(dot(v,v),.03)*v);} // 袖子背面缺一条三角形，大转角时会看到内壁：把袖子当圆筒，换成视线进入外壁那一点的法线，明暗和外面接得上
 #else
 if(dot(N,V)<-.05)N=-N;
 #endif
 vec3 alb=vM0.rgb;float ro=vM0.a,me=vM1.x,coat=vM1.y,cr=vM1.z,ao=clamp(vAO,0.,1.);
 vec3 dX=dFdx(vR),dY=dFdy(vR);vec3 Ng=N;float dist=length(uEyeN-vP);
 // 主轴投影的细节层：碳布、皮纹、织物、金属
 vec3 an=abs(vNr);vec2 q,qx,qy;vec3 T,B;mat3 L=transpose(uLoc);if(an.z>=an.x&&an.z>=an.y){q=vR.xy;qx=dX.xy;qy=dY.xy;T=L[0];B=L[1];}else if(an.y>=an.x){q=vR.xz;qx=dX.xz;qy=dY.xz;T=L[0];B=L[2];}else{q=vR.zy;qx=dX.zy;qy=dY.zy;T=L[2];B=L[1];}
 if(vM1.w>.5&&vM1.w<1.5){const mat2 r45=mat2(.7071,.7071,-.7071,.7071);q=r45*q;qx=r45*qx;qy=r45*qy;vec3 t=T;T=(T+B)*.7071;B=(B-t)*.7071;}
 vec3 de=textureGrad(tDet,vec3(q*vM2.x,vM1.w),qx*vM2.x,qy*vM2.x).rgb;vec2 dn=(de.xy*2.-1.)*vM2.y*uDetK;vec3 mc=texture2D(tMac,q*3.1).rgb,mf=texture2D(tMac,q*17.).rgb;
 #ifdef TURN
 {float c=cos(uTh),s=sin(uTh);T=T*c+cross(uAx,T)*s+uAx*dot(uAx,T)*(1.-c);B=B*c+cross(uAx,B)*s+uAx*dot(uAx,B)*(1.-c);}
 #endif
 vec3 Tn=normalize(T-N*dot(T,N)),Bn=normalize(B-N*dot(B,N));vec3 nd=normalize(N+Tn*dn.x+Bn*dn.y);
 float carb=step(.5,vM1.w)*step(vM1.w,1.5);alb*=mix(1.,.55+1.35*de.z,carb);float cav=mix(1.,.55+.9*de.z,step(1.5,vM1.w)*step(vM1.w,4.5)*.7);alb*=mix(1.,cav,.8);
 #ifdef LABEL
 {vec4 lb=texture2D(tLbl,vUv);if(vUv.x>.001){if(lb.a<.35)discard;alb=pow(lb.rgb,vec3(2.2))*.62;}}
 #endif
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
 #ifndef HAND
 {float we=vWr*sst(.34,.62,vWr*.55+mf.r*.45+(mc.g-.5)*.35);vec3 bare=mix(vec3(.044,.043,.042),vec3(.52,.51,.49),step(.5,me));alb=mix(alb,bare,we*.55);ro=mix(ro,mix(.62,.24,step(.5,me)),we*.55);coat*=1.-.65*we;
 // 细划痕：只在漆面和碳面上，随视角很淡
 float sc=sst(.80,.90,texture2D(tMac,q*vec2(41.,5.)+.3).g)*sst(.45,.7,mc.b)*vM2.w;coat*=1.-.35*sc;cr+=.10*sc;}
 #endif
 float up=clamp(N.y*.6+.4,0.,1.);float du=vM2.w*(.30+1.4*uDirt)*(.35*sst(.45,.85,mc.r*.6+mf.g*.4)+.55*sst(.55,.10,ao)*mf.r);du+=uDirt*(.10+.5*sst(.42,.75,mc.b*.55+mf.b*.45))*(.35+.65*up)*(1.-carb*.3);vec3 dc=mix(vec3(.052,.047,.040),vec3(.012),sst(.5,.7,mf.r)*uDirt);du=clamp(du*(1.-.7*uWet),0.,.85);alb=mix(alb,dc,du*.75);ro=mix(ro,.92,du*.6);coat*=1.-.75*du;cr+=du*.25+.10*mf.g*vM2.w;
 // 轮胎甩上来的橡胶碎屑：一开始没有，跑得越久越多，只落在朝上的面
 {vec2 p=q*74.,c=floor(p),r=h22(c+3.);vec2 o=fract(p)-.5-(r.yx-.5)*.5;o=mat2(r.x,-r.y,r.y,r.x)*o;float k=step(1.-uDirt*.16*(1.-uWet*.6),h12(c))*sst(.35,.75,N.y)*sst(1.7,.8,dist);k*=sst(1.,.6,length(o*vec2(1.5,3.4))/(.18+.22*r.y));alb=mix(alb,vec3(.0075),k);ro=mix(ro,.95,k);coat*=1.-k;}
 ro=clamp(ro+(mf.g-.5)*.12,.05,1.);vec3 nc=normalize(mix(N,nd,.22));
 #ifdef RAIN
 {float fab=step(2.5,vM1.w)*step(vM1.w,4.5);fab=max(fab,step(vM2.y,.001)*1.);alb*=mix(1.,mix(.80,.58,fab),uWet);if(fab<.5){ro=mix(ro,.32,.55*uWet);coat=max(coat,mix(.75,.55,carb)*uWet);cr=mix(cr,min(cr,.10),uWet);float nr=sst(1.6,.5,dist)*sst(.0,.5,uWet);vec3 d1=drops(q*210.,.45),d2=drops(q*430.+3.1,.35);vec3 dd=(d1*step(.1,d1.z)+d2*(1.-d1.z))*nr*sst(-.55,.15,N.y);nc=normalize(nc+Tn*dd.x*1.25+Bn*dd.y*1.25);nd=normalize(mix(nd,nc,dd.z*.8));alb*=1.-.35*dd.z;cr=mix(cr,.02,dd.z);}else{ro*=mix(1.,.86,uWet);coat=max(coat,.12*uWet);cr=mix(cr,.45,uWet);}}
 #endif
 float nv=max(dot(nd,V),.04);vec3 f0=mix(vec3(.04),alb,me);f0=mix(f0,vec3(uWet>.5?.045:.062),carb);vec3 df=alb*(1.-me);float a=max(ro*ro,.02);
 #ifdef TURN
 // 遮蔽是按方向盘回正时烘焙的：大转角把手臂抬出舱口后，要按高度还给它天光
 ao=max(ao,.88*sst(.56,.77,vP.y));
 #endif
 // 环境光：漫反射乘遮蔽，镜面按粗糙度折算遮蔽
 #ifdef CONTACT
 ao*=contact(vP,Ng);
 #endif
 vec3 E=envS(nd,1.);vec3 o=df*E*ao;vec3 R=reflect(-V,nd);
 // 碳布的方向性反射：经纱和纬纱像两组细圆柱，高光沿纤维拉开，转动视角时明暗互换
 vec3 fd=normalize(mix(Tn,Bn,sst(.44,.60,de.z)));
 #ifdef ANISO
 if(carb>.5){vec3 bn=cross(cross(fd,V),fd);R=reflect(-V,normalize(mix(nd,bn,.62)));}
 #endif
float so=clamp(pow(nv+ao,exp2(-12.*ro-1.))-1.+ao,0.,1.);vec2 fb;{vec4 r=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;fb=vec2(-1.04,1.04)*a4+r.zw;}
 o+=envS(R,ro)*(f0*fb.x+fb.y)*so;o+=df*E*ao*vM2.z*pow(1.-nv,3.)*2.2;
 float nvc=max(dot(nc,V),.04);if(coat>.02){float Fc=(.04+.96*pow(1.-nvc,5.))*coat;float sc=clamp(pow(nvc+ao,exp2(-12.*cr-1.))-1.+ao,0.,1.);o=o*(1.-Fc)+envS(reflect(-V,nc),clamp(cr,.03,1.))*Fc*sc;}
 #ifdef SUNL
 if(dot(N,uSun)>-.1){float s=shade(vP,Ng);if(s>0.){o+=uSunC*s*brdf(uSun,nd,V,nv,df,f0,a,coat,max(cr*cr,.006),nc);
 #ifdef ANISO
 if(carb>.5){float h=dot(fd,normalize(V+uSun));o+=uSunC*s*max(dot(N,uSun),0.)*.032*pow(max(1.-h*h,0.),46.);}
 #endif
 }}
 #endif
 #ifdef LAMPS
 for(int i=0;i<4;i++){vec3 l=uLampP[i]-vP;float d2=dot(l,l);l*=inversesqrt(d2);float s=1.;if(i==0)s=mix(1.,shade(vP,Ng),uShK);else s=mix(1.,ao,.6);o+=uLampC[i]*(s/d2)*brdf(l,nd,V,nv,df,f0,max(a,.05),coat,max(cr*cr,.03),nc);
 #ifdef ANISO
 if(carb>.5&&i<2){float h=dot(fd,normalize(V+l));o+=uLampC[i]*(s/d2)*max(dot(N,l),0.)*.032*pow(max(1.-h*h,0.),40.);}
 #endif
 }
 #endif
 #ifdef GLOW
 // 屏幕和换挡灯照到手套、方向盘和舱壁上的微光
 {vec3 l=uGlP-vP;float d2=dot(l,l)+.0016;l*=inversesqrt(d2);o+=uGlC*(max(dot(-l,uGlN)*.8+.2,0.)*max(dot(nd,l)*.85+.15,0.)*ao/d2)*(df+.03*pow(max(dot(nd,normalize(V+l)),0.),12.));}
 #endif
 #ifdef GHOST
 gl_FragColor=vec4(o*uAlpha,uAlpha);
 #else
 gl_FragColor=vec4(o,0.);
 #endif
}`;
  const attr = (g, n, a, k, nrm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, nrm));
  const geo = j => {
    const p = G.b64(j.p, Uint16Array),
      n = j.n,
      a = new Float32Array(n * 3),
      lo = j.lo,
      hi = j.hi;
    for (let i = 0; i < n * 3; i++) a[i] = lo[i % 3] + ((hi[i % 3] - lo[i % 3]) * p[i]) / 65535;
    const g = new THREE.BufferGeometry();
    attr(g, "position", a, 3);
    attr(g, "nm", G.b64(j.nm, Int8Array), 4, true);
    attr(g, "mt", G.b64(j.mt, Uint8Array), 4, true);
    g.setIndex(new THREE.BufferAttribute(j.w32 ? G.b64(j.i, Uint32Array) : G.b64(j.i, Uint16Array), 1));
    if (j.d) {
      const d = G.b64(j.d, Int8Array),
        x = new Int8Array(n * 4),
        y = new Int8Array(n * 4);
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 3; k++) {
          x[i * 4 + k] = d[i * 6 + k];
          y[i * 4 + k] = d[i * 6 + 3 + k];
        }
      attr(g, "da", x, 4, true);
      attr(g, "db", y, 4, true);
      attr(g, "uv", G.b64(j.uv, Uint16Array), 2, true);
    } else if (j.uv) attr(g, "uv", G.b64(j.uv, Uint16Array), 2, true);
    return g;
  };
  /* 后视镜支架：真件的断面是鼓起来的翼型，模型里那一面太平，整条只有一种亮度。按离断面中心多远把法线往外撇，明暗就会沿宽度过渡 */
  const plump = (g, id, y1) => {
    const p = g.attributes.position.array,
      q = g.attributes.nm.array,
      m = g.attributes.mt.array,
      L = [],
      N = new Int8Array(q);
    for (let i = 0; i < p.length / 3; i++) if (m[i * 4] === id && p[i * 3 + 1] < y1) L.push(i);
    for (const i of L) {
      // 4 厘米内的邻点取平均，就是这一段断面的中心
      let x = 0,
        y = 0,
        z = 0,
        n = 0;
      for (const j of L) {
        const a = p[j * 3] - p[i * 3],
          b = p[j * 3 + 1] - p[i * 3 + 1],
          c = p[j * 3 + 2] - p[i * 3 + 2];
        if (a * a + b * b + c * c < 0.0016) {
          x += a;
          y += b;
          z += c;
          n++;
        }
      }
      const k = -34 / n;
      x = q[i * 4] / 127 + x * k;
      y = q[i * 4 + 1] / 127 + y * k;
      z = q[i * 4 + 2] / 127 + z * k;
      const l = 127 / Math.hypot(x, y, z);
      N[i * 4] = x * l;
      N[i * 4 + 1] = y * l;
      N[i * 4 + 2] = z * l;
    }
    q.set(N);
    return g;
  };
  /* 细节层：一张竖排的图拆成纹理数组 */
  G.detailTex = im => {
    const w = im.width,
      n = im.height / w;
    let d;
    if (im.data) d = im.data;
    else {
      const c = G.canvas(w, im.height),
        g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(im, 0, 0);
      d = g.getImageData(0, 0, w, im.height).data;
    }
    const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d), w, w, n);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };

  /* 后视镜凸面的曲率半径（米） */
  const RC = 1.15;
  /* 双叉臂连杆解算。硬点来自几何文件（右侧，左侧镜像）：给出轮心行程和转角，求每根杆的刚体变换。
     叉臂绕车身端的轴转，立柱由上下两个球头定位并绕主销转向，推杆始终穿过车身上的孔，转向拉杆内端沿齿条左右走。杆长不变，所以不会脱开。 */
  class SuspLink {
    constructor(h) {
      for (const k in h) this[k] = h[k];
      const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        len = a => Math.hypot(a[0], a[1], a[2]),
        un = a => {
          const l = len(a);
          return [a[0] / l, a[1] / l, a[2] / l];
        };
      this.kl = un(sub(h.LR, h.LF));
      this.ku = un(sub(h.UR, h.UF));
      this.K = len(sub(h.UB, h.LB));
      this.k0 = un(sub(h.UB, h.LB));
      this.dp = un(sub(h.PH, h.PO));
      this.L = len(sub(h.TO, h.TI));
      this.dt = un(sub(h.TO, h.TI));
      this.al = 1 / (h.LB[0] - h.LF[0]);
      this.au = 1 / (h.UB[0] - h.UF[0]);
      this.R = Array.from({ length: 6 }, () => new Float64Array(12));
      this.R[0][0] = this.R[0][4] = this.R[0][8] = 1;
      this.t1 = new Float64Array(9);
      this.v = Array.from({ length: 8 }, () => new Float64Array(3));
      this.a = this.b = 0;
    }
    /* m：行优先 3x3，后三个数是平移 */
    axis(m, k, a) {
      const [x, y, z] = k,
        c = Math.cos(a),
        s = Math.sin(a),
        t = 1 - c;
      m[0] = t * x * x + c;
      m[1] = t * x * y - s * z;
      m[2] = t * x * z + s * y;
      m[3] = t * x * y + s * z;
      m[4] = t * y * y + c;
      m[5] = t * y * z - s * x;
      m[6] = t * x * z - s * y;
      m[7] = t * y * z + s * x;
      m[8] = t * z * z + c;
    }
    between(m, a, b) {
      const x = a[1] * b[2] - a[2] * b[1],
        y = a[2] * b[0] - a[0] * b[2],
        z = a[0] * b[1] - a[1] * b[0],
        q = 1 / (1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
      m[0] = 1 - q * (y * y + z * z);
      m[1] = q * x * y - z;
      m[2] = q * x * z + y;
      m[3] = q * x * y + z;
      m[4] = 1 - q * (x * x + z * z);
      m[5] = q * y * z - x;
      m[6] = q * x * z - y;
      m[7] = q * y * z + x;
      m[8] = 1 - q * (x * x + y * y);
    }
    nrm(v) {
      const l = 1 / Math.hypot(v[0], v[1], v[2]);
      v[0] *= l;
      v[1] *= l;
      v[2] *= l;
    }
    pin(m, p, q) {
      for (let i = 0; i < 3; i++) m[9 + i] = q[i] - (m[i * 3] * p[0] + m[i * 3 + 1] * p[1] + m[i * 3 + 2] * p[2]);
    }
    ap(m, p, o) {
      const x = p[0],
        y = p[1],
        z = p[2];
      for (let i = 0; i < 3; i++) o[i] = m[i * 3] * x + m[i * 3 + 1] * y + m[i * 3 + 2] * z + m[9 + i];
      return o;
    }
    solve(h, st) {
      const [, Rl, Ru, Rk, Rp, Rt] = this.R,
        [LB, UB, k, PO, TO, d, TI, q] = this.v,
        T = this.t1,
        S = (this.t2 = this.t2 || new Float64Array(9));
      let a = h * this.al,
        b = h * this.au;
      for (let i = 0; i < 4; i++) {
        this.axis(Rl, this.kl, a);
        this.pin(Rl, this.LF, this.LF);
        this.ap(Rl, this.LB, LB);
        for (let j = 0; j < 3; j++) {
          this.axis(Ru, this.ku, b);
          this.pin(Ru, this.UF, this.UF);
          this.ap(Ru, this.UB, UB);
          const x = UB[0] - LB[0],
            y = UB[1] - LB[1],
            z = UB[2] - LB[2],
            X = UB[0] - this.UF[0],
            Y = UB[1] - this.UF[1],
            Z = UB[2] - this.UF[2],
            u = this.ku;
          b -=
            (x * x + y * y + z * z - this.K * this.K) /
            (2 * (x * (u[1] * Z - u[2] * Y) + y * (u[2] * X - u[0] * Z) + z * (u[0] * Y - u[1] * X)));
        }
        for (let j = 0; j < 3; j++) k[j] = (UB[j] - LB[j]) / this.K;
        this.between(T, this.k0, k);
        this.axis(S, k, st);
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 3; c++) Rk[r * 3 + c] = S[r * 3] * T[c] + S[r * 3 + 1] * T[3 + c] + S[r * 3 + 2] * T[6 + c];
        this.pin(Rk, this.LB, LB);
        this.ap(Rk, this.W, q);
        a += (h - (q[1] - this.W[1])) * this.al;
      }
      this.ap(this.up ? Rk : Rl, this.PO, PO);
      for (let j = 0; j < 3; j++) d[j] = this.PH[j] - PO[j];
      this.nrm(d);
      this.between(Rp, this.dp, d);
      this.pin(Rp, this.PO, PO);
      this.ap(Rk, this.TO, TO);
      const y = TO[1] - this.TI[1],
        z = TO[2] - this.TI[2];
      TI[0] = TO[0] - Math.sqrt(this.L * this.L - y * y - z * z);
      d[0] = TO[0] - TI[0];
      d[1] = y;
      d[2] = z;
      this.nrm(d);
      this.between(Rt, this.dt, d);
      this.pin(Rt, this.TO, TO);
    }
    /* 写进着色器用的矩阵；s=-1 是左侧，做镜像 */
    write(M, o, s) {
      for (let i = 1; i < 6; i++) {
        const m = this.R[i];
        M[o + i].set(m[0], m[1] * s, m[2] * s, m[9] * s, m[3] * s, m[4], m[5], m[10], m[6] * s, m[7], m[8], m[11], 0, 0, 0, 1);
      }
    }
  }
  G.SuspLink = SuspLink;
  /* 座舱小标识：赛会通用符号和虚构的零件号，没有任何厂牌。4 列 8 行 */
  const lab = {};
  G.labelTex = n => {
    if (lab[n]) return lab[n];
    const c = G.canvas(n, n),
      g = c.getContext("2d", { willReadFrequently: true }),
      k = n / 1024,
      F = "'Saira Condensed','Arial Narrow',Arial,sans-serif";
    g.clearRect(0, 0, n, n);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const at = (i, f) => {
        g.save();
        g.scale(k, k);
        g.translate((i % 4) * 256, (i >> 2) * 128);
        f();
        g.restore();
      },
      box = (x, y, w, h, r, f, st) => {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
        if (f) {
          g.fillStyle = f;
          g.fill();
        }
        if (st) {
          g.strokeStyle = st;
          g.lineWidth = 4;
          g.stroke();
        }
      },
      t = (s, x, y, z, f, w) => {
        g.font = (w || 700) + " " + z + "px " + F;
        g.fillStyle = f;
        g.fillText(s, x, y);
      },
      bolt = (x, y, z, f) => {
        g.fillStyle = f;
        g.beginPath();
        for (const [a, b] of [
          [0.1, -1],
          [-0.45, 0.12],
          [-0.05, 0.12],
          [-0.18, 1],
          [0.45, -0.22],
          [0.05, -0.22],
          [0.32, -1],
        ])
          g.lineTo(x + a * z, y + b * z);
        g.closePath();
        g.fill();
      },
      tri = (x, y, z, f, st) => {
        g.beginPath();
        g.moveTo(x, y - z);
        g.lineTo(x + z * 1.05, y + z * 0.8);
        g.lineTo(x - z * 1.05, y + z * 0.8);
        g.closePath();
        g.fillStyle = f;
        g.fill();
        g.strokeStyle = st;
        g.lineWidth = 7;
        g.lineJoin = "round";
        g.stroke();
      },
      bars = (x, y, w, h, s) => {
        g.fillStyle = "#15171a";
        let p = x,
          j = s;
        while (p < x + w) {
          j = (j * 73 + 41) % 101;
          const a = 2 + (j % 4);
          g.fillRect(p, y, a, h);
          p += a + 2 + (j % 5);
        }
      };
    at(0, () => {
      g.beginPath();
      g.arc(128, 64, 54, 0, 7);
      g.fillStyle = "#e9e9e4";
      g.fill();
      g.strokeStyle = "#b3241c";
      g.lineWidth = 9;
      g.stroke();
      t("E", 128, 68, 78, "#b3241c", 800);
    });
    at(1, () => {
      tri(128, 66, 54, "#1d4c9c", "#e9e9e4");
      bolt(128, 74, 30, "#d8342a");
    });
    at(2, () => {
      box(8, 14, 240, 100, 8, "#16181b", "#c9c9c2");
      t("NO STEP", 128, 66, 58, "#d9d9d2");
    });
    at(3, () => {
      box(6, 10, 244, 108, 6, "#cfcfc8");
      bars(20, 22, 216, 40, 7);
      t("P/N 4417-F  REV C", 128, 90, 30, "#15171a", 600);
    });
    at(4, () => {
      box(6, 20, 244, 88, 10, "#b3241c");
      t("PULL", 96, 66, 56, "#f0efe9", 800);
      g.fillStyle = "#f0efe9";
      g.beginPath();
      g.moveTo(170, 44);
      g.lineTo(170, 88);
      g.lineTo(222, 66);
      g.fill();
    });
    at(5, () => {
      box(6, 26, 244, 76, 8, "#d8b32a");
      t("HYD  P1", 128, 66, 48, "#15171a", 800);
    });
    at(6, () => {
      box(6, 14, 244, 100, 6, "#1a1c1f", "#8d9092");
      t("TORQUE 12 Nm", 128, 48, 36, "#cfd0cc", 600);
      t("CHECK  A · B", 128, 86, 30, "#d8b32a", 600);
    });
    at(7, () => {
      tri(66, 66, 48, "#e0b81e", "#15171a");
      bolt(66, 74, 26, "#15171a");
      box(124, 24, 124, 82, 6, "#e0b81e");
      t("HIGH", 186, 50, 34, "#15171a", 800);
      t("VOLTAGE", 186, 84, 30, "#15171a", 800);
    });
    at(8, () => {
      box(6, 26, 244, 76, 8, "#3f7fb8");
      t("RTN  P2", 128, 66, 48, "#f0efe9", 800);
    });
    at(9, () => {
      box(6, 20, 244, 88, 6, "#cfcfc8");
      t("CHASSIS 03", 128, 50, 40, "#15171a", 700);
      bars(24, 74, 208, 24, 31);
    });
    at(10, () => {
      box(6, 20, 244, 88, 6, "#16181b", "#8d9092");
      t("RADIO  ·  DRINK", 128, 66, 36, "#cfd0cc", 600);
    });
    const d = g.getImageData(0, 0, n, n).data,
      x = new THREE.DataTexture(new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)), n, n, THREE.RGBAFormat);
    x.magFilter = THREE.LinearFilter;
    x.minFilter = THREE.LinearMipmapLinearFilter;
    x.generateMipmaps = true;
    x.anisotropy = 8;
    x.needsUpdate = true;
    return (lab[n] = x);
  };

  /* 绘制顺序：离眼睛近的先画，后面被挡住的像素就不用再算一遍着色。数字越小越先画 */
  const ORD = {
    pillar: -8,
    handR: -7.9,
    handL: -7.9,
    padL: -7.8,
    padR: -7.8,
    wheel: -7.7,
    mirL: -7.5,
    mirR: -7.5,
    cabin: -7.3,
    tub: -7.2,
    susp: -6.8,
    flap: -6.7,
  };
  class Cockpit {
    /* A: 几何与材质表，T: 贴图，L: 关卡，o: 选项 */
    constructor(A, T, L, o) {
      this.g = new THREE.Group();
      this.A = A;
      this.o = o;
      this.L = L;
      const eye = (this.eye = new THREE.Vector3(...A.eye)),
        sw = A.sw,
        C = (this.C = new THREE.Vector3(sw[0], sw[1], sw[2])),
        cs = Math.cos(sw[3]),
        sn = Math.sin(sw[3]),
        ax = (this.ax = new THREE.Vector3(0, -sn, cs)),
        wet = L.wet > 0,
        I = A.info,
        B = I.tub,
        W = I.wheel;
      const v = x => ({ value: x }),
        V3 = (x, y, z) => new THREE.Vector3(x, y, z),
        nM = A.mats.length,
        md = new Float32Array(nM * 3 * 4);
      A.mats.forEach((m, i) => {
        /* 后视镜支架和悬挂臂是哑光的裸碳：清漆太亮太平时，平的那面会整条映出天空，变成一条灰带子 */ const mb = /^(ext|susp)_carbon$/.test(
            m.n,
          ),
          k0 = mb ? 0.1 : m.k,
          kr = mb ? 0.36 : m.kr;
        md.set([...m.c, mb ? 0.62 : m.r], i * 4);
        md.set([m.m, k0, kr, m.t], (nM + i) * 4);
        md.set([m.s, m.b, m.sh, m.d], (nM * 2 + i) * 4);
      });
      const tM = (this.tM = new THREE.DataTexture(md, nM, 3, THREE.RGBAFormat, THREE.FloatType));
      tM.needsUpdate = true;
      this.det = G.detailTex(T.detail);
      this.det.anisotropy = o.aniso || 4;
      const env = o.env,
        eh = env.image ? env.image.height : env.source.data.height,
        mip = Math.log2(eh) - 2;
      const U = (this.U = {
        tMat: v(tM),
        tMac: v(T.macro),
        envMap: v(env),
        tDet: v(this.det),
        uCar: v(new THREE.Matrix3()),
        uEnvK: v(1),
        uHz: v(new THREE.Vector2(0, 0)),
        uHzC: v(new THREE.Color(...(o.side || [0.12, 0.12, 0.12]))),
        uWet: v(wet ? 1 : 0),
        uDirt: v(0),
        uTime: v(0),
        uDetK: v(1),
        uEyeN: v(eye.clone()),
        uSun: v(V3(0, 1, 0)),
        uSunC: v(new THREE.Color(0, 0, 0)),
        uLampP: v([0, 1, 2, 3].map(() => V3(0, 50, 0))),
        uLampC: v([0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0))),
        uShK: v(1),
        tSh: v(null),
        uShM: v(new THREE.Matrix4()),
        uShPx: v(0.86 / (o.sh || 1024)),
        uC: v(C),
        uAx: v(ax),
        uTh: v(0),
        uBn: v(Array.from({ length: 12 }, () => new THREE.Matrix4())),
        uVib: v(V3(0, 0, 0)),
        uVibR: v(V3(0, 0, 0)),
        uAlpha: v(0.32),
        tSk: v(null),
        uSkM: v(new THREE.Matrix4()),
        uSkK: v(wet || !o.sun ? 0.62 : 0.5),
        uGlP: v(V3(0, 0, 0)),
        uGlN: v(V3(0, 0, 1)),
        uGlC: v(new THREE.Color(0, 0, 0)),
      });
      this.link = new SuspLink(B.susp);
      if (W.screen) {
        const q = W.screen;
        U.uGlP.value.set(C.x, C.y + (q[1] + 0.012) * cs + 0.01 * -sn, C.z + (q[1] + 0.012) * sn + 0.012 * cs);
        U.uGlN.value.copy(ax);
      }
      this.uSun = U.uSun;
      this.uSunC = U.uSunC;
      this.uLampP = U.uLampP;
      this.uLampC = U.uLampC;
      this.uEyeN = U.uEyeN;
      const defs = {
        ENVMAP_TYPE_CUBE_UV: 1,
        CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(Math.pow(2, mip), 112))).toFixed(10),
        CUBEUV_TEXEL_HEIGHT: (1 / eh).toFixed(10),
        CUBEUV_MAX_MIP: mip.toFixed(1),
        SHN: o.shn || 8,
      };
      if (o.sun) {
        defs.SHADOW = 1;
        defs.SUNL = 1;
      }
      if (o.lamps) {
        defs.SHADOW = 1;
        defs.LAMPS = 1;
      }
      if (wet) defs.RAIN = 1;
      if (o.aniso2) defs.ANISO = 1;
      if (o.night) defs.GLOW = 1;
      defs.SKN = o.skn || 5;
      this.lit = o.sun || o.lamps;
      const id3 = new THREE.Matrix3(),
        wl = new THREE.Matrix3().set(1, 0, 0, 0, cs, sn, 0, -sn, cs),
        z0 = V3(0, 0, 0);
      if (o.sh) this.ssc = new THREE.Scene();
      this.parts = {};
      const geos = (this.geos = {});
      const add = (k, name, d, ex) => {
        const j = A.g[k];
        if (!j) return null;
        const g = (geos[k] =
            geos[k] ||
            (/^mir/.test(k)
              ? plump(
                  geo(j),
                  A.mats.findIndex(m => m.n === "ext_carbon"),
                  j.hi[1] - 0.064,
                )
              : geo(j))),
          turn = d.TURN,
          u = Object.assign({}, U, { uLoc: v(turn ? wl : id3), uLocC: v(turn ? C : z0), uPad: v(0) }, ex || {}),
          D = Object.assign({}, defs, d),
          m = new THREE.ShaderMaterial({
            vertexShader: VS,
            fragmentShader: "#include <common>\n" + G.GLSL + FS,
            uniforms: u,
            defines: D,
            side: THREE.DoubleSide,
            fog: false,
          });
        const q = new THREE.Mesh(g, m);
        q.frustumCulled = false;
        q.renderOrder = ORD[name];
        this.g.add(q);
        this.parts[name] = q;
        if (this.lit) {
          const s = new THREE.Mesh(
            g,
            new THREE.ShaderMaterial({
              vertexShader: VS,
              fragmentShader: "varying vec3 vP;void main(){gl_FragColor=vec4(1.);}",
              uniforms: u,
              defines: D,
              side: THREE.DoubleSide,
            }),
          );
          s.frustumCulled = false;
          this.ssc.add(s);
          q.userData.sh = s;
        }
        return q;
      };
      this.ssc = new THREE.Scene();
      const T1 = { TURN: 1 };
      add(
        "tub",
        "tub",
        { NOSE: 1, CONTACT: 1 },
        {
          tNum: v(G.numTex(L.livery.num)),
          uP1: v(A.mats.findIndex(m => m.n === "paint1")),
          uBandC: v(new THREE.Color(...(A.mats.find(m => m.n === "paint2") || A.mats[0]).c)),
        },
      );
      add("cabin", "cabin", { LABEL: 1, CONTACT: 1 }, { tLbl: v(G.labelTex(o.seg > 120 ? 1024 : 512)) });
      add("susp", "susp", { SUSP: 1 });
      add("flap", "flap", { FLAP: 1 }, { uFlap: v(0), uFh: v(new THREE.Vector2(...(B.flap || [0, 0]))) });
      add("pillar", "pillar", {});
      add("mirL", "mirL", { MIRR: 1 });
      add("mirR", "mirR", { MIRR: 1 });
      add("wheel", "wheel", { TURN: 1, DECAL: 1 }, { tWhl: v(T.whl) });
      add("padL", "padL", { TURN: 1, PADDLE: 1 });
      add("padR", "padR", { TURN: 1, PADDLE: 1 });
      const H = s => ({
        uMir: v(s),
        uLag: v(0),
        uJit: v(V3(0, 0, 0)),
        uK1: v(0),
        uK2: v(0),
        uDk: v(A.g.hand.dk),
        tGc: v(T.gloveC),
        tGn: v(T.gloveN),
      });
      add("hand", "handR", { TURN: 1, HAND: 1 }, H(1));
      add("hand", "handL", { TURN: 1, HAND: 1 }, H(-1));
      {
        const b = (this.back = new THREE.Mesh(
          new THREE.PlaneGeometry(0.44, 0.23),
          new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
            fragmentShader: "void main(){gl_FragColor=vec4(.0012,.0012,.0013,0.);}",
          }),
        ));
        b.position.set(0, 0.525, -0.672);
        b.renderOrder = -5;
        this.g.add(b);
      }
      this.halo(o.halo || 0);
      if (this.lit) {
        const n = o.sh || 1024;
        this.srt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        this.srt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
        U.tSh.value = this.srt.depthTexture;
        this.scam = new THREE.OrthographicCamera(-1.22, 1.22, 1.22, -1.22, 0.1, 6);
        this.sft = new THREE.Vector3(0, 0.5, -0.76);
      }
      // 屏幕与灯：装在方向盘坐标系里；2008 年装在车身上
      const wg = (this.wg = new THREE.Group());
      wg.position.copy(C);
      wg.quaternion.setFromEuler(new THREE.Euler(sw[3], 0, 0));
      this.spin = new THREE.Group();
      wg.add(this.spin);
      this.g.add(wg);
      const cv = (this.cv = G.canvas(o.dash, o.dash / 2));
      this.ctx = cv.getContext("2d", { willReadFrequently: true });
      const dt = (this.dt = new THREE.DataTexture(new Uint8Array(((o.dash * o.dash) / 2) * 4), o.dash, o.dash / 2, THREE.RGBAFormat));
      dt.encoding = THREE.sRGBEncoding;
      dt.magFilter = THREE.LinearFilter;
      dt.minFilter = THREE.LinearMipmapLinearFilter;
      dt.generateMipmaps = true;
      dt.anisotropy = 8;
      const AB = {
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      };
      this.dash = new THREE.ShaderMaterial(
        Object.assign({}, AB, {
          uniforms: { t: v(dt), k: v(o.dashK) },
          vertexShader:
            "varying vec2 u;varying vec3 e;void main(){u=uv;vec4 q=modelViewMatrix*vec4(position,1.);e=normalize((vec4(normalize(q.xyz),0.)*modelViewMatrix).xyz);gl_Position=projectionMatrix*q;}",
          fragmentShader:
            "uniform sampler2D t;uniform float k;varying vec2 u;varying vec3 e;void main(){vec2 p=vec2(u.x,1.-u.y);float v=pow(clamp(-normalize(e).z,0.,1.),1.6);gl_FragColor=vec4(texture2D(t,p).rgb*k*(.25+.75*v),0.);}",
        }),
      );
      const quad = (w, h) => new THREE.PlaneGeometry(w, h);
      let S = W.screen,
        par = this.spin,
        leds = W.leds;
      if (!S && B.dash) {
        const q = B.dash,
          dg = new THREE.Group();
        dg.position.set(q[0], q[1], q[2]);
        dg.rotation.x = q[3];
        this.g.add(dg);
        par = dg;
        S = [q[4], q[5], q[6], q[7], q[8]];
        leds = B.dleds;
      }
      if (S) {
        const m = new THREE.Mesh(quad(S[3], S[4]), this.dash);
        m.position.set(S[0], S[1], S[2] + 0.0006);
        m.renderOrder = 3;
        m.frustumCulled = false;
        par.add(m);
      }
      this.nled = leds.length;
      this.nshift = W.nshift || leds.length;
      {
        const r = W.screen ? 0.0021 : 0.0033,
          p = [],
          c = [],
          i0 = [],
          uv = [];
        leds.forEach((l, i) => {
          const e = r * 3.4,
            b = i * 4;
          for (const [x, y] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ]) {
            p.push(l[0] + x * e, l[1] + y * e, l[2] + 0.0009);
            uv.push(x, y);
            c.push(0, 0, 0);
          }
          i0.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        this.lc = new THREE.Float32BufferAttribute(c, 3);
        g.setAttribute("c", this.lc);
        g.setIndex(i0);
        const m = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial(
            Object.assign({}, AB, {
              polygonOffsetFactor: -3,
              polygonOffsetUnits: -3,
              vertexShader:
                "attribute vec3 c;varying vec3 k;varying vec2 u;void main(){k=c;u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
              fragmentShader:
                "varying vec3 k;varying vec2 u;void main(){float d=length(u)*3.4;float a=smoothstep(1.08,.85,d)*(.75+.5*smoothstep(.6,0.,d))+.09*exp(-(d-1.)*1.5)*step(1.,d)*smoothstep(3.4,2.4,d);gl_FragColor=vec4(k*a,0.);}",
            }),
          ),
        );
        m.frustumCulled = false;
        m.renderOrder = 4;
        par.add(m);
      }
      // 后视镜镜面：两块各自成像。镜面微凸，每个像素按真实反射方向去取后方画面，所以会随头部和镜壳的抖动而动
      this.mir = [];
      this.mirG = B.mir;
      this.mirU = [];
      for (const [x, y, z, yaw, w, h] of B.mir) {
        const s = x < 0 ? 0 : 1,
          uu = {
            t: v(o.mirror),
            wet: v(wet ? 1 : 0),
            n: v(T.macro),
            sk: v(o.sky),
            tm: U.uTime,
            vb: U.uVib,
            eye: U.uEyeN,
            uMV: v(new THREE.Matrix4()),
            uTilt: v(new THREE.Vector2()),
            uBl: v(0),
            uFl: v(0),
            sz: v(new THREE.Vector2(w, h)),
          };
        this.mirU[s] = uu;
        const m = new THREE.Mesh(
          quad(w, h),
          new THREE.ShaderMaterial({
            uniforms: uu,
            vertexShader:
              "varying vec2 u;varying vec3 p;varying mat3 X;uniform vec3 vb;void main(){u=uv;p=(modelMatrixL*vec4(position,1.)).xyz+vb;X=mat3(modelMatrixL);gl_Position=projectionMatrix*modelViewMatrix*vec4(position+vb,1.);}".replace(
                "uniform vec3 vb;",
                "uniform vec3 vb;uniform mat4 modelMatrixL;",
              ),
            fragmentShader:
              G.GLSL +
              `uniform sampler2D t,n;uniform float wet,tm,uBl,uFl;uniform vec3 sk,eye;uniform mat4 uMV;uniform vec2 uTilt,sz;varying vec2 u;varying vec3 p;varying mat3 X;
/* 水珠：返回法线偏移、覆盖和到中心的距离。sl 往下爬的速度 */
vec4 dr(vec2 p,vec2 g,float th,float sl){vec2 q=p*g;q.y+=tm*sl*(.4+h12(vec2(floor(q.x),${s + 3}.)));vec2 c=floor(q),r=h22(c+${s}.*17.),f=fract(q)-.5-(h22(c+5.)-.5)*.45;float R=.13+.30*r.x*r.x;float d=length(f*vec2(1.,.82))/R;return r.y>th&&d<1.?vec4(f/R,sst(1.,.72,d),d):vec4(0.);}
vec3 look(vec2 l,vec2 b){vec3 nl=normalize(vec3(l*sz/${RC.toFixed(2)}+uTilt+b,1.));vec3 R=reflect(normalize(p-eye),X*nl);vec4 c=uMV*vec4(R,0.);vec2 q=clamp(c.xy/c.w*.5+.5,.006,.994);return texture2D(t,vec2(q.x*.5+${s ? ".5" : "0."},q.y)).rgb;}
void main(){vec2 l=u-.5,o=vec2(0.);float e=0.,fg=0.,pool=0.;
if(wet>.5){vec4 a=dr(u,vec2(23.,9.),.66,.10),b=dr(u+.37,vec2(51.,19.),.60,0.),d=dr(u+.71,vec2(88.,31.),.70,0.);vec4 k=a.z>0.?a:b.z>0.?b:d;o=k.xy*k.z*(a.z>0.?.115:.075);e=k.z*k.w*k.w;
// 爬过的水痕留下一条薄水膜；下沿积着一道水，靠表面张力鼓起来
float w=texture2D(n,vec2(u.x*2.3+${s}.4,u.y*.12+tm*.002)).r;float st=sst(.60,.72,w);o.x+=(texture2D(n,vec2(u.x*2.3+${s}.4+.01,u.y*.12+tm*.002)).r-w)*.10*st;
float ph=.085+.050*texture2D(n,vec2(u.x*.55+${s}.2,.4)).g;pool=sst(ph,ph-.02,u.y);o.y+=pool*(.10-1.1*(ph-u.y));o+=uFl*(vec2(texture2D(n,u*vec2(2.6,1.1)+tm*.03).r,texture2D(n,u*vec2(2.6,1.1)-tm*.02+.5).g)-.5)*.012;
fg=.15*sst(.35,.7,texture2D(n,u*vec2(.7,.3)+${s}.3).r)*(1.-k.z)*(1.-pool);}
vec3 c=look(l,o);if(uBl>.00005)c=(c+look(l,o+vec2(0.,uBl))+look(l,o-vec2(0.,uBl)))/3.;
c*=1.-.5*e;float g=texture2D(n,u*vec2(.9,.4)+${s}.3).g,sm=texture2D(n,u*vec2(3.1,1.2)+${s}.1).b;c=mix(c,sk*.55,.025+.06*sst(.5,.85,g)+.03*sst(.55,.75,sm)+fg);
// 镜面和口沿之间的阴影，边缘一圈磨边
vec2 ed=(.5-abs(l))*sz;float m=min(ed.x,ed.y);c*=.42+.58*sst(0.,.0042,m);c+=sk*.05*sst(.0016,.0008,abs(m-.0022));gl_FragColor=vec4(c*vec3(.86,.90,.93),0.);}`,
          }),
        );
        m.position.set(x, y, z);
        m.rotation.y = yaw;
        m.translateZ(0.0068);
        m.updateMatrix();
        m.material.uniforms.modelMatrixL = v(m.matrix);
        m.frustumCulled = false;
        this.g.add(m);
        this.mir.push(m);
      }
      // 前轮
      const F = B.fw,
        tg = (this.tg = G.tyreGeo2(o.tyre.w, F[1], o.tyre.kind, o.seg || 128));
      this.tm = {};
      const mat = G.tyreMat(T, Object.assign({ wet: L.wet, mask: 0, ao: 0.55, U: this.tm, r: F[1], def: true, full: true }, o.tyre));
      this.wheels = [];
      this.tyS = { [o.tyre.kind]: { g: tg, m: mat, U: this.tm } };
      for (const q of o.tyres || [])
        if (!this.tyS[q.kind]) {
          const U = {};
          this.tyS[q.kind] = {
            g: G.tyreGeo2(o.tyre.w, F[1], q.kind, o.seg || 128),
            m: G.tyreMat(
              T,
              Object.assign({ wet: L.wet, mask: 0, ao: 0.55, U, r: F[1], def: true, full: true, size: o.tyre.size, env: o.tyre.env }, q),
            ),
            U,
          };
        }
      const rg = (this.rg = G.rimGeo2(o.tyre.w, F[1])),
        dm = (this.dm = G.rimMat(0, 0x8a8f94));
      for (const s of [-1, 1]) {
        const piv = new THREE.Group(),
          w = new THREE.Mesh(tg, mat),
          rm = new THREE.Mesh(rg, dm);
        if (s > 0) w.scale.x = -1;
        w.add(rm);
        piv.position.set(s * F[0], F[1], F[2]);
        piv.add(w);
        w.castShadow = w.receiveShadow = true;
        w.renderOrder = rm.renderOrder = -7;
        this.g.add(piv);
        this.wheels.push({ piv, w, r: F[1] });
      }
      // 自阴影里也要有前轮，不然灯光会穿过轮胎照到悬挂和导风筒上
      if (this.lit) {
        const h = o.tyre.w / 2,
          r = F[1],
          g = new THREE.LatheGeometry(
            [
              [0.17, -0.86],
              [0.2, -0.95],
              [r - 0.04, -0.99],
              [r - 0.008, -0.8],
              [r, -0.6],
              [r, 0.6],
              [r - 0.008, 0.8],
              [r - 0.04, 0.99],
              [0.2, 0.95],
              [0.17, 0.86],
            ].map(q => new THREE.Vector2(q[0], q[1] * h)),
            30,
          );
        g.rotateZ(Math.PI / 2);
        const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
        for (const w of this.wheels) {
          w.sh = new THREE.Mesh(g, m);
          w.sh.frustumCulled = false;
          this.ssc.add(w.sh);
        }
        this.shT = g;
      }
      this.skyCam(o);
      this.k1 = [0, 0];
      this.k2 = [0, 0];
    }
    /* 换胎：花纹、颜色和字样 */
    setTyre(ty) {
      const S = this.tyS[ty.kind];
      if (!S) return;
      const a = this.tm,
        U = S.U;
      U.uBand.value.set(ty.band).convertSRGBToLinear();
      U.uWear.value = ty.wear;
      U.tSide.value = G.sideTex(ty.word, this.o.tyre.size);
      if (a !== U) for (const k of ["uSpin", "uRot", "uLoad", "uWetT"]) U[k].value = a[k].value;
      U.uLock.value = 0;
      this.tm = U;
      for (const w of this.wheels) {
        w.w.geometry = S.g;
        w.w.material = S.m;
      }
    }
    /* 第一帧把没用上的花纹也画一次，让显卡先编译好，进站时不会顿一下 */
    warmTyres(on) {
      for (const w of this.wheels) {
        if (on) {
          w.wm = Object.values(this.tyS)
            .filter(S => S.U !== this.tm)
            .map(S => {
              const m = new THREE.Mesh(S.g, S.m);
              m.scale.setScalar(0.2);
              m.frustumCulled = false;
              w.piv.add(m);
              return m;
            });
        } else if (w.wm) {
          w.wm.forEach(m => w.piv.remove(m));
          w.wm = null;
        }
      }
    }
    /* 中柱：0 完整，1 半透明，2 隐藏 */
    halo(m) {
      const p = this.parts.pillar;
      if (!p) return;
      p.visible = m !== 2;
      if (p.userData.sh) p.userData.sh.visible = m === 0;
      const t = p.material,
        gh = m === 1;
      if (!!t.defines.GHOST !== gh) {
        if (gh) t.defines.GHOST = 1;
        else delete t.defines.GHOST;
        t.needsUpdate = true;
      }
      t.transparent = gh;
      t.depthWrite = !gh;
      t.side = gh ? THREE.FrontSide : THREE.DoubleSide;
      t.blending = gh ? THREE.CustomBlending : THREE.NoBlending;
      t.blendSrc = THREE.OneFactor;
      t.blendDst = THREE.OneMinusSrcAlphaFactor;
      t.blendSrcAlpha = THREE.ZeroFactor;
      t.blendDstAlpha = THREE.OneFactor;
      p.renderOrder = gh ? 6 : ORD.pillar;
    }
    /* 画仪表。两代屏幕各有版式；所有数字都来自比赛状态 */
    drawDash(R) {
      const g = this.ctx,
        W = this.cv.width,
        H = this.cv.height,
        P = R.P,
        L = R.L,
        k = W / 512,
        F = "'Saira Condensed',WQY,'PingFang SC','Microsoft YaHei',sans-serif",
        t = (s, x, y, z, c, al, w) => {
          g.font = (w || 700) + " " + z * k + "px " + F;
          g.textAlign = al || "center";
          g.fillStyle = c;
          g.fillText(s, x * k, y * k);
        },
        box = (x, y, w, h, c) => {
          g.fillStyle = c;
          g.fillRect(x * k, y * k, w * k, h * k);
        },
        cl = G.clamp;
      g.textBaseline = "middle";
      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);
      const v = Math.round(P.u * 3.6),
        tm = G.fmtTime(R.t),
        red = P.sp.red,
        bk = ((R.t * 4) | 0) & 1,
        soc = this.soc(R),
        flag = R.flag ? R.flag() : null,
        gp = L.id === "gb20" ? R.gapV : L.id === "ad21" ? R.gapH : R.focusGap ? R.focusGap() : null,
        gs = gp == null || !isFinite(gp) || Math.abs(gp) > 99 ? "--.-" : (gp > 0 ? "+" : "−") + Math.abs(gp).toFixed(1);
      if (L.year < 2009) {
        g.fillStyle = "#6f7f5e";
        g.fillRect(0, 0, W, H);
        const c = "#10160e";
        t(P.gear, 256, 132, 210, c);
        t(v, 96, 84, 96, c);
        t("km/h", 96, 150, 34, c, "center", 600);
        t("P" + R.position, 418, 84, 96, c);
        t(Math.round(P.rpm / 100) * 100, 418, 156, 50, c);
        box(24, 206, 464 * cl(P.rpm / red, 0, 1), 26, c);
      } else {
        const wh = "#eef2f0",
          dim = "#8b979c",
          gn = "#3fe08a",
          yl = "#ffd23c",
          rd = "#ff4b3a",
          bl = "#58b4ff",
          pk = "#d77bff",
          gc = P.rpm > red * 0.965 ? rd : L.year === 2016 ? wh : yl,
          line = c => {
            g.strokeStyle = c;
            g.lineWidth = 2 * k;
          },
          cell = (x, y, w, h, lab, val, c, z) => {
            line("#2b343a");
            g.strokeRect(x * k, y * k, w * k, h * k);
            t(lab, x + 8, y + 13, 17, dim, "left", 600);
            t(val, x + w - 8, y + h / 2 + 7, z || 34, c, "right");
          };
        if (L.year === 2016) {
          // 五列格子，挡位居中，上方转速条
          for (let i = 0; i < 24; i++)
            box(10 + i * 20.6, 6, 17, 14, (i + 0.5) / 24 < cl((P.rpm / red) * 1.0, 0, 1) ? (i < 14 ? gn : i < 20 ? rd : bl) : "#14191c");
          line("#5a666c");
          g.strokeRect(192 * k, 30 * k, 128 * k, 150 * k);
          t(P.gear, 256, 110, 168, gc);
          cell(8, 30, 176, 54, "SPEED", v, wh, 46);
          cell(328, 30, 176, 54, "POS", "P" + R.position, wh, 46);
          cell(8, 92, 176, 42, "LAP T", tm, wh, 30);
          cell(328, 92, 176, 42, "GAP", gs, gp != null && Math.abs(gp) < 1.5 ? gn : wh, 32);
          cell(8, 142, 176, 38, "RPM", Math.round(P.rpm / 50) * 50, wh, 28);
          cell(328, 142, 176, 38, "TYRE", "WET", bl, 28);
          box(8, 192, 496, 20, "#12181b");
          box(8, 192, 496 * soc.e, 20, soc.d ? rd : soc.h ? gn : bl);
          t("SOC", 14, 203, 17, "#050708", "left");
          t(Math.round(soc.e * 100), 498, 203, 18, wh, "right");
          t(soc.d ? "DEPLOY" : soc.h ? "HARVEST" : "BALANCED", 256, 203, 17, wh);
        } else if (L.sprint) {
          // 2026：圈数、前后差距、轮胎配方和余量、电量、超车模式和直道模式
          const y = G.COMP[R.pl.ty],
            lf = Math.round(R.pl.life * 100),
            sec = c => {
              const q = c ? Math.abs(R.gapTo(c)) : null;
              return q == null || !isFinite(q) || q > 99 ? "--.-" : q.toFixed(1);
            },
            ga = sec(R.ahead),
            gb = sec(R.behind);
          box(0, 0, 512, 30, "#171c20");
          t("LAP " + R.lap + "/" + R.laps, 12, 16, 23, wh, "left");
          t(G.fmtTime(R.t - R.lapT0), 256, 16, 24, wh);
          t("P" + R.position, 500, 16, 25, yl, "right");
          t(P.gear, 256, 112, 178, gc);
          box(10, 40, 34, 172, "#12181b");
          const e = soc.e;
          box(10, 40 + 172 * (1 - e), 34, 172 * e, soc.d ? pk : soc.h ? gn : bl);
          t(Math.round(e * 100), 27, 200, 22, wh);
          t(v, 118, 70, 60, wh);
          t("km/h", 118, 104, 18, dim, "center", 600);
          if (R.om) {
            box(56, 118, 124, 34, bk || soc.d ? "#7c35b8" : "#3d1f58");
            t("OVERTAKE", 118, 136, 26, wh);
          } else t(soc.d ? "DEPLOY" : soc.h ? "HARVEST" : "ERS", 118, 136, 25, soc.d ? pk : soc.h ? gn : dim);
          if (R.zone) {
            box(56, 162, 124, 30, P.aero > 0.5 ? "#1d7f45" : "#14301f");
            t("STRAIGHT", 118, 178, 24, P.aero > 0.5 ? wh : gn);
          } else t("CORNER", 118, 178, 24, dim, "center", 600);
          t("▲", 350, 56, 20, dim);
          t(ga, 500, 58, 44, ga < 1 ? gn : wh, "right");
          t("▼", 350, 98, 20, dim);
          t(gb, 500, 100, 44, gb < 1 ? rd : wh, "right");
          box(336, 124, 166, 40, "#12181b");
          box(336, 124, 166 * R.pl.life, 40, lf < 22 ? "#6b1d16" : "#26313a");
          box(336, 124, 8, 40, y.col);
          t(y.en, 352, 145, 27, y.col, "left");
          t(lf + "%", 496, 145, 28, lf < 22 ? rd : wh, "right");
          if (R.req) {
            box(336, 170, 166, 32, bk ? "#d8a21f" : "#5b430c");
            t("BOX  " + G.COMP[R.req].en, 419, 187, 25, "#111");
          } else if (R.pit && R.S.mustPit) t(R.stops ? "PIT DONE" : "PIT 0/1", 419, 187, 24, R.stops ? gn : yl, "center", 600);
        } else {
          // 2020 之后：满屏挡位，左电量竖条，右侧差值
          box(0, 0, 512, 30, "#171c20");
          t("RACE", 12, 16, 22, wh, "left");
          t(tm, 256, 16, 24, wh);
          t("P" + R.position, 500, 16, 24, yl, "right");
          t(P.gear, 256, 108, 190, gc);
          box(10, 40, 34, 172, "#12181b");
          const e = soc.e;
          box(10, 40 + 172 * (1 - e), 34, 172 * e, soc.d ? pk : soc.h ? gn : bl);
          t(Math.round(e * 100), 27, 200, 22, wh);
          t(v, 118, 74, 62, wh);
          t("km/h", 118, 110, 20, dim, "center", 600);
          t(soc.d ? "ERS OT" : soc.h ? "ERS CHG" : "ERS", 118, 146, 24, soc.d ? pk : soc.h ? gn : dim);
          t(Math.round(P.rpm / 50) * 50, 118, 184, 28, wh);
          t(gs, 418, 74, 58, gp != null && Math.abs(gp) < 1 ? gn : wh);
          t(L.id === "ad21" ? "DELTA 44" : "DELTA 33", 418, 110, 20, dim, "center", 600);
          if (L.id === "gb20") {
            t("FL " + Math.round(R.tyre * 100) + "%", 418, 150, 32, R.tyre < 0.35 ? rd : yl);
            R.flatOn ? t("PUNCTURE", 418, 184, 24, bk ? rd : "#5b1c17") : t("HARD", 418, 184, 26, wh);
          } else {
            t("LAP 58/58", 418, 150, 28, wh);
            t("SOFT", 418, 184, 26, rd);
          }
        }
        box(8, 222, 244 * P.thr, 26, gn);
        box(504 - 244 * P.brk, 222, 244 * P.brk, 26, rd);
        line("#2b343a");
        g.strokeRect(8 * k, 222 * k, 244 * k, 26 * k);
        g.strokeRect(260 * k, 222 * k, 244 * k, 26 * k);
        if (R.limiter && bk) {
          box(0, 0, 512, 256, "#1f5fd0");
          t("PIT LIMITER", 256, 88, 64, "#fff");
          t(v, 256, 180, 110, "#fff");
        } else if (flag) {
          const f = {
            yellow: ["#ffd21f", "#111", "YELLOW FLAG"],
            blue: ["#1f6be0", "#fff", "BLUE FLAG"],
            green: ["#19b04a", "#fff", "TRACK CLEAR"],
          }[flag];
          if (flag !== "yellow" || bk) {
            box(0, 0, 512, 32, f[0]);
            t(f[2], 256, 17, 27, f[1]);
          }
        }
      }
      this.dt.image.data.set(g.getImageData(0, 0, W, H).data);
      this.dt.needsUpdate = true;
      this.leds(R, flag);
    }
    /* 换挡灯：按该挡位的转速逐颗点亮，到换挡点整排闪；两侧小灯显示旗语与电量 */
    leds(R, flag) {
      const P = R.P,
        L = R.L,
        f = G.clamp((P.rpm / P.sp.red - 0.8) / 0.175, 0, 1),
        n = this.nshift,
        a = this.lc.array,
        old = L.year < 2009,
        fl = P.rpm > P.sp.red * 0.972,
        blink = ((R.t * 14) | 0) & 1,
        K = this.o.ledK,
        GR = [0.05, 1, 0.2],
        RD = [1, 0.05, 0.025],
        BL = [0.1, 0.18, 1],
        PU = [0.8, 0.1, 1],
        YE = [1, 0.62, 0.02],
        set = (i, c) => {
          for (let q = 0; q < 4; q++) for (let e = 0; e < 3; e++) a[(i * 4 + q) * 3 + e] = c ? c[e] * K : 0;
        };
      for (let i = 0; i < n; i++) {
        const z = i / n,
          on = fl ? blink : (i + 0.5) / n < f,
          c = old ? (z < 0.4 ? GR : z < 0.8 ? RD : BL) : z < 0.33 ? GR : z < 0.66 ? RD : BL;
        set(i, on ? (fl && !old ? BL : c) : null);
      }
      const s = this.soc(R);
      for (let i = n; i < this.nled; i++) {
        const j = (i - n) % 3;
        set(
          i,
          flag === "yellow"
            ? ((R.t * 5) | 0) & 1
              ? YE
              : null
            : flag === "blue"
              ? BL
              : flag === "green"
                ? GR
                : s.d
                  ? j <= 3 * s.e
                    ? PU
                    : null
                  : R.battery < 0.15 && L.ers
                    ? blink
                      ? RD
                      : null
                    : null,
        );
      }
      this.lc.needsUpdate = true;
      if (this.o.night) {
        const a = this.lc.array,
          k = 0.000045;
        let x = 0,
          y = 0,
          z = 0;
        for (let i = 0; i < a.length; i += 12) {
          x += a[i];
          y += a[i + 1];
          z += a[i + 2];
        }
        this.U.uGlC.value.setRGB(0.0013 + x * k, 0.0015 + y * k, 0.0016 + z * k);
      }
    }
    /* 电量。有加速玩法的关卡直接用比赛里的电量；其余关卡由当前油门、刹车和车速推算回收与释放（只供显示） */
    soc(R) {
      const P = R.P;
      if (R.L.ers) return { e: R.battery, d: !!P.boost, h: !P.boost && P.brk > 0.3 && P.u > 15 };
      const s = (this._soc = this._soc || { e: 0.62, t: 0, d: false, h: false });
      if (R.t < s.t) {
        s.e = 0.62;
        s.t = R.t;
      }
      const dt = Math.min(0.5, R.t - s.t);
      if (dt > 0) {
        s.t = R.t;
        const h = P.brk > 0.1 && P.u > 15 ? 0.03 * P.brk : P.thr < 0.1 && P.u > 20 ? 0.012 : 0,
          d = P.thr > 0.85 && P.u > 22 && P.u < 78 && s.e > 0.1 ? 0.016 : 0;
        s.e = G.clamp(s.e + (h - d) * dt, 0, 1);
        s.d = d > 0;
        s.h = h > 0;
      }
      return s;
    }
    /* 接触阴影的深度图：只画会动的方向盘、手和拨片，从上方略偏前往下看 */
    skyCam(o) {
      const n = o.sks || 512,
        t = (this.krt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
      t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
      this.U.tSk.value = t.depthTexture;
      const c = (this.kcam = new THREE.OrthographicCamera(-0.42, 0.42, 0.42, -0.42, 0.1, 3.1)),
        sw = this.C;
      c.position.set(sw.x, sw.y + 1.6, sw.z + 0.3 - 0.25);
      c.up.set(0, 0, -1);
      c.lookAt(sw.x, sw.y, sw.z + 0.3);
      c.updateMatrixWorld();
      c.updateProjectionMatrix();
      this.U.uSkM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      this.ksc = new THREE.Scene();
      for (const k of ["wheel", "handL", "handR"]) {
        const p = this.parts[k],
          D = Object.assign({}, p.material.defines);
        const m = new THREE.Mesh(
          p.geometry,
          new THREE.ShaderMaterial({
            vertexShader: VS,
            fragmentShader: "void main(){gl_FragColor=vec4(1.);}",
            uniforms: p.material.uniforms,
            defines: D,
            side: THREE.DoubleSide,
          }),
        );
        m.frustumCulled = false;
        this.ksc.add(m);
      }
      this.kn = 0;
    }
    contact(r) {
      if (this.kn++ % (this.o.hi ? 2 : 3)) return;
      r.setRenderTarget(this.krt);
      r.clear();
      r.render(this.ksc, this.kcam);
      r.setRenderTarget(null);
    }
    /* 环境：u.k 环境亮度，sun 座舱坐标系里的太阳方向 */
    shadow(r, dir) {
      if (!this.srt) return;
      const c = this.scam;
      c.position.copy(dir).multiplyScalar(3);
      c.position.add(this.sft);
      c.up.set(0, 0, -1);
      c.lookAt(this.sft);
      c.updateMatrixWorld();
      c.updateProjectionMatrix();
      this.U.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      r.setRenderTarget(this.srt);
      r.clear();
      r.render(this.ssc, c);
      r.setRenderTarget(null);
    }
    /* 每帧：方向盘角、悬挂、手指、振动 */
    pose(o) {
      const U = this.U;
      if (this.parts.flap) this.parts.flap.material.uniforms.uFlap.value = (o.flap || 0) * 0.3;
      U.uTh.value = o.th;
      this.spin.rotation.z = o.th;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1,
          W = this.wheels[i],
          K = this.link;
        K.solve(i ? o.hr : o.hl, o.st * s);
        K.write(U.uBn.value, i ? 0 : 6, s);
        const m = U.uBn.value[(i ? 0 : 6) + 3],
          e = m.elements,
          w = K.W,
          x = w[0] * s;
        W.piv.position.set(
          e[0] * x + e[4] * w[1] + e[8] * w[2] + e[12],
          e[1] * x + e[5] * w[1] + e[9] * w[2] + e[13],
          e[2] * x + e[6] * w[1] + e[10] * w[2] + e[14],
        );
        W.piv.quaternion.setFromRotationMatrix(m);
        if (W.sh) {
          W.sh.position.copy(W.piv.position);
          W.sh.quaternion.copy(W.piv.quaternion);
        }
      }
      if (o.vibR) U.uVibR.value.copy(o.vibR);
      U.uDirt.value = o.dirt;
      U.uTime.value = o.t;
      U.uVib.value.copy(o.vib);
      const p = this.parts;
      if (p.padL) {
        p.padL.material.uniforms.uPad.value = o.pl;
        p.padR.material.uniforms.uPad.value = o.pr;
      }
      p.handL.material.uniforms.uK1.value = o.pl;
      p.handR.material.uniforms.uK1.value = o.pr;
      p.handL.material.uniforms.uK2.value = o.tl * 1.6;
      p.handR.material.uniforms.uK2.value = o.tr * 1.6;
      const l = p.handL.material.uniforms,
        r = p.handR.material.uniforms;
      l.uLag.value = r.uLag.value = o.lag || 0;
      if (o.jl) {
        l.uJit.value.copy(o.jl);
        r.uJit.value.copy(o.jr);
      }
    }
    dispose() {
      if (this.shT) this.shT.dispose();
      for (const k in this.tyS) {
        this.tyS[k].g.dispose();
        this.tyS[k].m.dispose();
      }
      this.g.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      this.ssc.traverse(o => {
        if (o.material) o.material.dispose();
      });
      if (this.srt) {
        this.srt.depthTexture.dispose();
        this.srt.dispose();
      }
      this.krt.depthTexture.dispose();
      this.krt.dispose();
      this.ksc.traverse(o => {
        if (o.material) o.material.dispose();
      });
      this.dt.dispose();
      this.tM.dispose();
      this.det.dispose();
    }
  }
  G.Cockpit = Cockpit;
})();
