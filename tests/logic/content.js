// 内容检查：赛道和关卡的字段有没有漏，引用的赛车、天气、素材在不在。加了内容先跑它，不对就以失败退出
const fs = require('fs'), { GAME } = require('../paths'), load = require('./load');
const G = load(); load(['world']); // world 里有天气表 G.ENVS
const bad = [], no = (ok, t) => { if (!ok) bad.push(t); return ok; };
const has = f => fs.existsSync(GAME + f), num = (...a) => a.every(Number.isFinite), color = c => /^#[0-9a-f]{6}$/i.test(c);

/* 已经发布的代号。玩家的成绩和进度靠它认，只能往后加，不能删改 */
const OLD = 'br08 gb20 br16 ad21 br26 ad26 sp_int sp_sil sp_yas sp_mon sp_spa sp_suz sp_aut sp_hun sp_aus'.split(' ');

// 脚本清单
const list = load.list(), walk = d => fs.readdirSync(GAME + d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(d + f.name + '/') : d + f.name);
for (const f of walk('js/').filter(f => f.endsWith('.js'))) no(list.includes(f), f + ' 没写进 index.html');
for (const f of list) no(has(f), 'index.html 里的 ' + f + ' 不存在');

// 赛道
for (const [id, t] of Object.entries(G.TRACKS)) {
  const e = (ok, s) => no(ok, `赛道 ${id}：${s}`);
  e(list.includes(`js/data/tracks/${id}.js`), '文件名要和代号一样');
  e(t.name && num(t.width) && t.runoff?.length === 2 && t.kerb?.length === 2 && t.kerb.every(color), '缺 name、width、runoff 或 kerb');
  e(['grass', 'mixed', 'paved'].includes(t.runoffType), 'runoffType 只能是 grass、mixed、paved');
  e(t.elev?.[0]?.[0] === 0 && t.elev.every((p, i, a) => num(...p) && p[0] < 1 && (!i || p[0] > a[i - 1][0])), 'elev 要从 0 开始，按进度从小到大，都小于 1');
  e(t.pts?.length > 60 && t.pts.length % 2 === 0 && num(...t.pts), 'pts 要是成对的数字');
  e(!t.startAt || num(...t.startAt) && t.startAt.length === 2, 'startAt 要是 [x, z]');
  e([].concat(t.banked || []).every(b => b.at.length === 4 && num(b.angle, ...b.at)), 'banked 要有四个位置和角度');
  e((t.fastBends || []).every(q => q.length === 2 && num(...q) && q[0] < q[1] && q[0] >= 0 && q[1] <= 1), 'fastBends 每条是两个进度，先小后大');
  e(t.lineEdge === undefined || (t.lineEdge >= 1.5 && t.lineEdge < t.width / 2), 'lineEdge 不小于 1.5 米，也不能越过路中线');
  e(t.soften === undefined || Number.isInteger(t.soften) && t.soften >= 14 && t.soften <= 80, 'soften 是 14 到 80 的整数');
  e(!t.paint || t.paint.length === 2 && t.paint.every(color), 'paint 要是两种颜色');
  e((t.puddles || []).every(p => p.length === 4 && num(...p)), 'puddles 每条是四个数字');
  const p = t.pit;
  if (e(p && num(p.in, p.a, p.b, p.out) && Array.isArray(p.ex), '缺 pit，或者里面少了 in、a、b、ex、out')) {
    const z = [p.in, p.a, p.b, ...p.ex.map(q => q[0]), p.out];
    e(z.every((v, i) => !i || v > z[i - 1]), 'pit 的位置要从前往后排');
    e(p.b - p.a >= 300, `限速段只有 ${p.b - p.a} 米，11 个车位要 300 米以上`);
  }
  e(num(t.pitBuilding?.from, t.pitBuilding?.len, t.pitBuilding?.roofY, t.pitBuilding?.tilt), 'pitBuilding 不全');
  e(typeof t.ground?.desert === 'boolean' && num(t.ground.dry, t.ground.hills), 'ground 不全');
  const r = t.trees;
  if (e(r && num(r.count, r.spread, ...r.heights) && [3, 4].includes(r.heights.length), 'trees 不全，heights 要 3 或 4 个')) {
    e(r.mix.every(k => k in r.heights), 'trees.mix 用了没有高度的树');
    for (const m of ['c', 'n']) for (const q of ['lo', 'hi']) e(has(`tex/tree_${r.set}_${m}_${q}.webp`), `没有树的贴图 tree_${r.set}_${m}_${q}.webp`);
  }
  e(!t.skyline || num(t.skyline.count, t.skyline.dist, t.skyline.height), 'skyline 不全');
  const lm = t.landmark, LM = { hotel: ['at'], banking: ['at', 'turn', 'from', 'to'], wheel: ['at', 'side', 'dist', 'size', 'yaw'], tower: ['at', 'side', 'dist', 'height'], wings: ['height', 'half'], dome: ['at', 'side', 'dist', 'size'] };
  e(!lm || LM[lm.kind] && num(...LM[lm.kind].map(k => lm[k])), 'landmark 只能是 ' + Object.keys(LM).join('、') + '，或者少了数字');
  e(lm?.kind !== 'wings' || lm.at.length && num(...lm.at), 'wings 的 at 要写成一串米数');
  for (const c of t.canopies || []) e(num(c.at, c.len, c.off, c.r, c.h, c.step, c.rise, c.color) && c.step > 4 && (c.side === 1 || c.side === -1), 'canopies 少了数字');
  e(lm?.kind !== 'hotel' || t.skyline, 'hotel 要有 skyline，它借用远处楼房的材质');
  e((t.water || []).every(P => P.length > 2 && P.every(p => p.length === 2 && num(...p))), 'water 的每一项是一圈 [x, z]，至少 3 个点');
  e((t.tight || []).every(q => q.length === 4 && num(...q) && Math.abs(q[2]) === 1), 'tight 要写成 [位置, 长, 左右, 米]');
  e(num(t.roof) && t.stands?.every(s => s.length === 5 && num(...s) && Math.abs(s[1]) === 1), 'roof 或 stands 不对');
  e(num(t.boardWalls) && t.boards?.length === 5 && t.boards.every(b => b[0] && color(b[1]) && color(b[2])), 'boards 要正好 5 条，每条是文字、底色、字色');
  if (t.short) {
    e(t.short.id && t.short.about && color(t.short.tint), 'short 缺 id、about 或 tint');
    e(!t.short.rainEnv || G.ENVS[t.short.rainEnv], '没有天气 ' + t.short.rainEnv);
  }
  if (bad.length) continue;
  const T = G.getTrack(id);
  e(['x', 'y', 'z', 'k', 'line', 'wl', 'wr'].every(k => T[k].every(Number.isFinite)), '算出来的几何里有坏值');
  e(T.len > 2500 && T.len < 8000, `算出来一圈 ${T.len.toFixed(0)} 米，单位可能不是米`);
  // 赛道自己穿过自己的地方要写 crossing，上下至少隔 6.5 米，不然桥下的围网会穿过桥面
  const hits = []; for (let i = 0; i < T.N; i += 2) for (let j = i + 40; j < T.N && j < i + T.N - 40; j += 2) if (Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]) < T.hw[i] + T.hw[j]) hits.push([i, j]);
  e(!hits.length || T.cross, '有两段路叠在一起，要写 crossing'); e(!T.cross || hits.length && T.cross.clear >= 6.5, `立交上下只隔 ${T.cross && T.cross.clear.toFixed(1)} 米`);
  if (T.cross) { const c = T.cross, far = (a, b) => Math.min(T.w(a - b), T.w(b - a)) * T.ds; e(hits.every(([a, b]) => Math.min(far(a, c.under) + far(b, c.over), far(b, c.under) + far(a, c.over)) < 80), 'crossing 写的位置不对'); }
  e(num(...[p.in, p.a, 0, p.b, p.out].flatMap(z => G.pitLane(id).edge(z))), '维修区路线算不出来');
}

// 关卡和短赛
const all = [...G.LEVELS, ...G.SHORTS], ids = all.map(l => l.id);
for (const id of OLD) no(ids.includes(id), `已发布的代号 ${id} 不见了，玩家的成绩会丢`);
no(new Set(ids).size === ids.length, '有重复的代号：' + ids.filter((d, i) => ids.indexOf(d) !== i));
for (const l of all) {
  const e = (ok, s) => no(ok, `关卡 ${l.id}：${s}`);
  e(G.TRACKS[l.track], '没有赛道 ' + l.track);
  e(G.SPEC[l.spec], '没有赛车 ' + l.spec);
  e(G.ENVS[l.env], '没有天气 ' + l.env);
  e(l.poster && has(l.poster), '没有海报 ' + l.poster); e(l.poster && has(l.poster.replace('poster-', 'thumb-')), '没有列表用的小图：' + l.poster);
  for (const q of ['lo', 'hi']) {
    e(has(`geo/cp_${l.geo || l.id}_${q}.json`), `没有座舱 cp_${l.geo || l.id}_${q}.json`);
    for (const f of ['whl', 'glove_c']) e(has(`tex/${l.glove || l.id}_${f}_${q}.webp`), `没有贴图 ${l.glove || l.id}_${f}_${q}.webp`);
    if (G.ENVS[l.env]) e(has(`tex/sky_${G.ENVS[l.env].sky}_${q}.webp`), `没有天空 ${G.ENVS[l.env].sky}`);
  }
}

// 赛季。分站代号、车手和发车名单发布后不能改，玩家的积分靠它们认
const OLDS = { s26: 'r1 r2 r3 r4 r5 r6|ALO ANT H26 HAD LAW LEC LIN NOR PIA RUS STR V26',
  s26_22: 'r1 r2 r3 r4 r5 r6|ALB ALO ANT BEA BOR BOT COL GAS H26 HAD HU2 LAW LEC LIN NOR O26 P26 PIA RUS S26 STR V26',
  s26_12: 'r7 r2 r8 r9 r1 r3 r11 r4 r10 r12 r5 r6|ALB ALO ANT BEA BOR BOT COL GAS H26 HAD HU2 LAW LEC LIN NOR O26 P26 PIA RUS S26 STR V26',
  s26_15: 'r7 r13 r2 r8 r14 r9 r15 r1 r3 r11 r4 r10 r12 r5 r6|ALB ALO ANT BEA BOR BOT COL GAS H26 HAD HU2 LAW LEC LIN NOR O26 P26 PIA RUS S26 STR V26',
  s26_19: 'r16 r7 r17 r13 r2 r8 r14 r9 r18 r15 r19 r1 r3 r11 r4 r10 r12 r5 r6|ALB ALO ANT BEA BOR BOT COL GAS H26 HAD HU2 LAW LEC LIN NOR O26 P26 PIA RUS S26 STR V26',
  s26_23: 'r20 r16 r7 r21 r17 r13 r2 r8 r14 r22 r9 r18 r15 r19 r1 r23 r3 r11 r4 r10 r12 r5 r6|ALB ALO ANT BEA BOR BOT COL GAS H26 HAD HU2 LAW LEC LIN NOR O26 P26 PIA RUS S26 STR V26' };
for (const [id, was] of Object.entries(OLDS)) {
  const s = G.SEASONS[id]; if (no(s, '已发布的赛季 ' + id + ' 不见了')) no(s.rounds.map(r => r.id).join(' ') + '|' + [...s.grid].sort().join(' ') === was, `已发布的赛季 ${id} 改了分站或车手，玩家的积分会乱`);
}
for (const [id, s] of Object.entries(G.SEASONS)) {
  const e = (ok, t) => no(ok, `赛季 ${id}：${t}`), all = s.teams.flatMap(t => t.drivers);
  e(list.includes(`js/data/seasons/${id}.js`), '文件名要和代号一样');
  e(s.name && s.points.every(Number.isInteger) && s.full > 0 && s.full <= 1, '缺 name、points 或 full');
  e(s.grid.every(d => G.DRIVERS[d]) && new Set(s.grid).size === s.grid.length && s.grid.includes(s.me), '发车名单有不认识的、重复的，或者没有玩家');
  e([...all].sort().join() === [...s.grid].sort().join(), '车队里的车手要正好是发车名单上的人');
  e(s.grid.every(d => d === s.me || num(s.pace[d])), '有车手没写 pace');
  const q = s.quali;
  if (e(q, '缺 quali')) {
    e(q.out.length === 2 && q.out.every(n => n > 0) && s.grid.length - q.out[0] - q.out[1] >= 3, 'quali.out 要写 Q1、Q2 淘汰几人，留给 Q3 至少 3 人');
    e(Number.isInteger(q.spare) && q.spare >= 0 && q.at < -200 && q.evo.length === 3 && q.ease.length === 3 && q.band.length === 3 && num(q.dev, ...q.evo, ...q.ease, ...q.band.flat(), ...q.slip, ...q.wet), 'quali 不全');
  }
  e(new Set(s.rounds.map(r => r.id)).size === s.rounds.length && s.rounds.every(r => /^r[1-9]\d*$/.test(r.id)), '分站代号重复，或者不是 r 加数字');
  for (const o of s.takes || []) { // 能接过来的旧赛季：积分、车手一样，分站一站不少
    const b = G.SEASONS[o], j = JSON.stringify; if (!e(b && b.closed, 'takes 里的 ' + o + ' 不存在，或者没写 closed')) continue;
    e(j([b.me, b.points, b.full, b.teams]) === j([s.me, s.points, s.full, s.teams]) && b.rounds.every(r => s.rounds.some(q => j(q) === j(r))), '接不了 ' + o + '：积分、车队或分站不一样');
  }
  for (const r of s.rounds) { const t = G.TRACKS[r.track]; e(t && t.short && r.laps >= 3 && (r.sky === 'dry' || r.sky === 'rain' && t.short.rainEnv), r.id + ' 的赛道、圈数或天气不对'); }
}
console.log(bad.length ? bad.map(t => '   !! ' + t).join('\n') : `内容检查通过，${Object.keys(G.TRACKS).length} 条赛道，${all.length} 关，${Object.keys(G.SEASONS).length} 个赛季`);
process.exit(bad.length ? 1 : 0);
