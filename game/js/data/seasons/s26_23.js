/* 2026 赛季，11 队 22 辆车，17 条赛道 23 站。字段说明见 docs/architecture.md 的“赛程和赛季”，名单和快慢的出处见 docs/history.md。
   发布以后只能改文案和快慢，不能删改分站代号、车手和积分表，否则玩家的积分会变。要换赛程就新建一个文件。 */
"use strict";
G.SEASONS.s26_23 = {
  name: "2026 赛季",
  me: "V26",
  about: "十七条赛道 23 站，前十七站按真实赛历的先后，后六站再战六条老赛道，有干地、变天和夜赛。",
  takes: ["s26_22", "s26_12", "s26_15", "s26_19"], // 这些旧赛季跑到一半的，直接接到这里，跑过的站照算。旧的分站在下面都要有，而且一样
  points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  full: 0.9, // 跑完冠军圈数的几成才算完赛、才有积分
  dense: true, // 22 辆车同场：同队两辆一起进站时后一辆在车位后面等，排在远处的车早点换成粗模型
  // box 是停车位编号，颜色跟着它走，见 render/pitlane.js 和 render/people.js
  teams: [
    { id: "mcl", name: "迈凯伦", box: 1, drivers: ["NOR", "PIA"] },
    { id: "mer", name: "梅赛德斯", box: 2, drivers: ["ANT", "RUS"] },
    { id: "rbr", name: "红牛", box: 3, drivers: ["V26", "HAD"] },
    { id: "fer", name: "法拉利", box: 0, drivers: ["LEC", "H26"] },
    { id: "wil", name: "威廉姆斯", box: 6, drivers: ["S26", "ALB"] },
    { id: "rac", name: "小红牛", box: 4, drivers: ["LAW", "LIN"] },
    { id: "ast", name: "阿斯顿马丁", box: 5, drivers: ["ALO", "STR"] },
    { id: "haa", name: "哈斯", box: 10, drivers: ["BEA", "O26"] },
    { id: "aud", name: "奥迪", box: 7, drivers: ["BOR", "HU2"] },
    { id: "alp", name: "Alpine", box: 8, drivers: ["GAS", "COL"] },
    { id: "cad", name: "凯迪拉克", box: 9, drivers: ["P26", "BOT"] },
  ],
  // 参赛的人。发车顺序由每站的排位赛决定；积分全都一样时，排在前面的在前
  grid: "ANT NOR LEC V26 H26 RUS PIA HAD LAW GAS LIN BOR HU2 COL BEA O26 S26 ALB ALO P26 BOT STR".split(" "),
  // 每圈比参考圈速慢多少，0.01 大约是 0.9 秒。每站另有随机的一点起伏
  // 取自 2026 年排位赛：车队平均比最快的车慢百分之几，加上队友之间平均差几秒（按一圈 85 秒折算）
  pace: {
    ANT: 0.0006,
    RUS: 0.0017,
    NOR: 0.0043,
    LEC: 0.0047,
    H26: 0.0051,
    PIA: 0.0054,
    HAD: 0.0064,
    LAW: 0.0138,
    GAS: 0.0147,
    LIN: 0.0148,
    BOR: 0.017,
    HU2: 0.0175,
    COL: 0.0181,
    BEA: 0.0222,
    O26: 0.0251,
    S26: 0.0272,
    ALB: 0.0299,
    ALO: 0.0379,
    P26: 0.0391,
    BOT: 0.0414,
    STR: 0.042,
  },
  // 排位赛
  quali: {
    out: [6, 6], // Q1、Q2 各淘汰几人，和真实规则一样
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
  // 正赛里对手照玩家上一站的快慢迁就：玩家比 mid 快多少，对手就跟着快 gain 那么多，band 是每种节奏最多加快、放慢多少，加到头大约就是真实节奏。
  // 真实节奏（进阶、硬核）不迁就。第一站没有上一站，照原来的快慢
  adapt: {
    mid: -0.015,
    gain: 0.8,
    band: [
      [0, 0],
      [0.08, 0.045],
      [0.08, 0.045],
    ],
  },
  // 代号只能往后加新的，不能改。r1 到 r6 是 6 站那一版的，r7 到 r12 是 12 站那一版加的，r13 到 r15 是 15 站那一版加的，r16 到 r19 是 19 站那一版加的
  rounds: [
    { id: "r20", track: "melbourne", laps: 5, sky: "dry" },
    { id: "r16", track: "shanghai", laps: 5, sky: "dry" },
    { id: "r7", track: "suzuka", laps: 5, sky: "dry" },
    { id: "r21", track: "montreal", laps: 7, sky: "rain" },
    { id: "r17", track: "barcelona", laps: 6, sky: "dry" },
    { id: "r13", track: "spielberg", laps: 7, sky: "rain" },
    { id: "r2", track: "silverstone", laps: 5, sky: "dry" },
    { id: "r8", track: "spa", laps: 5, sky: "dry" },
    { id: "r14", track: "hungaroring", laps: 6, sky: "dry" },
    { id: "r22", track: "zandvoort", laps: 6, sky: "dry" },
    { id: "r9", track: "monza", laps: 6, sky: "dry" },
    { id: "r18", track: "sepang", laps: 5, sky: "rain" },
    { id: "r15", track: "austin", laps: 5, sky: "dry" },
    { id: "r19", track: "mexico", laps: 7, sky: "dry" },
    { id: "r1", track: "interlagos", laps: 5, sky: "dry" },
    { id: "r23", track: "lusail", laps: 5, sky: "dry" },
    { id: "r3", track: "yas", laps: 5, sky: "dry" },
    { id: "r11", track: "suzuka", laps: 5, sky: "rain" },
    { id: "r4", track: "silverstone", laps: 5, sky: "rain" },
    { id: "r10", track: "spa", laps: 5, sky: "rain" },
    { id: "r12", track: "monza", laps: 8, sky: "dry" },
    { id: "r5", track: "interlagos", laps: 5, sky: "rain" },
    { id: "r6", track: "yas", laps: 8, sky: "dry" },
  ],
};
