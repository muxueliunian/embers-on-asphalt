"""前悬挂、后视镜、座舱内饰的零件。全部按右侧（x>0）建，左侧镜像。

资料（只看不用，图形全部自己建）：
- 2016 红牛：下叉臂是 Y 形，两腿在外段并成一片，车身端才分开（f1i.com 对 RB12 的技术文章）。推杆式。
- 2020/21 红牛：推杆接在立柱上；下叉臂多连杆，前腿装得很高并穿过隔板，后腿更低（motorsport.com 对 RB16 的技术文章，RB16B 沿用底盘）。
- 2018 起的奔驰：碳纤维上下叉臂，推杆约 45 度（autosport.com 对 W09 的技术文章）。
- 2026 红牛：前悬挂仍是推杆式；轴距和轮距按 2026 年规则收窄，轮胎换成 18 英寸（autosport.com 对 2026 赛车的技术文章）。硬点由 2021 年的平移得到。
- 2008 迈凯伦：前推杆，常规 V 形叉臂，高车鼻，下叉臂装在车鼻底面。
转向拉杆的前后位置没有查到可靠资料，按常见布置放。"""
import numpy as np, math, mesh as M
from mesh import V, unit, Bag, foil, tube, lathe, screw, loft, plate, sweep, curve, ell, rrect, put, seg
FZ = -1.72
NOSE = {2008: [[-.66,.535,.250,.132,3.2],[-.80,.538,.236,.128,3.2],[-1.05,.535,.208,.118,3.0],[-1.45,.525,.172,.104,2.8],[-1.85,.500,.140,.090,2.6],[-2.25,.455,.108,.070,2.4],[-2.6,.405,.075,.046,2.2],[-2.80,.385,.045,.026,2.0]],
        2016: [[-.66,.530,.252,.134,3.4],[-.80,.528,.236,.130,3.4],[-1.05,.515,.210,.120,3.2],[-1.50,.485,.176,.108,3.0],[-1.90,.430,.142,.092,2.8],[-2.20,.360,.112,.072,2.6],[-2.45,.285,.085,.052,2.4],[-2.72,.235,.052,.034,2.2]],
        2020: [[-.66,.525,.256,.138,3.4],[-.80,.522,.240,.134,3.4],[-1.05,.510,.214,.124,3.3],[-1.50,.485,.178,.112,3.1],[-1.90,.440,.145,.096,2.9],[-2.25,.370,.112,.074,2.6],[-2.55,.295,.082,.052,2.4],[-2.78,.245,.052,.034,2.2]]}
class Nose:
    """车鼻外形（与 tools/blender/tub.py 的截面相同），用来把接头落在真实表面上"""
    def __init__(s, era): s.S = curve(NOSE[min(era, 2020)], 24)
    def at(s, z): i = np.interp(-z, -s.S[:, 0], np.arange(len(s.S))); a = int(min(i, len(s.S) - 2)); t = i - a; return (s.S[a] * (1 - t) + s.S[a + 1] * t)[1:]
    def side(s, y, z): cy, hw, hh, e = s.at(z); return hw * max(0, 1 - min(1, abs((y - cy) / hh)) ** e) ** (1 / e)
    def top(s, x, z): cy, hw, hh, e = s.at(z); return cy + hh * max(0, 1 - min(1, abs(x / hw)) ** e) ** (1 / e)
    def normal(s, p):
        """表面法线：截面内的梯度，沿 z 用差分"""
        cy, hw, hh, e = s.at(p[2]); f = lambda q: (lambda c: abs(q[0] / c[1]) ** c[3] + abs((q[1] - c[0]) / c[2]) ** c[3])(s.at(q[2])); g = np.array([(f(p + d) - f(p - d)) for d in np.eye(3) * .002]); return unit(g)
    def pierce(s, a, b):
        """从外端 b 走向内端 a，进入车鼻的那一点"""
        f = lambda q: (lambda c: abs(q[0] / c[1]) ** c[3] + abs((q[1] - c[0]) / c[2]) ** c[3])(s.at(q[2])) - 1; lo, hi = 0., 1.
        for _ in range(40):
            m = (lo + hi) / 2
            if f(b + (a - b) * m) > 0: lo = m
            else: hi = m
        return b + (a - b) * lo

def hard(era):
    """硬点（右侧）。UF UR LF LR 叉臂内端，UB LB 球头，PO/PH 推杆外端与入孔，TO/TI 转向拉杆外端与内端，W 轮心"""
    if era >= 2017:
        h = dict(W=V(.8125, .335, FZ), UB=V(.597, .545, FZ + .014), LB=V(.655, .205, FZ - .010), UF=V(.030, .476, FZ - .235), UR=V(.060, .556, FZ + .290), PO=V(.640, .262, FZ + .026), PH=V(.128, .528, FZ + .050), TO=V(.604, .446, FZ - .094), TI=V(.060, .452, FZ - .128))
        h.update(LF=V(.040, .428, FZ - .262), LR=V(.060, .392, FZ + .300)) if era == 2021 else h.update(LF=V(.040, .388, FZ - .245), LR=V(.060, .400, FZ + .285)); h['up'] = 1
        if era == 2026: h = dict({k: q + V(-.0275, .0175, 0) if k in ('W', 'UB', 'LB', 'PO', 'TO') else q + V(0, .004, 0) for k, q in h.items() if k != 'up'}, LF=V(.040, .432, FZ - .262), LR=V(.060, .396, FZ + .300), up=1)
    elif era == 2016: h = dict(W=V(.745, .330, FZ), UB=V(.603, .460, FZ + .012), LB=V(.625, .205, FZ - .008), UF=V(.040, .478, FZ - .240), UR=V(.060, .522, FZ + .270), LF=V(.040, .366, FZ - .262), LR=V(.060, .392, FZ + .275), PO=V(.588, .226, FZ + .012), PH=V(.120, .530, FZ + .040), TO=V(.590, .422, FZ + .104), TI=V(.060, .470, FZ + .145), up=0)
    else: h = dict(W=V(.745, .330, FZ), UB=V(.603, .460, FZ + .012), LB=V(.625, .205, FZ - .008), UF=V(.040, .528, FZ - .240), UR=V(.060, .552, FZ + .270), LF=V(.040, .424, FZ - .255), LR=V(.060, .440, FZ + .270), PO=V(.588, .228, FZ + .012), PH=V(.116, .572, FZ + .040), TO=V(.590, .408, FZ - .110), TI=V(.060, .470, FZ - .140), up=0)
    return h
B0, BL, BU, BK, BP, BT = range(6)  # 刚体：车身、下叉臂、上叉臂、立柱、推杆、转向拉杆

def susp(era):
    B = Bag(); N = Nose(era); h = hard(era); W, UB, LB = h['W'], h['UB'], h['LB']; wide = era >= 2017; CF, TI, AL = 'susp_carbon', 'ti2', 'alu2'
    ww = .33 if era == 2026 else .36 if wide else .305; xi = W[0] - ww / 2          # 胎侧内面
    def boot(a, b, ch, th):
        """杆进入车身的地方：碳纤维整流座 + 橡胶密封，固定在车身上"""
        p = N.pierce(np.asarray(a), np.asarray(b)); d = unit(np.asarray(b) - a); n = N.normal(p); zc = unit(V(0, 0, 1) - d * d[2]); w = np.cross(d, zc); x, y = M.naca(seg(26, 12)); R = []
        for t, k, e in ((-.030, 1.75, 1.42), (.002, 1.62, 1.36), (.012, 1.34, 1.24), (.020, 1.20, 1.18), (.022, 1.10, 1.10), (.016, 1.06, 1.05)):
            R.append(p + d * t + np.outer((x - .38) * ch * (1 + (e - 1) * .7), zc) + np.outer(y * th * .5 * k * 1.25, w))
        M.rows(B, R, 'boot', True, ang=70, bone=B0); return p
    def leg(a, b, ch, th, bone, tip=.030, cut=0.):
        """碳纤维翼型杆 + 外端的钛合金接头。a 内端在车身里，b 外端球头中心"""
        a, b = np.asarray(a), np.asarray(b); d = unit(b - a); boot(a, b, ch, th); p = N.pierce(a, b); s = p - d * .035
        foil(B, [s, b - d * tip], lambda t: ch * (1 - .16 * t), lambda t: th * (1 - .10 * t), CF, 26, 14, (1.0, .92), bone=bone)
        if tip: ferrule(a, b, tip, ch, th, bone)
    def ferrule(a, b, tip, ch, th, bone):
        d = unit(b - a); z = unit(V(0, 0, 1) - d * d[2]); w = np.cross(d, z); R = []; n = seg(20, 10)
        for t, e, f, k in ((tip + .014, .36 * ch, .46 * th, 2.4), (tip + .001, .37 * ch, .49 * th, 2.4), (tip - .003, .34 * ch, .47 * th, 2.4), (tip * .62, .0105, .0088, 2.6), (.011, .0092, .0082, 2.2), (.007, .0060, .0060, 2.)):
            q = ell(e, f, n, k); R.append(b - d * t + np.outer(q[:, 0], z) + np.outer(q[:, 1], w))
        M.rows(B, R, TI, True, ang=50, bone=bone)
    def ball(c, axis, r=.0105, bone=BK, L=.036):
        """球头关节：轴承环、球、贯穿螺栓和垫圈"""
        ax = unit(np.asarray(axis, float)); c = np.asarray(c)
        lathe(B, [(r * .62, -.0085), (r * 1.18, -.0085), (r * 1.30, -.006), (r * 1.30, .006), (r * 1.18, .0085), (r * .62, .0085)], TI, c, ax, 26, bone=bone)
        lathe(B, [(0, -L / 2), (.0048, -L / 2), (.0054, -L / 2 + .001), (.0054, -L / 2 + .0050), (.0076, -L / 2 + .0052), (.0076, -L / 2 + .0066), (.0036, -L / 2 + .0068), (.0036, L / 2 - .0068), (.0076, L / 2 - .0066), (.0076, L / 2 - .0052), (.0050, L / 2 - .0050), (.0050, L / 2 - .001), (.0040, L / 2), (0, L / 2)], 'steel', c, ax, 6 if M.Q < .8 else 12, bone=BK)
    def clevis(c, axis, back, bone=BK, r=.0125):
        """立柱上的叉形耳片，两片夹住球头"""
        ax = unit(np.asarray(axis, float)); bk = np.asarray(back, float); bk = bk - ax * (bk @ ax); L = np.linalg.norm(bk); d = bk / L
        lp = [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, seg(12, 6))]; lp = [(-q[0], q[1]) for q in lp][::-1] + [(L, r * 1.35), (L, -r * 1.35)]
        for s in (-1, 1):
            o = np.asarray(c) + ax * (s * .0118 - .0022); X = np.stack([d, np.cross(ax, d), ax], 1); f = plate(B, lp, .0044, AL, (0, 0, 0), (0, 0, 1), bev=.0007, bone=bone); f['P'] = f['P'] @ X.T + o
    # ---- 叉臂 ----
    ch = (.052, .0145) if wide else (.048, .0140)
    leg(h['UF'], UB, ch[0], ch[1], BU, .030); leg(h['UR'], UB + V(0, 0, .006), ch[0] * .92, ch[1] * .96, BU, .030)
    if era == 2016:   # Y 形下叉臂：外段合成一片宽翼，内段分两腿
        J = LB + (V(*(h['LF'] + h['LR']) / 2) - LB) * .36
        for a, s in ((h['LF'], -1), (h['LR'], 1)):
            a = np.asarray(a); boot(a, J + V(0, 0, s * .018), .056, .0145); p = N.pierce(a, J); foil(B, [p - unit(J - a) * .035, p + (J - p) * .55, J + V(.012, -.0015, s * .016), J + V(.060, -.0085, s * .009)], lambda t: .056 + .008 * t, .0145, CF, 26, 18, (1., .9), bone=BL)
        foil(B, [J + V(-.020, .0025, 0), J + V(.050, -.0070, 0), LB - unit(LB - J) * .034], lambda t: .092 - .030 * t * t, lambda t: .0158, CF, 28, 14, (.55, .95), bone=BL); ferrule(J, LB, .034, .070, .0150, BL)
    else:
        leg(h['LF'], LB, .056 if wide else .052, .0150, BL, .032); leg(h['LR'], LB + V(0, 0, .006), .052 if wide else .050, .0145, BL, .032)
    ball(UB, (.10, 1, .05)); ball(LB, (.06, 1, .03))
    # ---- 推杆 ----
    PO, PH = h['PO'], h['PH']; d = unit(PH - PO); a = PH + d * .030; n = N.normal(N.pierce(a, PO)); p = N.pierce(a, PO)
    foil(B, [a, PO + d * .055], .040, .0195, CF, 24, 12, (1, .95), bone=BP)
    lathe(B, [(.0088, .058), (.0100, .054), (.0100, .047), (.0082, .045), (.0082, .034), (.0105, .032), (.0105, .024), (.0085, .021), (.0085, .010), (0, .008)][::-1], TI, PO, d, 18, bone=BP, mod=lambda i, r, z: r * (1 - .06 * (i % 3 == 0)) if .023 < z < .033 else r)
    ball(PO, (0, .25, 1), .0100, BK if wide else BL, .034)
    R = [];  # 推杆入孔的翻边
    for t, k in ((-.022, 1.9), (.002, 1.75), (.007, 1.50), (.005, 1.28), (-.020, 1.20)):
        x, y = M.naca(seg(24, 12)); zc = unit(V(0, 0, 1) - d * d[2]); w = np.cross(d, zc); R.append(p - n * 0 - d * -t * -1 + np.outer((x - .38) * .040 * (.62 + .38 * k), zc) + np.outer(y * .0195 * .5 * k * 1.35, w))
    M.rows(B, R, 'boot', False, ang=70, bone=B0, close=False, out=None)
    # ---- 转向拉杆 ----
    leg(h['TI'], h['TO'], .036, .0128, BT, .034); ball(h['TO'], (0, 1, .05), .0092)
    # ---- 立柱、刹车导风 ----
    hx = W[0] - .118 if wide else W[0] - .108; cy = W[1]           # 立柱中心面
    ytop = cy + .108; loft(B, [[FZ - .062, cy - .01, hx, .060, .012, 2.6], [FZ - .040, cy, hx, .100, .017, 3.], [FZ, cy, hx, .122, .020, 3.4], [FZ + .040, cy, hx, .100, .017, 3.], [FZ + .062, cy - .01, hx, .060, .012, 2.6]], 'upright', 32, 3, bone=BK)
    if h['up']:     # 立柱外伸臂：越过轮辋上沿把上球头托高
        loft(B, [[cy + .070, FZ + .004, hx + .002, .030, .016, 2.6], [cy + .118, FZ + .006, hx - .030, .025, .013, 2.6], [cy + .150, FZ + .008, UB[0] + .024, .021, .0105, 2.6], [cy + .188, FZ + .012, UB[0] + .017, .018, .0125, 2.8], [cy + .214, FZ + .014, UB[0] + .013, .0145, .0115, 3.]], 'duct_carbon', 28, 4, axis='y', bone=BK)
        clevis(UB, (.10, 1, .05), V(.026, -.004, 0), BK)
    else: clevis(UB, (.10, 1, .05), V(hx - UB[0], -.010, 0), BK)
    clevis(LB, (.06, 1, .03), V(max(.020, hx - LB[0]), .012, 0), BK)
    clevis(h['TO'], (0, 1, .05), V(hx - h['TO'][0], -.012, (FZ + math.copysign(.045, h['TO'][2] - FZ)) - h['TO'][2]), BK, .0105)
    if wide: clevis(PO, (0, .25, 1), V(hx - PO[0], .010, 0), BK, .011)
    # 导风筒：伸进轮辋的碳纤维鼓，内侧盖板带散热开口
    rd = .1980 if era == 2026 else .1500; xf = xi + (.018 if wide else .014); face = xf - .001; ax = (-1, 0, 0); o = V(xf, cy, FZ)
    lathe(B, [(rd - .004, -.110), (rd, -.108), (rd, -.004), (rd - .003, 0), (rd - .012, .0012), (rd - .014, -.002)], 'duct_carbon', o, ax, 64, bone=BK, close=False, out=None)
    def sector(r0, r1, a0, a1, z, mat, t=.0022):
        n = seg(18, 8); A = np.linspace(a0, a1, n); lp = [(r1 * math.cos(q), r1 * math.sin(q)) for q in A] + [(r0 * math.cos(q), r0 * math.sin(q)) for q in A[::-1]]; L = np.array(lp); v = np.concatenate([np.c_[L, np.full(2 * n, z)], np.c_[L, np.full(2 * n, z + t)]]); m = 2 * n; f = M.grid(2, m, False, True)
        for i in range(n - 1): f += [(m + i, m + i + 1, m + m - 2 - i), (m + i, m + m - 2 - i, m + m - 1 - i), (i, m - 2 - i, i + 1), (i, m - 1 - i, m - 2 - i)]
        B.add(put(v, o, ax), f, mat, ang=30, bone=BK)
    # 盖板分三块扇形，留出进风口和两处散热缝；角度 0 在后方(+z)，逆着看
    for a0, a1 in ((-.60, .95), (1.12, 2.55), (3.72, 5.52)): sector(.048, rd - .013, a0, a1, -.0010, 'duct_carbon')
    lathe(B, [(rd - .016, -.060), (.020, -.060)], 'bulkdark', o, ax, 40, bone=BK, close=False, out=None)       # 盖板后面的暗腔
    lathe(B, [(.052, -.050), (.052, .004), (.047, .007), (.041, .006), (.039, -.004), (.020, -.006), (.018, .002), (0, .003)], AL, o, ax, 44, bone=BK, close=False, out=None)       # 轮轴承座
    for i in range(6): a = i * math.pi / 3 + .3; screw(B, o + V(-.0066, .0465 * math.sin(a), .0465 * math.cos(a)), ax, .0036, bone=BK)
    for a in (-.45, .15, .75, 1.35, 2.3, 3.95, 4.7, 5.3): screw(B, o + V(-.0011, (rd - .021) * math.sin(a), (rd - .021) * math.cos(a)), ax, .0038, sunk=True, bone=BK)
    # 进风斗：立在前方内侧，口沿有厚度，里面有导流隔片
    sh = (.086, .024) if era == 2016 else (.078, .026) if wide else (.070, .024); zf = FZ - .190; sx = xi - sh[1] - .006; sc = lambda k, g=0: [[zf, cy + .010, sx, sh[0] - g, sh[1] - g, 4.], [zf + .030, cy + .010, sx - .001, sh[0] + .002 - g, sh[1] + .001 - g, 4.], [zf + .080, cy + .004, sx + .003, sh[0] * .94 - g, sh[1] * .90 - g, 3.6], [zf + .145, cy, xf - .006, sh[0] * .78 - g, sh[1] * .60 - g, 3.]]
    loft(B, sc(0), 'duct_carbon', 40, 4, caps=False, bone=BK, close=False, out=None)
    I = curve(sc(0, .0032), seg(4, 2)); n = seg(40, 14); R = []; e = ell(sh[1], sh[0], n, 4.); R.append(np.c_[sx + e[:, 0], cy + .010 + e[:, 1], np.full(n, zf)]); R.append(np.c_[sx + e[:, 0] * .95, cy + .010 + e[:, 1] * .985, np.full(n, zf - .0014)])
    for q in I: e = ell(q[4], q[3], n, q[5]); R.append(np.c_[q[2] + e[:, 0], q[1] + e[:, 1], np.full(n, q[0])])
    M.rows(B, R, 'duct_carbon', False, ang=60, bone=BK, close=False); loft(B, [[zf + .095, cy + .003, sx + .004, sh[0] * .88, sh[1] * .82, 3.6], [zf + .096, cy + .003, sx + .004, sh[0] * .88, sh[1] * .82, 3.6]], 'bulkdark', 24, 1, bone=BK)
    for y in (-.036, .0, .036): plate(B, [(-.050, -sh[1] * .93), (.050, -sh[1] * .93), (.050, sh[1] * .93), (-.050, sh[1] * .93)], .0014, 'duct_carbon', V(sx, cy + .010 + y, zf + .054), (0, 1, 0), up=(1, 0, 0), bone=BK)
    # 导风筒内侧的小翼：2016 三层，2008 两层；2019 年起规则简化，只留一片
    for i in range({2016: 3, 2008: 2}.get(era, 1)):
        y = cy - .115 + .052 * i; foil(B, [V(xf + .002, y, FZ - .010), V(xf - .040, y + .004, FZ - .004), V(xf - .062 + .006 * i, y + .016, FZ + .004)], lambda t: .140 - .050 * t, .0034, 'susp_carbon', 18, 8, (1.4, .8), bone=BK)
    # ---- 管线：制动油管、轮速线、两根系留绳 ----
    a = N.pierce(V(.05, h['UR'][1] - .012, FZ + .235), V(.5, h['UR'][1] - .012, FZ + .20)); e_ = V(hx - .012, cy + .072, FZ + .050)
    def hose(pts, r, mat):
        P = curve(pts, seg(8, 4)); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]; m = len(P); nn = seg(9, 5); q = sweep(B, P, lambda t: ell(r, r, nn), mat, up=(.1, 1, .15), ang=180, bone=0)
        i = np.argmin(((q['P'][:, None] - P[None]) ** 2).sum(-1), 1); w = np.clip((s[i] - .15) / .7, 0, 1); q['bone'] = (B0, BK, w * w * (3 - 2 * w))
    hose([a - V(.03, 0, 0), a + V(.05, .006, -.004), V(.40, a[1] - .006, FZ + .160), V(xf - .055, cy + .125, FZ + .095), e_], .0037, 'hose'); hose([a - V(.03, .012, -.008), a + V(.05, -.008, .004), V(.40, a[1] - .022, FZ + .172), V(xf - .062, cy + .105, FZ + .106), e_ + V(0, -.02, .004)], .0026, 'braid2')
    lathe(B, [(0, 0), (.0062, 0), (.0062, .010), (.0050, .012), (.0050, .020), (0, .020)], 'ano_blue', a + V(-.006, 0, 0), V(1, .08, -.05), 12, bone=B0, mod=lambda i, r, z: r)
    return B, h

def mirrors(era):
    """右侧后视镜。局部系：z 朝向车手，原点在镜面中心（与 info.tub.mir 一致）"""
    B = Bag(); wide = era >= 2017; mx, my, mz, mw, mh = (.565, .748, -.76, .152, .050) if wide else (.485, .735, -.68, .150, .056) if era == 2016 else (.468, .728, -.72, .150, .055); yaw = -(.30 if wide else .25); c, s = math.cos(yaw), math.sin(yaw); X = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); O = V(mx, my, mz); W = lambda P: np.asarray(P, float) @ X.T + O; mat = 'ext_carbon' if wide else 'paint1'
    n = seg(56, 20)
    # 镜壳：外轮廓、口沿圆边、内壁，一直包到镜面后方；背面收成略下垂的水滴形
    def ring(z, hw, hh, e, cx=0, cy=0): q = ell(hw, hh, n, e); return np.c_[cx + q[:, 0], cy + q[:, 1], np.full(n, z)]
    a, b = mw / 2, mh / 2; R = [ring(.0050, a + .0004, b + .0004, 9), ring(.0118, a + .0012, b + .0012, 8.), ring(.0132, a + .0026, b + .0026, 7.), ring(.0136, a + .0046, b + .0044, 6.4), ring(.0126, a + .0064, b + .0062, 6.), ring(.0095, a + .0074, b + .0072, 5.6), ring(.0030, a + .0082, b + .0082, 5.2)]
    for z, k, l, e, cx, cy in ((-.012, 1., 1., 4.6, 0, 0), (-.028, .985, .97, 4., .001, -.0005), (-.046, .93, .90, 3.4, .003, -.0015), (-.062, .83, .77, 3., .006, -.0030), (-.076, .67, .58, 2.6, .010, -.0050), (-.086, .44, .36, 2.3, .013, -.0066), (-.0905, .18, .14, 2., .015, -.0074)): R.append(ring(z, (a + .0085) * k, (b + .0088) * l, e, cx, cy))
    f = M.rows(B, [W(r) for r in R], mat, True, ang=62)
    # 镜面后面的黑色衬底和一圈胶缝
    M.rows(B, [W(ring(.0052, a + .0006, b + .0006, 9)), W(ring(.0062, a - .0014, b - .0014, 9))], 'rubberseal', False, ang=20, close=False, out=X @ V(0, 0, 1))
    # 壳体上下分缝和两颗沉头螺钉
    P = [W([(a + .0086) * t, 0, 0]) for t in (-1, 1)]
    for u in (-.55, .55): screw(B, W([u * a, -(b + .0086), -.014]), X @ V(0, -1, 0), .0034, sunk=True)
    # 支架：扁平翼型。内侧一片从车身翘起托住镜壳底部，外侧（2020 起）一片落到侧箱肩部
    if wide:
        foil(B, [W([-.040, -.030, -.026]), W([-.074, -.044, -.018]), V(.408, .662, -.690), V(.330, .628, -.640), V(.240, .600, -.602)], lambda t: .023 + .007 * t, lambda t: .0058 + .0020 * t, 'ext_carbon', 28, 34, (1.6, 2.0), twist=-.06)
        foil(B, [W([.040, -.030, -.034]), V(mx + .022, .655, -.690), V(mx + .014, .600, -.560), V(mx + .006, .552, -.360)], lambda t: .022 + .006 * t, .0056, 'ext_carbon', 28, 26, (1.6, 1.6), cdir=(.06, 1, .25))
    else:
        foil(B, [W([-.028, -.033, -.028]), W([-.072, -.052, -.020]), V(.330, .672, -.655), V(.262, .648, -.650), V(.200, .630, -.650)], lambda t: .026 + .009 * t, lambda t: .0060 + .0024 * t, 'ext_carbon', 28, 32, (1.6, 2.0), twist=-.05)
    if era == 2021:   # 2021：镜壳下的弯曲导流片、外端立片、壳体内侧的小扰流片
        foil(B, [W([-.112, -.036, -.030]), W([-.060, -.0465, -.028]), W([.010, -.0500, -.030]), W([.070, -.0455, -.036]), W([.098, -.034, -.040])], lambda t: .052 - .012 * abs(2 * t - 1) ** 2, .0042, 'ext_carbon', 24, 30, (.8, .8), twist=-.10)
        L = curve([(-.050, -.040), (.006, -.043), (.030, -.030), (.026, -.002), (-.002, .022), (-.034, .024), (-.054, .004)], seg(5, 3), True); plate(B, L, .0030, 'ext_carbon', W([.0985, .004, -.036]), X @ V(1, 0, 0), up=(0, 1, 0), bev=.0010)
        for u in (-.030, .010): foil(B, [W([u, -.030, -.030]), W([u + .003, -.049, -.030])], .026, .0034, 'ext_carbon', 16, 5)
        foil(B, [W([-.0815, .012, -.030]), W([-.106, .018, -.034]), W([-.120, .030, -.040])], lambda t: .036 - .014 * t, .0034, 'ext_carbon', 18, 10, (1.6, .7))
    elif era == 2020: foil(B, [W([-.050, -.044, -.030]), W([.010, -.0475, -.031]), W([.056, -.044, -.034])], .040, .0040, 'ext_carbon', 22, 18, (.8, .8), twist=-.08)
    return B

LAB = {}  # 标识图集：4 列 8 行，内容在 cockpit.js 的 G.labelTex 里画
def cell(i): c, r = i % 4, i // 4; return c / 4 + .004, r / 8 + .004, (c + 1) / 4 - .004, (r + 1) / 8 - .004
def cabin(era):
    B = Bag(); N = Nose(era); wide = era >= 2017; hy = 0 if wide else -.012; old = era == 2008; q0z = -.66
    # ---- 头枕：两侧护垫沿舱口向前伸，外包皮面，内芯泡棉；分前后两段，有缝线凹槽和快拆销 ----
    hp = curve([(.2260, .674 + hy, -.335), (.2270, .688 + hy, -.275), (.2290, .7030 + hy, -.190), (.2290, .7185 + hy, -.100), (.2275, .7255 + hy, -.010), (.2210, .7340 + hy, .100), (.2050, .7440 + hy, .220)], seg(9, 5)); m = len(hp)
    def sec(t):
        k = min(1, .16 + 6.5 * t) ** .5; g = 1 - .10 * math.exp(-((t - .46) / .010) ** 2); q = ell(.0290 * k * g, .0500 * (.30 + .70 * min(1, t * 4.2) ** .8) * g, seg(30, 14), 3.0); q[:, 1] -= .004; return q
    sweep(B, hp, sec, 'headrest', ang=180)
    # 皮面拼缝处的滚边，沿内侧上棱走一圈
    P = np.array([hp[i] + V(*(lambda q: q[np.argmax(-q[:, 0] * .75 + q[:, 1])] * 1.004)(sec(i / (m - 1))), 0) for i in range(m)]); tb = [P[i] for i in range(1, m)]
    sweep(B, np.array(tb), lambda t: ell(.0017, .0017, seg(8, 5)), 'piping', up=(.1, 1, .1), ang=180)
    # 护垫外侧的碳纤维托盘和快拆销
    sweep(B, hp[m // 9:] + V(.0325, -.008, 0), lambda t: ell(.0060, .0450 * min(1, .55 + t * 3), seg(18, 10), 5.), 'tub_carbon', ang=60)
    for t in (.34, .64): p = hp[int(t * m)] + V(.0290, .0360, 0); lathe(B, [(.0085, 0), (.0085, .002), (.0062, .0035), (.0062, .0085), (.0072, .0095), (.0072, .013), (0, .0135)], 'gold' if t > .3 else 'ti2', p, (0, 1, 0), 22)
    # 缝线
    if M.Q > .8:
        for i in range(int(m * .26), int(m * .95), 2):
            p, d = hp[i], unit(hp[min(m - 1, i + 1)] - hp[i - 1]); foil(B, [p + V(-.0205, .0395, 0) - d * .0020, p + V(-.0205, .0395, 0) + d * .0020], .0012, .0012, 'thread', 8, 3)
    # ---- 舱口：层压边、软垫 ----
    half = [(0,.668,-.690),(.07,.667,-.684),(.135,.662,-.660),(.185,.656,-.610),(.222,.652,-.530),(.248,.652,-.42),(.264,.655,-.28),(.272,.664,-.12),(.274,.682,.04),(.272,.705,.20)]
    if old: half = [(x * .98, y + .006, z) for x, y, z in half]
    rim = curve(half, seg(9, 5)); T, nn, _ = M.frames(rim, (0, 1, 0)); inn = np.array([(-1 if V(p[0], 0, p[2] + .10) @ q > 0 else 1) * q for p, q in zip(rim, nn)])  # 指向舱内
    for i, (o, y, mt) in enumerate(((.0125, .0010, 'lam1'), (.0140, -.0004, 'lam2'), (.0152, -.0018, 'lam1'), (.0162, -.0032, 'lam2'), (.0170, -.0046, 'lam1'))):   # 单体壳切口露出的铺层
        R = [];
        for p, w in zip(rim, inn): R.append(np.array([p + w * (o - .0040) + V(0, y, 0), p + w * (o - .0002) + V(0, y, 0), p + w * o + V(0, y - .0003, 0), p + w * o + V(0, y - .0012, 0), p + w * (o - .0040) + V(0, y - .0012, 0)]))
        M.rows(B, R, mt, False, ang=30)
    k0, k1 = int(len(rim) * .40), int(len(rim) * .86); q = rim[k0:k1] + inn[k0:k1] * .0165 + V(0, -.0235, 0); sweep(B, q, lambda t: ell(.0085 * min(1, .25 + 9 * min(t, 1 - t)), .0165 * min(1, .35 + 9 * min(t, 1 - t)), seg(20, 10), 2.8), 'headrest', ang=180)
    q = rim[2:int(len(rim) * .34)] + inn[2:int(len(rim) * .34)] * .013 + V(0, -.017, 0); sweep(B, q, lambda t: ell(.0060, .0085 * min(1, .4 + 12 * min(t, 1 - t)), seg(16, 8), 2.6), 'headrest', ang=180)   # 前拱内侧的防撞条
    # ---- 右半边以外的单件放在 C 里（不镜像） ----
    C = Bag()
    # 转向柱：万向节、夹紧环、碳纤维护罩
    d = unit(V(0, .598 - .570, -.53 + .656)); o = V(0, .5745, q0z + .055)
    lathe(C, [(.0235, 0), (.0250, .0015), (.0250, .0145), (.0235, .016), (.0185, .016)], 'alu2', o, d, 40, close=False, out=None); lathe(C, [(.0190, .016), (.0190, .030), (.0225, .031), (.0225, .043), (.0190, .044), (.0190, .060)], 'ti2', o, d, 30, close=False, out=None, mod=lambda i, r, z: r * (1 - .05 * (i % 5 < 2)) if .0305 < z < .0435 else r)
    for s in (-1, 1): screw(C, o + d * .008 + V(s * .0245, .004, 0), (s, .15, 0), .0034)
    loft(C, [[q0z + .004, .560, 0, .046, .052, 3.], [q0z + .020, .563, 0, .041, .046, 2.8], [q0z + .046, .569, 0, .034, .036, 2.4], [q0z + .056, .571, 0, .031, .032, 2.2]], 'tub_carbon', 34, 3, caps=False, close=False)
    # ---- 车鼻：检修盖缝、沉头螺钉、天线、皮托管底座 ----
    def surf(x, z, up=.0004): return V(x, N.top(x, z) + up, z)
    z0, z1, w0, w1 = -1.36, -1.90, .72, .70; lp = [(w0 * N.at(z0)[1] * .92 * math.copysign(min(1, abs(u) ** .9), u), z0) for u in np.linspace(-1, 1, 9)]; loop = rrect(2, 2, .22, seg(6, 4)); L = []
    # 圆角矩形盖板轮廓，按车鼻宽度收窄
    E = np.concatenate([np.linspace(loop[i], loop[(i + 1) % len(loop)], seg(12, 6), endpoint=False) if np.linalg.norm(loop[i] - loop[(i + 1) % len(loop)]) > .3 else loop[i:i + 1] for i in range(len(loop))])
    fz = lambda v: (z0 + z1) / 2 + v * (z0 - z1) / 2; hw = lambda z: N.at(z)[1] * .66
    path = np.array([surf(u * hw(fz(v)), fz(v), 0) for u, v in E]); nrm = np.array([N.normal(p) for p in path]); tn = M.unit_rows(np.roll(path, -1, 0) - np.roll(path, 1, 0)); sd = np.cross(tn, nrm); R = [path[i] + np.array([sd[i] * a + nrm[i] * b for a, b in ((-.0010, -.0006), (-.0010, .00035), (.0010, .00035), (.0010, -.0006))]) for i in list(range(len(path))) + [0]]
    M.rows(C, R, 'seam', False, ang=20)
    for u, v in [(s * .90, t) for s in (-1, 1) for t in (-.62, 0, .62)] + [(s * .45, t) for s in (-1, 1) for t in (-.93, .93)]:
        z = fz(v); p = surf(u * hw(z), z, 0); n = N.normal(p); lathe(C, [(.0085, 0), (.0084, .0006), (.0062, .0007), (.0060, .0002)], 'alu2', p, n, 24, close=False, out=n); screw(C, p + n * .0002, n, .0052, sunk=True)
    for s in (-1, 1):  # 上下壳合模线
        zs = np.linspace(-.90, -2.30, seg(46, 18)); P = np.array([V(s * N.side(N.at(z)[0] + .012, z), N.at(z)[0] + .012, z) for z in zs]); nr = np.array([N.normal(p) for p in P]); M.rows(C, [p + np.array([V(0, a, 0) + n * b for a, b in ((-.0009, -.0005), (-.0009, .0003), (.0009, .0003), (.0009, -.0005))]) for p, n in zip(P, nr)], 'seam', False, ang=20)
    # 鼻侧摄像头：流线外壳用翼型短臂固定在车鼻上，前端是镜头
    zc = -2.02 if not old else -2.30; cy_, hw_, hh_, _ = N.at(zc); yc = cy_ + hh_ * .42
    for s in (-1, 1):
        xs = N.side(yc, zc); xc = xs + .046; foil(C, [V(s * (xs - .012), yc - .003, zc + .004), V(s * (xc - .010), yc, zc)], .046, .0075, 'ext_carbon', 20, 6, (1.7, 1.2))
        loft(C, [[zc - .058, yc, s * xc, .0085, .0100, 2.2], [zc - .050, yc, s * xc, .0135, .0165, 2.4], [zc - .015, yc, s * xc, .0165, .0205, 2.6], [zc + .030, yc, s * xc, .0150, .0180, 2.5], [zc + .070, yc, s * xc, .0070, .0070, 2.]], 'campod', 26, 4); lathe(C, [(.0070, 0), (.0070, .0016), (.0052, .0016), (.0048, .0004), (0, .0008)], 'lcdglass', V(s * xc, yc, zc - .0575), (0, 0, -1), 20)
    # 定位天线（扁圆盘）和遥测天线底座
    p = surf(-.052, -1.03, 0); n = N.normal(p); lathe(C, [(.0215, 0), (.0215, .0022), (.0190, .0050), (.0100, .0062), (0, .0064)], 'campod', p, n, 36, scale=(1, 1.35))
    for s in (-1, 1): screw(C, surf(-.052 + s * .0150, -1.03, .0040), n, .0024, sunk=True)
    p = surf(0, -1.12, 0); n = N.normal(p); loft(C, [[-1.150, p[1] + .0005, 0, .0030, .0060, 2.], [-1.138, p[1] + .002, 0, .0050, .0110, 2.4], [-1.112, p[1] + .002, 0, .0050, .0115, 2.6], [-1.092, p[1] + .0005, 0, .0025, .0060, 2.]], 'ext_carbon', 26, 3)   # 皮托管底座
    for s in (-1, 1): screw(C, V(s * .0080, p[1] + .0058, -1.118), (0, 1, 0), .0022, sunk=True)
    # ---- 标识：曲面小贴片 ----
    def label(i, P, uvflip=False):
        P = np.asarray(P, float); a, b = P.shape[:2]; u0, v0, u1, v1 = cell(i); uv = np.array([[u0 + (u1 - u0) * k / (b - 1), v0 + (v1 - v0) * j / (a - 1)] for j in range(a) for k in range(b)]); return P.reshape(-1, 3), M.grid(a, b), uv
    def nose_label(i, x, z, w, l, half=False):
        P = [[surf(x + (k - .5) * w, z + (j - .5) * l, .0005) for k in np.linspace(0, 1, 6)] for j in np.linspace(0, 1, 5)]; a = label(i, P); C.add(a[0], a[1], 'label', 60, uv=a[2], close=False, out=(0, 1, 0))
    def flat(BB, i, o, nx, up, w, l, mat='label'):
        nx = unit(V(*nx)); r = unit(np.cross(V(*up), nx)); u = np.cross(nx, r); P = [[V(*o) + r * (k * w / 2) - u * (j * l / 2) + nx * .0005 for k in (-1, 1)] for j in (-1, 1)]; a = label(i, P); BB.add(a[0], a[1], mat, 60, uv=a[2], close=False, out=nx)
    nose_label(0, .098, -.945, .036, .018); nose_label(1, -.098, -.945, .036, .018)          # 灭火、断电（赛会通用符号）
    nose_label(2, -.060, -1.275, .044, .022); nose_label(3, .072, -1.275, .036, .018)
    if not old: nose_label(7, .000, -.905, .032, .016)
    bz = q0z + .0108
    flat(C, 3, (-.112, .583, bz), (0, 0, 1), (0, 1, 0), .034, .017); flat(C, 6, (.112, .585, bz), (0, 0, 1), (0, 1, 0), .030, .015); flat(C, 5, (-.112, .612, bz), (0, 0, 1), (0, 1, 0), .026, .013); flat(C, 8, (.108, .612, bz), (0, 0, 1), (0, 1, 0), .026, .013)
    i = int(m * .30); flat(B, 4, hp[i] + V(-.012, .0505, 0), (-.18, 1, 0), (0, 0, -1), .030, .015)   # 头枕拆卸方向
    for t, i in ((.50, 9), (.66, 10)): k = int(len(rim) * t); flat(B, i, rim[k] + inn[k] * .0255 + V(0, -.0235, 0), inn[k], (0, 1, 0), .024, .012)
    return B, C
