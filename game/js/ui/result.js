/* 结算页：名次表、本场数据和最好成绩。 */
"use strict";
G.Result = U => {
  const { $, S, save, audio } = U;

  /* 多圈比赛的结算：名次表和每圈数据 */
  const table = () => {
    const A = U.race.result.rows,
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
          G.DRIVERS[q.driver].name,
          q.status === "dnf" ? "退赛" : q.lapsDown ? "+" + q.lapsDown + " 圈" : k ? "+" + q.gap.toFixed(1) : G.fmtTime(q.time),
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
  /* 排位赛的结算：每个人最后一节的成绩，也就是发车顺序 */
  const finishQ = () => {
    const L = U.cur(),
      sn = U.season.result(),
      A = U.race.result.rows,
      me = A.find(q => q.me),
      win = U.race.state === "win";
    U.mode = "result";
    U.drive(false);
    audio.pause(true, win);
    $("rK").textContent = L.tag;
    $("rT").textContent = me.pos === 1 ? "杆位" : "第 " + me.pos + " 位发车";
    $("rR").textContent = U.race.reason;
    $("rTab").replaceChildren(...U.season.qualiRows(A));
    $("rTab").hidden = false;
    fillS([
      ...me.q.map((t, k) => ["Q" + (k + 1), t == null ? "没有成绩" : G.fmtLap(t)]),
      ["作废", U.race.voids + " 圈"],
      ["难度", U.race.diff.name],
    ]);
    $("rH").textContent = sn.text;
    $("rA").textContent = "去正赛";
    $("rA").onclick = () => {
      $("result").hidden = true;
      U.openBrief(U.SE);
    };
    $("rB").hidden = $("rEasy").hidden = true;
    show();
  };
  const finishS = () => {
    const L = U.cur(),
      win = U.race.state === "win",
      P = U.race.finalPos,
      sh = !!L.short,
      sn = L.season && U.season.result(),
      tot = U.race.result.rows.find(q => q.me).time;
    U.mode = "result";
    U.drive(false);
    audio.pause(true, win);
    $("rK").textContent = sn ? L.tag : sh ? "短赛，" + L.place + "，" + U.race.laps + " 圈" : L.year + " 年" + L.gp;
    const title = win
      ? { br26: "从最后一排追到领奖台", ad26: "收官战是你的" }[L.id] || (P === 1 ? "第一个冲线" : "站上领奖台")
      : P <= 3
        ? "差一点"
        : "第 " + P + " 名完赛";
    $("rT").textContent = (sn && (sn.title || (U.race.quit && "退赛"))) || title;
    $("rR").textContent = U.race.reason;
    const rows = [
      ["名次", U.race.quit ? "退赛" : "第 " + P + " 名"],
      ["总用时", tot == null ? "没有完赛" : G.fmtTime(tot)],
    ];
    if (sn) rows.unshift(...sn.rows);
    if (U.race.lapTs.length) rows.push(["最快一圈", G.fmtTime(U.race.best)]);
    if (U.race.pit) rows.push(["进站", U.race.stops + " 次"]);
    rows.push(["碰撞", U.race.contact + " 次"], ["难度", U.race.diff.name]);
    fillS(rows);
    table();
    $("rTab").hidden = false;
    $("rH").textContent = sn ? sn.text : win && !sh ? L.story[L.story.length - 1] : sh ? L.goal : L.how;
    if (sn) return seasonTail();
    const k = U.bestKey(L, U.race.diff.id),
      score = -P * 1e4 - tot,
      b = S.best[k];
    if ((sh || win) && (!b || score > b.score)) {
      S.best[k] = { score, text: "第 " + P + " 名，" + G.fmtTime(tot) };
      save();
      U.saves.sync();
    }
    if (win) U.losses = 0;
    else U.losses++;
    tail(win);
  };
  const show = () => {
    $("result").hidden = false;
    $("result").scrollTop = 0;
    if (!U.phone) $("rA").focus();
  };
  /* 赛季里冲线后成绩就定了，所以没有“再试一次” */
  const seasonTail = () => {
    $("rA").textContent = "看积分榜";
    $("rA").onclick = () => {
      U.toMenu();
      U.season.open();
    };
    $("rB").hidden = $("rEasy").hidden = true;
    show();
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
    const nx = win && U.lv < U.NH - 1;
    $("rA").textContent = win ? (nx ? "下一关" : "再开一次") : "再试一次";
    $("rA").onclick = () => {
      if (nx) {
        $("result").hidden = true;
        U.openBrief(U.lv + 1);
      } else U.restart();
    };
    $("rB").hidden = !nx;
    $("rB").textContent = "再开一次";
    $("rB").onclick = U.restart;
    $("rEasy").hidden = win || S.aid === 2 || U.losses < 2;
    show();
  };
  const finish = () => {
    if (U.race.L.quali) return finishQ();
    if (U.race.L.sprint) return finishS();
    $("rTab").hidden = true;
    const L = U.LV[U.lv],
      win = U.race.state === "win";
    U.mode = "result";
    U.drive(false);
    audio.pause(true, win);
    $("rK").textContent = L.year + " 年" + L.gp;
    $("rT").textContent = win ? { br08: "你是世界冠军", gb20: "带伤冲线", br16: "站上领奖台", ad21: "你是世界冠军" }[L.id] : "差一点";
    $("rR").textContent = U.race.reason;
    const rows = [["用时", G.fmtTime(U.race.t)]];
    const mg = U.race.margin;
    if (win && mg != null && isFinite(mg))
      rows.push([
        { br08: mg >= 0 ? "领先格洛克" : "落后格洛克", gb20: "领先维斯塔潘", ad21: "领先汉密尔顿" }[L.id],
        Math.abs(mg).toFixed(2) + " 秒",
      ]);
    if (L.id === "gb20") rows.push(["左前胎剩余", Math.round(U.race.tyre * 100) + "%"]);
    if (L.id === "br16") rows.push(["名次", "第 " + (U.race.finalPos || U.race.position) + " 名"]);
    rows.push(["碰撞", U.race.contact + " 次"], ["难度", U.race.diff.name]);
    fillS(rows);
    $("rH").textContent = win ? L.story[L.story.length - 1] : L.how;
    if (win) {
      U.losses = 0;
      const score = L.id === "br16" ? -U.race.t : mg == null ? 0 : mg,
        k = U.bestKey(L, U.race.diff.id),
        b = S.best[k];
      if (!b || score > b.score) {
        S.best[k] = {
          score,
          text: L.id === "br16" ? "第 3 名，" + G.fmtTime(U.race.t) : (mg >= 0 ? "领先 " : "落后 ") + Math.abs(mg).toFixed(2) + " 秒",
        };
        save();
        U.saves.sync();
      }
    } else U.losses++;
    tail(win);
  };
  $("rM").onclick = U.toMenu;
  $("rEasy").onclick = () => {
    S.aid = 2;
    save();
    U.restart();
  };
  return { finish };
};
