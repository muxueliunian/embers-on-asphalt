# 把天空转成游戏用的 WebP，并生成烘焙用的方位平均环境图
import numpy as np,sys,json
from PIL import Image
import OpenEXR
W,H=8192,1536; meta={}
K={'sun20':.42,'rain08':1.75,'rain16':1.85,'night21':1.0}
def exr(f,a): OpenEXR.File({"compression":OpenEXR.ZIP_COMPRESSION,"type":OpenEXR.scanlineimage},{"RGB":OpenEXR.Channel(a.astype(np.float32))} if False else {"RGB":a.astype(np.float32)}).write(f)
for i in (sys.argv[1:] or K):
    a=np.fromfile(f'out/sky_{i}.f32',np.float32).reshape(H,W,4)[:,:,:3]*K[i] # 自下而上 v=sqrt(el)
    mx=float(np.percentile(a,99.8)); mx=max(mx,.4)
    q=np.clip(a/mx,0,1)**(1/2.2); r=np.random.default_rng(1).random(q.shape)-.5
    im=Image.fromarray(np.clip(q[::-1]*255+r[::-1]+.5,0,255).astype(np.uint8)); im.save(f'out/sky_{i}_hi.webp',quality=90,method=5); im.resize((3072,576),Image.LANCZOS).save(f'out/sky_{i}_lo.webp',quality=86,method=6)
    # 线性仰角的等距柱状图 1024x512（下半为地面）
    w=1024;h=512; el=(np.arange(h//2)+.5)/(h//2); v=np.sqrt(el)*H-.5; v0=np.clip(v.astype(int),0,H-2);f=(v-v0)[:,None,None]
    s=a.reshape(H,w,W//w,3).mean(2); up=s[v0]*(1-f)+s[v0+1]*f
    np.save(f'out/skyeq_{i}.npy',up); meta[i]=dict(scale=mx); m=up.mean(1)
    cw=np.cos(el*np.pi/2)*np.sin(el*np.pi/2); E=(m*cw[:,None]).sum(0)/cw.sum()*np.pi; print(i,'mx',mx,'E_sky',E,'horizon',m[2:8].mean(0),'mean',(m*np.cos(el*np.pi/2)[:,None]).sum(0)/np.cos(el*np.pi/2).sum()); meta[i]['E']=E.tolist();meta[i]['hor']=m[2:8].mean(0).tolist()
json.dump(meta,open('out/sky_meta.json','w'))
