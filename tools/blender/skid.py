# 选关页标题下的胎痕：两道拖黑的橡胶印，缝里还有余烬
import os,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as g
SK=os.path.join(os.environ.get('GAME_DIR',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','game')),'tex','skid.webp')
W,H=1400,150
y,x=np.mgrid[0:H,0:W].astype(float)
def nz(sx,sy,s):
    a=g(np.random.default_rng(s).normal(size=(H,W)),(sy,sx));return (a-a.min())/(a.max()-a.min())
mid=74+10*np.sin(x/W*2.2+.3)*(x/W)-6*x/W
st=nz(90,.8,1)*.6+nz(260,1.6,2)*.4
fine=nz(16,.7,3)*.7+nz(2,.6,4)*.3;A=np.zeros((H,W))
for o,w in((-27,17),(27,17)):
    d=np.abs(y-mid-o)/w;edge=np.clip((1.02+.10*(nz(20,2,50+o)-.5)-d)/.10,0,1);rib=1-.55*np.exp(-((np.abs(y-mid-o)-6)/1.6)**2)
    A=np.maximum(A,edge*rib)
br=np.clip((st-.36)/.22,0,1)*np.clip((fine-.28)/.25,0,1)
t=x/W;fade=np.clip(t/.02,0,1)*np.clip((1-t)/.55,0,1)**1.1
a=A*(.25+.75*br)*fade
hot=np.clip((nz(7,1.3,11)-.56)/.14,0,1)*np.clip((nz(70,6,12)-.38)/.2,0,1)*A*np.clip((t-.08)/.25,0,1)*np.clip((.86-t)/.35,0,1)
glow=g(hot,(3,5))*1.6
rgb=np.ones((H,W,3))*np.array([.050,.046,.044])*(.5+.9*fine[...,None]);em=np.stack([np.ones_like(t),.36+.35*hot,.10+.25*hot**2],-1)
k=np.clip(hot+glow*.55,0,1)[...,None];rgb=rgb*(1-k)+em*k;al=np.clip(a*.95+hot*.9+glow*.38,0,1)
Image.fromarray((np.concatenate([rgb,al[...,None]],-1).clip(0,1)*255).astype(np.uint8)).save(SK,quality=82,method=6)
b=Image.new('RGBA',(W,H),(13,16,18,255));b.alpha_composite(Image.open(SK).convert('RGBA'));b.convert('RGB').save('out/skid_preview.jpg')
