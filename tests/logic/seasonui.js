// 赛季和存档在页面上的整个流程：手机点按、电脑键盘、手柄各走一遍，比赛直接给出成绩。不画画面，不需要安装依赖
const open = require('./page');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let who = '', fails = 0;
const ok = (c, t) => { if (!c) { fails++; console.log('   !! ' + who + '：' + t); } }, eq = (a, b, t) => ok(a === b, `${t}：得到 ${a}，应该是 ${b}`);
const T = (p, id) => p.$(id).textContent, info = p => p.$('info').textContent, seen = (p, id) => !p.$(id).hidden;
/* 真浏览器里，有焦点的按钮被藏起来后焦点会回到页面 */
const key = (p, code) => { const d = p.w.document; if (!d.activeElement.offsetParent) d.activeElement = d.body;  for (const t of ['keydown', 'keyup']) p.w.dispatchEvent(Object.assign(new p.w.Event(t), { code })); };
/* 浏览器里点按钮之前，按钮得真的看得见 */
const tap = (p, id) => { const b = typeof id === 'string' ? p.$(id) : id; ok(b && b.offsetParent && !b.disabled, '按不到 ' + (b && b.id || b && b.textContent)); if (b) b.click(); };
const brief = async p => { for (let k = 0; k < 200 && p.$('bGo').disabled; k++) await sleep(10); ok(!p.$('bGo').disabled, '说明页没准备好：' + T(p, 'err')); };
const go = async p => { await brief(p); tap(p, 'bGo'); if (seen(p, 'keys')) tap(p, 'kOk'); p.run(330); eq(p.app.mode, 'run', '没有开跑'); };
/* 现在的赛季，第 n 站的代号 */
const NOW = 's26_23', rd = (p, n) => p.G.SEASONS[NOW].rounds[n - 1], SUM = 23;
/* 固定的先后，和赛季文件里的次序无关 */
const FIRST = ['NOR', 'ANT', 'PIA', 'RUS', 'HAD', 'LEC', 'H26'], NO = g => [...FIRST, ...g.filter(d => !FIRST.includes(d))];
/* 让玩家以第 pos 名冲线。down 是被套圈数 */
const cross = (p, pos, down = 0) => {
  const r = p.app.race, nth = p.G.SEASONS[p.saved().season.id].rounds.findIndex(q => q.id === r.L.season.round), no = NO(p.G.SEASONS[p.saved().season.id].grid), rows = r.cars.map(c => ({ driver: c.id, me: false })).sort((a, b) => no.indexOf(a.driver) - no.indexOf(b.driver)); for (let k = 0; k < nth; k++) rows.push(rows.shift()); /* 每站换个人领先 */ rows.splice(pos - 1, 0, { driver: 'V26', me: true });
  r.result = { level: r.L.id, track: r.L.track, laps: r.laps, sky: 'dry', diff: r.opt.diff, seed: 1, rows: rows.map((q, i) => ({ ...q, pos: i + 1, status: 'fin', time: 400 + i, gap: i, lapsDown: q.me ? down : 0, stops: 1, best: 80, penalty: 0 })) };
  r.finalPos = pos; r.end(pos <= 3, '测试'); p.run(2); ok(p.saved().season.res[r.L.season.round], '冲线当下没有存'); p.run(180); eq(p.app.mode, 'result', '没到结算页'); };
/* 排位赛页面上：跳过，留在正赛的说明页 */
const skip = async p => { await brief(p); ok(/排位赛/.test(T(p, 'bK')) && seen(p, 'bSkip') && !seen(p, 'bShort'), '不是排位赛的说明页：' + T(p, 'bK')); tap(p, 'bSkip'); ok(seen(p, 'ask') && /第 22 位发车/.test(T(p, 'aX')), '跳过没有先问'); tap(p, 'aOk'); await sleep(5); await brief(p); ok(!/排位赛/.test(T(p, 'bK')) && !seen(p, 'bSkip') && /第 22 位发车/.test(T(p, 'bG')), '跳过之后没到正赛：' + T(p, 'bK') + T(p, 'bG')); };
/* 排位赛里直接报上每一圈的成绩，gap 是比目标快多少秒 */
const lap = (p, gap) => { const r = p.app.race, t = r.target - gap; r.timing = true; r.lapTs.push(t); r.score(t); };
const hide = p => { p.w.document.hidden = true; p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); p.w.document.hidden = false; };
/* 接住下载的文件，给出要读的文件 */
const files = w => { w.Blob = class { constructor(a) { this.t = a.join(''); } }; w.out = []; w.URL = { createObjectURL: b => { w.out.push(b.t); return 'blob:x'; }, revokeObjectURL() {} }; };
const give = async (p, text, name = '存档.json') => { p.$('vFile').files = [{ name, size: text.length, text: async () => text }]; p.$('vFile').onchange({ target: p.$('vFile') }); await sleep(5); };
const old = { aid: 1, gq: 1, best: { br08: { score: 5, text: '领先 5.00 秒' }, 'sp_int_5@1': { score: -10420, text: '第 1 名，7:00.0' } }, at: 6 };

const touch = async () => {
  who = '手机'; const p = open(old, true, files); eq(p.app.mode, 'menu', '页面没启动'); ok(/英特拉格斯短赛/.test(info(p)), '旧存档的关卡没认出来：' + info(p));
  tap(p, p.$('tabs').children[2]); ok(/从第 1 站开始/.test(info(p)), '赛季标签：' + info(p)); eq([...p.$('thumbs').children].filter(e => !e.hidden).length, SUM, '应该只看到这一季的站');
  tap(p, p.$('info').querySelector('[data-season]')); ok(seen(p, 'season') && !seen(p, 'zNew') && p.$('zTab').children.length === 23, '赛程页'); tap(p, 'zX');
  tap(p, p.$('info').querySelector('[data-go]')); await brief(p); ok(/第 1 站，排位赛，干地/.test(T(p, 'bK')) && /前 16 名.*前 10 名/.test(T(p, 'bG')) && seen(p, 'bSkip') && !seen(p, 'bShort') && !/进站/.test(T(p, 'bC')), '排位说明页：' + T(p, 'bK') + T(p, 'bG') + T(p, 'bC'));
  // 排位：开跑记一次；重开记一次，对手成绩不变；回到选关不算成绩；再来，Q1、Q2 过关，Q3 提前结束
  await go(p); eq(p.app.race.cars.length, 0, '排位赛道上只有自己'); eq(p.saved().season.qtries[rd(p, 1).id], 1, '排位开跑没有记一次'); const foes = JSON.stringify(p.app.race.rivals); hide(p); eq(p.app.mode, 'pause', '切走没有暂停'); ok(T(p, 'pQuit') === '结束排位' && /对手的成绩不变/.test(T(p, 'pNote')), '排位的暂停页：' + T(p, 'pNote'));
  tap(p, 'pRe'); p.run(330); eq(p.saved().season.qtries[rd(p, 1).id], 2, '排位重开没有记'); eq(JSON.stringify(p.app.race.rivals), foes, '重开换了对手成绩'); hide(p); tap(p, 'pMenu'); ok(/先跑排位赛/.test(info(p)) && /去排位赛/.test(info(p)) && !Object.keys(p.saved().season.quali).length, '排位中途退出：' + info(p));
  tap(p, p.$('info').querySelector('[data-go]')); await go(p); lap(p, .1); lap(p, .1); eq(p.app.race.seg, 2, '没进 Q3'); p.run(2); ok(!Object.keys(p.saved().season.quali).length, '没跑完就存了'); lap(p, -.2); hide(p); tap(p, 'pQuit'); ok(/结束排位赛/.test(T(p, 'aT')), '结束没有先问'); tap(p, 'aOk'); const Q = p.saved().season.quali[rd(p, 1).id];
  eq(p.app.mode, 'result', '排位没到结算页'); eq(Q.tries, 3, '排位的次数'); const at = Q.rows.findIndex(q => q.driver === 'V26') + 1; ok(at > 1 && at <= 10 && T(p, 'rT') === '第 ' + at + ' 位发车' && p.$('rTab').children.length === 22 && /Q3/.test(T(p, 'rS')) && T(p, 'rA') === '去正赛' && !seen(p, 'rB'), '排位的结算页：' + T(p, 'rT') + T(p, 'rS'));
  tap(p, 'rM'); ok(info(p).includes('第 ' + at + ' 位发车') && /去正赛/.test(info(p)), '排位之后的选关页：' + info(p)); tap(p, p.$('info').querySelector('[data-season]')); tap(p, p.$('zR').children[0]); ok(p.$('zTab').children.length === 23 && /重开过 2 次/.test(T(p, 'zN')) && p.$('zK').children[2].hidden, '赛程页上的排位成绩：' + T(p, 'zN')); tap(p, 'zGo');
  await brief(p); ok(/第 1 站/.test(T(p, 'bK')) && !/排位/.test(T(p, 'bK')) && T(p, 'bG').includes('第 ' + at + ' 位发车') && !seen(p, 'fLaps') && !seen(p, 'fSky') && seen(p, 'fTy'), '说明页：' + T(p, 'bK') + T(p, 'bG'));
  await go(p); eq(p.app.race.laps, 5, '圈数'); eq(p.app.race.cars.length, 21, '车数'); eq(p.app.race.position, at, '正赛没有按排位发车'); eq(p.saved().season.tries[rd(p, 1).id], 1, '开跑没有记一次');
  // 重开一次，再回选关，再回来：都不算成绩，次数照记
  p.w.document.hidden = true; p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); p.w.document.hidden = false; eq(p.app.mode, 'pause', '切走没有暂停'); ok(seen(p, 'pQuit') && /不算/.test(T(p, 'pNote')), '暂停页没有退赛');
  tap(p, 'pRe'); p.run(330); eq(p.saved().season.tries[rd(p, 1).id], 2, '重开没有记'); p.w.document.hidden = true; p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); p.w.document.hidden = false; tap(p, 'pMenu');
  ok(/第 1 站，共 23 站/.test(info(p)) && !Object.keys(p.saved().season.res).length, '中途退出后：' + info(p));
  // 跑一圈 107.8 秒的：结算页的最快一圈要照实写，不能停在 99 秒
  tap(p, p.$('info').querySelector('[data-go]')); await go(p); { const r = p.app.race, at = r.pAbs; r.t = r.lapT0 + 107.8; r.pAbs = r.T.len + 1; r.myLap(); r.pAbs = at; } cross(p, 1);
  ok(/最快一圈1:47\.8/.test(T(p, 'rS')), '超过 99 秒的最快一圈：' + T(p, 'rS'));
  ok(/本站积分25/.test(T(p, 'rS')) && /25 分，第 1 名/.test(T(p, 'rS')) && /下一站上海.*先跑排位赛/.test(T(p, 'rH')) && !seen(p, 'rB') && !seen(p, 'rEasy'), '结算页：' + T(p, 'rS') + T(p, 'rH'));
  eq(p.saved().season.res[rd(p, 1).id].tries, 3, '重开次数'); eq(Object.keys(p.saved().best).length, 2, '赛季成绩不该进短赛的最好成绩');
  tap(p, 'rA'); ok(seen(p, 'season') && p.app.mode === 'menu' && /第 1 名，25 分/.test(T(p, 'zR')), '积分榜：' + T(p, 'zR'));
  tap(p, p.$('zR').children[0]); ok(/正赛难度.*重开过 2 次.*排位难度.*重开过 2 次/.test(T(p, 'zN')) && p.$('zTab').children.length === 23 && p.$('zTab').children[1].children.length === 6, '看第 1 站：' + T(p, 'zN')); { const b = p.$('zK').children[2]; tap(p, b); ok(/排位/.test(T(p, 'zTab')) && b.textContent === '看正赛' && p.$('zTab').children[1].children.length === 4, '看不到排位成绩'); tap(p, b); ok(!/排位/.test(T(p, 'zTab')), '换不回正赛'); } tap(p, p.$('zK').children[1]); eq(p.$('zTab').children.length, 12, '车队榜行数');
  // 第 2 站：换难度，退赛
  tap(p, 'zX'); tap(p, 'btnSet'); tap(p, [...p.$('fAid').querySelectorAll('button')][0]); tap(p, 'setOk'); ok(/新手/.test(info(p)), '换难度后没更新：' + info(p));
  tap(p, p.$('info').querySelector('[data-go]')); await skip(p); ok(p.saved().season.quali[rd(p, 2).id].tries === 0 && p.saved().season.quali[rd(p, 2).id].rows[21].driver === 'V26', '跳过的排位没有存'); await go(p); eq(p.app.race.position, 22, '跳过后不是最后一位'); hide(p); eq(T(p, 'pQuit'), '退赛', '正赛的暂停页');
  tap(p, 'pQuit'); ok(seen(p, 'ask') && !p.saved().season.res[rd(p, 2).id], '退赛没有先问'); tap(p, 'aNo'); ok(!seen(p, 'ask') && seen(p, 'pause'), '取消退赛'); tap(p, 'pQuit'); tap(p, 'aOk');
  ok(p.app.mode === 'result' && /退赛/.test(T(p, 'rT')) && /本站积分0/.test(T(p, 'rS')) && p.saved().season.res[rd(p, 2).id].rows[21].driver === 'V26' && p.saved().season.res[rd(p, 2).id].diff === 2, '退赛的结算：' + T(p, 'rT') + T(p, 'rS'));
  tap(p, 'rM'); ok(/第 3 站/.test(info(p)), '退赛后没到第 3 站');
  // 被套两圈：没有分
  tap(p, p.$('info').querySelector('[data-go]')); await skip(p); await go(p); cross(p, 10, 2); ok(/九成/.test(T(p, 'rH')) && /本站积分0/.test(T(p, 'rS')), '圈数不够：' + T(p, 'rH')); tap(p, 'rM');
  // 存成文件，在另一个浏览器读
  tap(p, p.$('info').querySelector('[data-saves]')); ok(seen(p, 'saves') && !seen(p, 'vAuto') && !seen(p, 'vBack') && /跑完 3 站/.test(T(p, 'vNow')), '存档页：' + T(p, 'vNow')); tap(p, 'vOut'); const file = p.w.out[0]; ok(file && /下载/.test(T(p, 'vN')), '没有存出文件');
  await give(p, file.slice(0, 500), '坏的.json'); ok(/坏的\.json.*没有改动/.test(T(p, 'vN')) && !seen(p, 'ask'), '坏文件：' + T(p, 'vN'));
  // 接着跑完：最后一站之后出总排名，记进以前的赛季，再来一季
  tap(p, 'vOk'); for (let i = 4; i <= SUM; i++) { tap(p, p.$('info').querySelector('[data-go]')); await skip(p); await go(p); eq(p.app.race.laps, rd(p, i).laps, '第 ' + i + ' 站圈数'); cross(p, 1); if (i < SUM) tap(p, 'rM'); }
  ok(/赛季结束/.test(T(p, 'rH')) && /年度冠军/.test(T(p, 'rT')), '最后的结算：' + T(p, 'rT') + T(p, 'rH')); eq(p.saved().past.length, 1, '以前的赛季'); tap(p, 'rA'); ok(/再来一季/.test(T(p, 'zGo')) && /以前的赛季：冠军，525 分，标准 1 站、新手 22 站/.test(T(p, 'zP')), '结束后的赛程页：' + T(p, 'zP')); tap(p, 'zX');
  ok(/你是年度冠军/.test(info(p)), '结束后的选关页：' + info(p)); tap(p, p.$('info').querySelector('[data-go]')); ok(seen(p, 'season'), '看最终排名'); tap(p, 'zGo'); ok(!Object.keys(p.saved().season.res).length && p.saved().past.length === 1 && /去排位赛/.test(T(p, 'zGo')), '再来一季');
  return file;
};

const pc = async file => {
  who = '电脑'; const p = open(old, false, files); for (let k = 0; k < p.G.SHORTS.length; k++) key(p, 'ArrowRight'); ok(/从第 1 站开始/.test(info(p)), '方向键走不到赛季：' + info(p));
  key(p, 'Enter'); await skip(p); await go(p); cross(p, 2); p.$('rM').click(); ok(/第 2 站/.test(info(p)) && /落后诺里斯 7 分/.test(info(p)) && /先跑排位赛/.test(info(p)), '第 1 站之后：' + info(p));
  // 读入手机的文件：先看清楚，取消不动，确定才换，能换回来
  tap(p, p.$('info').querySelector('[data-saves]')); const was = JSON.stringify(p.saved().season); await give(p, file); ok(seen(p, 'ask') && !seen(p, 'aMore') && /跑完 1 站/.test(T(p, 'aC')) && /跑完 3 站/.test(T(p, 'aC')), '读入前的对比：' + T(p, 'aC')); eq(p.w.document.activeElement, p.$('aNo'), '默认应该停在取消上');
  key(p, 'Escape'); ok(!seen(p, 'ask') && seen(p, 'saves') && JSON.stringify(p.saved().season) === was, '取消后变了'); await give(p, file); tap(p, 'aOk'); await sleep(5); eq(Object.keys(p.saved().season.res).length, 3, '没有读入'); eq(p.saved().gq, 1, '设置不该变');
  ok(seen(p, 'vBack'), '没有换回的按钮'); tap(p, 'vBack'); tap(p, 'aOk'); ok(JSON.stringify(p.saved().season) === was && /换回去了/.test(T(p, 'vN')), '换不回来'); tap(p, 'vBack'); tap(p, 'aOk'); eq(Object.keys(p.saved().season.res).length, 3, '换不回读入的');
  key(p, 'Escape'); ok(!seen(p, 'saves') && /第 4 站/.test(info(p)), '退出存档页：' + info(p));
  // 重新开始要先问，备份在；另一个标签页换了赛季，这一站不记进去
  tap(p, p.$('info').querySelector('[data-season]')); tap(p, 'zNew'); ok(seen(p, 'ask'), '重新开始没有先问'); tap(p, 'aOk'); eq(Object.keys(p.saved().season.res).length, 0, '没有重新开始'); key(p, 'Escape'); ok(!seen(p, 'season'), 'Esc 关不掉赛程页');
  key(p, 'Enter'); await skip(p); await go(p); const s = p.saved(); s.season = JSON.parse(was); p.w.localStorage.setItem('lastkm.v1', JSON.stringify(s)); p.w.dispatchEvent(Object.assign(new p.w.Event('storage'), { key: 'lastkm.v1', newValue: JSON.stringify(s) }));
  const r = p.app.race; r.finalPos = 1; r.result = { laps: 5, rows: [] }; r.result.rows = r.cars.map((c, i) => ({ driver: c.id, pos: i + 2, status: 'fin', time: 1, gap: 1, lapsDown: 0, stops: 1 })); r.result.rows.unshift({ driver: 'V26', me: true, pos: 1, status: 'fin', time: 1, gap: 0, lapsDown: 0, stops: 1 }); r.end(true, 'x'); p.run(180);
  ok(p.app.mode === 'result' && /没有记进去/.test(T(p, 'rH')) && JSON.stringify(p.saved().season) === was, '别的标签页换了赛季，这边盖回去了：' + T(p, 'rH'));
  // 网页代码混进成绩：只能当文字
  const o = JSON.parse(file); o.data.best.br08 = { score: 99, text: '<img src=x onerror=alert(1)>' }; p.$('rM').click(); tap(p, p.$('info').querySelector('[data-saves]')); await give(p, JSON.stringify(o)); tap(p, 'aOk'); await sleep(5); tap(p, 'vOk'); tap(p, p.$('tabs').children[0]); ok(/<img src=x/.test(info(p)) && !p.$('info').querySelector('img'), '成绩里的标签被当成网页了');
};

const gamepad = async () => {
  who = '手柄'; const p = open({ ...old, atId: 'season', v: 1 }, false, w => { files(w); w.navigator.userActivation = { isActive: false }; }); p.w.padOn = true; p.run(2); ok(/从第 1 站开始/.test(info(p)), '没有回到赛季标签');
  // 排位赛：开跑、暂停、结束、去正赛，全用手柄；还能退回来改成跳过
  p.press(0); await brief(p); ok(/排位赛/.test(T(p, 'bK')), '手柄进的不是排位赛'); p.press(0); if (seen(p, 'keys')) { ok(!/进站/.test(T(p, 'kL')), '排位赛的按键表里有进站'); p.press(0); } p.run(330); eq(p.app.mode, 'run', '手柄开不了排位赛'); p.press(9); p.press(1); p.run(330); eq(p.app.mode, 'run', '排位赛暂停后继续');
  p.press(9); p.w.document.activeElement = p.$('pMenu'); p.press(0); p.press(0); await brief(p); p.w.document.activeElement = p.$('bSkip'); p.press(0); ok(seen(p, 'ask'), '手柄按跳过'); p.press(1); ok(!seen(p, 'ask') && seen(p, 'brief'), '圆键取消跳过'); p.w.document.activeElement = p.$('bGo'); p.press(0); p.run(330); lap(p, 1); lap(p, 1); lap(p, 9); p.run(200); ok(p.app.mode === 'result' && T(p, 'rT') === '杆位', '杆位的结算：' + T(p, 'rT') + T(p, 'rR')); p.press(0);
  await brief(p); ok(/第 1 位发车/.test(T(p, 'bG')), '杆位没有从第 1 位发车：' + T(p, 'bG')); p.press(0); if (seen(p, 'keys')) p.press(0); p.run(330); eq(p.app.mode, 'run', '手柄开不了赛季'); p.press(9); eq(p.app.mode, 'pause', '手柄暂停'); p.w.document.activeElement = p.$('pQuit'); p.press(0); ok(seen(p, 'ask'), '手柄按退赛'); p.press(1); ok(!seen(p, 'ask') && seen(p, 'pause'), '圆键取消'); p.press(1); p.run(330); eq(p.app.mode, 'run', '继续'); cross(p, 3);
  p.press(0); ok(seen(p, 'season'), '手柄到积分榜'); p.w.document.activeElement = p.$('zSave'); p.press(0); ok(seen(p, 'saves'), '手柄到存档'); p.w.document.activeElement = p.$('vIn'); p.press(0); ok(/手柄打不开/.test(T(p, 'vN')), '手柄打不开文件窗口时没有说明'); p.press(1); ok(!seen(p, 'saves') && seen(p, 'season'), '返回一层'); p.press(1); ok(!seen(p, 'season'), '再返回一层');
};

/* 电脑 Chrome 的自动更新文件：第一次选文件、每站之后自动写、重新打开页面 */
const chrome = async () => {
  who = 'Chrome'; let text = '', db = null; const h = { name: '我的存档.json', queryPermission: async () => 'granted', requestPermission: async () => 'granted', getFile: async () => ({ name: '我的存档.json', size: text.length, text: async () => text }), createWritable: async () => { let t = ''; return { write: async x => { t += x; }, close: async () => { text = t; } }; } };
  const set = w => { files(w); w.showSaveFilePicker = async () => h; w.showOpenFilePicker = async () => [h]; w.indexedDB = { open: () => { const q = {}; setTimeout(() => q.onerror && q.onerror(), 0); return q; } }; Object.defineProperty(w.eval('globalThis'), 'kv0', { value: { get: async () => db, set: async v => { db = v; }, del: async () => { db = null; } } }); };
  const start = saved => open(saved, false, w => { set(w); let A; Object.defineProperty(w.G = w.G || w.eval('var G = {}; G'), 'AutoFile', { configurable: true, get: () => A, set: v => { A = v; Object.defineProperty(v, 'openKv', { get: () => () => w.kv0, set() {} }); } }); });
  let p = start({ ...old, atId: 'season', v: 1 }); await sleep(5); tap(p, p.$('info').querySelector('[data-saves]')); ok(seen(p, 'vAuto') && /选一个文件/.test(T(p, 'vA')), '没有自动更新的选项'); tap(p, 'vA'); await sleep(30); ok(/正在自动更新“我的存档.json”/.test(T(p, 'vAN')) && text, '选了文件没有写：' + T(p, 'vAN')); tap(p, 'vOk');
  key(p, 'Enter'); await skip(p); await sleep(400); eq(Object.keys(JSON.parse(text).data.season.quali).length, 1, '排位没有写进文件'); await go(p); cross(p, 1); await sleep(400); eq(Object.keys(JSON.parse(text).data.season.res).length, 1, '跑完一站没有写进文件');
  // 别的设备接着跑了一站：重新打开页面时提醒，选文件里的
  const o = JSON.parse(text), r1 = o.data.season.res[rd(p, 1).id]; o.stamp = '别的设备'; o.data.season.res[rd(p, 2).id] = r1; text = JSON.stringify(o); p = start(p.saved()); await sleep(30); ok(/存档文件里有别的进度/.test(info(p)), '没有提醒：' + info(p)); tap(p, p.$('info').querySelector('[data-saves]')); tap(p, 'vA'); ok(seen(p, 'ask') && seen(p, 'aMore'), '没有让人选'); tap(p, 'aOk'); await sleep(30);
  eq(Object.keys(p.saved().season.res).length, 2, '没有用文件里的'); ok(/正在自动更新/.test(T(p, 'vAN')), '用了文件之后没有恢复：' + T(p, 'vAN')); tap(p, 'vIn'); await sleep(20); ok(seen(p, 'ask') && seen(p, 'aMore'), '读取时没有“并自动更新”'); tap(p, 'aNo'); tap(p, 'vAX'); await sleep(10); ok(db === null && /选一个文件/.test(T(p, 'vA')), '停不下来');
};

/* 旧版赛季：没跑过的换成新的，跑到一半的照原样跑完，再开就是 22 辆车。存档是第 1 版的代码真跑出来的 */
const legacy = async () => {
  who = '旧赛季'; const was = JSON.parse(require('./save-v1.json').browser); let p = open({ ...was, atId: 'season', season: { ...was.season, res: {}, tries: {} } }, true); eq([p.saved().season.id, p.G.SEASONS[NOW].grid.length].join(), 's26,22', '打开页面不该急着改存档'); ok(/第 1 站，共 23 站/.test(info(p)), '没跑过的旧赛季：' + info(p));
  tap(p, p.$('info').querySelector('[data-go]')); await skip(p); eq(p.saved().season.id, NOW, '没跑过的旧赛季没有换成新的');
  p = open({ ...was, atId: 'season' }, true); ok(/第 3 站，共 6 站/.test(info(p)), '旧赛季：' + info(p)); tap(p, p.$('info').querySelector('[data-season]')); eq(p.$('zTab').children.length, 13, '旧赛季的积分榜'); ok(/只有 12 辆车.*22 辆车的新赛季/.test(T(p, 'zN')), '没说明是旧版本：' + T(p, 'zN')); tap(p, 'zX');
  for (let i = 3; i <= 6; i++) { tap(p, p.$('info').querySelector('[data-go]')); await brief(p); tap(p, 'bSkip'); ok(/第 12 位发车/.test(T(p, 'aX')), '旧赛季跳过排位：' + T(p, 'aX')); tap(p, 'aOk'); await sleep(5); await go(p); eq(p.app.race.cars.length, 11, '旧赛季的车数'); cross(p, 1); eq(p.saved().season.id, 's26', '旧赛季被换掉了'); if (i < 6) tap(p, 'rM'); }
  eq(p.saved().season.res.r1.rows.length, 12, '旧赛季的成绩'); eq(JSON.stringify(p.saved().season.res.r1), JSON.stringify(was.season.res.r1), '跑过的站变了'); tap(p, 'rA'); ok(!/只有 12 辆车/.test(T(p, 'zN')), '跑完了还在说'); tap(p, 'zGo'); eq(p.saved().season.id, NOW, '再来一季不是新的'); eq(p.$('zTab').children.length, 23, '新赛季的积分榜');
  // 6 站的那一版：跑到一半的接到新赛季，成绩一分不少；跑完的留着，再开才换
  who = '6 站的旧赛季'; const g = p.G.SEASONS.s26_22, row = first => [first, ...g.grid.filter(d => d !== first)].map((driver, i) => ({ driver, pos: i + 1, status: 'fin', time: 400 + i, gap: i, lapsDown: 0, stops: 1, best: 80, penalty: 0 }));
  const six = n => ({ id: 's26_22', born: 5, res: Object.fromEntries(g.rounds.slice(0, n).map(r => [r.id, { laps: r.laps, sky: r.sky, diff: 1, seed: 1, tries: 1, rows: row('V26') }])), tries: {}, quali: {}, qtries: {} });
  p = open({ ...was, v: 2, atId: 'season', season: six(2) }, false); ok(/第 1 站，共 23 站/.test(info(p)) && /墨尔本/.test(info(p)) && /积分榜第 1/.test(info(p)), '没有接到新赛季：' + info(p)); tap(p, p.$('info').querySelector('[data-season]')); ok(/50/.test(T(p, 'zTab')) && !/早先的版本/.test(T(p, 'zN')), '接过来以后积分不对：' + T(p, 'zTab').slice(0, 60)); eq((T(p, 'zR').match(/第 1 名，25 分/g) || []).length, 2, '接过来的成绩'); tap(p, 'zX');
  key(p, 'Enter'); await skip(p); await go(p); cross(p, 1); eq(p.saved().season.id, NOW, '跑完一站没有存成新赛季'); eq(Object.keys(p.saved().season.res).sort().join(), 'r1,r2,r20', '接过来之后的成绩');
  // 12 站、15 站和 19 站的那几版：同样接过来，先补新加的站。跑完一站再打开，一站都不能少
  for (const [id, done, want, all, n, name] of [['s26_12', 4, 'r2,r20,r7,r8,r9', 300, 2, '上海'], ['s26_15', 5, 'r13,r14,r2,r20,r7,r8', 375, 2, '上海'], ['s26_19', 3, 'r16,r17,r20,r7', 475, 4, '蒙特利尔']]) {
    who = id; const h = p.G.SEASONS[id], some = n => ({ ...six(0), id, res: Object.fromEntries(h.rounds.slice(0, n).map(r => [r.id, { laps: r.laps, sky: r.sky, diff: 1, seed: 1, tries: 1, rows: row('V26') }])) });
    let q = open({ ...was, v: 2, atId: 'season', season: some(done) }, false); ok(/第 1 站，共 23 站/.test(info(q)) && /墨尔本/.test(info(q)) && /积分榜第 1/.test(info(q)), '没有接过来：' + info(q));
    key(q, 'Enter'); await skip(q); await go(q); cross(q, 1); eq(q.saved().season.id, NOW, '没有存成新赛季'); eq(Object.keys(q.saved().season.res).sort().join(), want, '接过来之后的成绩');
    const again = open(q.saved(), false); ok(again.saved().season && info(again).includes(`第 ${n} 站，共 23 站`) && info(again).includes(name), '跑完一站再打开，赛季不对：' + info(again));
    q = open({ ...was, v: 2, atId: 'season', season: some(h.rounds.length) }, false); ok(/你是年度冠军/.test(info(q)) && info(q).includes(all + ' 分'), '跑完的赛季变了：' + info(q)); }
  p = open({ ...was, v: 2, atId: 'season', season: six(6) }, false); ok(/你是年度冠军/.test(info(p)) && /150 分/.test(info(p)), '跑完的旧赛季变了：' + info(p)); tap(p, p.$('info').querySelector('[data-go]')); tap(p, 'zGo'); eq(p.saved().season.id, NOW, '跑完再开不是新的');
};

(async () => {
  const only = process.argv[2]; // 加 1 只跑手机和键盘，加 2 只跑其余的，两边可以同时跑
  if (only !== '2') await pc(await touch()); if (only !== '1') { await gamepad(); await legacy(); await chrome(); }
  console.log(fails ? `赛季页面有 ${fails} 处不对` : '赛季页面：手机、键盘、手柄、旧赛季、存档文件的流程都对'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('!! ' + who + ' ' + e.stack); process.exit(1); });
