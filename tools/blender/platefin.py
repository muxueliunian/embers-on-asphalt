# EXR -> 贴图：lit(伽马编码) / nr(法线八面体+粗糙度) / alb，并向外扩边
import OpenEXR,numpy as np,sys,json,os
from PIL import Image
from scipy.ndimage import distance_transform_edt
def go(id,part,tag,scale):
    f=OpenEXR.File(f'out/pl_{id}_{part}.exr');ch={};[ch.update(f.channels(i)) for i in range(len(f.parts))]
    if not hasattr(go,'p'):print(list(ch.keys()));go.p=1
    def get(k):
        for n in ch:
            if k in n:return n
    def rgb(k):
        n=[x for x in ch if k in x]
        if len(n)==1 and ch[n[0]].pixels.ndim==3:return ch[n[0]].pixels[...,:].astype(np.float32)
        o=[ch[x].pixels.astype(np.float32) for s in('R','G','B','X','Y','Z','A') for x in n if x.endswith('.'+s)];return np.stack(o,-1)
    C=rgb('Combined');A=C[...,3:4];C=C[...,:3]/np.maximum(A,1e-3);Nn=rgb('Normal')[...,:3];Al=rgb('Diffuse Color')[...,:3];Rg=rgb('rough');Rg=Rg[...,0] if Rg.ndim==3 else Rg
    m=A[...,0]>.5;ix=distance_transform_edt(~m,return_distances=False,return_indices=True);C=np.where(m[...,None],C,C[tuple(ix)]);fill=lambda x:x[tuple(ix)]
    a1=np.maximum(A,1e-3);Nn=fill(Nn/ a1);Al=fill(Al/a1);Rg=fill(Rg/a1[...,0])
    # Blender 世界 -> 游戏坐标
    n=np.stack([Nn[...,0],Nn[...,2],-Nn[...,1]],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-6
    if part=='wheel':
        t=json.load(open(f'out/geo_{id}.json'))['sw'][3];c,s=np.cos(-t),np.sin(-t);n=np.stack([n[...,0],n[...,1]*c-n[...,2]*s,n[...,1]*s+n[...,2]*c],-1) # 盘局部
    d=abs(n).sum(-1,keepdims=True);o=n/d;ne=o[...,2]<0;ox=np.where(ne,(1-abs(o[...,1]))*np.sign(o[...,0]+1e-9),o[...,0]);oy=np.where(ne,(1-abs(o[...,0]))*np.sign(o[...,1]+1e-9),o[...,1])
    mx=float(max(.25,np.percentile(C[m],99.7)));lit=np.clip(C/mx,0,1)**(1/2.2);nr=np.stack([ox*.5+.5,oy*.5+.5,np.clip(Rg,0,1)],-1)
    rng=np.random.default_rng(0)
    def save(x,k,q,sub):
        im=Image.fromarray(np.clip(x*255+rng.random(x.shape),0,255).astype(np.uint8));W=im.width
        for t2,sz in tag:
            w=round(W*sz*sub);w-=w%4;h=round(im.height*w/W);h-=h%4;i=im.resize((w,h),Image.LANCZOS) if w!=W else im;fn=f'out/tex/{id}_{part}_{k}_{t2}.webp';i.save(fn,quality=q,method=5)
    os.makedirs('out/tex',exist_ok=True);save(lit,'lit',90,1);save(nr,'nr',88,1 if part=='wheel' else .75);save(np.clip(Al,0,1)**(1/2.2),'alb',82,.5)
    print(id,part,C.shape,'mx',mx,{k:os.path.getsize(f'out/tex/{id}_{part}_{k}_{tag[0][0]}.webp')//1024 for k in('lit','nr','alb')});return mx
if __name__=='__main__':
    tags=[(a.split(':')[0],float(a.split(':')[1])) for a in sys.argv[2:]];M=json.load(open('out/plate_meta.json')) if os.path.exists('out/plate_meta.json') else {}
    for id in sys.argv[1].split(','):
        M[id]={p:go(id,p,tags,1) for p in('tub','wheel')}
    json.dump(M,open('out/plate_meta.json','w'))
