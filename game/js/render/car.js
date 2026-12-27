/* 对手车。几何来自离线建模（位置、法线、材质编号、环境光遮蔽），颜色在这里按车手上色。 */
"use strict";
(() => {
  G.carGeo = j => {
    const p = G.b64(j.pos, Uint16Array),
      n = j.n,
      a = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) a[i] = j.lo[i % 3] + ((j.hi[i % 3] - j.lo[i % 3]) * p[i]) / 65535;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    const q = G.b64(j.nrm, Int8Array),
      nn = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) nn[i] = q[i] / 127;
    g.setAttribute("normal", new THREE.BufferAttribute(nn, 3));
    const id = G.b64(j.id, Uint8Array),
      ao = G.b64(j.ao, Uint8Array),
      k = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      k[i * 2] = id[i];
      k[i * 2 + 1] = ao[i] / 255;
    }
    g.setAttribute("ik", new THREE.BufferAttribute(k, 2));
    g.setIndex(new THREE.BufferAttribute(G.b64(j.idx, Uint32Array), 1));
    return g;
  };
  /* 顶点聚类减面：远处的车用 */
  G.lodGeo = (g, c) => {
    const p = g.attributes.position.array,
      q = g.attributes.normal.array,
      k = g.attributes.ik.array,
      ix = g.index.array,
      n = p.length / 3,
      M = new Map(),
      R = new Uint32Array(n),
      P = [],
      N = [],
      K = [],
      C = [];
    for (let i = 0; i < n; i++) {
      const nx = q[i * 3],
        ny = q[i * 3 + 1],
        nz = q[i * 3 + 2],
        ax = Math.abs(nx),
        ay = Math.abs(ny),
        az = Math.abs(nz),
        f = ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5,
        key =
          ((Math.round(p[i * 3] / c) + 200) * 1024 + Math.round(p[i * 3 + 1] / c) + 40) * 1024 +
          (Math.round(p[i * 3 + 2] / c) + 300) +
          "," +
          f +
          k[i * 2];
      let j = M.get(key);
      if (j === undefined) {
        j = C.length;
        M.set(key, j);
        C.push(0);
        P.push(0, 0, 0);
        N.push(0, 0, 0);
        K.push(k[i * 2], 0);
      }
      C[j]++;
      for (let e = 0; e < 3; e++) {
        P[j * 3 + e] += p[i * 3 + e];
        N[j * 3 + e] += q[i * 3 + e];
      }
      K[j * 2 + 1] += k[i * 2 + 1];
      R[i] = j;
    }
    for (let j = 0; j < C.length; j++) {
      for (let e = 0; e < 3; e++) P[j * 3 + e] /= C[j];
      const l = Math.hypot(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]) || 1;
      for (let e = 0; e < 3; e++) N[j * 3 + e] /= l;
      K[j * 2 + 1] /= C[j];
    }
    const I = [];
    for (let i = 0; i < ix.length; i += 3) {
      const a = R[ix[i]],
        b = R[ix[i + 1]],
        d = R[ix[i + 2]];
      if (a !== b && b !== d && a !== d) I.push(a, b, d);
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    o.setAttribute("ik", new THREE.Float32BufferAttribute(K, 2));
    o.setIndex(I);
    return o;
  };
  /* 远处的车：减面车身加四个圆柱车轮，合成一个网格，一次画完。车多的比赛用 */
  G.farCar = (g, dm) => {
    const P = Array.from(g.attributes.position.array),
      N = Array.from(g.attributes.normal.array),
      K = Array.from(g.attributes.ik.array),
      I = Array.from(g.index.array),
      n = 14;
    for (const [x, z, r, w] of [
      [dm.fx, -1.72, dm.fr, dm.fw],
      [dm.rx, dm.rz || 1.62, dm.rr, dm.rw],
    ])
      for (const s of [-1, 1]) {
        const c = new THREE.CylinderGeometry(r, r, w, n);
        c.rotateZ(Math.PI / 2);
        c.translate(s * x, r, z);
        const b = P.length / 3;
        P.push(...c.attributes.position.array);
        N.push(...c.attributes.normal.array);
        for (let i = 0; i < c.attributes.position.count; i++) K.push(3, 0.8);
        for (const i of c.index.array) I.push(b + i);
        c.dispose();
      }
    const o = new THREE.BufferGeometry();
    o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    o.setAttribute("ik", new THREE.Float32BufferAttribute(K, 2));
    o.setIndex(I);
    return o;
  };
  const lin = h => new THREE.Color(h).convertSRGBToLinear();
  /* 真实赛车漆没有纯色高饱和：压低饱和度，加金属颗粒与灰尘 */
  const mute = (h, k) => {
    const c = lin(h),
      l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    c.r = G.lerp(l, c.r, k);
    c.g = G.lerp(l, c.g, k);
    c.b = G.lerp(l, c.b, k);
    return c.multiplyScalar(0.92);
  };
  /* 号码贴图：普通粗体数字 */
  const nums = {};
  G.numTex = s => {
    if (nums[s]) return nums[s];
    const c = G.canvas(256, 160),
      g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#000";
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "italic 800 158px 'Saira Condensed',Arial,sans-serif";
    g.fillText(s, 126, 88);
    return (nums[s] = G.canvasTex(c, { aniso: 4, srgb: false }));
  };
  /* 2026 年：前翼襟翼（材质 6）和尾翼上两片（材质 7）在直道上放平。转轴位置和 tools/cockpit/car26.py 一致 */
  const MOVE =
    "\nif(ik.x>5.5){vec2 h=ik.x>6.5?vec2(.905,2.300):vec2(.150,-2.640);float a=uFlap*(ik.x>6.5?.50:.30),c=cos(a),s=sin(a);vec2 q=transformed.yz-h;transformed.yz=h+vec2(q.x*c-q.y*s,q.x*s+q.y*c);}";
  /* 车身有多脏：刚发车是干净的，跑得越久越脏，湿地上再多一层水膜带起的泥 */
  G.dirtAt = (L, wet, prog) => (L.sprint ? 0.07 + 0.22 * prog + 0.28 * wet : wet ? 0.5 : 0.26);
  class Rival {
    constructor(W, A, T, d, era, o) {
      const g = (this.g = new THREE.Group()),
        dm = o.dim,
        wet = W.wet;
      this.o = o;
      this.T = T;
      this.gi = 0;
      const U = (this.U = {
        cA: { value: mute(d.c1, 0.95) },
        cB: { value: mute(d.c2, 0.95) },
        cH: { value: mute(d.helmet, 0.92) },
        tMac: { value: T.macro },
        tAN: { value: T.aspN },
        tNum: { value: G.numTex(d.num || "") },
        uSch: { value: d.sch || 0 },
        uGl: { value: d.gloss == null ? 1 : d.gloss },
        uWetC: { value: wet },
        uBrk: { value: 0 },
        uFlap: { value: 0 },
        uDirt: { value: G.dirtAt(W.level, wet, 0) },
        uVel: { value: 0.25 },
      });
      const mov = era >= 2026,
        m = (this.m = G.patch(
          new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }),
          s => {
            Object.assign(s.uniforms, U);
            s.vertexShader = s.vertexShader
              .replace(
                "#include <common>",
                "#include <common>\nattribute vec2 ik;varying vec2 vI;varying vec3 vO;varying vec3 vN0;" +
                  (mov ? "uniform float uFlap;" : ""),
              )
              .replace("#include <begin_vertex>", "#include <begin_vertex>\nvI=ik;vO=position;vN0=normal;" + (mov ? MOVE : ""));
            s.fragmentShader = s.fragmentShader
              .replace(
                "#include <common>",
                "#include <common>\n" +
                  G.GLSL +
                  "uniform vec3 cA,cB,cH;uniform sampler2D tMac,tAN,tNum;uniform float uSch,uGl,uWetC,uDirt,uVel;varying vec2 vI;varying vec3 vO,vN0;float gId,gAo;vec3 tri(sampler2D t,vec3 p,vec3 n){vec3 w=abs(n);w/=w.x+w.y+w.z;return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}",
              )
              .replace(
                "#include <color_fragment>",
                `gId=floor(vI.x+.5);${mov ? "gId=gId>6.5?0.:gId>5.5?2.:gId;" : ""}gAo=vI.y;vec3 m1=tri(tMac,vO*.55,vN0),m2=tri(tMac,vO*2.6+.4,vN0);vec3 col;float paint=step(gId,1.5)+step(4.5,gId);
if(gId<.5)col=cA;else if(gId<1.5)col=cB;else if(gId<2.5){vec2 w=abs(vN0.y)>.6?vO.xz:abs(vN0.x)>.6?vO.zy:vO.xy;w*=220.;float tw=step(.5,fract((floor(w.x)+floor(w.y))*.25));float f=sst(3.,.6,length(vViewPosition)*.12);col=mix(vec3(.022),mix(vec3(.013),vec3(.040),tw),f);}else if(gId<3.5)col=vec3(.012);else if(gId<4.5)col=vec3(.30,.27,.24);else{col=cH;float s=sst(.012,.006,abs(vO.y-.905));col=mix(col,vec3(.75),s*.8);}
if(uSch>.5&&paint>.5&&gId<1.5){ /* 黑色车身，尾部渐变到银色，细条是青绿色；图案为原创斜纹 */
float fade=sst(.55,1.95,vO.z+.12*sin(vO.y*9.));float hp=(vO.z*.9+vO.y)*62.,hw=fwidth(hp);float hat=mix(sst(.35,.65,abs(fract(hp)-.5)*2.),.5,sst(.25,.7,hw))*.5;float eng=step(.33,vO.z)*step(abs(vO.x),.42)*step(vO.z,2.12);vec3 slv=vec3(.40,.415,.43);
if(gId<.5||abs(vO.x)<.02)col=mix(cA,slv,eng*clamp(fade*fade*.9+hat*sst(.03,.45,fade),0.,1.));if(vO.z>1.85&&abs(vO.x)>.44)col=mix(col,cB,sst(.006,.004,abs(vO.y-.86))+sst(.006,.004,abs(vO.y-.838)));
float yl=vO.y-(.50-.05*vO.z);float ln=0.;for(int i=0;i<3;i++)ln=max(ln,sst(.0055,.0035,abs(yl+float(i)*.022)));ln*=step(.35,abs(vN0.x))*step(-1.7,vO.z)*step(vO.z,1.75);col=mix(col,mix(cB,slv,sst(.7,1.5,vO.z)*.6),ln);
if(vO.z>.30&&vO.z<.40&&vO.y>.745&&abs(vO.x)<.13)col=vec3(.10,.008,.018);}
/* 号码：车鼻上面、引擎盖尾鳍两侧 */
if(paint>.5&&gId<1.5){vec2 u=vec2(-1.);float sg=sign(vO.x);if(vN0.y>.45&&vO.z<-1.55&&vO.z>-1.95&&abs(vO.x)<.10)u=vec2(.5-vO.x/.17,.5-(vO.z+1.74)/.20);else if(abs(vN0.x)>.7&&vO.z>1.02&&vO.z<1.50&&vO.y>.60&&abs(vO.x)<.10)u=vec2(.5+sg*(1.25-vO.z)/.30,.5-(vO.y-.735)/.17);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec2 nk=texture2D(tNum,u).rg;vec3 nc=dot(col,vec3(.33))>.18?vec3(.02):vec3(.72);col=mix(col,nc,nk.r);}}
// 分缝与少量深色线
if(paint>.5){float ln=sst(.006,.002,abs(vO.z-.62))+sst(.006,.002,abs(vO.z+.62));col*=1.-.6*clamp(ln,0.,1.);}
float low=sst(.75,.12,vO.y);float rear=sst(-.3,2.,vO.z);float dirt=clamp((sst(.35,.75,m1.g+.25*low)*.6+low*.45+rear*.25)*uDirt,0.,.85);dirt*=.75+.5*(m2.b-.2);dirt=clamp(dirt,0.,.8);col=mix(col,mix(vec3(.105,.095,.080),vec3(.060,.056,.050),uWetC),dirt);diffuseColor.rgb=col;`,
              )
              .replace(
                "#include <roughnessmap_fragment>",
                "float roughnessFactor=gId<1.5||gId>4.5?.42:gId<2.5?.55:gId<3.5?.72:.40;roughnessFactor=mix(roughnessFactor,.85,dirt*.7);",
              )
              .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gId>3.5&&gId<4.5?.9:0.;")
              .replace(
                "#include <lights_physical_fragment>",
                "#include <lights_physical_fragment>\nfloat cc=gId<1.5||gId>4.5?mix(.35,1.,gId>4.5?1.:uGl):gId<2.5?.22:.05;material.clearcoat=mix(cc,cc*.45,dirt)+uWetC*.25*(1.-cc);if(gId<1.5||gId>4.5){material.specularColor*=.30;material.specularF90=.30;}material.clearcoatRoughness=clamp(mix(.32,.05,gId>4.5?1.:uGl)+.30*dirt+.10*m2.g-uWetC*.03+.26*step(1.5,gId)*step(gId,2.5),.04,1.);",
              )
              .replace(
                "#include <aomap_fragment>",
                "float ak=clamp(gAo*1.25,0.,1.);/* 贴近地面、朝下的面看到的是被车自己挡暗的路面 */ak*=1.-.72*sst(.50,.04,vO.y)*sst(.35,-.75,vN0.y);reflectedLight.indirectDiffuse*=ak;reflectedLight.indirectSpecular*=clamp(ak*1.15,0.,1.);clearcoatSpecular*=clamp(ak*1.4,0.,1.);reflectedLight.directDiffuse*=mix(.55,1.,ak);",
              )
              .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.a=uVel;");
          },
          mov ? "rival26" : "rival2",
        ));
      const b = (this.body = new THREE.Mesh(A[0], m));
      this.geos = A;
      b.castShadow = b.receiveShadow = true;
      b.renderOrder = -4;
      g.add(b);
      if (o.far) {
        const f = (this.far = new THREE.Mesh(o.far, m));
        f.visible = false;
        f.receiveShadow = true;
        f.renderOrder = -4;
        g.add(f);
      }
      // 车轮
      const tg = o.tg,
        tm = (this.tm = {}),
        mat = (this.tmat = G.tyreMat(T, Object.assign({ wet, mask: 0.25, ao: 0, U: tm, r: dm.fr, size: dm.sr }, o.tyre))),
        rim = (this.rim = G.rimMat(0.25, 0x7d8287));
      this.wheels = [];
      for (const [s, z, x, R, geo, rg] of [
        [-1, -1.72, dm.fx, dm.fr, tg.f, o.rg.f],
        [1, -1.72, dm.fx, dm.fr, tg.f, o.rg.f],
        [-1, dm.rz || 1.62, dm.rx, dm.rr, tg.r, o.rg.r],
        [1, dm.rz || 1.62, dm.rx, dm.rr, tg.r, o.rg.r],
      ]) {
        const piv = new THREE.Group(),
          t = new THREE.Mesh(geo, mat),
          r = new THREE.Mesh(rg, rim);
        t.scale.x = r.scale.x = -s;
        t.castShadow = true;
        t.receiveShadow = true;
        t.renderOrder = r.renderOrder = -4;
        piv.position.set(s * x, R, z);
        const sp = new THREE.Group();
        sp.add(t, r);
        piv.add(sp);
        g.add(piv);
        this.wheels.push({ piv, w: sp, t });
      }
      // 雨灯：LED 点阵
      this.lU = { k: { value: 0 } };
      const lm = (this.lm = new THREE.ShaderMaterial({
        uniforms: this.lU,
        vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader:
          "uniform float k;varying vec2 u;void main(){vec2 g=fract(u*vec2(4.,5.))-.5;float d=length(g);float e=smoothstep(.46,.18,d);gl_FragColor=vec4(vec3(.035,.004,.003)+vec3(1.,.035,.018)*e*k*19.,.25);}",
      }));
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.13), lm);
      l.position.set(0, 0.315, mov ? 2.4815 : 2.4215);
      g.add(l);
      if (wet) {
        const gm = (this.gm = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
          uniforms: this.lU,
          vertexShader:
            "varying vec2 u;varying float d;void main(){u=uv*2.-1.;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);d=-m.z;m.xy+=position.xy*(1.+d*.012);gl_Position=projectionMatrix*m;}",
          fragmentShader:
            "uniform float k;varying vec2 u;varying float d;void main(){float r=length(u);float g=exp(-r*r*60.)*11.+exp(-r*4.5)*.7*(1.-r);gl_FragColor=vec4(vec3(1.,.05,.025)*max(g,0.)*k*exp(-d*.012)*smoothstep(1.5,5.,d),0.);}",
        }));
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), gm);
        gl.position.set(0, 0.315, mov ? 2.53 : 2.47);
        gl.renderOrder = 17;
        g.add(gl);
      }
      g.userData = { rival: this };
    }
    /* 换胎：同一类花纹只改颜色和字样；换花纹时连几何一起换。材质按花纹各留一份，第二次用不再新建 */
    setTyre(ty, tg) {
      const M = (this.tms = this.tms || { [this.o.tyre.kind]: this.tmat }),
        k = ty.kind,
        o = this.o;
      let m = M[k];
      if (!m) {
        const U = {};
        m = M[k] = G.tyreMat(this.T, Object.assign({ wet: 0, mask: 0.25, ao: 0, U, r: o.dim.fr, size: o.dim.sr }, ty));
        m.U = U;
      }
      if (!this.tmat.U) this.tmat.U = this.tm;
      const U = m.U || (m.U = this.tm);
      U.uBand.value.set(ty.band).convertSRGBToLinear();
      U.uWear.value = ty.wear;
      U.tSide.value = G.sideTex(ty.word, o.dim.sr);
      this.tm = U;
      this.tmat = m;
      this.wheels.forEach((w, i) => {
        w.t.geometry = i < 2 ? tg.f : tg.r;
        w.t.material = m;
      });
    }
    set(blink, spin) {
      this.lU.k.value = blink;
      this.tm.uSpin.value = spin;
    }
    /* 按这个机位看过去的大小选精度。L 是最细模型的最远距离，fd 之外整车只画一个网格 */
    lod(d, L, fd) {
      if (this.far) {
        const f = d > fd;
        if (f !== this.far.visible) {
          this.far.visible = f;
          this.body.visible = !f;
          for (const w of this.wheels) w.piv.visible = !f;
        }
      }
      this.gi = d < L ? 0 : d < L * 3.2 ? 1 : 2;
      this.body.geometry = this.geos[this.gi];
      const v = d < L * 4;
      for (const w of this.wheels) w.w.children[1].visible = v;
    }
    /* 投影用粗一级的外形：差别小于阴影贴图的一个像素 */
    cast(on, d) {
      this.body.geometry = this.geos[on ? Math.max(this.gi, d < 12 ? 1 : 2) : this.gi];
    }
    dispose() {
      this.m.dispose();
      if (this.tms) for (const k in this.tms) this.tms[k].dispose();
      this.tmat.dispose();
      this.rim.dispose();
      this.lm.dispose();
      if (this.gm) this.gm.dispose();
    }
  }
  G.Rival = Rival;
})();
