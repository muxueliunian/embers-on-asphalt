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
/* 让玩家以第 pos 名冲线。down 是被套圈数 */
const cross = (p, pos, down = 0) => { const r = p.app.race, rows = r.cars.map(c => ({ driver: c.id, me: false })); rows.splice(pos - 1, 0, { driver: 'V26', me: true });
  r.result = { level: r.L.id, track: r.L.track, laps: r.laps, sky: 'dry', diff: r.opt.diff, seed: 1, rows: rows.map((q, i) => ({ ...q, pos: i + 1, status: 'fin', time: 400 + i, gap: i, lapsDown: q.me ? down : 0, stops: 1, best: 80, penalty: 0 })) };
  r.finalPos = pos; r.end(pos <= 3, '测试'); p.run(2); ok(p.saved().season.res['r' + Object.keys(p.saved().season.res).length], '冲线当下没有存'); p.run(180); eq(p.app.mode, 'result', '没到结算页'); };
/* 接住下载的文件，给出要读的文件 */
const files = w => { w.Blob = class { constructor(a) { this.t = a.join(''); } }; w.out = []; w.URL = { createObjectURL: b => { w.out.push(b.t); return 'blob:x'; }, revokeObjectURL() {} }; };
const give = async (p, text, name = '存档.json') => { p.$('vFile').files = [{ name, size: text.length, text: async () => text }]; p.$('vFile').onchange({ target: p.$('vFile') }); await sleep(5); };
const old = { aid: 1, gq: 1, best: { br08: { score: 5, text: '领先 5.00 秒' }, 'sp_int_5@1': { score: -10420, text: '第 1 名，7:00.0' } }, at: 6 };

const touch = async () => {
  who = '手机'; const p = open(old, true, files); eq(p.app.mode, 'menu', '页面没启动'); ok(/英特拉格斯短赛/.test(info(p)), '旧存档的关卡没认出来：' + info(p));
  tap(p, p.$('tabs').children[2]); ok(/从第 1 站开始/.test(info(p)), '赛季标签：' + info(p)); eq([...p.$('thumbs').children].filter(e => !e.hidden).length, 6, '应该只看到 6 站');
  tap(p, p.$('info').querySelector('[data-season]')); ok(seen(p, 'season') && !seen(p, 'zNew') && p.$('zTab').children.length === 13, '赛程页'); tap(p, 'zX');
  tap(p, p.$('info').querySelector('[data-go]')); await brief(p); ok(/第 1 站/.test(T(p, 'bK')) && /第 8 位发车/.test(T(p, 'bG')) && !seen(p, 'fLaps') && !seen(p, 'fSky') && seen(p, 'fTy'), '说明页：' + T(p, 'bK') + T(p, 'bG'));
  await go(p); eq(p.app.race.laps, 5, '圈数'); eq(p.app.race.cars.length, 11, '车数'); eq(p.saved().season.tries.r1, 1, '开跑没有记一次');
  // 重开一次，再回选关，再回来：都不算成绩，次数照记
  p.w.document.hidden = true; p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); p.w.document.hidden = false; eq(p.app.mode, 'pause', '切走没有暂停'); ok(seen(p, 'pQuit') && /不算/.test(T(p, 'pNote')), '暂停页没有退赛');
  tap(p, 'pRe'); p.run(330); eq(p.saved().season.tries.r1, 2, '重开没有记'); p.w.document.hidden = true; p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); p.w.document.hidden = false; tap(p, 'pMenu');
  ok(/第 1 站，共 6 站/.test(info(p)) && !Object.keys(p.saved().season.res).length, '中途退出后：' + info(p));
  tap(p, p.$('info').querySelector('[data-go]')); await go(p); cross(p, 1);
  ok(/本站积分25/.test(T(p, 'rS')) && /25 分，第 1 名/.test(T(p, 'rS')) && /下一站银石.*第 12 位发车/.test(T(p, 'rH')) && !seen(p, 'rB') && !seen(p, 'rEasy'), '结算页：' + T(p, 'rS') + T(p, 'rH'));
  eq(p.saved().season.res.r1.tries, 3, '重开次数'); eq(Object.keys(p.saved().best).length, 2, '赛季成绩不该进短赛的最好成绩');
  tap(p, 'rA'); ok(seen(p, 'season') && p.app.mode === 'menu' && /第 1 名，25 分/.test(T(p, 'zR')), '积分榜：' + T(p, 'zR'));
  tap(p, p.$('zR').children[0]); ok(/重开过 2 次/.test(T(p, 'zN')) && p.$('zTab').children.length === 13, '看第 1 站：' + T(p, 'zN')); tap(p, p.$('zK').children[1]); eq(p.$('zTab').children.length, 7, '车队榜行数');
  // 第 2 站：换难度，退赛
  tap(p, 'zX'); tap(p, 'btnSet'); tap(p, [...p.$('fAid').querySelectorAll('button')][0]); tap(p, 'setOk'); ok(/新手/.test(info(p)), '换难度后没更新：' + info(p));
  tap(p, p.$('info').querySelector('[data-go]')); await go(p); p.w.document.hidden = true; p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); p.w.document.hidden = false;
  tap(p, 'pQuit'); ok(seen(p, 'ask') && !p.saved().season.res.r2, '退赛没有先问'); tap(p, 'aNo'); ok(!seen(p, 'ask') && seen(p, 'pause'), '取消退赛'); tap(p, 'pQuit'); tap(p, 'aOk');
  ok(p.app.mode === 'result' && /退赛/.test(T(p, 'rT')) && /本站积分0/.test(T(p, 'rS')) && p.saved().season.res.r2.rows[11].driver === 'V26' && p.saved().season.res.r2.diff === 2, '退赛的结算：' + T(p, 'rT') + T(p, 'rS'));
  tap(p, 'rM'); ok(/第 3 站/.test(info(p)), '退赛后没到第 3 站');
  // 被套两圈：没有分
  tap(p, p.$('info').querySelector('[data-go]')); await go(p); cross(p, 10, 2); ok(/九成/.test(T(p, 'rH')) && /本站积分0/.test(T(p, 'rS')), '圈数不够：' + T(p, 'rH')); tap(p, 'rM');
  // 存成文件，在另一个浏览器读
  tap(p, p.$('info').querySelector('[data-saves]')); ok(seen(p, 'saves') && !seen(p, 'vAuto') && !seen(p, 'vBack') && /跑完 3 站/.test(T(p, 'vNow')), '存档页：' + T(p, 'vNow')); tap(p, 'vOut'); const file = p.w.out[0]; ok(file && /下载/.test(T(p, 'vN')), '没有存出文件');
  await give(p, file.slice(0, 500), '坏的.json'); ok(/坏的\.json.*没有改动/.test(T(p, 'vN')) && !seen(p, 'ask'), '坏文件：' + T(p, 'vN'));
  // 接着跑完：最后一站之后出总排名，记进以前的赛季，再来一季
  tap(p, 'vOk'); for (let i = 4; i <= 6; i++) { tap(p, p.$('info').querySelector('[data-go]')); await go(p); eq(p.app.race.laps, i === 6 ? 8 : 5, '第 ' + i + ' 站圈数'); cross(p, 1); if (i < 6) tap(p, 'rM'); }
  ok(/赛季结束/.test(T(p, 'rH')) && /年度冠军/.test(T(p, 'rT')), '最后的结算：' + T(p, 'rT') + T(p, 'rH')); eq(p.saved().past.length, 1, '以前的赛季'); tap(p, 'rA'); ok(/再来一季/.test(T(p, 'zGo')) && /以前的赛季：冠军，100 分，标准 1 站、新手 5 站/.test(T(p, 'zP')), '结束后的赛程页：' + T(p, 'zP')); tap(p, 'zX');
  ok(/你是年度冠军/.test(info(p)), '结束后的选关页：' + info(p)); tap(p, p.$('info').querySelector('[data-go]')); ok(seen(p, 'season'), '看最终排名'); tap(p, 'zGo'); ok(!Object.keys(p.saved().season.res).length && p.saved().past.length === 1 && /去第 1 站/.test(T(p, 'zGo')), '再来一季');
  return file;
};

const pc = async file => {
  who = '电脑'; const p = open(old, false, files); key(p, 'ArrowRight'); key(p, 'ArrowRight'); key(p, 'ArrowRight'); ok(/从第 1 站开始/.test(info(p)), '方向键走不到赛季：' + info(p));
  key(p, 'Enter'); await go(p); cross(p, 2); p.$('rM').click(); ok(/第 2 站/.test(info(p)) && /落后诺里斯 7 分/.test(info(p)) && /第 11 位发车/.test(info(p)), '第 1 站之后：' + info(p));
  // 读入手机的文件：先看清楚，取消不动，确定才换，能换回来
  tap(p, p.$('info').querySelector('[data-saves]')); const was = JSON.stringify(p.saved().season); await give(p, file); ok(seen(p, 'ask') && !seen(p, 'aMore') && /跑完 1 站/.test(T(p, 'aC')) && /跑完 3 站/.test(T(p, 'aC')), '读入前的对比：' + T(p, 'aC')); eq(p.w.document.activeElement, p.$('aNo'), '默认应该停在取消上');
  key(p, 'Escape'); ok(!seen(p, 'ask') && seen(p, 'saves') && JSON.stringify(p.saved().season) === was, '取消后变了'); await give(p, file); tap(p, 'aOk'); await sleep(5); eq(Object.keys(p.saved().season.res).length, 3, '没有读入'); eq(p.saved().gq, 1, '设置不该变');
  ok(seen(p, 'vBack'), '没有换回的按钮'); tap(p, 'vBack'); tap(p, 'aOk'); ok(JSON.stringify(p.saved().season) === was && /换回去了/.test(T(p, 'vN')), '换不回来'); tap(p, 'vBack'); tap(p, 'aOk'); eq(Object.keys(p.saved().season.res).length, 3, '换不回读入的');
  key(p, 'Escape'); ok(!seen(p, 'saves') && /第 4 站/.test(info(p)), '退出存档页：' + info(p));
  // 重新开始要先问，备份在；另一个标签页换了赛季，这一站不记进去
  tap(p, p.$('info').querySelector('[data-season]')); tap(p, 'zNew'); ok(seen(p, 'ask'), '重新开始没有先问'); tap(p, 'aOk'); eq(Object.keys(p.saved().season.res).length, 0, '没有重新开始'); key(p, 'Escape'); ok(!seen(p, 'season'), 'Esc 关不掉赛程页');
  key(p, 'Enter'); await go(p); const s = p.saved(); s.season = JSON.parse(was); p.w.localStorage.setItem('lastkm.v1', JSON.stringify(s)); p.w.dispatchEvent(Object.assign(new p.w.Event('storage'), { key: 'lastkm.v1', newValue: JSON.stringify(s) }));
  const r = p.app.race; r.finalPos = 1; r.result = { laps: 5, rows: [] }; r.result.rows = r.cars.map((c, i) => ({ driver: c.id, pos: i + 2, status: 'fin', time: 1, gap: 1, lapsDown: 0, stops: 1 })); r.result.rows.unshift({ driver: 'V26', me: true, pos: 1, status: 'fin', time: 1, gap: 0, lapsDown: 0, stops: 1 }); r.end(true, 'x'); p.run(180);
  ok(p.app.mode === 'result' && /没有记进去/.test(T(p, 'rH')) && JSON.stringify(p.saved().season) === was, '别的标签页换了赛季，这边盖回去了：' + T(p, 'rH'));
  // 网页代码混进成绩：只能当文字
  const o = JSON.parse(file); o.data.best.br08 = { score: 99, text: '<img src=x onerror=alert(1)>' }; p.$('rM').click(); tap(p, p.$('info').querySelector('[data-saves]')); await give(p, JSON.stringify(o)); tap(p, 'aOk'); await sleep(5); tap(p, 'vOk'); tap(p, p.$('tabs').children[0]); ok(/<img src=x/.test(info(p)) && !p.$('info').querySelector('img'), '成绩里的标签被当成网页了');
};

const gamepad = async () => {
  who = '手柄'; const p = open({ ...old, atId: 'season', v: 1 }, false, w => { files(w); w.navigator.userActivation = { isActive: false }; }); p.w.padOn = true; p.run(2); ok(/从第 1 站开始/.test(info(p)), '没有回到赛季标签');
  p.press(0); await brief(p); p.press(0); if (seen(p, 'keys')) p.press(0); p.run(330); eq(p.app.mode, 'run', '手柄开不了赛季'); p.press(9); eq(p.app.mode, 'pause', '手柄暂停'); p.w.document.activeElement = p.$('pQuit'); p.press(0); ok(seen(p, 'ask'), '手柄按退赛'); p.press(1); ok(!seen(p, 'ask') && seen(p, 'pause'), '圆键取消'); p.press(1); p.run(330); eq(p.app.mode, 'run', '继续'); cross(p, 3);
  p.press(0); ok(seen(p, 'season'), '手柄到积分榜'); p.w.document.activeElement = p.$('zSave'); p.press(0); ok(seen(p, 'saves'), '手柄到存档'); p.w.document.activeElement = p.$('vIn'); p.press(0); ok(/手柄打不开/.test(T(p, 'vN')), '手柄打不开文件窗口时没有说明'); p.press(1); ok(!seen(p, 'saves') && seen(p, 'season'), '返回一层'); p.press(1); ok(!seen(p, 'season'), '再返回一层');
};

/* 电脑 Chrome 的自动更新文件：第一次选文件、每站之后自动写、重新打开页面 */
const chrome = async () => {
  who = 'Chrome'; let text = '', db = null; const h = { name: '我的存档.json', queryPermission: async () => 'granted', requestPermission: async () => 'granted', getFile: async () => ({ name: '我的存档.json', size: text.length, text: async () => text }), createWritable: async () => { let t = ''; return { write: async x => { t += x; }, close: async () => { text = t; } }; } };
  const set = w => { files(w); w.showSaveFilePicker = async () => h; w.showOpenFilePicker = async () => [h]; w.indexedDB = { open: () => { const q = {}; setTimeout(() => q.onerror && q.onerror(), 0); return q; } }; Object.defineProperty(w.eval('globalThis'), 'kv0', { value: { get: async () => db, set: async v => { db = v; }, del: async () => { db = null; } } }); };
  const start = saved => open(saved, false, w => { set(w); let A; Object.defineProperty(w.G = w.G || w.eval('var G = {}; G'), 'AutoFile', { configurable: true, get: () => A, set: v => { A = v; Object.defineProperty(v, 'openKv', { get: () => () => w.kv0, set() {} }); } }); });
  let p = start({ ...old, atId: 'season', v: 1 }); await sleep(5); tap(p, p.$('info').querySelector('[data-saves]')); ok(seen(p, 'vAuto') && /选一个文件/.test(T(p, 'vA')), '没有自动更新的选项'); tap(p, 'vA'); await sleep(30); ok(/正在自动更新“我的存档.json”/.test(T(p, 'vAN')) && text, '选了文件没有写：' + T(p, 'vAN')); tap(p, 'vOk');
  key(p, 'Enter'); await go(p); cross(p, 1); await sleep(400); eq(Object.keys(JSON.parse(text).data.season.res).length, 1, '跑完一站没有写进文件');
  // 别的设备接着跑了一站：重新打开页面时提醒，选文件里的
  const o = JSON.parse(text), r1 = o.data.season.res.r1; o.stamp = '别的设备'; o.data.season.res.r2 = r1; text = JSON.stringify(o); p = start(p.saved()); await sleep(30); ok(/存档文件里有别的进度/.test(info(p)), '没有提醒：' + info(p)); tap(p, p.$('info').querySelector('[data-saves]')); tap(p, 'vA'); ok(seen(p, 'ask') && seen(p, 'aMore'), '没有让人选'); tap(p, 'aOk'); await sleep(30);
  eq(Object.keys(p.saved().season.res).length, 2, '没有用文件里的'); ok(/正在自动更新/.test(T(p, 'vAN')), '用了文件之后没有恢复：' + T(p, 'vAN')); tap(p, 'vIn'); await sleep(20); ok(seen(p, 'ask') && seen(p, 'aMore'), '读取时没有“并自动更新”'); tap(p, 'aNo'); tap(p, 'vAX'); await sleep(10); ok(db === null && /选一个文件/.test(T(p, 'vA')), '停不下来');
};

(async () => {
  const file = await touch(); await pc(file); await gamepad(); await chrome(); console.log(fails ? `赛季页面有 ${fails} 处不对` : '赛季页面：手机、键盘、手柄、存档文件的流程都对'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('!! ' + who + ' ' + e.stack); process.exit(1); });
