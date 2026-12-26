/* 离线遮蔽与可见性。cc -O3 -shared -fPIC -fopenmp ray.c -o ray.so -lm
   ao():  每个点按余弦分布撒射线，返回没被挡住的比例；vis(): 从若干眼位看三角形是否可见 */
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct{float lo[3],hi[3];int l,r,s,n;}Nd;
static Nd*N;static int nn;static const float*T;static int*ix;static float*ce;
static int ax_;static int cmp(const void*a,const void*b){float x=ce[*(int*)a*3+ax_],y=ce[*(int*)b*3+ax_];return x<y?-1:x>y;}
static int bld(int s,int n){int k=nn++;Nd*q=&N[k];for(int a=0;a<3;a++){q->lo[a]=1e9;q->hi[a]=-1e9;}for(int i=s;i<s+n;i++)for(int v=0;v<3;v++)for(int a=0;a<3;a++){float x=T[ix[i]*9+v*3+a];if(x<N[k].lo[a])N[k].lo[a]=x;if(x>N[k].hi[a])N[k].hi[a]=x;}N[k].s=s;N[k].n=n;N[k].l=N[k].r=-1;if(n<=4)return k;int a=0;float m=0;for(int j=0;j<3;j++)if(N[k].hi[j]-N[k].lo[j]>m){m=N[k].hi[j]-N[k].lo[j];a=j;}ax_=a;qsort(ix+s,n,4,cmp);int h=n/2;int l=bld(s,h),r=bld(s+h,n-h);N[k].l=l;N[k].r=r;N[k].n=0;return k;}
void build(const float*t,int n){T=t;free(N);free(ix);free(ce);N=malloc(sizeof(Nd)*(2*n+2));ix=malloc(4*n);ce=malloc(12*n);nn=0;for(int i=0;i<n;i++){ix[i]=i;for(int a=0;a<3;a++)ce[i*3+a]=(t[i*9+a]+t[i*9+3+a]+t[i*9+6+a])/3;}bld(0,n);}
/* 返回最近交点距离；any 时碰到即返回 */
static float hit(const float*o,const float*d,float mx,int any){float iv[3]={1/d[0],1/d[1],1/d[2]};int st[64],sp=0;st[sp++]=0;float best=mx;while(sp){Nd*q=&N[st[--sp]];float a=0,b=best;for(int k=0;k<3;k++){float x=(q->lo[k]-o[k])*iv[k],y=(q->hi[k]-o[k])*iv[k];if(x>y){float z=x;x=y;y=z;}if(x>a)a=x;if(y<b)b=y;}if(!(a<=b))continue;if(q->l>=0){st[sp++]=q->l;st[sp++]=q->r;continue;}
 for(int i=q->s;i<q->s+q->n;i++){const float*t=T+ix[i]*9;float e1[3],e2[3],p[3],s[3],h[3];for(int k=0;k<3;k++){e1[k]=t[3+k]-t[k];e2[k]=t[6+k]-t[k];s[k]=o[k]-t[k];}p[0]=d[1]*e2[2]-d[2]*e2[1];p[1]=d[2]*e2[0]-d[0]*e2[2];p[2]=d[0]*e2[1]-d[1]*e2[0];float D=e1[0]*p[0]+e1[1]*p[1]+e1[2]*p[2];if(fabsf(D)<1e-14f)continue;D=1/D;float u=(s[0]*p[0]+s[1]*p[1]+s[2]*p[2])*D;if(u<0||u>1)continue;h[0]=s[1]*e1[2]-s[2]*e1[1];h[1]=s[2]*e1[0]-s[0]*e1[2];h[2]=s[0]*e1[1]-s[1]*e1[0];float v=(d[0]*h[0]+d[1]*h[1]+d[2]*h[2])*D;if(v<0||u+v>1)continue;float r=(e2[0]*h[0]+e2[1]*h[1]+e2[2]*h[2])*D;if(r>1e-5f&&r<best){best=r;if(any)return best;}}}return best;}
/* 只数朝上的天空（下半球按地面反光 g 计） */
void ao(const float*P,const float*Nr,int n,int rays,float mx,float g,float*out){
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<n;i++){const float*q=Nr+i*3;float t[3]={fabsf(q[0])<.9f,fabsf(q[0])>=.9f,0},b[3];float k=t[0]*q[0]+t[1]*q[1];for(int a=0;a<3;a++)t[a]-=k*q[a];k=1/sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int a=0;a<3;a++)t[a]*=k;b[0]=q[1]*t[2]-q[2]*t[1];b[1]=q[2]*t[0]-q[0]*t[2];b[2]=q[0]*t[1]-q[1]*t[0];float o[3]={P[i*3]+q[0]*.0008f,P[i*3+1]+q[1]*.0008f,P[i*3+2]+q[2]*.0008f};float s=0,w=0;unsigned h=i*2654435761u;float j0=(h>>8&0xffff)/65536.f;
  for(int r=0;r<rays;r++){float u=(r+.5f)/rays,ph=6.2831853f*(r*.61803399f+j0),R=sqrtf(u),x=R*cosf(ph),y=R*sinf(ph),z=sqrtf(1-u);float d[3];for(int a=0;a<3;a++)d[a]=t[a]*x+b[a]*y+q[a]*z+1e-7f;float e=d[1]>0?1:g;w+=1;if(hit(o,d,mx,1)>=mx)s+=e;}out[i]=s/w;}}
void vis(const float*C,int n,const float*E,int m,unsigned char*out){
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<n;i++){out[i]=0;for(int k=0;k<4&&!out[i];k++)for(int e=0;e<m;e++){float d[3],L=0;const float*c=C+(i*4+k)*3;for(int a=0;a<3;a++){d[a]=c[a]-E[e*3+a];L+=d[a]*d[a];}L=sqrtf(L);for(int a=0;a<3;a++)d[a]=d[a]/L+1e-8f;if(hit(E+e*3,d,L+.01f,0)>L-.0016f){out[i]=1;break;}}}}
