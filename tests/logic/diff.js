// 四档难度的检查：node diff.js [关卡]。不对就以失败退出
// 先查每档的辅助和节奏有没有配错，再让同一个自动驾驶把每档都跑几场：一档要比一档差，“进阶”要能赢
// 不带参数时九关分开进程一起跑，约 40 秒
const { spawn } = require('child_process');
const IDS = ['sp_int', 'sp_sil', 'sp_yas', 'br26', 'ad26', 'br08', 'gb20', 'br16', 'ad21'];
const only = process.argv[2];

function runAll() {
  const queue = [...IDS], workers = Math.max(1, Math.min(4, require('os').cpus().length));
  const next = () => {
    const id = queue.shift();
    if (!id) return;
    let out = '';
    const p = spawn(process.execPath, [__filename, id]);
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { out += d; });
    p.on('close', code => {
      if (code) process.exitCode = 1;
      process.stdout.write(out);
      next();
    });
  };
  for (let i = 0; i < workers; i++) next();
}

function runOne(id) {
  process.argv.length = 2;
  require('./sprint.js');
  const G = globalThis.G;
  require('./sim.js');
  const L = G.find(id), many = !!L.sprint;
  const bad = t => { process.exitCode = 1; console.log('   !! ' + id + ' ' + t); };
  const check = (c, t) => { if (!c) bad(t); };
  const make = k => { const d = G.diff(k); return G.newRace(L, { aid: d.aid, pace: d.pace, seed: 7 }); };

  // 配置：进阶的辅助等于标准，对手等于硬核，抓地力没有加成
  check(G.DIFF.map(d => d.id).join() === '2,1,3,0', '难度的顺序或编号变了，会弄乱玩家存下的设置和成绩');
  const std = make(1), adv = make(3), hard = make(0);
  const speed = f => typeof f === 'function' ? [0, 900, 2500].map(f) : f;
  const foes = r => JSON.stringify([r.aiProf.lap, r.ref.lap, r.band, r.gap0, r.cars.map(c => [c.id, c.s, c.v, c.pace, speed(c.f)])]);
  check(adv.env.aid === 1 && std.env.aid === 1, '进阶的驾驶辅助和标准不一样');
  check(foes(adv) === foes(hard), '进阶的对手和硬核不一样');
  check(foes(adv) !== foes(std), '进阶的对手和标准一样');
  check(adv.P.mu === L.mu && hard.P.mu === L.mu, '进阶或硬核的抓地力有加成');

  // 胜负。score 越大越好：多圈和有差距的关卡用领先的秒数，没有差距的用负的用时，单圈关卡输了算 -200
  const sprint = (d, skill, seed) => {
    const { r } = G.runSprint(id, { aid: d.aid, pace: d.pace, skill, seed });
    return { win: r.state === 'win', score: r.margin, text: 'P' + r.finalPos + ' ' + r.margin.toFixed(1) + '秒' };
  };
  const single = (d, skill) => {
    const q = globalThis.runLevel(id, d.aid, skill, { pace: d.pace, vcap: L.id === 'gb20' ? 52 : 999 });
    if (q.st !== 'win') return { win: false, score: -200, text: '输' };
    return q.mar == null ? { win: true, score: -q.t, text: '用时' + q.t + '秒' } : { win: true, score: q.mar, text: q.mar + '秒' };
  };
  const all = G.DIFF.map(d => {
    const A = many ? [sprint(d, .90, 1), sprint(d, .95, 2)] : [.90, .94, .96, .98, 1].map(k => single(d, k));
    const wins = A.filter(a => a.win).length, mean = A.reduce((s, a) => s + a.score, 0) / A.length;
    console.log(id, d.name, '胜', wins + '/' + A.length, A.map(a => a.text).join('  '));
    return { name: d.name, wins, mean };
  });
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1], b = all[i];
    check(b.wins <= a.wins && b.mean < a.mean, b.name + ' 没有比 ' + a.name + ' 难');
  }
  check(all[2].wins > 0, '进阶赢不了');
}

if (only) runOne(only); else runAll();
