/* 看台观众：每人按三个朝向渲染成小图，输出两张图集的原始数据。
   用法 crowd 输出目录 [每边超采样] [只画第几个]
   out/crowd_c.raw 颜色和轮廓，out/crowd_n.raw 法线 xy 和染色遮罩，out/crowd.json 每个人的裁剪范围和标签 */
#include "body.h"
#include <pthread.h>
enum { SKIN, HAIR, TINT, PANTS, SHOE, HAT, GLASS, MISC, WHITE, NM };
typedef struct { int g, m, fr, t; V3 a, b; float r0, r1, k; } Prim; /* g 混合组，fr 坐标架，t 类型 0 柱 1 椭球 2 盒子 */
typedef struct {
  Prim P[110]; int n, ng; Fr F[8];
  float cut[24][5]; /* 每个混合组的切面：坐标架里的平面 n·p<d 才保留，[4] 是坐标架，<0 没有 */
  float fold[24]; V3 col[NM]; float y0; int wet, kind; V3 bc; float bk[24];
  float stripe, beard, sc; int lines; unsigned seed;
} Per;
static float rn(unsigned *s) { *s = *s * 1664525u + 1013904223u; return ((*s >> 8) & 0xffffff) / 16777216.f; }
static void P(Per *q, int g, int m, int fr, int t, V3 a, V3 b, float r0, float r1, float k) {
  Prim p = {g, m, fr, t, a, b, r0, r1, k};
  q->P[q->n++] = p;
  if (g >= q->ng) q->ng = g + 1;
}
#define CN(g, m, a, b, r0, r1, k) P(q, g, m, 0, 0, a, b, r0, r1, k)
#define EL(g, m, fr, c, r, k) P(q, g, m, fr, 1, c, r, 0, 0, k)
#define BX(g, m, fr, c, r, rd, k) P(q, g, m, fr, 2, c, r, rd, 0, k)
static float map(const Per *q, V3 p, int *mat, int *grp) {
  float D[24]; int M[24]; float MB[24]; V3 L[8]; char has[8] = {0};
  for (int i = 0; i < q->ng; i++) D[i] = 9, MB[i] = 9, M[i] = 0;
  for (int i = 0; i < q->n; i++) {
    const Prim *r = &q->P[i];
    V3 l = p;
    if (r->fr) { if (!has[r->fr]) { L[r->fr] = toL(&q->F[r->fr], p); has[r->fr] = 1; } l = L[r->fr]; }
    float d = r->t == 0 ? cone(l, r->a, r->b, r->r0, r->r1) : r->t == 1 ? ell(sub(l, r->a), r->b) : box(sub(l, r->a), r->b, r->r0);
    if (d < MB[r->g]) MB[r->g] = d, M[r->g] = r->m;
    D[r->g] = D[r->g] > 8 ? d : smin(D[r->g], d, r->k);
  }
  float best = 9;
  for (int i = 0; i < q->ng; i++) {
    float d = D[i];
    if (d > 8) continue;
    if (q->cut[i][4] >= 0) { int f = (int)q->cut[i][4]; V3 l = f ? toL(&q->F[f], p) : p; d = fmaxf(d, q->cut[i][0] * l.x + q->cut[i][1] * l.y + q->cut[i][2] * l.z - q->cut[i][3]); }
    if (q->fold[i] > 0 && d < .06f) {
      V3 s = v3(p.x * 13 + q->seed % 97, p.y * 17, p.z * 13);
      float w = vn(v3(p.x * 5 + 9, p.y * 5, p.z * 5)) * 3.2f;
      float a = vn(v3(s.x + s.y * .55f + w, s.y - s.x * .4f, s.z)), b = vn(v3(s.x * 2.1f - s.y + w, s.y * 2.3f, s.z * 2.f));
      d += q->fold[i] * ((1 - fabsf(2 * a - 1)) * -1.f + .5f + .45f * (b - .5f));
    }
    if (d < best) { best = d; if (mat) *mat = M[i], *grp = i; }
  }
  return best;
}
static V3 nrm(const Per *q, V3 p, float e) {
  V3 n = v3(0, 0, 0);
  static const float K[4][3] = {{1, -1, -1}, {-1, -1, 1}, {-1, 1, -1}, {1, 1, 1}};
  for (int i = 0; i < 4; i++) { V3 k = v3(K[i][0], K[i][1], K[i][2]); n = add(n, mul(k, map(q, add(p, mul(k, e)), 0, 0))); }
  return norm(n);
}
/* ---------- 造一个人 ---------- */
enum { SIT_LAP, SIT_LEAN, SIT_CROSS, SIT_PHONE, SIT_CLAP, SIT_CHIN, SIT_POINT, SIT_DRINK, ST_UP_A, ST_UP_B, ST_CLAP, ST_PHONE, ST_HIP, ST_FIST_A, ST_FIST_B, SIT_BINO, SIT_UMB, ST_LOOK };
static V3 hex(int h) { float c[3] = {(h >> 16 & 255) / 255.f, (h >> 8 & 255) / 255.f, (h & 255) / 255.f}; for (int i = 0; i < 3; i++) c[i] = powf(c[i], 2.2f); return v3(c[0], c[1], c[2]); }
typedef struct { int pose, sex, build, hair, hat, top, glass, bottom, skin; float age; int wet; unsigned seed; } Spec;
/* sex 0 男 1 女；build 0 瘦 1 中 2 壮/胖 3 小孩；hair 0 短 1 长 2 盘发 3 卷 4 光头 5 马尾；hat 0 无 1 棒球帽 2 反戴 3 渔夫帽 4 毛线帽 5 耳罩；
   top 0 短袖 1 卫衣 2 夹克 3 背心 4 长袖衬衫 5 雨披 6 雨衣；bottom 0 牛仔 1 短裤 2 黑裤 3 卡其 */
static void make(Per *q, const Spec *s) {
  memset(q, 0, sizeof *q);
  for (int i = 0; i < 24; i++) q->cut[i][4] = -1;
  unsigned r = s->seed * 7919u + 17u;
  q->seed = s->seed;
  int kid = s->build == 3, sit = s->pose <= SIT_DRINK || s->pose == SIT_BINO || s->pose == SIT_UMB;
  float H = kid ? .74f : (s->sex ? .94f : 1.f) * (.965f + .07f * rn(&r)), fat = s->build == 0 ? .90f : s->build == 1 ? 1.f : s->build == 2 ? 1.17f : .92f, wsh = s->sex ? .9f : 1.f;
  float lean = s->pose == SIT_LEAN || s->pose == SIT_CHIN ? .52f : s->pose == SIT_CROSS ? -.10f : sit ? .08f + .1f * rn(&r) : .05f, tw = (rn(&r) - .5f) * .3f, roll = (rn(&r) - .5f) * .10f;
  V3 pel = v3(0, sit ? .43f + .10f * H : .955f * H, sit ? .06f : 0);
  q->F[3] = frame(pel, 0, sit ? -.15f + lean * .4f : 0, 0);
  V3 ch = add(pel, v3(sinf(roll) * .2f, cosf(lean) * .335f * H, -sinf(lean) * .335f * H));
  q->F[2] = frame(ch, tw, lean * 1.15f, roll);
  Fr *C = &q->F[2];
  V3 nk = toW(C, v3(0, .205f * H, .012f));
  float hs2 = kid ? .96f : s->sex ? .95f : 1.f; /* 头几乎不随身高变 */
  float hy = tw * .5f + (rn(&r) - .5f) * .5f, hp = -.06f + (rn(&r) - .5f) * .2f;
  V3 hd = add(nk, v3(-sinf(hy) * -.0f, .118f * hs2 + .012f, -.022f - .05f * sinf(lean * .8f)));
  q->F[1] = frame(hd, hy, hp, (rn(&r) - .5f) * .16f);
  /* 头 */
  float a = hs2;
  EL(0, SKIN, 1, v3(0, .028f * a, .012f * a), v3(.074f * a, .092f * a, .094f * a), .03f);
  EL(0, SKIN, 1, v3(0, -.045f * a, -.022f * a), v3((s->sex ? .052f : .058f) * a, .072f * a, .068f * a), .035f);
  EL(0, SKIN, 1, v3(0, -.095f * a, -.062f * a), v3(.026f * a, .02f * a, .022f * a), .03f);
  P(q, 0, SKIN, 1, 0, v3(0, .012f, -.086f * a), v3(0, -.026f, -.104f * a), .008f, .013f, .018f);
  EL(0, SKIN, 1, v3(0, .030f, -.076f * a), v3(.052f, .012f, .02f), .02f);
  for (int e = -1; e <= 1; e += 2) EL(0, SKIN, 1, v3(e * .076f * a, -.012f, .012f), v3(.011f, .030f, .019f), .008f);
  CN(0, SKIN, add(nk, v3(0, -.04f, .01f)), add(hd, v3(0, -.05f, .02f)), .056f * (s->sex ? .86f : 1) * (kid ? .8f : 1), .050f * (s->sex ? .86f : 1) * (kid ? .8f : 1), .03f);
  /* 头发 */
  if (s->hair != 4) {
    float t = s->hair == 3 ? .030f : s->hair == 0 ? .010f : .014f;
    EL(1, HAIR, 1, v3(0, .034f * a, .018f * a), v3(.074f * a + t, .092f * a + t, .094f * a + t), .02f);
    q->fold[1] = s->hair == 3 ? .020f : .006f;
    float *c = q->cut[1]; c[0] = 0; c[1] = -.62f; c[2] = -.78f; c[3] = s->hair ? .012f : .006f; c[4] = 1;
    if (s->hair == 1 || s->hair == 5) {
      if (s->hair == 1) { for (int e = -1; e <= 1; e += 2) P(q, 2, HAIR, 1, 0, v3(e * .055f, .05f, .03f), v3(e * .070f, -.19f, .035f), .045f, .034f, .05f); EL(2, HAIR, 1, v3(0, -.06f, .072f), v3(.080f, .15f, .045f), .04f); }
      else P(q, 2, HAIR, 1, 0, v3(0, .04f, .125f), v3(.01f, -.13f, .135f), .032f, .018f, .02f);
      q->fold[2] = .008f;
    }
    if (s->hair == 2) EL(2, HAIR, 1, v3(0, .10f, .085f), v3(.045f, .042f, .045f), .02f);
  }
  /* 帽子、耳罩、墨镜 */
  if (s->hat == 1 || s->hat == 2) {
    float f = s->hat == 1 ? -1 : 1;
    EL(3, HAT, 1, v3(0, .050f * a, .014f * a), v3(.086f * a, .088f * a, .106f * a), .01f);
    float *c = q->cut[3]; c[1] = -1; c[3] = -.042f; c[4] = 1;
    BX(4, HAT, 1, v3(0, .046f, f * (.128f) * a + .008f), v3(.066f, .0055f, .055f), .005f, .02f);
    BX(4, HAT, 1, v3(0, .040f, f * (.150f) * a + .008f), v3(.050f, .0055f, .040f), .005f, .02f);
  } else if (s->hat == 3) {
    EL(3, HAT, 1, v3(0, .05f, .012f), v3(.088f, .085f, .105f), .02f);
    float *c = q->cut[3]; c[1] = -1; c[3] = -.030f; c[4] = 1;
    EL(4, HAT, 1, v3(0, .040f, .008f), v3(.128f, .022f, .142f), .02f);
    c = q->cut[4]; c[1] = -1; c[3] = -.026f; c[4] = 1;
  } else if (s->hat == 4) {
    EL(3, HAT, 1, v3(0, .046f, .016f), v3(.086f, .102f, .105f), .02f);
    float *c = q->cut[3]; c[1] = -.93f; c[2] = -.36f; c[3] = -.022f; c[4] = 1;
    q->fold[3] = .006f; EL(4, HAT, 1, v3(0, .158f, .02f), v3(.024f, .024f, .024f), .01f);
  }
  if (s->hat == 5 || s->hat == 2) { /* 隔音耳罩 */
    if (s->hat == 5) for (int e = -1; e <= 1; e += 2) {
      EL(5, MISC, 1, v3(e * .092f, -.008f, .01f), v3(.024f, .042f, .034f), .01f);
      P(q, 5, MISC, 1, 0, v3(e * .096f, .02f, .01f), v3(e * .06f, .125f, .01f), .007f, .008f, .01f);
      P(q, 5, MISC, 1, 0, v3(e * .06f, .125f, .01f), v3(0, .146f, .01f), .008f, .008f, .01f);
    }
  }
  if (s->glass) { for (int e = -1; e <= 1; e += 2) { EL(6, GLASS, 1, v3(e * .032f, .004f, -.088f * a), v3(.029f, .021f, .012f), .008f); P(q, 6, GLASS, 1, 0, v3(e * .058f, .010f, -.080f), v3(e * .080f, .006f, .005f), .0035f, .0035f, .004f); } }
  /* 躯干 */
  float th = s->top == 1 || s->top == 2 || s->top == 6 ? .020f : s->top == 5 ? .035f : s->top == 3 ? .004f : .010f, belly = s->build == 2 ? .05f : s->build == 1 ? .012f : 0;
  float sw = .172f * wsh * H * (fat > 1 ? 1.05f : 1);
  int tg = 8;
  EL(tg, TINT, 2, v3(0, .02f * H, .005f), v3((.150f * wsh * fat + th) * H, (.185f + th) * H, (.103f * fat + th) * H), .07f);
  EL(tg, TINT, 2, v3(0, -.16f * H, -.012f - belly * .5f), v3((.132f * fat * (s->sex ? .92f : 1) + th) * H, .16f * H, (.100f * fat + th + belly) * H), .09f);
  EL(tg, TINT, 3, v3(0, .015f, -.005f - belly * .3f), v3((.155f * fat * (s->sex ? 1.05f : 1) + th) * H, .135f * H, (.112f * fat + th + belly * .5f) * H), .09f);
  P(q, tg, TINT, 2, 0, v3(-sw * .82f, .128f * H, .008f), v3(sw * .82f, .128f * H, .008f), .056f * H + th * .6f, .056f * H + th * .6f, .07f);
  if (s->sex && !kid) for (int e = -1; e <= 1; e += 2) EL(tg, TINT, 2, v3(e * .070f * H, .0f, -.078f * H * fat), v3(.066f, .064f, .055f), .05f);
  if (s->top == 1) { EL(tg, TINT, 2, v3(0, .185f * H, .080f), v3(.105f, .055f, .060f), .03f); }
  if (s->top == 2 || s->top == 4 || s->top == 6) { P(q, 9, TINT, 2, 0, v3(-.055f, .20f * H, -.03f), v3(.055f, .20f * H, -.03f), .026f, .026f, .03f); EL(9, TINT, 2, v3(0, .205f * H, .03f), v3(.072f, .035f, .055f), .03f); }
  q->fold[tg] = s->top == 5 ? .017f : th > .012f ? .013f : .009f;
  q->fold[9] = .003f;
  { float *c = q->cut[tg]; c[1] = -1; c[2] = sit ? .35f : 0; c[3] = (s->top == 5 ? .60f : s->top == 1 ? .06f : .085f) * H; c[4] = 3; } /* 下摆 */
  /* 手臂 */
  V3 hL, hR, pL = v3(-.8f, -.7f, .5f), pR = v3(.8f, -.7f, .5f);
  float j = (rn(&r) - .5f) * .05f;
#define CW(x, y, z) toW(C, mul(v3(x, y, z), H))
  switch (s->pose) {
    case SIT_LAP: hL = v3(-.10f, .57f * H + .06f, -.24f); hR = v3(.09f + j, .57f * H + .06f, -.25f); break;
    case SIT_LEAN: hL = v3(-.05f, .60f, -.47f); hR = v3(.05f, .61f, -.46f); break;
    case SIT_CROSS: hL = CW(.15f, -.05f, -.17f); hR = CW(-.14f, -.02f, -.20f); pL = v3(-.8f, -.9f, 0); pR = v3(.8f, -.9f, 0); break;
    case SIT_PHONE: case ST_PHONE: hL = CW(-.06f, .22f, -.36f); hR = CW(.06f, .22f, -.36f); pL = v3(-.7f, -1, 0); pR = v3(.7f, -1, 0); break;
    case SIT_CLAP: case ST_CLAP: hL = CW(-.035f, .08f, -.30f); hR = CW(.045f, .09f, -.30f); pL = v3(-1, -.6f, .2f); pR = v3(1, -.6f, .2f); break;
    case SIT_CHIN: hL = v3(-.06f, .60f, -.40f); hR = add(hd, v3(.02f, -.125f, -.085f)); pR = v3(.3f, -1, -.2f); break;
    case SIT_POINT: hL = v3(-.10f, .61f, -.24f); hR = CW(.34f, .16f, -.46f); break;
    case SIT_DRINK: hL = v3(-.10f, .61f, -.24f); hR = CW(.12f, .10f, -.30f); break;
    case ST_UP_A: hL = CW(-.30f, .56f, -.06f); hR = CW(.27f, .60f, -.08f); pL = v3(-1, .1f, .2f); pR = v3(1, .1f, .2f); break;
    case ST_UP_B: hL = CW(-.22f, .60f, -.12f); hR = CW(.34f, .54f, -.04f); pL = v3(-1, .1f, .2f); pR = v3(1, .1f, .2f); break;
    case ST_HIP: hL = CW(-.20f, -.26f, -.02f); hR = CW(.19f, -.26f, -.02f); pL = v3(-1, 0, .5f); pR = v3(1, 0, .5f); break;
    case ST_FIST_A: hL = CW(-.22f, -.12f, -.22f); hR = CW(.24f, .58f, -.10f); pR = v3(1, .2f, .3f); break;
    case ST_FIST_B: hL = CW(-.20f, -.08f, -.25f); hR = CW(.26f, .38f, -.22f); pR = v3(1, -.3f, .4f); break;
    case SIT_BINO: hL = add(hd, v3(-.055f, -.005f, -.135f)); hR = add(hd, v3(.055f, -.005f, -.135f)); pL = v3(-1, -.7f, 0); pR = v3(1, -.7f, 0); break;
    case SIT_UMB: hL = v3(-.10f, .61f, -.24f); hR = CW(.13f, .10f, -.22f); break;
    default: hL = CW(-.22f, -.36f, -.05f); hR = CW(.22f, -.36f, -.08f);
  }
  float ar = (s->sex ? .86f : 1) * (kid ? .8f : 1) * mixf(1, fat, .6f), ua = .285f * H, fa = .25f * H;
  for (int e = -1; e <= 1; e += 2) {
    V3 sh = toW(C, v3(e * sw, .122f * H, .008f)), t = e < 0 ? hL : hR, el = ik(sh, &t, ua, fa, e < 0 ? pL : pR);
    V3 dir = norm(sub(t, el));
    int ag = e < 0 ? 10 : 11, sg = e < 0 ? 12 : 13;
    int lng = s->top == 1 || s->top == 2 || s->top == 4 || s->top == 6;
    CN(sg, SKIN, sh, el, .048f * ar, .040f * ar, .02f);
    CN(sg, SKIN, el, t, .040f * ar, .026f * ar, .02f);
    { /* 手：掌、并拢的四指、分开的拇指；举手时手掌朝前摊开，手指略张 */
      int up = s->pose >= ST_UP_A && s->pose <= ST_FIST_B && dir.y > .5f, fist = up && (s->pose >= ST_FIST_A || e > 0);
      V3 sd = norm(cross(dir, v3(0, .2f, 1))), w = add(t, mul(dir, .045f * H));
      CN(sg, SKIN, add(w, mul(sd, -.014f)), add(w, mul(sd, .014f)), .030f * ar, .030f * ar, .02f);
      if (fist) CN(sg, SKIN, add(w, add(mul(sd, -.018f), mul(dir, .028f))), add(w, add(mul(sd, .018f), mul(dir, .028f))), .031f * ar, .031f * ar, .02f);
      else for (int f = -1; f <= 1; f++) CN(sg, SKIN, add(w, add(mul(sd, f * .020f), mul(dir, .02f))), add(w, add(mul(sd, f * (up ? .040f : .022f)), mul(dir, (.088f - .012f * f * f) * H))), .013f * ar, .009f * ar, .008f);
      CN(sg, SKIN, w, add(w, add(mul(sd, -e * (up ? .052f : .036f)), mul(dir, .030f * H))), .013f * ar, .010f * ar, .01f);
    }
    if (lng) { CN(tg, TINT, sh, mix3(sh, el, .4f), .054f * ar + th, .054f * ar + th, .05f); CN(ag, TINT, sh, el, .055f * ar + th, .047f * ar + th * .9f, .03f); CN(ag, TINT, el, mix3(el, t, .97f), .047f * ar + th * .9f, .034f * ar + th * .7f, .03f); q->fold[ag] = .012f; }
    else if (s->top == 5) { CN(tg, TINT, sh, mix3(sh, el, .9f), .062f * ar + th, .075f * ar + th, .08f); }
    else if (s->top != 3) { CN(tg, TINT, sh, mix3(sh, el, .35f), .052f * ar + th, .054f * ar + th, .05f); CN(ag, TINT, sh, mix3(sh, el, .66f), .055f * ar + th, .058f * ar + th, .02f); q->fold[ag] = .006f; float *c = q->cut[ag]; V3 u = norm(sub(el, sh)); c[0] = u.x; c[1] = u.y; c[2] = u.z; c[3] = dot(u, mix3(sh, el, .70f)); c[4] = 0; }
    if (e < 0) hL = t; else hR = t;
  }
  /* 雨披：罩住身体和大腿的一整块，连帽 */
  if (s->top == 5) {
    P(q, tg, TINT, 0, 0, add(pel, v3(0, .10f, -.02f)), add(pel, v3(0, -.02f, sit ? -.26f : 0)), .20f * fat, sit ? .17f : .24f, .12f);
    EL(1, TINT, 1, v3(0, .035f, .022f), v3(.100f, .125f, .118f), .02f); q->fold[1] = .008f; q->fold[2] = 0;
    float *c = q->cut[1]; c[0] = 0; c[1] = -.05f; c[2] = -1; c[3] = .052f; c[4] = 1;
    P(q, tg, TINT, 0, 0, add(nk, v3(0, -.02f, .01f)), add(hd, v3(0, -.05f, .035f)), .10f, .092f, .06f);
  }
  if (s->top == 6 && s->hat != 1) { EL(1, TINT, 1, v3(0, .035f, .02f), v3(.096f, .118f, .112f), .02f); q->fold[1] = .004f; float *c = q->cut[1]; c[0] = 0; c[1] = -.15f; c[2] = -1; c[3] = .040f; c[4] = 1; }
  /* 腿 */
  float lr = fat * (kid ? .8f : 1);
  for (int e = -1; e <= 1; e += 2) {
    V3 hp2 = toW(&q->F[3], v3(e * .088f * H, -.03f, 0)), ft = sit ? v3(e * (.11f + .06f * rn(&r)), .09f, -.30f - .16f * rn(&r)) : v3(e * .11f, .09f, .02f);
    V3 kn = ik(hp2, &ft, .43f * H, .41f * H, v3(e * .12f, sit ? .8f : 0, -1));
    int lg = 14, m = s->bottom == 1 ? SKIN : PANTS;
    CN(lg, PANTS, hp2, mix3(hp2, kn, s->bottom == 1 ? .86f : 1), .084f * lr * H + .010f, (s->bottom == 1 ? .076f : .062f) * lr * H + .006f, .04f);
    CN(s->bottom == 1 ? 15 : lg, m, s->bottom == 1 ? mix3(hp2, kn, .6f) : kn, kn, .058f * lr, .056f * lr, .02f);
    CN(s->bottom == 1 ? 15 : lg, m, kn, ft, .055f * lr * H, .042f * lr, .02f);
    BX(16, SHOE, 0, add(ft, v3(0, -.045f, -.06f)), v3(.045f, .045f, .13f), .03f, .01f);
  }
  EL(14, PANTS, 3, v3(0, -.035f, .01f), v3(.150f * fat * H, .105f * H, .118f * fat * H), .05f);
  q->fold[14] = .009f;
  /* 手里的东西 */
  if (s->pose == SIT_PHONE || s->pose == ST_PHONE) { V3 c = mix3(hL, hR, .5f); BX(17, MISC, 0, add(c, v3(0, .055f, -.03f)), v3(.078f, .038f, .005f), .004f, .01f); }
  if (s->pose == SIT_DRINK) CN(17, WHITE, add(hR, v3(0, .0f, -.05f)), add(hR, v3(0, .11f, -.05f)), .032f, .038f, .01f);
  if (s->pose == SIT_BINO) for (int e = -1; e <= 1; e += 2) CN(17, MISC, add(hd, v3(e * .034f, .005f, -.115f)), add(hd, v3(e * .038f, .01f, -.21f)), .022f, .030f, .01f);
  if (s->pose == SIT_UMB) {
    V3 g = add(hR, v3(0, .02f, -.05f)); q->F[4] = frame(add(v3(.04f, hd.y + .17f, hd.z - .02f), v3(0, 0, 0)), 0, .12f, .08f);
    CN(17, MISC, g, q->F[4].o, .006f, .006f, .01f);
    EL(18, TINT, 4, v3(0, -.10f, 0), v3(.50f, .26f, .50f), .01f); float *c = q->cut[18]; c[1] = -1; c[3] = 0.0f; c[4] = 4;
  }
  /* 颜色 */
  static const int SK[] = {0xdcb9a0, 0xcaa088, 0xb48a70, 0x8c6350, 0x5f4336, 0xe2c7b4}, HR[] = {0x14100d, 0x2b1c13, 0x4d3420, 0x7a644a, 0x8f8b86, 0x33241b};
  static const int PN[] = {0x2b3a55, 0x4a4f4a, 0x17181b, 0x8a7a5c};
  static const int HT[] = {0x16181d, 0x7e2a28, 0xc9c7c0, 0x232f4a, 0xa8683c, 0x2d2f33, 0x2c4f48, 0x6d7176};
  q->col[SKIN] = hex(SK[s->skin]);
  q->col[HAIR] = hex(s->age > .7f ? 0x9a9691 : HR[(int)(rn(&r) * (s->skin == 3 || s->skin == 4 ? 2 : 6)) % 6]);
  q->col[TINT] = v3(.5f, .5f, .5f);
  q->col[PANTS] = mul(hex(PN[s->bottom == 1 ? 1 + (int)(rn(&r) * 3) : s->bottom]), .8f + .4f * rn(&r));
  q->col[SHOE] = hex(0x3a3a3c); q->col[HAT] = hex(HT[(int)(rn(&r) * 8) % 8]); q->col[GLASS] = hex(0x0d0e11);
  q->col[MISC] = hex(s->hat == 5 ? (rn(&r) < .5f ? 0x23262b : 0x8a3a32) : 0x17181b); q->col[WHITE] = hex(0xd9d7d2);
  if (s->pose == SIT_UMB) q->fold[tg] = .010f;
  q->beard = !s->sex && !kid && rn(&r) < .45f ? .35f + .5f * rn(&r) : 0;
  q->lines = s->top == 0 || s->top == 4 ? (int)(rn(&r) * 4) : 0;
  q->wet = s->wet; q->kind = s->pose;
  q->y0 = sit ? (kid ? .22f : .30f) : s->pose >= ST_UP_A && s->pose <= ST_UP_B || s->pose == ST_FIST_A || s->pose == ST_FIST_B ? (kid ? .42f : .80f) : .56f;
}
/* ---------- 出图 ---------- */
#define CW_ 112
#define CH_ 152
#define COLS 15
#define PXM (CW_ / 1.0f)
static int SS = 4, NV;
static Per *Q; static uint8_t *Tc, *Tn; static int AW, AH; static float (*Box)[4];
static const float YAW[3] = {0, .70f, 1.36f};
static void cell(int v, int y3) {
  const Per *q = &Q[v]; int cx = (v % (COLS / 3)) * 3 + y3, cy = v / (COLS / 3);
  float ps = YAW[y3], el = -.16f; /* 相机在路面上，比看台低，所以略微仰视 */
  V3 F = v3(-sinf(ps) * cosf(el), sinf(el), -cosf(ps) * cosf(el)); /* 从人指向相机；ps>0 时相机在人的右前方看到左脸 */
  F = v3(sinf(ps) * cosf(el), sinf(el), -cosf(ps) * cosf(el));
  V3 up0 = v3(0, 1, 0), R = norm(cross(up0, F)), U = cross(F, R);
  V3 O = v3(0, 0, -.06f);
  for (int py = 0; py < CH_; py++) for (int px = 0; px < CW_; px++) {
    float c[3] = {0}, n[2] = {0}, mk = 0, al = 0, cw = 0;
    for (int s = 0; s < SS * SS; s++) {
      float x = (px + (s % SS + .5f) / SS) / PXM - .5f, y = q->y0 + CH_ / PXM - (py + (s / SS + .5f) / SS) / PXM;
      V3 o = add(add(O, v3(0, y, 0)), add(mul(R, x), mul(F, 1.2f))); /* 图像平面用竖直方向 */
      float t = 0; int m = 0, g = 0, hit = 0;
      for (int i = 0; i < 90 && t < 2.4f; i++) { V3 p = sub(o, mul(F, t)); float d = map(q, p, &m, &g); if (d < .0012f) { hit = 1; break; } t += d * .85f; }
      if (!hit) continue;
      V3 p = sub(o, mul(F, t)), N = nrm(q, p, .0035f), l = toL(&q->F[1], p), cl = toL(&q->F[2], p);
      float ao = 1; { float w = 1, sum = 0; for (int i = 1; i <= 5; i++) { float h = .012f * i * i * .55f; sum += w * fmaxf(0, h - map(q, add(p, mul(N, h)), 0, 0)) / h; w *= .72f; } ao = clampf(1 - sum * .42f, .22f, 1); }
      V3 a = q->col[m]; float mask = m == TINT;
      if (m == SKIN && l.z < 0 && fabsf(l.x) < .075f && l.y > -.125f && l.y < .13f) { /* 脸：眉眼、唇、胡茬、红晕 */
        float ex = fabsf(l.x) - .031f, ey = l.y - .004f;
        a = mul(a, 1 - .72f * sst(.017f, .006f, sqrtf(ex * ex + ey * ey * 4.2f)));
        a = mul(a, 1 - .55f * sst(.022f, .010f, sqrtf(ex * ex * .8f + (l.y - .024f) * (l.y - .024f) * 14)));
        float mo = sst(.026f, .012f, sqrtf(l.x * l.x + (l.y + .062f) * (l.y + .062f) * 9)); a = mix3(a, v3(a.x * .62f, a.y * .36f, a.z * .36f), mo * .8f);
        a = mix3(a, v3(a.x, a.y * .82f, a.z * .8f), .5f * sst(.03f, .0f, fabsf(fabsf(l.x) - .045f) + fabsf(l.y + .025f)));
        float bd = q->beard * sst(-.030f, -.055f, l.y) * (1 - mo); a = mix3(a, mul(q->col[HAIR], 1.5f), bd);
      }
      if (m == HAIR) a = mul(a, .75f + .6f * vn(v3(l.x * 160, l.y * 30, l.z * 160)));
      if (m == TINT) { /* 印花：胸前色块、横条、领口。只调明暗，颜色由游戏里染 */
        float k = 1; int sl = q->lines;
        if (sl == 1 && fabsf(cl.x) < .085f && cl.y > -.09f && cl.y < .055f && cl.z < 0) { int t = q->seed % 3; float e = t == 0 ? fmaxf(fabsf(cl.x) - .050f, fabsf(cl.y - .02f) - .022f) : t == 1 ? sqrtf(cl.x * cl.x + cl.y * cl.y) - .042f : fmaxf(fabsf(cl.x + .06f) - .018f, fabsf(cl.y - .05f) - .012f); k = 1 + .5f * sst(.008f, .0f, e); mask = 1 - .6f * sst(.008f, .0f, e); if (t == 1 && e < -.016f) k = .7f, mask = 1; }
        if (sl == 2 && cl.y > .055f) { k = 1.5f; mask = .35f; }
        if (sl == 3 && fabsf(sinf(cl.y * 62)) < .32f) { k = 1.35f; mask = .3f; }
        if (q->wet) k *= .92f + .3f * vn(v3(p.x * 26, p.y * 9, p.z * 26));
        a = mul(a, k);
        if (q->kind == SIT_UMB && g == 18) { V3 ul = toL(&q->F[4], p); float an = atan2f(ul.x, ul.z) / (2 * PI) * 8; an = fabsf(an - floorf(an + .5f)); a = mul(a, 1 - .45f * sst(.03f, .0f, an)); }
      }
      if (m == PANTS) a = mul(a, .85f + .3f * vn(v3(p.x * 40, p.y * 14, p.z * 40)));
      /* 下面的人被前排挡住天光 */
      float low = sst(-.05f, .5f, p.y - q->y0);
      float sh = (.55f + .45f * ao) * mixf(.72f, 1, low);
      a = mul(a, sh);
      float nx = dot(N, R), ny = N.y;
      c[0] += a.x; c[1] += a.y; c[2] += a.z; n[0] += nx; n[1] += ny; mk += mask; al += 1; cw += 1;
    }
    int i = ((cy * CH_ + py) * AW + cx * CW_ + px) * 4;
    float S2 = SS * SS;
    if (cw > 0) {
      for (int k = 0; k < 3; k++) Tc[i + k] = (uint8_t)(powf(clampf(c[k] / cw, 0, 1), 1 / 2.2f) * 255 + .5f);
      Tn[i] = (uint8_t)((n[0] / cw * .5f + .5f) * 255 + .5f); Tn[i + 1] = (uint8_t)((n[1] / cw * .5f + .5f) * 255 + .5f); Tn[i + 2] = (uint8_t)(mk / cw * 255 + .5f);
      Tn[i + 3] = 255;
    }
    Tc[i + 3] = (uint8_t)(al / S2 * 255 + .5f);
  }
}
static int next = 0; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER; static int only = -1;
static void *work(void *_) { (void)_; for (;;) { pthread_mutex_lock(&mu); int i = next++; pthread_mutex_unlock(&mu); if (i >= NV * 3) return 0; if (only < 0 || i / 3 == only) cell(i / 3, i % 3); } }
int main(int c, char **v) {
  static const Spec S[] = {
#include "crowd_list.h"
  };
  NV = sizeof S / sizeof *S; if (c > 2) SS = atoi(v[2]); if (c > 3) only = atoi(v[3]);
  AW = COLS * CW_; AH = (NV + COLS / 3 - 1) / (COLS / 3) * CH_;
  Q = calloc(NV, sizeof *Q); Tc = calloc(AW * AH, 4); Tn = calloc(AW * AH, 4);
  for (int i = 0; i < NV; i++) make(&Q[i], &S[i]);
  pthread_t t[16]; int nt = 4; for (int i = 0; i < nt; i++) pthread_create(&t[i], 0, work, 0); for (int i = 0; i < nt; i++) pthread_join(t[i], 0);
  char f[512]; FILE *o;
  snprintf(f, 512, "%s/crowd_c.raw", v[1]); o = fopen(f, "wb"); fwrite(Tc, 4, AW * AH, o); fclose(o);
  snprintf(f, 512, "%s/crowd_n.raw", v[1]); o = fopen(f, "wb"); fwrite(Tn, 4, AW * AH, o); fclose(o);
  snprintf(f, 512, "%s/crowd.json", v[1]); o = fopen(f, "w");
  fprintf(o, "{\"w\":%d,\"h\":%d,\"cw\":%d,\"ch\":%d,\"cols\":%d,\"m\":1,\"v\":[", AW, AH, CW_, CH_, COLS);
  for (int i = 0; i < NV; i++) { /* 三个朝向共同的左右、上下边界，按格子的比例 */
    int x0 = CW_, x1 = 0, y0 = CH_, y1 = 0;
    for (int k = 0; k < 3; k++) for (int y = 0; y < CH_; y++) for (int x = 0; x < CW_; x++) if (Tc[(((i / 5) * CH_ + y) * AW + ((i % 5) * 3 + k) * CW_ + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    int hw = CW_ / 2 - x0 > x1 + 1 - CW_ / 2 ? CW_ / 2 - x0 : x1 + 1 - CW_ / 2; hw += 1; if (hw > CW_ / 2) hw = CW_ / 2; y0 = y0 > 0 ? y0 - 1 : 0;
    fprintf(o, "%s[%d,%.2f,%.3f,%.3f,%d]", i ? "," : "", S[i].pose, Q[i].y0, hw / (float)CW_, 1 - y0 / (float)CH_, S[i].wet);
  }
  fprintf(o, "]}\n"); fclose(o);
  printf("%d 人，图集 %dx%d\n", NV, AW, AH);
}
