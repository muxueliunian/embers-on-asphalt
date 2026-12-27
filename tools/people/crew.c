/* 维修人员：先用距离场做身体，再在外面套一件偏大的连体赛服，做布料模拟让它自己起褶，
   然后把褶皱、头盔、手套、鞋的细节烘到低面数的蒙皮网格上。
   用法 crew 输出目录 [贴图边长]。写出 crew.bin（三档网格）、crew_n.raw（法线 xy、环境光遮蔽）、crew_m.raw（撞色、深色、光泽） */
#include "body.h"
#include <pthread.h>
/* ---------- 骨架。顺序和 game/js/render/people.js 一致 ---------- */
enum { PEL, SPI, CHE, HEA, LUA, LFA, LHA, RUA, RFA, RHA, LTH, LSH, LFO, RTH, RSH, RFO, NB };
#define THI .43f
#define SHI .41f
#define UPA .29f
#define FOA .255f
static Fr B[NB]; static V3 J[NB], TIP[NB];
static Fr bone(V3 a, V3 b, V3 front) { V3 y = norm(sub(a, b)), z = norm(mul(sub(front, mul(y, dot(front, y))), -1)); Fr f = {a, cross(y, z), y, z}; return f; }
static void bind(void) {
  B[PEL] = frame(v3(0, .97f, 0), 0, .06f, 0);
  B[SPI] = frame(toW(&B[PEL], v3(0, .11f, 0)), 0, .10f, 0);
  B[CHE] = frame(toW(&B[SPI], v3(0, .17f, 0)), 0, .16f, 0);
  B[HEA] = frame(toW(&B[CHE], v3(0, .235f, .01f)), 0, .05f, 0);
  for (int e = 0; e < 2; e++) {
    float s = e ? 1 : -1; int a = e ? RUA : LUA, l = e ? RTH : LTH;
    V3 sh = toW(&B[CHE], v3(s * .180f, .165f, 0)), pa = norm(v3(s * .75f, -.55f, .45f)), t = add(sh, v3(s * .14f, -.33f, -.27f)), el = ik(sh, &t, UPA, FOA, pa);
    B[a] = bone(sh, el, mul(pa, -1)); B[a + 1] = bone(el, t, mul(pa, -1));
    V3 d = norm(sub(t, el)); B[a + 2] = bone(t, add(t, mul(d, .1f)), mul(pa, -1)); TIP[a + 2] = add(t, mul(d, .17f));
    V3 hp = toW(&B[PEL], v3(s * .092f, -.045f, 0)), pl = norm(v3(s * .22f, .0f, -1)), an = v3(s * .19f, .97f - .045f - .70f, .10f), kn = ik(hp, &an, THI, SHI, pl);
    B[l] = bone(hp, kn, pl); B[l + 1] = bone(kn, an, pl); B[l + 2] = bone(an, add(an, v3(0, -.09f, 0)), v3(s * .15f, 0, -1));
  }
  for (int i = 0; i < NB; i++) J[i] = B[i].o;
}
/* ---------- 身体与赛服的距离场 ---------- */
static float limbD(V3 p, int a, float r0, float r1, float r2, float ext) { /* 两段肢体 */
  V3 e = J[a + 2]; V3 d = norm(sub(e, J[a + 1])); e = add(e, mul(d, ext));
  float x = cone(p, J[a], J[a + 1], r0, r1), y = cone(p, J[a + 1], e, r1, r2);
  return smin(x, y, .03f);
}
static float torsoD(V3 p, float o) {
  V3 c = toL(&B[CHE], p), s = toL(&B[SPI], p), h = toL(&B[PEL], p);
  float d = ell(sub(c, v3(0, .055f, .010f)), v3(.158f + o, .185f + o, .112f + o));
  d = smin(d, ell(sub(s, v3(0, .055f, .004f)), v3(.142f + o, .160f, .108f + o)), .08f);
  d = smin(d, ell(sub(h, v3(0, -.015f, .010f)), v3(.160f + o, .135f + o, .122f + o)), .08f);
  d = smin(d, cone(c, v3(-.150f, .165f, .004f), v3(.150f, .165f, .004f), .056f + o, .056f + o), .07f);
  d = smin(d, cone(v3(fabsf(c.x), c.y, c.z), v3(.030f, .212f, .010f), v3(.150f, .168f, .006f), .046f + o, .052f + o), .04f); /* 斜方肌：脖子到肩头是一道斜坡 */
  d = smin(d, cone(c, v3(0, .19f, .012f), v3(0, .275f, 0), .066f + o * .3f, .060f + o * .2f), .05f);
  return d;
}
static float bodyD(V3 p) {
  float d = torsoD(p, 0);
  d = smin(d, fminf(limbD(p, LUA, .056f, .042f, .031f, 0), limbD(p, RUA, .056f, .042f, .031f, 0)), .035f);
  d = smin(d, fminf(limbD(p, LTH, .086f, .056f, .042f, 0), limbD(p, RTH, .086f, .056f, .042f, 0)), .035f);
  return d;
}
static float along(V3 p, V3 a, V3 b) { V3 u = sub(b, a); return dot(sub(p, a), u) / dot(u, u); }
/* 赛服比身体大多少：袖口、裤脚、腰带、领口收紧 */
static float loose(V3 p) {
  float o = .020f;
  for (int e = 0; e < 2; e++) {
    int a = e ? RUA : LUA, l = e ? RTH : LTH;
    float t = along(p, J[a + 1], J[a + 2]); if (cone(p, J[a + 1], J[a + 2], 0, 0) < .10f) o = mixf(o, .005f, sst(.74f, .90f, t));
    t = along(p, J[l + 1], J[l + 2]); if (cone(p, J[l + 1], J[l + 2], 0, 0) < .13f) o = mixf(o + .006f * sst(-.2f, .3f, t), .006f, sst(.84f, .96f, t));
  }
  V3 s = toL(&B[SPI], p), c = toL(&B[CHE], p);
  if (fabsf(s.x) < .22f) o = mixf(o, .008f, sst(.045f, .018f, fabsf(s.y + .01f)));
  if (fabsf(c.x) < .09f) o = mixf(o, .006f, sst(.19f, .225f, c.y));
  return o;
}
/* ---------- 布料网格（面网法）和模拟 ---------- */
#define GS .0068f
static int GX, GY, GZ; static V3 G0; static float *gb, *gs;
#define GI(x, y, z) (((z) * GY + (y)) * GX + (x))
static float tri(const float *g, V3 p, V3 *n) {
  float x = (p.x - G0.x) / GS, y = (p.y - G0.y) / GS, z = (p.z - G0.z) / GS;
  x = clampf(x, 1, GX - 3); y = clampf(y, 1, GY - 3); z = clampf(z, 1, GZ - 3);
  int i = (int)x, j = (int)y, k = (int)z; x -= i; y -= j; z -= k;
#define A(a, b, c) g[GI(i + a, j + b, k + c)]
  float c00 = mixf(A(0, 0, 0), A(1, 0, 0), x), c10 = mixf(A(0, 1, 0), A(1, 1, 0), x), c01 = mixf(A(0, 0, 1), A(1, 0, 1), x), c11 = mixf(A(0, 1, 1), A(1, 1, 1), x);
  float c0 = mixf(c00, c10, y), c1 = mixf(c01, c11, y);
  if (n) {
    float dx = mixf(mixf(A(1, 0, 0) - A(0, 0, 0), A(1, 1, 0) - A(0, 1, 0), y), mixf(A(1, 0, 1) - A(0, 0, 1), A(1, 1, 1) - A(0, 1, 1), y), z);
    *n = norm(v3(dx, mixf(c10 - c00, c11 - c01, z), c1 - c0));
  }
  return mixf(c0, c1, z);
}
static V3 *P0, *P, *V, *Nn; static int nP, *T3, nT; static float *pin;
static V3 axisAt(V3 p, float *k) { /* 离得最近的骨头的方向，和这里布料余量多大 */
  float b = 9; V3 a = v3(0, 1, 0); *k = .045f;
  static const int S[][2] = {{LUA, LFA}, {LFA, LHA}, {RUA, RFA}, {RFA, RHA}, {LTH, LSH}, {LSH, LFO}, {RTH, RSH}, {RSH, RFO}};
  for (int i = 0; i < 8; i++) { float d = cone(p, J[S[i][0]], J[S[i][1]], .06f, .05f); if (d < b) b = d, a = norm(sub(J[S[i][1]], J[S[i][0]])), *k = i < 4 ? .17f : .15f; }
  if (torsoD(p, .02f) < b) a = B[SPI].y, *k = .10f;
  return a;
}
static void cloth(void) {
  G0 = v3(-.52f, .16f, -.62f); GX = 1.04f / GS; GY = 1.42f / GS; GZ = 1.02f / GS;
  gb = malloc(sizeof(float) * GX * GY * GZ); gs = malloc(sizeof(float) * GX * GY * GZ);
  for (int k = 0; k < GZ; k++) for (int j = 0; j < GY; j++) for (int i = 0; i < GX; i++) { V3 p = add(G0, v3(i * GS, j * GS, k * GS)); float d = bodyD(p); gb[GI(i, j, k)] = d; gs[GI(i, j, k)] = d > .08f ? d - .02f : d - loose(p); }
  int *id = malloc(sizeof(int) * GX * GY * GZ), cap = 200000; memset(id, -1, sizeof(int) * GX * GY * GZ);
  P0 = malloc(cap * sizeof(V3)); T3 = malloc(cap * 6 * sizeof(int));
  for (int k = 0; k < GZ - 1; k++) for (int j = 0; j < GY - 1; j++) for (int i = 0; i < GX - 1; i++) {
    float c[8]; int in = 0; for (int q = 0; q < 8; q++) { c[q] = gs[GI(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; in += c[q] < 0; }
    if (!in || in == 8) continue;
    V3 s = v3(0, 0, 0); int n = 0;
    for (int q = 0; q < 8; q++) for (int b = 1; b < 8; b <<= 1) if (!(q & b)) { float u = c[q], w = c[q | b]; if ((u < 0) != (w < 0)) { float t = u / (u - w); s = add(s, v3((q & 1) + (b == 1 ? t : 0), (q >> 1 & 1) + (b == 2 ? t : 0), (q >> 2) + (b == 4 ? t : 0))); n++; } }
    id[GI(i, j, k)] = nP; P0[nP++] = add(G0, mul(add(v3(i, j, k), mul(s, 1.f / n)), GS));
  }
  for (int k = 1; k < GZ - 1; k++) for (int j = 1; j < GY - 1; j++) for (int i = 1; i < GX - 1; i++) {
    float a = gs[GI(i, j, k)];
    for (int d = 0; d < 3; d++) {
      float b = gs[GI(i + (d == 0), j + (d == 1), k + (d == 2))]; if ((a < 0) == (b < 0)) continue;
      int u[3] = {d == 1, d == 2, d == 0}, w[3] = {d == 2, d == 0, d == 1}, q[4];
      for (int m = 0; m < 4; m++) { int x = m == 1 || m == 2, y = m >= 2; q[m] = id[GI(i - u[0] * x - w[0] * y, j - u[1] * x - w[1] * y, k - u[2] * x - w[2] * y)]; }
      if (q[0] < 0 || q[1] < 0 || q[2] < 0 || q[3] < 0) continue;
      int f = a < 0; int o[6] = {q[0], q[f ? 2 : 1], q[f ? 1 : 2], q[0], q[f ? 3 : 2], q[f ? 2 : 3]}; memcpy(T3 + nT * 3, o, sizeof o); nT += 2;
    }
  }
  printf("布料 %d 点 %d 面\n", nP, nT);
  P = malloc(nP * sizeof(V3)); V = calloc(nP, sizeof(V3)); Nn = calloc(nP, sizeof(V3)); pin = calloc(nP, 4);
  memcpy(P, P0, nP * sizeof(V3));
  for (int i = 0; i < nP; i++) { float o = loose(P0[i]); pin[i] = sst(.0105f, .0075f, o); P[i] = add(P[i], mul(v3(vn(mul(P0[i], 40)) - .5f, vn(mul(add(P0[i], v3(3, 3, 3)), 40)) - .5f, vn(mul(add(P0[i], v3(7, 7, 7)), 40)) - .5f), .006f)); }
  /* 约束：三角形的边，加上隔着一条边的对角（抗弯） */
  int nE = 0, *E = malloc(sizeof(int) * 2 * nT * 4); float *R = malloc(4 * nT * 4), *K = malloc(4 * nT * 4);
  { typedef struct { int a, b, c; } Ed; int H = 1 << 20; Ed *h = malloc(sizeof(Ed) * H); for (int i = 0; i < H; i++) h[i].a = -1;
    for (int t = 0; t < nT; t++) for (int e = 0; e < 3; e++) {
      int a = T3[t * 3 + e], b = T3[t * 3 + (e + 1) % 3], c = T3[t * 3 + (e + 2) % 3]; if (a > b) { int q = a; a = b; b = q; }
      unsigned g = (a * 73856093u ^ b * 19349663u) & (H - 1); while (h[g].a >= 0 && (h[g].a != a || h[g].b != b)) g = (g + 1) & (H - 1);
      float s; V3 ax, d;
#define REST(i, j, kk) { d = sub(P0[j], P0[i]); ax = axisAt(P0[i], &s); float L = len(d), u = fabsf(dot(d, ax)) / (L + 1e-9f); s *= (1 - .75f * fmaxf(pin[i], pin[j])) * (.55f + .9f * vn(mul(P0[i], 9))); E[nE * 2] = i; E[nE * 2 + 1] = j; R[nE] = L * (1 + s * u * u + .035f * (1 - u * u)); K[nE++] = kk; }
      if (h[g].a < 0) { Ed q = {a, b, c}; h[g] = q; REST(a, b, .9f) } else REST(h[g].c, c, .10f)
    }
    free(h); }
  float dt = 1 / 200.f;
  V3 *Q = malloc(nP * sizeof(V3));
  /* 按颜色分组后多线程意义不大，这里直接逐条松弛；隔一轮倒着走，避免偏向一边 */
  for (int it = 0; it < 260; it++) {
    memcpy(Q, P, nP * sizeof(V3));
    for (int i = 0; i < nP; i++) if (pin[i] < .98f) { V[i] = mul(V[i], .965f); V[i].y -= 4.f * dt; P[i] = add(P[i], mul(V[i], dt)); }
    for (int r = 0; r < 7; r++) for (int q = 0; q < nE; q++) {
      int e = (r & 1) ? nE - 1 - q : q, a = E[e * 2], b = E[e * 2 + 1]; V3 d = sub(P[b], P[a]); float L = len(d) + 1e-9f, c = (L - R[e]) / L * K[e] * .5f;
      if (K[e] < .5f && L > R[e]) continue; /* 抗弯只挡折死，不拉直 */
      P[a] = add(P[a], mul(d, c * (1 - pin[a]))); P[b] = sub(P[b], mul(d, c * (1 - pin[b])));
    }
    for (int i = 0; i < nP; i++) {
      V3 n; float d = tri(gb, P[i], &n), mn = .0035f, mx = loose(P0[i]) + .022f;
      if (d < mn) { P[i] = add(P[i], mul(n, mn - d)); V3 m = sub(P[i], Q[i]); m = sub(m, mul(n, dot(m, n))); P[i] = sub(P[i], mul(m, .35f)); }
      else if (d > mx) P[i] = sub(P[i], mul(n, (d - mx) * .5f));
      V[i] = mul(sub(P[i], Q[i]), 1 / dt); float sp = len(V[i]); if (sp > 1.2f) V[i] = mul(V[i], 1.2f / sp);
    }
  }
  for (int s = 0; s < 2; s++) { /* 轻轻抹平网格本身的小台阶 */
    int *c = calloc(nP, 4); memset(Q, 0, nP * sizeof(V3));
    for (int t = 0; t < nT; t++) for (int e = 0; e < 3; e++) { int a = T3[t * 3 + e], b = T3[t * 3 + (e + 1) % 3]; Q[a] = add(Q[a], P[b]); c[a]++; Q[b] = add(Q[b], P[a]); c[b]++; }
    for (int i = 0; i < nP; i++) P[i] = mix3(P[i], mul(Q[i], 1.f / c[i]), .35f);
    free(c);
  }
  for (int t = 0; t < nT; t++) { int *q = T3 + t * 3; V3 n = cross(sub(P[q[1]], P[q[0]]), sub(P[q[2]], P[q[0]])); for (int e = 0; e < 3; e++) Nn[q[e]] = add(Nn[q[e]], n); }
  for (int i = 0; i < nP; i++) Nn[i] = norm(Nn[i]);
  free(Q); free(E); free(R); free(K); free(id);
}
/* ---------- 布料上的光线求交：均匀格子 ---------- */
#define CS .022f
static int CX, CY, CZ, *cs, *ci;
static int cellOf(V3 p, int *o) { o[0] = (p.x - G0.x) / CS; o[1] = (p.y - G0.y) / CS; o[2] = (p.z - G0.z) / CS; return o[0] >= 0 && o[1] >= 0 && o[2] >= 0 && o[0] < CX && o[1] < CY && o[2] < CZ; }
static void accel(void) {
  CX = 1.04f / CS + 1; CY = 1.42f / CS + 1; CZ = 1.02f / CS + 1; int n = CX * CY * CZ; cs = calloc(n + 1, 4);
  for (int pass = 0; pass < 2; pass++) {
    if (pass) { int s = 0; for (int i = 0; i <= n; i++) { int c = cs[i]; cs[i] = s; s += c; } ci = malloc(s * 4); }
    int *w = pass ? malloc(n * 4) : 0; if (pass) memcpy(w, cs, n * 4);
    for (int t = 0; t < nT; t++) {
      V3 a = P[T3[t * 3]], b = P[T3[t * 3 + 1]], c = P[T3[t * 3 + 2]], lo = v3(fminf(a.x, fminf(b.x, c.x)), fminf(a.y, fminf(b.y, c.y)), fminf(a.z, fminf(b.z, c.z))), hi = v3(fmaxf(a.x, fmaxf(b.x, c.x)), fmaxf(a.y, fmaxf(b.y, c.y)), fmaxf(a.z, fmaxf(b.z, c.z)));
      int l[3], h[3]; cellOf(lo, l); cellOf(hi, h);
      for (int z = l[2]; z <= h[2]; z++) for (int y = l[1]; y <= h[1]; y++) for (int x = l[0]; x <= h[0]; x++) if (x >= 0 && y >= 0 && z >= 0 && x < CX && y < CY && z < CZ) { int k = (z * CY + y) * CX + x; if (pass) ci[w[k]++] = t; else cs[k]++; }
    }
    if (w) free(w);
  }
}
/* 从 o 沿 d 找最近的交点；face>0 只要正面朝着光线来向的。返回距离，没有返回 -1 */
static float hit(V3 o, V3 d, float mx, int face, int *ti, float *bu, float *bv) {
  float best = mx; int got = 0, last = -1;
  for (float t = 0; t < best + CS; t += CS * .45f) {
    int c[3]; if (!cellOf(add(o, mul(d, t)), c)) continue; int k = (c[2] * CY + c[1]) * CX + c[0]; if (k == last) continue; last = k;
    for (int i = cs[k]; i < cs[k + 1]; i++) {
      int *q = T3 + ci[i] * 3; V3 a = P[q[0]], e1 = sub(P[q[1]], a), e2 = sub(P[q[2]], a), h = cross(d, e2); float det = dot(e1, h);
      if (fabsf(det) < 1e-12f || (face > 0 && det < 0)) continue;
      V3 s = sub(o, a); float u = dot(s, h) / det; if (u < 0 || u > 1) continue; V3 r = cross(s, e1); float v = dot(d, r) / det; if (v < 0 || u + v > 1) continue;
      float x = dot(e2, r) / det; if (x > 0 && x < best) { best = x; got = 1; if (ti) *ti = ci[i], *bu = u, *bv = v; }
    }
  }
  return got ? best : -1;
}
/* ---------- 头盔、手套、鞋 ---------- */
static float helmD(V3 q, int *part) { /* 头坐标系，原点在颈根 */
  V3 p = sub(q, v3(0, .140f, -.018f));
  float sh = ell(p, v3(.124f, .134f, .152f));
  sh = smin(sh, ell(sub(p, v3(0, -.070f, -.070f)), v3(.088f, .056f, .082f)), .06f);
  sh = fmaxf(sh, -(p.y + .118f + .10f * p.z)); /* 下沿，前高后低 */
  float an = atan2f(p.x, -p.z), yc = .012f - .02f * fabsf(an);
  float open = fmaxf(fabsf(an) - 1.22f, fabsf(p.y - yc) - (.048f - .010f * an * an)) * .13f; /* 面罩开口 */
  float d = fmaxf(sh, -fmaxf(sh - .02f, open)); d = fmaxf(sh, -open < 0 ? sh : sh); int m = 0;
  float grove = fabsf(open) - .0022f;
  float vis = ell(p, v3(.1205f, .131f, .1500f));
  if (open < 0) { d = vis; m = 2; } else d = sh;
  d = fmaxf(d, -fmaxf(grove, -.006f - sh));
  /* 帽檐、顶部风道、两侧耳机盒、后部扰流 */
  float pk = fmaxf(ell(sub(p, v3(0, .072f, -.100f)), v3(.098f, .022f, .100f)), -(p.y - .064f)); if (pk < d) d = pk, m = 1;
  float rib = fmaxf(fabsf(fabsf(p.x) - .040f) - .010f, fmaxf(fabsf(p.z - .005f) - .052f, -p.y)); rib = fmaxf(rib, fabsf(sh) - .006f); if (rib < d) d = rib, m = 1;
  float slot = fmaxf(fabsf(p.x) - .016f, fabsf(p.z + .030f) - .024f); if (slot < 0 && p.y > 0 && sh > -.01f) d = fmaxf(d, sh + .006f), m = 1;
  for (int e = -1; e <= 1; e += 2) { float ear = box(sub(p, v3(e * .121f, -.012f, .022f)), v3(.016f, .040f, .034f), .014f); if (ear < d) d = ear, m = 1; }
  float sp = box(sub(p, v3(0, .018f, .148f)), v3(.055f, .010f, .016f), .008f); if (sp < d) d = smin(sp, d, .02f), m = 0;
  if (p.y < -.100f - .10f * p.z && m == 0) m = 1; /* 下沿胶条 */
  if (part) *part = m;
  return d;
}
/* 手坐标系：手指朝 -y，掌心朝 -x（右手），拇指在 -z 一侧。左手镜像。半握姿势，能握住直径 6 到 7 厘米的东西 */
static V3 FG[5][4];
static void fingers(void) {
  for (int f = 0; f < 4; f++) {
    float z = -.030f + f * .0205f, l = f == 3 ? .82f : f == 1 ? 1.04f : f == 0 ? .95f : 1;
    FG[f][0] = v3(.002f, -.086f + .006f * (f == 3), z); FG[f][1] = v3(-.008f, -.086f - .036f * l, z * .98f); FG[f][2] = v3(-.036f, -.086f - .052f * l, z * .95f); FG[f][3] = v3(-.056f, -.086f - .040f * l, z * .93f);
  }
  FG[4][0] = v3(-.006f, -.026f, -.030f); FG[4][1] = v3(-.022f, -.050f, -.054f); FG[4][2] = v3(-.040f, -.078f, -.056f); FG[4][3] = v3(-.052f, -.098f, -.046f);
}
static float handD(V3 p) {
  float d = box(sub(p, v3(-.003f, -.055f, .001f)), v3(.0165f, .044f, .043f), .016f);
  d = smin(d, cone(p, v3(0, .035f, 0), v3(0, -.02f, 0), .034f, .030f), .02f);
  for (int f = 0; f < 5; f++) { float r = f == 4 ? .0145f : f == 3 ? .0108f : .0122f, q = 9; for (int s = 0; s < 3; s++) q = smin(q, cone(p, FG[f][s], FG[f][s + 1], r * (1.04f - .05f * s), r * (.99f - .05f * s)), .004f); d = smin(d, q, f == 4 ? .014f : .006f); }
  float cuff = fabsf(p.y - .012f); d -= .0022f * sst(.016f, .010f, cuff); /* 腕带 */
  if (p.x > .008f && p.y < -.062f && p.y > -.086f) d -= .0030f * sst(.013f, .004f, fabsf(p.y + .073f)); /* 指节护垫 */
  return d;
}
/* 脚坐标系：原点在踝，朝 -z */
static float shoeD(V3 p) {
  float d = ell(sub(p, v3(0, -.045f, -.095f)), v3(.050f, .042f, .115f));
  d = smin(d, ell(sub(p, v3(0, -.030f, .012f)), v3(.041f, .055f, .062f)), .05f);
  d = smin(d, cone(p, v3(0, .055f, .012f), v3(0, -.02f, .006f), .043f, .046f), .04f);
  d = fmaxf(d, -(p.y + .080f));
  float sole = fmaxf(fmaxf(ell(v3(p.x, 0, p.z + .055f), v3(.053f, 1, .152f)), fabsf(p.y + .079f) - .0115f), 0) - .001f;
  sole = fmaxf(ell(v3(p.x, 0, p.z + .055f), v3(.053f, 1, .154f)), fabsf(p.y + .078f) - .0115f);
  d = fminf(d, sole);
  if (p.y > -.045f && p.z < -.03f && p.z > -.12f && fabsf(p.x) < .022f) d -= .0025f * (sinf(p.z * 420) > .2f); /* 鞋带 */
  return d;
}
static float neckD(V3 q) { return cone(q, v3(0, -.05f, .002f), v3(0, .10f, -.01f), .070f, .066f); }
/* ---------- 低面数网格 ---------- */
typedef struct { V3 p, n; float u, v; int b0, b1; float w; } Vt;
typedef struct { Vt *v; int nv, *t, nt; } Me;
typedef struct { float x, y, w, h; } Rc;
static const Rc RT = {0, 0, .50f, .44f}, RA[2] = {{.50f, 0, .25f, .36f}, {.75f, 0, .25f, .36f}}, RL[2] = {{0, .44f, .25f, .40f}, {.25f, .44f, .25f, .40f}}, RH = {.50f, .36f, .50f, .28f}, RG = {.50f, .64f, .30f, .20f}, RF = {.80f, .64f, .20f, .20f}, RN = {.50f, .84f, .30f, .06f};
#define PAD .006f
typedef struct { V3 a, b, X, Z; } Ring; /* 一圈：圆心附近的轴，X、Z 是圈平面的两个方向 */
static float part_ray(int kind, int side, V3 o, V3 d) { /* 只看这一部分自己有多粗，防止射线跑到旁边的部件上 */
  float t = 0; for (int i = 0; i < 90; i++) { V3 p = add(o, mul(d, t)); float q = kind == 0 ? torsoD(p, .02f) : limbD(p, kind == 1 ? (side ? RUA : LUA) : (side ? RTH : LTH), kind == 1 ? .076f : .108f, kind == 1 ? .062f : .080f, kind == 1 ? .040f : .052f, .02f); if (fabsf(q) < .0008f) break; t -= q * .55f; } /* 椭球的距离是近似值，走过头了会退回来 */
  return t;
}
static int vert(Me *m, Vt v) { m->v = realloc(m->v, (m->nv + 1) * sizeof(Vt)); m->v[m->nv] = v; return m->nv++; }
static void face(Me *m, int a, int b, int c) { m->t = realloc(m->t, (m->nt + 1) * 12); int q[3] = {a, b, c}; memcpy(m->t + m->nt * 3, q, 12); m->nt++; }
static void quads(Me *m, int base, int seg, int ring, int flip) { for (int r = 0; r < ring; r++) for (int s = 0; s < seg; s++) { int a = base + r * (seg + 1) + s, b = a + 1, c = a + seg + 1, d = c + 1; if (flip) face(m, a, c, b), face(m, b, c, d); else face(m, a, b, c), face(m, b, d, c); } }
static V3 dirAt(V3 X, V3 Z, V3 Y, float an, float el) { return norm(add(mul(add(mul(X, sinf(an)), mul(Z, cosf(an))), cosf(el)), mul(Y, sinf(el)))); }
#define CAP .075f /* 上臂根部是以肩关节为圆心的球面，胳膊怎么抬都和躯干接得上 */
#define CAPT .15f
/* 布料管子。kind 0 躯干 1 手臂 2 腿 */
static void tube(Me *m, int kind, int side, int seg, int ring) {
  Rc R = kind == 0 ? RT : kind == 1 ? RA[side] : RL[side]; int base = m->nv, a0 = kind == 1 ? (side ? RUA : LUA) : side ? RTH : LTH;
  for (int r = 0; r <= ring; r++) {
    float t = (float)r / ring, yy = 9, el = 0; V3 o, X, Z, Y = B[CHE].y; int b0, b1; float w;
    if (kind == 0) {
      /* 从裆部到领口，沿盆骨、脊柱、胸三段 */
      float y = mixf(-.155f, .37f, fminf(1, t / .60f)); /* 相对盆骨原点沿脊柱的长度 */
      el = fmaxf(0, t - .60f) / .40f * 1.17f; /* 胸口以上圆心不再上移，射线逐圈抬高，肩膀才有足够的点 */
      float q = y < .11f ? 0 : y < .28f ? 1 : 2; const Fr *f = &B[(int)q]; o = q < 1 ? toW(&B[PEL], v3(0, y, .005f)) : q < 2 ? toW(&B[SPI], v3(0, y - .11f, .005f)) : toW(&B[CHE], v3(0, y - .28f, .008f));
      float k0 = sst(.02f, .18f, y), k1 = sst(.19f, .37f, y); X = f->x; Z = norm(mix3(mix3(B[PEL].z, B[SPI].z, k0), B[CHE].z, k1));
      if (y < .20f) b0 = PEL, b1 = SPI, w = k0; else b0 = SPI, b1 = CHE, w = k1;
    } else {
      float L1 = kind == 1 ? UPA : THI, L2 = kind == 1 ? FOA : SHI, y = kind == 1 ? mixf(0, L1 + L2 - .012f, fmaxf(0, t - CAPT) / (1 - CAPT)) : mixf(-.02f, L1 + L2 - .02f, t); /* 关节附近圈加密 */
      float c = L1, s = (L1 + L2) * .5f; { float z = y - c; y = c + z * (.70f + .30f * fminf(1, fabsf(z) / s)); if (kind == 1) y = fmaxf(y, 0); } if (r == ring) y = L1 + L2 - .012f; if (kind == 1 && t < CAPT) y = -CAP * cosf(t / CAPT * PI / 2); if (kind == 2 && r == 0) y = -.02f; yy = y;
      const Fr *f0 = &B[a0], *f1 = &B[a0 + 1]; float k = sst(L1 - .075f, L1 + .075f, y);
      V3 pa = toW(f0, v3(0, -y, 0)), pb = toW(f1, v3(0, -(y - L1), 0)); o = y < L1 ? pa : pb; o = mix3(o, mix3(pa, pb, k), .35f * (1 - fabsf(2 * k - 1)));
      X = norm(mix3(f0->x, f1->x, k)); Z = norm(mix3(f0->z, f1->z, k)); b0 = a0; b1 = a0 + 1; w = k;
      if (y < .14f && kind == 2) { b0 = PEL; b1 = a0; w = sst(-.03f, .13f, y); }
    }
    for (int s = 0; s <= seg; s++) {
      float u = (float)s / seg, an = (u + (kind == 0 ? 0 : 0)) * 2 * PI; V3 d = dirAt(X, Z, Y, an, el); /* u=0 在背后 */
      float own = part_ray(kind, side, o, d), lim = own + .030f, sum = 0; int n = 0;
      for (int k = -1; k <= 1; k++) { float a2 = an + k * PI / seg * .5f; V3 e = dirAt(X, Z, Y, a2, el); float h = hit(add(o, mul(e, lim + .02f)), mul(e, -1), lim, 1, 0, 0, 0); if (h > 0) { float rr = lim + .02f - h; if (rr < lim) sum += rr * (k ? 1 : 2), n += k ? 1 : 2; } }
      float rad = n ? sum / n : lim - .032f; if (rad < lim - .055f) rad = lim - .034f;
      if (kind == 2 && yy < .07f) rad = fminf(rad, own * mixf(.62f, 1, sst(-.03f, .05f, yy))); /* 根部藏在躯干里，别跟着躯干的布鼓出去 */
      if (kind == 1 && yy < .10f) rad = mixf(yy < 0 ? sqrtf(fmaxf(0, CAP * CAP - yy * yy)) : CAP, fminf(rad, own), sst(.02f, .10f, yy));
      if (kind == 1 && yy < .26f) rad = fminf(rad, own * 1.10f); /* 腋下的布别拉成一片翅膀 */
      if (kind == 0 && r == 0) rad *= .25f;
            if (kind == 0) { /* 袖窿：侧面收进上臂根部的球里 */
        V3 g = toL(&B[CHE], add(o, mul(d, rad))); float k = mixf(.30f, .182f, sst(-.02f, .08f, g.y)) - .022f * sst(.19f, .24f, g.y);
        if (fabsf(g.x) > k) rad *= k / fabsf(g.x);
      }
      Vt v = {add(o, mul(d, rad)), d, R.x + PAD + u * (R.w - 2 * PAD), R.y + PAD + t * (R.h - 2 * PAD), b0, b1, w}; vert(m, v);
    }
  }
  quads(m, base, seg, ring, kind != 0);
}
/* 从中心向外照的球面网格：头盔 */
static float march(float (*f)(V3), V3 o, V3 d, float mx) { float t = mx; for (int i = 0; i < 60; i++) { float q = f(add(o, mul(d, t))); if (q < .0006f) break; t -= q * .9f; if (t < 0) return 0; } return t; }
static float hD(V3 p) { return helmD(p, 0); }
static void helmet(Me *m, int seg, int ring) {
  int base = m->nv; V3 c = v3(0, .140f, -.018f);
  for (int r = 0; r <= ring; r++) for (int s = 0; s <= seg; s++) {
    float t = (float)r / ring, u = (float)s / seg, th = mixf(.0f, 2.62f, t), an = u * 2 * PI; V3 d = v3(sinf(an) * sinf(th), cosf(th), cosf(an) * sinf(th));
    float rad = march(hD, c, d, .24f); V3 p = add(c, mul(d, rad));
    if (r == ring) p = v3(p.x * .78f, p.y + .012f, (p.z - c.z) * .78f + c.z);
    Vt v = {toW(&B[HEA], p), toW(&B[HEA], d), RH.x + PAD + u * (RH.w - 2 * PAD), RH.y + PAD + t * (RH.h - 2 * PAD), HEA, HEA, 0}; vert(m, v);
  }
  quads(m, base, seg, ring, 1);
}
static void neck(Me *m, int seg) {
  int base = m->nv; for (int r = 0; r <= 1; r++) for (int s = 0; s <= seg; s++) { float u = (float)s / seg, an = u * 2 * PI; V3 d = v3(sinf(an), 0, cosf(an)), p = add(v3(0, r ? -.05f : .07f, r ? .004f : -.006f), mul(d, r ? .074f : .066f)); Vt v = {toW(&B[HEA], p), d, RN.x + PAD + u * (RN.w - 2 * PAD), RN.y + PAD + r * (RN.h - 2 * PAD), CHE, HEA, r ? .15f : .9f}; vert(m, v); }
  quads(m, base, seg, 1, 1);
}
static V3 handW(int side, V3 p) { if (!side) p.x = -p.x; return toW(&B[side ? RHA : LHA], p); }
static void hpipe(Me *m, int side, const V3 *c, const float *r0, const float *rz, int n, int seg, Rc R, V3 up, int cap) {
  int base = m->nv, hb = side ? RHA : LHA;
  for (int r = 0; r < n + cap; r++) {
    int k = r < n ? r : n - 1; V3 y = norm(sub(c[k > 0 ? k - 1 : 0], c[k < n - 1 ? k + 1 : n - 1])), x = norm(cross(y, up)), z = cross(x, y); V3 o = r < n ? c[k] : add(c[k], mul(y, -r0[k] * .7f));
    for (int s = 0; s <= seg; s++) { float u = (float)s / seg, an = u * 2 * PI, q = r < n ? 1 : .45f; V3 d = add(mul(x, sinf(an) * r0[k]), mul(z, cosf(an) * rz[k])); V3 p = add(o, mul(d, q)); Vt v = {handW(side, p), d, R.x + .003f + u * (R.w - .006f), R.y + .003f + (float)r / (n + cap - 1) * (R.h - .006f), hb, hb, 0}; if (c[0].y > .03f && r == 0) { v.b0 = side ? RFA : LFA; v.w = .5f; } vert(m, v); }
  }
  quads(m, base, seg, n + cap - 1, side ? 1 : 0);
}
static void hand(Me *m, int side, int lod) {
  Rc R = {RG.x, RG.y, RG.w * .4f, RG.h};
  if (lod < 2) {
    V3 c[5] = {v3(0, .040f, 0), v3(0, .008f, 0), v3(-.002f, -.030f, 0), v3(-.002f, -.075f, .0f), v3(-.003f, -.098f, .001f)}; float a[5] = {.037f, .033f, .0205f, .0185f, .010f}, b[5] = {.037f, .033f, .043f, .044f, .040f};
    hpipe(m, side, c, a, b, 5, lod ? 6 : 10, R, v3(0, 0, 1), 0);
  }
  if (lod == 0) for (int f = 0; f < 5; f++) { float r = f == 4 ? .0150f : f == 3 ? .0112f : .0126f, q[4] = {r, r, r * .95f, r * .85f}; Rc F = {RG.x + RG.w * (.4f + .12f * f), RG.y, RG.w * .12f, RG.h}; hpipe(m, side, FG[f], q, q, 4, 6, F, f == 4 ? v3(1, 0, 0) : v3(0, 0, 1), 1); }
  else { V3 c[4] = {v3(0, lod == 2 ? .03f : -.080f, .001f), v3(-.008f, -.122f, 0), v3(-.036f, -.138f, 0), v3(-.054f, -.126f, 0)}; float a[4] = {.014f, .013f, .012f, .010f}, b[4] = {.040f, .040f, .038f, .034f}; if (lod == 2) a[0] = b[0] = .034f, a[1] = .02f; Rc F = {RG.x + RG.w * .4f, RG.y, RG.w * .12f, RG.h}; hpipe(m, side, c, a, b, 4, lod == 2 ? 4 : 5, F, v3(0, 0, 1), 0); if (lod == 1) { float q[3] = {.014f, .014f, .011f}; V3 t[3] = {FG[4][0], FG[4][1], FG[4][3]}; Rc F2 = {RG.x + RG.w * .88f, RG.y, RG.w * .12f, RG.h}; hpipe(m, side, t, q, q, 3, 4, F2, v3(1, 0, 0), 0); } }
}
static void shoe(Me *m, int side, int seg, int ring) {
  const Fr *f = &B[side ? RFO : LFO]; int fb = side ? RFO : LFO, base = m->nv;
  for (int r = 0; r <= ring; r++) for (int s = 0; s <= seg; s++) { /* 沿脚长方向的一圈圈，圆心在脚背下面 */
    float t = (float)r / ring, u = (float)s / seg, an = u * 2 * PI, z = mixf(.078f, -.208f, t); z += (t < .5f ? -1 : 1) * .0f; V3 o = v3(0, -.050f, z), d = v3(sinf(an), cosf(an), 0); /* u=0 朝上 */
    float rad = r == 0 || r == ring ? .004f : march(shoeD, o, d, .16f); V3 p = add(o, mul(d, rad)); if (p.y > .05f) p.y = .05f;
    Vt v = {toW(f, p), d, RF.x + PAD + u * (RF.w - 2 * PAD), RF.y + PAD + t * (RF.h - 2 * PAD), fb, fb, 0}; vert(m, v);
  }
  quads(m, base, seg, ring, 0);
}
static void normals(Me *m) {
  for (int i = 0; i < m->nv; i++) m->v[i].n = v3(0, 0, 0);
  for (int t = 0; t < m->nt; t++) { int *q = m->t + t * 3; V3 a = m->v[q[0]].p, n = cross(sub(m->v[q[1]].p, a), sub(m->v[q[2]].p, a)); for (int e = 0; e < 3; e++) m->v[q[e]].n = add(m->v[q[e]].n, n); }
  for (int i = 0; i < m->nv; i++) for (int j = i + 1; j < m->nv && j < i + 60; j++) if (len(sub(m->v[i].p, m->v[j].p)) < 1e-6f) { V3 s = add(m->v[i].n, m->v[j].n); m->v[i].n = m->v[j].n = s; }
  for (int i = 0; i < m->nv; i++) m->v[i].n = norm(m->v[i].n);
}
static void model(Me *m, int lod) {
  static const int S[3][8] = {{20, 20, 12, 17, 14, 17, 26, 18}, {12, 10, 8, 9, 8, 9, 14, 9}, {8, 6, 5, 6, 5, 5, 8, 6}}; const int *q = S[lod];
  tube(m, 0, 0, q[0], q[1]); for (int e = 0; e < 2; e++) tube(m, 1, e, q[2], q[3]), tube(m, 2, e, q[4], q[5]), hand(m, e, lod), shoe(m, e, lod == 0 ? 12 : lod == 1 ? 7 : 5, lod == 0 ? 9 : lod == 1 ? 5 : 3);
  helmet(m, q[6], q[7]); neck(m, lod == 0 ? 12 : 6);
  normals(m);
}
/* ---------- 烘焙 ---------- */
static int TS = 1024; static uint8_t *Tn, *Tm; static Me M0;
static float seam(float d) { return sst(.0028f, .0008f, fabsf(d)); }
static float *Hq; /* 布料额外的高度细节：接缝、拉链、口袋、护膝 */
static V3 hemi(V3 n, int i, int N) { float u = (i + .5f) / N, a = i * 2.399963f, r = sqrtf(u); V3 t = norm(fabsf(n.y) < .9f ? cross(n, v3(0, 1, 0)) : cross(n, v3(1, 0, 0))), b = cross(n, t); return add(add(mul(t, r * cosf(a)), mul(b, r * sinf(a))), mul(n, sqrtf(1 - u))); }
/* 赛服图案。q 是布料静止时的位置。r 撞色，g 深色，h 凸起高度 */
static void suit(V3 q, int kind, int side, float *r, float *g, float *h, float *gl) {
  V3 c = toL(&B[CHE], q), s = toL(&B[SPI], q), pl = toL(&B[PEL], q); *r = *g = *h = *gl = 0;
  if (kind == 0) {
    float yk = c.y - (c.z < 0 ? .112f : .128f) + .16f * fabsf(c.x); /* 肩部育克 */
    *r = sst(-.002f, .002f, yk); *h -= .0014f * seam(yk);
    float bar = yk + .030f; *r = fmaxf(*r, sst(.0065f, .0050f, fabsf(bar)));
    if (c.z < 0 && c.y < .23f) { float z = fabsf(c.x); *h += .0016f * sst(.011f, .008f, z); *h -= .0012f * seam(z - .012f); if (z < .0035f) *h -= .0012f; } /* 门襟 */
    *h -= .0010f * seam(fabsf(c.x) - .150f + .25f * fmaxf(0, -c.y)) * (c.z > -.02f && c.z < .06f);
    float w = fabsf(s.y + .010f); if (w < .024f) { *h += .0022f * sst(.024f, .020f, w); *g = sst(.024f, .021f, w); if (fabsf(s.x) < .026f && s.z < 0) *h += .002f, *gl = .8f; } /* 腰带 */
    if (c.z < 0) { float x = fabsf(c.x) - .080f, y = c.y + .005f, e = fmaxf(fabsf(x) - .036f, fabsf(y) - .034f); *h += .0010f * sst(.002f, -.001f, e); *h -= .0010f * seam(e); } /* 胸袋 */
    if (c.y > .205f) { *h += .0012f; *g = fmaxf(*g, .0f); *r = 1; }
  } else if (kind == 1) {
    int a = side ? RUA : LUA; V3 u = toL(&B[a], q), f = toL(&B[a + 1], q); int lo = along(q, J[a], J[a + 1]) > 1; V3 l = lo ? f : u; float out = (side ? 1 : -1) * l.x; float y = lo ? UPA - f.y : -u.y;
    float an = atan2f(l.z, out); /* 0 朝外 */
    *r = fmaxf(sst(.36f, .33f, fabsf(an)), sst(.070f, .066f, y)); *h -= .0010f * sst(.05f, .07f, y) * (seam((fabsf(an) - .345f) * .055f));
    if (lo && y > UPA + FOA * .86f) *g = sst(UPA + FOA * .855f, UPA + FOA * .865f, y), *h += .0012f;
    float el = lo ? f.y : 9; (void)el; if (l.z > 0 && fabsf(y - UPA) < .075f) { float e = sqrtf((y - UPA) * (y - UPA) / .0056f + l.x * l.x / .0014f); *h += .0010f * sst(1.03f, .97f, e); *h -= .0010f * seam((e - 1) * .04f); } /* 肘部加固 */
  } else {
    int a = side ? RTH : LTH; V3 u = toL(&B[a], q), f = toL(&B[a + 1], q); int lo = along(q, J[a], J[a + 1]) > 1; V3 l = lo ? f : u; float out = (side ? 1 : -1) * l.x, y = lo ? THI - f.y : -u.y, an = atan2f(l.z, out);
    *r = sst(.25f, .225f, fabsf(an)) * sst(.06f, .10f, y); *h -= .0010f * seam((fabsf(an) - .24f) * .08f); *h -= .0010f * seam((fabsf(fabsf(an) - PI)) * .06f);
    if (l.z < 0) { float e = fmaxf(fabsf(y - THI - .005f) / .088f, fabsf(l.x) / .054f); e = mixf(e, sqrtf((y - THI - .005f) * (y - THI - .005f) / .0085f + l.x * l.x / .0034f), .6f); float k = sst(1.03f, .97f, e); if (k > 0) { *g = k; *h += .0050f * k + .0014f * k * (fabsf(sinf((y - THI) * 95)) - .5f); *gl = .25f * k; } } /* 护膝 */
    if (y > THI + SHI * .93f) *h += .0014f;
    float px = fmaxf(fabsf(y - .235f) - .075f, fabsf(an) - .75f); if (!lo) { *h += .0012f * sst(.003f, -.002f, px); *h -= .0012f * seam(px); } /* 侧袋 */
  }
}
typedef struct { int t0, t1; } Job;
static float hOf(int ti, float bu, float bv, int kind, int side, float *r, float *g, float *gl) { int *q = T3 + ti * 3; V3 a = add(add(mul(P0[q[0]], 1 - bu - bv), mul(P0[q[1]], bu)), mul(P0[q[2]], bv)); float h; suit(a, kind, side, r, g, &h, gl); return h; }
static void texel(int x, int y, const int *q, float a, float b, float c, int kind, int side) {
  Vt *v0 = &M0.v[q[0]], *v1 = &M0.v[q[1]], *v2 = &M0.v[q[2]]; V3 p = add(add(mul(v0->p, a), mul(v1->p, b)), mul(v2->p, c)), n = norm(add(add(mul(v0->n, a), mul(v1->n, b)), mul(v2->n, c)));
  float du1 = v1->u - v0->u, dv1 = v1->v - v0->v, du2 = v2->u - v0->u, dv2 = v2->v - v0->v, det = du1 * dv2 - du2 * dv1; V3 e1 = sub(v1->p, v0->p), e2 = sub(v2->p, v0->p);
  if (fabsf(det) < 1e-12f || len(cross(e1, e2)) < 1e-9f) return; /* 极点处压扁的三角形没有切线，留给打包时填 */
  V3 T = mul(sub(mul(e1, dv2), mul(e2, dv1)), 1 / det), Bt = mul(sub(mul(e2, du1), mul(e1, du2)), 1 / det); T = norm(sub(T, mul(n, dot(T, n)))); Bt = norm(sub(Bt, mul(n, dot(Bt, n))));
  V3 hn = n, hp = p; float r = 0, g = 0, gl = 0, ao = 1;
  if (kind <= 2) {
    int ti; float bu, bv, d = hit(add(p, mul(n, .045f)), mul(n, -1), .095f, 1, &ti, &bu, &bv);
    if (d > 0) {
      int *t = T3 + ti * 3; hn = norm(add(add(mul(Nn[t[0]], 1 - bu - bv), mul(Nn[t[1]], bu)), mul(Nn[t[2]], bv))); hp = add(p, mul(n, .045f - d));
      float h0 = hOf(ti, bu, bv, kind, side, &r, &g, &gl), e = .0011f, r2, g2, l2; /* 细节高度的斜率 */
      int tj; float cu, cv; float dx = hit(add(add(p, mul(T, e)), mul(n, .045f)), mul(n, -1), .095f, 1, &tj, &cu, &cv), hx = dx > 0 ? hOf(tj, cu, cv, kind, side, &r2, &g2, &l2) : h0;
      float dy = hit(add(add(p, mul(Bt, e)), mul(n, .045f)), mul(n, -1), .095f, 1, &tj, &cu, &cv), hy = dy > 0 ? hOf(tj, cu, cv, kind, side, &r2, &g2, &l2) : h0;
      hn = norm(sub(hn, add(mul(T, clampf((hx - h0) / e, -.9f, .9f)), mul(Bt, clampf((hy - h0) / e, -.9f, .9f)))));
      if (fmaxf(h0 - hx, h0 - hy) < -.0005f) ao *= .8f;
    } else { float h; suit(p, kind, side, &r, &g, &h, &gl); }
    int N = 40, k = 0; for (int i = 0; i < N; i++) { V3 dd = hemi(hn, i, N); float t = hit(add(hp, mul(hn, .003f)), dd, .16f, 0, 0, 0, 0); if (t < 0) k += 4; else k += t > .08f ? 2 : t > .03f ? 1 : 0; } ao *= mixf(.18f, 1, k / (4.f * N));
    if (kind == 1) { /* 上臂根部朝里的一侧静止时贴着躯干，抬手才露出来，不留下挤在一起的褶和黑影 */
      const Fr *f = &B[side ? RUA : LUA]; V3 l = toL(f, p); float w = sst(.15f, .06f, -l.y) * sst(.45f, -.25f, (side ? 1 : -1) * l.x / (sqrtf(l.x * l.x + l.z * l.z) + 1e-6f));
      w = fmaxf(w, sst(.01f, -.02f, -l.y)); hn = norm(mix3(hn, n, w)); ao = mixf(ao, .80f, w);
    }
  } else {
    const Fr *f = kind == 3 || kind == 6 ? &B[HEA] : kind == 4 ? &B[side ? RHA : LHA] : &B[side ? RFO : LFO]; V3 l = toL(f, p), ln = v3(dot(n, f->x), dot(n, f->y), dot(n, f->z)); int mir = kind == 4 && !side; if (mir) l.x = -l.x, ln.x = -ln.x;
#define SD(q) (kind == 3 ? helmD(q, 0) : kind == 4 ? handD(q) : kind == 5 ? shoeD(q) : neckD(q))
    V3 o = add(l, mul(ln, .010f)); float t = 0; for (int i = 0; i < 40; i++) { float d = SD(sub(o, mul(ln, t))); if (d < .0003f || t > .024f) break; t += d; } if (t > .024f) t = .010f; l = sub(o, mul(ln, t));
    float e = kind == 3 ? .0016f : .0010f; V3 G = v3(SD(add(l, v3(e, 0, 0))) - SD(sub(l, v3(e, 0, 0))), SD(add(l, v3(0, e, 0))) - SD(sub(l, v3(0, e, 0))), SD(add(l, v3(0, 0, e))) - SD(sub(l, v3(0, 0, e)))); G = norm(G);
    float oc = 0; for (int i = 1; i <= 4; i++) oc += fmaxf(0, i * .008f - SD(add(l, mul(G, i * .008f)))) / (i * .008f); ao = clampf(1 - oc * .28f, .2f, 1);
    if (kind == 3) { int m; helmD(l, &m); V3 c = sub(l, v3(0, .140f, -.018f)); g = m == 1 ? 1 : 0; gl = m == 2 ? 1 : m == 0 ? .55f : .2f; if (m == 2) g = 1; float st = fabsf(c.x); if (m == 0) r = fmaxf(sst(.030f, .028f, st) - sst(.021f, .019f, st) + sst(.012f, .010f, st), sst(.0f, .003f, -(c.y + .055f + .3f * c.z))); if (l.y < .03f && len(v3(c.x, 0, c.z)) < .098f) g = 1, ao *= .35f, gl = 0; }
    if (kind == 4) { g = 1; gl = .12f + (l.x > .008f && l.y < -.06f ? .3f : 0); if (fabsf(l.y - .012f) < .012f) g = .0f, r = 1; G = norm(add(G, mul(v3(vn(mul(l, 260)) - .5f, vn(mul(l, 250)) - .5f, vn(mul(l, 270)) - .5f), .5f))); }
    if (kind == 5) { g = 1; gl = l.y < -.066f ? .05f : .3f; if (fabsf(l.y + .060f) < .0035f) g = 0, r = 1; }
    if (kind == 6) { g = 1; G = norm(add(G, v3(0, .35f * sinf(l.y * 700), 0))); }
    if (mir) G.x = -G.x; hn = add(add(mul(f->x, G.x), mul(f->y, G.y)), mul(f->z, G.z));
  }
  float nx = dot(hn, T), ny = dot(hn, Bt), nz = dot(hn, n); if (nz < .12f) { nx *= .8f; ny *= .8f; } float L = sqrtf(nx * nx + ny * ny); if (L > .97f) nx *= .97f / L, ny *= .97f / L;
  int i = (y * TS + x) * 4; Tn[i] = (nx * .5f + .5f) * 255 + .5f; Tn[i + 1] = (ny * .5f + .5f) * 255 + .5f; Tn[i + 2] = clampf(ao, 0, 1) * 255; Tn[i + 3] = 255;
  Tm[i] = clampf(r, 0, 1) * 255; Tm[i + 1] = clampf(g, 0, 1) * 255; Tm[i + 2] = clampf(gl, 0, 1) * 255; Tm[i + 3] = 255;
}
static int nextT = 0; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER; static int range[32][3], nR = 0;
static void *bakeT(void *_) {
  (void)_; for (;;) {
    pthread_mutex_lock(&mu); int t = nextT++; pthread_mutex_unlock(&mu); if (t >= M0.nt) return 0; int kind = -1, side = 0; for (int i = 0; i < nR; i++) if (t < range[i][0]) { kind = range[i][1]; side = range[i][2]; break; }
    if ((kind == 4 || kind == 5) && !side) continue; /* 左右手脚共用一块贴图 */
    int *q = M0.t + t * 3; float ux[3], vy[3]; for (int e = 0; e < 3; e++) ux[e] = M0.v[q[e]].u * TS - .5f, vy[e] = M0.v[q[e]].v * TS - .5f;
    float D = (ux[1] - ux[0]) * (vy[2] - vy[0]) - (ux[2] - ux[0]) * (vy[1] - vy[0]); if (fabsf(D) < 1e-6f) continue;
    int x0 = floorf(fminf(ux[0], fminf(ux[1], ux[2]))) - 1, x1 = ceilf(fmaxf(ux[0], fmaxf(ux[1], ux[2]))) + 1, y0 = floorf(fminf(vy[0], fminf(vy[1], vy[2]))) - 1, y1 = ceilf(fmaxf(vy[0], fmaxf(vy[1], vy[2]))) + 1;
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < TS && y < TS) { float b = ((x - ux[0]) * (vy[2] - vy[0]) - (ux[2] - ux[0]) * (y - vy[0])) / D, c = ((ux[1] - ux[0]) * (y - vy[0]) - (x - ux[0]) * (vy[1] - vy[0])) / D, a = 1 - b - c; float e = -1e-4f; if (a < e || b < e || c < e) continue; texel(x, y, q, a, b, c, kind, side); }
  }
}
int main(int c, char **v) {
  if (c > 2) TS = atoi(v[2]);
  bind(); fingers(); cloth(); accel();
  char f[512]; FILE *o;
  if (getenv("OBJ")) { snprintf(f, 512, "%s/cloth.obj", v[1]); o = fopen(f, "w"); for (int i = 0; i < nP; i++) fprintf(o, "v %.4f %.4f %.4f\n", P[i].x, P[i].y, P[i].z); for (int t = 0; t < nT; t++) fprintf(o, "f %d %d %d\n", T3[t * 3] + 1, T3[t * 3 + 1] + 1, T3[t * 3 + 2] + 1); fclose(o); }
  /* 最细一档，同时记下每段三角形属于哪个部件 */
#define SEG(k, s, call) { call; range[nR][0] = M0.nt; range[nR][1] = k; range[nR][2] = s; nR++; }
  SEG(0, 0, tube(&M0, 0, 0, 20, 20)) for (int e = 0; e < 2; e++) { SEG(1, e, tube(&M0, 1, e, 12, 17)) SEG(2, e, tube(&M0, 2, e, 14, 17)) SEG(4, e, hand(&M0, e, 0)) SEG(5, e, shoe(&M0, e, 12, 9)) }
  SEG(3, 0, helmet(&M0, 26, 18)) SEG(6, 0, neck(&M0, 12)) normals(&M0);
  snprintf(f, 512, "%s/crew.bin", v[1]); o = fopen(f, "wb");
  int nb = NB; fwrite(&nb, 4, 1, o); for (int i = 0; i < NB; i++) fwrite(&B[i], sizeof(Fr), 1, o);
  for (int l = 0; l < 3; l++) { Me m = {0}; if (l) model(&m, l); else m = M0; fwrite(&m.nv, 4, 1, o); fwrite(&m.nt, 4, 1, o); fwrite(m.v, sizeof(Vt), m.nv, o); fwrite(m.t, 12, m.nt, o); printf("第 %d 档 %d 点 %d 面\n", l, m.nv, m.nt); }
  fclose(o);
  Tn = calloc(TS * TS, 4); Tm = calloc(TS * TS, 4); pthread_t t[4]; for (int i = 0; i < 4; i++) pthread_create(&t[i], 0, bakeT, 0); for (int i = 0; i < 4; i++) pthread_join(t[i], 0);
  snprintf(f, 512, "%s/crew_n.raw", v[1]); o = fopen(f, "wb"); fwrite(Tn, 4, TS * TS, o); fclose(o); snprintf(f, 512, "%s/crew_m.raw", v[1]); o = fopen(f, "wb"); fwrite(Tm, 4, TS * TS, o); fclose(o);
  return 0;
}
