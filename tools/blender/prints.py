# 方向盘面板印刷层：自拟标签，不含任何品牌
from PIL import Image,ImageDraw,ImageFont
import math
W_,H_=.30,.20;K=13650  # px/m
def new(): return Image.new('RGBA',(int(W_*K),int(H_*K)),(0,0,0,0))
def F(n,mm): return ImageFont.truetype(f'inter_{n}.ttf',int(mm/1000*K*1.38))
def P(x,y): return (int((x+W_/2)*K),int((H_/2-y)*K))
def text(d,x,y,s,mm=2.4,col=(235,236,232),f='bold'): d.text(P(x,y),s,font=F(f,mm),fill=col+(255,),anchor='mm')
def dial(d,x,y,r,n,a0=-135,a1=135,lab=None,col=(235,236,232),mm=1.9,ticks=True):
    for i in range(n):
        a=math.radians(a0+(a1-a0)*i/(n-1));s,c=math.sin(a),math.cos(a)
        if ticks:d.line([P(x+s*r,y+c*r),P(x+s*(r+.0011),y+c*(r+.0011))],fill=col+(255,),width=int(.00035*K))
        text(d,x+s*(r+.0028),y+c*(r+.0028),lab[i] if lab else str(i+1),mm,col)
def tag(d,x,y,s,bg,fg=(12,12,14),mm=2.1,pw=.0016,ph=.0009):
    f=F('black',mm);w=d.textlength(s,font=f)/K;h=mm/1000*1.0;d.rounded_rectangle([P(x-w/2-pw,y+h/2+ph),P(x+w/2+pw,y-h/2-ph)],int(.0009*K),fill=bg+(255,));d.text(P(x,y),s,font=f,fill=fg+(255,),anchor='mm')
