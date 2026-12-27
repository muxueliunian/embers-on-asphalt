// 在假的浏览器里打开整个页面，画面和声音用什么都不做的替身。给 diffui.js 和 seasonui.js 用
const fs = require('fs');
const { JSDOM } = require('../render/minidom');
const { GAME } = require('../paths');
const html = fs.readFileSync(GAME + 'index.html', 'utf8');

/* 什么都不做的替身：任何属性都能读，任何方法都能调 */
const dummy = over => new Proxy(function () {}, {
  get: (_, k) => k in over ? over[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : dummy({}),
  set: (_, k, v) => { over[k] = v; return true; },
  apply: () => dummy({}),
  construct: () => dummy({})
});

/* 打开页面。saved 是浏览器里已有的存档，phone 决定按手机还是电脑排按钮，before 在脚本运行前改 window */
module.exports = (saved, phone, before) => {
  const w = new JSDOM(html.replace(/<script[^>]*src[^>]*><\/script>/g, '')).window;
  const frames = [], pad = { index: 0, id: 'Xbox', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: [] };
  for (let i = 0; i < 17; i++) pad.buttons.push({ pressed: false, value: 0 });
  Object.assign(w, { innerWidth: 844, innerHeight: 390, devicePixelRatio: 1, THREE: dummy({}) });
  w.matchMedia = q => ({ matches: /coarse/.test(q) ? phone : !phone });
  w.requestAnimationFrame = f => frames.push(f);
  w.cancelAnimationFrame = () => {};
  w.navigator.getGamepads = () => [w.padOn ? pad : null];
  w.HTMLCanvasElement.prototype.getContext = () => dummy({ getExtension: () => null, getParameter: () => 'test' });
  if (saved != null) w.localStorage.setItem('lastkm.v1', typeof saved === 'string' ? saved : JSON.stringify(saved));
  if (before) before(w);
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
  return { w, G, $, run, press, pad, app: G.app, saved: () => JSON.parse(w.localStorage.getItem('lastkm.v1')) };
};
