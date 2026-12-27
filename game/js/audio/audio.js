/* 声音：真实 F1 座舱声学系统。
   优先使用 AudioWorklet 在音频线程按曲轴转角逐采样实时物理建模：
   - 2008 V8（平曲轴 90° 等间隔双排气列 + 头顶进气空滤箱嘶吼，19000 RPM）
   - 2016 雷诺/TAG Heuer、2020 梅赛德斯 W11、2021 本田 RA621H（90° V6 + 30° 分体曲柄销 120° 等间隔点火 + 单涡轮声学阻尼 + 泄压阀旁通 + 本田标志性收油断缸金属嘶哑回火）
   - 固定长度排气管波导与固定频段共振峰（谐波随转速扫过固定共振峰，而非静态循环变调变形）
   - 实时无缝升挡断火压力波、降挡自动补油（auto-blip）、断油限速器、直齿变速箱啸叫、涡轮/泄压阀、MGU-K 电能释放/回收
   - 干/湿地胎噪、碳陶刹车啸叫、立体声路肩与碎石、银石爆胎胎皮甩打与轮辋刮地、撕面罩膜、碳纤碰撞、F1 起跑灯与无线电提示音、多车平滑多普勒
   不支持 AudioWorklet 的环境（如无头测试或旧浏览器）自动回退到带实时固定共振峰的多层采样管线。 */
"use strict";
(() => {
  /* 四款真实 F1 动力单元声学配置 */
  const PROFILES = (G.ENGINE_PROFILES = {
    v8_2008: {
      id: "v8_2008",
      cyl: 8,
      turbo: false,
      mgu: false,
      /* 平曲轴 180°：左右气缸列交替 90° 等间隔点火 */
      ang: [0, 90, 180, 270, 360, 450, 540, 630].map(a => a / 720),
      bank: [0, 1, 0, 1, 0, 1, 0, 1],
      cylVar: [1.05, 0.95, 1.03, 0.97, 0.96, 1.04, 1.01, 0.99],
      /* 4-1 等长铬镍铁合金排气歧管波导（ms）：微差制造立体声与 2/6 阶底气，避免在主频段产生破坏性陷波 */
      d1L: 1.05,
      d1R: 1.13,
      d2: 2.35,
      fb1: 0.22,
      fb2: -0.1,
      pipeDamp: 0.42,
      /* 固定共振峰 [频率 Hz, Q, 增益]：低中频厚实胸腔、720Hz 中高转过渡、1320Hz 标志性 V8 高转号角嘶鸣、2650Hz 金属尖啸、4400Hz 钛合金泛音 */
      formants: [
        [340, 1.0, 0.65],
        [720, 1.25, 1.15],
        [1320, 1.65, 1.45],
        [2600, 1.85, 1.1],
        [4350, 1.75, 0.62],
      ],
      /* 头顶碳纤进气箱 ITB 共鸣（紧贴头盔后方） */
      intakeF: [520, 1260],
      intakeGain: 0.62,
      pulseW: 1.38,
      riseOn: 0.14,
      riseOff: 0.24,
      decayOn: 2.35,
      decayOff: 1.75,
      turbLP: 0,
      wgMix: 0,
      offCut: 0.25,
      offPattern: [0, 1, 0, 0, 0, 1, 0, 0],
      popRate: 0.06,
      satDrive: 2.15,
      asym: 0.14,
      mechBase: 0.2,
      helmetScoop: -2.2,
      warmF: 240,
      warmG: 3.8,
      lpMin: 4000,
      lpSpan: 7600,
      gearGain: 0.024,
      gearTone: 1.14,
      turbGain: 0,
      mguGain: 0,
      outGain: 1.45,
    },
    v6_2016: {
      id: "v6_2016",
      cyl: 6,
      turbo: true,
      mgu: true,
      /* 90° V6 + 30° 分体曲柄销：120° 等间隔点火（3 阶主导） */
      ang: [0, 120, 240, 360, 480, 600].map(a => a / 720),
      bank: [0, 1, 0, 1, 0, 1],
      cylVar: [1.08, 0.92, 1.05, 0.94, 1.04, 0.97],
      d1L: 1.48,
      d1R: 1.64,
      d2: 3.15,
      fb1: 0.2,
      fb2: -0.09,
      pipeDamp: 0.45,
      /* 2016 雷诺/TAG Heuer：粗犷中低频吼声 + 独立泄压阀排气管中高频颗粒感 */
      formants: [
        [195, 1.05, 0.92],
        [440, 1.3, 1.25],
        [960, 1.65, 1.05],
        [1980, 1.75, 0.68],
        [3300, 1.65, 0.3],
      ],
      intakeF: [320, 820],
      intakeGain: 0.38,
      pulseW: 1.45,
      riseOn: 0.16,
      riseOff: 0.26,
      decayOn: 2.3,
      decayOff: 1.75,
      turbLP: 1950,
      wgMix: 0.48,
      offCut: 0.45,
      offPattern: [0, 1, 0, 1, 0, 0],
      popRate: 0.08,
      satDrive: 1.95,
      asym: 0.18,
      mechBase: 0.18,
      helmetScoop: -1.8,
      warmF: 165,
      warmG: 4.5,
      lpMin: 2800,
      lpSpan: 5800,
      gearGain: 0.022,
      gearTone: 1.0,
      turbGain: 0.026,
      turbPitch: 1.0,
      flutter: 1.05,
      mguGain: 0.02,
      outGain: 1.32,
    },
    v6_2020: {
      id: "v6_2020",
      cyl: 6,
      turbo: true,
      mgu: true,
      ang: [0, 120, 240, 360, 480, 600].map(a => a / 720),
      bank: [0, 1, 0, 1, 0, 1],
      cylVar: [1.04, 0.96, 1.02, 0.98, 1.03, 0.97],
      d1L: 1.56,
      d1R: 1.65,
      d2: 3.3,
      fb1: 0.19,
      fb2: -0.08,
      pipeDamp: 0.48,
      /* 2020 梅赛德斯 W11：浑厚深沉、最平顺的低中音域 + 贴近舱壁的分体式涡轮清脆哨音 */
      formants: [
        [170, 1.05, 1.02],
        [385, 1.25, 1.22],
        [840, 1.55, 0.92],
        [1760, 1.65, 0.52],
        [3050, 1.55, 0.24],
      ],
      intakeF: [290, 740],
      intakeGain: 0.36,
      pulseW: 1.48,
      riseOn: 0.18,
      riseOff: 0.28,
      decayOn: 2.2,
      decayOff: 1.7,
      turbLP: 1700,
      wgMix: 0.36,
      offCut: 0.28,
      offPattern: [0, 1, 0, 0, 0, 1],
      popRate: 0.045,
      satDrive: 1.8,
      asym: 0.12,
      mechBase: 0.2,
      helmetScoop: -1.6,
      warmF: 150,
      warmG: 5.0,
      lpMin: 2600,
      lpSpan: 5600,
      gearGain: 0.019,
      gearTone: 0.96,
      turbGain: 0.032,
      turbPitch: 1.08,
      flutter: 0.7,
      mguGain: 0.02,
      outGain: 1.32,
    },
    v6_2021: {
      id: "v6_2021",
      cyl: 6,
      turbo: true,
      mgu: true,
      ang: [0, 120, 240, 360, 480, 600].map(a => a / 720),
      bank: [0, 1, 0, 1, 0, 1],
      cylVar: [1.08, 0.92, 1.06, 0.94, 1.05, 0.95],
      d1L: 1.4,
      d1R: 1.58,
      d2: 2.95,
      fb1: 0.22,
      fb2: -0.1,
      pipeDamp: 0.4,
      /* 2021 红牛本田 RA621H：紧凑尖锐金属咆哮 + 极强固定气缸列收油断缸金属嘶吼（1.5阶/0.5阶颗粒感）+ 醒目 ERS 电机声 */
      formants: [
        [195, 1.05, 0.94],
        [490, 1.4, 1.28],
        [1120, 1.75, 1.15],
        [2350, 1.9, 0.76],
        [3750, 1.75, 0.34],
      ],
      intakeF: [350, 890],
      intakeGain: 0.44,
      pulseW: 1.4,
      riseOn: 0.14,
      riseOff: 0.22,
      decayOn: 2.5,
      decayOff: 1.95,
      turbLP: 2250,
      wgMix: 0.56,
      offCut: 0.88,
      offPattern: [0, 1, 0, 1, 0, 1],
      popRate: 0.14,
      satDrive: 2.1,
      asym: 0.2,
      mechBase: 0.18,
      helmetScoop: -1.9,
      warmF: 170,
      warmG: 4.2,
      lpMin: 3000,
      lpSpan: 6400,
      gearGain: 0.024,
      gearTone: 1.04,
      turbGain: 0.028,
      turbPitch: 1.04,
      flutter: 1.0,
      mguGain: 0.034,
      outGain: 1.24,
    },
  });

  /* 2026 年：取消了热能回收电机，动能电机功率约为原来的三倍，电机声更明显 */
  PROFILES.v6_2026 = Object.assign({}, PROFILES.v6_2021, {
    id: "v6_2026",
    mguGain: PROFILES.v6_2021.mguGain * 1.5,
    turbGain: PROFILES.v6_2021.turbGain * 0.8,
  });
  const profileFor = race => {
    if (!race || !race.L) return PROFILES.v6_2020;
    const id = race.L.id;
    if (id === "br08") return PROFILES.v8_2008;
    if (id === "br16") return PROFILES.v6_2016;
    if (id === "ad21") return PROFILES.v6_2021;
    if (id === "gb20") return PROFILES.v6_2020;
    if (race.L.spec === "v6_2026") return PROFILES.v6_2026;
    return race.sp && race.sp.cyl === 8 ? PROFILES.v8_2008 : PROFILES.v6_2020;
  };

  const bqBand = (f, q, sr) => {
    const fc = Math.max(30, Math.min(sr * 0.44, f)),
      w = (2 * Math.PI * fc) / sr,
      al = Math.sin(w) / (2 * Math.max(0.4, q)),
      a0 = 1 + al;
    return { b0: al / a0, b1: 0, b2: -al / a0, a1: (-2 * Math.cos(w)) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
  };
  const bqTick = (f, x) => {
    const y = f.b0 * x + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
    f.x2 = f.x1;
    f.x1 = x;
    f.y2 = f.y1;
    f.y1 = y;
    return y;
  };

  /* 离线无缝循环合成（用于对手车、频谱测试 aud.js 及不支持 AudioWorklet 时的回退）。
     修复了 V6 120° 等间隔点火，加入平滑上升沿排气脉冲、轻度负压扫气、气流调制湍流、双排气列波导与固定共振峰。 */
  const rngA = G.rng(77);
  G.synthEngine = (cyl, rpm, load, sr, profId, dryOnly) => {
    const P = PROFILES[profId] || (cyl === 8 ? PROFILES.v8_2008 : PROFILES.v6_2020);
    const cyc = 120 / rpm,
      M = Math.max(10, Math.round(0.85 / cyc)),
      n = Math.round(M * cyc * sr),
      per = n / M;
    const exL = new Float32Array(n),
      exR = new Float32Array(n),
      inB = new Float32Array(n);
    const ang = P.ang,
      bank = P.bank,
      cvar = P.cylVar,
      pat = P.offPattern,
      C = P.cyl;
    const width = P.pulseW,
      rise = load ? P.riseOn : P.riseOff,
      dec = load ? P.decayOn : P.decayOff;
    const offCut = !load ? P.offCut : 0,
      popRate = !load ? P.popRate : 0;
    const invPer = 1 / per,
      pi = Math.PI;

    /* 每个循环逐缸生成：保证首尾严格周期衔接 */
    for (let m = 0; m < M; m++) {
      for (let c = 0; c < C; c++) {
        const cutThis = offCut > 0 && pat[c] === 1 && rngA() < offCut;
        const popThis = !load && !cutThis && rngA() < popRate;
        const t0 = (m + ang[c] + (rngA() - 0.5) * 0.001) * per;
        let A = cvar[c] * (1 + (rngA() - 0.5) * (load ? 0.07 : 0.24)) * (load ? 1.0 : 0.48);
        if (cutThis) A *= 0.16;
        if (popThis) A *= 2.25;
        const lenSamp = Math.min(n - 1, Math.ceil((width / C) * per));
        const i0 = Math.floor(t0),
          frac = t0 - i0;
        for (let k = 0; k < lenSamp; k++) {
          const u = (k - frac) * invPer * C;
          if (u < 0 || u >= width) continue;
          let p;
          if (u < rise) p = 0.5 - 0.5 * Math.cos((pi * u) / rise);
          else {
            const d = u - rise;
            const main = Math.exp(-d * dec);
            const scav = -0.1 * Math.sin(pi * Math.min(1, d / (width - rise))) * Math.exp(-d * 2.1);
            p = main + scav;
          }
          const turb = (rngA() - 0.5) * Math.abs(p) * (load ? 0.24 : 0.48);
          const v = (p + turb) * A;
          const idx = (((i0 + k) % n) + n) % n;
          if (bank[c] === 0) exL[idx] += v;
          else exR[idx] += v;
        }
        /* 进气空滤箱脉冲（与排气相差约半个循环，油门打开时增强） */
        if (load > 0.05) {
          const tIn = (m + ((ang[c] + 0.52) % 1)) * per,
            iIn = Math.floor(tIn),
            fIn = tIn - iIn;
          const lenIn = Math.min(n - 1, Math.ceil((1.05 / C) * per));
          const Ai = cvar[c] * P.intakeGain * load;
          for (let k = 0; k < lenIn; k++) {
            const u = (k - fIn) * invPer * C;
            if (u < 0 || u >= 1.05) continue;
            const s = Math.sin((pi * u) / 1.05);
            const idx = (((iIn + k) % n) + n) % n;
            inB[idx] += s * s * Ai;
          }
        }
      }
    }

    /* 双排气列固定长度波导 + 涡轮阻尼 + 固定共振峰；两遍收敛确保首尾无缝 */
    const y = new Float32Array(n),
      hL = new Float32Array(n),
      hR = new Float32Array(n);
    const d1L = Math.max(2, Math.round(sr * P.d1L * 0.001));
    const d1R = Math.max(2, Math.round(sr * P.d1R * 0.001));
    const d2 = Math.max(3, Math.round(sr * P.d2 * 0.001));
    const F = P.formants.map(([f, q, g]) => Object.assign(bqBand(f, q, sr), { g }));
    const Fi = P.intakeF.map(f => bqBand(f, 1.5, sr));
    const tAlpha = P.turbLP > 0 ? 1 - Math.exp((-2 * pi * P.turbLP) / sr) : 1;
    let tState = 0,
      lpL = 0,
      lpR = 0,
      dc = 0;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const aL = hL[(i - d1L + n) % n],
          bL = hL[(i - d2 + n) % n];
        const aR = hR[(i - d1R + n) % n],
          bR = hR[(i - d2 + n) % n];
        lpL += (aL - lpL) * (1 - P.pipeDamp);
        lpR += (aR - lpR) * (1 - P.pipeDamp);
        const vL = exL[i] + lpL * P.fb1 + bL * P.fb2;
        const vR = exR[i] + lpR * P.fb1 + bR * P.fb2;
        hL[i] = Math.max(-4, Math.min(4, vL));
        hR[i] = Math.max(-4, Math.min(4, vR));
        let sum = vL * 0.55 + vR * 0.49;
        if (P.turbLP > 0) {
          tState += (sum - tState) * tAlpha;
          const wg = P.wgMix * (load ? 1.0 : 0.3);
          sum = tState * (1 - wg * 0.45) + sum * (wg * 0.65);
        }
        let o;
        if (dryOnly) {
          o = sum + inB[i] * 0.6;
        } else {
          o = sum * 0.32;
          for (let j = 0; j < F.length; j++) o += bqTick(F[j], sum) * F[j].g * 0.95;
          const iv = inB[i];
          if (iv !== 0 || load > 0.05) {
            o += (bqTick(Fi[0], iv) * 0.85 + bqTick(Fi[1], iv) * 0.6 + iv * 0.22) * 0.8;
          }
        }
        const drv = load ? P.satDrive : P.satDrive * 0.65;
        o = Math.tanh(o * drv + P.asym * o * o * (o > 0 ? 0.5 : -0.18));
        dc += (o - dc) * 0.002;
        y[i] = o - dc;
      }
    }

    let rms = 0;
    for (let i = 0; i < n; i++) rms += y[i] * y[i];
    rms = Math.sqrt(rms / n) || 1e-4;
    const target = load ? 0.25 : 0.115,
      k = target / rms;
    for (let i = 0; i < n; i++) y[i] = G.clamp(y[i] * k, -1, 1);
    return y;
  };

  /* AudioWorklet 处理器源码（通过 Blob URL 加载，无需额外请求，支持任意子路径部署） */
  const WORKLET_CODE = `
class F1EngineProc extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    const sr = sampleRate;
    this.sr = sr;
    this.p = (opts && opts.processorOptions && opts.processorOptions.profile) || null;
    this.phase = 0;
    this.rpm = 7000; this.rpmT = 7000;
    this.thr = 0.2; this.thrT = 0.2;
    this.brk = 0; this.brkT = 0;
    this.red = 12600; this.idle = 4500;
    this.u = 0; this.uT = 0;
    this.gear = 1;
    this.boost = 0; this.boostT = 0;
    this.shiftCut = 0; this.popWait = 0;
    this.blipEnv = 0;
    this.popPulse = 0;
    this.limPhase = 0;
    this.seed = 2463534242;
    this.prevU = new Float32Array(8);
    this.cylMult = new Float32Array(8);
    this.cylMult.fill(1);
    this.cycIdx = 0;
    /* 双列排气波导延迟线（4096 采样足够 85ms @ 48kHz） */
    this.dMask = 4095;
    this.dL = new Float32Array(4096);
    this.dR = new Float32Array(4096);
    this.wIdx = 0;
    this.lpL = 0; this.lpR = 0;
    this.tStateL = 0; this.tStateR = 0;
    this.dcL = 0; this.dcR = 0;
    this.mechPh = 0;
    this.gearPh1 = 0; this.gearPh2 = 0;
    this.turbSpool = 0;
    this.turbPh = 0;
    this.mguPh = 0;
    this.initFilters();
    this.port.onmessage = e => {
      const m = e.data;
      if (!m) return;
      if (m.type === "set") {
        this.rpmT = m.rpm; this.thrT = m.thr; this.brkT = m.brk;
        this.red = m.red; this.idle = m.idle;
        this.uT = m.u; this.gear = m.gear; this.boostT = m.boost;
      } else if (m.type === "up") {
        this.shiftCut = 0.042;
        this.popWait = 0.025;
      } else if (m.type === "down") {
        this.blipEnv = 1.0;
        this.popPulse = Math.max(this.popPulse, 1.05);
      } else if (m.type === "profile") {
        this.p = m.profile;
        this.initFilters();
      }
    };
  }
  rnd() {
    let x = this.seed | 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.seed = x;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }
  mkBq(f, q) {
    const fc = Math.max(30, Math.min(this.sr * 0.42, f));
    const w = 2 * Math.PI * fc / this.sr;
    const al = Math.sin(w) / (2 * Math.max(0.45, q)), a0 = 1 + al;
    return { b0: al / a0, b2: -al / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
  }
  bq(f, x) {
    const y = f.b0 * x + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
    f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y;
    return y;
  }
  initFilters() {
    const P = this.p;
    if (!P) return;
    const sr = this.sr;
    this.fL = P.formants.map(([f, q, g]) => Object.assign(this.mkBq(f, q), { g }));
    this.fR = P.formants.map(([f, q, g]) => Object.assign(this.mkBq(f * 1.015, q), { g }));
    this.inF0 = this.mkBq(P.intakeF[0], 1.45);
    this.inF1 = this.mkBq(P.intakeF[1], 1.70);
    this.d1L = Math.max(2, Math.min(2000, sr * P.d1L * 0.001));
    this.d1R = Math.max(2, Math.min(2000, sr * P.d1R * 0.001));
    this.d2 = Math.max(4, Math.min(2500, sr * P.d2 * 0.001));
    this.tAlpha = P.turbLP > 0 ? 1 - Math.exp(-2 * Math.PI * P.turbLP / sr) : 1;
    this.gbBp = this.mkBq(2600, 1.3);
    this.mguBp = this.mkBq(1700, 0.9);
  }
  readDelay(buf, d) {
    const idx = this.wIdx - d;
    const i0 = Math.floor(idx), frac = idx - i0;
    const a = buf[i0 & this.dMask], b = buf[(i0 + 1) & this.dMask];
    return a + (b - a) * frac;
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || !out[0] || !this.p) return true;
    const oL = out[0], oR = out[1] || out[0], len = oL.length;
    const P = this.p, sr = this.sr, dt = 1 / sr, pi = Math.PI;
    const C = P.cyl, ang = P.ang, bank = P.bank, cvar = P.cylVar, pat = P.offPattern;
    const width = P.pulseW, satDrive = P.satDrive, asym = P.asym;
    const smFast = 1 - Math.exp(-70 * dt), smMed = 1 - Math.exp(-26 * dt);
    const gearRatios = [1.0, 1.12, 1.24, 1.34, 1.44, 1.53, 1.62, 1.70];

    for (let i = 0; i < len; i++) {
      this.rpm += (this.rpmT - this.rpm) * smFast;
      this.thr += (this.thrT - this.thr) * smFast;
      this.brk += (this.brkT - this.brk) * smMed;
      this.u += (this.uT - this.u) * smMed;
      this.boost += (this.boostT - this.boost) * smMed;

      /* 无缝升挡断火与再接合排气爆鸣 */
      let cutMul = 1.0;
      if (this.shiftCut > 0) {
        this.shiftCut -= dt;
        cutMul = 0.16;
      }
      if (this.popWait > 0) {
        this.popWait -= dt;
        if (this.popWait <= 0) this.popPulse = Math.max(this.popPulse, 1.25);
      }
      /* 降挡自动补油（auto-blip）：瞬时提高声学转速与进气蝴蝶阀开度 */
      let blip = this.blipEnv;
      if (blip > 0.001) {
        this.blipEnv *= Math.exp(-28 * dt);
      } else {
        blip = 0; this.blipEnv = 0;
      }

      const effRpm = Math.max(1800, this.rpm * (1 + blip * 0.105));
      const rn = Math.min(1.05, effRpm / Math.max(4000, this.red));
      const effThr = Math.max(this.thr * cutMul, blip * 0.88);

      /* 断油转速限制器：接近红线给油时约 28Hz 循环断缸 */
      let limCut = 1.0;
      if (this.rpm > this.red * 0.992 && this.thr > 0.35) {
        this.limPhase += 28 * dt;
        if (this.limPhase >= 1) this.limPhase -= 1;
        if (this.limPhase < 0.42) limCut = 0.20;
      }

      /* 曲轴相位步进（720° = 1.0） */
      this.phase += (effRpm / 120) * dt;
      if (this.phase >= 1) {
        this.phase -= 1;
        this.cycIdx++;
      }

      const rise = P.riseOff + (P.riseOn - P.riseOff) * effThr;
      const dec = P.decayOff + (P.decayOn - P.decayOff) * effThr;
      const offDecel = this.thr < 0.16 && effRpm > this.idle * 1.22 && blip < 0.15;

      let sL = 0, sR = 0, sIn = 0;
      for (let c = 0; c < C; c++) {
        let dp = this.phase - ang[c];
        if (dp < 0) dp += 1;
        const u = dp * C;

        /* 每缸每次重新过点火点，更新本周期燃烧波动 / 固定列收油断缸 / 排气回火 */
        if (u < this.prevU[c]) {
          let m = cvar[c] * (1 + this.rnd() * (effThr > 0.25 ? 0.04 : 0.14));
          if (offDecel && P.offCut > 0) {
            /* 真实 F1 ECU 断缸图谱：持续切断特定气缸列（如本田 RA621H 切右列 3 缸，形成强烈连贯的 1.5 阶+0.5 阶金属嘶哑回火） */
            if (pat[c] === 1 && (this.rnd() * 0.5 + 0.5) < P.offCut) {
              m *= 0.12;
            } else if ((this.cycIdx & 1) === 1 && c === 0 && P.offCut > 0.6) {
              m *= 0.35;
            } else if ((this.rnd() * 0.5 + 0.5) < P.popRate * (0.65 + 0.75 * rn)) {
              m *= 2.45;
            }
          }
          if (limCut < 0.5 && (c & 1) === 0) m *= 0.12;
          this.cylMult[c] = m;
        }
        this.prevU[c] = u;

        /* 排气吹扫脉冲（平滑 C1 上升沿 + 正压为主的指数膨胀 + 轻度负压扫气，保证主点火阶次强劲浑厚） */
        if (u < width) {
          let p;
          if (u < rise) p = 0.5 - 0.5 * Math.cos(pi * u / rise);
          else {
            const d = u - rise;
            const env = Math.exp(-d * dec);
            const scav = -0.10 * Math.sin(pi * Math.min(1, d / (width - rise))) * Math.exp(-d * 2.1);
            p = env + scav;
          }
          const loadAmp = (0.44 + 0.56 * effThr) * (0.72 + 0.28 * rn);
          const v = (p + this.rnd() * Math.abs(p) * (0.14 + 0.18 * (1 - effThr))) * this.cylMult[c] * loadAmp;
          if (bank[c] === 0) sL += v; else sR += v;
        }

        /* 进气空滤箱脉冲（油门踏板打开时直接响应） */
        let dpIn = dp - 0.52;
        if (dpIn < 0) dpIn += 1;
        const uIn = dpIn * C;
        if (uIn < 1.05) {
          const s = Math.sin(pi * uIn / 1.05);
          sIn += s * s * cvar[c];
        }
      }

      /* 换挡再接合 / 收油排气压力波直接打入排气管波导 */
      if (this.popPulse > 0.002) {
        const pop = this.popPulse * (0.75 + 0.40 * this.rnd());
        sL += pop * 0.90;
        sR += pop * 0.85;
        this.popPulse *= Math.exp(-90 * dt);
      }

      /* 固定长度双排气列波导（高频热阻尼） */
      const aL = this.readDelay(this.dL, this.d1L), bL = this.readDelay(this.dL, this.d2);
      const aR = this.readDelay(this.dR, this.d1R), bR = this.readDelay(this.dR, this.d2);
      this.lpL += (aL - this.lpL) * (1 - P.pipeDamp);
      this.lpR += (aR - this.lpR) * (1 - P.pipeDamp);
      const wL = Math.max(-4, Math.min(4, sL + this.lpL * P.fb1 + bL * P.fb2));
      const wR = Math.max(-4, Math.min(4, sR + this.lpR * P.fb1 + bR * P.fb2));
      this.dL[this.wIdx] = wL;
      this.dR[this.wIdx] = wR;
      this.wIdx = (this.wIdx + 1) & this.dMask;

      /* V6 涡轮声学阻尼 + 泄压阀旁通路径 */
      let eL = wL, eR = wR;
      if (P.turbLP > 0) {
        this.tStateL += (wL - this.tStateL) * this.tAlpha;
        this.tStateR += (wR - this.tStateR) * this.tAlpha;
        const wg = P.wgMix * (0.28 + 0.72 * effThr) * (0.5 + 0.5 * rn);
        eL = this.tStateL * (1 - wg * 0.45) + wL * (wg * 0.65);
        eR = this.tStateR * (1 - wg * 0.45) + wR * (wg * 0.65);
      }

      /* 固定频段排气管共振峰（谐波随转速扫过固定共振峰） */
      let fSumL = eL * 0.34, fSumR = eR * 0.34;
      for (let j = 0; j < this.fL.length; j++) {
        fSumL += this.bq(this.fL[j], eL) * this.fL[j].g;
        fSumR += this.bq(this.fR[j], eR) * this.fR[j].g;
      }

      /* 头顶进气空滤箱共鸣（居中，随油门开度线性呼应） */
      const inAmp = P.intakeGain * Math.pow(effThr, 0.72) * (0.45 + 0.55 * rn);
      const inSig = (this.bq(this.inF0, sIn) * 0.90 + this.bq(this.inF1, sIn) * 0.62 + sIn * 0.22) * inAmp;

      /* 曲轴与气门机械底噪 + 主点火阶次实体感（确保低中转也有坚实核心音高） */
      this.mechPh += (effRpm / 60) * (C * 0.5) * dt;
      if (this.mechPh >= 1) this.mechPh -= 1;
      const mech = (Math.sin(2 * pi * this.mechPh) * P.mechBase + Math.sin(4 * pi * this.mechPh) * (P.mechBase * 0.48)) * (0.38 + 0.62 * effThr) * (0.55 + 0.45 * rn);

      /* 直齿序列变速箱齿轮啮合啸叫（跟车速与挡位比跳变，收油减速时齿背受力更明显） */
      const gr = gearRatios[Math.max(0, Math.min(7, (this.gear | 0) - 1))];
      const gf = (180 + this.u * 29 * gr) * P.gearTone;
      this.gearPh1 += gf * dt; if (this.gearPh1 >= 1) this.gearPh1 -= 1;
      this.gearPh2 += gf * 2.003 * dt; if (this.gearPh2 >= 1) this.gearPh2 -= 1;
      const gRaw = Math.sin(2 * pi * this.gearPh1) * 0.72 + Math.sin(2 * pi * this.gearPh2) * 0.28;
      const gEnv = P.gearGain * Math.min(1, Math.max(0, (this.u - 6) / 42)) * (0.55 + 0.45 * (1 - this.thr) + 0.25 * this.brk);
      const gearSig = this.bq(this.gbBp, gRaw) * gEnv * 2.6;

      /* V6 涡轮高频叶片哨音 + MGU-K 电机声（全部经过平滑带通滤波，杜绝电子蜂鸣感） */
      let hybSig = 0;
      if (P.turbo) {
        const spTarget = effThr * (0.45 + 0.55 * rn);
        this.turbSpool += (spTarget - this.turbSpool) * (spTarget > this.turbSpool ? 2.8 : 1.7) * dt;
        const tf = (3100 + 4900 * this.turbSpool) * (P.turbPitch || 1);
        this.turbPh += tf * dt; if (this.turbPh >= 1) this.turbPh -= 1;
        hybSig += Math.sin(2 * pi * this.turbPh) * P.turbGain * (0.20 + 0.80 * this.turbSpool);

        const mguActive = this.boost > 0.1 ? 1.0 : (this.brk > 0.2 && this.u > 18 ? 0.62 : (effThr > 0.65 && this.u > 35 ? 0.18 : 0));
        const mf = this.boost > 0.1 ? (520 + this.u * 18.5) : (360 + this.u * 15.5);
        this.mguPh += mf * dt; if (this.mguPh >= 1) this.mguPh -= 1;
        const mRaw = Math.sin(2 * pi * this.mguPh) * 0.65 + Math.sin(5 * pi * this.mguPh) * 0.28;
        hybSig += this.bq(this.mguBp, mRaw) * P.mguGain * mguActive * 1.9;
      }

      /* 立体声合成（左排气偏左、右排气偏右、进气箱与机械件居中）+ 排气管非线性饱和 + 直流消除 */
      let mixL = fSumL * 0.57 + fSumR * 0.43 + inSig + mech;
      let mixR = fSumR * 0.57 + fSumL * 0.43 + inSig + mech;
      const drv = satDrive * (0.62 + 0.38 * effThr);
      mixL = Math.tanh(mixL * drv + asym * mixL * mixL * (mixL > 0 ? 0.45 : -0.15));
      mixR = Math.tanh(mixR * drv + asym * mixR * mixR * (mixR > 0 ? 0.45 : -0.15));

      this.dcL += (mixL - this.dcL) * 0.0025;
      this.dcR += (mixR - this.dcR) * 0.0025;
      mixL = (mixL - this.dcL) * 0.58 + gearSig + hybSig;
      mixR = (mixR - this.dcR) * 0.58 + gearSig + hybSig;

      /* 轻度整体动态压限避免过载削波 */
      oL[i] = Math.tanh(mixL * P.outGain) * 0.82;
      oR[i] = Math.tanh(mixR * P.outGain) * 0.82;
    }
    return true;
  }
}
registerProcessor("f1-engine-proc", F1EngineProc);
`;

  class Audio {
    constructor() {
      this.ctx = null;
      this.on = true;
      this.vol = 1;
      this.ready = false;
      this.awState = "idle"; // idle | loading | ready | fail
      this.awPromise = null;
      this._tok = 0;
      this._unlocked = false;
      this.bgmVol = 0.7;
      this.bgmMuted = false;
      this.bgmManifest = null;
      this._bgmManifestReq = false;
      this._bgmManifestPromise = null;
      this.bgmCustomUrl = "";
      this.bgmCustomName = "";
      this.bgmCustomSaved = false;
      this._bgmCustomSeq = 0;
      this._bgmSavedReq = false;
      this._bgmSavedPromise = null;
      this.bgmEl = null;
      this.bgmSrc = "";
      this.bgmScene = "menu";
      this.bgmDuck = 1;
      this.bgmDuckT = 0;
      this._bgmCurVol = 0;
    }

    /* 必须在用户手势事件里调用 */
    unlock() {
      const first = !this._unlocked;
      this._unlocked = true;
      if (!this.ctx) {
        const C = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (C) {
          try {
            this.ctx = new C({ latencyHint: "interactive" });
          } catch (e) {}
        }
        if (this.ctx) {
          const c = this.ctx;

          this.master = c.createGain();
          this.master.gain.value = 0;

          /* 柔和母线压限，防止撞墙/爆胎/高转叠音刺耳破音 */
          const comp = c.createDynamicsCompressor();
          comp.threshold.value = -12;
          comp.knee.value = 14;
          comp.ratio.value = 4.5;
          comp.attack.value = 0.003;
          comp.release.value = 0.14;
          this.master.connect(comp);
          comp.connect(c.destination);

          /* UI/无线电/欢呼独立子总线：结算弹层出现时可淡出车辆噪声而保留夺冠欢呼 */
          this.uiBus = c.createGain();
          this.uiBus.gain.value = 1;
          this.uiBus.connect(this.master);

          /* 2 秒立体声粉/白混合噪声底缓冲 */
          const len = Math.max(1024, Math.floor(c.sampleRate * 2));
          const nb = (this.nbuf = c.createBuffer(1, len, c.sampleRate));
          const d = nb.getChannelData(0);
          let b0 = 0,
            b1 = 0;
          for (let i = 0; i < len; i++) {
            const w = Math.random() * 2 - 1;
            b0 = b0 * 0.96 + w * 0.04;
            b1 = b1 * 0.992 + w * 0.008;
            d[i] = G.clamp(w * 0.5 + b0 * 1.9 + b1 * 1.6, -1, 1);
          }

          /* 45ms 座舱/头盔短脉冲响应（如果浏览器支持 ConvolverNode） */
          if (typeof c.createConvolver === "function") {
            try {
              const irLen = Math.max(256, Math.floor(c.sampleRate * 0.048));
              const ir = c.createBuffer(2, irLen, c.sampleRate);
              for (let ch = 0; ch < 2; ch++) {
                const chd = ir.getChannelData(ch);
                const r = G.rng(ch ? 913 : 421);
                chd[0] = 0.65;
                /* 早期碳纤座舱壁反射（2ms, 5ms, 11ms, 19ms）+ 柔和头盔吸音尾音 */
                const taps = ch ? [0.0024, 0.0059, 0.0118, 0.0195] : [0.0021, 0.0054, 0.0112, 0.0188];
                for (let k = 0; k < taps.length; k++) {
                  const idx = Math.min(irLen - 1, Math.floor(taps[k] * c.sampleRate));
                  chd[idx] += (0.34 / (k + 1)) * (k & 1 ? -1 : 1);
                }
                for (let i = 1; i < irLen; i++) {
                  const t = i / irLen;
                  chd[i] += (r() * 2 - 1) * Math.exp(-t * 6.5) * 0.09;
                }
              }
              this.irBuf = ir;
            } catch (e) {
              this.irBuf = null;
            }
          }

          /* 预加载 AudioWorklet 引擎模块 */
          if (
            c.audioWorklet &&
            typeof c.audioWorklet.addModule === "function" &&
            typeof AudioWorkletNode === "function" &&
            typeof Blob === "function" &&
            globalThis.URL &&
            typeof URL.createObjectURL === "function"
          ) {
            this.awState = "loading";
            try {
              const blob = new Blob([WORKLET_CODE], { type: "application/javascript" });
              const url = URL.createObjectURL(blob);
              this.awPromise = c.audioWorklet
                .addModule(url)
                .then(() => {
                  URL.revokeObjectURL(url);
                  this.awState = "ready";
                })
                .catch(() => {
                  URL.revokeObjectURL(url);
                  this.awState = "fail";
                });
            } catch (e) {
              this.awState = "fail";
            }
          } else {
            this.awState = "fail";
          }
        }
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      if (first && !this._bgmManifestReq) this.loadBgmManifest();
      if (first && !this._bgmSavedReq) this.loadSavedBgm();
      this.syncBgm();
    }

    noise(type, f, q, dest, panVal) {
      const c = this.ctx,
        s = c.createBufferSource();
      s.buffer = this.nbuf;
      s.loop = true;
      const bq = c.createBiquadFilter();
      bq.type = type;
      bq.frequency.value = f;
      bq.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      let pan = null;
      s.connect(bq);
      bq.connect(g);
      if (panVal != null && typeof c.createStereoPanner === "function") {
        pan = c.createStereoPanner();
        pan.pan.value = G.clamp(panVal, -0.95, 0.95);
        g.connect(pan);
        pan.connect(dest || this.bus);
      } else {
        g.connect(dest || this.bus);
      }
      s.start(0, Math.random());
      this.nodes.push(s);
      return { s, bq, g, pan };
    }

    getCache(prof) {
      const c = this.ctx,
        sr = Math.min(c.sampleRate, 32000),
        key = prof.id;
      this.cache = this.cache || {};
      if (!this.cache[key]) {
        const cyl = prof.cyl;
        const an = cyl === 8 ? [7500, 10500, 13500, 16000, 18500] : [5200, 7000, 8800, 10500, 12200];
        const off = cyl === 8 ? [8000, 13000, 17500] : [5500, 8500, 11500];
        const mk = (r, l, dry) => {
          const y = G.synthEngine(cyl, r, l, sr, prof.id, dry);
          const b = c.createBuffer(1, y.length, sr);
          b.getChannelData(0).set(y);
          return { rpm: r, b };
        };
        /* 对手车用完整共振峰采样，回退玩家引擎用干激励采样 + 实时固定共振峰滤波器 */
        this.cache[key] = {
          on: an.map(r => mk(r, 1, true)),
          off: off.map(r => mk(r, 0, true)),
          opp: mk(cyl === 8 ? 13500 : 8800, 1, false),
        };
      }
      return this.cache[key];
    }

    /* 建立引擎后级：头盔听感 EQ（单壳体低频体震 + 防疲劳中高频微凹 + 动态油门低通）+ 轻度座舱声学空间 */
    buildEngineChain(prof) {
      const c = this.ctx;
      const inG = c.createGain();
      inG.gain.value = 1;

      const warm = c.createBiquadFilter();
      warm.type = "peaking";
      warm.frequency.value = prof.warmF;
      warm.Q.value = 0.85;
      warm.gain.value = prof.warmG;

      const scoop = c.createBiquadFilter();
      scoop.type = "peaking";
      scoop.frequency.value = 3200;
      scoop.Q.value = 1.05;
      scoop.gain.value = prof.helmetScoop;

      const lp = (this.lp = c.createBiquadFilter());
      lp.type = "lowpass";
      lp.frequency.value = prof.lpMin + prof.lpSpan * 0.5;
      lp.Q.value = 0.55;

      const eg = (this.eg = c.createGain());
      eg.gain.value = 1.05;

      inG.connect(warm);
      warm.connect(scoop);
      scoop.connect(lp);
      lp.connect(eg);
      eg.connect(this.bus);

      /* 轻度座舱/头盔早期反射，让引擎定位在脑后而非贴在耳膜上 */
      if (this.irBuf && typeof c.createConvolver === "function") {
        try {
          const conv = c.createConvolver();
          conv.buffer = this.irBuf;
          const wetG = c.createGain();
          wetG.gain.value = 0.14;
          eg.connect(conv);
          conv.connect(wetG);
          wetG.connect(this.bus);
          this.extraNodes.push(conv, wetG);
        } catch (e) {}
      }
      return inG;
    }

    /* 回退引擎（用于不支持 AudioWorklet 的环境）：干激励循环 → 实时固定共振峰组（不再随 playbackRate 变调！） */
    attachFallbackEngine(prof, engIn) {
      const c = this.ctx,
        K = this.getCache(prof);
      const fbBus = (this.fbBus = c.createGain());
      fbBus.gain.value = 1;
      /* 并联固定共振峰滤波器组 */
      const dryG = c.createGain();
      dryG.gain.value = 0.3;
      fbBus.connect(dryG);
      dryG.connect(engIn);
      for (const [f, q, g] of prof.formants) {
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = Math.min(c.sampleRate * 0.44, f);
        bp.Q.value = q;
        const fg = c.createGain();
        fg.gain.value = g * 1.1;
        fbBus.connect(bp);
        bp.connect(fg);
        fg.connect(engIn);
      }
      const lay = l =>
        l.map(q => {
          const s = c.createBufferSource();
          s.buffer = q.b;
          s.loop = true;
          const g = c.createGain();
          g.gain.value = 0;
          s.connect(g);
          g.connect(fbBus);
          s.start(0, Math.random() * q.b.duration * 0.5);
          this.nodes.push(s);
          return { s, g, rpm: q.rpm };
        });
      this.onL = lay(K.on);
      this.offL = lay(K.off);

      /* 回退模式下的直齿变速箱/涡轮/MGU-K（全部带通滤波，无生硬方/锯齿波） */
      const mkOsc = (type, f, bpF, bpQ) => {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = f;
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = bpF;
        bp.Q.value = bpQ;
        const g = c.createGain();
        g.gain.value = 0;
        o.connect(bp);
        bp.connect(g);
        g.connect(this.bus);
        o.start();
        this.nodes.push(o);
        return { o, g, bp };
      };
      this.gearW = mkOsc("triangle", 1800, 2600, 1.2);
      this.turbo = prof.turbo ? mkOsc("sine", 3600, 4800, 0.9) : null;
      this.mgu = prof.mgu ? mkOsc("triangle", 600, 1700, 0.9) : null;
    }

    /* 挂载实时 AudioWorklet 引擎并平滑接管（如有回退节点则淡出） */
    attachWorkletEngine(prof, engIn, tok) {
      const c = this.ctx;
      if (tok !== this._tok || !this.ready) return false;
      try {
        const wn = new AudioWorkletNode(c, "f1-engine-proc", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { profile: prof },
        });
        const wg = c.createGain();
        wg.gain.value = 0.001;
        wn.connect(wg);
        wg.connect(engIn);
        const t = c.currentTime;
        wg.gain.setTargetAtTime(1.0, t, 0.03);
        this.worklet = wn;
        this.workletG = wg;
        this.extraNodes.push(wn, wg);
        if (this.fbBus) {
          this.fbBus.gain.setTargetAtTime(0, t, 0.03);
        }
        return true;
      } catch (e) {
        this.awState = "fail";
        return false;
      }
    }

    start(race) {
      if (!this.ctx) return;
      this.stop();
      const c = this.ctx,
        tok = ++this._tok;
      this.nodes = [];
      this.extraNodes = [];
      this.cheerNodes = [];
      this.bus = c.createGain();
      this.bus.gain.value = 1;
      this.bus.connect(this.master);
      this.race = race;
      const prof = (this.prof = profileFor(race));
      this.worklet = null;
      this.workletG = null;
      this.fbBus = null;
      this.onL = null;
      this.offL = null;
      this.gearW = null;
      this.turbo = null;
      this.mgu = null;

      /* 主引擎链 */
      const engIn = (this.engIn = this.buildEngineChain(prof));
      if (this.awState === "ready") {
        if (!this.attachWorkletEngine(prof, engIn, tok)) {
          this.attachFallbackEngine(prof, engIn);
        }
      } else {
        this.attachFallbackEngine(prof, engIn);
        if (this.awState === "loading" && this.awPromise) {
          this.awPromise.then(() => {
            if (this.awState === "ready" && tok === this._tok && this.ready) {
              this.attachWorkletEngine(prof, engIn, tok);
            }
          });
        }
      }

      /* 涡轮进气气流呼啸（宽频带通，与引擎线程的涡轮叶片音叠加，更有真实空气压迫感） */
      this.turbAir = prof.turbo ? this.noise("bandpass", 4200, 1.9) : null;

      /* 空气动力学风噪（低中频座舱乱流 + 高频头盔风切） */
      this.wind = this.noise("bandpass", 380, 0.55);
      this.windHi = this.noise("bandpass", 2800, 0.9);

      /* 干地轮胎抓地撕扯/尖叫（带左右侧向负载声像）+ 碳陶刹车高频摩擦声 */
      this.tyre = this.noise("bandpass", 880, 4.2, null, 0);
      this.tyre2 = this.noise("bandpass", 1620, 6.2, null, 0);
      this.brakeSq = this.noise("bandpass", 3400, 8.5);

      /* 路面滚动低频 + 路外碎石/草皮拍打底盘声 */
      this.road = this.noise("lowpass", 195, 0.65);
      this.gravel = this.noise("bandpass", 2600, 0.9);

      /* 雨战：头盔面罩雨点 + 轮胎排水巨响/前车水雾轰鸣 */
      this.rainN = race.L.wet ? this.noise("highpass", 2500, 0.45) : null;
      this.splash = race.L.wet ? this.noise("bandpass", 950, 0.55) : null;

      /* 路肩：柔和正弦/三角脉动 + 立体声偏移（不再与爆胎混用） */
      this.kerb = this.noise("lowpass", 145, 1.3, null, 0);
      const kam = c.createOscillator();
      kam.type = "triangle";
      kam.frequency.value = 34;
      const kag = c.createGain();
      kag.gain.value = 0;
      kam.connect(kag);
      kag.connect(this.kerb.g.gain);
      kam.start();
      this.nodes.push(kam);
      this.kam = kam;
      this.kag = kag;

      /* 2020 银石左前轮爆胎专属层（偏左声像 -0.68）：橡胶胎皮按车轮转角周期甩打 + 散架后合金轮辋刮地火花 */
      this.flatSlap = race.L.id === "gb20" ? this.noise("bandpass", 210, 1.4, null, -0.68) : null;
      this.flatScrape = race.L.id === "gb20" ? this.noise("bandpass", 3600, 1.8, null, -0.68) : null;
      this._flatWheel = 0;

      /* 多车 3D 多普勒对手引擎（最多 3 辆，按 car.id 稳定绑定避免声源瞬移跳变） */
      const K = this.getCache(prof);
      const oppCount = Math.min(3, Math.max(1, race.cars.length));
      this.opps = [];
      for (let i = 0; i < oppCount; i++) {
        const os = c.createBufferSource();
        os.buffer = K.opp.b;
        os.loop = true;
        const ol = c.createBiquadFilter();
        ol.type = "lowpass";
        ol.frequency.value = 3200;
        const og = c.createGain();
        og.gain.value = 0;
        const pan = typeof c.createStereoPanner === "function" ? c.createStereoPanner() : null;
        os.connect(ol);
        ol.connect(og);
        if (pan) {
          og.connect(pan);
          pan.connect(this.bus);
        } else og.connect(this.bus);
        os.start(0, i * 0.23 + 0.05);
        this.nodes.push(os);
        this.opps.push({ s: os, g: og, l: ol, pan, rpm: K.opp.rpm, id: null });
      }

      /* 内部状态 */
      this.sp = 0;
      this.prevThr = 0;
      this.flutterCd = 0;
      this.ready = true;
      this.updateMaster(0.22);
    }

    stop() {
      this._tok++;
      if (this.nodes) {
        for (const n of this.nodes) {
          try {
            n.stop();
            n.disconnect();
          } catch (e) {}
        }
      }
      if (this.extraNodes) {
        for (const n of this.extraNodes) {
          try {
            n.disconnect();
          } catch (e) {}
        }
      }
      if (this.cheerNodes) {
        for (const n of this.cheerNodes) {
          try {
            n.stop();
            n.disconnect();
          } catch (e) {}
        }
      }
      if (this.bus) {
        try {
          this.bus.disconnect();
        } catch (e) {}
      }
      this.nodes = null;
      this.extraNodes = null;
      this.cheerNodes = null;
      this.bus = null;
      this.worklet = null;
      this.fbBus = null;
      this.ready = false;
      this.paused = false;
      this.bgmDuck = 1;
      this.bgmDuckT = 0;
    }

    targetGain() {
      return this.on ? G.clamp(this.vol, 0, 1) * 0.88 : 0;
    }

    updateMaster(tc) {
      if (!this.ctx || !this.master) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.targetGain(), t, tc || 0.05);
    }

    setVolume(v) {
      this.vol = G.clamp(v, 0, 1);
      this.on = this.vol > 0.001;
      if (this.ctx && !this.paused) this.updateMaster(0.05);
    }

    mute(m) {
      this.on = !m;
      if (this.ctx && !this.paused) this.updateMaster(0.05);
    }

    /* ---------- 背景音乐（manifest.json + 本地自选文件 + 无线电/暂停自动闪避） ---------- */
    loadBgmManifest() {
      this._bgmManifestReq = true;
      if (this._bgmManifestPromise) return this._bgmManifestPromise;
      if (typeof fetch !== "function") {
        this._bgmManifestPromise = Promise.resolve(null);
        return this._bgmManifestPromise;
      }
      const url = (G.BASE || "") + "bgm/manifest.json";
      this._bgmManifestPromise = fetch(url)
        .then(r => (r && r.ok ? r.json() : null))
        .then(m => {
          if (m && typeof m === "object") {
            this.bgmManifest = m;
            if (this._unlocked) this.syncBgm();
          }
          return this.bgmManifest;
        })
        .catch(() => null);
      return this._bgmManifestPromise;
    }

    hasManifestBgm() {
      const m = this.bgmManifest;
      if (!m || typeof m !== "object") return false;
      if ((typeof m.menu === "string" && m.menu.trim()) || (typeof m.race === "string" && m.race.trim())) return true;
      if (m.levels && typeof m.levels === "object") {
        for (const k in m.levels) {
          if (typeof m.levels[k] === "string" && m.levels[k].trim()) return true;
        }
      }
      return false;
    }

    resolveBgm(scene) {
      if (this.bgmCustomUrl) return this.bgmCustomUrl;
      const m = this.bgmManifest;
      if (!m || typeof m !== "object") return "";
      const sc = scene || this.bgmScene || "menu";
      let raw = sc === "menu" ? m.menu || m.race || "" : (m.levels && m.levels[sc]) || m.race || m.menu || "";
      raw = typeof raw === "string" ? raw.trim() : "";
      if (!raw) return "";
      if (/^(blob:|data:|https?:|\/)/i.test(raw)) return raw;
      const base = G.BASE || "";
      return raw.startsWith("bgm/") ? base + raw : base + "bgm/" + raw;
    }

    setBgmScene(scene) {
      this.bgmScene = scene || "menu";
      this.syncBgm();
    }

    setBgmVolume(v) {
      this.bgmVol = G.clamp(v, 0, 1);
      this.syncBgm();
    }

    _openBgmDb() {
      const idb = globalThis.indexedDB;
      if (!idb || typeof idb.open !== "function") return Promise.resolve(null);
      return new Promise(resolve => {
        try {
          const req = idb.open("lastkm.bgm.v1", 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains("tracks")) db.createObjectStore("tracks");
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
          req.onblocked = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    }

    _readSavedBgm() {
      return this._openBgmDb().then(db => {
        if (!db) return null;
        return new Promise(resolve => {
          try {
            const tx = db.transaction("tracks", "readonly");
            const req = tx.objectStore("tracks").get("custom");
            req.onsuccess = () => {
              try {
                db.close();
              } catch (e) {}
              resolve(req.result || null);
            };
            req.onerror = () => {
              try {
                db.close();
              } catch (e) {}
              resolve(null);
            };
          } catch (e) {
            try {
              db.close();
            } catch (q) {}
            resolve(null);
          }
        });
      });
    }

    _writeSavedBgm(file) {
      const readBuf = () => {
        if (typeof file.arrayBuffer === "function") return file.arrayBuffer();
        if (typeof FileReader === "function") {
          return new Promise((ok, no) => {
            const fr = new FileReader();
            fr.onload = () => ok(fr.result);
            fr.onerror = () => no(fr.error);
            fr.readAsArrayBuffer(file);
          });
        }
        return Promise.reject(new Error("no reader"));
      };
      return Promise.all([this._openBgmDb(), readBuf()])
        .then(([db, data]) => {
          if (!db || !data) {
            if (db)
              try {
                db.close();
              } catch (e) {}
            return false;
          }
          return new Promise(resolve => {
            try {
              const tx = db.transaction("tracks", "readwrite");
              tx.objectStore("tracks").put({ name: file.name || "本地音乐", type: file.type || "", data }, "custom");
              tx.oncomplete = () => {
                try {
                  db.close();
                } catch (e) {}
                resolve(true);
              };
              tx.onerror = () => {
                try {
                  db.close();
                } catch (e) {}
                resolve(false);
              };
              tx.onabort = () => {
                try {
                  db.close();
                } catch (e) {}
                resolve(false);
              };
            } catch (e) {
              try {
                db.close();
              } catch (q) {}
              resolve(false);
            }
          });
        })
        .catch(() => false);
    }

    _deleteSavedBgm() {
      return this._openBgmDb()
        .then(db => {
          if (!db) return;
          return new Promise(resolve => {
            try {
              const tx = db.transaction("tracks", "readwrite");
              tx.objectStore("tracks").delete("custom");
              tx.oncomplete =
                tx.onerror =
                tx.onabort =
                  () => {
                    try {
                      db.close();
                    } catch (e) {}
                    resolve();
                  };
            } catch (e) {
              try {
                db.close();
              } catch (q) {}
              resolve();
            }
          });
        })
        .catch(() => {});
    }

    loadSavedBgm() {
      this._bgmSavedReq = true;
      if (this._bgmSavedPromise) return this._bgmSavedPromise;
      const seq = this._bgmCustomSeq;
      this._bgmSavedPromise = this._readSavedBgm()
        .then(rec => {
          const U = globalThis.URL;
          if (
            !rec ||
            !rec.data ||
            seq !== this._bgmCustomSeq ||
            this.bgmCustomUrl ||
            !U ||
            typeof U.createObjectURL !== "function" ||
            typeof Blob !== "function"
          ) {
            return false;
          }
          try {
            const blob = new Blob([rec.data], { type: rec.type || "" });
            this.bgmCustomUrl = U.createObjectURL(blob);
            this.bgmCustomName = rec.name || "本地音乐";
            this.bgmCustomSaved = true;
            if (this._unlocked) this.syncBgm();
            return true;
          } catch (e) {
            return false;
          }
        })
        .catch(() => false);
      return this._bgmSavedPromise;
    }

    setCustomBgm(file) {
      const U = globalThis.URL,
        seq = ++this._bgmCustomSeq;
      if (this.bgmCustomUrl && U && typeof U.revokeObjectURL === "function") {
        try {
          U.revokeObjectURL(this.bgmCustomUrl);
        } catch (e) {}
      }
      this.bgmCustomUrl = "";
      this.bgmCustomName = "";
      this.bgmCustomSaved = false;
      if (!file) {
        this.syncBgm();
        return this._deleteSavedBgm().then(() => false);
      }
      if (U && typeof U.createObjectURL === "function") {
        this.bgmCustomUrl = U.createObjectURL(file);
        this.bgmCustomName = file.name || "本地音乐";
      }
      this.syncBgm();
      return this._writeSavedBgm(file).then(ok => {
        if (seq === this._bgmCustomSeq) this.bgmCustomSaved = !!ok;
        return !!ok;
      });
    }

    duckBgm(factor, dur) {
      const f = G.clamp(factor == null ? 0.32 : factor, 0.05, 1);
      this.bgmDuck = Math.min(this.bgmDuck, f);
      this.bgmDuckT = Math.max(this.bgmDuckT, dur == null ? 2.4 : dur);
    }

    bgmTargetVol() {
      return this.bgmMuted || this.bgmVol <= 0.001 ? 0 : G.clamp(this.bgmVol * 0.55 * (this.paused ? 0.45 : 1) * this.bgmDuck, 0, 1);
    }

    syncBgm() {
      if (typeof globalThis.Audio !== "function") return;
      const effVol = this.bgmTargetVol();
      const url = this.resolveBgm(this.bgmScene);
      if (!url || effVol <= 0.001) {
        if (!url) this.bgmSrc = "";
        this._bgmCurVol = 0;
        if (this.bgmEl) {
          this.bgmEl.volume = 0;
          try {
            if (!this.bgmEl.paused) this.bgmEl.pause();
          } catch (e) {}
        }
        return;
      }
      if (!this.bgmEl) {
        this.bgmEl = new globalThis.Audio();
        this.bgmEl.loop = true;
        this.bgmEl.preload = "auto";
      }
      const changed = url !== this.bgmSrc;
      if (changed) {
        this.bgmSrc = url;
        this.bgmEl.src = url;
        this._bgmCurVol = 0;
        this.bgmEl.volume = 0;
      }
      if (!this.ready || this.paused) {
        this._bgmCurVol = effVol;
        this.bgmEl.volume = effVol;
      }
      if (this._unlocked && (changed || this.bgmEl.paused)) {
        try {
          const p = this.bgmEl.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch (e) {}
      }
    }

    /* keepUI=true 时只淡出车辆声、保留冲线后的观众欢呼与结算音效 */
    pause(p, keepUI) {
      this.paused = !!p;
      this.syncBgm();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (p && keepUI && this.bus) {
        this.bus.gain.setTargetAtTime(0, t, 0.28);
        this.updateMaster(0.08);
      } else {
        if (this.bus) this.bus.gain.setTargetAtTime(p ? 0 : 1, t, 0.06);
        this.master.gain.setTargetAtTime(p ? 0 : this.targetGain(), t, 0.06);
      }
    }

    static mix(L, rpm) {
      const w = L.map(() => 0);
      if (rpm <= L[0].rpm) w[0] = 1;
      else if (rpm >= L[L.length - 1].rpm) w[L.length - 1] = 1;
      else {
        for (let i = 0; i < L.length - 1; i++) {
          if (rpm >= L[i].rpm && rpm < L[i + 1].rpm) {
            const t = (rpm - L[i].rpm) / (L[i + 1].rpm - L[i].rpm);
            w[i] = Math.cos((t * Math.PI) / 2);
            w[i + 1] = Math.sin((t * Math.PI) / 2);
          }
        }
      }
      return w;
    }

    /* counting=true 表示处于起跑 3-2-1 倒计时，引擎保持动态滚跑负载而非死寂滑行 */
    update(dt, counting) {
      const dtSafe = Math.max(0, Math.min(0.1, dt || 0));
      if (this.bgmDuckT > 0) {
        this.bgmDuckT = Math.max(0, this.bgmDuckT - dtSafe);
      } else if (this.bgmDuck < 1) {
        this.bgmDuck = G.damp(this.bgmDuck, 1, 3.2, dtSafe);
        if (this.bgmDuck > 0.995) this.bgmDuck = 1;
      }
      if (this.bgmEl && !this.paused) {
        const target = this.bgmTargetVol();
        this._bgmCurVol = G.damp(this._bgmCurVol, target, target < this._bgmCurVol ? 10 : 4.5, dtSafe);
        if (Math.abs(this._bgmCurVol - target) < 0.002) this._bgmCurVol = target;
        this.bgmEl.volume = G.clamp(this._bgmCurVol, 0, 1);
        if (target <= 0.001 && this._bgmCurVol <= 0.002) {
          try {
            if (!this.bgmEl.paused) this.bgmEl.pause();
          } catch (e) {}
        }
      }
      if (!this.ready || !this.race) return;
      const R = this.race,
        P = R.P,
        c = this.ctx,
        t = c.currentTime,
        prof = this.prof;
      const maxF = Math.min(c.sampleRate * 0.45, 16500);
      const set = (p, v, k) => p.setTargetAtTime(isFinite(v) ? v : 0, t, Math.max(0.005, k || 0.025));
      const setF = (p, f, k) => set(p, G.clamp(f, 25, maxF), k);

      const rpm = G.clamp(P.rpm, prof.cyl === 8 ? 3500 : 3000, P.sp.red * 1.05);
      const rn = G.clamp(rpm / P.sp.red, 0.2, 1.05);
      const cut = P.shiftT > 0 ? 0.14 : 1;
      /* 倒计时阶段保持滚跑跟油负载（带细微油门呼吸），不再发呆断油 */
      const thrRaw = counting ? 0.42 + 0.06 * Math.sin(t * 7.5) : P.thr;
      const th = G.clamp(thrRaw * cut, 0, 1);
      const dyn = !!R.L.sprint,
        wet = dyn ? R.wet > 0.25 : R.L.wet;

      /* 推送物理参数至 AudioWorklet 线程 */
      if (this.worklet) {
        this.worklet.port.postMessage({
          type: "set",
          rpm,
          thr: thrRaw,
          brk: P.brk,
          red: P.sp.red,
          idle: P.sp.idle,
          u: P.u,
          gear: P.gear,
          boost: P.boost ? 1 : 0,
        });
      }

      /* 回退采样管线同步（若 AudioWorklet 尚未接管或不可用） */
      if (this.onL && !this.worklet) {
        const a = Audio.mix(this.onL, rpm),
          b = Audio.mix(this.offL, rpm);
        this.onL.forEach((l, i) => {
          set(l.s.playbackRate, G.clamp(rpm / l.rpm, 0.3, 2.5), 0.012);
          set(l.g.gain, a[i] * (0.12 + 0.88 * th) * (0.58 + 0.42 * rn) * 0.95, 0.02);
        });
        this.offL.forEach((l, i) => {
          set(l.s.playbackRate, G.clamp(rpm / l.rpm, 0.3, 2.5), 0.012);
          set(l.g.gain, b[i] * (1 - th) * 1.05, 0.03);
        });
        if (this.gearW) {
          setF(this.gearW.o.frequency, P.u * 36 + 150);
          set(this.gearW.g.gain, prof.gearGain * G.smooth(6, 48, P.u) * (0.55 + 0.45 * (1 - th)));
        }
        if (this.turbo) {
          setF(this.turbo.o.frequency, 2800 + 4800 * this.sp * (0.5 + 0.5 * rn));
          set(this.turbo.g.gain, prof.turbGain * this.sp + 0.002);
        }
        if (this.mgu) {
          setF(this.mgu.o.frequency, P.boost ? 520 + P.u * 18 : 360 + P.u * 15);
          set(this.mgu.g.gain, P.boost ? prof.mguGain : P.brk > 0.25 && P.u > 20 ? prof.mguGain * 0.6 : 0, 0.04);
        }
      }

      /* 头盔声学低通随油门与转速动态打开 */
      setF(this.lp.frequency, prof.lpMin + prof.lpSpan * (0.18 + 0.82 * th) * (0.35 + 0.65 * rn), 0.035);

      /* 涡轮增压压力追踪 + 宽频进气气流 + 松油泄压阀喘振 */
      if (prof.turbo) {
        const spTarget = th * (0.45 + 0.55 * rn);
        this.sp = G.damp(this.sp || 0, spTarget, spTarget > this.sp ? 2.8 : 1.9, dt);
        if (this.turbAir) {
          setF(this.turbAir.bq.frequency, 3200 + 4400 * this.sp, 0.04);
          set(this.turbAir.g.gain, 0.048 * this.sp * this.sp * (0.4 + 0.6 * th), 0.04);
        }
        this.flutterCd = Math.max(0, (this.flutterCd || 0) - dt);
        if (!counting && this.prevThr > 0.65 && thrRaw < 0.22 && this.sp > 0.52 && this.flutterCd <= 0) {
          this.flutterCd = 0.55;
          this.wastegateFlutter(this.sp * (prof.flutter || 0.8));
        }
      }
      this.prevThr = thrRaw;

      /* 双层空气动力学风噪 + 尾流乱流抖动 */
      const q = G.clamp(P.u / 92, 0, 1.25);
      const towBuff = 1 + (P.tow || 0) * (0.28 + 0.14 * Math.sin(t * 23));
      set(this.wind.g.gain, 0.26 * q * q * towBuff);
      setF(this.wind.bq.frequency, 240 + 680 * q);
      set(this.windHi.g.gain, 0.065 * q * q * q * towBuff);
      setF(this.windHi.bq.frequency, 2200 + 2600 * q);

      /* 干/湿胎噪 + 锁死尖叫 + 碳陶刹车摩擦声 */
      const sl = G.smooth(0.75, 1.48, P.slide) * G.smooth(6, 20, P.u) + P.lock * 0.95 + Math.min(1, P.spin) * 0.65;
      const onGrass = P.surf === "grass" || P.surf === "gravel";
      const slipGain = Math.min(1, sl) * (onGrass ? 0.12 : 1);
      set(this.tyre.g.gain, (wet ? 0.055 : 0.3) * slipGain);
      set(this.tyre2.g.gain, (wet ? 0.025 : 0.16) * slipGain * (0.7 + 0.5 * P.lock));
      setF(this.tyre.bq.frequency, 740 + 280 * Math.min(1.5, P.slide) + P.u * 2.2 + P.lock * 240);
      setF(this.tyre2.bq.frequency, 1460 + 420 * Math.min(1.5, P.slide) + P.lock * 480);
      if (this.tyre.pan) set(this.tyre.pan.pan, G.clamp(-P.ay * 0.015, -0.5, 0.5), 0.05);
      if (this.tyre2.pan) set(this.tyre2.pan.pan, G.clamp(-P.ay * 0.015, -0.5, 0.5), 0.05);

      /* 碳陶刹车高频嘶声 */
      const brkOn = !counting && P.brk > 0.38 && P.u > 18 ? G.smooth(0.38, 0.95, P.brk) * G.smooth(18, 55, P.u) : 0;
      set(this.brakeSq.g.gain, (wet ? 0.018 : 0.042) * brkOn, 0.03);
      setF(this.brakeSq.bq.frequency, 2900 + P.u * 18 + P.lock * 700, 0.04);

      /* 路面低频滚动 + 路外草皮/碎石拍底盘 */
      const roadG = P.surf === "grass" ? 0.68 : P.surf === "gravel" ? 0.82 : P.surf === "runoff" ? 0.28 : 0.14;
      set(this.road.g.gain, roadG * Math.min(1, P.u / 45));
      const offDebris = (P.surf === "grass" ? 0.14 : P.surf === "gravel" ? 0.32 : 0) * G.smooth(4, 30, P.u);
      set(this.gravel.g.gain, offDebris, 0.04);
      setF(this.gravel.bq.frequency, 2100 + P.u * 26, 0.05);

      /* 雨战雨点 + 轮胎排水/前车水雾声 */
      if (this.rainN) {
        const wk = dyn ? Math.min(1, R.wet * 1.5) : 1;
        set(
          this.rainN.g.gain,
          dyn ? 0.1 * Math.min(1, R.rainLevel * 1.3) + (P.tow || 0) * 0.035 * wk : 0.042 + 0.068 * R.rainLevel + (P.tow || 0) * 0.035,
        );
        const splashBoost = 1 + (P.tow || 0) * 0.85;
        set(this.splash.g.gain, 0.18 * Math.pow(Math.min(1.2, P.u / 58), 1.25) * (0.55 + 0.45 * R.rainLevel) * splashBoost * wk);
        setF(this.splash.bq.frequency, 720 + P.u * 14, 0.05);
      }

      /* 路肩：立体声偏移 + 柔和车速脉动 */
      const kb = P.surf === "kerb" ? 0.58 * G.smooth(3, 18, P.u) : 0;
      setF(this.kam.frequency, Math.max(10, P.u * 1.35), 0.03);
      set(this.kerb.g.gain, kb * 0.48);
      set(this.kag.gain, kb * 0.44);
      if (this.kerb.pan) set(this.kerb.pan.pan, G.clamp(Math.sign(P.loc.n || 0) * 0.45, -0.6, 0.6), 0.04);

      /* 2020 银石爆胎：橡胶胎皮随左前轮每转一周重击碳纤悬架 + 轮胎散架后合金轮辋刮地 */
      if (this.flatSlap) {
        if (P.flat > 0.05 && P.u > 2.5) {
          const rotPhase = Math.sin(P.wheel);
          const hit = Math.pow(Math.max(0, rotPhase), 4);
          const fl = Math.min(1.4, P.flat) * G.smooth(2.5, 22, P.u);
          set(this.flatSlap.g.gain, (0.14 + 0.72 * hit) * fl, 0.012);
          setF(this.flatSlap.bq.frequency, 155 + P.u * 3.8 + hit * 180, 0.015);
          const rim = (R.tyre != null && R.tyre < 0.25 ? G.smooth(0.25, 0, R.tyre) : 0) * G.smooth(8, 35, P.u);
          set(this.flatScrape.g.gain, (0.04 + 0.22 * rim) * fl, 0.025);
          setF(this.flatScrape.bq.frequency, 2800 + P.u * 35, 0.03);
        } else {
          set(this.flatSlap.g.gain, 0, 0.04);
          set(this.flatScrape.g.gain, 0, 0.04);
        }
      }

      /* 最多 3 辆最近对手的平滑 3D 多普勒引擎声 */
      const near = [];
      for (const o of R.cars) {
        if (o.out) continue;
        const d = Math.abs(R.rel(o));
        if (d < 170) near.push([d, o]);
      }
      near.sort((a, b) => a[0] - b[0]);
      const pick = near.slice(0, this.opps.length);
      const used = new Set();
      /* 先保留已绑定 ID 的槽位，避免并排超车时声源跳槽 */
      for (const slot of this.opps) {
        const hit = pick.find(x => x[1].id === slot.id);
        if (hit) {
          slot._cur = hit;
          used.add(hit[1].id);
        } else {
          slot._cur = null;
          slot.id = null;
        }
      }
      for (const item of pick) {
        if (used.has(item[1].id)) continue;
        const free = this.opps.find(s => !s._cur);
        if (free) {
          free._cur = item;
          free.id = item[1].id;
          used.add(item[1].id);
        }
      }
      const tp = P.sp.tops;
      for (const slot of this.opps) {
        if (!slot._cur) {
          set(slot.g.gain, 0, 0.09);
          continue;
        }
        const [nd, o] = slot._cur;
        const ds = R.rel(o);
        const rv = ds > 0 ? o.v - P.u : P.u - o.v;
        const dop = G.clamp(343 / Math.max(120, 343 + rv), 0.72, 1.38);
        let gi = 0;
        while (gi < tp.length - 1 && o.v > tp[gi] * 0.97) gi++;
        const r2 = Math.max(P.sp.idle, Math.min(P.sp.red, (P.sp.red * o.v) / tp[gi]));
        set(slot.s.playbackRate, G.clamp((r2 / slot.rpm) * dop, 0.3, 2.5), 0.03);
        const distGain = 0.78 / (1 + Math.pow(nd / 9.5, 1.38));
        set(slot.g.gain, (o.thr ? 1.0 : 0.42) * distGain, 0.05);
        setF(slot.l.frequency, 620 + 5600 / (1 + nd / 16), 0.05);
        if (slot.pan) set(slot.pan.pan, G.clamp((o.n - P.loc.n) / (2.8 + nd * 0.28), -0.92, 0.92), 0.04);
      }
    }

    /* 涡轮收油泄压阀喘振（pshh-tu-tu） */
    wastegateFlutter(amt) {
      if (!this.ready) return;
      const c = this.ctx,
        t = c.currentTime,
        g0 = 0.075 * G.clamp(amt, 0.2, 1.2);
      for (let i = 0; i < 3; i++) {
        const dt = i * 0.052;
        this.burstAt(3800 - i * 420, 2.4, g0 * Math.pow(0.62, i), 0.065, "bandpass", dt);
      }
    }

    burstAt(f, q, g, dur, type, delay, dest, panVal) {
      if (!this.ctx || !this.nbuf) return;
      const c = this.ctx,
        t = c.currentTime + (delay || 0);
      const s = c.createBufferSource();
      s.buffer = this.nbuf;
      const b = c.createBiquadFilter();
      b.type = type || "bandpass";
      b.frequency.value = G.clamp(f, 30, Math.min(c.sampleRate * 0.45, 16000));
      b.Q.value = Math.max(0.3, q || 1);
      const v = c.createGain();
      const gSafe = Math.max(0.001, g);
      v.gain.setValueAtTime(gSafe, t);
      v.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(0.02, dur));
      s.connect(b);
      b.connect(v);
      if (panVal != null && typeof c.createStereoPanner === "function") {
        const p = c.createStereoPanner();
        p.pan.value = G.clamp(panVal, -0.95, 0.95);
        v.connect(p);
        p.connect(dest || this.bus);
      } else {
        v.connect(dest || this.bus);
      }
      s.start(t, Math.random());
      s.stop(t + Math.max(0.02, dur) + 0.025);
    }

    burst(f, q, g, dur, type) {
      if (!this.ready) return;
      this.burstAt(f, q, g, dur, type, 0, this.bus);
    }

    /* 低频冲击波（碰撞底盘闷响、爆胎气压冲击波） */
    thump(f0, f1, dur, g, panVal) {
      if (!this.ready) return;
      const c = this.ctx,
        t = c.currentTime,
        o = c.createOscillator(),
        v = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(Math.max(25, f0), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      v.gain.setValueAtTime(Math.max(0.001, g), t);
      v.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(v);
      if (panVal != null && typeof c.createStereoPanner === "function") {
        const p = c.createStereoPanner();
        p.pan.value = G.clamp(panVal, -0.95, 0.95);
        v.connect(p);
        p.connect(this.bus);
      } else {
        v.connect(this.bus);
      }
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    tone(f, dur, g, when, type) {
      if (!this.ctx || !this.on) return;
      const c = this.ctx,
        t = c.currentTime + (when || 0),
        o = c.createOscillator(),
        v = c.createGain();
      o.type = type || "sine";
      o.frequency.value = f;
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime(g, t + 0.007);
      v.gain.setValueAtTime(g, t + Math.max(0.015, dur - 0.018));
      v.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(v);
      v.connect(this.uiBus || this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    /* 真实 F1 车队无线电：标志性双音遥测啾声 + 窄带 VHF 静电静噪尾 */
    radio() {
      this.duckBgm(0.32, 2.4);
      if (!this.ctx || !this.on) return;
      this.tone(1320, 0.048, 0.055, 0, "sine");
      this.tone(1760, 0.052, 0.06, 0.056, "sine");
      this.burstAt(2100, 2.2, 0.045, 0.16, "bandpass", 0.02, this.uiBus || this.master);
    }

    /* F1 起跑红灯/发车提示音 */
    beep(last) {
      if (!this.ctx || !this.on) return;
      if (last) {
        this.tone(880, 0.36, 0.11, 0, "triangle");
        this.tone(1320, 0.32, 0.055, 0, "sine");
      } else {
        this.tone(440, 0.13, 0.11, 0, "triangle");
        this.tone(880, 0.11, 0.03, 0, "sine");
      }
    }

    /* 冲线看台欢呼：三频段人声共振峰调制，路由到 uiBus 避免被结算页立刻切断 */
    cheer() {
      if (!this.ctx || !this.on) return;
      const c = this.ctx,
        t = c.currentTime;
      const bands = [
        [520, 1.6, 0.16],
        [1120, 1.8, 0.18],
        [2350, 1.5, 0.09],
      ];
      this.cheerNodes = this.cheerNodes || [];
      for (const [f, q, peak] of bands) {
        const s = c.createBufferSource();
        s.buffer = this.nbuf;
        s.loop = true;
        const b = c.createBiquadFilter();
        b.type = "bandpass";
        b.frequency.value = f;
        b.Q.value = q;
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.9);
        g.gain.linearRampToValueAtTime(peak * 0.72, t + 3.6);
        g.gain.linearRampToValueAtTime(0, t + 7.2);
        s.connect(b);
        b.connect(g);
        g.connect(this.uiBus || this.master);
        s.start(t, Math.random());
        s.stop(t + 7.4);
        this.cheerNodes.push(s);
      }
    }

    /* 撕掉一层头盔面罩膜：塑料撕裂高频扫频 + 瞬间迎面风压 */
    tearOff() {
      if (!this.ready) return;
      const c = this.ctx,
        t = c.currentTime;
      const s = c.createBufferSource();
      s.buffer = this.nbuf;
      const b = c.createBiquadFilter();
      b.type = "bandpass";
      b.frequency.setValueAtTime(1400, t);
      b.frequency.exponentialRampToValueAtTime(4200, t + 0.14);
      b.Q.value = 1.6;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.19);
      s.connect(b);
      b.connect(g);
      g.connect(this.bus);
      s.start(t, Math.random());
      s.stop(t + 0.22);
    }

    event(e) {
      if (!this.ready) return;
      const v = e.v || 0;
      switch (e.type) {
        case "up":
          if (this.worklet) this.worklet.port.postMessage({ type: "up" });
          /* 排气管换挡压力波低频轻击 + 拨片清脆声 */
          this.thump(150, 62, 0.055, 0.16);
          this.burst(1350, 1.3, 0.16, 0.045);
          break;
        case "down":
          if (this.worklet) this.worklet.port.postMessage({ type: "down" });
          /* 降挡自动补油爆裂 + 偶发延迟排气回火 */
          this.thump(130, 55, 0.065, 0.14);
          this.burst(680, 1.1, 0.2, 0.08);
          if (Math.random() < (this.prof && this.prof.id === "v6_2021" ? 0.78 : 0.45)) {
            this.burstAt(540, 1.2, 0.22, 0.065, "bandpass", 0.055 + Math.random() * 0.065);
          }
          break;
        case "gun":
          /* 风炮：一阵急促的气动冲击声，四个车轮前后略错开 */
          for (let i = 0; i < 9; i++)
            this.burstAt(1500 + (i % 3) * 260, 2.6, 0.34, 0.035, "bandpass", i * 0.034, this.bus, i & 1 ? 0.5 : -0.5);
          this.burstAt(3600, 1.4, 0.13, 0.34, "bandpass", 0, this.bus, -0.45);
          this.burstAt(3300, 1.4, 0.13, 0.34, "bandpass", 0.05, this.bus, 0.45);
          break;
        case "box":
          this.thump(92, 46, 0.16, 0.3);
          this.burst(900, 1.0, 0.12, 0.1);
          break;
        case "green":
          this.thump(118, 40, 0.18, 0.42);
          this.tone(1180, 0.16, 0.09, 0, "triangle");
          break;
        case "pitreq":
          this.tone(v ? 990 : 620, 0.07, 0.07, 0, "sine");
          break;
        case "om":
          this.tone(740, 0.07, 0.06, 0, "sine");
          this.tone(1110, 0.1, 0.07, 0.08, "sine");
          break;
        case "tear":
          this.tearOff();
          break;
        case "wall":
          /* 碳纤单体壳撞墙：低频重击 + 碳纤碎裂声 + 金属摩擦 */
          this.thump(110, 32, 0.26, Math.min(0.85, 0.35 + v * 0.04));
          this.burst(220, 0.8, Math.min(1.15, 0.38 + v * 0.065), 0.38, "lowpass");
          this.burst(2600, 1.1, Math.min(0.45, 0.18 + v * 0.025), 0.22);
          break;
        case "hit":
          this.thump(135, 42, 0.16, Math.min(0.65, 0.07 + v * 0.055));
          this.burst(280, 0.9, Math.min(0.85, 0.1 + v * 0.065), 0.22, "lowpass");
          this.burst(2100, 1.2, Math.min(0.22, 0.05 + v * 0.03), 0.12);
          break;
        case "burst":
          /* 2020 银石左前胎爆胎：高压气体爆响 + 碳纤轮拱冲击（偏左声像） */
          this.thump(155, 28, 0.32, 0.95, -0.68);
          this.burstAt(150, 0.7, 1.1, 0.45, "lowpass", 0, this.bus, -0.68);
          this.burstAt(1050, 0.65, 0.65, 0.32, "bandpass", 0.015, this.bus, -0.68);
          break;
        case "shred":
          this.thump(120, 36, 0.28, 0.75, -0.68);
          this.burstAt(260, 0.65, 1.05, 0.62, "lowpass", 0, this.bus, -0.68);
          this.burstAt(3200, 0.9, 0.48, 0.48, "bandpass", 0.02, this.bus, -0.68);
          break;
        case "win":
          this.cheer();
          break;
      }
    }
  }
  G.Audio = Audio;
})();
