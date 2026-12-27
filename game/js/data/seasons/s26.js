/* 2026 赛季的第一版，6 队 12 辆车。新开的赛季用 s26_22.js，这一份留给已经跑到一半的人。字段说明见 docs/architecture.md 的“赛程和赛季”。
   已经有人在跑的赛季只能改文案和快慢，不能删改分站代号、车手和积分表，否则玩家的积分会变。要换赛程就新建一个文件。 */
"use strict";
G.SEASONS.s26 = {
  name: "2026 赛季",
  me: "V26",
  closed: true, // 不再新开，跑到一半的照样跑完
  points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  full: 0.9, // 跑完冠军圈数的几成才算完赛、才有积分
  teams: [
    { id: "mcl", name: "迈凯伦", drivers: ["NOR", "PIA"] },
    { id: "mer", name: "梅赛德斯", drivers: ["ANT", "RUS"] },
    { id: "rbr", name: "红牛", drivers: ["V26", "HAD"] },
    { id: "fer", name: "法拉利", drivers: ["LEC", "H26"] },
    { id: "rac", name: "小红牛", drivers: ["LAW", "LIN"] },
    { id: "ast", name: "阿斯顿马丁", drivers: ["ALO", "STR"] },
  ],
  // 参赛的人。发车顺序由每站的排位赛决定；积分全都一样时，排在前面的在前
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
  // 排位赛。真实规则是 22 辆车每节淘汰 6 辆，这里按比例缩成 12 辆淘汰 3 辆
  quali: {
    out: [3, 3], // Q1、Q2 各淘汰几人
    spare: 1, // 每节跑一圈，整场另外多给几圈补跑
    at: -420, // 起跑点到起终点线的距离
    // 下面两项依次是真实、居中、放慢三种节奏。ease 是对手圈速整体放慢多少，负数是加快
    ease: [-0.01, -0.02, 0],
    // 照玩家上一次排位的快慢迁就：最多加快、放慢多少。真实节奏不迁就
    band: [
      [0, 0],
      [0.05, 0.045],
      [0.05, 0.045],
    ],
    evo: [0.006, 0.003, 0], // 赛道越跑越快：三节各比最快时慢多少
    dev: 0.005, // 对手每圈的起伏，正负不超过这么多
    slip: [0.07, 0.012], // 对手失误的机会，和失误时慢多少
    wet: [0.5, 0.6, 0.55], // 变天的站：排位赛是湿地的机会、路面湿度、雨量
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
