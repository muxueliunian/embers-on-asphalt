/* 页面流程：选关 → 赛前说明 → 倒计时 → 比赛 → 结算；横屏容器、画质档、设置与暂停；主循环与自适应分辨率。 */
"use strict";
{
  const $ = id => document.getElementById(id),
    LV = [...G.LEVELS, ...G.SHORTS],
    NH = G.LEVELS.length,
    app = $("app"),
    KEY = "lastkm.v1";
  const S = Object.assign(
    {
      aid: 1,
      auto: 0,
      sens: 1,
      line: 1,
      snd: 1,
      bgm: 0.7,
      cam: 1,
      halo: 0,
      fov: 1,
      sh: 0,
      sz: 0,
      steer: "touch",
      rum: 1,
      keysSeen: 0,
      keysPit: 0,
      sl: 5,
      sw: "dry",
      st: "auto",
      gc: 0,
      gq: "auto",
      fps: 0,
      best: {},
      seen: {},
      at: 0,
    },
    (() => {
      try {
        return JSON.parse(localStorage.getItem(KEY)) || {};
      } catch (e) {
        return {};
      }
    })(),
  );
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
    } catch (e) {}
  };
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

  /* ---------- 陀螺仪 ---------- */
  const gNote = t => {
      $("gyN").textContent = t;
      $("bSN").textContent = t;
    },
    sess = (k, v) => {
      try {
        if (v === undefined) return sessionStorage.getItem(k);
        sessionStorage.setItem(k, v);
      } catch (e) {}
      return null;
    };
  const wait = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(r, ms, null))]);
  const gyOff = t => {
    gyro.stop();
    input.gyro = null;
    S.steer = "touch";
    save();
    gNote(t || "");
    gyUI();
  };
  const gyUI = () => {
    for (const id of ["fSteer", "bSteer"])
      choice(
        id,
        [
          ["触屏滑动", "touch"],
          ["陀螺仪", "gyro"],
        ],
        "steer",
        () => {
          if (S.steer === "gyro") gyOn();
          else gyOff();
        },
      );
    const on = S.steer === "gyro" && !!input.gyro;
    $("gy").hidden = !on;
    $("pCal").hidden = !on;
    if (race && mode === "menu") $("bC").textContent = ctl(cur());
  };
  let gyB = false;
  /* 必须从点击里进来。先向页面宿主要权限（同意后页面会自己刷新一次），再看有没有真实数据 */
  const gyOn = async () => {
    if (gyB) return;
    gyB = true;
    gNote("正在读取陀螺仪");
    const ok = gyro.ask();
    S.steer = "gyro";
    save();
    gyUI();
    try {
      const host = globalThis.claude && claude.use;
      if (host && !sess("gyAsked")) {
        const p = await wait(claude.use("permissions"), 5000);
        if (p && p.request) {
          const st = p.state ? await wait(p.state("motion"), 2500) : null;
          if (st !== "unavailable") {
            sess("gyAsked", "1");
            sess("gyBack", $("settings").hidden ? "brief" : "set");
            await wait(p.request(["motion"]), 60000);
          }
        }
      }
      const granted = await ok;
      gyro.rot = rot;
      gyro.listen();
      let live = await gyro.heard(1200);
      if (!live && !granted) {
        await wait(gyro.ask(), 30000);
        live = await gyro.heard(1000);
      }
      if (S.steer !== "gyro") return;
      if (!live) {
        gyOff("这里读不到陀螺仪，已换回触屏滑动。请用手机浏览器（HTTPS）打开后再试。");
        return;
      }
      gyro.center = S.gc || 0;
      gyro.sens = S.sens;
      input.gyro = gyro;
      gNote("像握方向盘一样左右转动手机。手指按在左下方仍可滑动转向。");
      gyUI();
    } finally {
      gyB = false;
    }
  };
  const gyCal = () => {
    S.gc = gyro.calibrate();
    save();
  };
  $("gyC").onclick = () => {
    gyCal();
    gNote("已把现在的角度设为正中。");
  };
  $("pCal").onclick = () => {
    gyCal();
    $("pCal").textContent = "已校准";
    setTimeout(() => {
      $("pCal").textContent = "校准陀螺仪";
    }, 1200);
  };

  /* ---------- 设备与画质档 ---------- */
  const mq = q => {
    try {
      return matchMedia(q).matches;
    } catch (e) {
      return false;
    }
  };
  const phone = (mq("(pointer: coarse)") && !mq("(any-pointer: fine)")) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  input.mode = phone ? "touch" : "key";
  app.classList.toggle("key", !phone);
  let gpu = null; /* {name, exact}：浏览器给不出具体型号时 exact 为 false */
  const readGpu = gl => {
    let n = "";
    try {
      const x = gl.getExtension("WEBGL_debug_renderer_info");
      if (x) n = gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || "";
      if (!n) n = gl.getParameter(gl.RENDERER) || "";
    } catch (e) {}
    const raw = String(n);
    let m = raw.replace(/^ANGLE \((.*)\)$/, "$1");
    const p = m.split(/,\s*/);
    if (p.length > 1) m = p[1];
    m = m
      .replace(/\s*\(0x[0-9a-fA-F]+\)/g, "")
      .replace(/\s+(Direct3D|OpenGL|Vulkan|D3D).*$/i, "")
      .replace(/^ANGLE Metal Renderer:\s*/i, "")
      .replace(/\/PCIe\/SSE2/i, "")
      .trim();
    const vague = !m || /^(WebKit WebGL|Mozilla|WebGL|Generic Renderer)$/i.test(m) || /or similar/i.test(raw);
    return { name: m, exact: !vague };
  };
  const auto = () => {
    const n = gpu ? gpu.name : "";
    if (phone) {
      if (/Adreno \(TM\) (7[3-9]|8)\d|Adreno (7[3-9]|8)\d|Apple (A1[5-9]|M)|Mali-G7[1-9]|Immortalis|Xclipse/i.test(n)) return 2;
      if (/Mali-G5|Mali-T|Adreno.* [3-5]\d\d|Adreno.* 6[01]\d|PowerVR/i.test(n)) return 0;
      return 1;
    }
    if (/SwiftShader|llvmpipe|Basic Render/i.test(n)) return 0;
    if (/RTX\s*(40[7-9]|50[7-9]|30[89])0|RX\s*(7[89]|9[07]|69)\d0/i.test(n)) return 4;
    if (/RTX|GTX\s*(10[678]|16)|RX\s*[5-9]\d{3}|Arc.*[AB][57]\d0|M\d (Pro|Max|Ultra)/i.test(n)) return 3;
    if (/Intel|UHD|Iris|Radeon\(TM\) (Graphics|Vega)|Radeon Graphics/i.test(n)) return 1;
    return 2;
  };
  const tier = () => {
    const t = S.gq === "auto" || S.gq == null ? auto() : S.gq;
    return G.clamp(t - (S.gq === "auto" ? S.down || 0 : 0), 0, phone ? 2 : 4);
  };

  /* ---------- 选关 ---------- */
  /* 选好圈数、天气之后的关卡。历史关卡就是它自己 */
  const cur = i => {
      const L = LV[i == null ? lv : i];
      return L.short ? G.shortLevel(L, { sky: S.sw }) : L;
    },
    lvKey = L => (L.short ? L.id + "_" + S.sl + (L.sky === "rain" ? "r" : "") : L.id);
  /* 最好成绩按难度分开记，键是“关卡@难度”。没有 @ 的是分难度之前留下的，照样显示，不再更新 */
  const bestKey = (L, d) => lvKey(L) + "@" + d;
  const mkRace = () => {
    const L = cur(),
      d = G.diff(S.aid),
      o = { aid: d.aid, pace: d.pace };
    if (L.short) Object.assign(o, { laps: S.sl, sky: L.sky || "dry", tyre: S.st });
    if (L.sprint) o.seed = (Math.random() * 1e9) | 0;
    const r = G.newRace(L, o);
    r.diff = d;
    return r;
  };
  const bestText = L => {
    const d = G.diff(S.aid),
      b = S.best[bestKey(L, d.id)],
      old = S.best[lvKey(L)],
      out = [];
    const w = L.short ? S.sl + " 圈" + (L.sky === "rain" ? "变天" : "干地") : "";
    if (b) out.push(w + "“" + d.name + "”最好成绩：" + b.text);
    if (old) out.push((b ? "" : w) + "以前的最好成绩（没分难度）：" + old.text);
    return out.join("。");
  };
  $("bg").innerHTML = LV.map(L => `<img src="${L.poster}" alt="">`).join("");
  $("thumbs").innerHTML = LV.map(
    (L, i) =>
      `<button type="button"${L.short ? ' class="sh"' : ""} data-i="${i}" aria-label="${L.short ? "短赛，" : L.year + " 年" + L.gp + "，"}${L.title}"><img src="${L.poster}" alt=""><span>${L.short ? L.place : L.year}</span></button>`,
  ).join("");
  $("tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-t]");
    if (b) goTo(+b.dataset.t ? NH : 0);
  });
  const goTo = i => {
    S.at = i = G.clamp(i, 0, LV.length - 1);
    const L = LV[i];
    [...$("bg").children].forEach((e, k) => e.classList.toggle("on", k === i));
    [...$("thumbs").children].forEach((e, k) => {
      e.setAttribute("aria-pressed", k === i);
      e.hidden = !!LV[k].short !== !!L.short;
    });
    [...$("tabs").children].forEach((e, k) => e.setAttribute("aria-pressed", k === (L.short ? 1 : 0)));
    $("info").innerHTML =
      `<p class="gp">${L.short ? "短赛，2026 赛车，12 辆车" : L.year + " 年" + L.gp + "，" + L.driver + "，" + L.lapText}</p><h2>${L.title}</h2><p class="goal">${L.short ? L.about : L.goal}</p><p class="best">${bestText(cur(i))}</p><div class="row"><button class="go" type="button" data-go="1">开始</button><button type="button" data-story="1">${L.short ? "比赛规则" : "当年发生了什么"}</button></div>`;
  };
  $("thumbs").addEventListener("click", e => {
    const b = e.target.closest("[data-i]");
    if (b) goTo(+b.dataset.i);
  });
  $("info").addEventListener("click", e => {
    if (e.target.closest("[data-go]")) openBrief(S.at);
    else if (e.target.closest("[data-story]")) openStory(S.at);
  });
  {
    let x0 = null;
    $("menu").addEventListener("pointerdown", e => {
      x0 = e.target.closest("button") ? null : toApp(e)[0];
    });
    $("menu").addEventListener("pointerup", e => {
      if (x0 == null) return;
      const d = toApp(e)[0] - x0;
      x0 = null;
      if (Math.abs(d) > 46) goTo(S.at - Math.sign(d));
    });
  }

  /* ---------- 面板 ---------- */
  const paras = (el, A) => {
    el.replaceChildren(
      ...A.map(t => {
        const p = document.createElement("p");
        p.textContent = t;
        return p;
      }),
    );
  };
  const openStory = i => {
    const L = LV[i];
    lv = i;
    $("sK").textContent = (L.short ? "短赛，" : L.year + " 年" + L.gp + "，") + L.place;
    $("sT").textContent = L.short ? "比赛规则" : L.title;
    paras($("sB"), L.story || []);
    $("sN").textContent = L.note || "";
    $("story").hidden = false;
  };
  $("sBack").onclick = () => {
    $("story").hidden = true;
  };
  $("sGo").onclick = () => {
    $("story").hidden = true;
    openBrief(lv);
  };
  const choice = (id, opts, key, cb) => {
    const f = $(id);
    f.setAttribute("role", "radiogroup");
    f.querySelectorAll("button").forEach(b => b.remove());
    opts.forEach(([t, v]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = t;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", S[key] === v);
      b.onclick = () => {
        S[key] = v;
        save();
        f.querySelectorAll("button").forEach(q => q.setAttribute("aria-checked", q === b));
        apply();
        if (cb) cb();
      };
      f.append(b);
    });
  };
  const bgmUI = saving => {
    const hasCustom = !!audio.bgmCustomUrl,
      hasMan = audio.hasManifestBgm();
    $("bgmClr").hidden = !hasCustom;
    $("bgmNote").textContent = hasCustom
      ? "当前本地音乐：" +
        (audio.bgmCustomName || "已选择") +
        (saving
          ? "（正在保存到本机浏览器…）"
          : audio.bgmCustomSaved
            ? "（已保存在本机浏览器，下次自动播放）"
            : "（仅本次生效，浏览器未允许本地保存）")
      : hasMan
        ? "已加载 game/bgm/ 背景音乐"
        : "点上方选择本地音乐（仅存在你本机浏览器，不上传服务器），或配置 game/bgm/manifest.json。";
  };
  $("bgmPick").onclick = () => {
    audio.unlock();
    $("bgmFile").click();
  };
  $("bgmFile").onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    audio.unlock();
    if (S.bgm <= 0) {
      S.bgm = 0.7;
      save();
      apply();
      $("fBgm")
        .querySelectorAll("button")
        .forEach((b, i) => b.setAttribute("aria-checked", i === 2));
    }
    audio.bgmMuted = false;
    const p = audio.setCustomBgm(f);
    bgmUI(true);
    Promise.resolve(p).then(() => {
      if (!$("settings").hidden) bgmUI();
    });
    e.target.value = "";
  };
  $("bgmClr").onclick = () => {
    audio.setCustomBgm(null);
    bgmUI();
  };
  const apply = () => {
    $("aidNote").textContent = G.diff(S.aid).note + (mode === "pause" ? " 重新开始后生效。" : "");
    input.auto = !!S.auto;
    input.sens = gyro.sens = S.sens;
    if (view) {
      view.camK = S.cam;
      const t = view.seat;
      if (t.fov !== S.fov || t.h !== S.sh || t.z !== S.sz || t.halo !== S.halo)
        view.setSeat({ fov: S.fov, h: S.sh, z: S.sz, halo: S.halo });
    }
    audio.setVolume(S.snd);
    audio.setBgmVolume(S.bgm);
    if (view) view.w.roadU.uGuide.value = S.line;
    gpuInfo();
  };
  const gpuInfo = () => {
    if (!renderer) {
      try {
        mkRenderer();
      } catch (e) {}
    }
    $("gName").textContent = !gpu || !gpu.name ? "浏览器没有提供型号" : gpu.exact ? gpu.name : gpu.name + "（浏览器只给了大概型号）";
    const t = tier();
    $("qNote").textContent =
      (S.gq === "auto" ? "自动选了“" + G.QUALITY[t].name + "”。" : "") +
      [
        "省电优先，适合老设备。",
        "倒影和抗锯齿都有，画面和流畅兼顾。",
        phone ? "手机最高，画面更细。" : "不下载高清材质，适合轻薄本和老显卡。",
        "电脑档，换高清材质，适合中高端独立显卡。",
        "电脑最高，按 RTX 4070 这一级准备，超采样渲染。",
      ][t];
    $("gSize").textContent = view ? view.pipe.w + " × " + view.pipe.h : "进关后显示";
    $("gFps").textContent = view && fpsV ? fpsV + " 帧每秒" : "进关后显示";
  };
  const QO = () => [["自动", "auto"], ...G.QUALITY.slice(0, phone ? 3 : 5).map((q, i) => [q.name, i])];
  const openSet = () => {
    audio.unlock();
    choice(
      "fAid",
      G.DIFF.map(d => [d.name, d.id]),
      "aid",
      () => {
        if (mode === "menu") goTo(S.at);
      },
    );
    choice(
      "fAuto",
      [
        ["关", 0],
        ["开", 1],
      ],
      "auto",
    );
    choice(
      "fSens",
      [
        ["低", 0.75],
        ["中", 1],
        ["高", 1.35],
      ],
      "sens",
    );
    choice(
      "fLine",
      [
        ["显示", 1],
        ["隐藏", 0],
      ],
      "line",
    );
    choice(
      "fCam",
      [
        ["强", 1],
        ["弱", 0.4],
        ["关", 0],
      ],
      "cam",
    );
    choice(
      "fHalo",
      [
        ["完整", 0],
        ["半透明", 1],
        ["隐藏", 2],
      ],
      "halo",
    );
    choice(
      "fFov",
      [
        ["窄", 0.86],
        ["标准", 1],
        ["宽", 1.14],
      ],
      "fov",
    );
    choice(
      "fSh",
      [
        ["低", -0.03],
        ["标准", 0],
        ["高", 0.035],
      ],
      "sh",
    );
    choice(
      "fSz",
      [
        ["靠前", -0.05],
        ["标准", 0],
        ["靠后", 0.06],
      ],
      "sz",
    );
    gyUI();
    choice(
      "fRum",
      [
        ["开", 1],
        ["关", 0],
      ],
      "rum",
      () => {
        if (S.rum) {
          pad.rum = true;
          pad.rumble(0.5, 0.5, 180);
        }
      },
    );
    $("fRum").hidden = !pad.canRumble;
    choice(
      "fSnd",
      [
        ["关", 0],
        ["低", 0.35],
        ["中", 0.7],
        ["高", 1],
      ],
      "snd",
    );
    choice(
      "fBgm",
      [
        ["关", 0],
        ["低", 0.3],
        ["中", 0.7],
        ["高", 1],
      ],
      "bgm",
      () => {
        if (S.bgm > 0) audio.bgmMuted = false;
        audio.syncBgm();
      },
    );
    bgmUI();
    Promise.all([audio.loadBgmManifest(), audio.loadSavedBgm()]).then(() => {
      if (!$("settings").hidden) bgmUI();
    });
    choice(
      "fFps",
      [
        ["关", 0],
        ["开", 1],
      ],
      "fps",
    );
    choice("fQ", QO(), "gq", () => {
      S.down = 0;
      S.pace = {};
      save();
      if (mode === "pause") rebuild();
    });
    $("settings").hidden = false;
    apply();
  };
  $("btnSet").onclick = openSet;
  $("pSet").onclick = openSet;
  $("setOk").onclick = () => {
    if (!busy) $("settings").hidden = true;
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
    gpu = readGpu(gl);
    renderer = new THREE.WebGLRenderer({ canvas: cv, context: gl });
    cv.addEventListener("webglcontextlost", e => {
      e.preventDefault();
      showErr("画面被系统回收了，请刷新页面；反复出现就把画质调低一档。");
      mode = "dead";
    });
  };
  /* 竖着拿手机时，把整个界面顺时针转 90 度，始终是横屏 */
  const toApp = e => (rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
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
  const ctl = L =>
    input.mode === "touch"
      ? (S.steer === "gyro" ? "像握方向盘一样转动手机来转向，" : "左下角滑动转向，") +
        "右下角按油门和刹车" +
        (L.ers ? "，长按“电能”加速" : "") +
        (L.pit ? "，点“进站”请求换胎，再点换一种" : "") +
        "。路上的虚线是参考线，变红就该刹车。"
      : input.mode === "pad"
        ? G.zhKey(
            "左摇杆转向，" +
              pad.names.RT +
              " 油门，" +
              pad.names.LT +
              " 刹车" +
              (L.ers ? "，按住 " + pad.names.A + " 用电能" : "") +
              (L.pit ? "，按 " + pad.names.Y + " 进站和换胎" : "") +
              "，" +
              pad.names.START +
              "暂停。路上的虚线是参考线，变红就该刹车。",
          )
        : "方向键或 A D 转向，↑ 或 W 油门，↓ 或 S 刹车" +
          (L.ers ? "，按住 Shift 用电能" : "") +
          (L.pit ? "，Q 进站和换胎" : "") +
          "，R 重来，Esc 暂停。路上的虚线是参考线，变红就该刹车。";
  /* 准备画面：素材 → 场景 → 编译着色器。画质档或关卡没变时直接复用 */
  const prepare = async (L, on, alive) => {
    if (!renderer) mkRenderer();
    const t = tier(),
      key = L.id + "/" + L.env + "/" + t;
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
    $("bShort").hidden = !L.short;
    if (!L.short) return;
    const again = () => openBrief(lv),
      W = LV[lv].rainEnv,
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
    lv = i;
    const L = cur(),
      my = ++loading;
    audio.unlock();
    $("err").hidden = true;
    $("bK").textContent = L.short ? "短赛，" + L.place : L.year + " 年" + L.gp + "，" + L.lapText;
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
  $("bBack").onclick = () => {
    loading++;
    $("brief").hidden = true;
    toMenu();
  };
  const depart = () => {
    audio.unlock();
    if (input.mode !== "touch" && (!S.keysSeen || (LV[lv].pit && !S.keysPit))) {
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
    audio.setBgmScene(LV[lv].id);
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
    $("pNote").textContent = "";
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
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  addEventListener("blur", () => {
    input.clear();
    if (!phone) pause();
  });

  /* ---------- 结算 ---------- */
  /* 多圈比赛的结算：名次表和每圈数据 */
  const table = () => {
    const A = race.table,
      i = A.findIndex(q => q.me),
      show = new Set([0, 1, 2, i - 1, i, i + 1, i + 2].filter(k => k >= 0 && k < A.length));
    for (let k = 0; show.size < Math.min(8, A.length) && k < A.length; k++) show.add(k);
    const rows = [...show].sort((a, b) => a - b);
    $("rTab").replaceChildren(
      ...rows.map((k, j) => {
        const q = A[k],
          tr = document.createElement("tr");
        if (q.me) tr.className = "me";
        if (j && rows[j - 1] !== k - 1) tr.classList.add("gap");
        for (const t of [
          q.pos,
          q.name,
          q.down > 50 ? "退赛" : q.down ? "+" + q.down + " 圈" : k ? "+" + q.gap.toFixed(1) : G.fmtTime(q.t),
          q.stops + " 停",
        ]) {
          const d = document.createElement("td");
          d.textContent = t;
          tr.append(d);
        }
        return tr;
      }),
    );
  };
  const finishS = () => {
    const L = cur(),
      win = race.state === "win",
      P = race.finalPos,
      sh = !!L.short,
      tot = (race.table.find(q => q.me) || race).t;
    mode = "result";
    drive(false);
    audio.pause(true, win);
    $("rK").textContent = sh ? "短赛，" + L.place + "，" + race.laps + " 圈" : L.year + " 年" + L.gp;
    $("rT").textContent = win
      ? { br26: "从最后一排追到领奖台", ad26: "收官战是你的" }[L.id] || (P === 1 ? "第一个冲线" : "站上领奖台")
      : P <= 3
        ? "差一点"
        : "第 " + P + " 名完赛";
    $("rR").textContent = race.reason;
    const rows = [
      ["名次", "第 " + P + " 名"],
      ["总用时", G.fmtTime(tot)],
    ];
    if (race.lapTs.length) rows.push(["最快一圈", G.fmtTime(race.best)]);
    if (race.pit) rows.push(["进站", race.stops + " 次"]);
    rows.push(["碰撞", race.contact + " 次"], ["难度", race.diff.name]);
    fillS(rows);
    table();
    $("rTab").hidden = false;
    $("rH").textContent = win && !sh ? L.story[L.story.length - 1] : sh ? L.goal : L.how;
    const k = bestKey(L, race.diff.id),
      score = -P * 1e4 - tot,
      b = S.best[k];
    if ((sh || win) && (!b || score > b.score)) {
      S.best[k] = { score, text: "第 " + P + " 名，" + G.fmtTime(tot) };
      save();
    }
    if (win) losses = 0;
    else losses++;
    tail(win);
  };
  const fillS = rows =>
    $("rS").replaceChildren(
      ...rows.flatMap(([a, b]) => {
        const t = document.createElement("dt"),
          d = document.createElement("dd");
        t.textContent = a;
        d.textContent = b;
        return [t, d];
      }),
    );
  const tail = win => {
    const nx = win && lv < NH - 1;
    $("rA").textContent = win ? (nx ? "下一关" : "再开一次") : "再试一次";
    $("rA").onclick = () => {
      if (nx) {
        $("result").hidden = true;
        openBrief(lv + 1);
      } else restart();
    };
    $("rB").hidden = !nx;
    $("rB").textContent = "再开一次";
    $("rB").onclick = restart;
    $("rEasy").hidden = win || S.aid === 2 || losses < 2;
    $("result").hidden = false;
    $("result").scrollTop = 0;
    if (!phone) $("rA").focus();
  };
  const finish = () => {
    if (race.L.sprint) return finishS();
    $("rTab").hidden = true;
    const L = LV[lv],
      win = race.state === "win";
    mode = "result";
    drive(false);
    audio.pause(true, win);
    $("rK").textContent = L.year + " 年" + L.gp;
    $("rT").textContent = win ? { br08: "你是世界冠军", gb20: "带伤冲线", br16: "站上领奖台", ad21: "你是世界冠军" }[L.id] : "差一点";
    $("rR").textContent = race.reason;
    const rows = [["用时", G.fmtTime(race.t)]];
    const mg = race.margin;
    if (win && mg != null && isFinite(mg))
      rows.push([
        { br08: mg >= 0 ? "领先格洛克" : "落后格洛克", gb20: "领先维斯塔潘", ad21: "领先汉密尔顿" }[L.id],
        Math.abs(mg).toFixed(2) + " 秒",
      ]);
    if (L.id === "gb20") rows.push(["左前胎剩余", Math.round(race.tyre * 100) + "%"]);
    if (L.id === "br16") rows.push(["名次", "第 " + (race.finalPos || race.position) + " 名"]);
    rows.push(["碰撞", race.contact + " 次"], ["难度", race.diff.name]);
    fillS(rows);
    $("rH").textContent = win ? L.story[L.story.length - 1] : L.how;
    if (win) {
      losses = 0;
      const score = L.id === "br16" ? -race.t : mg == null ? 0 : mg,
        k = bestKey(L, race.diff.id),
        b = S.best[k];
      if (!b || score > b.score) {
        S.best[k] = {
          score,
          text: L.id === "br16" ? "第 3 名，" + G.fmtTime(race.t) : (mg >= 0 ? "领先 " : "落后 ") + Math.abs(mg).toFixed(2) + " 秒",
        };
        save();
      }
    } else losses++;
    tail(win);
  };
  $("rM").onclick = toMenu;
  $("rEasy").onclick = () => {
    S.aid = 2;
    save();
    restart();
  };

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
      pit = !L || !!L.pit;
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
    if (!L || L.pit) S.keysPit = 1;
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
  const top = () => ["err", "keys", "settings", "story", "result", "pause", "brief"].map($).find(e => e.id !== "err" && !e.hidden);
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
      if (pad.nav === "left") goTo(S.at - 1);
      else if (pad.nav === "right") goTo(S.at + 1);
      if (h.A || h.START) openBrief(S.at);
      else if (h.X) openStory(S.at);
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
    const [x, y] = toApp(e);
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
    const [x, y] = toApp(e);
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
    if (mode === "pause" && $("settings").hidden) {
      if ((c === "Escape" || c === "KeyP") && !e.repeat) $("pGo").click();
      else if (c === "KeyR") restart();
      return;
    }
    if (c === "Escape") {
      for (const k of ["settings", "story"])
        if (!$(k).hidden && !busy) {
          $(k).hidden = true;
          return;
        }
      if (!$("brief").hidden) $("bBack").click();
      return;
    }
    if (mode === "menu" && ["story", "brief", "settings"].every(k => $(k).hidden)) {
      if (c === "ArrowRight") goTo(S.at + 1);
      else if (c === "ArrowLeft") goTo(S.at - 1);
      else if (c === "Enter" && !(document.activeElement && document.activeElement.closest("button"))) openBrief(S.at);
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
  goTo(S.at || 0);
  requestAnimationFrame(frame);
  audio.loadBgmManifest();
  audio.loadSavedBgm();
  addEventListener("click", () => audio.unlock(), { once: true, capture: true });
  addEventListener("keydown", () => audio.unlock(), { once: true, capture: true });
  /* 页面更新时保留当前关卡 */
  const hot = globalThis.claude && globalThis.claude.hot;
  const boot = d => {
    goTo(d && d.lv != null ? d.lv : S.at || 0);
    if (d && d.playing) openBrief(S.at);
  };
  if (hot && hot.snapshot) hot.snapshot(() => ({ lv: mode === "menu" ? S.at : lv, playing: mode !== "menu" }));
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
        else if (back === "brief" && mode === "menu" && $("brief").hidden) openBrief(S.at);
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
