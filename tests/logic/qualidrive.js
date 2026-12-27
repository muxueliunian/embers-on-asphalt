// 用真的触屏、陀螺仪、键盘、手柄事件，从选关页把一场排位赛从头开到尾，再进正赛。不画画面，不需要安装依赖
const open = require('./page'), makeBot = require('../render/bot'), sleep = ms => new Promise(r => setTimeout(r, ms)), bad = [], ok = (c, t) => { if (!c) bad.push(t); };
const wait = async (p, f) => { for (let k = 0; k < 300 && !f(); k++) await sleep(10); return f(); };

const play = async how => {
  const phone = how === '触屏' || how === '陀螺仪', gyro = how === '陀螺仪', T = i => p.$(i).textContent; let clock = 0;
  const p = open({ aid: 1, atId: 'season', v: 2, keysSeen: 1 }, phone, w => { w.performance = { now: () => clock }; /* 机器忙的时候也不会误判陀螺仪没数据 */ w.DeviceOrientationEvent = function () {}; w.screen = { orientation: { angle: 90 } }; }), { w, app, $ } = p, bot = makeBot(p.G), B = {}, D = Math.PI / 180;
  const ev = (t, o) => Object.assign(new w.Event(t), o), touch = (t, id, x, y) => $('hud').dispatchEvent(ev(t, { bubbles: true, pointerId: id, clientX: x || 0, clientY: y || 0, pointerType: 'touch' }));
  /* 横着拿手机、屏幕仰起 50 度，像方向盘一样转 deg 度时浏览器会报的角度 */
  const orient = deg => { const c = Math.cos, s = Math.sin, a = deg * D, b = 50 * D, A = [c(a) * c(b), s(a) * c(b), s(b)], g = Math.atan(-A[0] / A[2]); w.dispatchEvent(ev('deviceorientation', { alpha: 0, beta: Math.atan2(A[1], A[2] / c(g)) / D, gamma: g / D })); };
  const held = {}, key = (c, d) => { if (!!held[c] !== d) { held[c] = d; w.dispatchEvent(ev(d ? 'keydown' : 'keyup', { code: c })); } }, btn = (i, v) => { p.pad.buttons[i] = { pressed: v > .1, value: v }; };
  if (how === '手柄') { w.padOn = true; p.run(2); p.press(0); } else if (how === '键盘') { key('Enter', true); key('Enter', false); } else p.$('info').querySelector('[data-go]').click();
  ok(await wait(p, () => !$('bGo').disabled), how + '：说明页没准备好');
  if (gyro) { const z = setInterval(() => orient(0), 20); [...$('bSteer').querySelectorAll('button')][1].click(); ok(await wait(p, () => app.input.gyro), '陀螺仪没有打开：' + T('bSN')); clearInterval(z); }
  how === '手柄' ? p.press(0) : $('bGo').click(); p.run(170); ok(app.mode === 'run', how + '：没有开跑'); const R = app.race, L = app.input.layout(844, 390, { t: 0, r: 0, b: 0, l: 0 }, true, false, !!R.pit); ok(!L.pit, how + '：排位赛还有进站按钮');
  let pedal = null, ers = false, first = true, n = 0;
  while (app.mode === 'run' && n++ < 60 * 700) {
    const u = bot(R, .86, B), s = Math.sign(u.steer) * Math.min(1, Math.abs(u.steer));
    if (gyro) orient(Math.abs(s) < .02 ? 0 : Math.sign(s) * (1.1 + 28.9 * Math.pow(Math.abs(s), 1 / 1.18)));
    else if (phone) { const x = L.st.x + L.st.w / 2, y = L.st.y + L.st.h / 2; if (first) touch('pointerdown', 1, x, y); touch('pointermove', 1, x + (Math.sign(s) * .03 + s * .97) * L.st.w * .42, y); first = false; }
    if (phone) { const want = u.brk > .35 ? 'brk' : u.thr > .3 ? 'gas' : null; if (want !== pedal) { if (pedal) touch('pointerup', 2); if (want) touch('pointerdown', 2, L[want].x + 20, L[want].y + L[want].h / 2); pedal = want; } if (!!u.ers !== ers) { ers = !!u.ers; touch(ers ? 'pointerdown' : 'pointerup', 3, L.ers.x + 9, L.ers.y + 9); } }
    else if (how === '手柄') { p.pad.axes[0] = Math.abs(s) < .01 ? 0 : Math.sign(s) * (.09 + .87 * Math.pow(Math.abs(s), 1 / 1.75)); btn(7, u.thr); btn(6, u.brk); btn(0, u.ers ? 1 : 0); }
    else { const e = u.steer - app.input.kS; key('ArrowRight', u.steer > .04 && e > -.04); key('ArrowLeft', u.steer < -.04 && e < .04); key('ArrowUp', u.brk <= .35 && u.thr > .3); key('ArrowDown', u.brk > .35); key('ShiftLeft', !!u.ers); }
    p.run(1, 1000 / 60); clock += 1000 / 60;
  }
  for (const c in held) key(c, false); if (how === '手柄') { p.pad.axes[0] = 0; for (const i of [0, 6, 7]) btn(i, 0); } p.run(200);
  ok(app.mode === 'result' && R.result, how + '：没跑到结算，' + app.mode + ' ' + T('err')); if (!R.result) return; const q = p.saved().season.quali[R.L.season.round && p.G.SEASONS[p.saved().season.id].rounds[0].id]; ok(q && q.tries === 1 && q.rows.length === 22, how + '：没有存成绩');
  console.log(`${how}：${T('rT')}，跑了 ${R.lapTs.length} 圈，作废 ${R.voids} 圈，${R.t.toFixed(0)} 秒。${R.reason}`); ok(R.finalPos < 22, how + '：正常开却没有成绩');
  how === '手柄' ? p.press(0) : $('rA').click(); ok(await wait(p, () => !$('bGo').disabled && !/排位/.test(T('bK'))), how + '：进不了正赛'); ok(T('bG').startsWith('第 ' + R.finalPos + ' 位发车'), how + '：正赛的发车位置不对，' + T('bG')); ok(app.race.position === R.finalPos, how + '：发车格不对');
};
(async () => { await Promise.all(['触屏', '陀螺仪', '键盘', '手柄'].map(play)); console.log(bad.length ? bad.map(t => '   !! ' + t).join('\n') : '排位赛用四种操作方式都能跑完'); process.exit(bad.length ? 1 : 0); })().catch(e => { console.log('!! ' + e.stack); process.exit(1); });
