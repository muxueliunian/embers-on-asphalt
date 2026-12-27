/* 选关页：历史关卡、短赛、最好成绩和关卡说明。 */
"use strict";
G.Menu = U => {
  const { $, S } = U;

  const LV = [...G.LEVELS, ...G.SHORTS],
    NH = G.LEVELS.length;
  /* ---------- 选关 ---------- */
  /* 选好圈数、天气之后的关卡。历史关卡就是它自己 */
  const cur = i => {
      const L = LV[i == null ? U.lv : i];
      return L.short ? G.shortLevel(L, { sky: S.sw }) : L;
    },
    lvKey = L => (L.short ? L.id + "_" + S.sl + (L.sky === "rain" ? "r" : "") : L.id);
  /* 最好成绩按难度分开记，键是“关卡@难度”。没有 @ 的是分难度之前留下的，照样显示，不再更新 */
  const bestKey = (L, d) => lvKey(L) + "@" + d;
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
    U.at = i = G.clamp(i, 0, LV.length - 1);
    const L = LV[i];
    U.store.pick(L.id);
    [...$("bg").children].forEach((e, k) => e.classList.toggle("on", k === i));
    [...$("thumbs").children].forEach((e, k) => {
      e.setAttribute("aria-pressed", k === i);
      e.hidden = !!LV[k].short !== !!L.short;
    });
    [...$("tabs").children].forEach((e, k) => e.setAttribute("aria-pressed", k === (L.short ? 1 : 0)));
    $("info").innerHTML =
      `<p class="gp">${L.short ? "短赛，2026 赛车，12 辆车" : L.year + " 年" + L.gp + "，" + L.driver + "，" + L.lapText}</p><h2>${L.title}</h2><p class="goal">${L.short ? L.about : L.goal}</p><p class="best"></p><div class="row"><button class="go" type="button" data-go="1">开始</button><button type="button" data-story="1">${L.short ? "比赛规则" : "当年发生了什么"}</button></div>`;
    $("info").querySelector(".best").textContent = bestText(cur(i)); // 成绩可能来自读入的文件，只当文字放
  };
  $("thumbs").addEventListener("click", e => {
    const b = e.target.closest("[data-i]");
    if (b) goTo(+b.dataset.i);
  });
  $("info").addEventListener("click", e => {
    if (e.target.closest("[data-go]")) U.openBrief(U.at);
    else if (e.target.closest("[data-story]")) openStory(U.at);
  });
  {
    let x0 = null;
    $("menu").addEventListener("pointerdown", e => {
      x0 = e.target.closest("button") ? null : U.toApp(e)[0];
    });
    $("menu").addEventListener("pointerup", e => {
      if (x0 == null) return;
      const d = U.toApp(e)[0] - x0;
      x0 = null;
      if (Math.abs(d) > 46) goTo(U.at - Math.sign(d));
    });
  }

  /* ---------- 关卡说明 ---------- */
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
    U.lv = i;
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
    U.openBrief(U.lv);
  };
  const at = LV.findIndex(l => l.id === S.atId);
  return { at: Math.max(0, at), LV, NH, cur, bestKey, goTo };
};
