// 在假的浏览器里打开整个页面，从选关跑到比赛和结算，记录页面文字、显卡指令、2D 界面和声音调用。由 run.js 调用
const fs = require('fs'), { GAME } = require('../paths'), { JSDOM } = require('../render/minidom'), { Recorder } = require('./hash');
const fakeGL = require('./fakegl'), F2 = require('./fake2d'), botOf = require('../render/bot');

/* WebP 和 JPEG 的宽高 */
const size = b => {
  if (b.toString('latin1', 0, 4) === 'RIFF') {
    const k = b.toString('latin1', 12, 16); if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 16383), 1 + (v >>> 14 & 16383)]; } return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383];
  }
  return [256, 256];
};

/* o：id 关卡，dev pc 或 phone，gq 画质档，aid 难度编号，sec 每帧都画的秒数，full 是否跑到结算，flow 中途试暂停和设置，crash 乱开乱撞 */
module.exports = async o => {
  const rec = new Recorder(), phone = o.dev === 'phone', [W, H] = phone ? [844, 390] : [1280, 640];
  const html = fs.readFileSync(GAME + 'index.html', 'utf8'), list = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
  const w = new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '')).window, run = (s, f) => w.eval(s + (f ? '\n//# sourceURL=' + f : ''));
  run('globalThis.window = globalThis');
  // 时间、随机数和定时器都由测试推进，每次运行完全一样
  let now = 0, rafs = [], tm = [], seed = 12345; w.performance = { now: () => now }; run('Math').random = () => { seed = Math.imul(seed, 48271) + 11 | 0; return (seed >>> 1) / 2147483648; };
  w.requestAnimationFrame = f => rafs.push(f); w.cancelAnimationFrame = () => {}; w.setTimeout = (f, ms, ...a) => { tm.push([now + (ms || 0), f, a]); return tm.length; }; w.clearTimeout = () => {}; w.setInterval = () => 0;
  w.innerWidth = W; w.innerHeight = H; w.devicePixelRatio = 1; w.matchMedia = q => ({ matches: /coarse/.test(q) ? phone : /fine/.test(q) ? !phone : false });
  const errs = []; w.WebGL2RenderingContext = fakeGL.WebGL2; w.console = { log() {}, warn: (...a) => rec.add('警告', a), error: (...a) => errs.push(a.map(x => x && x.stack || x).join(' ')) };
  w.navigator.getGamepads = () => []; w.localStorage.setItem('lastkm.v1', JSON.stringify({ aid: o.aid ?? 1, gq: o.gq, sw: o.sky || 'dry', sl: 5, best: { br08: { score: 1, text: '测试' } }, at: 1 }));
  // 画布、图片、下载、声音
  const E = w.HTMLCanvasElement.prototype, GPU = phone ? 'Adreno (TM) 660' : 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)';
  E.getContext = function (k) { if (k !== '2d') return this.gl || (this.gl = fakeGL(rec, GPU, W, H)); if (this.id === 'hud') this.watch = true; return this.c2 || (this.c2 = F2.context(rec, this, w)); };
  const read = u => fs.readFileSync(GAME + u.split('?')[0]);
  w.Image = class { set src(u) { this.url = u; const b = read(u); [this.width, this.height] = size(b); rec.add('image', [u, b.length]); Promise.resolve().then(() => this.onload()); } get _id() { return 'img:' + this.url; } };
  w.fetch = async u => { const s = read(u).toString(); rec.add('fetch', [u, s.length]); return { ok: true, json: async () => run('JSON').parse(s) }; }; F2.audio(rec, w);
  for (const f of list) run(fs.readFileSync(GAME + f, 'utf8'), f);

  const $ = i => w.document.getElementById(i), A = w.G.app, G = w.G, idle = () => new Promise(r => setImmediate(r));
  const pump = ms => { now += ms; const due = tm.filter(t => t[0] <= now); tm = tm.filter(t => t[0] > now); for (const [, f, a] of due) f(...a); const r = rafs; rafs = []; for (const f of r) f(now); };
  const page = n => rec.add('page ' + n, [A.mode, w.document.body.innerHTML.replace(/\s+/g, ' ')]);
  const ready = async b => { for (let i = 0; i < 4000 && b.disabled && !errs.length; i++) { pump(16); await idle(); } if (b.disabled) throw new Error('进不了关：' + (errs[0] || $('err').textContent)); };
  const all = [...G.LEVELS, ...G.SHORTS], at = all.findIndex(l => l.id === o.id), tap = c => { for (const t of ['keydown', 'keyup']) w.dispatchEvent(Object.assign(new w.Event(t), { code: c })); };

  rec.next('选关页'); for (let i = 0; i < 5; i++) { pump(16); await idle(); }
  if (o.menu) for (let i = 0; i < all.length; i++) { $('thumbs').children[i].click(); page('选关' + i); w.document.querySelector('[data-story]').click(); page('故事' + i); $('sBack').click(); }
  $('thumbs').children[at].click(); rec.next('加载'); w.document.querySelector('[data-go]').click(); await ready($('bGo')); page('赛前');
  if (o.flow) { rec.next('设置'); $('btnSet').click(); await idle(); page('设置'); $('setOk').click(); }
  rec.next('出发'); $('bGo').click(); if (!$('keys').hidden) { page('按键'); $('kOk').click(); }

  // 开车：直接把自动驾驶的操作写进输入对象
  const R0 = A.race, bot = R0.L.sprint && botOf(G), B = {}, pf = G.speedProfile(R0.T, G.profParams(R0.sp, R0.L.mu * .97 * .85), R0.lineK), I = A.input;
  let u = { steer: 0, thr: 0, brk: 0 }; const upd = I.update; I.update = function (dt, v) { upd.call(this, dt, v); this.steer = u.steer; this.thr = u.thr; this.brk = u.brk; this.ers = !!u.ers; return this; };
  const render = A.view.render, draw = G.HUD.prototype.draw; let show = true, k = 0; A.view.render = function (dt) { if (show) render.call(this, dt); }; G.HUD.prototype.draw = function (...a) { if (show) draw.apply(this, a); };
  const step = ms => {
    const R = A.race, P = R.P; if (R.state === 'run' && A.mode === 'run') {
      u = o.crash ? { steer: Math.sin(R.t * .7), thr: 1, brk: 0 } : bot ? bot(R, .9, B) : { ...G.autopilot(P, pf, R.lineArr, 1, { k: R.lineK, tc: false, bias: 2 * Math.sin(R.t * .3), vcap: o.id === 'gb20' ? 55 : 999 }), ers: R.t > 3 };
      if (bot && !o.crash && B.want !== R.req && !(R.pl.pit && R.pl.pit.st > 1) && ++k % 6 === 0) tap('KeyQ');
    }
    pump(ms);
  };
  let sec = -1, n = 0; const roll = (until, every) => { while (until() && errs.length === 0 && A.mode !== 'dead') { const s = Math.floor(A.race.t); if (s !== sec) { sec = s; rec.next('比赛 ' + s + ' 秒'); } show = every < 2 || n++ % every === 0; step(1000 / 30); } show = true; };
  roll(() => A.race.t < o.sec, 1); await idle();
  if (o.flow) {
    rec.next('暂停'); tap('Escape'); page('暂停'); $('pSet').click(); await idle(); for (let i = 0; i < 6; i++) pump(33); page('暂停设置');
    const q = $('fQ').querySelectorAll('button'); rec.next('换画质'); q[2].click(); await ready($('setOk')); page('换过画质'); $('setOk').click(); $('pGo').click(); rec.next('继续'); for (let i = 0; i < 100; i++) step(33); page('继续');
  }
  if (o.full) {
    roll(() => A.mode !== 'result' && now < 9e5, 30); rec.next('结算'); page('结算'); if (A.mode !== 'result') throw new Error('没跑到结算：' + (errs[0] || A.mode));
    rec.add('存档', [w.localStorage.getItem('lastkm.v1')]); $('rA').click(); await idle(); page('结算之后'); $('bBack').click(); page('回到选关');
  }
  if (errs.length) rec.add('报错', errs); const out = rec.close(); out.errs = errs.slice(0, 3); out.t = +A.race.t.toFixed(1); out.how = A.race.state + ' ' + (A.race.finalPos || '');
  return out;
};
