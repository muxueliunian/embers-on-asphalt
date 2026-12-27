/* 维修区通道：每条赛道一条固定路线，画面、规则和对手都用它。
   z 是到起终点线的有符号距离（米），n 是到赛道中线的横向偏移（右为正）。维修楼在主直道右侧，和场景里的位置一致；
   真实的英特拉格斯和亚斯码头在左侧，这里跟着已有场景走。 */
"use strict";
(() => {
  const D = {
    /*          in 离开赛道   a 限速开始   b 限速结束   out 汇入赛道   fast 快车道比护墙多出的距离 */
    interlagos: {
      in: -315,
      a: -172,
      b: 150,
      ex: [
        [222, 14.2],
        [300, 13.2],
      ],
      out: 388,
    },
    silverstone: { in: -268, a: -146, b: 194, ex: [], out: 330 },
    yas: {
      in: -238,
      a: -150,
      b: 168,
      ex: [
        [238, 14.0],
        [300, 13.0],
      ],
      out: 392,
    },
  };
  const LIM = 80 / 3.6,
    FAST = 5.2,
    BOX = 9.0,
    HALF = 2.9;
  G.pitLane = id => {
    const T = G.getTrack(id);
    if (T.pit) return T.pit;
    const d = D[id],
      P = (T.pit = Object.assign({ lim: LIM, half: HALF }, d));
    P.z = s => {
      let q = s % T.len;
      if (q < -T.len / 2) q += T.len;
      else if (q > T.len / 2) q -= T.len;
      return q;
    };
    let w = 0,
      k = 0;
    for (let z = d.a; z <= d.b; z += 8) {
      w += T.at(T.wr, z);
      k++;
    }
    P.wall = w / k;
    P.nf = P.wall + FAST;
    P.nb = P.wall + BOX;
    const e0 = T.at(T.hw, d.in) - 1.7,
      e1 = T.at(T.hw, d.out) - 1.7,
      K = (P.key = [[d.in, e0], [d.a, P.nf], [d.b, P.nf], ...d.ex, [d.out, e1]]);
    /* 路线：关键点之间用平滑步过渡，两端都和赛道方向平行 */
    P.n = z => {
      if (z <= K[0][0]) return K[0][1];
      for (let i = 0; i < K.length - 1; i++)
        if (z <= K[i + 1][0]) {
          const t = (z - K[i][0]) / (K[i + 1][0] - K[i][0]);
          return K[i][1] + (K[i + 1][1] - K[i][1]) * t * t * t * (t * (t * 6 - 15) + 10);
        }
      return K[K.length - 1][1];
    };
    P.on = z => z > d.in && z < d.out;
    /* 路面左右边缘。限速段从护墙一直铺到车库门口 */
    P.edge = z => {
      const c = P.n(z),
        q = G.smooth(d.a - 26, d.a, z) * G.smooth(d.b + 22, d.b, z),
        wr = T.at(T.wr, z);
      return [G.lerp(c - HALF, wr + 0.55, q), G.lerp(c + HALF, P.wall + 14.2, q)];
    };
    /* 右侧护墙要断开的范围：通道穿过护墙的地方 */
    P.cut = [];
    {
      let o = null;
      for (let z = d.in; z <= d.out + 4; z += 2) {
        const [l, r] = P.edge(z),
          wr = T.at(T.wr, z),
          hit = r > wr - 1.2 && l < wr + 0.5 && !(z > d.a && z < d.b);
        if (hit && o == null) o = z;
        if (!hit && o != null) {
          P.cut.push([o - 4, z + 4]);
          o = null;
        }
      }
    }
    P.isCut = z => P.cut.some(c => z >= c[0] && z <= c[1]);
    /* 十一个车队的停车位，从入口往出口排 */
    P.box = i => G.lerp(d.a + 26, d.b - 26, (i + 0.5) / 11);
    return P;
  };
})();
