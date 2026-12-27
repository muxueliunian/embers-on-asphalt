// 帧率调节：用假想的显卡和处理器耗时检查几种情况。node pace.js
const G = require('./load')(['core', 'pace']);
let bad = 0; const ok = (c, t) => { console.log((c ? "通过 " : "失败 ") + t); if (!c) bad++; };
/* gpu(eco) 满分辨率时的像素耗时，cpu(eco) 和分辨率无关的耗时，hz 屏幕刷新率 */
const run = (sec, gpu, cpu, o = {}) => { const p = new G.Pace(Object.assign({ limit: .0183 }, o)), v = 1 / (o.hz || 60); let t = 0, n = 0, at = 0, slow = 0, x = 0; const R = () => { x = (x * 16807 + 11) % 2147483647; return x / 2147483647; }; while (t < sec) { const g = gpu(p.eco, t) * p.k * p.k, c = cpu(p.eco, t), w = Math.max(g, c) * (.96 + .08 * R()); let dt = w <= v ? v : Math.ceil(w / v * 2) / 2 * v; if (o.hitch && (t % 7) < dt) dt += .09; t += dt; if (dt > .0185) slow += dt; if (p.push(dt)) { const s = p.k + "/" + p.eco; if (s !== run.l) { n++; at = t; run.l = s; } } } run.l = ""; return { p, n, at, slow: slow / sec }; };
{ const r = run(120, () => .012, () => .006); ok(r.p.k === 1 && !r.p.eco && r.n < 2, "跑得动时不动画质"); }
{ const r = run(120, () => .012, () => .006, { hitch: 1 }); ok(r.p.k === 1 && !r.p.eco, "偶尔一次卡顿不降画质"); }
{ const r = run(8, () => .030, () => .006); ok(r.p.k < .8 && r.p.k * r.p.k * .030 < .0183, "显卡慢一倍：8 秒内降到跟得上，倍率 " + r.p.k.toFixed(2)); }
{ const r = run(300, () => .024, () => .006); ok(r.slow < .06 && r.n < 24, "五分钟里跟不上的时间占 " + (r.slow * 100).toFixed(1) + "%，调整 " + r.n + " 次"); }
{ const r = run(60, () => .008, e => .024 - e * .004); ok(r.p.k === 1 && r.p.eco === 2, "处理器慢：保持清晰度，改省绘制次数"); }
{ const r = run(60, () => .008, () => .040); ok(r.p.stuck && r.p.k === 1 && r.p.eco === 2, "怎么省都不够：报告该换低一档，且不再反复折腾"); }
{ const r = run(200, (e, t) => t < 20 ? .030 : .010, () => .006); ok(r.p.k === 1 && !r.p.eco, "变轻松以后画质会升回来"); }
{ const r = run(60, () => .009, () => .003, { hz: 144 }); ok(r.p.k === 1 && !r.p.eco, "高刷新率屏幕正常工作"); }
process.exit(bad ? 1 : 0);
