/* 2026 短赛季。字段说明见 docs/architecture.md 的“赛程和赛季”。
   已经有人在跑的赛季只能改文案和快慢，不能删改分站代号、车手和积分表，否则玩家的积分会变。要换赛程就新建一个文件。 */
"use strict";
G.SEASONS.s26 = {
  name: "2026 赛季",
  me: "V26",
  points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  full: 0.9, // 跑完冠军圈数的几成才算完赛、才有积分
  flip: 8, // 第 2 站起，积分榜前几名倒序发车
  teams: [
    { id: "mcl", name: "迈凯伦", drivers: ["NOR", "PIA"] },
    { id: "mer", name: "梅赛德斯", drivers: ["ANT", "RUS"] },
    { id: "rbr", name: "红牛", drivers: ["V26", "HAD"] },
    { id: "fer", name: "法拉利", drivers: ["LEC", "H26"] },
    { id: "rac", name: "小红牛", drivers: ["LAW", "LIN"] },
    { id: "ast", name: "阿斯顿马丁", drivers: ["ALO", "STR"] },
  ],
  // 第 1 站的发车顺序
  grid: ["NOR", "ANT", "PIA", "RUS", "HAD", "LEC", "H26", "V26", "LAW", "ALO", "LIN", "STR"],
  // 每圈比参考圈速慢多少，0.01 大约是 0.9 秒。每站另有随机的一点起伏
  pace: {
    ANT: 0.002,
    NOR: 0.004,
    RUS: 0.009,
    PIA: 0.011,
    LEC: 0.017,
    HAD: 0.019,
    H26: 0.024,
    LAW: 0.031,
    ALO: 0.035,
    LIN: 0.039,
    STR: 0.044,
  },
  rounds: [
    { id: "r1", track: "interlagos", laps: 5, sky: "dry" },
    { id: "r2", track: "silverstone", laps: 5, sky: "dry" },
    { id: "r3", track: "yas", laps: 5, sky: "dry" },
    { id: "r4", track: "silverstone", laps: 5, sky: "rain" },
    { id: "r5", track: "interlagos", laps: 5, sky: "rain" },
    { id: "r6", track: "yas", laps: 8, sky: "dry" },
  ],
};
