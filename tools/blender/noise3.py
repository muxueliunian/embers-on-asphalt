import numpy as np, numba as nb
from numba import njit, prange
N=128
rng=np.random.default_rng(5)
def grads(p): 
    g=rng.normal(size=(p,p,p,3)); return (g/np.linalg.norm(g,axis=-1,keepdims=True)).astype(np.float32)
@njit(parallel=True,fastmath=True)
def perlin(N,p,g):
    o=np.zeros((N,N,N),np.float32)
    for i in prange(N):
        for j in range(N):
            for k in range(N):
                x=i*p/N;y=j*p/N;z=k*p/N;xi=int(x);yi=int(y);zi=int(z);fx=x-xi;fy=y-yi;fz=z-zi
                u=fx*fx*fx*(fx*(fx*6-15)+10);v=fy*fy*fy*(fy*(fy*6-15)+10);w=fz*fz*fz*(fz*(fz*6-15)+10);s=0.
                for a in range(2):
                    for b in range(2):
                        for c in range(2):
                            G=g[(xi+a)%p,(yi+b)%p,(zi+c)%p];d=G[0]*(fx-a)+G[1]*(fy-b)+G[2]*(fz-c)
                            s+=d*(u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)
                o[i,j,k]=s
    return o
@njit(parallel=True,fastmath=True)
def worley(N,p,P):
    o=np.zeros((N,N,N),np.float32)
    for i in prange(N):
        for j in range(N):
            for k in range(N):
                x=i*p/N;y=j*p/N;z=k*p/N;xi=int(x);yi=int(y);zi=int(z);m=9.
                for a in range(-1,2):
                    for b in range(-1,2):
                        for c in range(-1,2):
                            q=P[(xi+a)%p,(yi+b)%p,(zi+c)%p];d=(xi+a+q[0]-x)**2+(yi+b+q[1]-y)**2+(zi+c+q[2]-z)**2
                            if d<m:m=d
                o[i,j,k]=max(0.,1-m**.5)
    return o
def W(p): return worley(N,p,rng.random((p,p,p,3)).astype(np.float32))
pf=sum(perlin(N,4*2**i,grads(4*2**i))*.55**i for i in range(5)); pf=(pf-pf.min())/(pf.max()-pf.min())
w=[W(p) for p in (4,8,16,32,64)]
wf=w[0]*.625+w[1]*.25+w[2]*.125
def rm(x,a,b,c,d): return c+(x-a)/(b-a)*(d-c)
r=np.clip(rm(pf,0,1,wf,1),0,1)
g=w[1]*.625+w[2]*.25+w[3]*.125; b=w[2]*.625+w[3]*.25+w[4]*.125
o=np.stack([r,g,b,pf],-1); o=(o-o.min((0,1,2)))/(o.max((0,1,2))-o.min((0,1,2)))
(o*255).astype(np.uint8).tofile('noise.bin'); print(o.mean((0,1,2)))
