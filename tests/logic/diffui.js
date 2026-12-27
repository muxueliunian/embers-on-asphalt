// 难度在界面上的样子：设置里四档能不能选，比赛有没有用上，结算和最好成绩有没有按难度分开。不画画面，不需要安装依赖
const fs = require('fs');
const { JSDOM } = require('../render/minidom');
const { GAME } = require('../paths');
const html = fs.readFileSync(GAME + 'index.html', 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const check = (c, t) => { if (!c) { process.exitCode = 1; console.log('   !! ' + t); } };

/* 什么都不做的替身：任何属性都能读，任何方法都能调 */
const dummy = over => new Proxy(function () {}, {
  get: (_, k) => k in over ? over[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : dummy({}),
  set: (_, k, v) => { over[k] = v; return true; },
  apply: () => dummy({}),
  construct: () => dummy({})
});

/* 打开页面。saved 是浏览器里已有的存档，phone 决定按手机还是电脑排按钮 */
function open(saved, phone) {
  const w = new JSDOM(html.replace(/<script[^>]*src[^>]*><\/script>/g, '')).window;
  const frames = [], pad = { index: 0, id: 'Xbox', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: [] };
  for (let i = 0; i < 17; i++) pad.buttons.push({ pressed: false, value: 0 });
  Object.assign(w, { innerWidth: 844, innerHeight: 390, devicePixelRatio: 1, THREE: dummy({}) });
  w.matchMedia = q => ({ matches: /coarse/.test(q) ? phone : !phone });
  w.requestAnimationFrame = f => frames.push(f);
  w.cancelAnimationFrame = () => {};
  w.navigator.getGamepads = () => [w.padOn ? pad : null];
  w.HTMLCanvasElement.prototype.getContext = () => dummy({ getExtension: () => null, getParameter: () => 'test' });
  w.localStorage.setItem('lastkm.v1', JSON.stringify(saved));
  for (const m of html.matchAll(/src="(js\/[^"]+)"/g)) {
    if (/three/.test(m[1])) continue;
    if (/main\.js/.test(m[1])) {
      const quiet = { bgmCustomUrl: '', hasManifestBgm: () => false };
      w.eval('G').Audio = function () { return dummy(quiet); };
    }
    w.eval(fs.readFileSync(GAME + m[1], 'utf8'));
  }
  const G = w.eval('G'), $ = id => w.document.getElementById(id);
  G.loadLevel = async () => ({});
  G.freeTex = () => {};
  G.View = function (r, race) {
    return dummy({ race, q: { cap: 999, pr: 1 }, pipe: { w: 1, h: 1 }, seat: {}, w: dummy({}), primed: true });
  };
  G.HUD = function () { return dummy({}); };
  let now = 0;
  const run = (n, ms) => { for (let i = 0; i < n; i++) { now += ms || 16; for (const f of frames.splice(0)) f(now); } };
  const press = b => { pad.buttons[b] = { pressed: true, value: 1 }; run(2); pad.buttons[b] = { pressed: false, value: 0 }; run(2); };
  return { w, G, $, run, press, app: G.app, saved: () => JSON.parse(w.localStorage.getItem('lastkm.v1')) };
}
const buttons = p => [...p.$('fAid').querySelectorAll('button')];
const picked = p => buttons(p).filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.textContent).join();
const best = p => p.$('info').querySelector('.best').textContent;
const start = async (p, i) => {
  p.$('thumbs').children[i].click();
  p.$('info').querySelector('[data-go]').click();
  for (let k = 0; k < 100 && p.$('bGo').disabled; k++) await sleep(20);
  p.$('bGo').click();
  if (!p.$('keys').hidden) p.$('kOk').click();
};
/* 不真的开，直接判赢或判输，等结算页出来 */
const settle = (p, win, set) => {
  p.run(600);
  check(p.app.mode === 'run', '没有开始比赛，停在 ' + p.app.mode);
  Object.assign(p.app.race, set);
  p.app.race.end(win, '测试');
  p.run(400);
  check(p.app.mode === 'result', '没有到结算页，停在 ' + p.app.mode);
};

(async () => {
  const old = { aid: 1, best: { br08: { score: 5, text: '领先 5.00 秒' }, sp_int_5: { score: -1, text: '第 1 名，7:00.0' } } };
  for (const phone of [true, false]) {
    const p = open(old, phone);
    check(p.w.G.app, '页面没有启动');
    check(best(p) === '以前的最好成绩（没分难度）：领先 5.00 秒', '旧成绩没显示：' + best(p));
    p.$('btnSet').click();
    check(buttons(p).map(b => b.textContent).join() === '新手,标准,进阶,硬核', '设置里的难度不对：' + buttons(p).map(b => b.textContent));
    check(picked(p) === '标准', '旧设置没有保留：' + picked(p));
    buttons(p)[2].click();
    check(picked(p) === '进阶' && p.saved().aid === 3, '选不中进阶');
    check(/防抱死.*真实速度/.test(p.$('aidNote').textContent), '说明不对：' + p.$('aidNote').textContent);
    p.$('setOk').click();

    await start(p, 0);
    const r = p.app.race;
    check(r.aid === 1 && r.pace === 0 && r.env.aid === 1 && r.P.mu === r.L.mu, '比赛没有用上进阶的参数');
    settle(p, true, { margin: 3, finalPos: 4 });
    check(/难度进阶/.test(p.$('rS').textContent), '结算页没写难度：' + p.$('rS').textContent);
    const b = p.saved().best;
    check(b['br08@3'] && b['br08@3'].text === '领先 3.00 秒', '进阶的成绩没记下来');
    check(b.br08.text === '领先 5.00 秒' && b.sp_int_5, '旧成绩被改了');
    p.$('rM').click();
    check(best(p) === '“进阶”最好成绩：领先 3.00 秒。以前的最好成绩（没分难度）：领先 5.00 秒', '成绩显示不对：' + best(p));
    p.$('btnSet').click();
    buttons(p)[3].click();
    check(!/进阶/.test(best(p)), '换到硬核还显示进阶的成绩：' + best(p));
    buttons(p)[2].click();
    p.$('setOk').click();

    // 连输两次才给“换成新手”；暂停时改难度，重新开始才生效，这一场仍记在原来的难度上
    await start(p, 0);
    p.run(600);
    p.w.dispatchEvent(Object.assign(new p.w.Event('blur'), {}));
    if (p.app.mode === 'pause') {
      p.$('pSet').click();
      buttons(p)[0].click();
      check(/重新开始后生效/.test(p.$('aidNote').textContent), '没提示重新开始后生效');
      p.$('setOk').click();
      p.$('pGo').click();
      settle(p, false);
      check(/难度进阶/.test(p.$('rS').textContent), '暂停时改难度，这一场的结算跟着变了');
      p.$('rA').click();
      check(p.app.race.aid === 2 && p.app.race.pace === 2, '重新开始后没有换成新手');
    } else check(phone, '电脑上切走窗口没有暂停');

    // 手柄：确定键能按下难度按钮
    p.$('rM').click();
    p.w.padOn = true;
    p.run(2);
    p.$('btnSet').click();
    p.w.document.activeElement = buttons(p)[2];
    p.press(0);
    check(picked(p) === '进阶', '手柄按不下进阶：' + picked(p));
    console.log(phone ? '手机' : '电脑', process.exitCode ? '有问题' : '设置、比赛、结算、成绩、手柄都对');
  }
  process.exit(process.exitCode || 0);
})().catch(e => { console.log('!! ' + e.stack); process.exit(1); });
