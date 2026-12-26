"""座舱小零件的几何工具，只用 numpy。坐标与游戏一致：x 右，y 上，z 向后，单位米。"""
import numpy as np, math
V = lambda *a: np.array(a, float)
unit = lambda v: v / (np.linalg.norm(v) + 1e-12)
Q = 1.0  # 细分倍率：电脑档 1，手机档约 .55
def seg(n, lo=4): return max(lo, int(round(n * Q)))

def curve(pts, n, closed=False):
    """Catmull-Rom 加密，每段 n 份"""
    P = np.asarray(pts, float); N = len(P); o = []
    for i in range(N if closed else N - 1):
        a, b, c, d = [P[(i + k) % N] if closed else P[min(max(i + k, 0), N - 1)] for k in (-1, 0, 1, 2)]
        for j in range(n):
            t = j / n; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: o.append(P[-1])
    return np.array(o)
def ell(a, b, n, e=2.):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False); c, s = np.cos(t), np.sin(t)
    return np.stack([a * np.sign(c) * abs(c) ** (2 / e), b * np.sign(s) * abs(s) ** (2 / e)], 1)
def rrect(w, h, r, n):
    o = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1): t = math.radians(a + 90 * i / n); o.append((sx * (w / 2 - r) + r * math.cos(t), sy * (h / 2 - r) + r * math.sin(t)))
    return np.array(o)
def naca(n):
    """对称翼型，弦向 0..1（0 是前缘）；返回 (弦向, 厚度)"""
    u = np.linspace(0, 2 * np.pi, n, endpoint=False); x = .5 * (1 - np.cos(u))
    return x, np.sign(np.sin(u)) * (.2969 * np.sqrt(x) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1036 * x ** 4) * 5

class Bag:
    """收集零件。mat 材质名，bone 刚体编号；bone 可以是 (a, b, 权重数组) 表示两刚体间的软管"""
    def __init__(s): s.L = []
    def add(s, P, F, mat, ang=40, bone=0, uv=None, close=True, out=None):
        P = np.asarray(P, float); F = np.asarray(F, int)
        P, F, uv = weld(P, F, uv)
        if close:
            a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; g = P.mean(0)
            if np.einsum('ij,ij->i', a - g, np.cross(b - g, c - g)).sum() < 0: F = F[:, ::-1]
        elif out is not None:
            n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            if (n @ np.asarray(out, float)).sum() < 0: F = F[:, ::-1]
        s.L.append(dict(P=P, F=F, mat=mat, ang=ang, bone=bone, uv=uv)); return s.L[-1]
    def mirror(s):
        """右侧零件镜像到左侧"""
        o = Bag()
        for q in s.L: o.L.append(dict(q, P=q['P'] * V(-1, 1, 1), F=q['F'][:, ::-1], uv=None if q['uv'] is None else q['uv'].copy()))
        return o
def weld(P, F, uv=None):
    if uv is not None: k = np.c_[np.round(P * 1e6), np.round(np.asarray(uv) * 1e5)]
    else: k = np.round(P * 1e6)
    _, ix, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); F = inv[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return P[ix], F, (None if uv is None else np.asarray(uv)[ix])
def grid(m, n, wrap_m=False, wrap_n=False):
    """m 行 n 列点阵的三角形"""
    f = []
    for i in range(m if wrap_m else m - 1):
        for k in range(n if wrap_n else n - 1):
            a, b, c, d = i * n + k, i * n + (k + 1) % n, ((i + 1) % m) * n + (k + 1) % n, ((i + 1) % m) * n + k; f += [(a, b, c), (a, c, d)]
    return f
def fan(idx): return [(idx[0], idx[i], idx[i + 1]) for i in range(1, len(idx) - 1)]

def rows(B, R, mat, caps=True, **k):
    """R: m 圈、每圈 n 点的截面，缝成管"""
    R = np.asarray(R, float); m, n = R.shape[:2]; f = grid(m, n, False, True)
    if caps: f += fan(list(range(n))[::-1]) + fan([(m - 1) * n + q for q in range(n)])
    return B.add(R.reshape(-1, 3), f, mat, **k)
def frames(P, up):
    t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; b = np.asarray(up, float) - t * (t @ np.asarray(up, float))[:, None]
    b /= np.linalg.norm(b, axis=1, keepdims=True) + 1e-12; return t, np.cross(b, t), b
def sweep(B, P, sec, mat, up=(0, 1, 0), caps=True, **k):
    """sec(t) -> 截面点 (法向, 副法向)"""
    P = np.asarray(P, float); _, nn, b = frames(P, up); R = []
    for i in range(len(P)): s = np.asarray(sec(i / (len(P) - 1))); R.append(P[i] + nn[i] * s[:, :1] + b[i] * s[:, 1:2])
    return rows(B, R, mat, caps, **k)
def tube(B, pts, r, mat, n=12, m=24, **k):
    P = curve(pts, max(2, seg(m) // max(1, len(pts) - 1))) if len(pts) > 2 else np.linspace(pts[0], pts[1], 3); f = r if callable(r) else (lambda t: r); n = seg(n, 5)
    return sweep(B, P, lambda t: ell(f(t), f(t), n), mat, **dict(dict(up=(.13, .97, .21), ang=180), **k))
def basis(axis, up=(0, 1, 0)):
    """局部 z 对齐 axis 的 3x3（列向量）"""
    z = unit(np.asarray(axis, float)); x = np.cross(np.asarray(up, float), z)
    if np.linalg.norm(x) < 1e-4: x = np.cross(V(0, 0, 1), z)
    x = unit(x); return np.stack([x, np.cross(z, x), z], 1)
def put(P, o, axis=(0, 0, 1), up=(0, 1, 0)): return np.asarray(P, float) @ basis(axis, up).T + np.asarray(o, float)
def lathe(B, prof, mat, o, axis, n=24, mod=None, scale=(1, 1), **k):
    """绕 axis 旋转体，prof: [(半径, 高)]"""
    n = seg(n, 6); v = []
    for i in range(n):
        a = 2 * np.pi * i / n
        for r, z in prof: q = mod(i, r, z) if mod else r; v.append((q * math.cos(a) * scale[0], q * math.sin(a) * scale[1], z))
    f = grid(n, len(prof), True, False); m = len(prof)
    if prof[0][0] > 1e-6: f += fan([i * m for i in range(n)])
    if prof[-1][0] > 1e-6: f += fan([i * m + m - 1 for i in range(n)][::-1])
    return B.add(put(v, o, axis), f, mat, **dict(dict(ang=35), **k))
def screw(B, o, axis, r=.0045, mat='ti2', sunk=False, **k):
    """内六花螺钉。M5 沉头直径约 9 毫米，圆柱头约 8.5 毫米"""
    h = .0006 if sunk else r * .75; s = r * .46
    prof = [(r, 0), (r, h * .7), (r * .90, h), (s, h), (s * .92, h - r * .55 if not sunk else -.0006), (0, h - r * .55 if not sunk else -.0006)]
    # 内孔六瓣：取分段为 12 的倍数，内圈半径交替
    n = 12 if Q < .8 else 24; g = [lambda i, q, z: q * (1 - .22 * ((i * 12 // n) % 2)) if q < r * .5 else q][0]; v = []
    for i in range(n):
        a = 2 * np.pi * i / n
        for q, z in prof: q = g(i, q, z); v.append((q * math.cos(a), q * math.sin(a), z))
    return B.add(put(v, o, axis), grid(n, len(prof), True, False), mat, ang=30, close=False, out=axis, **k)
def foil(B, pts, chord, thick, mat, n=24, m=20, ends=(1., 1.), cdir=(0, 0, 1), twist=0., le=.36, caps=True, **k):
    """翼型杆：弦向沿 cdir 的水平方向（前缘朝 -z）；ends 两端厚度倍数"""
    P = curve(pts, max(2, seg(m) // (len(pts) - 1))) if len(pts) > 2 else np.linspace(pts[0], pts[1], seg(m, 6)); M = len(P); t, _, _ = frames(P, (.01, 1, .02)); x, y = naca(seg(n, 10)); R = []
    ch = chord if callable(chord) else (lambda q: chord); th = thick if callable(thick) else (lambda q: thick)
    for i in range(M):
        q = i / (M - 1); z = V(*cdir) + V(0, twist, 0); z = unit(z - t[i] * (z @ t[i])); w = np.cross(t[i], z); e = (1 + (ends[0] - 1) * math.exp(-q * 9)) * (1 + (ends[1] - 1) * math.exp(-(1 - q) * 9))
        R.append(P[i] + np.outer((x - le) * ch(q) * (1 + .30 * (e - 1)), z) + np.outer(y * th(q) * .5 * e, w))
    return rows(B, R, mat, caps, **dict(dict(ang=60), **k))
def plate(B, loop, t, mat, o, axis, up=(0, 1, 0), bev=.0006, hole=None, **k):
    """薄板：2D 轮廓沿 axis 挤出厚 t，带小倒角；hole 是同点数的内轮廓"""
    L = np.asarray(loop, float); n = len(L); c = L.mean(0)
    ins = lambda A, d: A - unit_rows(A - A.mean(0)) * d
    if hole is None:
        lv = [(ins(L, bev), 0), (L, bev), (L, t - bev), (ins(L, bev), t)]; v = np.concatenate([np.c_[q, np.full(n, z)] for q, z in lv]); f = grid(4, n, False, True); m = len(v); v = np.r_[v, [[c[0], c[1], 0], [c[0], c[1], t]]]
        f += [(m, (i + 1) % n, i) for i in range(n)] + [(m + 1, 3 * n + i, 3 * n + (i + 1) % n) for i in range(n)]
    else:
        H = np.asarray(hole, float); lv = [(ins(L, bev), 0), (L, bev), (L, t - bev), (ins(L, bev), t), (ins(H, -bev), t), (H, t - bev), (H, bev), (ins(H, -bev), 0)]; v = np.concatenate([np.c_[q, np.full(n, z)] for q, z in lv]); f = grid(8, n, True, True)
    return B.add(put(v, o, axis, up), f, mat, **dict(dict(ang=32), **k))
def unit_rows(A): return A / (np.linalg.norm(A, axis=1, keepdims=True) + 1e-12)
def loft(B, secs, mat, n=36, sub=4, axis='z', caps=True, **k):
    """secs: [位置, cy, cx, 半高, 半宽, 指数]，沿 z（或 y）放样"""
    S = curve(secs, max(1, seg(sub, 2))); n = seg(n, 10); R = []
    for p, cy, cx, hh, hw, e in S:
        q = ell(hw, hh, n, e); R.append(np.c_[cx + q[:, 0], cy + q[:, 1], np.full(n, p)] if axis == 'z' else np.c_[cx + q[:, 0], np.full(n, p), cy + q[:, 1]])
    return rows(B, R, mat, caps, **dict(dict(ang=60), **k))

def corner_normals(P, F, ang):
    """按折角阈值分组的平滑法线，返回 (m,3,3)"""
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1, keepdims=True); u = fn / (ar + 1e-20); m = len(F)
    cv = F.ravel(); cf = np.repeat(np.arange(m), 3); od = np.argsort(cv, kind='stable'); sv, sf = cv[od], cf[od]; st = np.searchsorted(sv, np.arange(len(P))); en = np.searchsorted(sv, np.arange(len(P)), side='right'); ln = (en - st)[cv]
    ci = np.repeat(np.arange(3 * m), ln); ofs = np.arange(ln.sum()) - np.repeat(np.cumsum(ln) - ln, ln); g = sf[np.repeat(st[cv], ln) + ofs]; ok = np.einsum('ij,ij->i', u[cf[ci]], u[g]) > math.cos(math.radians(ang)) if ang < 179 else np.ones(len(g), bool)
    N = np.zeros((3 * m, 3)); np.add.at(N, ci[ok], fn[g[ok]] * 1.); l = np.linalg.norm(N, axis=1, keepdims=True); N = np.where(l > 1e-16, N / (l + 1e-20), u[cf]); return N.reshape(m, 3, 3)
