/* 车底和车轮周围的地面遮蔽：对每一代赛车的真实外形做光线投射，算出路面每一点还能看到多少阴天的天空。
   结果是一张小灰度图 game/tex/shade_{年代}.png，白色是完全敞开（存的是开方值）。画面里直接乘到路面上，不用实时算。
   用法（先在仓库根目录 npm install）：node tools/shade/bake.js [每点光线数] [年代]
   贴图范围：横向 ±HX 米，纵向 ±HZ 米，中心是车的原点，图的顶边是车头方向（-z）。
   改了范围要同时改 view.js 的 shade() */
const fs = require("fs"), vm = require("vm"), path = require("path"), { createCanvas } = require("@napi-rs/canvas");
const GAME = path.join(__dirname, "..", "..", "game") + path.sep;
globalThis.THREE = require("three");
globalThis.G = { canvas: (w, h) => createCanvas(w, h) };
// 脚本清单和顺序读自 index.html，只要画面和它下面的层
const list = [...fs.readFileSync(GAME + "index.html", "utf8").matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
for (const f of list.filter(f => /^js\/(core\.js$|data\/|sim\/|render\/)/.test(f))) {
  vm.runInThisContext(fs.readFileSync(GAME + f, "utf8"), { filename: f });
}
const HX = 1.7, HZ = 3.7, W = 112, H = 240, TOP = 2.2, CELL = .1, N = +(process.argv[2] || 256);
const ERAS = process.argv[3] ? [+process.argv[3]] : [2008, 2016, 2020, 2026];

/* 按余弦分布取方向；权重是 CIE 阴天的亮度分布，天顶是地平线的三倍 */
const RAYS = Array.from({ length: N }, (_, i) => {
  const u = (i + .5) / N, a = i * 2.399963, r = Math.sqrt(u), y = Math.sqrt(1 - u);
  return [r * Math.cos(a), y, r * Math.sin(a), 1 + 2 * y];
});
const TOTAL = RAYS.reduce((a, d) => a + d[3], 0);

/* 三角形按横纵 10 厘米一格分桶，光线从路面往上逐格走 */
function buildGrid(P, I) {
  const nx = Math.ceil((HX + 1) * 2 / CELL), nz = Math.ceil((HZ + 1) * 2 / CELL);
  const cells = Array.from({ length: nx * nz }, () => []);
  const cx = x => Math.floor((x + HX + 1) / CELL), cz = z => Math.floor((z + HZ + 1) / CELL);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const x0 = Math.max(0, cx(Math.min(P[a], P[b], P[c]))), x1 = Math.min(nx - 1, cx(Math.max(P[a], P[b], P[c])));
    const z0 = Math.max(0, cz(Math.min(P[a + 2], P[b + 2], P[c + 2])));
    const z1 = Math.min(nz - 1, cz(Math.max(P[a + 2], P[b + 2], P[c + 2])));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells[z * nx + x].push(a, b, c);
  }
  return { P, cells, nx, nz, cx, cz };
}

/* 光线和一个三角形是否相交（Möller–Trumbore） */
function hitTri(P, a, b, c, ox, oy, oz, d) {
  const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
  const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return false;
  const q = 1 / det, sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2], u = (sx * px + sy * py + sz * pz) * q;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * q;
  return v >= 0 && u + v <= 1 && (e2x * qx + e2y * qy + e2z * qz) * q > 1e-4;
}

function blocked(grid, ox, oy, oz, d) {
  const { P, cells, nx, nz } = grid, far = (TOP - oy) / Math.max(d[1], 1e-4), dx = d[0] || 1e-9, dz = d[2] || 1e-9;
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, stepX = Math.abs(CELL / dx), stepZ = Math.abs(CELL / dz);
  let x = grid.cx(ox), z = grid.cz(oz), t = 0;
  let tx = ((x + (sx > 0 ? 1 : 0)) * CELL - HX - 1 - ox) / dx, tz = ((z + (sz > 0 ? 1 : 0)) * CELL - HZ - 1 - oz) / dz;
  while (t < far && x >= 0 && x < nx && z >= 0 && z < nz) {
    const L = cells[z * nx + x];
    for (let i = 0; i < L.length; i += 3) if (hitTri(P, L[i], L[i + 1], L[i + 2], ox, oy, oz, d)) return true;
    if (tx < tz) { t = tx; tx += stepX; x += sx; } else { t = tz; tz += stepZ; z += sz; }
  }
  return false;
}

/* 左右对称，只算一半。每个点把整组方向转一个角度，避免条纹 */
function visibility(grid) {
  const V = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W / 2; i++) {
    const x = ((i + .5) / W * 2 - 1) * HX, z = ((j + .5) / H * 2 - 1) * HZ;
    const a = (i * 7 + j * 13) % 16 / 16 * 6.2832, c = Math.cos(a), s = Math.sin(a);
    let v = 0;
    for (const d of RAYS) if (!blocked(grid, x, .004, z, [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c])) v += d[3];
    V[j * W + i] = V[j * W + W - 1 - i] = v / TOTAL;
  }
  return V;
}

/* 去掉采样噪点，保留轮胎接地处的硬边 */
function smooth(V) {
  const B = V.slice();
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    let s = 0, w = 0;
    for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) {
      const q = V[(j + y) * W + i + x], k = Math.exp(-Math.abs(q - V[j * W + i]) * 9) * (x || y ? .6 : 1);
      s += q * k;
      w += k;
    }
    B[j * W + i] = s / w;
  }
  return B;
}

/* 四边淡出到全白，贴到路面上看不出接缝 */
function save(B, file) {
  const cv = createCanvas(W, H), g = cv.getContext("2d"), im = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = Math.abs((i + .5) / W * 2 - 1), z = Math.abs((j + .5) / H * 2 - 1);
    const e = Math.min(1, (1 - x) / .12, (1 - z) / .08), v = 1 - (1 - B[j * W + i]) * e * e * (3 - 2 * e), o = (j * W + i) * 4;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * 255);
    im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  fs.writeFileSync(file, cv.toBuffer("image/png"));
}

for (const era of ERAS) {
  const t0 = Date.now(), car = JSON.parse(fs.readFileSync(GAME + "geo/car_" + era + ".json"));
  const geo = G.farCar(G.carGeo(car), G.DIM(era)); // 车身加四个车轮
  const B = smooth(visibility(buildGrid(geo.attributes.position.array, geo.index.array)));
  save(B, GAME + "tex/shade_" + era + ".png");
  console.log(era, "三角形", geo.index.count / 3, "最暗", Math.min(...B).toFixed(3), Date.now() - t0 + " 毫秒");
}
