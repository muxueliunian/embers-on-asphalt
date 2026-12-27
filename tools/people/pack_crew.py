# 把 crew 的原始数据打成 game/geo/crew.json（骨架和三档网格）和 game/tex/crew_{n,m}_{hi,lo}.webp
import sys, json, base64, struct, numpy as np
from PIL import Image, ImageFilter
src, game = sys.argv[1], sys.argv[2]
b = open(src + '/crew.bin', 'rb').read(); nb = struct.unpack_from('i', b)[0]; at = 4
bind = np.frombuffer(b, '<f4', nb * 12, at).round(5); at += nb * 48
e64 = lambda a: base64.b64encode(a.tobytes()).decode()
out = {'bind': [float(f'{v:.5g}') for v in bind], 'lod': []}
V = np.dtype([('p', '<f4', 3), ('n', '<f4', 3), ('uv', '<f4', 2), ('b', '<i4', 2), ('w', '<f4')])
for l in range(3):
    nv, nt = struct.unpack_from('ii', b, at); at += 8
    v = np.frombuffer(b, V, nv, at); at += nv * V.itemsize
    t = np.frombuffer(b, '<i4', nt * 3, at); at += nt * 12
    lo, hi = v['p'].min(0), v['p'].max(0)
    bw = np.concatenate([v['b'], np.clip(v['w'] * 255 + .5, 0, 255).astype(int)[:, None]], 1).astype(np.uint8)
    out['lod'].append({'n': nv, 'lo': [round(float(x), 5) for x in lo], 'hi': [round(float(x), 5) for x in hi],
        'pos': e64(((v['p'] - lo) / (hi - lo) * 65535 + .5).astype('<u2')), 'nrm': e64(np.clip(np.round(v['n'] * 127), -127, 127).astype('i1')),
        'uv': e64((np.clip(v['uv'], 0, 1) * 65535 + .5).astype('<u2')), 'bw': e64(bw), 'idx': e64(t.astype('<u2'))})
json.dump(out, open(game + '/geo/crew.json', 'w'), separators=(',', ':'))

def grow(a):  # 空白处用旁边的颜色填满，缩小时接缝处不渗黑
    c, m = a[..., :3].astype(np.float32), a[..., 3] > 0
    for _ in range(24):
        s = np.zeros_like(c); n = np.zeros(m.shape, np.float32)
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = np.roll(m, d, (0, 1)); s += np.roll(c, d, (0, 1)) * q[..., None]; n += q
        f = ~m & (n > 0); c[f] = s[f] / n[f][:, None]; m = m | f
    return c
for k, blank in (('n', (128, 128, 255)), ('m', (0, 0, 0))):
    a = np.fromfile(f'{src}/crew_{k}.raw', np.uint8); T = int((a.size // 4) ** .5); a = a.reshape(T, T, 4)
    c = grow(a)
    if k == 'm':  # 布褶里偶尔有几个点取到别处的颜色，中值滤波去掉
        c = np.asarray(Image.fromarray(np.clip(c + .5, 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(7))).astype(np.float32)
    for tag, size, q in (('hi', 1024 if k == 'n' else 512, 86), ('lo', 512 if k == 'n' else 256, 84)):
        s = T // size; Image.fromarray(np.clip(c.reshape(size, s, size, s, 3).mean((1, 3)) + .5, 0, 255).astype(np.uint8)).save(f'{game}/tex/crew_{k}_{tag}.webp', quality=q, method=6)
