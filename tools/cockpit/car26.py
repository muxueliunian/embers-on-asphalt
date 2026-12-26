"""2026 年赛车外形。用法：python car26.py  -> game/geo/car_2026.json
在 car_2020.json 上改：头盔、Halo、车鼻、引擎盖、侧箱沿用；换掉前翼、尾翼、导流板和底板，轴距收到 3.40 米，车轮和悬挂按 2026 年的宽度内移。
只用 numpy 和 ray.c，不需要 Blender。前翼襟翼（材质 6）和尾翼上面两片（材质 7）是能动的，转动在 car.js 的顶点着色器里做。

资料（只看不用，图形自己建）：2026 年 F1 技术规则 C 部分（轴距上限 3400、半宽 950 毫米）；formula1.com 和 the-race.com 对三片式尾翼、
取消下层尾翼、前后翼直道/弯道两种状态的说明；autosport.com 对红牛 2026 赛车推杆前悬挂、三片前翼和单片竖直导流板的描述。"""
import os, json, base64, numpy as np, math, mesh as M
from mesh import V, unit
import build as BD
Z6 = dict(y=.150, z=-2.640); Z7 = dict(y=.905, z=2.300)      # 前后活动翼片的转轴（car.js 里用同样的数）

def air(ch, th, ca, n=14):
    t = np.linspace(0, 1, n); up = np.c_[t * ch, ca * np.sin(np.pi * t) + th * np.sin(np.pi * np.sqrt(t))]; t = t[::-1][1:-1]
    return np.r_[up, np.c_[t * ch, ca * np.sin(np.pi * t) - th * .35 * np.sin(np.pi * t)]]
def wing(B, xs, y, z, ch, ang, mat, ca=.02, th=.010, n=14, ends=True, **k):
    """沿 x 拉伸的带弯度翼片。y、z、ch、ang 都是 x 的函数，y z 是前缘；ang 为正时后缘抬高"""
    f = lambda q: q if callable(q) else (lambda x: q); y, z, ch, ang = map(f, (y, z, ch, ang)); R = []
    for x in xs:
        S = air(ch(x), th, -ca if ca else 0, n); c, s = math.cos(ang(x)), math.sin(ang(x)); R.append(np.c_[np.full(len(S), x), y(x) + S[:, 0] * s + S[:, 1] * c, z(x) + S[:, 0] * c - S[:, 1] * s])
    return M.rows(B, R, mat, ends, ang=60, **k)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
def side(B, loop, t, mat, x, bev=.0015):
    """竖直薄板，轮廓给 (z, y)"""
    L = np.array([(-a, b) for a, b in loop]); return M.plate(B, L, t, mat, V(x - t / 2, 0, 0), (1, 0, 0), bev=bev)
def round_(pts, n=4): return [tuple(p) for p in M.curve(np.array(pts), n, True)]

def front_wing(B, F, n=17, mats=('main', 'flap1', 'flap2', 'plate')):
    """B 收主翼和端板，F 收两片活动襟翼；全部建右半边，左边镜像"""
    m0, m1, m2, m3 = mats; X = lambda a, b: np.linspace(a, b, n)
    wing(B, X(0, .925), lambda x: .098 + .012 * sm(0, .3, .3 - x) - .012 * sm(.55, .9, x), lambda x: -2.930 + .115 * sm(.05, .92, x) ** 1.3, lambda x: .235 - .035 * sm(.5, .92, x), .09, m0, .018, .011)
    wing(F, X(.150, .915), lambda x: .138 + .004 * sm(.5, .9, x), lambda x: -2.712 + .092 * sm(.1, .92, x) ** 1.3, lambda x: .135 - .030 * sm(.45, .92, x), lambda x: .34 - .10 * sm(.5, .92, x), m1, .012, .008)
    wing(F, X(.165, .905), lambda x: .190 - .012 * sm(.5, .9, x), lambda x: -2.590 + .078 * sm(.1, .92, x) ** 1.3, lambda x: .115 - .030 * sm(.4, .92, x), lambda x: .60 - .20 * sm(.45, .92, x), m2, .010, .007)
    side(B, round_([(-2.835, .070), (-2.80, .150), (-2.66, .235), (-2.50, .285), (-2.435, .262), (-2.430, .120), (-2.46, .062), (-2.66, .055)], 5), .0065, m3, .9335)
    # 端板外脚的水平小翼
    M.plate(B, [(.012, -.20), (.012, .165), (-.006, .19), (-.012, -.16)], .005, m0, V(.937, .072, -2.63), (0, 1, 0), up=(0, 0, -1), bev=.001)
    side(B, round_([(-2.775, .108), (-2.70, .215), (-2.585, .255), (-2.56, .225), (-2.60, .110)], 4), .006, m3, .115)    # 车鼻到主翼的支片
ID = dict(main=2, flap1=6, flap2=6, plate=0, p1=0, p2=1, ck=2, blk=3, ti=4, r7=7)

def build():
    J = json.load(open(os.path.join(BD.GEO, 'car_2020.json'))); b = lambda k, t: np.frombuffer(base64.b64decode(J[k]), t); lo, hi = np.array(J['lo']), np.array(J['hi']); P = lo + (hi - lo) * b('pos', np.uint16).reshape(-1, 3) / 65535; N = b('nrm', np.int8).reshape(-1, 3) / 127.; I = b('id', np.uint8).copy(); A = b('ao', np.uint8) / 255.; F = b('idx', np.uint32).reshape(-1, 3).astype(int); n = len(P)
    # 按连通的零件拆开，逐件决定去留
    _, inv = np.unique(np.round(P * 4000).astype(int), axis=0, return_inverse=True); inv = inv.ravel(); par = list(range(inv.max() + 1))
    def root(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in F: a = root(inv[t[0]]); par[root(inv[t[1]])] = a; par[root(inv[t[2]])] = a
    r = np.array([root(i) for i in inv]); keep = np.ones(n, bool); front = np.zeros(n, bool); rear = np.zeros(n, bool)
    for k in np.unique(r):
        w = r == k; a, c = P[w].min(0), P[w].max(0); ax = np.abs(P[w][:, 0]); out = ax.max(); inn = ax.min()
        wingF = c[2] < -2.35 and not (out < .27 and c[1] > .5)
        wingR = (a[2] > 1.85 and c[1] > .78) or (a[2] > 1.85 and out > .49 and c[1] > .6)
        barge = c[2] < -.30 and a[2] > -.95 and inn > .33 and a[1] < .12 or c[2] < -.30 and a[2] > -.80 and inn > .55 and c[1] < .74 and c[1] - a[1] > .15 or (inn > .45 and a[2] > -.86 and c[2] < -.70 and c[1] < .72)
        floor = c[1] < .095 and c[2] - a[2] > .5; fin = I[w][0] == 1 and out < .02 and a[2] > .5
        if wingF or wingR or barge or floor or fin: keep[w] = False; continue
        if a[2] > -2.10 and c[2] < -1.36 and out > .15: front |= w
        if a[2] > 1.2 and c[2] < 2.0 and out > .5: rear |= w
    ax = np.abs(P[:, 0]); sx = np.sign(P[:, 0]); T = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b_ - a), 0, 1)); Q = P.copy(); k = T(.12, .58, ax); Q[front, 0] -= (sx * k * .0125)[front]; Q[front, 1] += (k * .0175)[front]; Q[rear, 0] -= (sx * k * .035)[rear]; Q[rear, 1] += (k * .020)[rear]; Q[:, 2] += .06 * T(.40, 1.55, P[:, 2])
    fk = keep[F[:, 0]]; F = F[fk]; use = np.unique(F); rm = np.full(n, -1); rm[use] = np.arange(len(use)); F = rm[F]; P, N, I, A = Q[use], N[use], I[use], A[use]
    # ---- 新零件，右半边 ----
    H = M.Bag(); M.Q = 1.; front_wing(H, H)
    C = M.Bag()     # 不镜像的件
    xs = np.linspace(-.488, .488, 25); wing(C, xs, lambda x: .775 - .020 * sm(.30, .488, abs(x)), 1.985, .185, .10, 'ck', .020, .013); wing(C, xs, .822, 2.130, .150, .42, 'r7', .014, .010); wing(C, xs, .893, 2.243, .125, .66, 'r7', .010, .008)
    side(H, round_([(1.955, .700), (1.965, .905), (2.05, .968), (2.36, .972), (2.385, .930), (2.375, .700), (2.33, .560), (2.29, .36), (2.13, .36), (2.10, .56)], 4), .012, 'p1', .494, .004)
    side(C, round_([(1.93, .43), (2.03, .775), (2.12, .775), (2.12, .43)], 3), .018, 'ck', 0., .004); side(C, [(.75, .88), (1.05, .872), (1.86, .775), (1.90, .50), (1.45, .58), (.8, .8)], .009, 'p2', 0., .003)      # 尾翼中柱、短尾鳍
    # 底板：2026 年取消文丘里长通道，回到平底；前缘两片导流板把气流往里收
    fl = [(0, -.92), (.30, -.92), (.42, -.70), (.585, -.36), (.655, -.05), (.655, .95), (.60, 1.22), (.47, 1.38), (.45, 1.80), (0, 1.80)]
    M.plate(C, [(x, -z) for x, z in fl] + [(-x, -z) for x, z in fl[::-1]], .012, 'ck', V(0, .074, 0), (0, 1, 0), up=(0, 0, -1), bev=.003)
    side(H, round_([(-.36, .085), (-.40, .20), (-.335, .235), (.20, .175), (.32, .100), (.30, .085)], 4), .007, 'ck', .640)
    side(H, round_([(-.80, .090), (-.86, .30), (-.80, .455), (-.66, .470), (-.585, .32), (-.60, .090)], 5), .008, 'ck', .505, .002)           # 侧箱前面的竖直导流板
    M.foil(H, [V(.33, .425, -.72), V(.505, .435, -.72)], .06, .009, 'ck', 14, 5); side(H, round_([(-.62, .088), (-.66, .235), (-.60, .275), (-.42, .235), (-.40, .088)], 4), .006, 'ck', .575)
    ps, ns, ids, fs = [], [], [], []; o = 0
    for q in C.L + H.L + H.mirror().L:
        cn = M.corner_normals(q['P'], q['F'], q['ang']).reshape(-1, 3); c = q['P'][q['F'].ravel()]; key = np.c_[np.round(c * 1e5), np.round(cn * 24)].astype(np.int64); _, ix, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); ps.append(c[ix]); ns.append(cn[ix]); ids.append(np.full(len(ix), ID[q['mat']])); fs.append(iv.ravel().reshape(-1, 3) + o); o += len(ix)
    p2, n2, i2, f2 = map(np.concatenate, (ps, ns, ids, fs)); R = BD.Ray(); allT = np.concatenate([P[F], p2[f2]]); R.scene(allT); a2 = np.clip(R.ao(p2, n2, 256, 1.0, .35) * 1.1, 0, 1); a1 = R.scene(p2[f2]).ao(P, N, 128, .5, 1.); A = A * np.clip(a1, .3, 1)
    P = np.r_[P, p2]; N = np.r_[N, n2]; I = np.r_[I, i2]; A = np.r_[A, a2]; F = np.r_[F, f2 + len(use)]
    lo, hi = P.min(0), P.max(0); e = lambda a: base64.b64encode(a.tobytes()).decode(); q = dict(n=len(P), t=len(F), lo=lo.tolist(), hi=hi.tolist(), pos=e(np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=e(np.round(N * 127).astype(np.int8)), id=e(I.astype(np.uint8)), ao=e(np.round(A * 255).astype(np.uint8)), idx=e(F.astype(np.uint32)))
    fn = os.path.join(BD.GEO, 'car_2026.json'); json.dump(q, open(fn, 'w'), separators=(',', ':')); print('car_2026', q['n'], q['t'], lo.round(3), hi.round(3), round(os.path.getsize(fn) / 1e6, 2), 'MB')
if __name__ == '__main__': build()
