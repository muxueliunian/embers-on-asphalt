/* 手柄：标准 Gamepad API。读左摇杆、扳机和按键，负责死区、曲线、热插拔、断开和震动；
   另外画出键盘和手柄的按键图（图形是自己画的通用外形）。 */
"use strict";
(() => {
  const DZ = 0.09,
    B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  const NAMES = {
    xbox: { A: "A", B: "B", X: "X", Y: "Y", LB: "LB", RB: "RB", LT: "LT", RT: "RT", BACK: "视图键", START: "菜单键" },
    ps: { A: "叉键", B: "圆键", X: "方键", Y: "三角键", LB: "L1", RB: "R1", LT: "L2", RT: "R2", BACK: "CREATE 键", START: "OPTIONS 键" },
  };
  class Pad {
    constructor() {
      this.i = -1;
      this.id = "";
      this.kind = "xbox";
      this.std = true;
      this.blocked = false;
      this.sens = 1;
      this.rum = true;
      this.steer = this.thr = this.brk = 0;
      this.ers = false;
      this.prev = [];
      this.hit = {};
      this.used = false;
      this.nav = null;
      this.rep = 0;
      this.rt = 0;
      this.on = () => {};
      this.off = () => {};
      addEventListener("gamepadconnected", () => this.scan());
      addEventListener("gamepaddisconnected", () => this.scan());
    }
    get live() {
      return this.i >= 0;
    }
    get names() {
      return NAMES[this.kind];
    }
    list() {
      if (this.blocked || !navigator.getGamepads) return [];
      try {
        return [...navigator.getGamepads()].filter(p => p && p.connected !== false);
      } catch (e) {
        this.blocked = true;
        return [];
      }
    }
    /* 接入、拔掉都从这里走：有的浏览器不发断开事件，所以每帧也会查 */
    scan() {
      const L = this.list(),
        p = L.find(q => q.index === this.i) || L[0];
      if (!p) {
        if (this.i >= 0) {
          this.i = -1;
          this.steer = this.thr = this.brk = 0;
          this.ers = false;
          this.prev = [];
          this.hit = {};
          this.nav = null;
          this.off();
        }
        return null;
      }
      if (p.index !== this.i || p.id !== this.id) {
        this.i = p.index;
        this.id = p.id;
        this.kind = /054c|playstation|dualshock|dualsense|^wireless controller/i.test(p.id) ? "ps" : "xbox";
        this.std = p.mapping === "standard";
        this.prev = p.buttons.map(b => b.pressed || b.value > 0.5);
        this.on(p);
      }
      return p;
    }
    poll(dt) {
      this.hit = {};
      this.used = false;
      this.nav = null;
      const p = this.scan();
      if (!p) return;
      const ax = p.axes,
        bt = p.buttons,
        v = i => (bt[i] ? (typeof bt[i] === "number" ? bt[i] : Math.max(bt[i].value || 0, bt[i].pressed && !bt[i].value ? 1 : 0)) : 0),
        dz = (x, d) => {
          const a = Math.abs(x);
          return a < d ? 0 : (Math.sign(x) * (a - d)) / (1 - d);
        };
      // 径向死区：上下推到底时左右的小偏移不会变成转向
      const x = ax[0] || 0,
        y = ax[1] || 0,
        m = Math.hypot(x, y),
        r = m < DZ ? 0 : Math.min(1, (m - DZ) / (0.96 - DZ)) / m,
        sx = G.clamp(x * r, -1, 1),
        sy = G.clamp(y * r, -1, 1);
      const e = 1.75 / Math.sqrt(this.sens);
      this.steer = Math.sign(sx) * Math.pow(Math.abs(sx), e);
      this.thr = dz(v(B.RT), 0.04);
      this.brk = dz(v(B.LT), 0.04);
      this.ers = v(B.A) > 0.5 || v(B.RB) > 0.5;
      for (const k in B) {
        const q = v(B[k]) > 0.5;
        if (q && !this.prev[B[k]]) this.hit[k] = true;
        this.prev[B[k]] = q;
      }
      this.used = Math.abs(sx) > 0.25 || this.thr > 0.2 || this.brk > 0.2 || Object.keys(this.hit).length > 0;
      const d =
        v(B.LEFT) > 0.5 || sx < -0.6
          ? "left"
          : v(B.RIGHT) > 0.5 || sx > 0.6
            ? "right"
            : v(B.UP) > 0.5 || sy < -0.6
              ? "up"
              : v(B.DOWN) > 0.5 || sy > 0.6
                ? "down"
                : null;
      if (d !== this.dir) {
        this.dir = d;
        this.rep = 0.42;
        this.nav = d;
      } else if (d && (this.rep -= dt) <= 0) {
        this.rep = 0.13;
        this.nav = d;
      }
    }
    /* 强弱 0..1，毫秒。浏览器或手柄不支持就什么都不做 */
    rumble(strong, weak, ms) {
      if (!this.rum || !this.live) return false;
      const p = this.list().find(q => q.index === this.i),
        a = p && p.vibrationActuator;
      if (!a || !a.playEffect) return false;
      try {
        const r = a.playEffect("dual-rumble", {
          startDelay: 0,
          duration: ms,
          strongMagnitude: G.clamp(strong, 0, 1),
          weakMagnitude: G.clamp(weak, 0, 1),
        });
        if (r && r.catch) r.catch(() => {});
        return true;
      } catch (e) {
        return false;
      }
    }
    get canRumble() {
      const p = this.live && this.list().find(q => q.index === this.i);
      return !!(p && p.vibrationActuator && p.vibrationActuator.playEffect);
    }
    /* 比赛中的持续反馈：路肩、锁死、出赛道、爆胎 */
    feel(dt, P) {
      this.rt -= dt;
      if (this.rt > 0) return;
      const u = Math.min(1, P.u / 50);
      let s = 0,
        w = 0;
      if (P.surf === "kerb") {
        s = 0.35 * u;
        w = 0.55 * u;
      }
      if (P.lock > 0.3) w = Math.max(w, 0.5);
      if (P.surf === "grass" || P.surf === "gravel") {
        s = Math.max(s, 0.5 * u);
        w = Math.max(w, 0.3 * u);
      }
      if (P.flat) {
        s = Math.max(s, 0.22 + 0.25 * u);
        w = Math.max(w, 0.2);
      }
      if (s > 0.03 || w > 0.03) {
        this.rumble(s, w, 110);
        this.rt = 0.09;
      }
    }
  }
  G.Pad = Pad;

  /* ---------- 按键图 ---------- */
  const T = (x, y, s, a, c) => `<text x="${x}" y="${y}" text-anchor="${a || "middle"}" class="${c || "l"}">${s}</text>`;
  const key = (x, y, w, s, on) =>
    `<rect x="${x}" y="${y}" width="${w}" height="34" rx="5" class="${on ? "k on" : "k"}"/>` +
    T(x + w / 2, y + 23, s, "middle", on ? "t on" : "t");
  G.keyMap = (ers, tear, pit) => {
    let s = "";
    const row = (y, x, L) => {
      for (const [t, w, on] of L) {
        s += key(x, y, w, t, on);
        x += w + 6;
      }
    };
    row(8, 8, [["Esc", 46, 1]]);
    row(54, 60, [
      ["Q", 34, pit],
      ["W", 34, 1],
      ["E", 34, ers],
      ["R", 34, 1],
      ["T", 34, tear],
    ]);
    row(94, 72, [
      ["A", 34, 1],
      ["S", 34, 1],
      ["D", 34, 1],
      ["F", 34],
    ]);
    row(134, 8, [
      ["Shift", 82, ers],
      ["Z", 34],
      ["X", 34],
      ["C", 34],
    ]);
    row(174, 96, [["空格", 150, 1]]);
    s +=
      key(424, 94, 40, "↑", 1) +
      key(378, 134, 40, "←", 1) +
      key(424, 134, 40, "↓", 1) +
      key(470, 134, 40, "→", 1) +
      T(444, 86, "油门") +
      T(444, 188, "刹车") +
      T(398, 188, "左") +
      T(490, 188, "右") +
      T(62, 31, "暂停", "start") +
      T(197, 46, "重开") +
      (tear ? T(237, 46, "撕膜") : "") +
      (pit ? T(77, 46, "进站") : "") +
      (ers ? T(49, 188, "电能") : "");
    return `<svg viewBox="0 0 520 214" role="img" aria-label="键盘上会用到的按键">${s}</svg>`;
  };
  G.padMap = (kind, ers, tear, pit) => {
    const ln = d => `<path d="${d}" class="ln"/>`,
      c = (x, y, r, on) => `<circle cx="${x}" cy="${y}" r="${r}" class="${on ? "k on" : "k"}"/>`,
      ps = kind === "ps";
    const sym = ps
        ? [
            `<path d="M-5 -5L5 5M5 -5L-5 5" class="g on"/>`,
            `<circle r="6" class="g"/>`,
            `<rect x="-5.5" y="-5.5" width="11" height="11" class="g on"/>`,
            `<path d="M0 -6L6 5H-6Z" class="g"/>`,
          ]
        : ["A", "B", "X", "Y"].map(
            (t, i) =>
              `<text y="5" text-anchor="middle" class="t${(i === 0 && ers) || (i === 2 && tear) || (i === 3 && pit) ? " on" : ""}" style="font-size:14px">${t}</text>`,
          ),
      P = [
        [356, 118],
        [378, 96],
        [334, 96],
        [356, 74],
      ],
      N = NAMES[kind];
    let s = `<path d="M150 46C170 38 190 42 200 50H320C330 42 350 38 370 46C412 60 436 150 428 188C422 212 396 208 380 186L350 152C344 146 336 144 328 144H192C184 144 176 146 170 152L140 186C124 208 98 212 92 188C84 150 108 60 150 46Z" class="bd"/>`;
    s += `<path d="M132 44C136 24 152 16 172 18L176 36C158 34 146 38 132 44Z" class="k on"/><path d="M388 44C384 24 368 16 348 18L344 36C362 34 374 38 388 44Z" class="k on"/>`;
    s += ps ? c(216, 124, 19, 1) + c(304, 124, 19) : c(164, 96, 19, 1) + c(304, 124, 19);
    s += ps
      ? `<path d="M158 74h12v14h14v12h-14v14h-12v-14h-14v-12h14z" class="k"/>`
      : `<path d="M210 106h12v12h12v12h-12v12h-12v-12h-12v-12h12z" class="k"/>`;
    s += `<rect x="222" y="${ps ? 62 : 74}" width="22" height="11" rx="5" class="k on"/><rect x="276" y="${ps ? 62 : 74}" width="22" height="11" rx="5" class="k on"/>`;
    P.forEach(([x, y], i) => {
      s += c(x, y, 12.5, (i === 0 && ers) || (i === 2 && tear) || (i === 3 && pit)) + `<g transform="translate(${x} ${y})">${sym[i]}</g>`;
    });
    const st = ps ? [216, 124] : [164, 96];
    s +=
      T(4, 26, N.LT + "　刹车", "start") +
      ln("M96 21H136") +
      T(516, 26, "油门　" + N.RT, "end") +
      ln("M424 21H384") +
      T(4, 100, "左摇杆　转向", "start") +
      ln(ps ? "M104 95H138L199 120" : "M104 95H144") +
      T(233, 206, N.BACK + "　重开", "end") +
      ln(`M233 192V${ps ? 74 : 86}`) +
      T(287, 206, "暂停　" + N.START, "start") +
      ln(`M287 192V${ps ? 74 : 86}`);
    if (ers) s += T(516, 124, "电能　" + N.A, "end") + ln("M428 119H370");
    if (pit) s += T(516, 48, "进站和换胎　" + N.Y, "end") + ln("M400 44H384L362 62");
    if (tear) s += T(516, 70, "撕面罩膜　" + N.X, "end") + ln("M404 66H345L336 82");
    return `<svg viewBox="0 0 520 214" role="img" aria-label="手柄上会用到的按键">${s}</svg>`;
  };
  G.keyRows = (ers, tear, pit) => [
    ["转向", "← → 或 A D"],
    ["油门", "↑ 或 W"],
    ["刹车", "↓、S 或空格"],
    ...(ers ? [["电能", "按住 Shift 或 E"]] : []),
    ...(pit
      ? [
          ["进站", "Q，再按换一种胎"],
          ["直接选胎", "1 软 2 中 3 硬 4 半雨 5 全雨"],
        ]
      : []),
    ...(tear ? [["撕面罩膜", "T"]] : []),
    ["静音", "M"],
    ["重新开始", "R"],
    ["暂停", "Esc 或 P"],
  ];
  G.padRows = (kind, ers, tear, pit) => {
    const N = NAMES[kind];
    return [
      ["转向", "左摇杆"],
      ["油门", N.RT],
      ["刹车", N.LT],
      ...(ers ? [["电能", `按住 ${N.A} 或 ${N.RB}`]] : []),
      ...(pit
        ? [
            ["进站", `${N.Y}，再按换一种胎`],
            ["换胎种类", "方向键左右"],
          ]
        : []),
      ...(tear ? [["撕面罩膜", N.X]] : []),
      ["重新开始", N.BACK],
      ["暂停", N.START],
      ["菜单", `摇杆或方向键选，${N.A} 确定，${N.B} 返回`],
    ].map(([a, b]) => [a, G.zhKey(b)]);
  };
  /* 中文键名两边不留空格 */
  G.zhKey = s => s.replace(/ ?([叉圆方]键|三角键) ?/g, "$1");
})();
