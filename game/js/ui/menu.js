/* 选关页：历史关卡、短赛、赛季入口、最好成绩和关卡说明。 */
"use strict";
G.Menu = U => {
  const { $, S } = U;

  const LV = [...G.LEVELS, ...G.SHORTS],
    NH = G.LEVELS.length,
    SE = LV.length, // 排在最后的一格是赛季
    ROUNDS = G.SEASONS[G.Season.open()].rounds;
  /* ---------- 选关 ---------- */
  /* 选好圈数、天气之后的关卡。历史关卡就是它自己 */
  const cur = i => {
      if (i == null) i = U.lv;
      if (i === SE) return U.season.cur();
      const L = LV[i];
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
  // 大图选到才下载，下载完之前先铺着小图。列表都用小图，藏着的标签页里的不下载
  const small = poster => poster.replace("poster-", "thumb-");
  $("bg").innerHTML = LV.map(() => `<img alt="">`).join("");
  const thumb = (cls, attr, poster, text) =>
    `<button type="button"${cls} ${attr}><img loading="lazy" src="${small(poster)}" alt=""><span>${text}</span></button>`;
  $("thumbs").innerHTML = [
    ...LV.map((L, i) => {
      const say = (L.short ? "短赛，" : L.year + " 年" + L.gp + "，") + L.title;
      return thumb(L.short ? ' class="sh"' : "", `data-i="${i}" aria-label="${say}"`, L.poster, L.short ? L.place : L.year);
    }),
    ...ROUNDS.map(r => thumb(' class="sh"', `data-r="${r.id}"`, G.SHORTS.find(l => l.track === r.track).poster, "")),
  ].join("");
  $("tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-t]");
    if (b) goTo([0, NH, SE][b.dataset.t]);
  });
  const goTo = i => {
    U.at = i = G.clamp(i, 0, SE);
    const L = LV[i],
      kind = i < NH ? 0 : i < SE ? 1 : 2;
    U.store.pick(L ? L.id : "season");
    [...$("thumbs").children].forEach((e, k) => {
      if (k < SE) e.setAttribute("aria-pressed", k === i);
      e.hidden = kind !== (k < NH ? 0 : k < SE ? 1 : 2);
    });
    $("thumbs").classList.toggle("many", [...$("thumbs").children].filter(e => !e.hidden).length > 15); // 宽屏上多排一列
    [...$("tabs").children].forEach((e, k) => e.setAttribute("aria-pressed", k === kind));
    const bg = L ? i : U.season.menu();
    [...$("bg").children].forEach((e, k) => {
      if (k === bg && !e.getAttribute("src")) {
        e.setAttribute("style", `background:url(${small(LV[k].poster)}) 50% 45%/cover`);
        e.setAttribute("src", LV[k].poster);
      }
      e.classList.toggle("on", k === bg);
    });
    // 列表放不下时，把选中的滚到看得见的地方
    const now = [...$("thumbs").children].find(e => !e.hidden && e.getAttribute("aria-pressed") === "true");
    if (now && now.scrollIntoView) now.scrollIntoView({ block: "nearest" });
    if (!L) return;
    $("info").innerHTML =
      `<p class="gp">${L.short ? "短赛，2026 赛车，12 辆车" : L.year + " 年" + L.gp + "，" + L.driver + "，" + L.lapText}</p><h2>${L.title}</h2><p class="goal">${L.short ? L.about : L.goal}</p><p class="best"></p><div class="row"><button class="go" type="button" data-go="1">开始</button><button type="button" data-story="1">${L.short ? "比赛规则" : "当年发生了什么"}</button></div>`;
    $("info").querySelector(".best").textContent = bestText(cur(i)); // 成绩可能来自读入的文件，只当文字放
  };
  $("thumbs").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b && b.dataset.r) U.season.open(ROUNDS.find(r => r.id === b.dataset.r));
    else if (b) goTo(+b.dataset.i);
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
    if (i === SE) return U.season.open();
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
  const at = S.atId === "season" ? SE : LV.findIndex(l => l.id === S.atId);
  return { at: Math.max(0, at), LV, NH, SE, cur, bestKey, goTo, openStory };
};
