# 细节层：9 层 512x512 可无缝平铺的 (法线x, 法线y, 高度)。全部程序生成。
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
N=512;yy,xx=np.mgrid[0:N,0:N]/N;rng=np.random.default_rng(5)
def fft_noise(lo,hi,p=0.,ax=1.,seed=0):
    r=np.random.default_rng(seed);f=np.fft.fft2(r.normal(size=(N,N)));k=np.fft.fftfreq(N)*N;kx,ky=np.meshgrid(k,k);q=np.sqrt((kx*ax)**2+(ky/ax)**2);m=(q>lo)*(q<hi)*np.where(q>0,q,1)**p;o=np.real(np.fft.ifft2(f*m));return (o-o.mean())/(o.std()+1e-9)
g=lambda a,s:gaussian_filter(a,s,mode='wrap')
def cells(n,j=.9,seed=1):
    r=np.random.default_rng(seed);P=(np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+.5+(r.random((n*n,2))-.5)*j)/n;from scipy.spatial import cKDTree;t=cKDTree(P%1,boxsize=1);d,i=t.query(np.stack([xx,yy],-1).reshape(-1,2),k=2);return d[:,0].reshape(N,N)*n,d[:,1].reshape(N,N)*n
def out(h,k):
    """h 高度(0..1)，k 法线强度"""
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*k;l=np.sqrt(dx*dx+dy*dy+1);return np.stack([-dx/l*.5+.5,-dy/l*.5+.5,np.clip(h,0,1)],-1)
nz=lambda a:(a-a.min())/(a.max()-a.min())
L=[]
L.append(out(np.clip(.5+.10*g(fft_noise(2,14,-.6,seed=1),1)+.05*fft_noise(30,120,seed=2),0,1),3.)) # 漆面橘皮
# 2x2 斜纹碳布，8 束；每束内部有纤维方向的细纹
t=8;x,y=xx*t,yy*t;i,j=np.floor(x).astype(int),np.floor(y).astype(int);fx,fy=x-i-.5,y-j-.5;warp=((i+j)%4)<2
def tow(u,v,ph):return (1-(2*abs(u))**3*.75)*(.72+.28*np.cos((v+ph)*np.pi/2))
pw=((j+i)%4)-.5;pf=((j+i)%4)-2.5
H=np.where(warp,tow(fx,fy,pw),tow(fy,fx,pf));fa=np.repeat(rng.random((1,N)),N,0);fb=np.repeat(rng.random((N,1)),N,1);H=H*.90+.10*np.where(warp,fa,fb);C=out(g(H,.6),9.);tone=np.where(warp,.80,.28);C[...,2]=np.clip(tone*.75+.25*H,0,1);L.append(C)
d1,d2=cells(34,.95);L.append(out(np.clip(nz(np.minimum(.5,(d2-d1)))*.8+.2*nz(fft_noise(40,150,seed=4)),0,1),5.)) # 橡胶皮纹
# 针织
k=40;u=xx*k;v=yy*k*.8;loop=np.abs(np.sin(np.pi*(u+.18*np.sin(2*np.pi*v))))**.7*(.65+.35*np.cos(2*np.pi*(v+np.abs((u%1)-.5)*1.4)));L.append(out(g(np.clip(loop*.85+.08*fft_noise(60,200,seed=6),0,1),.7),4.))
# 赛服：斜纹织物 + 绗缝菱格
w=np.sin(2*np.pi*(xx*56+yy*56))*.5+.5;w=w*(.7+.3*np.sin(2*np.pi*yy*112));q=np.minimum(abs(((xx+yy)*3)%1-.5),abs(((xx-yy)*3)%1-.5));qs=np.exp(-(q/.018)**2);h=np.clip(.35+.16*w+.10*nz(fft_noise(1,7,-.8,seed=8))+.16*np.minimum(q*4,1)**.6-.16*qs,0,1);L.append(out(g(h,.6),6.))
L.append(out(np.clip(.5+.16*fft_noise(50,200,seed=9)+.05*fft_noise(8,40,seed=10),0,1),1.6)) # 塑料细纹
br=fft_noise(4,250,0,.05,seed=11);sc=np.zeros((N,N))
for _ in range(46):
    a=rng.random()*np.pi;c=rng.random(2);le=rng.random()*.22+.03;s=np.linspace(0,le,500);X=((c[0]+np.cos(a)*s)*N).astype(int)%N;Y=((c[1]+np.sin(a)*s)*N).astype(int)%N;sc[Y,X]=1
L.append(out(np.clip(.55+.06*br+.05*fft_noise(20,90,seed=12)-.5*g(sc,.6),0,1),2.2)) # 金属：拉丝 + 划痕
d1,_=cells(60,1.,3);L.append(out(np.clip(.6-.35*np.exp(-(d1/.32)**2)+.10*fft_noise(20,160,seed=13)+.10*nz(fft_noise(1,6,-.6,seed=14)),0,1),3.)) # 泡棉/麂皮
u=(xx+yy)*20;v=(xx-yy)*20;a=((np.floor(u)+np.floor(v))%2)<1;h=np.where(a,np.sin(np.pi*(u%1))*(.75+.25*np.sin(2*np.pi*v*3)),np.sin(np.pi*(v%1))*(.75+.25*np.sin(2*np.pi*u*3)));L.append(out(g(np.clip(h*.9,0,1),.8),5.)) # 编织套管
A=np.concatenate([np.clip(q,0,1) for q in L],0);im=Image.fromarray((A*255+.5).astype(np.uint8));im.save('out/tex/detail_hi.webp',quality=88,method=6)
lo=np.concatenate([np.asarray(Image.fromarray((np.clip(q,0,1)*255+.5).astype(np.uint8)).resize((256,256),Image.LANCZOS)) for q in L],0);Image.fromarray(lo).save('out/tex/detail_lo.webp',quality=86,method=6)
import os;print(os.path.getsize('out/tex/detail_hi.webp')//1024,os.path.getsize('out/tex/detail_lo.webp')//1024)
Image.fromarray((np.concatenate([np.concatenate(L[r*3:r*3+3],1) for r in range(3)],0)*255).astype(np.uint8)).resize((1200,1200)).save('out/detail_preview.jpg')
