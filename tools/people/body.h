/* 人体建模的公共部分：向量、有向距离场的基本形、两段肢体的反算。crowd.c 和 crew.c 共用。
   坐标：x 向右，y 向上，人面朝 -z，单位米。 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V3;
#define PI 3.14159265f
static inline V3 v3(float x, float y, float z) { V3 a = {x, y, z}; return a; }
static inline V3 add(V3 a, V3 b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V3 sub(V3 a, V3 b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V3 mul(V3 a, float k) { return v3(a.x * k, a.y * k, a.z * k); }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross(V3 a, V3 b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float len(V3 a) { return sqrtf(dot(a, a)); }
static inline V3 norm(V3 a) { float l = len(a); return l > 1e-9f ? mul(a, 1 / l) : v3(0, 1, 0); }
static inline V3 mix3(V3 a, V3 b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float sst(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
/* 坐标架：列向量是局部轴在世界里的方向 */
typedef struct { V3 o, x, y, z; } Fr;
static inline V3 toL(const Fr *f, V3 p) { p = sub(p, f->o); return v3(dot(p, f->x), dot(p, f->y), dot(p, f->z)); }
static inline V3 toW(const Fr *f, V3 p) { return add(f->o, add(mul(f->x, p.x), add(mul(f->y, p.y), mul(f->z, p.z)))); }
static Fr frame(V3 o, float yaw, float pitch, float roll) { /* 先侧倾，再俯仰（正数向前弯），再转向 */
  float cy = cosf(yaw), sy = sinf(yaw), cp = cosf(pitch), sp = sinf(pitch), cr = cosf(roll), sr = sinf(roll);
  V3 X = v3(cr, sr, 0), Y = v3(-sr, cr, 0), Z = v3(0, 0, 1);
#define RX(v) v3(v.x, v.y *cp + v.z * sp, -v.y * sp + v.z * cp)
#define RY(v) v3(v.x *cy + v.z * sy, v.y, -v.x * sy + v.z * cy)
  X = RX(X); Y = RX(Y); Z = RX(Z);
  X = RY(X); Y = RY(Y); Z = RY(Z);
  Fr f = {o, X, Y, Z};
  return f;
}
static inline float smin(float a, float b, float k) {
  float h = fmaxf(k - fabsf(a - b), 0) / k;
  return fminf(a, b) - h * h * k * .25f;
}
static inline float ell(V3 p, V3 r) {
  float k0 = sqrtf(p.x * p.x / (r.x * r.x) + p.y * p.y / (r.y * r.y) + p.z * p.z / (r.z * r.z));
  float k1 = sqrtf(p.x * p.x / (r.x * r.x * r.x * r.x) + p.y * p.y / (r.y * r.y * r.y * r.y) + p.z * p.z / (r.z * r.z * r.z * r.z));
  return k1 < 1e-6f ? -fminf(r.x, fminf(r.y, r.z)) : k0 * (k0 - 1) / k1;
}
static inline float box(V3 p, V3 b, float r) {
  float x = fabsf(p.x) - b.x + r, y = fabsf(p.y) - b.y + r, z = fabsf(p.z) - b.z + r;
  float ox = fmaxf(x, 0), oy = fmaxf(y, 0), oz = fmaxf(z, 0);
  return sqrtf(ox * ox + oy * oy + oz * oz) + fminf(fmaxf(x, fmaxf(y, z)), 0) - r;
}
static inline float cone(V3 p, V3 a, V3 b, float r0, float r1) { /* 两头粗细不同的圆头柱，近似 */
  V3 ab = sub(b, a), ap = sub(p, a);
  float h = clampf(dot(ap, ab) / (dot(ab, ab) + 1e-9f), 0, 1);
  return len(sub(ap, mul(ab, h))) - mixf(r0, r1, h);
}
/* 值噪声 */
static inline float hs(int x, int y, int z) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return ((h ^ (h >> 16)) & 0xffffff) / 16777215.f;
}
static float vn(V3 p) {
  int x = (int)floorf(p.x), y = (int)floorf(p.y), z = (int)floorf(p.z);
  float fx = p.x - x, fy = p.y - y, fz = p.z - z;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
#define L2(a, b, t) ((a) + ((b) - (a)) * (t))
  return L2(L2(L2(hs(x, y, z), hs(x + 1, y, z), fx), L2(hs(x, y + 1, z), hs(x + 1, y + 1, z), fx), fy),
            L2(L2(hs(x, y, z + 1), hs(x + 1, y, z + 1), fx), L2(hs(x, y + 1, z + 1), hs(x + 1, y + 1, z + 1), fx), fy), fz);
}
/* 两段肢体：从 a 到 t，长 l1、l2，关节朝 pole 方向弯。返回中间关节，够不着时把 t 拉近 */
static V3 ik(V3 a, V3 *t, float l1, float l2, V3 pole) {
  V3 d = sub(*t, a);
  float D = len(d), m = (l1 + l2) * .999f;
  if (D > m) { d = mul(d, m / D); D = m; *t = add(a, d); }
  float mn = fabsf(l1 - l2) + .02f;
  if (D < mn) { d = mul(d, mn / (D + 1e-6f)); D = mn; *t = add(a, d); }
  V3 u = mul(d, 1 / D);
  float c = (l1 * l1 + D * D - l2 * l2) / (2 * D), h = sqrtf(fmaxf(l1 * l1 - c * c, 0));
  V3 q = sub(pole, mul(u, dot(pole, u)));
  return add(a, add(mul(u, c), mul(norm(q), h)));
}
