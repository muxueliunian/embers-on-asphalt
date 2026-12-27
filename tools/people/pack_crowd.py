# 把 crowd 的原始数据打成游戏用的贴图：crowd_c（颜色，透明通道是轮廓）、crowd_n（法线 xy、染色遮罩），电脑档和手机档各一份
import sys, json, numpy as np
from PIL import Image
src, game = sys.argv[1], sys.argv[2]
j = json.load(open(src + '/crowd.json')); w, h, cw, ch = j['w'], j['h'], j['cw'], j['ch']
c = np.fromfile(src + '/crowd_c.raw', np.uint8).reshape(h, w, 4).astype(np.float32)
n = np.fromfile(src + '/crowd_n.raw', np.uint8).reshape(h, w, 4).astype(np.float32)

def spread(im, cov):  # 把轮廓里的颜色往外铺满整格，缩小时边缘不发黑
    rgb, m = im * cov[..., None], cov.copy()
    lv = [(rgb, m)]
    while min(m.shape) > 1 and len(lv) < 8:
        H, W = m.shape; H2, W2 = (H + 1) // 2 * 2, (W + 1) // 2 * 2
        r = np.pad(rgb, ((0, H2 - H), (0, W2 - W), (0, 0))); q = np.pad(m, ((0, H2 - H), (0, W2 - W)))
        rgb = r[::2, ::2] + r[1::2, ::2] + r[::2, 1::2] + r[1::2, 1::2]; m = q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]
        lv.append((rgb, m))
    out = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)[..., None]
    for rgb, m in reversed(lv[:-1]):
        up = out.repeat(2, 0).repeat(2, 1)[:m.shape[0], :m.shape[1]]
        k = np.clip(m, 0, 1)[..., None]
        out = np.where(m[..., None] > 0, rgb / np.maximum(m, 1e-6)[..., None], 0) * k + up * (1 - k)
    return out

lin = lambda v: (v / 255) ** 2.2
C, N = np.zeros((h, w, 3), np.float32), np.zeros((h, w, 3), np.float32)
for y in range(0, h, ch):
    for x in range(0, w, cw):
        s = np.s_[y:y + ch, x:x + cw]; m = n[s][..., 3] / 255
        C[s] = spread(lin(c[s][..., :3]), m); q = n[s][..., :3].copy(); N[s] = spread(q, m)
A = c[..., 3:] / 255
for tag, k, qc, qn in (('hi', 1, 84, 82), ('lo', 2, 80, 78)):
    f = lambda v: v.reshape(h // k, k, w // k, k, -1).mean((1, 3))
    a, co, no = f(A), f(C * np.maximum(A, .02)) / f(np.maximum(A, .02)), f(N)
    rgba = np.concatenate([np.clip(co, 0, 1) ** (1 / 2.2), a], 2)
    Image.fromarray((rgba * 255 + .5).astype(np.uint8), 'RGBA').save(f'{game}/tex/crowd_c_{tag}.webp', quality=qc, method=6, exact=True, alpha_quality=80)
    Image.fromarray(np.clip(no + .5, 0, 255).astype(np.uint8), 'RGB').save(f'{game}/tex/crowd_n_{tag}.webp', quality=qn, method=6)
j.pop('m'); json.dump(j, open(game + '/geo/crowd.json', 'w'), separators=(',', ':'))
