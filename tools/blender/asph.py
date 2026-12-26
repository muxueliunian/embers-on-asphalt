import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gf, zoom
from PIL import Image
rng=np.random.default_rng(11);N=2048
def fbm(n,o0,oc,seed,gain=.55):
    r=np.random.default_rng(seed);s=np.zeros((n,n));a=1;t=0
    for i in range(oc):
        p=o0*2**i
        if p>n:break
        g=r.random((p,p));y=np.arange(n)*p/n;x0=np.floor(y).astype(int);f=y-x0;f=f*f*(3-2*f);x1=(x0+1)%p;A=g[x0][:,x0]*(1-f)[None]+g[x0][:,x1]*f[None];B=g[x1][:,x0]*(1-f)[None]+g[x1][:,x1]*f[None];s+=a*(A*(1-f)[:,None]+B*f[:,None]);t+=a;a*=gain
    return s/t
wrap=dict(mode='wrap')
def stones(pitch,k0,seed):
    r=np.random.default_rng(seed);n=int((1/pitch)**2);P=r.random((n,2));T=cKDTree(P,boxsize=1);g=(np.arange(N)+.5)/N;Y,X=np.meshgrid(g,g,indexing='ij');q=np.stack([Y,X],-1).reshape(-1,2);wob=(np.stack([fbm(N,128,3,seed+1),fbm(N,128,3,seed+2)],-1)-.5).reshape(-1,2)*pitch*.7;d,i=T.query((q+wob)%1,k=2,workers=3);return d[:,0].reshape(N,N)/pitch,d[:,1].reshape(N,N)/pitch,i[:,0].reshape(N,N),r.random((n,4))
def normal(h,s):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*s;n=np.stack([-gx,gy,np.ones_like(h)],-1);return n/np.linalg.norm(n,axis=-1,keepdims=True)
def save(a,f,q=90,sizes=((2048,'hi'),(1024,'lo'))):
    im=Image.fromarray(np.clip(a*255+rng.random(a.shape),0,255).astype(np.uint8))
    for s,t in sizes:im.resize((s,s),Image.LANCZOS).save(f'out/tex/{f}_{t}.webp',quality=q,method=5)
import os;os.makedirs('out/tex',exist_ok=True)
# 沥青，一块 2.4 m
d1,d2,i,R=stones(1/300,0,1);e=np.clip((d2-d1)*2.6,0,1);keep=(R[i,0]>.16);top=.55+.45*R[i,1];h=np.where(keep,e**.6*top,.12);e1,e2,j,S=stones(1/620,0,5);h2=np.clip((e2-e1)*2.2,0,1)**.7*(.25+.3*S[j,0]);h=np.maximum(h,h2);h=np.minimum(h,.80+.12*fbm(N,64,4,9)) # 被压平
h=gf(h,.8,**wrap);ex=np.clip((h-.42)*3,0,1)*keep;g=.045+.17*R[i,2]**1.6+.06*R[i,3];tint=np.stack([1+.16*(R[i,3]-.4),np.ones_like(g),1-.18*(R[i,3]-.4)],-1);bit=.030+.018*fbm(N,256,3,3);al=(g[...,None]*tint)*ex[...,None]+bit[...,None]*(1-ex[...,None]);gr=fbm(N,512,2,8);al*=(.82+.36*gr)[...,None]
dust=fbm(N,6,6,21);al=al*(1-.35*dust[...,None])+np.array([.115,.108,.098])*.35*dust[...,None];al*=(1-.45*np.clip(gf(h,5,**wrap)-h,0,1))[...,None]
print('asphalt albedo',al.mean((0,1)));n=normal(h,3.2)
save(np.clip(al/.35,0,1)**(1/2.2),'asp_c');save(np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,h],-1),'asp_n',88)
# 宏观变化：斑块、裂缝、色差（灰度三通道）
c=fbm(N//2,3,8,31);c2=fbm(N//2,9,7,32,.6);c3=fbm(N//2,40,5,33,.6);save(np.stack([(c-.5)*2.2+.5,(c2-.5)*2+.5,(c3-.5)*2+.5],-1),'macro',90,((1024,'hi'),(512,'lo')))
# 混凝土
b=fbm(N,4,9,41,.62);p1,p2,k,Q=stones(1/90,0,43);pit=np.clip(1-(p1/(.10+.16*Q[k,0]))**2,0,1)*(Q[k,1]>.72);hh=.6+.25*(b-.5)-.35*gf(pit,1.0,**wrap)+.05*(fbm(N,300,3,44)-.5);st=fbm(N,5,7,45);streak=gf(fbm(N,90,4,46),(60,1),**wrap);cc=(.36+.22*(b-.5)+.10*(st-.5)+.16*(streak-.5))*(1-.35*gf(pit,1.2,**wrap));cc=cc[...,None]*np.array([1.03,1.,.94]);n=normal(hh,5);save(np.clip(cc,0,1)**(1/2.2),'conc_c',86,((1024,'hi'),(512,'lo')));save(np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,hh],-1),'conc_n',86,((1024,'hi'),(512,'lo')))
# 砂石
a1,a2,i,R=stones(1/110,0,61);e=np.clip((a2-a1)*1.7,0,1)**.5;h=e*(.4+.6*R[i,1]);b1,b2,j,S=stones(1/260,0,62);h=np.maximum(h,np.clip((b2-b1)*1.7,0,1)**.5*.45*(.4+.6*S[j,1]));h=gf(h,1,**wrap);co=np.array([[.42,.35,.26],[.33,.29,.24],[.50,.45,.37],[.28,.25,.22]])[(R[i,2]*4).astype(int)]*(.6+.6*R[i,3])[...,None];co*=np.clip(h*1.6,.15,1)[...,None];n=normal(h,6);save(np.clip(co,0,1)**(1/2.2),'grav_c',86,((1024,'hi'),(512,'lo')));save(np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,h],-1),'grav_n',86,((1024,'hi'),(512,'lo')))
W=Image.new('RGB',(1536,1024))
for q,f in enumerate(['asp_c_hi','asp_n_hi','macro_hi','conc_c_hi','grav_c_hi','grav_n_hi']):W.paste(Image.open(f'out/tex/{f}.webp').crop((0,0,512,512)),(512*(q%3),512*(q//3)))
W.save('out/m.jpg')
