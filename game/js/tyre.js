/* 轮胎与轮毂。断面按 13 英寸轮辋（直径 330 mm）和高胎壁来做；2026 年的车用 18 英寸轮辋（直径 457 mm）和矮胎壁，由半径自动区分。
   kind: slick 光头胎 | dry08 2008 年四槽干胎 | inter 半雨胎 | wet 全雨胎。
   全雨胎的主排水沟是真实几何（人字形横沟延伸到胎肩，两条纵沟），细沟和刀槽在着色器里算。 */
"use strict";
(() => {
  const SHEAR = s => 1.15 * Math.pow(Math.abs(s), .9);          // 人字沟的斜度：s 为横向 -1..1，单位：花纹节距
  const R18 = r => r > .345;   // 18 英寸轮胎外径更大（前 705、后 710 毫米）
  G.PITCH = { wet: 28, inter: 46, dry08: 40, slick: 40 };
  /* w 宽 r 半径（米）；uv.x = 横向位置 -1..1，uv.y = 圆周角（弧度，含斜切） */
  G.tyreGeo2 = (w, r, kind, seg) => {
    const h = w / 2, P = [], add = (R, x, k, s) => P.push([R, x * h, k, s]), full = kind === "wet" && seg >= 100, N = G.PITCH[kind], sh = (s, m) => { // s 侧
      const L = [...(R18(r) ? [[.2325, .72, 2], [.239, .81, 1], [.248, .885, 1], [.260, .950, 1], [.273, .985, 1], [.285, 1, 1]] : [[.178, .70, 2], [.185, .80, 1], [.196, .875, 1], [.214, .945, 1], [.236, .985, 1], [.258, 1, 1]]), [r - .056, .992, 1], [r - .040, .968, 1], [r - .027, .928, 1], [r - .016, .872, .7], [r - .0085, .815, .3], [r - .0040, .755, 0], [r - .0016, .67, 0]]; return m ? L.reverse() : L; };
    for (const q of sh(-1)) add(q[0], -q[1], q[2]);
    const cg = kind === "dry08" ? [-.42, -.14, .14, .42] : kind === "wet" ? [-.17, .17] : [], gw = kind === "wet" ? .034 : .030, gd = kind === "wet" ? .0062 : .0030;
    if (cg.length) { let last = -.67; for (const q of cg) { if (q - last > .3) add(r - .0004, (q + last) / 2, 0); add(r - .0004, q - gw - .012, 0); add(r - gd, q - gw * .8, 3); add(r - gd, q + gw * .8, 3); add(r - .0004, q + gw + .012, 0); last = q; } add(r - .0004, .43, 0); } else for (const q of [-.5, -.3, -.1, .1, .3, .5]) add(r - .0004 * Math.abs(q), q, 0);
    for (const q of sh(1, 1)) add(q[0], q[1], q[2]);
    const m = P.length, per = full ? 6 : 0, n = full ? N * per : seg || 96, p = [], u = [], k = [], av = [], ix = [], prof = [0, 0, 0, 1, 1, 0];
    for (let j = 0; j <= n; j++) for (let i = 0; i < m; i++) { let [R, x, kk] = P[i]; const s = x / h, R0 = R; let zz = 0; let a = j / n * Math.PI * 2; if (full) { const z = G.smooth(.10, .24, Math.abs(s)) * G.smooth(r - .034, r - .018, R); zz = z; const f = [0, .02, -.18, .02, -.02, -.02][j % per]; a += (-SHEAR(G.clamp(s, -.93, .93)) + f * (z > .5 ? 1 : 0)) / N * Math.PI * 2; if (prof[j % per] && z > 0 && kk < 2) { R -= .0068 * z * (kk === 3 ? .3 : 1); if (z > .5) kk = Math.max(kk, 2.6 + .4 * z); } } p.push(x, Math.cos(a) * R, Math.sin(a) * R); av.push(R0 - .0022 * zz, zz * .36); u.push(s, a); k.push(kk); if (j < n && i < m - 1) { const q = j * m + i; ix.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setAttribute("kind", new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix); g.computeVertexNormals(); g.setAttribute("av", new THREE.Float32BufferAttribute(av, 2));
    { const sn = new Float32Array(p.length / 3 * 2); for (let i = 0; i < m; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(m - 1, i + 1)], dx = b[1] - a[1], dr = b[0] - a[0], l = Math.hypot(dx, dr) || 1; for (let j = 0; j <= n; j++) { sn[(j * m + i) * 2] = -dr / l; sn[(j * m + i) * 2 + 1] = dx / l; } } g.setAttribute("sn", new THREE.BufferAttribute(sn, 2)); }
    { const q = g.attributes.normal, e = n * m; for (let i = 0; i < m; i++) { const x = q.getX(i) + q.getX(e + i), y = q.getY(i) + q.getY(e + i), z = q.getZ(i) + q.getZ(e + i), l = Math.hypot(x, y, z) || 1; q.setXYZ(i, x / l, y / l, z / l); q.setXYZ(e + i, x / l, y / l, z / l); } } return g;
  };
  /* 胎侧印刷：R = 配方色，G = 凸字。只有通用规格与配方词，没有厂牌 */
  const side = {}; G.sideTex = (word, size) => { const key = word + size; if (side[key]) return side[key]; const W = 2048, H = 128, c = G.canvas(W, H), g = c.getContext("2d", { willReadFrequently: true }), o = new Uint8Array(W * H * 4), F = "'Saira Condensed','Arial Narrow',Arial,sans-serif"; const lay = (ch, fn) => { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = "#fff"; g.textBaseline = "middle"; g.textAlign = "center"; fn(); const d = g.getImageData(0, 0, W, H).data; for (let i = 0; i < W * H; i++) { o[i * 4 + ch] = d[i * 4]; o[i * 4 + 3] = 255; } };
    // 横向一周，纵向从轮辋（下）到胎肩（上）；y 越小越靠外
    lay(0, () => { for (let k = 0; k < 2; k++) { const x = k * 1024; g.fillRect(x + 150, 44, 724, 9); g.fillRect(x + 150, 59, 724, 3); g.font = "800 50px " + F; g.fillText(word, x + 1024, 52); if (!k) g.fillText(word, 0, 52); } }); lay(1, () => { g.font = "600 24px " + F; for (let k = 0; k < 4; k++) g.fillText(["FRONT", size, "RACING ONLY", "TUBELESS " + size][k], 256 + k * 512, 96); g.fillRect(0, 14, W, 2); g.fillRect(0, 112, W, 2); g.fillRect(0, 118, W, 2); });
    const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return side[key] = t; };
  /* o: band 颜色, word 配方词, size 规格, kind, r 半径, wet 路面湿, mask 运动模糊遮罩, ao 内侧遮蔽, def 接地变形 */
  G.tyreMat = (T, o) => {
    const kd = o.kind || "slick", r = o.r || .33, U = o.U = Object.assign(o.U || {}, { uSpin: { value: 0 }, uRot: { value: 0 }, uLoad: { value: .5 }, uWetT: { value: o.wet || 0 }, uWear: { value: o.wear == null ? .5 : o.wear }, uLock: { value: 0 }, uBand: { value: new THREE.Color(o.band || 0x999999).convertSRGBToLinear() }, uMask: { value: o.mask }, tAN: { value: T.aspN }, tMac: { value: T.macro }, tSide: { value: G.sideTex(o.word || "SOFT", o.size || "305/670-13") }, uAO: { value: o.ao || 0 } }); const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, envMapIntensity: o.env || 1 });
    return G.patch(m, s => {
      Object.assign(s.uniforms, U); const RI = R18(r) ? ".240" : ".185", D = `#define R0 ${r.toFixed(4)}\n#define NP ${G.PITCH[kd].toFixed(1)}\n${kd === "wet" ? "#define WETT\n" : kd === "inter" ? "#define INTT\n" : ""}${o.full ? "#define FULLG\n" : ""}${o.def ? "#define DEFORM\n" : ""}`;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + D + "attribute float kind;attribute vec2 av,sn;uniform float uRot,uLoad,uSpin;varying float vK,vB,vHy,vNy;varying vec2 vT;varying vec3 vO;").replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
#ifdef FULLG
{vec2 rd=position.yz/max(length(position.yz),.001);objectNormal=normalize(mix(objectNormal,vec3(sn.x,rd*sn.y),uSpin));}
#endif`).replace("#include <begin_vertex>", `#include <begin_vertex>
vK=kind;vT=uv;vO=position;vB=smoothstep(2.,2.7,kind);
#ifdef FULLG
if(av.y>.001){transformed.yz*=mix(1.,av.x/max(length(position.yz),.001),uSpin);vB=mix(vB,av.y,uSpin);vK=mix(vK,0.,uSpin*step(2.,vK));vO=transformed;}
#endif
#ifdef DEFORM
{float c=cos(uRot),q=sin(uRot);vec3 d=vec3(0.,-c,q);float hh=dot(position,d);float lim=R0-.004-.010*uLoad;transformed-=d*max(hh-lim,0.);float b=smoothstep(R0*.45,R0*.80,hh)*(1.-smoothstep(R0*.88,R0,hh));transformed.x*=1.+.030*uLoad*b;}
#endif
vHy=(mat3(modelMatrix)*transformed).y/R0+1.;vNy=normalize(mat3(modelMatrix)*objectNormal).y;`).replace("#include <uv_pars_vertex>", "");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + D + G.GLSL + `varying float vK,vB,vHy,vNy;varying vec2 vT;varying vec3 vO;uniform float uSpin,uWetT,uMask,uAO,uWear,uLock;uniform vec3 uBand;uniform sampler2D tAN,tMac,tSide;
float shr(float s){return 1.15*pow(max(abs(s),.001),.9);}
float gv(float x,float w,float aa){float d=abs(fract(x)-.5);return 1.-smoothstep(w-aa,w+aa,d);}
/* 细沟深度：p.x 横向，p.y 圆周（以节距为单位） */
float sipe(vec2 p,float aa){float s=abs(p.x),o=0.;
#ifdef WETT
float c=p.y+shr(p.x);
#ifndef FULLG
o=max(o,gv(c-.08,.16,aa)*sst(.13,.22,s));o=max(o,gv(p.x*.5+.5-.085+.5,.018,.006)+gv(p.x*.5+.5+.085+.5,.018,.006));
#endif
o=max(o,gv(c+.5-.10,.045,aa)*sst(.24,.30,s)*sst(.97,.90,s));o=max(o,.8*gv(c*2.+.3,.035,aa*2.)*sst(.50,.55,s)*sst(.80,.75,s));o=max(o,.7*gv(p.y+.5+shr(p.x)*.6,.06,aa)*sst(.12,.09,s));
#endif
#ifdef INTT
float c=p.y+1.9*s;o=max(o,gv(c,.11,aa)*sst(.10,.16,s)*sst(.98,.90,s));o=max(o,gv(c*1.+.5,.075,aa)*sst(.40,.46,s)*sst(.98,.92,s));o=max(o,gv(p.y*.5+1.4*s,.05,aa*.5)*sst(.36,.30,s));
#endif
return o;}`)
        .replace("#include <color_fragment>", `vec2 tq=vec2(vT.x*.17,vT.y*R0);vec3 an=texture2D(tAN,tq*4.).rgb,an2=texture2D(tAN,vec2(tq.x*12.,tq.y*1.6)).rgb;vec3 mc=texture2D(tMac,vec2(tq.x*2.2,tq.y*.9*(1.-uSpin))).rgb,mf=texture2D(tMac,tq*7.).rgb;float R=length(vO.yz);float bott=vB;float tread=max(sst(.75,.15,vK),sst(.01,.1,bott));float gr=mix(an.b*.65+an2.b*.35,.5,uSpin*.85);
vec2 tp=vec2(vT.x,vT.y/6.28318*NP);float aa=clamp(fwidth(tp.y)*.9,.004,.5)+uSpin*.5;float gs=0.;vec2 gn=vec2(0.);
#if defined(WETT)||defined(INTT)
{float on=(1.-bott)*sst(R0-.040,R0-.024,R);gs=sipe(tp,aa)*on;float e=.03;gn=vec2(sipe(tp+vec2(.012,0.),aa)*on-gs,sipe(tp+vec2(0.,e),aa)*on-gs)*(1.-uSpin);}
#endif
float dp=max(gs,bott);
vec3 col=mix(vec3(.0125),vec3(.027,.0265,.026)*(.55+.75*gr+.35*(mc.g-.5)),tread);col*=1.-.80*dp;
/* 磨损：肩部发亮带、颗粒、粘上的橡胶屑 */
float ws=uWear*tread*(1.-dp);col=mix(col,vec3(.040,.039,.038)*(.6+.8*mf.g),ws*.45*sst(.35,.7,mc.r));float mar=ws*sst(.60,.66,mf.r)*sst(.52,.80,abs(vT.x))*(1.-uSpin)*(1.-uWetT);col=mix(col,vec3(.010),mar*.8);col=mix(col,vec3(.055,.052,.049),uLock*tread*.6);
/* 胎侧 */
float sv=(R-${RI})/(R0-.030-${RI});float sm=step(.6,vK)*step(vK,1.5)*step(0.,sv)*step(sv,1.);vec2 su=vec2(vT.y/6.28318*(vO.x>0.?-1.:1.)*(vMi<0.?-1.:1.),1.-sv);vec2 si=texture2D(tSide,su).rg;if(uSpin>.02){vec2 q=vec2(0.);for(int i=0;i<4;i++)q+=textureLod(tSide,su+vec2(float(i)*.137,0.),3.).rg;si=mix(si,q*.25,uSpin);}si*=sm;
col=mix(col,vec3(.034),si.g*.7);float dust=sst(.35,.8,mc.r)*.5;float onb=si.r*(1.-.35*dust);col=mix(col,vec3(.060,.055,.048),dust*(1.-tread)*.55);col=mix(col,uBand*.62*(.85+.3*mf.b),onb);
float wt=uWetT;col*=1.-.42*wt*(1.-.6*onb);diffuseColor.rgb=col;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(mix(.58,.93-.12*uWear,tread),mix(.16,.26+.16*mf.g,tread),wt);roughnessFactor=mix(roughnessFactor,wt>.5?.08:.95,dp*.7);roughnessFactor+=.10*(mc.b-.5);roughnessFactor=mix(roughnessFactor,.5,onb*.5);")
        .replace("#include <normal_fragment_maps>", `{float ca=cos(vT.y),sa=sin(vT.y);vec3 tc=vec3(0.,-sa,ca);vec3 g=vec3(1.,0.,0.)*(-gn.x*1.1)+tc*(-gn.y*1.1);g+=(vec3(1.,0.,0.)*(an.x-.5)+tc*(an.y-.5))*(1.-uSpin*.9)*tread*.75*(1.-.5*wt);g+=tc*0.;vec3 gv3=normalMatrixW*g;normal=normalize(normal+gv3);}`)
        .replace("#include <aomap_fragment>", "{float k=(1.-uAO*sst(.10,-.16,vO.x))*(1.-.65*dp)*(1.-.86*sst(.85,.0,vHy)*pow(clamp(.5-.5*vNy,0.,1.),.7));/* 接地附近看到的是轮胎自己挡黑的路面 */reflectedLight.indirectDiffuse*=k;reflectedLight.indirectSpecular*=k;reflectedLight.directDiffuse*=1.-.45*dp;}")
        .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.a=uMask;")
        .replace("normalMatrixW", "vNM"); s.vertexShader = s.vertexShader.replace("varying vec3 vO;", "varying vec3 vO;varying mat3 vNM;varying float vMi;").replace("vK=kind;", "vNM=normalMatrix;vMi=determinant(mat3(modelMatrix));vK=kind;"); s.fragmentShader = s.fragmentShader.replace("varying vec3 vO;", "varying vec3 vO;varying mat3 vNM;varying float vMi;");
    }, "tyre4" + kd + r + (o.def ? "d" : "") + (o.full ? "f" : ""));
  };
  /* 轮毂：外侧在 -x；r 给轮胎半径，18 英寸时把辐条和轮辋往外放大。kd 顶点属性：0 轮毂 1 中心螺母 2 深色内腔 3 盘面 */
  G.rimGeo2 = (w, r) => {
    const h = w / 2, P = [], N = [], K = [], I = [], add = (g, k, m) => { if (m) g.applyMatrix4(m); const b = P.length / 3, p = g.attributes.position.array, n = g.attributes.normal.array; for (const v of p) P.push(v); for (const v of n) N.push(v); for (let i = 0; i < p.length / 3; i++) K.push(k); if (g.index) for (const i of g.index.array) I.push(b + i); else for (let i = 0; i < p.length / 3; i++) I.push(b + i); g.dispose(); }, lathe = (L, k, n) => { const g = new THREE.LatheGeometry(L.map(q => new THREE.Vector2(q[0], q[1])), n || 56); g.rotateZ(Math.PI / 2); add(g, k); };
    // 车削件：y 轴转成 -x 方向，数值越大越靠外
    lathe([[.183, h * .72], [.186, h * .75], [.182, h * .775], [.170, h * .76], [.166, h * .70], [.162, h * .40], [.158, -h * .30], [.166, -h * .68], [.184, -h * .73], [.186, -h * .75], [.183, -h * .77]], 0);
    lathe([[.157, h * .28], [.100, h * .22], [.060, h * .20]], 2, 40); for (let i = 0; i < 10; i++) for (const o of [-.085, .085]) { const g = new THREE.BoxGeometry(.026, .118, .013, 1, 3, 1), q = g.attributes.position; for (let j = 0; j < q.count; j++) { const t = (q.getY(j) + .059) / .118; q.setX(j, q.getX(j) * (1.25 - .45 * t) + -h * (.50 + .17 * t * t)); q.setZ(j, q.getZ(j) * (1.15 - .25 * t) + o * .32 * t); } g.translate(0, .107, 0); g.computeVertexNormals(); g.rotateX(i / 10 * Math.PI * 2 + o); add(g, 0); }
    lathe([[.060, h * .30], [.062, h * .52], [.054, h * .60], [.047, h * .61]], 0, 40); lathe([[.047, h * .58], [.047, h * .74], [.043, h * .80], [.030, h * .82], [.027, h * .78], [.027, h * .55]], 1, 12);
    if (R18(r)) for (let i = 0; i < P.length; i += 3) { const q = Math.hypot(P[i + 1], P[i + 2]); if (q > .062) { const k = (.062 + (q - .062) * 1.405) / q; P[i + 1] *= k; P[i + 2] *= k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("kd", new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
  };
  G.rimMat = (mask, nut) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .4, metalness: .85, side: THREE.DoubleSide }), c = new THREE.Color(nut || 0xa03024).convertSRGBToLinear(); return G.patch(m, s => { s.uniforms.uNut = { value: c }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float kd;varying float vD;varying vec3 vO;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvD=kd;vO=position;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uNut;varying float vD;varying vec3 vO;").replace("#include <color_fragment>", "float nutK=step(.5,vD)*step(vD,1.5),hol=step(1.5,vD);diffuseColor.rgb=mix(mix(vec3(.034,.035,.038),uNut,nutK),vec3(.006),hol);").replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.42,.30,nutK)+.4*hol;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=.75*(1.-hol);").replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.a=" + mask.toFixed(3) + ";"); }, "rim2" + mask); };
})();
