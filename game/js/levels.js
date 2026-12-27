/* 四关的史实、文案与参数。史实数字来自赛后报道，游戏里的台词是创作。 */
"use strict";
/* 难度，从易到难。id 存在玩家的设置和成绩里，只能新增，不能改。
   aid 驾驶辅助：2 自动带方向，1 循迹、防抱死和少量转向，0 全关。
   pace 对手节奏和玩家抓地力加成：2 最慢、加成最多，1 居中，0 真实节奏、没有加成。 */
G.DIFF = [
  {
    id: 2, name: "新手", aid: 2, pace: 2,
    note: "沿参考线自动带方向，你负责微调、油门和刹车。对手放慢最多，你的抓地力有一些加成。"
  },
  {
    id: 1, name: "标准", aid: 1, pace: 1,
    note: "有循迹和防抱死，弯里帮你带一点方向。对手略放慢，你的抓地力有少量加成。"
  },
  {
    id: 3, name: "进阶", aid: 1, pace: 0,
    note: "有循迹和防抱死，弯里帮你带一点方向。对手按真实速度跑，抓地力没有加成。"
  },
  {
    id: 0, name: "硬核", aid: 0, pace: 0,
    note: "没有循迹、防抱死和转向辅助。对手按真实速度跑，抓地力没有加成。"
  }
];
G.diff = id => G.DIFF.find(d => d.id === id) || G.DIFF[1];
G.DRIVERS = {
  /* c1 主色 c2 辅色 sch 1 = 黑底渐变银尾 gloss 0 哑光 1 亮面；配色只取主色调，图案都是自拟的 */
  GLO: { name: "格洛克", num: "12", c1: 0xf2efe6, c2: 0xc2412d, helmet: 0x3e8f5a }, VET: { name: "维特尔", num: "15", c1: 0x223458, c2: 0xb8963f, helmet: 0xd9d9d9 },
  VER: { name: "维斯塔潘", num: "33", c1: 0x18264a, c2: 0xb8302a, helmet: 0xe08a3a, gloss: 0 }, HAM: { name: "汉密尔顿", num: "44", c1: 0x15171a, c2: 0x1fa898, helmet: 0x7a5cc0, sch: 1 },
  RIC: { name: "里卡多", num: "3", c1: 0x18264a, c2: 0xb8302a, helmet: 0x4fb3bf, gloss: 0 }, KVY: { name: "科维亚特", num: "26", c1: 0x223a66, c2: 0xb03a38, helmet: 0xb03a48, gloss: .4 }, OCO: { name: "奥康", num: "31", c1: 0x2a4f86, c2: 0xb03a38, helmet: 0xe6e6e6 }, NAS: { name: "纳斯尔", num: "12", c1: 0x2f6aa0, c2: 0xe9c94c, helmet: 0xe9c94c },
  HUL: { name: "霍肯伯格", num: "27", c1: 0xbfc4c6, c2: 0x3a3d40, helmet: 0x3f7f5c }, SFV: { name: "维特尔", num: "5", c1: 0xa8261f, c2: 0xe9e4d8, helmet: 0xe9e4d8 }, SAI: { name: "塞恩斯", num: "55", c1: 0x223a66, c2: 0xb03a38, helmet: 0xd9a441, gloss: .4 }, PER: { name: "佩雷兹", num: "11", c1: 0xbfc4c6, c2: 0x3a3d40, helmet: 0xc94f7c },
  /* 2026 赛季。只取车队主色调，车号见 docs/history.md */
  V26: { name: "维斯塔潘", num: "3", c1: 0x16295e, c2: 0xb8302a, helmet: 0xe08a3a, gloss: .8 }, HAD: { name: "哈贾尔", num: "6", c1: 0x16295e, c2: 0xb8302a, helmet: 0xd9d9d9, gloss: .8 },
  NOR: { name: "诺里斯", num: "1", c1: 0xe07a1c, c2: 0x17191c, helmet: 0xc8d43a }, PIA: { name: "皮亚斯特里", num: "81", c1: 0xe07a1c, c2: 0x17191c, helmet: 0x3b6fb0 },
  ANT: { name: "安东内利", num: "12", c1: 0xb4babd, c2: 0x14343a, helmet: 0xd8c63a, gloss: .6 }, RUS: { name: "拉塞尔", num: "63", c1: 0xb4babd, c2: 0x14343a, helmet: 0x3f6fc0, gloss: .6 },
  LEC: { name: "勒克莱尔", num: "16", c1: 0xb01f1c, c2: 0xe9e4d8, helmet: 0xe9e4d8 }, H26: { name: "汉密尔顿", num: "44", c1: 0xb01f1c, c2: 0xe9e4d8, helmet: 0xe2c33a },
  LAW: { name: "劳森", num: "30", c1: 0xe8e9ea, c2: 0x2a4fa8, helmet: 0xc23b34 }, LIN: { name: "林德布拉德", num: "41", c1: 0xe8e9ea, c2: 0x2a4fa8, helmet: 0x3aa070 },
  ALO: { name: "阿隆索", num: "14", c1: 0x1d5a4a, c2: 0xb9d13a, helmet: 0x3f7fd0 }, STR: { name: "斯特罗尔", num: "18", c1: 0x1d5a4a, c2: 0xb9d13a, helmet: 0xc94f7c },
  ALB: { name: "阿尔本", num: "23", c1: 0x1c3f8f, c2: 0xdfe5ea, helmet: 0xd9d9d9 }, S26: { name: "塞恩斯", num: "55", c1: 0x1c3f8f, c2: 0xdfe5ea, helmet: 0xd9a441 },
  HU2: { name: "霍肯伯格", num: "27", c1: 0x9aa0a4, c2: 0xc0301f, helmet: 0x3f7f5c, gloss: .4 }, BOR: { name: "博托莱托", num: "5", c1: 0x9aa0a4, c2: 0xc0301f, helmet: 0xe3c832, gloss: .4 },
  GAS: { name: "加斯利", num: "10", c1: 0x2f66b8, c2: 0xd973a8, helmet: 0xe6e6e6 }, COL: { name: "科拉平托", num: "43", c1: 0x2f66b8, c2: 0xd973a8, helmet: 0x74b8e0 },
  BEA: { name: "比尔曼", num: "87", c1: 0xe4e4e0, c2: 0x9b2420, helmet: 0x4f9fd0 }, CAM: { name: "卡马拉", num: "", c1: 0xe4e4e0, c2: 0x9b2420, helmet: 0x3fae5c }, P26: { name: "佩雷兹", num: "11", c1: 0x1a1c1f, c2: 0xe4e4e0, helmet: 0xc94f7c }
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
  },
  {
    id: "br26", year: 2026, gp: "圣保罗大奖赛", place: "英特拉格斯", title: "从最后一排追起", driver: "维斯塔潘", lapText: "71 圈，压缩成 6 圈",
    track: "interlagos", spec: "v6_2026", mu: 1.74, halo: true, livery: { num: "3", gloss: .8, c1: 0x16295e, c2: 0xb8302a, helmet: 0xe08a3a }, line: "line", geo: "c26", glove: "ad21",
    env: "mixed26", wet: 1, tint: "#5a6f78", poster: "poster-br26.jpg", ers: true, pit: true,
    goal: "第 21 位发车，6 圈内追到第 2 名。",
    how: "湿地起步，路面会变干，最后又会下雨。行车线变干就进站换软胎，雨回来再换半雨胎。进站太早或太晚都会丢时间。",
    story: ["排位赛后红牛更换了动力单元，维斯塔潘被罚到第 21 位发车。正赛开始时赛道是湿的，所有人都用半雨胎起步，第 18 位的博塔斯没能发车。", "他第 11 圈就升到第 5。赛道变干后，各车在第 15 到 19 圈换上软胎。安东内利在 1 号弯打转，把领先让给诺里斯。第 38 圈，红牛让队友哈贾尔放他过去，他升到第 2。", "离终点还有 9 圈时雨又下了起来，车手们换回半雨胎。诺里斯赢下比赛，维斯塔潘落后 14.602 秒，从第 21 追到第 2。哈贾尔第 3。"],
    note: "71 圈压缩成 6 圈，变干和下雨的时机按比例安排。各车的快慢按正赛结果设定，超车过程会随你的开法变化。",
    sprint: {
      laps: 6, goal: 2, wearLaps: 4.6, ease: [.020, .012, 0], wx: [[0, .78, .30], [.8, .66, .12], [1.5, .42, 0], [2.2, .16, 0], [2.8, .03, 0], [4.55, 0, 0], [4.85, .08, .35], [5.15, .34, .75], [5.6, .66, .9], [6.2, .78, .9]],
      grid: ["NOR", "ANT", "LAW", "HU2", "HAD", "BEA", "RUS", "ALO", "ALB", "PIA", "CAM", "LIN", "S26", "LEC", "COL", "GAS", "STR", null, "BOR", "H26", "me", "P26"],
      pace: { NOR: -.030, ANT: -.006, HAD: .000, RUS: .004, PIA: .012, LEC: .016, LAW: .018, H26: .022, HU2: .030, LIN: .034, ALO: .040, COL: .045, GAS: .048, ALB: .052, BOR: .056, BEA: .058, STR: .060, P26: .070, S26: .064, CAM: .068 }, script: "br26"
    }
  },
  {
    id: "ad26", year: 2026, gp: "阿布扎比大奖赛", place: "亚斯码头", title: "倒数第二圈", driver: "维斯塔潘", lapText: "第 53 至 58 圈，压缩成 3 圈",
    track: "yas", spec: "v6_2026", mu: 1.76, halo: true, livery: { num: "3", gloss: .8, c1: 0x16295e, c2: 0xb8302a, helmet: 0xe08a3a }, line: "line", geo: "c26", glove: "ad21",
    env: "night21", wet: 0, tint: "#3b3f78", poster: "poster-ad26.jpg", ers: true,
    goal: "3 圈内超过诺里斯和皮亚斯特里，第 1 名冲线。",
    how: "你是软胎，他们是中性胎。每圈最后一个弯前，离前车不到 1 秒，下一圈就有“超车模式”：多一截电，高速时电能也不减弱。直道上前后翼会自动放平。",
    story: ["2026 赛季收官战，维斯塔潘第 4 位发车。他第一个停站很早，中性胎一段跑得很挣扎，第 35 圈再次进站换上新软胎。", "剩下 23 圈，他从约 10 秒之外往前追，接连超过拉塞尔和安东内利，第 53 圈在 9 号弯超过诺里斯。", "倒数第二圈，他又在 9 号弯从皮亚斯特里手里拿下领先，以 1.672 秒获胜。这是他第 6 次在亚斯码头获胜。安东内利第 3，诺里斯因为驶出赛道获利被罚 5 秒，掉到第 5。"],
    note: "第 53 到 58 圈压缩成 3 圈，两次超车的顺序和当年一致，弯角由你自己选。真实比赛傍晚发车，这里沿用夜景。",
    sprint: {
      laps: 3, goal: 1, band: 0, wearLaps: 5.2, noPit: true, ty: { me: "S", all: "M" }, life: { me: .80, all: .52 },
      roll: { at: -260, u: 52, gap: [205, 78, 0, -72, -190, -330, -420, -560] }, grid: ["PIA", "NOR", "me", "ANT", "RUS", "H26", "LEC", "HAD"],
      pace: { PIA: .006, NOR: .012, ANT: .004, RUS: .010, H26: .016, LEC: .018, HAD: .030 }, script: "ad26"
    }
  }
];
/* 短赛：三条赛道，2026 赛车，12 辆车，必须进站一次。圈数、起步胎和天气在赛前选 */
{
  const G12 = ["NOR", "ANT", "PIA", "RUS", "HAD", "LEC", "H26", "me", "LAW", "ALO", "GAS", "HU2"], V = { num: "3", gloss: .8, c1: 0x16295e, c2: 0xb8302a, helmet: 0xe08a3a }, how = "干地必须用到两种干胎。软胎快但磨得快，硬胎慢但耐用。快到维修区时按“进站”，再按换一种胎，之后自动开进去；换完胎看绿灯给油。";
  const story = [
    "2026 赛季赛车，12 辆车同场竞速，第 8 位发车，冲进前三即算获胜。赛前可选 5 圈或 8 圈、干地或中途变天（亚斯码头为夜间干地），以及起步轮胎。",
    "中途必须进站一次，干地比赛还要用到至少两种干胎，否则冲线后加罚 30 秒；用过雨胎就不受两种干胎的限制。软胎最快但磨得最快，中性胎均衡，硬胎最耐用；轮胎余量低于四分之一后抓地力会明显下降，半雨胎在干地上磨得很快。",
    "静止发车需等五盏红灯全灭后再给油，踩早会打滑。进站前按“进站”键选择轮胎，到达入口后自动开进车位，换胎完成看绿灯给油出发。规定的直道上前后翼自动放平（直道模式）；每圈最后一个弯前离前车不到 1 秒，下一圈开放“超车模式”并补充额外电能。责任在你的重撞满三次罚 5 秒，进站时一起执行。"
  ], note = "对手会互相超车，并按轮胎磨损与天气变化自行进站。新手和标准档里，差距过大时对手节奏会适度收敛。";
  const S = o => Object.assign({ short: true, year: 2026, driver: "维斯塔潘", spec: "v6_2026", mu: 1.74, halo: true, livery: V, line: "line", geo: "c26", glove: "ad21", wet: 0, ers: true, pit: true, how, goal: "第 8 位发车，冲进前三。中途必须进站一次。", story, note, sprint: { laps: 5, goal: 3, mustPit: true, ease: [.016, .007, 0], grid: G12 } }, o);
  G.SHORTS = [
    S({ id: "sp_int", track: "interlagos", env: "sun26", place: "英特拉格斯", title: "英特拉格斯短赛", poster: "poster-sp_int.jpg", tint: "#4d7d6a", rainEnv: "mixed26", about: "4.3 公里，逆时针，起伏大。长长的上坡主直道是超车机会，内侧接 1 号弯。" }),
    S({ id: "sp_sil", track: "silverstone", env: "sun26s", place: "银石", title: "银石短赛", poster: "poster-sp_sil.jpg", tint: "#3f7fa6", rainEnv: "mixed26", about: "5.9 公里，高速弯多，最费轮胎。机库直道尽头的斯托弯是主要超车点。" }),
    S({ id: "sp_yas", track: "yas", env: "night21", place: "亚斯码头", title: "亚斯码头短赛", poster: "poster-sp_yas.jpg", tint: "#3b3f78", about: "5.3 公里，夜间。两条长直道后面都是重刹区，5 号弯和 9 号弯都能超车。" })
  ];
  /* 按赛前的选择生成一份关卡：变天时换成带雨的环境 */
  G.shortLevel = (L, o) => o.sky === "rain" && L.rainEnv ? Object.assign({}, L, { env: L.rainEnv, wet: 1, id: L.id, sky: "rain" }) : L;
}
