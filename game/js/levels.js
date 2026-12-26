/* 四关的史实、文案与参数。史实数字来自赛后报道，游戏里的台词是创作。 */
"use strict";
G.DRIVERS = {
  /* c1 主色 c2 辅色 sch 1 = 黑底渐变银尾 gloss 0 哑光 1 亮面；配色只取主色调，图案都是自拟的 */
  GLO: { name: "格洛克", num: "12", c1: 0xf2efe6, c2: 0xc2412d, helmet: 0x3e8f5a }, VET: { name: "维特尔", num: "15", c1: 0x223458, c2: 0xb8963f, helmet: 0xd9d9d9 },
  VER: { name: "维斯塔潘", num: "33", c1: 0x18264a, c2: 0xb8302a, helmet: 0xe08a3a, gloss: 0 }, HAM: { name: "汉密尔顿", num: "44", c1: 0x15171a, c2: 0x1fa898, helmet: 0x7a5cc0, sch: 1 },
  RIC: { name: "里卡多", num: "3", c1: 0x18264a, c2: 0xb8302a, helmet: 0x4fb3bf, gloss: 0 }, KVY: { name: "科维亚特", num: "26", c1: 0x223a66, c2: 0xb03a38, helmet: 0xb03a48, gloss: .4 }, OCO: { name: "奥康", num: "31", c1: 0x2a4f86, c2: 0xb03a38, helmet: 0xe6e6e6 }, NAS: { name: "纳斯尔", num: "12", c1: 0x2f6aa0, c2: 0xe9c94c, helmet: 0xe9c94c },
  HUL: { name: "霍肯伯格", num: "27", c1: 0xbfc4c6, c2: 0x3a3d40, helmet: 0x3f7f5c }, SFV: { name: "维特尔", num: "5", c1: 0xa8261f, c2: 0xe9e4d8, helmet: 0xe9e4d8 }, SAI: { name: "塞恩斯", num: "55", c1: 0x223a66, c2: 0xb03a38, helmet: 0xd9a441, gloss: .4 }, PER: { name: "佩雷兹", num: "11", c1: 0xbfc4c6, c2: 0x3a3d40, helmet: 0xc94f7c }
};
G.LEVELS = [
  {
    id: "br08", year: 2008, gp: "巴西大奖赛", place: "英特拉格斯", title: "最后一弯的冠军", driver: "汉密尔顿", lapText: "第 71 圈，共 71 圈",
    track: "interlagos", spec: "v8_2008", mu: 1.55, halo: false, livery: { num: "22", c1: 0xc9cbcc, c2: 0xb5372a, glove: 0xd9b53a, wheel: 0x15171a }, line: "line",
    env: "rain08", wet: .62, tint: "#5d7670", poster: "poster-br08.jpg",
    goal: "追回 13 秒，终点前超过格洛克，至少第 5 名完赛。",
    how: "雨越下越大，抓地力一路下降。出弯油门要慢慢给，车尾一滑就松油门、往滑的方向打。",
    story: ["赛前只要第 5 名就能夺冠。第 69 圈大雨落下，维特尔超过汉密尔顿，他掉到第 6。", "最后一圈开始时，他落后维特尔 0.754 秒，落后仍用干胎的格洛克 13.144 秒。马萨已经冲线获胜，法拉利车房开始庆祝。", "格洛克在湿地上只能慢慢滑行，最后一圈用了约 1 分 44 秒。维特尔和汉密尔顿在最后几个弯先后超过他。汉密尔顿第 5 名冲线，以 98 比 97 赢得第一个世界冠军。"],
    note: "对手的用时按当年的差距设定，超车点会随你的速度变化。"
  },
  {
    id: "gb20", year: 2020, gp: "英国大奖赛", place: "银石", title: "三个轮子冲线", driver: "汉密尔顿", lapText: "第 52 圈，共 52 圈",
    track: "silverstone", spec: "v6_2020", mu: 1.72, halo: true, livery: { num: "44", c1: 0x15171a, c2: 0x7a5cc0, glove: 0x9a7fd1, wheel: 0x121316 }, line: "line",
    env: "sun20", wet: 0, tint: "#3f7fa6", poster: "poster-gb20.jpg",
    goal: "左前胎爆了。在维斯塔潘追上来之前，把车开回终点。",
    how: "车会往左偏，要一直向右带一点方向。跑得太快、刹得太狠，轮胎会散掉；太慢，34 秒的领先不够用。",
    story: ["汉密尔顿带着约 34 秒的领先进入最后一圈。队友博塔斯两圈前刚爆了左前胎，维斯塔潘随后进站换上软胎去争最快圈。", "汉密尔顿的左前胎在拉菲尔德弯附近泄气，剩下约三分之二圈要靠三个好轮胎跑完。工程师一路报着差距：19 秒、10 秒、9、8、7。", "他以 5.856 秒的优势冲线，这是他第 7 次赢得英国大奖赛。"],
    note: "关于爆胎位置，报道说法不一，有的写拉菲尔德，有的写科普斯，这里取前者。"
  },
  {
    id: "br16", year: 2016, gp: "巴西大奖赛", place: "英特拉格斯", title: "雨线上的十六圈", driver: "维斯塔潘", lapText: "第 55 至 71 圈，压缩成一圈",
    track: "interlagos", spec: "v6_2016", mu: 1.46, halo: false, livery: { num: "33", gloss: 0, c1: 0x18264a, c2: 0xb8302a, glove: 0xf08a3c, wheel: 0x16181b }, line: "rain",
    env: "rain16", wet: 1, tint: "#56626b", poster: "poster-br16.jpg",
    goal: "从第 11 名追到第 3 名，要超过 8 辆车。",
    how: "别走干地的行车线，那里被橡胶磨得又滑又亮。走外侧颜色发灰的粗糙路面，抓地力更好。前车的水雾会挡住视线。",
    story: ["比赛两度红旗中断。红牛赌半雨胎失败，维斯塔潘换回全雨胎后，离终点 16 圈时排在第 16 名。", "他避开又滑又亮的干地行车线，在弯道外侧找抓地力，接连超过里卡多、科维亚特、奥康、纳斯尔、霍肯伯格、维特尔和塞恩斯。", "倒数第二圈，他和佩雷兹并排缠斗到最后一弯，拿下第 3 名。那年他 19 岁。"],
    note: "真实的追赶用了十几圈，这里压缩成一圈。超车顺序和当年一致，弯角是重新编排的。"
  },
  {
    id: "ad21", year: 2021, gp: "阿布扎比大奖赛", place: "亚斯码头", title: "最后一圈的冠军", driver: "维斯塔潘", lapText: "第 58 圈，共 58 圈",
    track: "yas", spec: "v6_2020", mu: 1.78, halo: true, livery: { num: "33", gloss: 0, c1: 0x18264a, c2: 0xb8302a, glove: 0xf08a3c, wheel: 0x16181b }, line: "line",
    env: "night21", wet: 0, tint: "#3b3f78", poster: "poster-ad21.jpg", ers: true,
    goal: "超过汉密尔顿，挡住他的反击，第 1 名冲线。",
    how: "你是软胎，弯里更快；他是跑了四十多圈的硬胎。按住“电能”加速。超过之后还有两条长直道，他会借你的尾流反超，要提前占住内线。",
    story: ["两人同分进入收官战。汉密尔顿领先到第 53 圈，拉蒂菲撞车引出安全车。维斯塔潘进站换上软胎，汉密尔顿留在跑了四十多圈的硬胎上。", "夹在中间的 5 辆套圈车获准先走，比赛在最后一圈恢复。维斯塔潘在 5 号弯从内侧超车，又在随后两条直道上守住位置。", "他领先 2.256 秒冲线，赢得第一个世界冠军。安全车的处理方式至今仍有争议。"],
    note: "赛道用的是 2021 年改造后的布局。当年重启后没有开放 DRS，游戏里也没有。"
  }
];
