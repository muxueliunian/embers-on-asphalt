// 存档：旧存档升级、坏存档、文件的打包和检查、备份和换回、自动更新文件。不对就以失败退出
const load = require('./load'), G = load(); load(['save', 'autofile']);
const V = G.Save, bad = [], ok = (c, t) => { if (!c) bad.push(t); };
const eq = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), `${t}：得到 ${JSON.stringify(a)}，应该是 ${JSON.stringify(b)}`);
/* 假的 localStorage。full 之后写不进去 */
const box = (o = {}) => ({ d: { ...o }, full: false, getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); this.d[k] = v; } });
const K = 'lastkm.v1', open = raw => { const b = box(raw == null ? {} : { [K]: typeof raw === 'string' ? raw : JSON.stringify(raw) }); return [new V.Store(b), b]; };
const R = G.Season, se = G.SEASONS.s26;
const season = (n, born = 5) => { const st = R.fresh('s26', born); for (let i = 0; i < n; i++) R.record(st, R.next(st), { laps: 5, sky: 'dry', diff: 1, seed: 1,
  rows: se.grid.map((d, k) => ({ driver: d, pos: k + 1, status: k > 10 ? 'dnf' : 'fin', time: k > 10 ? null : 400 + k, gap: k > 10 ? null : k, lapsDown: 0, stops: 1, best: null, penalty: 0 })) }); return st; };

// 第 0 版：玩家浏览器里真实的样子，设置、按难度分的成绩、没分难度的老成绩、画质缓存都在，没有版本号
const old = { aid: 3, auto: 0, sens: 1.35, line: 0, snd: .7, bgm: .3, cam: .4, halo: 1, fov: 1.14, sh: 0, sz: 0, steer: 'gyro', rum: 1, keysSeen: 1, keysPit: 1, sl: 8, sw: 'rain', st: 'S', gc: .12, gq: 4, fps: 1,
  best: { br08: { score: 5.2, text: '领先 5.20 秒' }, 'ad21@3': { score: 2.1, text: '领先 2.10 秒' }, 'sp_int_8r@1': { score: -10431.2, text: '第 1 名，7:11.2' }, br16: { score: -92.4, text: '第 3 名，1:32.4' } },
  seen: {}, at: 7, pace: { 4: { k: .85, eco: 1 } }, down: 1, sndPrev: 1, 以后的字段: { a: 1 } };
{
  const [s, b] = open(old), S = s.S;
  eq([S.v, S.atId, S.at], [V.VER, 'sp_sil', 7], '关卡序号没换对'); eq(S.best, old.best, '成绩变了'); ok(!s.note && !b.d[K + '.bad'], '好的存档被当成坏的');
  for (const k in old) if (k !== 'best') eq(S[k], old[k], '设置 ' + k + ' 变了');
  s.save(); const [t] = open(b.d[K]); eq(t.S, S, '存一次再读不一样'); eq(JSON.parse(b.d[K]).at, 7, '旧的序号没有照样写');
}
'br08 gb20 br16 ad21 br26 ad26 sp_int sp_sil sp_yas'.split(' ').forEach((id, at) => eq(open({ at })[0].S.atId, id, '序号 ' + at));
eq([open({ at: 99 })[0].S.atId, open({})[0].S.atId, open(null)[0].S.atId], ['br08', 'br08', 'br08'], '没有这个序号时回到第一关');
{ const [s] = open(old); s.pick('season'); eq([s.S.at, s.S.atId], [0, 'season'], '赛季标签'); s.pick('sp_yas'); eq(s.S.at, 8, '旧序号'); }

// 坏的浏览器存档：原文另存，读得出的留下
for (const raw of ['{"aid":1,"be', '[]', 'null', '"x"', '']) { const [s, b] = open(raw); ok(s.S.aid === 1 && s.note && b.d[K + '.bad'] === raw, '坏存档没有另存：' + raw); }
{ const raw = JSON.stringify({ ...old, v: 1, season: { id: 's26', res: 5 }, best: { ...old.best, br08: { score: null, text: 'x' } } }), [s, b] = open(raw);
  ok(s.S.season === null && !s.S.best.br08 && s.S.best.br16 && s.S.gq === 4 && b.d[K + '.bad'] === raw, '坏了一部分时，好的部分没留下'); }
{ const s = new V.Store({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }); ok(s.S.aid === 1 && !s.ok && !s.save(), '不让存的浏览器'); }
{ const [s] = open({ ...old, v: 9 }); eq([s.S.v, s.S.sens], [9, 1.35], '比这里新的存档要保留版本号'); }

// 文件：存出去再读回来
const S = { ...open(old)[0].S, season: season(3), past: [{ id: 's26', end: 1e12, pos: 2, pts: 88, diffs: [1, 3] }] }, file = V.pack(S, 1.7e12, 'ab');
{ const r = V.read(file); eq(r.data, { season: S.season, past: S.past, best: S.best }, '读回来不一样'); eq([r.savedAt, r.stamp], [1.7e12, 'ab'], '保存时间');
  ok(!/"gq"|"gc"|"steer"/.test(file), '文件里不该有画质和转向设置'); ok(V.read('\uFEFF' + file.replace(/\n/g, '\r\n')).data, '带 BOM 和 Windows 换行的读不了'); }
// 文件：坏的、别家的、太新的，都有话说，不抛错
const mod = f => { const o = JSON.parse(file); f(o); return JSON.stringify(o); };
for (const [t, want, name] of [['', 'empty', '空文件'], [file.slice(0, 900), 'json', '只下载了一半'], ['<html>', 'json', '网页'], ['{"a":1}', 'foreign', '别的 JSON'], ['[1]', 'foreign', '数组'], ['null', 'foreign', 'null'],
  [JSON.stringify(old), 'foreign', '原始的浏览器存档'], [' '.repeat(V.MAX + 1) + '1', 'big', '太大'], [mod(o => { o.v = V.VER + 1; }), 'newer', '新版本'], [mod(o => { o.v = 0; }), 'damaged', '版本 0'], [mod(o => { o.v = '1'; }), 'damaged', '版本是文字'],
  [mod(o => { o.data.season.id = 's99'; }), 'newer', '没见过的赛季'], [mod(o => { o.data.season.id = 'toString'; }), 'newer', '借用内置名字的赛季'], [mod(o => { o.data.season.res.r9 = o.data.season.res.r1; }), 'newer', '没见过的分站'],
  [mod(o => { delete o.data.season.res.r1; }), 'damaged', '缺了前面的站'], [mod(o => { o.data.season.res.r1.rows.pop(); }), 'damaged', '少一辆车'], [mod(o => { o.data.season.res.r1.rows[1].driver = 'NOR'; }), 'damaged', '车手重复'],
  [mod(o => { o.data.season.res.r1.rows[0].pos = 3; }), 'damaged', '名次乱了'], [mod(o => { o.data.season.res.r1.rows[0].driver = '__proto__'; }), 'damaged', '怪名字'], [mod(o => { o.data.season.res.r1.rows[0].lapsDown = -4; }), 'damaged', '负的圈数'],
  [mod(o => { o.data.season.res.r1.diff = 7; }), 'newer', '没见过的难度'], [mod(o => { o.data.best.br08 = { score: 'x', text: '1' }; }), 'damaged', '成绩不是数字'], [mod(o => { o.data.best['<img>'] = { score: 1, text: '1' }; }), 'damaged', '成绩的名字带标签'],
  [mod(o => { o.data.best.br08.text = 'x'.repeat(99); }), 'damaged', '成绩文字太长'], [mod(o => { o.data = 3; }), 'damaged', '没有内容'], [mod(o => { delete o.data; }), 'damaged', '缺内容']]) {
  let r; try { r = V.read(t); } catch (e) { r = { err: '抛错 ' + e.message }; } eq(r.err, want, name); ok(r.text && /没有改动/.test(r.text), name + ' 没有说明');
}
ok({}.polluted === undefined && V.read(file.replace('"best": {', '"best": {"__proto__": {"polluted": 1},')).err, '__proto__ 混进来了');

// 合并：赛季换掉，成绩两边留好的
{ const mine = { season: season(5, 9), past: [{ id: 's26', end: 2e12, pos: 1, pts: 120, diffs: [2] }], best: { br08: { score: 9, text: '领先 9.00 秒' }, gb20: { score: 1, text: '领先 1.00 秒' } } }, m = V.merge(mine, V.read(file).data);
  eq([m.best.br08.score, m.best.gb20.score, m.best.br16.score], [9, 1, -92.4], '最好成绩合并'); eq(m.past.map(p => p.end), [1e12, 2e12], '以前的赛季合并'); eq(m.season.born, 5, '赛季没换');
  eq(V.merge({ season: null, past: m.past, best: m.best }, V.read(file).data).past.length, 2, '同一份读两次，以前的赛季重复了'); }

// 替换前备份、换回去、再换回来；备份存不下就不换
{ const [s, b] = open(old), d = V.read(file).data; s.S.season = season(1, 77); s.save();
  ok(s.replace(V.merge(s.S, d), 10) && s.S.season.born === 5 && JSON.parse(b.d[K]).season.born === 5, '替换没成'); eq([s.backup().at, s.backup().data.season.born], [10, 77], '备份不对');
  ok(s.restore(20) && s.S.season.born === 77 && s.S.gq === 4, '换不回去'); ok(s.restore(30) && s.S.season.born === 5, '换不回来');
  b.full = true; const before = JSON.stringify(s.S); ok(!s.replace({ season: null, past: [], best: {} }, 40) && JSON.stringify(s.S) === before, '存不下时进度被改了');
  let n = 0; b.full = false; const put = b.setItem; b.setItem = function (k, v) { if (++n === 2) throw new Error('full'); put.call(this, k, v); }; ok(!s.replace({ season: null, past: [], best: {} }, 50) && JSON.stringify(s.S) === before, '第二步存不下时进度被改了'); }
// 另一个标签页的进度
{ const [s] = open(old); ok(s.follow(JSON.stringify({ ...old, sens: .75, season: season(2) })) && R.done(s.S.season).length === 2 && s.S.sens === 1.35, '没跟上另一个标签页'); ok(!s.follow('{"season":{"id":"s26"}}') && R.done(s.S.season).length === 2, '跟了坏的'); }

// 第 1 版（没有排位赛）：用当时的代码真跑出来的存档，跑完两站，第 3 站开过两次没跑完
{ const was = JSON.parse(require('fs').readFileSync(__dirname + '/save-v1.json', 'utf8')), raw = JSON.parse(was.browser), at = st => R.drivers(st).map(d => [d.id, d.pts, d.pos]);
  const same = (d, name) => { eq([d.season.res, d.season.tries, d.season.born, d.season.id], [raw.season.res, raw.season.tries, raw.season.born, 's26'], name + '：跑过的站变了'); eq([d.season.quali, d.season.qtries], [{}, {}], name + '：没有补上排位赛'); eq(at(d.season), was.drivers, name + '：积分变了'); eq([d.past, d.best], [raw.past, raw.best], name + '：以前的赛季或最好成绩变了'); };
  eq([raw.v, Object.keys(raw.season), raw.season.tries], [1, ['id', 'born', 'res', 'tries'], { r3: 2 }], '这份不是第 1 版的存档');
  const [s, b] = open(was.browser); ok(!s.note && !b.d[K + '.bad'], '第 1 版被当成坏的'); eq(s.S.v, V.VER, '版本号没有升'); same(s.S, '浏览器存档'); for (const k in raw) if (!['v', 'season'].includes(k)) eq(s.S[k], raw[k], '第 1 版的 ' + k + ' 变了');
  const f = V.read(was.file); same(f.data, '存档文件'); eq(f.stamp, 'v1stamp', '文件的记号'); const [t, tb] = open(was.browser); tb.d[K + '.bak'] = was.backup; same(t.backup().data, '备份'); ok(t.restore(9) && R.done(t.S.season).length === 2, '第 1 版的备份换不回来');
  // 从第 3 站起先排位；排完存文件、读回来一样
  const st = s.S.season, r3 = R.next(st); eq([r3.id, R.grid(st, r3), R.grid(st, se.rounds[0])], ['r3', null, null], '升级后的下一站'); const L = R.qualiLevel(st, r3); st.qtries.r3 = 2; R.recordQuali(st, r3, G.newRace(L, { aid: 1, pace: 1, diff: 1, seed: L.seed }).skip());
  eq([R.grid(st, r3).length, st.quali.r3.tries, st.tries.r3], [12, 2, 2], '排位和正赛的次数分开记'); const g = V.pack(s.S, 1, ''); eq(V.read(g).data.season, st, '有排位的存档读回来不一样'); s.save(); eq(open(b.d[K])[0].S.season, st, '浏览器里存一次再读不一样');
  // 旧版页面打开过第 2 版存档：版本号还是 2，但丢了排位赛。跑过的站不能跟着丢
  const back = JSON.parse(b.d[K]); delete back.season.quali; delete back.season.qtries; const [w, wb] = open(back); ok(!wb.d[K + '.bad'] && R.done(w.S.season).length === 2, '旧版页面存过一次，赛季就没了'); eq(w.S.season.quali, {}, '缺的排位赛没有补');
  const q = f2 => { const o = JSON.parse(g); f2(o.data.season); return V.read(JSON.stringify(o)).err; };
  eq([q(d => { d.quali.r3.rows.pop(); }), q(d => { d.quali.r3.rows[0].q = []; }), q(d => { d.quali.r3.rows[0].q = [1, 2, 3, 4]; }), q(d => { d.quali.r3.rows[11].q = [80, 80, 80]; }), q(d => { d.quali.r3.rows[1].driver = d.quali.r3.rows[0].driver; }), q(d => { d.quali.r3.rows[0].q[0] = '<b>'; }), q(d => { d.quali.r3.sky = 'x'; }), q(d => { d.quali.r5 = d.quali.r3; }), q(d => { d.quali.r9 = d.quali.r3; }), q(d => { d.quali.r3.diff = 7; }), q(d => { d.qtries.r3 = -1; }), q(d => { d.quali = 3; })],
    ['damaged', 'damaged', 'damaged', 'damaged', 'damaged', 'damaged', 'damaged', 'damaged', 'newer', 'newer', 'damaged', 'damaged'], '坏的排位成绩'); }

// 旧赛季接到新赛程，中间会空着新加的站：每种旧赛季、停在每一站，换过去以后存了再开都要在。以前这里会丢赛季
{ const flat = st => st && ['res', 'tries', 'quali', 'qtries'].map(k => Object.entries(st[k]).sort((a, b) => (a[0] < b[0] ? -1 : 1))).concat(st.id, st.born); // 分站的先后不算
  const now = R.open(), N = G.SEASONS[now], rows = N.grid.map((d, k) => ({ driver: d, pos: k + 1, status: 'fin', time: 400 + k, gap: k, lapsDown: 0, stops: 1, best: 80, penalty: 0 }));
  const go = (st, n) => { for (let i = 0; i < n; i++) { const r = R.next(st); qual(st, r); R.record(st, r, { laps: 5, sky: 'dry', diff: 1, seed: 1, rows }); } return st; };
  const qual = (st, r) => R.recordQuali(st, r, { sky: 'dry', diff: 1, seed: 1, form: null, rows: N.grid.map((d, k) => ({ driver: d, pos: k + 1, q: [80] })) });
  for (const id of N.takes) for (let n = 0; n < G.SEASONS[id].rounds.length; n++) for (const half of [0, 1]) {
    const was = go(R.fresh(id, 5), n), at = `${id} 跑完 ${n} 站${half ? '又排了位' : ''}`; if (half) qual(was, R.next(was)); const st = R.move(was, now), [s, b] = open({ ...old, season: st });
    ok(!s.note && !b.d[K + '.bad'], at + '，换到新赛程后被当成坏存档'); eq(flat(s.S.season), flat(st), at + '，存了再开不一样'); eq(V.read(V.pack(s.S, 1, '')).data && 1, 1, at + '，存成文件读不回来');
    if (!n && !half) continue;
    // 已经丢了的：原文在 .bad 里，打开就找回来。新赛季已经跑了就不动
    const raw = JSON.stringify({ ...old, v: 2, season: st }), lost = (season) => { const x = box({ [K]: JSON.stringify({ ...old, v: 2, season }), [K + '.bad']: raw }); return [new V.Store(x), x]; }, [t, tb] = lost(null);
    eq(flat(t.S.season), flat(st), at + '，丢了的赛季没找回来'); ok(tb.d[K + '.old'] === raw && !tb.d[K + '.bad'] && !new V.Store(tb).note, '找回以后又找了一次'); eq(flat(lost(R.fresh(now, 9))[0].S.season), flat(st), at + '，新赛季还没跑，应该找回旧的');
    eq(lost(go(R.fresh(now, 9), 1))[0].S.season.born, 9, '新赛季已经跑了，不该被换掉');
    // 找回来以后再跑一站，带上 form，再开两次都还在，原来的站一站不少
    const r = R.next(t.S.season), had = Object.keys(st.res); if (!t.S.season.quali[r.id]) qual(t.S.season, r); R.record(t.S.season, r, { laps: 5, sky: 'dry', diff: 1, seed: 1, form: -.03, rows }); t.save();
    for (let k = 0; k < 2; k++) { const x = new V.Store(tb), q = x.S.season; ok(q && !x.note && q.res[r.id].form === -.03 && had.every(d => q.res[d] && !('form' in q.res[d])) && Object.keys(q.res).length === had.length + 1, at + '，找回以后再跑一站，再开就不对'); x.save(); }
    const nx = R.next(t.S.season); if (nx) { if (!t.S.season.quali[nx.id]) qual(t.S.season, nx); const L = R.level(t.S.season, nx), E = R.short(nx).sprint.ease; ok(L.sprint.ease[1] < E[1] && L.sprint.ease[0] === E[0] && L.sprint.ease[2] === E[2], at + '，找回以后下一站没照新成绩迁就'); }
  }
  // 6 站的换成 12 站时丢的（第一批上线那时候），也找得回来，再换到现在的
  { const st = R.move(go(R.fresh('s26_22', 5), 3), 's26_12'), x = box({ [K]: JSON.stringify({ ...old, v: 2, season: null }), [K + '.bad']: JSON.stringify({ ...old, v: 2, season: st }) }), s = new V.Store(x); eq(flat(s.S.season), flat(st), '12 站那时候丢的没找回来');
    s.S.season = R.move(s.S.season, now); s.save(); const q = new V.Store(x).S.season; eq([q.id, Object.keys(q.res).length], [now, 3], '找回来再换到现在的赛程，再开不对'); } }

// 自动更新文件：假的文件句柄
const disk = (text = '') => ({ name: 'a.json', text, perm: 'granted', writes: 0, async queryPermission() { return this.perm; }, async requestPermission() { return (this.perm = this.ask || this.perm); },
  async getFile() { if (this.gone) throw Object.assign(new Error(), { name: 'NotFoundError' }); return { text: async () => this.text }; },
  async createWritable() { if (this.locked) throw Object.assign(new Error(), { name: 'NoModificationAllowedError' }); let t = ''; return { write: async x => { t += x; }, close: async () => { this.text = t; this.writes++; } }; } });
const kv = () => ({ v: null, async get() { return this.v; }, async set(v) { this.v = v; }, async del() { this.v = null; } });
(async () => {
  const P = { season: season(1), past: [], best: {} }, h = disk(), db = kv(), a = new G.AutoFile(P, db);
  await a.write(); ok(a.state === 'none', '没选文件也写'); await a.use(h); ok(a.state === 'on' && R.done(V.read(h.text).data.season).length === 1, '第一次没写进去');
  await a.write(); eq(h.writes, 1, '没变化不该再写'); P.season = season(2); await Promise.all([a.write(), a.write()]); ok(h.writes === 2 && R.done(V.read(h.text).data.season).length === 2, '变化没写进去');
  const b = new G.AutoFile(P, db); await b.init(); ok(b.state === 'on' && h.writes === 2, '重新打开页面后接不上：' + b.state);
  P.season = season(3); await b.write(); P.best = { br08: { score: 1, text: 'x' } }; await a.write(); ok(a.state === 'on' && h.writes === 4, '两个标签页轮流写被当成冲突：' + a.state);
  // 别的设备改过文件：停下来，不盖
  const other = V.pack({ season: season(5, 8), past: [], best: {} }, 9, 'zz'); h.text = other; P.season = season(4); await a.write(); ok(a.state === 'clash' && h.text === other && a.other.data.season.born === 8, '把别的设备的进度盖掉了');
  await a.write(); ok(h.text === other, '冲突时又写了'); await a.write(true); ok(a.state === 'on' && R.done(V.read(h.text).data.season).length === 4, '选了盖掉却没写');
  h.text = '写坏的一半'; P.season = season(5); await a.write(); ok(a.state === 'clash' && a.other.err === 'json' && h.text === '写坏的一半', '读不出来的文件被盖掉了');
  await a.write(true); h.gone = true; P.season = season(6); await a.write(); eq(a.state, 'lost', '文件不见了'); h.gone = false; a.state = 'on'; h.locked = true; await a.write(); eq(a.state, 'fail', '写不进去'); h.locked = false; await a.write(); eq(a.state, 'on', '能写了却没恢复');
  h.perm = 'prompt'; const c = new G.AutoFile(P, db); await c.init(); eq(c.state, 'ask', '要重新允许'); h.ask = 'denied'; ok(!(await c.allow()) && c.state === 'ask', '没允许也写'); h.ask = 'granted'; ok(await c.allow() && c.state === 'on', '允许后没恢复');
  // 读入后接着更新同一个文件；写到一半关掉页面，两种结果都认得
  const h2 = disk(other), e = new G.AutoFile(P, kv()); await e.use(h2, 'zz'); ok(e.state === 'on' && h2.writes === 1, '读入后接不上原文件：' + e.state);
  const keep = h2.text, w = h2.createWritable; h2.createWritable = async function () { const q = await w.call(this); q.close = async () => { throw new Error('断电'); }; return q; }; P.season = season(2); await e.write(); ok(e.state === 'fail' && h2.text === keep, '写一半把文件弄坏了'); h2.createWritable = w; await e.write(); ok(e.state === 'on' && h2.writes === 2, '断电后接不上：' + e.state);
  await e.stop(); ok(e.state === 'none' && !e.kv.v, '停不下来');
  console.log(bad.length ? bad.map(t => '   !! ' + t).join('\n') : '存档检查通过：升级、坏存档、文件、备份、自动更新都对'); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('!! ' + e.stack); process.exit(1); });
