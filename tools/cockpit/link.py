"""双叉臂连杆解算。与 game/js/render/cockpit.js 的 SuspSolver 是同一套算式，这里用来检查间隙和裁剪看不见的面。"""
import numpy as np, math
from mesh import V, unit
def rotm(k, a): x, y, z = k; c, s = math.cos(a), math.sin(a); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def between(a, b): v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def solve(h, travel, steer):
    """右侧：travel 轮心上移（米），steer 绕主销转角（弧度，正为向 +y 轴逆时针）。返回各刚体 (R, t)：x' = R x + t"""
    kl, ku = unit(h['LR'] - h['LF']), unit(h['UR'] - h['UF']); L0, U0, K = h['LB'], h['UB'], np.linalg.norm(h['UB'] - h['LB']); k0 = (U0 - L0) / K; a = travel / (L0[0] - h['LF'][0]); b = travel / (U0[0] - h['UF'][0])
    for _ in range(4):
        Rl = rotm(kl, a); LB = Rl @ (L0 - h['LF']) + h['LF']
        for _ in range(4):
            Ru = rotm(ku, b); UB = Ru @ (U0 - h['UF']) + h['UF']; d = UB - LB; g = np.cross(ku, UB - h['UF']); b -= (d @ d - K * K) / (2 * d @ g)
        k = unit(UB - LB); R = rotm(k, steer) @ between(k0, k); W = R @ (h['W'] - L0) + LB; a += (travel - (W[1] - h['W'][1])) / (L0[0] - h['LF'][0])
    X = lambda R, p0, p: (R, p - R @ p0); o = [(np.eye(3), np.zeros(3)), X(Rl, h['LF'], h['LF']), X(Ru, h['UF'], h['UF']), X(R, L0, LB)]
    ap = lambda m, p: m[0] @ p + m[1]; PO = ap(o[3 if h['up'] else 1], h['PO']); o.append(X(between(unit(h['PH'] - h['PO']), unit(h['PH'] - PO)), h['PO'], PO))
    TO = ap(o[3], h['TO']); D = h['TO'] - h['TI']; L = np.linalg.norm(D); dy, dz = TO[1] - h['TI'][1], TO[2] - h['TI'][2]; TI = V(TO[0] - math.sqrt(L * L - dy * dy - dz * dz), h['TI'][1], h['TI'][2]); o.append(X(between(D / L, (TO - TI) / L), h['TO'], TO)); return o
def pose(q, S):
    b = q['bone']; ap = lambda m: q['P'] @ m[0].T + m[1]
    if isinstance(b, tuple): w = b[2][:, None]; return ap(S[b[0]]) * (1 - w) + ap(S[b[1]]) * w
    return ap(S[b])
