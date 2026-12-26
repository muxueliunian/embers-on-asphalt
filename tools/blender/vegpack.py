from vegfin import *
import json,os
def cell(f,w=None,h=None,gain=1.35):
    C,A,N,D=load(f);m=A>.3;c=fill(C/np.maximum(A,1e-3)[...,None],m);n=fill(N/np.maximum(A,1e-3)[...,None],m);return srgb(c*gain),A,n
def pack(name,files,cw,ch,hi,lo,gain,sharp=1.25):
    W=len(files)*cw;c=np.zeros((ch,W,4),np.uint8);nn=np.zeros((ch,W,3),np.uint8)
    for i,f in enumerate(files):
        a,A,n=cell(f,gain=gain);A=np.clip((A-.5)*sharp+.5,0,1);im=Image.fromarray((np.dstack([a,A])*255).clip(0,255).astype(np.uint8));rgb=im.convert('RGB').resize((cw,ch),Image.LANCZOS);al=im.getchannel('A').resize((cw,ch),Image.LANCZOS);c[:,i*cw:(i+1)*cw,:3]=np.array(rgb);c[:,i*cw:(i+1)*cw,3]=np.array(al);nn[:,i*cw:(i+1)*cw]=np.array(Image.fromarray(((np.stack([n[...,0],n[...,2],-n[...,1]],-1)*.5+.5)*255).clip(0,255).astype(np.uint8)).resize((cw,ch),Image.LANCZOS))
    for t,s in(('hi',hi),('lo',lo)):
        q=(int(W*s),int(ch*s));Image.fromarray(c).resize(q,Image.LANCZOS).save(f'out/tex/{name}_c_{t}.webp',quality=84,alpha_quality=85,method=5,exact=True);Image.fromarray(nn).resize(q,Image.LANCZOS).save(f'out/tex/{name}_n_{t}.webp',quality=70,method=5)
    print(name,[os.path.getsize(f'out/tex/{name}_{k}_{t}.webp')//1024 for k in 'cn' for t in('hi','lo')])
v=lambda k:f'out/veg_{k}.exr'
pack('tree_interlagos',[v('euc_5'),v('oak_4'),v('euc_8'),v('bush_4')],768,1024,1,.4,1.6);pack('tree_silverstone',[v('oak_3'),v('oak_9'),v('pine_1'),v('bush_1')],768,1024,1,.4,1.6);pack('tree_yas',[v('palm_2'),v('palm_6'),v('palm_7')],768,1024,1,.4,1.6)
pack('tuft',[v('tufts_1')],2048,512,1,.5,1.5)
C,A,N,D=load(v("ground_1"));from numpy import stack,clip,uint8,vstack,dstack
c=srgb(C*2.0);Image.fromarray((c*255).clip(0,255).astype(uint8)).save('out/tex/grass_c_hi.webp',quality=88);Image.fromarray((c*255).clip(0,255).astype(uint8)).resize((512,512),Image.LANCZOS).save('out/tex/grass_c_lo.webp',quality=84);n=stack([N[...,0]*.5+.5,N[...,1]*.5+.5,clip(C.mean(-1)/.12,0,1)],-1);I=Image.fromarray((n*255).clip(0,255).astype(uint8));I.save('out/tex/grass_n_hi.webp',quality=82);I.resize((512,512),Image.LANCZOS).save('out/tex/grass_n_lo.webp',quality=80);print('grass',(C*1.35).mean((0,1)))
# 观众：两行一张
for k,fs in(('dry',['crowd_dry1','crowd_dry2']),('wet',['crowd_wet3'])):
    R=[]
    for f in fs:
        a,A,n=cell(v(f),gain=1.5);R.append((dstack([a,A])*255).clip(0,255).astype(uint8))
    I=Image.fromarray(vstack(R));I.save(f'out/tex/crowd_{k}_hi.webp',quality=82,alpha_quality=85,exact=True);I.resize((I.width//2,I.height//2),Image.LANCZOS).save(f'out/tex/crowd_{k}_lo.webp',quality=80,exact=True)
W=Image.new('RGB',(2480,2000),(150,165,180))
y=0
for f in('crowd_dry_hi','crowd_wet_hi','tree_interlagos_c_lo','tree_silverstone_c_lo','tree_yas_c_lo'):
    I=Image.open(f'out/tex/{f}.webp').convert('RGBA');W.paste(I,(0 if y<1488 else (y-1488)*0+ {'tree_interlagos_c_lo':0,'tree_silverstone_c_lo':1240,'tree_yas_c_lo':0}[f],min(y,1488)),I);y+=I.height if y<1488 else 0
W.resize((1240,1000)).save('out/m.jpg')
