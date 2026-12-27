/* 页面流程：赛前说明 → 倒计时 → 比赛；横屏容器、画面准备、暂停、输入分发、主循环与自适应分辨率。选关、设置、结算各有自己的文件。 */
"use strict";
{
  const $ = id => document.getElementById(id),
    app = $("app");
  const store = new G.Save.Store({ getItem: k => localStorage.getItem(k), setItem: (k, t) => localStorage.setItem(k, t) }),
    S = store.S,
    save = () => store.save();
  const input = new G.Input(),
    gyro = new G.Gyro(),
    pad = new G.Pad(),
    audio = new G.Audio();
  let mode = "menu",
    lv = 0,
    race = null,
    view = null,
    viewKey = "",
    hud = null,
    renderer = null,
    cnt = 0,
    endT = 0,
    last = 0,
    losses = 0,
    sa = { t: 0, r: 0, b: 0, l: 0 },
    dprK = 1,
    pace = null,
    hudT = 0,
    W = 800,
    H0 = 400,
    rot = false,
    busy = false;
  input.pad = pad;
  audio.setVolume(S.snd);
  audio.setBgmVolume(S.bgm);
  const showErr = t => {
    $("err").textContent = t;
    $("err").hidden = false;
  };

  /* 各个页面共用的对象。会变的状态用 get 和 set 读写同一份，页面之间互相调用也走这里 */
  const U = { $, app, store, S, save, input, gyro, pad, audio };
  const live = (k, get, set) => Object.defineProperty(U, k, { get, set, enumerable: true });
  live("mode", () => mode, v => (mode = v));
  live("lv", () => lv, v => (lv = v));
  live("losses", () => losses, v => (losses = v));
  live("race", () => race);
  live("view", () => view);
  live("renderer", () => renderer);
  live("rot", () => rot);
  live("busy", () => busy);
  live("fpsV", () => fpsV);
  Object.assign(U, G.Settings(U));
  const { phone, sess, gNote, gyOn, gyOff, gyUI, readGpu, tier, choice, apply, gpuInfo, openSet } = U;
  /* 竖着拿手机时，把整个界面顺时针转 90 度，始终是横屏 */
  U.toApp = e => (rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
  Object.assign(U, G.Menu(U));
  const { SE, cur, goTo } = U;
  Object.assign(U, { season: G.SeasonUI(U) }, G.Saves(U));
  /* 进度换过之后，重画看得到的页面 */
  U.refresh = () => {
    if (mode === "menu") goTo(U.at);
    U.season.draw();
  };
  addEventListener("storage", e => {
    if (e.key !== G.Save.KEY || !e.newValue || !store.follow(e.newValue)) return;
    U.refresh();
    if (!$("saves").hidden) U.saves.redraw();
  });
  /* 要人确认的事。act 是点了确定做什么，不给就只是告诉一声；more 和 act2 是第二个选择 */
  U.ask = o => {
    const put = (id, t, f) => {
      $(id).hidden = !t;
      $(id).textContent = t || "";
      $(id).onclick = () => {
        $("ask").hidden = true;
        if (f) f();
      };
    };
    $("aT").textContent = o.title;
    $("aX").textContent = o.text;
    $("aC").hidden = !o.table;
    $("aC").replaceChildren(
      ...(o.table || []).map((r, i) => {
        const tr = document.createElement("tr");
        for (const t of r) {
          const c = document.createElement(i ? "td" : "th");
          c.textContent = t;
          tr.append(c);
        }
        return tr;
      }),
    );
    put("aOk", o.act && o.ok, o.act);
    put("aMore", o.more, o.act2);
    put("aNo", o.act ? "取消" : "知道了");
    $("ask").hidden = false;
    $("aNo").focus();
  };

  const mkRace = () => {
    const L = cur(),
      d = G.diff(S.aid),
      o = { aid: d.aid, pace: d.pace, diff: d.id };
    if (L.short) Object.assign(o, { laps: L.season ? L.season.laps : S.sl, sky: L.sky || "dry", tyre: L.quali ? "auto" : S.st });
    if (L.sprint) o.seed = L.seed != null ? L.seed : (Math.random() * 1e9) | 0;
    const r = G.newRace(L, o);
    r.diff = d;
    return r;
  };
  const full = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      try {
        await screen.orientation.lock("landscape");
      } catch (e) {}
    } catch (e) {}
  };
  $("btnFull").onclick = full;
  if (!document.documentElement.requestFullscreen) $("btnFull").hidden = true;
  document.addEventListener("fullscreenchange", () => {
    $("btnFull").textContent = document.fullscreenElement ? "退出全屏" : "全屏";
  });

  /* ---------- 渲染器与尺寸 ---------- */
  const mkRenderer = () => {
    const cv = $("gl"),
      gl = cv.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    readGpu(gl);
    renderer = new THREE.WebGLRenderer({ canvas: cv, context: gl });
    cv.addEventListener("webglcontextlost", e => {
      e.preventDefault();
      showErr("画面被系统回收了，请刷新页面；反复出现就把画质调低一档。");
      mode = "dead";
    });
  };
  /* 竖着拿手机时，把整个界面顺时针转 90 度，始终是横屏 */
  const resize = () => {
    const iw = innerWidth,
      ih = innerHeight,
      cs = getComputedStyle($("safe")),
      p = k => parseFloat(cs[k]) || 0,
      q = { t: p("paddingTop"), r: p("paddingRight"), b: p("paddingBottom"), l: p("paddingLeft") };
    rot = phone && ih > iw;
    W = rot ? ih : iw;
    H0 = rot ? iw : ih;
    gyro.rot = rot;
    sa = rot ? { t: q.r, r: q.b, b: q.l, l: q.t } : q;
    const s = app.style;
    s.width = W + "px";
    s.height = H0 + "px";
    s.transform = rot ? `translateX(${iw}px) rotate(90deg)` : "none";
    for (const k in sa) s.setProperty("--" + k, sa[k] + "px");
    const hd = $("hud"),
      hr = Math.min(devicePixelRatio || 1, 2);
    if (hd.width !== Math.round(W * hr) || hd.height !== Math.round(H0 * hr)) {
      hd.width = Math.round(W * hr);
      hd.height = Math.round(H0 * hr);
    }
    hd._r = hr;
    if (hud) hud.sa = sa;
    if (renderer && view) {
      const Q = view.q,
        pr = Math.min(Math.min(devicePixelRatio || 1, Q.pr) * (Q.ss || 1), Q.cap / W) * dprK,
        w = Math.round(W * pr),
        h = Math.round(H0 * pr);
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      view.resize(W, H0, pr);
    }
  };
  let rz = 0;
  addEventListener("resize", () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(resize);
  });

  /* ---------- 进关 ---------- */
  const tick = () => new Promise(r => setTimeout(r, 30));
  let loading = 0;
  const pits = L => !!L.pit && !L.quali; // 这一场要不要进站
  const ctl = L =>
    input.mode === "touch"
      ? (S.steer === "gyro" ? "像握方向盘一样转动手机来转向，" : "左下角滑动转向，") +
        "右下角按油门和刹车" +
        (L.ers ? "，长按“电能”加速" : "") +
        (pits(L) ? "，点“进站”请求换胎，再点换一种" : "") +
        "。路上的虚线是参考线，变红就该刹车。"
      : input.mode === "pad"
        ? G.zhKey(
            "左摇杆转向，" +
              pad.names.RT +
              " 油门，" +
              pad.names.LT +
              " 刹车" +
              (L.ers ? "，按住 " + pad.names.A + " 用电能" : "") +
              (pits(L) ? "，按 " + pad.names.Y + " 进站和换胎" : "") +
              "，" +
              pad.names.START +
              "暂停。路上的虚线是参考线，变红就该刹车。",
          )
        : "方向键或 A D 转向，↑ 或 W 油门，↓ 或 S 刹车" +
          (L.ers ? "，按住 Shift 用电能" : "") +
          (pits(L) ? "，Q 进站和换胎" : "") +
          "，R 重来，Esc 暂停。路上的虚线是参考线，变红就该刹车。";
  /* 准备画面：素材 → 场景 → 编译着色器。画质档或关卡没变时直接复用 */
  const prepare = async (L, on, alive) => {
    if (!renderer) mkRenderer();
    const t = tier(),
      key = [L.id, L.env, t, ...(L.sprint ? race.cars.map(c => c.id) : [])].join("/"); // 对手的车按发车顺序上色，换了顺序要重建
    if (view && viewKey === key) {
      if (view.race !== race) view.reset(race);
      on(0.9);
    } else {
      if (view) {
        view.dispose();
        view = null;
        viewKey = "";
      }
      const Q = Object.assign({}, G.QUALITY[t]);
      Q.aniso = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy());
      const suf = Q.hi ? "_hi" : "_lo",
        E = G.ENVS[L.env];
      G.freeTex(
        k =>
          k.includes(suf) &&
          (k.includes(L.id) ||
            (L.geo && k.includes(L.geo)) ||
            (L.glove && k.includes(L.glove)) ||
            k.includes(E.sky) ||
            k.includes("tree_" + G.TRACKS[L.track].trees.set) ||
            /\/(asp|macro|conc|grav|grass)/.test(k)),
      );
      try {
        await Promise.race([
          Promise.all([document.fonts.load("700 84px 'Saira Condensed'"), document.fonts.load("800 84px 'Saira Condensed'")]),
          new Promise(r => setTimeout(r, 1500)),
        ]);
      } catch (e) {}
      const X = await G.loadLevel(L, Q, v => on(0.05 + v * 0.6));
      if (!alive()) return false;
      await tick();
      if (!alive()) return false;
      view = new G.View(renderer, race, Q, X);
      viewKey = key;
      view.camK = S.cam;
      on(0.8);
      await tick();
      if (!alive()) return false;
    }
    if (!S.pace) S.pace = {};
    const kp = S.pace[t] || {};
    pace = new G.Pace({ limit: phone ? 0.0205 : 0.0183, k: kp.k, eco: kp.eco });
    dprK = pace.k;
    view.eco(pace.eco);
    resize();
    if (view.w.roadU) view.w.roadU.uGuide.value = S.line;
    if (!view.primed) {
      view.prime();
      await tick();
      if (!alive()) return false;
    }
    for (let i = 0; i < 3; i++) {
      view.render(0.016);
      on(0.85 + i * 0.05);
      await tick();
      if (!alive()) return false;
    }
    return true;
  };
  const failText = e =>
    e && e.message === "no webgl2"
      ? "这个浏览器没有开启 WebGL 2，换最新版 Chrome 或 Edge 就能玩。"
      : e && /素材/.test(e.message)
        ? "素材没有下载完，检查网络后再点一次。"
        : "赛道加载出错：" + (e && e.message);
  /* 短赛的赛前选项。改了就重新生成比赛，换天气时画面也要重新布置 */
  const shortUI = L => {
    $("bSkip").hidden = !L.quali;
    $("bShort").hidden = !L.short || !!L.quali;
    if ($("bShort").hidden) return;
    const again = () => openBrief(lv),
      W = !L.season && L.rainEnv,
      rain = L.sky === "rain";
    choice(
      "fLaps",
      [
        ["5 圈", 5],
        ["8 圈", 8],
      ],
      "sl",
      again,
    );
    $("fLaps").hidden = !!L.season;
    $("fSky").hidden = !W;
    if (W)
      choice(
        "fSky",
        [
          ["干地", "dry"],
          ["变天", "rain"],
        ],
        "sw",
        again,
      );
    choice(
      "fTy",
      [
        ["自动", "auto"],
        ["软胎", "S"],
        ["中性胎", "M"],
        ["硬胎", "H"],
      ],
      "st",
      again,
    );
    $("bSh").textContent = rain
      ? "中途可能下雨，也可能开场是湿的、后来变干。路面湿时会自动装半雨胎。"
      : "软胎最快但最不耐用，硬胎相反。自动会给你中性胎。";
  };
  const openBrief = async i => {
    if (i === SE && !U.season.ready()) return;
    lv = i;
    const L = cur(),
      my = ++loading;
    audio.unlock();
    $("err").hidden = true;
    $("bK").textContent = L.season
      ? L.tag
      : L.short ? "短赛，" + L.place : L.year + " 年" + L.gp + "，" + L.lapText;
    shortUI(L);
    $("bT").textContent = L.title;
    $("bG").textContent = L.goal;
    $("bH").textContent = L.how;
    $("bC").textContent = ctl(L);
    gyUI();
    $("brief").hidden = false;
    const go = $("bGo"),
      bar = $("bar"),
      on = v => {
        bar.style.width = Math.round(v * 100) + "%";
        go.textContent = v < 0.66 ? "正在下载素材" : "正在布置赛道";
      };
    go.disabled = true;
    go.onclick = depart;
    on(0.02);
    await tick();
    if (my !== loading) return;
    try {
      race = mkRace();
      if (!(await prepare(L, on, () => my === loading))) return;
      hud = new G.HUD(race, view, input);
      hud.sa = sa;
      apply();
      bar.style.width = "100%";
      go.disabled = false;
      go.textContent = "出发";
      if (!phone) go.focus();
    } catch (e) {
      console.error(e);
      if (my !== loading) return;
      showErr(failText(e));
      go.disabled = false;
      go.textContent = "再试一次";
      go.onclick = () => openBrief(i);
    }
  };
  /* 暂停中换画质：重建画面，比赛进度不变 */
  const rebuild = async () => {
    if (busy || !race) return;
    busy = true;
    const b = $("setOk");
    b.disabled = true;
    b.textContent = "正在切换画质";
    fpsV = 0;
    const my = ++loading;
    try {
      await prepare(
        cur(),
        () => {},
        () => my === loading,
      );
      hud.V = view;
    } catch (e) {
      console.error(e);
      showErr(failText(e));
    }
    b.disabled = false;
    b.textContent = "完成";
    busy = false;
    gpuInfo();
  };
  $("bSkip").onclick = () =>
    U.season.skip(() => {
      loading++;
      openBrief(SE);
    });
  $("bBack").onclick = () => {
    loading++;
    $("brief").hidden = true;
    toMenu();
  };
  const depart = () => {
    audio.unlock();
    if (input.mode !== "touch" && (!S.keysSeen || (pits(cur()) && !S.keysPit))) {
      openKeys(depart, "开始比赛");
      return;
    }
    $("brief").hidden = true;
    losses = 0;
    begin();
  };
  const drive = v => app.classList.toggle("drive", v);
  let lit = 0,
    cnt0 = 0; // 静止发车：五盏红灯逐个亮起，全灭起步
  const begin = () => {
    $("menu").hidden = true;
    ["result", "pause", "brief"].forEach(k => {
      $(k).hidden = true;
    });
    input.clear();
    audio.setBgmScene(cur().id);
    if (cur().season) U.season.start();
    audio.start(race);
    audio.pause(false);
    mode = "count";
    cnt = 2.4;
    last = 0;
    if (pace) pace.clear(1);
    lit = race.launch === 0 && race.t === 0 ? 1 : 0;
    if (lit) {
      cnt = cnt0 = 5 * 0.72 + 0.3 + Math.random() * 1.1;
      hud.lights = 1;
    }
    $("count").hidden = !!lit;
    $("count").textContent = "3";
    audio.beep();
    drive(true);
  };
  const restart = () => {
    race = mkRace();
    view.reset(race);
    hud = new G.HUD(race, view, input);
    hud.sa = sa;
    apply();
    begin();
  };
  const toMenu = () => {
    mode = "menu";
    drive(false);
    audio.stop();
    audio.setBgmScene("menu");
    ["result", "pause", "brief"].forEach(k => {
      $(k).hidden = true;
    });
    $("count").hidden = true;
    $("menu").hidden = false;
    const h = $("hud");
    h.getContext("2d").clearRect(0, 0, h.width, h.height);
    goTo(lv);
  };
  const pause = () => {
    if (mode !== "run" && mode !== "count") return;
    mode = "pause";
    drive(false);
    input.clear();
    audio.pause(true);
    $("count").hidden = true;
    const sn = !!cur().season,
      ql = !!cur().quali;
    $("pNote").textContent = !sn
      ? ""
      : ql
        ? "重新开始会记一次重开，对手的成绩不变。回到选关的话，这次排位不算，下次从头跑。"
        : "重新开始会记一次重开。回到选关的话，这一站不算，下次从头跑。";
    $("pQuit").hidden = !sn;
    $("pQuit").textContent = ql ? "结束排位" : "退赛";
    $("pause").hidden = false;
    if (!phone) $("pGo").focus();
  };
  $("pGo").onclick = () => {
    $("pause").hidden = true;
    audio.unlock();
    audio.pause(false);
    mode = "count";
    cnt = 2.4;
    if (lit) {
      cnt = cnt0 = 5 * 0.72 + 0.6;
      hud.lights = 1;
    }
    $("count").hidden = !!lit;
    $("count").textContent = "3";
    audio.beep();
    last = 0;
    drive(true);
  };
  $("pRe").onclick = restart;
  $("pMenu").onclick = toMenu;
  $("pQuit").onclick = () =>
    U.ask({
      title: cur().quali ? "现在结束排位赛？" : "这一站退赛？",
      text: cur().quali
        ? "用到现在为止的成绩定发车顺序，这一节还没有成绩就排在这一节最后。之后不能再跑。"
        : "你这一站没有积分，其他车按现在的位置推算到终点。退赛后不能重跑。",
      ok: cur().quali ? "结束排位" : "退赛",
      act: () => {
        $("pause").hidden = true;
        race.retire();
        U.season.settle();
        U.finish();
      },
    });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  addEventListener("blur", () => {
    input.clear();
    if (!phone) pause();
  });

  Object.assign(U, { ctl, drive, mkRenderer, openBrief, rebuild, restart, toMenu });
  Object.assign(U, G.Result(U));
  const finish = U.finish;

  /* ---------- 输入 ---------- */
  const setMode = m => {
    if (input.mode === m) return;
    input.mode = m;
    app.classList.toggle("key", m !== "touch");
    if (hud && race && race.t > 1) hud.hintT = race.t + 4.5;
    if (!$("brief").hidden) $("bC").textContent = ctl(cur());
    if (!$("keys").hidden) drawKeys();
  };

  /* ---------- 按键说明与手柄 ---------- */
  let keysCb = null;
  const drawKeys = () => {
    const p = input.mode === "pad" && pad.live,
      L = mode === "menu" && $("brief").hidden ? null : cur(),
      ers = !L || !!L.ers,
      tear = !L || L.wet > 0,
      pit = !L || pits(L);
    $("kT").textContent = p ? "手柄按键" : "键盘按键";
    $("kMap").innerHTML = p ? G.padMap(pad.kind, ers, tear, pit) : G.keyMap(ers, tear, pit);
    $("kL").replaceChildren(
      ...(p ? G.padRows(pad.kind, ers, tear, pit) : G.keyRows(ers, tear, pit)).flatMap(([a, b]) => {
        const t = document.createElement("dt"),
          d = document.createElement("dd");
        t.textContent = a;
        d.textContent = b;
        return [t, d];
      }),
    );
    $("kN").textContent = p
      ? pad.std
        ? "转向和踏板都是模拟量，推多少给多少。"
        : "这只手柄没有报告标准按键布局，个别按键可能对不上。"
      : pad.blocked
        ? "这个浏览器页面里读不到手柄，请用键盘。"
        : "也可以用手柄：接上后按任意键，这里会换成手柄的按键图。";
  };
  const openKeys = (cb, t) => {
    keysCb = cb || null;
    $("kOk").textContent = t || "知道了";
    drawKeys();
    $("keys").hidden = false;
    $("kOk").focus();
  };
  const closeKeys = () => {
    $("keys").hidden = true;
    S.keysSeen = 1;
    const L = mode === "menu" && $("brief").hidden ? null : cur();
    if (!L || pits(L)) S.keysPit = 1;
    save();
    const f = keysCb;
    keysCb = null;
    if (f) f();
  };
  $("kOk").onclick = closeKeys;
  $("pKeys").onclick = () => openKeys();
  $("sKeys").onclick = () => openKeys();
  pad.on = () => {
    setMode("pad");
    $("pNote").textContent = "";
    $("fRum").hidden = !pad.canRumble;
    if (hud && playing()) hud.toast = { t: 1.8, text: "手柄已接上", c: "#8df0b4" };
  };
  pad.off = () => {
    const was = input.mode === "pad";
    $("fRum").hidden = true;
    if (!was) return;
    setMode(phone ? "touch" : "key");
    if (playing()) {
      pause();
      $("pNote").textContent = phone ? "手柄断开了。接回来再继续，或者改用触屏。" : "手柄断开了。接回来再继续，或者改用键盘。";
    }
  };
  const top = () => ["err", "ask", "keys", "saves", "season", "settings", "story", "result", "pause", "brief"].map($).find(e => e.id !== "err" && !e.hidden);
  /* 手柄操作菜单：摇杆或方向键把焦点移到最近的按钮，确定键按下，返回键退出 */
  const padFocus = e => {
    app.querySelectorAll(".pf").forEach(q => q.classList.remove("pf"));
    if (e) {
      e.classList.add("pf");
      e.focus({ preventScroll: true });
      if (e.scrollIntoView) e.scrollIntoView({ block: "nearest" });
    }
  };
  const padNav = () => {
    const h = pad.hit,
      sh = top();
    if (!sh) {
      if (mode !== "menu") return;
      if (pad.nav === "left") goTo(U.at - 1);
      else if (pad.nav === "right") goTo(U.at + 1);
      if (h.A || h.START) openBrief(U.at);
      else if (h.X) U.openStory(U.at);
      else if (h.BACK) openSet();
      return;
    }
    const L = [...sh.querySelectorAll("button")].filter(b => (!b.disabled && b.offsetParent !== null) || (b === $("bGo") && !b.disabled)),
      cur = L.includes(document.activeElement) ? document.activeElement : null;
    if (pad.nav) {
      if (!cur) padFocus(L.find(b => b.classList.contains("go")) || L[0]);
      else {
        const a = cur.getBoundingClientRect(),
          ax = a.left + a.width / 2,
          ay = a.top + a.height / 2;
        let D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[pad.nav];
        if (rot) D = [-D[1], D[0]];
        let best = null,
          bs = 1e9;
        for (const b of L) {
          if (b === cur) continue;
          const q = b.getBoundingClientRect(),
            dx = q.left + q.width / 2 - ax,
            dy = q.top + q.height / 2 - ay,
            f = dx * D[0] + dy * D[1],
            o = Math.abs(dx * D[1]) + Math.abs(dy * D[0]);
          if (f < 6) continue;
          const s = f + o * 2.2;
          if (s < bs) {
            bs = s;
            best = b;
          }
        }
        if (best) padFocus(best);
      }
    }
    if (h.A) (cur || L.find(b => b.classList.contains("go")) || L[0]).click();
    else if (h.B) {
      if (sh.id === "pause") $("pGo").click();
      else if (sh.id === "result") $("rM").click();
      else
        ({
          ask: () => $("aNo").click(),
          saves: () => $("vOk").click(),
          season: () => $("zX").click(),
          keys: () => $("kOk").click(),
          settings: () => $("setOk").click(),
          story: () => $("sBack").click(),
          brief: () => $("bBack").click(),
        })[sh.id]();
    } else if (h.START && sh.id === "pause") $("pGo").click();
  };
  const padStep = dt => {
    pad.sens = S.sens;
    pad.rum = !!S.rum;
    pad.poll(dt);
    if (!pad.live) return;
    if (pad.used) setMode("pad");
    if (playing()) {
      if (pad.hit.START) pause();
      else if (pad.hit.BACK) restart();
      else if (pad.hit.X) input.tearReq = true;
      if (pad.hit.Y || pad.hit.RIGHT) input.pitReq = 1;
      else if (pad.hit.LEFT) input.pitReq = -1;
      if (mode === "run") pad.feel(dt, race.P);
    } else padNav();
  };
  const hc = $("hud"),
    playing = () => mode === "run" || mode === "count";
  hc.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (!playing()) return;
    const [x, y] = U.toApp(e);
    if (e.pointerType === "touch") setMode("touch");
    else if (input.mode !== "touch") {
      if (input.lay && input.hit(input.lay.pause, x, y, 6)) pause();
      return;
    }
    try {
      hc.setPointerCapture(e.pointerId);
    } catch (q) {}
    if (input.down(e.pointerId, x, y) === "pause") pause();
  });
  hc.addEventListener("pointermove", e => {
    const [x, y] = U.toApp(e);
    input.move(e.pointerId, x, y);
  });
  for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) hc.addEventListener(k, e => input.up(e.pointerId));
  hc.addEventListener("contextmenu", e => e.preventDefault());
  document.addEventListener(
    "touchmove",
    e => {
      if (playing()) e.preventDefault();
    },
    { passive: false },
  );
  const DRIVE = /^(Arrow|Key[WASDETQ]$|Digit[1-5]$|Shift|Space)/;
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code;
    if (!$("keys").hidden) {
      if (c === "Escape" || c === "Enter") {
        e.preventDefault();
        closeKeys();
      }
      return;
    }
    if (input.mode === "pad" && !playing()) setMode("key");
    if (playing()) {
      if (c === "Escape" || c === "KeyP") {
        e.preventDefault();
        pause();
        return;
      }
      if (c === "KeyR" && !e.repeat) {
        restart();
        return;
      }
      if (c === "KeyM" && !e.repeat) {
        if (S.snd > 0) {
          S.sndPrev = S.snd;
          S.snd = 0;
        } else S.snd = S.sndPrev || 1;
        audio.bgmMuted = S.snd <= 0;
        save();
        apply();
        if (hud) hud.toast = { t: 1.1, text: S.snd > 0 ? "声音已开" : "已静音", c: "#d5dde0" };
        return;
      }
      if (DRIVE.test(c)) {
        setMode("key");
        input.key(c, true);
        e.preventDefault();
      }
      return;
    }
    if (mode === "pause" && ["settings", "ask", "saves"].every(k => $(k).hidden)) {
      if ((c === "Escape" || c === "KeyP") && !e.repeat) $("pGo").click();
      else if (c === "KeyR") restart();
      return;
    }
    if (c === "Escape") {
      for (const [k, b] of [
        ["ask", "aNo"],
        ["saves", "vOk"],
        ["season", "zX"],
      ])
        if (!$(k).hidden) return $(b).click();
      for (const k of ["settings", "story"])
        if (!$(k).hidden && !busy) {
          $(k).hidden = true;
          return;
        }
      if (!$("brief").hidden) $("bBack").click();
      return;
    }
    if (mode === "menu" && ["story", "brief", "settings", "season", "saves", "ask"].every(k => $(k).hidden)) {
      if (c === "ArrowRight") goTo(U.at + 1);
      else if (c === "ArrowLeft") goTo(U.at - 1);
      else if (c === "Enter" && !(document.activeElement && document.activeElement.closest("button"))) openBrief(U.at);
    }
  });
  addEventListener("keyup", e => input.key(e.code, false));

  /* ---------- 主循环 ---------- */
  const H = 1 / 120;
  let fpsN = 0,
    fpsT = 0,
    fpsV = 0;
  const count = now => {
    if (!fpsT || now - fpsT > 2500) {
      fpsT = now;
      fpsN = 0;
      return;
    }
    fpsN++;
    if (now - fpsT >= 500) {
      fpsV = Math.round((fpsN * 1000) / (now - fpsT));
      fpsN = 0;
      fpsT = now;
      if (hud) hud.fps = S.fps ? fpsV : 0;
      if (!$("settings").hidden) gpuInfo();
    }
  };
  setInterval(() => {
    if (!input.gyro || $("settings").hidden) return;
    for (let i = 0; i < 6; i++) gyro.step(0.01);
    $("gyI").style.left = 50 + G.clamp(gyro.step(0), -1, 1) * 46 + "%";
  }, 60);
  let gyLost = 0,
    padT = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    padStep(Math.min(0.1, (now - padT) / 1000 || 0));
    padT = now;
    if (mode === "pause" && !$("settings").hidden && view && !busy) {
      try {
        view.render(0.0001);
        count(now);
      } catch (e) {
        console.error(e);
      }
      last = 0;
      return;
    }
    if (mode !== "run" && mode !== "count" && mode !== "end") {
      last = 0;
      return;
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    count(now);
    try {
      if (mode === "count" && lit) {
        const a = Math.min(5, Math.floor((cnt0 - cnt) / 0.72) + 1);
        cnt -= dt;
        const b = Math.min(5, Math.floor((cnt0 - cnt) / 0.72) + 1);
        if (b !== a) {
          hud.lights = b;
          audio.beep();
        }
        input.update(dt, race.P.u);
        if (cnt <= 0) {
          mode = "run";
          lit = hud.lights = 0;
          audio.beep(true);
        }
      } else if (mode === "count") {
        const a = Math.ceil(cnt / 0.8);
        cnt -= dt;
        const b = Math.ceil(cnt / 0.8);
        if (b !== a) {
          if (b > 0) {
            $("count").textContent = b;
            audio.beep();
          }
        }
        input.update(dt, race.P.u);
        if (cnt <= 0) {
          mode = "run";
          $("count").hidden = true;
          audio.beep(true);
        }
      } else {
        /* 每帧正好推进 dt，分成不超过 1/120 秒的几小步：画面里的车和屏幕刷新始终同步，不会一帧走两步、下一帧走一步地抖 */ const n =
            Math.max(1, Math.ceil(dt / H - 0.02)),
          h = dt / n;
        for (let i = 0; i < n; i++) {
          input.update(h, race.P.u);
          if (mode === "run") race.step(h, input);
          else race.coast(h);
        }
      }
      if (input.pitReq) {
        if (race.pitKey) race.pitKey(input.pitReq);
        input.pitReq = 0;
      }
      if (input.tyReq) {
        if (race.pit && race.choices().includes(input.tyReq)) race.pickTyre(input.tyReq);
        input.tyReq = null;
      }
      if (input.tearReq) {
        input.tearReq = false;
        if (view.tear()) audio.event({ type: "tear" });
      }
      for (const e of race.ev) {
        view.event(e);
        hud.event(e);
        audio.event(e);
        if ((e.type === "wall" || e.type === "hit" || e.type === "burst") && phone && navigator.vibrate) {
          try {
            navigator.vibrate(e.type === "burst" ? 160 : Math.min(130, 14 + (e.v || 3) * 9) | 0);
          } catch (q) {}
        }
        if (pad.live && input.mode === "pad") {
          if (e.type === "burst") pad.rumble(1, 0.8, 420);
          else if (e.type === "wall" || e.type === "hit") {
            const k = Math.min(1, 0.18 + (e.v || 3) * 0.08);
            pad.rumble(k, k * 0.7, (90 + 110 * k) | 0);
          }
        }
      }
      race.ev.length = 0;
      // 帧率不够先降分辨率，再省后视镜和阴影，宽裕了再升回来；结果记下来，下次进关直接用。自动档省到底仍然慢，下次进关换低一档。放在画之前：改尺寸会清空画布，画完再改会闪一下黑
      if (mode === "run" && pace && !document.hidden) {
        if (pace.push(dt)) {
          if (dprK !== pace.k) {
            dprK = pace.k;
            resize();
          }
          view.eco(pace.eco);
          S.pace[tier()] = { k: pace.k, eco: pace.eco };
          save();
        }
        if (pace.stuck && S.gq === "auto" && !S.lowered && tier() > 0) {
          S.lowered = 1;
          S.down = (S.down || 0) + 1;
          save();
        }
      }
      if (input.gyro && input.mode === "touch" && !gyro.live) {
        gyLost += dt;
        if (gyLost > 1.2) {
          gyLost = 0;
          gyOff("陀螺仪没有数据了，已换回触屏滑动。");
          hud.toast = { t: 2.4, text: "改用触屏转向", c: "#ffe08a" };
        }
      } else gyLost = 0;
      hud.update(dt);
      if (hud.newMsg) {
        hud.newMsg = false;
        audio.radio();
      }
      audio.update(dt, mode === "count");
      view.render(mode === "count" ? 0.0001 : dt);
      hudT += dt;
      if (hudT > (pace && pace.eco ? 0.03 : 0.0125)) {
        hud.dt = hudT;
        hudT = 0;
        const c = $("hud"),
          g = c.getContext("2d");
        g.clearRect(0, 0, c.width, c.height);
        hud.draw(g, c.width, c.height, c._r);
      }
      if (mode === "run" && race.state !== "run") {
        mode = "end";
        if (race.L.season) U.season.settle();
        endT = race.state === "win" ? 2.6 : 1.5;
        input.clear();
      } else if (mode === "end") {
        endT -= dt;
        if (endT <= 0) finish();
      }
    } catch (e) {
      console.error(e);
      mode = "dead";
      drive(false);
      showErr("运行出错：" + e.message);
    }
  };
  delete S.lowered;
  resize();
  goTo(U.at);
  requestAnimationFrame(frame);
  audio.loadBgmManifest();
  audio.loadSavedBgm();
  addEventListener("click", () => audio.unlock(), { once: true, capture: true });
  addEventListener("keydown", () => audio.unlock(), { once: true, capture: true });
  /* 页面更新时保留当前关卡 */
  const hot = globalThis.claude && globalThis.claude.hot;
  const boot = d => {
    goTo(d && d.lv != null ? d.lv : U.at);
    if (d && d.playing) openBrief(U.at);
  };
  if (hot && hot.snapshot) hot.snapshot(() => ({ lv: mode === "menu" ? U.at : lv, playing: mode !== "menu" }));
  if (hot && hot.ready) hot.ready(boot);
  else boot(null);
  /* 上次选了陀螺仪：能直接读到就接着用；读不到的（比如 iOS 每次都要点一下）等第一次点击再开 */
  if (phone && S.steer === "gyro") {
    const back = sess("gyBack");
    sess("gyBack", "");
    gyro.rot = rot;
    gyro.listen();
    gyro.heard(1000).then(ok => {
      if (ok) {
        gyro.center = S.gc || 0;
        gyro.sens = S.sens;
        input.gyro = gyro;
        gNote("陀螺仪已打开，像握方向盘一样左右转动手机。");
        gyUI();
        if (back === "set") openSet();
        else if (back === "brief" && mode === "menu" && $("brief").hidden) openBrief(U.at);
      } else
        addEventListener(
          "click",
          () => {
            if (S.steer === "gyro" && !input.gyro) gyOn();
          },
          { once: true, capture: true },
        );
    });
  }
  G.app = {
    get race() {
      return race;
    },
    get mode() {
      return mode;
    },
    get view() {
      return view;
    },
    get rot() {
      return rot;
    },
    get tier() {
      return tier();
    },
    get hud() {
      return hud;
    },
    input,
    gyro,
    pad,
    resize,
  };
}
