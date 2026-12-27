/* 天气：雨丝、车后水雾、烟、火花，以及头盔面罩上的水（水珠、合并、水痕、水膜）。 */
"use strict";
(() => {
  const BL = m => {
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
    return m;
  };

  /* ---------- 面罩 ----------
     水珠在 CPU 上逐颗模拟（附着、长大、合并、滑动、被气流带走），画成高度与法线，
     合成阶段用它折射并翻转后面的画面。贴图通道：xy 法线，z 水珠厚度，w 薄水膜。 */
  class Visor {
    constructor(r, q) {
      this.on = true;
      this.r = r;
      const W = q.visor,
        H = W >> 1,
        o = { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
      this.A = [new THREE.WebGLRenderTarget(W, H, o), new THREE.WebGLRenderTarget(W, H, o)];
      this.out = new THREE.WebGLRenderTarget(W, H, o);
      this.k = 0;
      this.max = q.drops;
      this.D = [];
      this.F = Array.from({ length: q.drops }, () => ({
        x: 0,
        y: 0,
        r: 0,
        vx: 0,
        vy: 0,
        s: 0,
        st: 0,
        a: 0,
        hold: 0,
        t: 0,
        tr: 0,
        sl: false,
        dead: false,
      }));
      this.gh = new Int16Array(128 * 44);
      this.gn = new Int16Array(q.drops);
      this.cmp = (a, b) => a.r - b.r;
      this.R = G.rng(4242);
      this.wash = 0;
      this.lvl = 0;
      this.asp = 2;
      this.left = 4;
      this.tT = 0;
      this.fresh = 0;
      const n = (this.cap = q.drops + 260),
        qd = new THREE.PlaneGeometry(2, 2),
        g = (this.g = new THREE.InstancedBufferGeometry());
      g.index = qd.index;
      g.setAttribute("position", qd.attributes.position);
      this.ia = new Float32Array(n * 4);
      this.ib = new Float32Array(n * 4);
      g.setAttribute("a", new THREE.InstancedBufferAttribute(this.ia, 4));
      g.setAttribute("b", new THREE.InstancedBufferAttribute(this.ib, 4));
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      // 水珠：a = xy 位置, 半径, 拉长量；b = 方向, 种子, 强度, 类型(0 珠 1 痕)
      const vs =
        "attribute vec4 a,b;uniform float asp;varying vec2 p;varying vec4 vb;varying float st;void main(){p=position.xy*1.25;vb=b;st=1.+a.w;float c=cos(b.x),s=sin(b.x);vec2 q=p*a.z*vec2(1.,st);q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c);gl_Position=vec4((a.xy+q*vec2(1./asp,1.)),0.,1.);}";
      const shape =
        "float edge(vec2 p,float s){float a=atan(p.y,p.x);return 1.+.10*sin(a*2.+s*6.3)+.07*sin(a*3.+s*17.)+.04*sin(a*5.+s*31.);}";
      this.mD = new THREE.ShaderMaterial({
        uniforms: { asp: { value: 2 } },
        vertexShader: vs,
        fragmentShader:
          shape +
          "varying vec2 p;varying vec4 vb;varying float st;void main(){vec2 q=p;q.y+=.16*(1.-q.x*q.x)*step(vb.w,.5);float R=edge(q,vb.y);float d=length(q)/R;if(d>1.)discard;float h=sqrt(max(0.,1.-d*d));vec2 n=q/R;n*=mix(.55,1.,d);float c=cos(vb.x),s=sin(vb.x);n=vec2(n.x*c+n.y*s,-n.x*s+n.y*c);gl_FragColor=vec4(n*.5+.5,(.22+.78*h)*vb.z*smoothstep(1.,.90,d),smoothstep(1.,.8,d)*vb.z);}",
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquation: THREE.MaxEquation,
      });
      this.mD.blending = THREE.NoBlending;
      this.scD = new THREE.Scene();
      const m = (this.mesh = new THREE.Mesh(g, this.mD));
      m.frustumCulled = false;
      this.scD.add(m);
      // 水膜反馈：旧水痕慢慢收缩、破成小珠、顺气流移动；水雾扑上来会变厚，水珠滑过会擦亮
      this.mF = G.fsPass(
        `uniform sampler2D t,d;uniform float dt,mist,wind,asp,tm,peel;void main(){vec2 c=vUv-vec2(.5,.42);vec2 fl=normalize(c*vec2(1.6,1.)+vec2(0.,.35))*wind*.030*dt+vec2(0.,.008)*dt*(1.-wind);vec4 o=texture2D(t,vUv-fl);vec4 q=texture2D(d,vUv);float film=min(o.x,.72);float g=h12(floor(vUv*vec2(asp,1.)*420.));film+=mist*dt*(.55+.9*g);film-=dt*(.055+.30*film*wind);float wipe=q.w*step(.02,q.z);float tr=max(o.y-dt*(.12+.30*wind),wipe);film=mix(film,film*.25,sst(.15,.6,wipe));film*=1.-.55*sst(.2,.8,tr)*min(dt*14.,1.);float cut=step(vUv.x,peel+.05*sin(vUv.y*3.+1.));film*=1.-cut;tr*=1.-cut;gl_FragColor=vec4(clamp(film,0.,1.),clamp(tr,0.,1.),g,1.);}`,
        {
          t: { value: null },
          d: { value: null },
          dt: { value: 0.016 },
          mist: { value: 0 },
          wind: { value: 0 },
          asp: { value: 2 },
          tm: { value: 0 },
          peel: { value: -9 },
        },
      );
      this.mO = G.fsPass(
        `uniform sampler2D f,d,mac;uniform float asp,tm,micro,peel;uniform vec2 px;void main(){vec4 q=texture2D(d,vUv);vec4 m=texture2D(f,vUv);vec2 n=q.xy*2.-1.;float th=q.z;float tr=m.y;
// 水痕：细窄的水道，边缘折光
vec2 gt=vec2(texture2D(f,vUv+vec2(px.x*2.,0.)).y-texture2D(f,vUv-vec2(px.x*2.,0.)).y,texture2D(f,vUv+vec2(0.,px.y*2.)).y-texture2D(f,vUv-vec2(0.,px.y*2.)).y);float tk=sst(.25,.75,tr)*(1.-step(.02,th));if(th<.02){n=-gt*3.4*tk;th=.0;}
// 水雾附着后的细小水点
if(micro>0.&&q.z<.02){vec2 u=vUv*vec2(asp,1.);for(int k=0;k<3;k++){float s=k==0?47.:k==1?71.:113.;float an=float(k)*1.1+.35;vec2 g=mat2(cos(an),sin(an),-sin(an),cos(an))*u*s+float(k)*3.7;vec2 c=floor(g);vec2 r=h22(c);vec2 r2=h22(c+9.1);float R=(.05+.24*r2.x*r2.x)*sst(r2.y*1.5+.02,r2.y*1.5+.14,m.x);vec2 e=fract(g)-.5-(r-.5)*(1.-2.*R);float d=length(e);if(d<R){n=e/R;th=max(th,(.10+.22*sqrt(max(0.,1.-d*d/(R*R))))*sst(R,R*.86,d));break;}}}
/* 撕膜：薄膜卷起的边缘从左扫到右 */
if(peel>-1.){float e=vUv.x-peel-.05*sin(vUv.y*3.+1.);float k=sst(0.,.006,e)*sst(.085,.045,e);float c=e/.085;n=mix(n,vec2(cos(c*9.),.25*sin(vUv.y*14.))*.8,k);th=max(th,k*(.18+.25*sin(c*3.14)));}
gl_FragColor=vec4(clamp(n,-1.,1.)*.5+.5,th,clamp(m.x*.9,0.,1.));}`,
        {
          peel: { value: -9 },
          f: { value: null },
          d: { value: null },
          mac: { value: null },
          asp: { value: 2 },
          tm: { value: 0 },
          micro: { value: 1 },
          px: { value: new THREE.Vector2(1 / W, 1 / H) },
        },
      );
      this.scF = new THREE.Scene();
      this.fs = new THREE.Mesh(
        new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
        this.mF,
      );
      this.fs.frustumCulled = false;
      this.scF.add(this.fs);
      this.dr = new THREE.WebGLRenderTarget(W, H, o);
      this.clearAll = true;
    }
    get tex() {
      return this.out.texture;
    }
    /* 水珠对象开局一次建好，循环使用 */
    add(x, y, r, hold) {
      const d = this.F.pop();
      if (!d) return null;
      d.x = x;
      d.y = y;
      d.r = r;
      d.vx = d.vy = d.st = d.a = d.t = d.tr = 0;
      d.s = this.R();
      d.hold = hold || 0.35 + this.R() * 0.9;
      d.sl = d.dead = false;
      this.D.push(d);
      return d;
    }
    /* 撕掉一层面罩膜：水一起带走，之后几秒水珠更挂不住 */
    tear() {
      if (this.left < 1 || this.tT > 0) return false;
      this.left--;
      this.tT = 0.46;
      return true;
    }
    /* rain 0..1 落在面罩上的雨量，spray 0..1 前车水雾，u 车速 m/s，ay 横向加速度 */
    update(dt, rain, spray, u, ay, asp) {
      this.asp = asp;
      dt = Math.min(dt, 0.05);
      const R = this.R,
        D = this.D,
        wind = G.smooth(9, 62, u),
        wx = G.clamp(ay * 0.012, -0.35, 0.35);
      let pl = -9;
      if (this.tT > 0) {
        this.tT -= dt;
        pl = G.lerp(1.15, -0.15, G.clamp(this.tT / 0.46, 0, 1));
        for (const d of D) if (d.x * 0.5 + 0.5 < pl) d.dead = true;
        if (this.tT <= 0) this.fresh = 1;
      }
      this.peel = pl;
      this.fresh = Math.max(0, this.fresh - dt / 6);
      const fr = 1 - 0.72 * this.fresh;
      rain *= fr;
      spray *= 0.4 + 0.6 * fr;
      const gust = 1 + 0.22 * Math.sin((this.tg = (this.tg || 0) + dt) * 2.3) + 0.12 * Math.sin(this.tg * 7.1);
      let n = (rain * (150 + 460 * wind) + spray * 260) * (this.max / 560) * dt;
      while (n > 0) {
        if (R() < n) {
          const b = R(),
            rr = b < 0.7 ? 0.0045 + R() * 0.008 : b < 0.93 ? 0.011 + R() * 0.017 : b < 0.985 ? 0.026 + R() * 0.022 : 0.046 + R() * 0.03;
          this.add(R() * 2 - 1, R() * 2 - 1, rr * (0.8 + 0.35 * spray));
        }
        n--;
      }
      // 物理：重力向下，气流从中心向两侧和上方推；小水珠靠表面张力挂住
      for (const d of D) {
        d.t += dt;
        const cx = d.x,
          cy = d.y + 0.22,
          l = Math.hypot(cx * 1.2, cy) + 0.12,
          k = d.r / 0.02;
        const gx = wx * 0.9,
          gy = -0.62;
        const ax = (((cx * 1.2) / l) * 1.75 + (cx >= 0 ? 0.3 : -0.3) * wind) * wind * wind * gust,
          ay2 = ((cy / l) * 0.75 + 0.85) * wind * wind;
        const fx = (gx * (1 - wind) + ax) * k,
          fy = (gy * (1 - wind * 0.9) + ay2) * k,
          f = Math.hypot(fx, fy),
          stick = (0.42 + 0.3 * d.s) * (d.sl ? 0.35 : 1) * (1 - 0.45 * this.fresh);
        if (f > stick && d.t > d.hold * 0.3) {
          d.sl = true;
          const v = (f - stick * 0.6) * (0.55 + 1.05 * wind);
          d.vx = G.damp(d.vx, (fx / f) * v + (R() - 0.5) * 0.35 * v, 7, dt);
          d.vy = G.damp(d.vy, (fy / f) * v, 7, dt);
        } else {
          d.sl = false;
          d.vx *= Math.exp(-9 * dt);
          d.vy *= Math.exp(-9 * dt);
        }
        d.x += (d.vx * dt) / 1.0;
        d.y += d.vy * dt;
        const sp = Math.hypot(d.vx, d.vy);
        d.st = G.damp(d.st, G.clamp(sp * 1.35, 0, 2.6), 9, dt);
        if (sp > 0.02) {
          d.a = Math.atan2((d.vx * asp) / asp, d.vy);
          d.r *= Math.exp(-dt * sp * 0.42);
          d.tr += sp * dt;
          if (d.tr > 0.055 + d.s * 0.1 && d.r > 0.008) {
            d.tr = 0;
            if (R() < 0.75) this.add(d.x - d.vx * 0.06, d.y - d.vy * 0.06, d.r * (0.18 + R() * 0.22), 2);
          }
          // 拉长的大水珠撑不住就断成两截：前面一颗继续跑，后面一颗偏开一点
          if (d.r > 0.019 && d.st > 0.75 && R() < dt * (1 + 3.4 * wind)) {
            const k = 0.45 + R() * 0.3,
              b = this.add(d.x - ((d.vx / sp) * d.r * 1.7) / asp, d.y - (d.vy / sp) * d.r * 1.7, d.r * Math.sqrt(1 - k * k), 0.2);
            if (b) {
              const q = (R() - 0.5) * 0.9;
              b.vx = d.vx * 0.55 - d.vy * q;
              b.vy = d.vy * 0.55 + d.vx * q;
              b.st = d.st * 0.5;
              b.a = d.a;
              b.t = 0.3;
              d.r *= k;
            }
          }
        }
        d.r -= dt * (0.00022 + 0.0011 * wind * wind);
        if (d.r < 0.0026 || Math.abs(d.x) > 1.12 || d.y < -1.15 || d.y > 1.15) d.dead = true;
      }
      // 合并：大的吃掉小的，按面积相加
      const cell = 0.06,
        gh = this.gh,
        gn = this.gn;
      gh.fill(-1);
      for (let i = 0; i < D.length; i++) {
        const d = D[i];
        if (d.dead) continue;
        const gx = G.clamp(Math.floor((d.x * asp) / cell) + 64, 1, 126),
          gy = G.clamp(Math.floor(d.y / cell) + 22, 1, 42);
        for (let a = -1; a < 2; a++)
          for (let b = -1; b < 2; b++) {
            for (let z = gh[(gx + a) * 44 + gy + b]; z >= 0; z = gn[z]) {
              const e = D[z];
              if (e.dead || d.dead) continue;
              const dx = (d.x - e.x) * asp,
                dy = d.y - e.y,
                rr = (d.r + e.r) * 0.86;
              if (dx * dx + dy * dy < rr * rr) {
                const p = d.r >= e.r ? d : e,
                  q = p === d ? e : d;
                p.r = Math.min(0.075, Math.sqrt(p.r * p.r + q.r * q.r * 0.9));
                p.x = G.lerp(p.x, q.x, 0.18);
                p.y = G.lerp(p.y, q.y, 0.18);
                p.s = (p.s + 0.31) % 1;
                q.dead = true;
              }
            }
          }
        if (!d.dead) {
          const k = gx * 44 + gy;
          gn[i] = gh[k];
          gh[k] = i;
        }
      }
      {
        let k = 0;
        for (let i = 0; i < D.length; i++) {
          const d = D[i];
          if (d.dead) this.F.push(d);
          else D[k++] = d;
        }
        D.length = k;
      }
      D.sort(this.cmp);
      const ia = this.ia,
        ib = this.ib;
      let c = 0;
      for (const d of this.D) {
        if (c >= this.cap) break;
        const g = Math.min(1, d.t * 14);
        ia[c * 4] = d.x;
        ia[c * 4 + 1] = d.y;
        ia[c * 4 + 2] = (d.r * (0.7 + 0.3 * g)) / Math.sqrt(1 + d.st * 0.5);
        ia[c * 4 + 3] = d.st * 0.9;
        ib[c * 4] = d.a;
        ib[c * 4 + 1] = d.s;
        ib[c * 4 + 2] = Math.min(1, 0.25 + d.r * 34) * g;
        ib[c * 4 + 3] = d.st > 0.08 ? 0 : 1;
        c++;
      }
      this.g.instanceCount = c;
      this.g.attributes.a.needsUpdate = this.g.attributes.b.needsUpdate = true;
      this.wash = G.damp(this.wash, spray, spray > this.wash ? 2.2 : 0.55 + 0.9 * wind, dt);
      this.mist = rain * 0.035 + spray * 0.3;
      this.wind = wind;
      this.dt = dt;
    }
    render(mac, tm) {
      const r = this.r;
      this.mD.uniforms.asp.value = this.asp;
      r.setRenderTarget(this.dr);
      r.setClearColor(0x808000, 0);
      r.clear();
      r.render(this.scD, this.cam);
      if (this.clearAll) {
        for (const a of this.A) {
          r.setRenderTarget(a);
          r.setClearColor(0, 0);
          r.clear();
        }
        this.clearAll = false;
      }
      const a = this.A[this.k],
        b = this.A[(this.k ^= 1)],
        F = this.mF.uniforms;
      F.t.value = a.texture;
      F.d.value = this.dr.texture;
      F.dt.value = this.dt;
      F.mist.value = this.mist;
      F.wind.value = this.wind;
      F.asp.value = this.asp;
      F.peel.value = this.peel == null ? -9 : this.peel;
      this.mO.uniforms.peel.value = F.peel.value;
      this.fs.material = this.mF;
      r.setRenderTarget(b);
      r.render(this.scF, this.cam);
      const O = this.mO.uniforms;
      O.f.value = b.texture;
      O.d.value = this.dr.texture;
      O.mac.value = mac;
      O.asp.value = this.asp;
      O.tm.value = tm;
      this.fs.material = this.mO;
      r.setRenderTarget(this.out);
      r.render(this.scF, this.cam);
      r.setRenderTarget(null);
      r.setClearColor(0, 1);
    }
    reset() {
      while (this.D.length) this.F.push(this.D.pop());
      this.wash = 0;
      this.clearAll = true;
      this.left = 4;
      this.tT = this.fresh = 0;
      this.peel = -9;
    }
    dispose() {
      for (const t of [...this.A, this.out, this.dr]) t.dispose();
      this.mD.dispose();
      this.mF.dispose();
      this.mO.dispose();
      this.g.dispose();
    }
  }
  G.Visor = Visor;

  class FX {
    constructor(W, q) {
      this.w = W;
      const sc = W.scene,
        E = W.E;
      this.rain = E.rain;
      this.t = 0;
      this.r = G.rng(99);
      this.fogc = sc.fog.color;
      this.sprayK = 0;
      if (E.rain > 0) {
        // 雨丝：GPU 循环，方向随车速倾斜
        const n = Math.round((1900 * E.rain + 500) * q.rain),
          p = [],
          c = [],
          ix = [];
        for (let i = 0; i < n; i++) {
          const x = this.r(),
            y = this.r(),
            z = this.r(),
            a = 0.4 + this.r() * 0.6;
          for (let k = 0; k < 4; k++) {
            p.push(x, y, z);
            c.push(k & 1 ? 1 : -1, k >> 1, a);
          }
          const b = i * 4;
          ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute("c", new THREE.Float32BufferAttribute(c, 3));
        g.setIndex(ix);
        this.rU = {
          uO: { value: new THREE.Vector3() },
          uV: { value: new THREE.Vector3(0, -9, 0) },
          uK: { value: E.rain },
          uPx: { value: 0.001 },
          uC: { value: this.fogc },
        };
        const m = (this.rainM = new THREE.Mesh(
          g,
          BL(
            new THREE.ShaderMaterial({
              transparent: true,
              depthWrite: false,
              side: THREE.DoubleSide,
              uniforms: this.rU,
              vertexShader:
                G.GLSL +
                "attribute vec3 c;uniform vec3 uO,uV;uniform float uK,uPx;varying float a,e;void main(){vec3 B=vec3(34.,17.,34.);vec3 p=mod(position*B-uO,B)-B*.5+vec3(0.,3.,0.);float L=clamp(length(uV)*.0125,.10,.95);vec3 d=normalize(uV)*L;vec3 q=p+d*(c.y-.5);float D=length(p);vec3 sd=normalize(cross(d,normalize(p+vec3(.001))));float w=.0011;float mw=D*uPx;float k=clamp(w/mw,.0,1.);q+=sd*c.x*max(w,mw);gl_Position=projectionMatrix*viewMatrix*vec4(q+cameraPosition,1.);a=c.z*uK*mix(.16,.75,k)*sst(1.4,3.2,D)*sst(17.,9.,D);e=c.y;}",
              fragmentShader: "uniform vec3 uC;varying float a,e;void main(){gl_FragColor=vec4(uC*1.6,a*sin(e*3.14159));}",
            }),
          ),
        ));
        m.frustumCulled = false;
        m.renderOrder = 20;
        sc.add(m);
        this.off = new THREE.Vector3();
      }
      // 粒子：水雾、烟、火花。软粒子，按天空光着色
      const N = (this.N = Math.round((E.rain ? 900 : 200) * q.spray)),
        g = (this.pg = new THREE.InstancedBufferGeometry()),
        qd = new THREE.PlaneGeometry(1, 1);
      g.index = qd.index;
      g.setAttribute("position", qd.attributes.position);
      this.a = new Float32Array(N * 4);
      this.b = new Float32Array(N * 4);
      g.setAttribute("a", new THREE.InstancedBufferAttribute(this.a, 4));
      g.setAttribute("b", new THREE.InstancedBufferAttribute(this.b, 4));
      g.instanceCount = N;
      this.P = [];
      for (let i = 0; i < N; i++) this.P.push({ life: 0 });
      this.head = 0;
      this.ord = [...Array(N).keys()];
      this.pU = Object.assign({
        tPrevD: { value: null },
        uNF: { value: new THREE.Vector2(0.06, 2700) },
        uRes: { value: new THREE.Vector2(1, 1) },
        uC: { value: this.fogc },
        tMac: { value: W.X.macro },
        uSoft: { value: q.ssr ? 1 : 0 },
        uRed: { value: new THREE.Vector4(0, -999, 0, 0) },
        uRV: { value: new THREE.Vector3(0, 0, 1) },
        uPx: { value: 0.001 },
      });
      const pm = (this.pm = new THREE.Mesh(
        g,
        BL(
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: this.pU,
            vertexShader:
              "attribute vec4 a,b;uniform vec3 uRV;uniform float uPx;varying vec2 u;varying vec4 v;varying float d;varying vec3 vw;void main(){u=position.xy;v=b;float s=sin(b.w),c=cos(b.w);vec2 q=position.xy;q=vec2(q.x*c-q.y*s,q.x*s+q.y*c);vec4 m=viewMatrix*vec4(a.xyz,1.);vw=a.xyz;d=-m.z;if(b.z>2.5){vec3 r=(viewMatrix*vec4(uRV,0.)).xyz;float l=length(r);r/=max(l,.1);vec3 sd=normalize(cross(r,normalize(m.xyz))+vec3(1e-4));float w=max(a.w,d*uPx);v.y*=min(1.,a.w/w*1.5);m.xyz+=sd*position.x*w+r*position.y*clamp(l*.0065,.03,.42);}else{if(b.z>1.5)q.x*=.25;m.xy+=q*a.w;}gl_Position=projectionMatrix*m;if(b.y<=.001)gl_Position=vec4(2.,2.,2.,1.);}",
            fragmentShader:
              G.GLSL +
              "uniform sampler2D tMac,tPrevD;uniform vec2 uNF,uRes;uniform vec3 uC;uniform float uSoft;uniform vec4 uRed;varying vec2 u;varying vec4 v;varying float d;varying vec3 vw;void main(){float r=length(u)*2.;if(v.z>2.5){float k=sst(1.,.2,abs(u.x)*2.)*sst(1.,.3,abs(u.y)*2.);gl_FragColor=vec4(uC*1.45,k*v.y*sst(.5,1.6,d));return;}if(r>1.)discard;if(v.z>1.5){float k=sst(1.,0.,r);gl_FragColor=vec4(vec3(1.,.45,.13)*22.*k,k*v.y);return;}vec2 q=u*.42+vec2(v.w*.37,v.w*.71);vec3 n=texture2D(tMac,q).rgb;float a=sst(1.,.10,r+(n.g-.5)*.9+(n.b-.5)*.35);float dn=1.;if(uSoft>.5){float z=texture2D(tPrevD,gl_FragCoord.xy/uRes).r*2.-1.;z=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));dn=clamp((z-d)*.55+.15,0.,1.);if(z<2.2)dn=1.;}vec3 col=uC*(v.z>.5?.62:1.02)*(.86+.24*(.5-u.y)+.2*(n.r-.5));float lr=length(vw-uRed.xyz);col+=vec3(.50,.03,.02)*uRed.w*exp(-lr*lr*.8);gl_FragColor=vec4(col,a*v.y*dn*sst(.6,2.8,d));}",
          }),
        ),
      ));
      pm.frustumCulled = false;
      pm.renderOrder = 15;
      sc.add(pm);
    }
    emit(x, y, z, vx, vy, vz, size, grow, life, alpha, kind) {
      const p = this.P[this.head];
      this.head = (this.head + 1) % this.N;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.s = size;
      p.g = grow;
      p.life = p.max = life;
      p.a = alpha;
      p.k = kind || 0;
      p.r = this.r() * 6.28;
      p.w = (this.r() - 0.5) * 1.4;
    }
    /* 车后的水雾：两后轮各一道，向后翻卷，中间扩散器抬升 */
    spray(x, y, z, psi, v, k, dt, d) {
      const r = this.r,
        sn = Math.sin(psi),
        cs = Math.cos(psi),
        n = (Math.pow(v / 60, 1.4) * 105 * k * dt * this.rain * this.N) / 900;
      if (d < 45) this.flick(x - sn * 1.7, y, z + cs * 1.7, sn, cs, v, (90 * k * dt * this.N) / 900, 0.74);
      let c = Math.floor(n) + (r() < n % 1 ? 1 : 0);
      while (c--) {
        const ce = r() < 0.35,
          sd = ce ? (r() - 0.5) * 0.8 : (r() < 0.5 ? -1 : 1) * (0.55 + r() * 0.4),
          b = 2.0 + r() * 0.7;
        this.emit(
          x - sn * b + cs * sd,
          y + 0.15 + r() * 0.35,
          z + cs * b + sn * sd,
          sn * v * 0.4 + (r() - 0.5) * 3 + cs * sd * 1.4,
          1.8 + r() * (ce ? 4.4 : 3.0),
          -cs * v * 0.4 + (r() - 0.5) * 3 + sn * sd * 1.4,
          0.55 + r() * 0.5,
          3.6 + v * 0.045,
          0.9 + r() * 0.9,
          G.clamp(v / 55, 0.15, 1) * 0.21 * Math.min(1, Math.sqrt(900 / this.N)),
          0,
        );
      }
    }
    /* 轮胎甩出来的水滴：成颗的，走抛物线，和一团团的雾分得开 */
    flick(x, y, z, sn, cs, v, n, w) {
      const r = this.r;
      let c = Math.floor(n) + (r() < n % 1 ? 1 : 0);
      while (c--) {
        const sd = (r() < 0.5 ? -1 : 1) * (w + (r() - 0.5) * 0.34),
          up = r(),
          f = 0.3 + 0.5 * r();
        this.emit(
          x + cs * sd,
          y + 0.05 + up * 0.5,
          z + sn * sd,
          sn * v * f + cs * (r() - 0.5) * 5,
          1.5 + up * 5.5 * Math.min(1, v / 45),
          -cs * v * f + sn * (r() - 0.5) * 5,
          0.0035 + r() * r() * 0.009,
          0,
          0.35 + r() * 0.45,
          0.75,
          3,
        );
      }
    }
    wheelSpray(x, y, z, psi, sd, v, k, w, rad, dt) {
      const r = this.r,
        sn = Math.sin(psi),
        cs = Math.cos(psi),
        n = (Math.pow(v / 60, 0.8) * 62 * k * dt * this.rain * this.N) / 900;
      this.flick(x - sn * rad * 0.5, y, z + cs * rad * 0.5, sn, cs, v, ((26 * k * dt * this.N) / 900) * Math.min(1, v / 30), 0);
      let c = Math.floor(n) + (r() < n % 1 ? 1 : 0);
      while (c--) {
        const up = r(),
          b = rad * (0.45 + 0.55 * (1 - up)),
          ox = (r() - 0.5) * w + sd * w * 0.2,
          h = 0.06 + up * rad * 1.5,
          f = 0.62 - 0.3 * up;
        this.emit(
          x - sn * b + cs * ox,
          y + h,
          z + cs * b + sn * ox,
          sn * v * f + cs * sd * (1.2 + r() * 3.4) + (r() - 0.5) * 1.4,
          0.8 + up * 3.2 + r(),
          -cs * v * f + sn * sd * (1.2 + r() * 3.4) + (r() - 0.5) * 1.4,
          0.1 + r() * 0.14,
          1.5 + v * 0.012,
          0.22 + r() * 0.26,
          G.clamp(v / 45, 0.15, 1) * 0.3 * Math.min(1, Math.sqrt(900 / this.N)),
          0,
        );
      }
    }
    smoke(x, y, z, k) {
      this.emit(x, y + 0.1, z, (this.r() - 0.5) * 2, 0.8 + this.r(), (this.r() - 0.5) * 2, 0.35, 2.8, 0.9, 0.3 * k, 1);
    }
    sparks(x, y, z, vx, vz, n) {
      while (n--)
        this.emit(
          x + (this.r() - 0.5) * 0.8,
          y + 0.05,
          z,
          vx * 0.7 + (this.r() - 0.5) * 7,
          1 + this.r() * 4,
          vz * 0.7 + (this.r() - 0.5) * 7,
          0.05,
          0,
          0.3 + this.r() * 0.4,
          1,
          2,
        );
    }
    update(dt, car, hPix, fov, wet, cam) {
      this.t += dt;
      const sn = Math.sin(car.psi),
        cs = Math.cos(car.psi),
        vx = sn * car.u + cs * car.v,
        vz = -cs * car.u + sn * car.v,
        k = hPix / (2 * Math.tan((fov * Math.PI) / 360));
      this.pU.uPx.value = 0.7 / k;
      this.pU.uRV.value.set(-vx * 0.55, -2, -vz * 0.55);
      if (this.rainM) {
        const u = this.rU;
        u.uPx.value = 0.6 / k;
        const wx = 1.6,
          wz = 0.8;
        u.uV.value.set(wx - vx, -8.5, wz - vz);
        this.off.x += (vx - wx) * dt;
        this.off.y += 8.5 * dt;
        this.off.z += (vz - wz) * dt;
        u.uO.value.set(this.off.x % 34, this.off.y % 17, this.off.z % 34);
        u.uK.value = this.rain * (0.55 + 0.45 * wet);
      }
      const a = this.a,
        b = this.b,
        P = this.P;
      for (const p of P) {
        if (p.life <= 0) {
          p.d = -1;
          continue;
        }
        p.life -= dt;
        const dr = p.k === 2 ? 0.5 : p.k === 3 ? 0.9 : 2.1;
        p.vx -= p.vx * dr * dt;
        p.vz -= p.vz * dr * dt;
        p.vy -= (p.k >= 2 ? 9 : 1.7 * (p.vy > -0.4 ? 1 : 0)) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.r += p.w * dt;
        p.d = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2;
      }
      this.ord.sort((i, j) => P[j].d - P[i].d);
      let c = 0;
      for (const i of this.ord) {
        const p = P[i];
        if (p.life <= 0) continue;
        const t = 1 - p.life / p.max,
          j = c * 4;
        a[j] = p.x;
        a[j + 1] = p.y;
        a[j + 2] = p.z;
        a[j + 3] = p.s + p.g * (1 - (1 - t) * (1 - t));
        b[j] = 0;
        b[j + 1] = Math.max(0, p.a * (p.k >= 2 ? 1 - t : Math.min(1, t * 8) * (1 - t)));
        b[j + 2] = p.k;
        b[j + 3] = p.r;
        c++;
      }
      this.pg.instanceCount = c;
      this.pg.attributes.a.needsUpdate = this.pg.attributes.b.needsUpdate = true;
    }
    reset() {
      this.P.forEach(p => {
        p.life = 0;
      });
      this.sprayK = 0;
    }
  }
  G.FX = FX;
})();
