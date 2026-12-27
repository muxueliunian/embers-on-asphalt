/* 设置页：各项选择、陀螺仪开关、显卡识别与自动画质。U 是 main.js 里各个页面共用的对象。 */
"use strict";
G.Settings = U => {
  const { $, app, S, save, input, gyro, pad, audio } = U;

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
    if (U.race && U.mode === "menu") $("bC").textContent = U.ctl(U.cur());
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
      gyro.rot = U.rot;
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
    gpu = { name: m, exact: !vague };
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

  /* ---------- 设置页 ---------- */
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
    $("aidNote").textContent = G.diff(S.aid).note + (U.mode === "pause" ? " 重新开始后生效。" : "");
    input.auto = !!S.auto;
    input.sens = gyro.sens = S.sens;
    if (U.view) {
      U.view.camK = S.cam;
      const t = U.view.seat;
      if (t.fov !== S.fov || t.h !== S.sh || t.z !== S.sz || t.halo !== S.halo)
        U.view.setSeat({ fov: S.fov, h: S.sh, z: S.sz, halo: S.halo });
    }
    audio.setVolume(S.snd);
    audio.setBgmVolume(S.bgm);
    if (U.view) U.view.w.roadU.uGuide.value = S.line;
    gpuInfo();
  };
  const gpuInfo = () => {
    if (!U.renderer) {
      try {
        U.mkRenderer();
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
    $("gSize").textContent = U.view ? U.view.pipe.w + " × " + U.view.pipe.h : "进关后显示";
    $("gFps").textContent = U.view && U.fpsV ? U.fpsV + " 帧每秒" : "进关后显示";
  };
  const QO = () => [["自动", "auto"], ...G.QUALITY.slice(0, phone ? 3 : 5).map((q, i) => [q.name, i])];
  const openSet = () => {
    audio.unlock();
    choice(
      "fAid",
      G.DIFF.map(d => [d.name, d.id]),
      "aid",
      () => {
        if (U.mode === "menu") U.goTo(S.at);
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
      if (U.mode === "pause") U.rebuild();
    });
    $("settings").hidden = false;
    apply();
  };
  $("btnSet").onclick = openSet;
  $("pSet").onclick = openSet;
  $("setOk").onclick = () => {
    if (!U.busy) $("settings").hidden = true;
  };
  return { phone, sess, gNote, gyOn, gyOff, gyUI, readGpu, tier, choice, apply, gpuInfo, openSet };
};
