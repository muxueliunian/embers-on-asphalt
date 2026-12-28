/* 存档页：看浏览器里的进度，存成文件，读取文件，自动更新一个本地文件，换回备份。格式和检查在 save.js。 */
"use strict";
G.Saves = U => {
  const { $, S, store, phone } = U,
    auto = new G.AutoFile(S, G.AutoFile.openKv(), () => redraw());
  const when = t => {
      if (!t) return "没有记录";
      const d = new Date(t),
        z = n => String(n).padStart(2, "0");
      return d.getMonth() + 1 + " 月 " + d.getDate() + " 日 " + z(d.getHours()) + ":" + z(d.getMinutes());
    },
    say = t => ($("vN").textContent = t);

  /* 一份进度的几行说明 */
  const season = st => {
    if (!st) return "没有";
    const se = G.SEASONS[st.id],
      n = G.Season.done(st).length,
      me = G.Season.drivers(st).find(d => d.id === se.me);
    return n < se.rounds.length
      ? "跑完 " + n + " 站，共 " + se.rounds.length + " 站" + (n ? "，第 " + me.pos + "，" + me.pts + " 分" : "")
      : "已结束，第 " + me.pos + "，" + me.pts + " 分";
  };
  const facts = p => [
    ["赛季", season(p.season)],
    ["以前的赛季", (p.past || []).length + " 个"],
    ["最好成绩", Object.keys(p.best).length + " 条"],
  ];
  const now = () => G.Save.progress(S);
  const pair = (d, at, head) => [
    ["", "现在", head],
    ...facts(now()).map((r, i) => [...r, facts(d)[i][1]]),
    ...(at ? [["保存时间", "", when(at)]] : []),
  ];

  /* ---------- 页面 ---------- */
  const redraw = () => {
    if ($("saves").hidden) {
      if (U.refresh) U.refresh();
      return;
    }
    $("vB").textContent = !store.ok
      ? "这个浏览器现在不让保存，关掉页面进度就没了。请存成文件。"
      : store.note || "进度一有变化就自动存在这个浏览器里。换浏览器、换设备，或者清理浏览器数据，就要靠文件。";
    $("vNow").replaceChildren(
      ...facts(now()).flatMap(r =>
        r.map((t, i) => {
          const e = document.createElement(i ? "dd" : "dt");
          e.textContent = t;
          return e;
        }),
      ),
    );
    $("vBack").hidden = !store.backup();
    const s = auto.state;
    $("vAuto").hidden = !G.AutoFile.ok();
    $("vAN").textContent = {
      none: "也可以选一个本地文件，以后进度一变就自动写进去。",
      ask: "自动更新“" + auto.name + "”。浏览器要你再允许一次。",
      on: "正在自动更新“" + auto.name + "”。" + (auto.at ? "上次写入：" + when(auto.at) + "。" : ""),
      clash: "“" + auto.name + "”里不是上次写进去的内容，可能是别的设备改的。已经停下来，没有盖掉它。",
      lost: "找不到“" + auto.name + "”，可能被移走或改名了。重新选一个文件吧。",
      fail: "“" + auto.name + "”写不进去，可能正被别的程序占用。",
    }[s];
    $("vA").textContent = { none: "选一个文件自动更新", ask: "允许", clash: "处理一下", lost: "重新选文件", fail: "再试一次" }[s] || "";
    $("vA").hidden = s === "on";
    $("vAX").hidden = s === "none";
  };
  const open = () => {
    say("");
    $("saves").hidden = false;
    $("saves").scrollTop = 0;
    redraw();
    if (!phone) $("vOut").focus();
  };
  const close = () => {
    $("saves").hidden = true;
    U.refresh();
  };
  $("vOk").onclick = close;
  $("setSaves").onclick = open;

  /* 文件窗口只能由真正的点击、触摸或按键打开，手柄按出来的不算 */
  const real = () => {
    const a = navigator.userActivation;
    if (!a || a.isActive) return true;
    say("手柄打不开文件窗口，请用鼠标、键盘或触屏点这个按钮。");
    return false;
  };

  /* ---------- 存成文件 ---------- */
  const fileName = () => {
    const d = new Date(),
      z = n => String(n).padStart(2, "0");
    return "胎痕未冷存档-" + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + ".json";
  };
  $("vOut").onclick = () => {
    const url = URL.createObjectURL(new Blob([G.Save.pack(S, Date.now(), "")], { type: "application/json" })),
      a = document.createElement("a");
    a.href = url;
    a.download = fileName();
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    say("已交给浏览器下载，文件名是“" + a.download + "”，一般在“下载”文件夹里。");
  };

  /* ---------- 读取文件 ---------- */
  const TYPES = [{ description: "胎痕未冷存档", accept: { "application/json": [".json"] } }];
  const load = async (f, handle) => {
    let r;
    if (f.size > G.Save.MAX) r = { err: "big", text: G.Save.ERR.big + "现在的进度没有改动。" };
    else
      try {
        r = G.Save.read(await f.text());
      } catch (e) {
        r = { err: "io", text: "浏览器没能打开这个文件。现在的进度没有改动。" };
      }
    if (r.err) return say("“" + f.name + "”：" + r.text);
    preview(r, handle);
  };
  /* 先给人看清楚要换掉什么，点了才换 */
  const preview = (r, handle, done) => {
    const d = r.data,
      a = S.season,
      b = d.season,
      n = st => G.Season.done(st).length;
    let t = "赛季会换成文件里的，最好成绩两边合并、留更好的那条。现在的进度会先备份，随时能换回来。";
    if (a && !b) t = "文件里没有赛季，读入后现在的赛季会清掉。" + t;
    else if (a && b && a.born === b.born && n(b) < n(a)) t = "注意：文件里是同一个赛季，但少跑了 " + (n(a) - n(b)) + " 站。" + t;
    const go = link => async () => {
      if (!store.replace(G.Save.merge(S, d), Date.now())) return say("浏览器不让保存备份，所以没有读入。现在的进度没有改动。");
      U.refresh();
      say("读入完成。想反悔就点“换回之前的进度”。");
      if (done) await done();
      else if (link) await auto.use(handle, r.stamp).catch(() => say("进度读入了，但浏览器没有允许更新这个文件。"));
      else sync();
      redraw();
    };
    U.ask({
      title: "用文件里的进度？",
      text: t,
      table: pair(d, r.savedAt, "文件里"),
      ok: "读入",
      act: go(false),
      more: handle && "读入，并自动更新这个文件",
      act2: go(true),
    });
  };
  $("vIn").onclick = async () => {
    if (!real()) return;
    if (!phone && G.AutoFile.ok()) {
      try {
        const [h] = await showOpenFilePicker({ types: TYPES });
        return load(await h.getFile(), h);
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    $("vFile").click();
  };
  $("vFile").onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (f) load(f);
    e.target.value = "";
  };
  $("vBack").onclick = () => {
    const b = store.backup();
    if (!b) return redraw();
    U.ask({
      title: "换回之前的进度？",
      text: "这是 " + when(b.at) + " 替换之前留的备份。换回去之后，现在的进度会变成新的备份。",
      table: pair(b.data, 0, "备份"),
      ok: "换回去",
      act: () => {
        say(store.restore(Date.now()) ? "已经换回去了。" : "浏览器不让保存，所以没有换。现在的进度没有改动。");
        sync();
        U.refresh();
        redraw();
      },
    });
  };

  /* ---------- 自动更新的文件 ---------- */
  const choose = async () => {
    try {
      const h = await showSaveFilePicker({ suggestedName: "胎痕未冷存档.json", types: TYPES });
      if (!(await auto.use(h))) say("浏览器没有允许写这个文件。");
    } catch (e) {
      if (e.name !== "AbortError") say("这里打不开保存窗口，请用“存成文件”。");
    }
  };
  $("vA").onclick = async () => {
    const s = auto.state;
    if (s === "fail") return auto.write();
    if (s === "clash") {
      const o = auto.other,
        cover = () => auto.write(true);
      if (o.err)
        return U.ask({
          title: "用现在的进度盖掉这个文件？",
          text: "“" + auto.name + "”读不出来：" + G.Save.ERR[o.err],
          ok: "盖掉",
          act: cover,
        });
      return U.ask({
        title: "文件和浏览器里的进度不一样",
        text: "选文件里的：赛季换成文件里的，最好成绩合并，现在的先备份。选现在的：文件会被盖掉。",
        table: pair(o.data, o.savedAt, "文件里"),
        ok: "用文件里的",
        act: () => {
          if (!store.replace(G.Save.merge(S, o.data), Date.now())) return say("浏览器不让保存备份，所以没有读入。");
          U.refresh();
          return auto.write(true);
        },
        more: "用现在的盖掉文件",
        act2: cover,
      });
    }
    if (!real()) return;
    if (s === "ask") {
      if (!(await auto.allow().catch(() => false))) say("浏览器没有允许，所以暂时没有更新文件。浏览器里的进度照常保存。");
    } else choose();
  };
  $("vAX").onclick = () => auto.stop();

  let timer = 0;
  /* 进度变了就叫一声。短时间里的几次变化合成一次写入 */
  const sync = () => {
    clearTimeout(timer);
    if (auto.state === "on" || auto.state === "fail") timer = setTimeout(() => auto.write(), 300);
  };
  /* 选关页上要提醒的事，没有就是空的 */
  const alert = () =>
    !store.ok
      ? "这个浏览器不让保存进度，跑完记得在“存档”里存成文件。"
      : store.note
        ? store.note + (store.found ? "" : "可以在“存档”里读取文件。")
        : {
            ask: "自动更新的存档文件要你再允许一次，点“存档”。",
            clash: "存档文件里有别的进度，点“存档”看一下。",
            lost: "找不到自动更新的存档文件，点“存档”重新选。",
            fail: "存档文件写不进去，点“存档”再试。",
          }[auto.state] || "";
  if (G.AutoFile.ok()) auto.init();
  return { saves: { open, close, sync, alert, auto, redraw } };
};
