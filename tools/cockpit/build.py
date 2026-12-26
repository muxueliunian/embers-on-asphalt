"""给 game/geo/cp_*.json 换上第二阶段的前悬挂、后视镜和座舱内饰。不需要 Blender，只用 numpy 和一个 C 编译器。
用法：python build.py [关卡...]          直接改 game/geo/
     python build.py --check             只检查悬挂间隙，不写文件
会先把旧的悬挂、后视镜和头枕去掉，再加新的，可以重复运行。新零件压暗旧车身的那一步只做一次（json 里 p2 标记）；
想改头枕这类大件的外形时，先用 tools/blender 重新导出，或取回 cbef544 的 game/geo，再运行。"""
import sys, os, json, base64, ctypes, subprocess, numpy as np, math, mesh as M, parts, link
from mesh import V, unit
HERE = os.path.dirname(os.path.abspath(__file__)); GEO = os.path.join(os.environ.get('GAME_DIR', os.path.join(HERE, '..', '..', 'game')), 'geo')
YEAR = dict(br08=2008, gb20=2020, br16=2016, ad21=2021, c26=2026)
LY = dict(smooth=0, carbon=1, rubber=2, knit=3, suit=4, grain=5, metal=6, foam=7, braid=8)
def mt(c, r=.5, m=0, k=0, kr=.1, t='grain', s=60, b=.5, sh=0, d=.3): return dict(c=list(c), r=r, m=m, k=k, kr=kr, t=LY[t], s=s, b=b, sh=sh, d=d)
CB = (.013, .0135, .015)
MATS = dict(susp_carbon=mt(CB, .36, 0, 1., .13, 'carbon', 1 / .0136, .35, d=.30), duct_carbon=mt((.0125, .013, .0142), .50, 0, .30, .40, 'carbon', 1 / .0176, .55, d=.65), boot=mt((.0135, .0135, .0142), .62, t='rubber', s=34, b=.30, d=.5),
    steel=mt((.50, .50, .50), .30, 1, t='metal', s=40, b=.25, d=.25), hose=mt((.0115, .0115, .012), .55, t='rubber', s=60, b=.25, d=.35), ano_blue=mt((.030, .060, .160), .34, 1, t='metal', s=30, b=.2, d=.3), thread=mt((.060, .060, .066), .8, t='braid', s=300, b=.5, d=.2),
    upright=mt((.085, .085, .090), .48, .85, t='metal', s=26, b=.35, d=.5), piping=mt((.050, .050, .054), .55, t='rubber', s=80, b=.2, d=.3), lcdglass=mt((.004, .004, .005), .10, 0, 1., .05, 'smooth', 4, .02, d=.1), lam1=mt((.020, .0205, .022), .38, 0, .5, .25, 'smooth', 20, .1, d=.25), lam2=mt((.0075, .0076, .0082), .58, 0, .1, .4, 'smooth', 20, .1, d=.35), label=mt((.5, .5, .5), .42, 0, .35, .22, 'smooth', 14, .08, d=.35), gold=mt((.42, .28, .09), .36, 1, t='metal', s=30, b=.3, d=.3),
    headrest=mt((.021, .021, .0235), .80, t='rubber', s=15, b=.55, sh=.22, d=.55), ext_carbon=mt(CB, .40, 0, 1., .10, 'carbon', 1 / .0192, .45, d=.35), ti2=mt((.30, .275, .25), .38, 1, t='metal', s=30, b=.3, d=.4), alu2=mt((.42, .43, .45), .36, 1, t='metal', s=18, b=.35, d=.4),
    rubberseal=mt((.012, .012, .012), .74, t='rubber', s=22, b=.4, d=.45), bulkdark=mt((.004, .004, .0045), .85, d=.4), braid2=mt((.016, .016, .018), .72, t='braid', s=90, b=1.), seam=mt((.005, .005, .005), .9, d=0), campod=mt((.016, .016, .018), .40, 0, .6, .15, 'smooth', 10, .2), tub_carbon=mt(CB, .42, 0, .8, .20, 'carbon', 1 / .0176, .55, d=.45))
def lib():
    so = os.path.join(HERE, 'out', 'ray.so'); src = os.path.join(HERE, 'ray.c'); os.makedirs(os.path.dirname(so), exist_ok=True)
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src): subprocess.check_call([os.environ.get('CC', 'cc'), '-O3', '-march=native', '-shared', '-fPIC', '-fopenmp', src, '-o', so, '-lm'])
    return ctypes.CDLL(so)
fp = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
class Ray:
    def __init__(s): s.l = lib()
    def scene(s, T): s.T = np.ascontiguousarray(T, np.float32).reshape(-1, 9); s.l.build(fp(s.T), len(s.T)); return s
    def ao(s, P, N, rays=320, far=1.2, ground=.30):
        P, N = np.ascontiguousarray(P, np.float32), np.ascontiguousarray(N, np.float32); o = np.empty(len(P), np.float32); s.l.ao(fp(P), fp(N), len(P), rays, ctypes.c_float(far), ctypes.c_float(ground), fp(o)); return o
    def vis(s, T, E):
        T = np.asarray(T, np.float32).reshape(-1, 3, 3); c = T.mean(1, keepdims=True); C = np.ascontiguousarray(np.concatenate([c, c * .2 + T * .8], 1), np.float32); E = np.ascontiguousarray(E, np.float32); o = np.empty(len(T), np.uint8); s.l.vis(fp(C), len(T), fp(E), len(E), o.ctypes.data_as(ctypes.POINTER(ctypes.c_ubyte))); return o > 0
b64 = lambda s, t: np.frombuffer(base64.b64decode(s), t); enc = lambda a: base64.b64encode(a.tobytes()).decode()
def dec(q):
    n = q['n']; lo, hi = np.array(q['lo']), np.array(q['hi']); return dict(P=lo + (hi - lo) * b64(q['p'], np.uint16).reshape(n, 3) / 65535, nm=b64(q['nm'], np.int8).reshape(n, 4).copy(), mt=b64(q['mt'], np.uint8).reshape(n, 4).copy(), F=b64(q['i'], np.uint32 if q['w32'] else np.uint16).reshape(-1, 3).astype(int))
def comp(d):
    F = d['F']; _, fst = np.unique(F.ravel(), return_index=True); od = F.ravel()[np.sort(fst)]; rm = np.full(len(d['P']), -1); rm[od] = np.arange(len(od)); r = {k: d[k][od] for k in d if k != 'F'}; r['F'] = rm[F]; return r
def pack(d):
    d = comp(d); P = d['P']; lo, hi = P.min(0), P.max(0); n = len(P); q = dict(n=n, t=len(d['F']), lo=lo.tolist(), hi=hi.tolist(), p=enc(np.round((P - lo) / (hi - lo + 1e-9) * 65535).astype(np.uint16)), nm=enc(d['nm'].astype(np.int8)), mt=enc(d['mt'].astype(np.uint8)), i=enc(d['F'].astype(np.uint16 if n < 65536 else np.uint32)), w32=int(n >= 65536))
    if 'uv' in d: q['uv'] = enc(np.round(np.clip(d['uv'], 0, 1) * 65535).astype(np.uint16))
    return q
def wear(P, F, N):
    """凸棱程度：小三角形上，邻点落在切平面下方越多越凸。用来把棱边磨亮"""
    k = np.round(P * 20000).astype(np.int64); _, ix, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); m = len(ix); W = P[ix]; NN = np.zeros((m, 3)); np.add.at(NN, inv, N); NN = M.unit_rows(NN); f = inv[F]; s = np.zeros(m); c = np.zeros(m); L = np.zeros(m)
    for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): e = W[f[:, j]] - W[f[:, i]]; l = np.linalg.norm(e, axis=1) + 1e-9; np.add.at(s, f[:, i], -(e * NN[f[:, i]]).sum(1) / l); np.add.at(c, f[:, i], 1); np.maximum.at(L, f[:, i], l)
    s /= np.maximum(c, 1); return (np.clip((s - .10) / .45, 0, 1) * np.clip(1.5 - L / .024, 0, 1))[inv]
def fill(q, most=12):
    """补上手套和袖子网格里的小洞（减面和可见性剔除留下的），大转角时才不会露出缝。大开口（袖口、背面）不动"""
    n = q['n']; P = b64(q['p'], np.uint16).reshape(n, 3); F = b64(q['i'], np.uint32 if q.get('w32') else np.uint16).reshape(-1, 3).astype(int); m = b64(q['mt'], np.uint8).reshape(n, 4)[:, 0]; _, inv = np.unique(P, axis=0, return_inverse=True); inv = inv.ravel(); add = []
    for k in np.unique(m):
        T = F[m[F[:, 0]] == k]; E = {}
        for t in T:
            for a, b in ((0, 1), (1, 2), (2, 0)):
                if inv[t[a]] != inv[t[b]]: E[(inv[t[a]], inv[t[b]])] = t[a]
        nx = {}
        for (a, b), v in E.items():
            if (b, a) not in E: nx.setdefault(a, []).append((b, v))
        while nx:
            s0 = next(iter(nx)); c = s0; L = []
            while c in nx:
                b, v = nx[c].pop(); L.append(v); nx = {i: j for i, j in nx.items() if j} if not nx[c] else nx; c = b
                if c == s0: break
            if c == s0 and 3 <= len(L) <= most: add += [(L[0], L[i + 1], L[i]) for i in range(1, len(L) - 1)]
    if add: F = np.concatenate([F, np.array(add)]); q['t'] = len(F); q['i'] = enc(F.astype(np.uint32 if q.get('w32') else np.uint16))
    return len(add)
def hand(names, h, hn):
    """手机档的手和袖子直接用电脑档的网格：原来的减面让袖子留下长条小洞，手套的三角形还跨过贴图接缝，近看是一道道黑线。每只手多约 3700 个三角形"""
    h = dict(h); m = b64(h['mt'], np.uint8).reshape(-1, 4).copy(); m[:, 0] = np.array([names.index(n) if n in names else 0 for n in hn])[m[:, 0]]; h['mt'] = enc(m); return h
def build(id, tag, R):
    era = YEAR[id]; fn = os.path.join(GEO, f'cp_{id}_{tag}.json'); J = json.load(open(fn if id != 'c26' else fn.replace('c26', 'ad21'))); M.Q = 1. if tag == 'hi' else .55; G = J['g']; mats = J['mats']; names = [m['n'] for m in mats]; E0 = np.array(J['eye'], float)
    def mid(n):
        if n not in names: names.append(n); mats.append(dict(MATS[n], n=n))
        elif n in MATS and n in ('headrest',): mats[names.index(n)].update(MATS[n])
        return names.index(n)
    tub = dec(G['tub']); c = tub['P'][tub['F']].mean(1); fm = np.array(names)[tub['mt'][tub['F'][:, 0], 0]]
    drop = (fm == 'headrest') | ((fm == 'ext_carbon') & (c[:, 2] > -2.06) & (c[:, 2] < -1.38) & (c[:, 1] > .33) & (abs(c[:, 0]) < .30)) | ((fm == 'campod') & (c[:, 2] < -1.9)); tub['F'] = tub['F'][~drop]; WB, FB = M.Bag(), M.Bag()
    if era == 2026: # 2026 年的座舱沿用 2021 年的车身和方向盘，换掉前翼、悬挂、车轮和漆面
        import car26; c = c[~drop]; tub['F'] = tub['F'][~((c[:, 2] < -2.30) & ((abs(c[:, 0]) > .27) | (c[:, 1] < .20)))]; car26.front_wing(WB, FB, 17 if tag == 'hi' else 9, ('ext_carbon', 'paint1', 'ext_carbon', 'paint1')); WB.L += WB.mirror().L; FB.L += FB.mirror().L; J['era'] = 2026; J['info']['tub']['flap'] = [car26.Z6['y'], car26.Z6['z']]
        for n, q in (('paint1', dict(c=[.008, .020, .062], r=.30, k=.9, kr=.07)), ('paint2', dict(r=.32, k=.9, kr=.08))): mats[names.index(n)].update(q)
    SB, h = parts.susp(era); MB = parts.mirrors(era); CB_, CC = parts.cabin(era); CL = CB_.mirror(); cab = M.Bag(); cab.L = CB_.L + CL.L + CC.L
    # 左侧标识不能镜像成反字：把贴图横坐标翻回来
    for q in CL.L:
        if q['uv'] is not None: u = q['uv'][:, 0]; q['uv'][:, 0] = u.min() + u.max() - u
    tris = lambda B, S=None: np.concatenate([(q['P'] if S is None else link.pose(q, S))[q['F']] for q in B.L]); mir = lambda T: T * V(-1, 1, 1)
    old = {g: dec(G[g]) for g in G if g not in ('flap', 'tub', 'susp', 'mirL', 'mirR', 'cabin')}; oT = lambda g: old[g]['P'][old[g]['F']]
    eyes = np.array([E0 + V(*d) for d in ((0, 0, 0), (0, .045, 0), (0, -.045, 0), (0, 0, .06), (0, .03, -.08), (.04, 0, 0), (-.04, 0, 0), (0, .05, .05), (0, -.05, -.05))])
    tT = tub['P'][tub['F']]; mT = np.concatenate([tris(MB), mir(tris(MB))]); cT = tris(cab); wh = oT('wheel')
    W = h['W']; tw = .33 if era == 2026 else .36 if era >= 2017 else .305; rt = W[1]
    def tyre(S=None):
        a = np.linspace(0, 2 * np.pi, 41)[:-1]; pr = [(.17, -.44), (.20, -.47), (.30, -.5), (.325, -.42), (.330, -.3), (.330, .3), (.325, .42), (.30, .5), (.17, .44)] if era != 2026 else [(.236, -.44), (.25, -.47), (.32, -.5), (.345, -.42), (.352, -.3), (.352, .3), (.345, .42), (.32, .5), (.236, .44)]; P = np.array([(W[0] + x * tw, W[1] + r * math.cos(t), W[2] + r * math.sin(t)) for t in a for r, x in pr]); return (P if S is None else P @ S[3][0].T + S[3][1])[np.array(M.grid(40, len(pr), True, False))]
    # ---- 可见性：悬挂按几种行程和转角都看一遍 ----
    keep = np.zeros(sum(len(q['F']) for q in SB.L), bool)
    for tr, st in ((0, 0), (.03, .22), (-.03, -.22), (0, .35), (0, -.35)):
        S = link.solve(h, tr, st); sT = tris(SB, S); keep |= R.scene(np.concatenate([sT, tyre(S), tT])).vis(sT, eyes)
    R.scene(np.concatenate([cT, tT, mT])); kc = R.vis(cT, eyes)
    wT = np.concatenate([tris(WB), tris(FB)]) if WB.L else np.zeros((0, 3, 3))
    if WB.L: vw = R.scene(np.concatenate([wT, tT, tyre(), mir(tyre())])).vis(wT, eyes); kw, kf = np.split(vw, [len(tris(WB))])
    m1 = tris(MB); km = R.scene(np.concatenate([m1, tT])).vis(m1, eyes) | R.vis(m1, eyes * V(-1, 1, 1))
    # ---- 遮蔽 ----
    full = np.concatenate([tris(SB), mir(tris(SB)), tyre(), mir(tyre()), tT, mT, cT, wh, wT] + [oT(g) for g in old if g in ('pillar',)]); R.scene(full)
    def gather(B, kp, bone=False, flip=False, uvs=False):
        """展开成每角一个顶点，再按位置、法线、材质合并"""
        P, N, mt_, uv, o = [], [], [], [], 0
        for q in B.L:
            n = len(q['F']); k = kp[o:o + n]; o += n
            if not k.any(): continue
            cn = M.corner_normals(q['P'], q['F'], q['ang'])[k].reshape(-1, 3); f = q['F'][k].ravel(); b = q['bone']; mt4 = np.zeros((len(f), 4)); mt4[:, 0] = mid(q['mat'])
            if bone:
                if isinstance(b, tuple): mt4[:, 1], mt4[:, 2], mt4[:, 3] = b[0], b[1], np.round(b[2][f] * 255)
                else: mt4[:, 1] = mt4[:, 2] = b
            else: mt4[:, 1] = 255
            P.append(q['P'][f]); N.append(cn); mt_.append(mt4); uv.append(np.zeros((len(f), 2)) if q['uv'] is None else q['uv'][f])
        P, N, mt_, uv = map(np.concatenate, (P, N, mt_, uv)); key = np.c_[np.round(P * 1e5), np.round(N * 32), mt_, np.round(uv * 4096)].astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); d = dict(P=P[ix], N=N[ix], mt=mt_[ix], uv=uv[ix], F=inv.reshape(-1, 3))
        return d
    def finish(d, bone=False, uvs=False):
        a = R.ao(d['P'], d['N']); a = np.clip(a * 1.12, 0, 1); f = d['F']; s = np.zeros(len(a)); c_ = np.zeros(len(a))
        for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): np.add.at(s, f[:, i], a[f[:, j]]); np.add.at(c_, f[:, i], 1)
        a = a * .6 + .4 * s / np.maximum(c_, 1)
        if not bone: d['mt'][:, 3] = np.round(wear(d['P'], f, d['N']) * 255)
        # 着色器里是 vAO = w*w，这里存开方
        d['nm'] = np.c_[np.round(d['N'] * 127), np.round(np.sqrt(np.clip(a, 0, 1)) * 127)]; r = {k: d[k] for k in ('P', 'nm', 'mt', 'F')}
        if uvs: r['uv'] = d['uv']
        return r
    s = finish(gather(SB, keep, True), True); L = {k: v.copy() for k, v in s.items()}; L['P'] = L['P'] * V(-1, 1, 1); L['nm'][:, 0] *= -1; L['F'] = L['F'][:, ::-1] + len(s['P'])
    # 左侧刚体编号 +6
    b_ = L['mt'][:, 1:3]; L['mt'][:, 1:3] = b_ + 6; G['susp'] = pack({k: np.concatenate([s[k], L[k]]) for k in s})
    mr = finish(gather(MB, km)); G['mirR'] = pack(mr); ml = {k: v.copy() for k, v in mr.items()}; ml['P'] *= V(-1, 1, 1); ml['nm'][:, 0] *= -1; ml['F'] = ml['F'][:, ::-1]; G['mirL'] = pack(ml); G['cabin'] = pack(finish(gather(cab, kc), uvs=True))
    # ---- 旧车身和方向盘：磨损，以及新零件压上去的暗部 ----
    if WB.L:
        q = finish(gather(WB, kw)); tub = {k: np.concatenate([tub[k], q[k] + (len(tub['P']) if k == 'F' else 0)]) for k in tub}; G['flap'] = pack(finish(gather(FB, kf)))
    tub = comp(tub); N = tub['nm'][:, :3] / 127.; tub['mt'][:, 3] = np.round(wear(tub['P'], tub['F'], N) * 255)
    if not J.get('p2'):
        new = np.concatenate([tris(SB), mir(tris(SB)), cT, mT]); near = np.zeros(len(tub['P']), bool); R.scene(new); a = R.ao(tub['P'], M.unit_rows(N), 256, .35, 1.); near = a < .995; tub['nm'][:, 3] = np.round(tub['nm'][:, 3] * np.sqrt(np.clip(a, .05, 1)))
    G['tub'] = pack(tub)
    for g in ('wheel', 'padL', 'padR'): d = dec(G[g]); d['mt'][:, 3] = np.round(wear(d['P'], d['F'], d['nm'][:, :3] / 127.) * 255); G[g]['mt'] = enc(d['mt'].astype(np.uint8))
    fill(G['hand'])
    if tag == 'lo': H = json.load(open(os.path.join(GEO, f'cp_{id}_hi.json'))); G['hand'] = hand(names, H['g']['hand'], [m['n'] for m in H['mats']])
    J['info']['tub']['susp'] = {k: (v.tolist() if hasattr(v, 'tolist') else v) for k, v in h.items()}; J['p2'] = 1
    json.dump(J, open(fn, 'w'), separators=(',', ':')); print(id, tag, {g: q['t'] for g, q in G.items()}, sum(q['t'] for q in G.values()), round(os.path.getsize(fn) / 1e6, 2), 'MB', flush=True)
def check():
    """悬挂间隙：各种行程和转角下，叉臂、拉杆到轮胎和轮辋的最小距离；杆长误差"""
    for era in (2008, 2016, 2020, 2021, 2026):
        M.Q = 1.; B, h = parts.susp(era); W = h['W']; tw = .33 if era == 2026 else .36 if era >= 2017 else .305; ra, rb = (.232, .224) if era == 2026 else (.165, .158); worst = {}
        for st in np.linspace(-.46, .46, 9):
            for tr in (-.045, 0, .035):
                S = link.solve(h, tr, st); Ri, ti = S[3][0].T, S[3][1]; ap = lambda m, p: m[0] @ p + m[1]; e = max(abs(np.linalg.norm(ap(S[1], h['LB']) - ap(S[3], h['LB']))), abs(np.linalg.norm(ap(S[2], h['UB']) - ap(S[3], h['UB']))), abs(np.linalg.norm(ap(S[5], h['TO']) - ap(S[3], h['TO'])))); worst['err'] = max(worst.get('err', 0), e)
                for q in B.L:
                    b = q['bone']
                    if isinstance(b, tuple) or b == 3 and st: continue
                    P = (link.pose(q, S) - ti) @ Ri.T.T if False else (link.pose(q, S) - ti) @ S[3][0]; r = np.hypot(P[:, 1] - W[1], P[:, 2] - W[2]); x = P[:, 0] - (W[0] - tw / 2)
                    # 轮胎内侧面近似：轮辋半径以外 x>0 就算碰到；以内到轮辋筒
                    d = np.where(r > ra, np.maximum(-x, r - W[1]), np.where(x > 0, rb - r, .03)); k = (('车身', '下叉臂', '上叉臂', '立柱', '推杆', '拉杆')[b], round(abs(st), 2)); worst[k] = min(worst.get(k, 9), d.min())
        print(era, '关节误差 %.2e' % worst.pop('err')); [print('  ', n, {a: round(float(v) * 1000, 1) for (m, a), v in sorted(worst.items()) if m == n}) for n in ('下叉臂', '上叉臂', '立柱', '推杆', '拉杆')]
if __name__ == '__main__':
    if '--check' in sys.argv: check()
    else:
        R = Ray()
        for id in ([a for a in sys.argv[1:] if a in YEAR] or YEAR):
            for t in ('hi', 'lo'): build(id, t, R)
