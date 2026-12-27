// 证明一次整理没有改变游戏：同样的操作在旧提交和当前目录里各跑一遍，逐段比对指纹。不需要安装依赖。
//   node tests/same/run.js            和最近一次提交比
//   node tests/same/run.js origin/main  和指定提交比
//   选项：--quick 只跑一小部分，--sim 只比规则，--page 只比画面和页面，--only=文字 只跑名字里带这段文字的
// 比的是：每一步的全部比赛状态、赛道几何、发给显卡的每条指令和着色器、界面文字和绘制、声音调用。
// 改了玩法或画面时本来就会不同，这时只用它确认“别的地方没跟着变”。
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), arg = process.argv.slice(2), has = k => arg.includes(k), only = (arg.find(a => a.startsWith('--only=')) || '').slice(7);
const ref = arg.find(a => !a.startsWith('--')) || 'HEAD', quick = has('--quick'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'same-')), old = path.join(tmp, 'old');

const IDS = ['br08', 'gb20', 'br16', 'ad21', 'br26', 'ad26', 'sp_int', 'sp_sil', 'sp_yas'], jobs = [];
const page = (name, o) => jobs.push({ name, kind: 'page', o });
if (!has('--page')) jobs.push({ name: '比赛规则', kind: 'sim', o: { quick } });
if (!has('--sim')) {
  const L = quick ? ['br16', 'sp_yas'] : IDS;
  for (const id of L) page(id + ' 电脑极致', { id, dev: 'pc', gq: 4, sec: quick ? 3 : 10, menu: id === L[0] });
  if (!quick) for (const id of IDS) page(id + ' 手机均衡，跑到结算', { id, dev: 'phone', gq: 1, sec: 5, full: true, aid: 2 });
  if (!quick) page('sp_int 变天', { id: 'sp_int', dev: 'pc', gq: 3, sec: 8, sky: 'rain' });
  page('ad21 暂停、设置、换画质', { id: 'ad21', dev: 'pc', gq: 'auto', sec: 4, flow: true, aid: 0 });
  page('br16 乱开乱撞', { id: 'br16', dev: 'phone', gq: 1, sec: quick ? 12 : 30, crash: true });
  if (!quick) page('sp_int 乱开乱撞', { id: 'sp_int', dev: 'pc', gq: 2, sec: 30, crash: true, aid: 0 });
  if (!quick) page('sp_sil 进阶，跑到结算', { id: 'sp_sil', dev: 'pc', gq: 2, sec: 2, full: true, aid: 3 });
  if (!quick) page('br26 手机流畅', { id: 'br26', dev: 'phone', gq: 0, sec: 4, flow: true });
}

let n = 0; const child = (job, game, env) => new Promise((ok, no) => {
  const out = path.join(tmp, 'r' + ++n + '.json'), p = spawn(process.execPath, [path.join(__dirname, 'one.js'), job.kind, JSON.stringify(job.o), out], { env: { ...process.env, GAME_DIR: game, ...env } });
  let e = ''; p.stderr.on('data', d => { e += d; }); p.on('close', c => c ? no(new Error(e.slice(0, 1500))) : ok(JSON.parse(fs.readFileSync(out))));
});
/* 找到第一段不同，再各跑一次把那一段写成文字，打印头几行差别 */
const explain = async (job, a, b) => {
  const k = [...new Set([...Object.keys(a), ...Object.keys(b)])].find(q => q !== 't' && String(a[q]) !== String(b[q])); console.log('     第一处不同在“' + k + '”');
  const F = ['旧', '新'].map(s => path.join(tmp, s + '.txt'));
  await Promise.all([old, ROOT].map((g, i) => child(job, path.join(g, 'game'), { DUMP: k, DUMP_TO: F[i] }))); if (!F.every(f => fs.existsSync(f))) return;
  const [x, y] = F.map(f => fs.readFileSync(f, 'utf8').split('\n')); let i = 0; while (i < x.length && x[i] === y[i]) i++;
  for (let j = i; j < i + 3; j++) { console.log('     旧 ' + String(x[j]).slice(0, 260)); console.log('     新 ' + String(y[j]).slice(0, 260)); }
};

(async () => {
  let bad = 0; const t0 = Date.now(), git = (...a) => execFileSync('git', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  git('worktree', 'add', '--detach', old, ref);
  try {
    console.log('旧：' + git('log', '-1', '--format=%h %s', ref) + '\n新：当前目录\n');
    const todo = jobs.filter(j => j.name.includes(only)), slots = Math.max(1, Math.min(4, os.cpus().length >> 1));
    await Promise.all(Array.from({ length: slots }, async () => {
      while (todo.length) {
        const job = todo.shift(); let a, b;
        try { [a, b] = await Promise.all([child(job, path.join(old, 'game')), child(job, path.join(ROOT, 'game'))]); } catch (e) { bad++; console.log('失败 ' + job.name + '\n' + e.message); continue; }
        const same = JSON.stringify(a) === JSON.stringify(b), calls = Object.values(a).reduce((s, v) => s + (+String(v).split(' ')[1] || 0), 0);
        if (b.errs && b.errs.length) { bad++; console.log('报错 ' + job.name + '：' + b.errs[0].slice(0, 600)); }
        console.log((same ? '一致 ' : '不同 ') + job.name + '，' + Object.keys(a).length + ' 段，' + calls + ' 条记录' + (a.how ? '，' + a.how.trim() + '，' + a.t + ' 秒' : '')); if (!same) { bad++; await explain(job, a, b); }
      }
    }));
  } finally { git('worktree', 'remove', '--force', old); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log((bad ? '\n有 ' + bad + ' 项不同' : '\n全部一致') + '，用时 ' + Math.round((Date.now() - t0) / 1000) + ' 秒'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
