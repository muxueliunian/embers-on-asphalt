/* 赛季的页面：选关页上的赛季标签、赛程和积分榜、每站的说明与结算。积分怎么算在 sim/season.js。 */
"use strict";
G.SeasonUI = U => {
  const { $, S, save } = U,
    R = G.Season,
    ID = R.open(); // 新开的赛季。跑到一半的可能是更早的一版
  let lvl = null, // 正在跑的这一场，排位赛或正赛，结算之后也不变
    tab = "d",
    shown = null, // 正在看哪一站的成绩
    seeQ = false; // 看的是那一站的排位赛

  const st = () => S.season,
    se = () => G.SEASONS[st() ? st().id : ID],
    no = r => se().rounds.indexOf(r) + 1,
    short = R.short,
    qOf = r => st() && st().quali[r.id],
    sky = r => (r.sky === "rain" ? "变天" : short(r).env.startsWith("night") ? "夜间" : "干地"),
    name = id => (id === se().me ? "你" : G.DRIVERS[id].name),
    over = () => !!st() && !R.next(st()),
    mine = A => A.find(d => d.id === se().me),
    save_ = () => {
      save();
      U.saves.sync();
    };
  /* 旧版赛季一场都没跑过，就直接换成现在的 */
  const renew = () => {
    if (st() && se().closed && !R.done(st()).length && !Object.keys(st().quali).length) S.season = R.fresh(ID, st().born);
  };
  /* 用过哪些难度：“标准 4 站、进阶 2 站” */
  const diffs = L => {
    const ids = [...new Set(L)];
    if (ids.length < 2) return ids.length ? G.diff(ids[0]).name : "";
    return ids.map(d => G.diff(d).name + " " + L.filter(q => q === d).length + " 站").join("、");
  };
  const used = () => R.done(st()).map(r => st().res[r.id].diff);
  /* “排第 2，落后诺里斯 7 分” */
  const place = () => {
    const A = R.drivers(st()),
      me = mine(A),
      o = A[me.pos === 1 ? 1 : 0],
      d = Math.abs(o.pts - me.pts);
    const gap = d ? (me.pos === 1 ? "领先" : "落后") + name(o.id) + " " + d + " 分" : "和" + name(o.id) + "同分";
    return "积分榜第 " + me.pos + "，" + gap;
  };
  const slot = r => "第 " + (R.grid(st(), r).indexOf(se().me) + 1) + " 位发车";
  const redo = n => (n > 1 ? "，重开过 " + (n - 1) + " 次" : "");

  /* ---------- 选关页 ---------- */
  const posterOf = r => U.LV.indexOf(short(r));
  const thumbs = () => {
    for (const r of se().rounds) {
      const b = $("thumbs").querySelector(`[data-r="${r.id}"]`),
        res = st() && st().res[r.id],
        nx = st() ? R.next(st()) : se().rounds[0],
        q = res && res.rows.find(d => d.driver === se().me);
      b.querySelector("span").textContent = q ? (R.classified(se(), res, q) ? "第 " + q.pos + " 名" : "未完赛") : "第 " + no(r) + " 站";
      b.setAttribute("aria-label", "第 " + no(r) + " 站，" + short(r).place + "，" + sky(r) + (q ? "，已跑完" : ""));
      b.setAttribute("aria-pressed", r === nx);
    }
  };
  /* 选关页左边的文字，返回背景用哪张海报 */
  const menu = () => {
    renew();
    const nx = st() ? R.next(st()) : se().rounds[0],
      n = se().rounds.length;
    let k, t, g, b, go;
    if (!st()) {
      k = se().name + "，" + n + " 站，" + se().grid.length + " 辆车";
      t = "从第 1 站开始";
      g = "三条赛道各跑两次，有干地、变天和夜赛。前十名按 F1 正赛计分，跑完 " + n + " 站看谁是冠军。";
      b = "每站先跑排位赛定发车顺序。正赛约 7 到 12 分钟，可以分几次跑完，进度自动保存。";
      go = "开始赛季";
    } else if (over()) {
      const me = mine(R.drivers(st()));
      k = se().name + "，已经结束";
      t = me.pos === 1 ? "你是年度冠军" : "年度第 " + me.pos + " 名";
      g = me.pts + " 分。" + place() + "。";
      b = "难度：" + diffs(used());
      go = "看最终排名";
    } else {
      k = se().name + "，第 " + no(nx) + " 站，共 " + n + " 站";
      t = short(nx).place;
      g = sky(nx) + "，" + nx.laps + " 圈，" + (qOf(nx) ? slot(nx) : "先跑排位赛") + "。" + (R.done(st()).length ? place() + "。" : "");
      b = "现在的难度：" + G.diff(S.aid).name + "。每站都可以换，积分榜会记下来。";
      go = qOf(nx) ? "去正赛" : "去排位赛";
    }
    const alert = U.saves.alert();
    $("info").innerHTML =
      '<p class="gp"></p><h2></h2><p class="goal"></p><p class="best"></p><div class="row"><button class="go" type="button" data-go="1"></button>' +
      '<button type="button" data-season="1"></button><button type="button" data-saves="1">存档</button></div>';
    const q = c => $("info").querySelector(c);
    q(".gp").textContent = k;
    q("h2").textContent = t;
    q(".goal").textContent = g;
    q(".best").textContent = alert || b;
    q(".go").textContent = go;
    q("[data-season]").textContent = st() && !over() ? "积分榜" : "赛程";
    q("[data-season]").hidden = over();
    thumbs();
    return posterOf(nx || se().rounds[n - 1]);
  };

  /* ---------- 赛程和积分榜 ---------- */
  const el = (t, text, cls) => {
    const e = document.createElement(t);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const fill = (head, rows) =>
    $("zTab").replaceChildren(
      ...[head, ...rows.map(r => r.cells)].map((c, i) => {
        const tr = el("tr", null, i && rows[i - 1].me ? "me" : "");
        tr.append(...c.map(t => el(i ? "td" : "th", t)));
        return tr;
      }),
    );
  /* 排位赛的名次表。每一节淘汰的人之间画一道线 */
  const qualiRows = A =>
    A.map((q, i) => {
      const n = q.q.length,
        t = q.q[n - 1],
        tr = el("tr", null, q.driver === se().me ? "me" : "");
      if (i && A[i - 1].q.length !== n) tr.classList.add("gap");
      tr.append(...[q.pos, name(q.driver), t == null ? "没有成绩" : G.fmtLap(t), "Q" + n].map(x => el("td", x)));
      return tr;
    });
  const draw = () => {
    const s = st() || R.fresh(ID),
      nx = R.next(s),
      has = R.done(s).length > 0;
    $("zT").textContent = se().name;
    $("zR").replaceChildren(
      ...se().rounds.map(r => {
        const res = s.res[r.id],
          q = res && res.rows.find(d => d.driver === se().me),
          b = el("button", null, r === nx ? "now" : ""),
          pts = q && R.points(se(), res, q);
        b.type = "button";
        b.disabled = !res && !qOf(r);
        b.setAttribute("aria-pressed", shown === r);
        b.append(
          el("i", no(r)),
          el("b", short(r).place),
          el("span", sky(r) + "，" + r.laps + " 圈"),
          el(
            "em",
            q
              ? R.classified(se(), res, q)
                ? "第 " + q.pos + " 名，" + pts + " 分"
                : "未完赛"
              : qOf(r)
                ? slot(r)
                : r === nx
                  ? "下一站"
                  : "",
          ),
        );
        b.onclick = () => {
          shown = shown === r ? null : r;
          seeQ = !!shown && !res;
          draw();
        };
        return b;
      }),
    );
    for (const b of $("zK").children) {
      b.setAttribute("aria-pressed", !shown && b.dataset.k === tab);
      if (b.dataset.k !== "q") continue;
      b.hidden = !shown || !qOf(shown) || !s.res[shown.id];
      b.textContent = seeQ ? "看正赛" : "看排位";
    }
    const gr = shown && R.grid(s, shown);
    if (shown && seeQ) {
      const tr = el("tr");
      tr.append(...["", "第 " + no(shown) + " 站排位，" + short(shown).place, "成绩", ""].map(t => el("th", t)));
      $("zTab").replaceChildren(tr, ...qualiRows(qOf(shown).rows));
    } else if (shown) {
      const res = s.res[shown.id];
      fill(
        ["", "第 " + no(shown) + " 站，" + short(shown).place, ...(gr ? ["发车"] : []), "差距", "进站", "积分"],
        res.rows.map((q, i) => ({
          me: q.driver === se().me,
          cells: [
            q.pos,
            name(q.driver),
            ...(gr ? [gr.indexOf(q.driver) + 1] : []),
            q.status === "dnf" ? "退赛" : q.lapsDown ? "+" + q.lapsDown + " 圈" : i ? "+" + q.gap.toFixed(1) : G.fmtTime(q.time),
            q.stops,
            R.points(se(), res, q) || "",
          ],
        })),
      );
    } else if (tab === "t")
      fill(
        ["", "车队", "车手", "积分"],
        R.teams(s).map(t => ({
          me: t.team.drivers.includes(se().me),
          cells: [has ? t.pos : "", t.team.name, t.team.drivers.map(name).join("、"), t.pts],
        })),
      );
    else
      fill(
        ["", "车手", "车队", "胜", "积分"],
        R.drivers(s).map(d => ({ me: d.id === se().me, cells: [has ? d.pos : "", name(d.id), d.team.name, d.n[1] || "", d.pts] })),
      );
    const note = [];
    if (shown) {
      const res = s.res[shown.id],
        q = qOf(shown);
      if (res) note.push("正赛难度：" + G.diff(res.diff).name + redo(res.tries) + "。");
      note.push(
        q
          ? "排位" + (q.tries ? "难度：" + G.diff(q.diff).name + redo(q.tries) : "赛没有跑，最后一位发车") + "。"
          : "这一站是加排位赛之前跑的，没有排位成绩。",
      );
    } else if (st() && !nx) note.push("难度：" + diffs(used()) + "。");
    else
      note.push(
        "每站先跑排位赛，排位的名次就是正赛的发车顺序。不跑排位就没有成绩，从最后一位发车。" +
          "成绩出来后就定了；之前可以重开，会记下次数。",
      );
    if (!shown && nx && se().closed)
      note.push("这是早先的版本，只有 " + se().grid.length + " 辆车，会照原样跑完。重新开始就是 " + G.SEASONS[ID].grid.length + " 辆车的新赛季。");
    $("zN").textContent = note.join("");
    const past = (S.past || []).slice(-3).reverse();
    $("zP").textContent = past.length
      ? "以前的赛季：" +
        past.map(p => [p.pos === 1 ? "冠军" : "第 " + p.pos + " 名", p.pts + " 分", diffs(p.diffs)].join("，")).join("；") +
        "。"
      : "";
    $("zGo").textContent = !st() ? "开始赛季" : nx ? (qOf(nx) ? "去正赛" : "去排位赛") : "再来一季";
    $("zNew").hidden = !st() || !nx || (!has && !Object.keys(Object.assign({}, s.tries, s.qtries, s.quali)).length);
  };
  const open = r => {
    shown = r && st() && (st().res[r.id] || qOf(r)) ? r : null;
    seeQ = !!shown && !st().res[r.id];
    draw();
    $("season").hidden = false;
    $("season").scrollTop = 0;
    if (!U.phone) $("zGo").focus();
  };
  const close = () => {
    $("season").hidden = true;
    U.refresh();
  };
  $("zX").onclick = close;
  for (const b of $("zK").children)
    b.onclick = () => {
      if (b.dataset.k === "q") seeQ = !seeQ;
      else {
        tab = b.dataset.k;
        shown = null;
      }
      draw();
    };
  $("zSave").onclick = () => U.saves.open();
  $("zGo").onclick = () => {
    if (over()) return again();
    $("season").hidden = true;
    U.openBrief(U.SE);
  };
  const begin = () => {
    S.season = R.fresh(ID, Date.now());
    save_();
  };
  /* 跑完的赛季已经记进“以前的赛季”，可以直接开新的；没跑完的先问一声，并且留备份 */
  const again = () => {
    if (over()) {
      begin();
      shown = null;
      draw();
      U.refresh();
      return;
    }
    U.ask({
      title: "放弃这个赛季，重新开始？",
      text: "已经跑完的 " + R.done(st()).length + " 站会清空。清空前会备份，在“存档”里能换回来。",
      ok: "重新开始",
      act: () => {
        const p = G.Save.progress(S);
        p.season = R.fresh(ID, Date.now());
        if (!U.store.replace(p, Date.now())) return U.ask({ title: "没有重新开始", text: "浏览器不让保存备份，所以赛季没有动。" });
        U.saves.sync();
        shown = null;
        draw();
        U.refresh();
      },
    });
  };
  $("zNew").onclick = again;
  $("info").addEventListener("click", e => {
    if (e.target.closest("[data-season]")) open();
    else if (e.target.closest("[data-saves]")) U.saves.open();
  });

  /* ---------- 比赛 ---------- */
  /* 要去下一场时调用：这一站没有排位成绩就先排位，有了就是正赛。没有赛季就开一个；已经跑完就改看最终排名，返回 false */
  const ready = () => {
    renew();
    if (over()) {
      open();
      return false;
    }
    if (!st()) begin();
    const r = R.next(st()),
      own = {
        season: { round: r.id, born: st().born, laps: r.laps },
        title: short(r).place,
        tag: se().name + "，第 " + no(r) + " 站，" + sky(r) + "，" + r.laps + " 圈",
      };
    if (qOf(r)) {
      own.goal = slot(r) + "，中途必须进站一次。" + (R.done(st()).length ? place() + "。" : "");
      lvl = Object.assign({}, R.level(st(), r), own);
    } else {
      const L = R.qualiLevel(st(), r),
        n = se().grid.length,
        [a, b] = L.quali.out;
      own.tag = se().name + "，第 " + no(r) + " 站，排位赛，" + (L.sky === "rain" ? "湿地" : sky(r) === "夜间" ? "夜间" : "干地");
      own.goal = "每节跑一圈。Q1 前 " + (n - a) + " 名、Q2 前 " + (n - a - b) + " 名晋级，Q3 争杆位。名次就是正赛的发车顺序。";
      own.how =
        "从最后一段路带速起跑，过线开始计时，三节连着跑，每圈都是新胎、满电。整场只有 " +
        L.quali.spare +
        " 圈补跑：没晋级或者作废时自动用掉。整辆车冲出路肩，这一圈作废。跳过排位就从最后一位发车。";
      lvl = Object.assign({}, L, own);
    }
    return true;
  };
  const round = () => se().rounds.find(r => r.id === lvl.season.round);
  /* 另一个标签页可能已经换了赛季，或者跑完了这一站 */
  const same = () => !!st() && st().born === lvl.season.born && R.next(st()) === round() && !qOf(round()) === !!lvl.quali;
  const start = () => {
    if (!same()) return;
    const T = lvl.quali ? st().qtries : st().tries,
      k = lvl.season.round;
    T[k] = (T[k] || 0) + 1;
    save_();
  };
  /* 冲线或退赛的当下就记成绩，不等结算页 */
  let lost = false;
  const settle = () => {
    lost = !same();
    if (lost) return;
    if (lvl.quali) {
      R.recordQuali(st(), round(), U.race.result);
      return save_();
    }
    R.record(st(), round(), U.race.result);
    if (over()) {
      const me = mine(R.drivers(st()));
      S.past = [...(S.past || []), { id: st().id, end: Date.now(), pos: me.pos, pts: me.pts, diffs: used() }].slice(-100);
    }
    save_();
  };
  /* 结算页上赛季的部分 */
  const result = () => {
    if (lost) return { rows: [], text: "这个赛季在别的页面里已经变了，这一站的成绩没有记进去。" };
    if (lvl.quali) return { rows: [], text: "成绩已经定了，正赛按这个顺序发车。" + round().laps + " 圈，" + sky(round()) + "。" };
    const res = st().res[lvl.season.round],
      q = res.rows.find(d => d.driver === se().me),
      me = mine(R.drivers(st())),
      nx = R.next(st());
    return {
      rows: [
        ["本站积分", R.points(se(), res, q)],
        ["赛季积分", me.pts + " 分，第 " + me.pos + " 名"],
      ],
      title: over() ? (me.pos === 1 ? "你是年度冠军" : "") : "",
      text:
        (q.status === "fin" && !R.classified(se(), res, q) ? "圈数没跑够九成，不算完赛。" : "") +
        (over() ? "赛季结束，" : "") +
        place() +
        "。" +
        (over() ? "" : "下一站" + short(nx).place + "，" + sky(nx) + "，先跑排位赛。"),
    };
  };
  /* 不跑排位：没有成绩，最后一位发车。对手的成绩照样算出来 */
  const skip = then =>
    U.ask({
      title: "跳过这一站的排位赛？",
      text: "没有成绩的人排在最后，你会从第 " + se().grid.length + " 位发车。跳过后这一站不能再跑排位。",
      ok: "跳过",
      act: () => {
        const d = G.diff(S.aid);
        if (same()) R.recordQuali(st(), round(), G.newRace(lvl, { aid: d.aid, pace: d.pace, diff: d.id, seed: lvl.seed }).skip());
        save_();
        then();
      },
    });
  return {
    cur: () => lvl || (ready(), lvl),
    menu,
    open,
    close,
    ready,
    start,
    settle,
    result,
    skip,
    qualiRows,
    draw: () => !$("season").hidden && draw(),
  };
};
