# 组装某一关的座舱。node: 游戏坐标
from tub import *
import wheel2 as wheel,poses,hashlib
CFG={ # 自拟配色，不对应任何真实涂装
'br08':dict(era=2008,main=(.42,.43,.44),metal=.55,second=(.42,.055,.02),halo=False,glove=((.50,.49,.46),(.030,.030,.033),(.33,.33,.335),((.40,.045,.025),(.05,.05,.055))),env='rain08',wet=1,bodyI=1.),
'gb20':dict(era=2020,main=(.022,.024,.028),second=(.16,.09,.33),halo=True,glove=((.050,.051,.055),(.024,.025,.028),(.030,.031,.034),((.15,.085,.31),(.40,.40,.41))),env='sun20',wet=0),
'br16':dict(era=2016,main=(.012,.022,.050),second=(.46,.055,.030),halo=False,glove=((.46,.46,.455),(.020,.026,.055),(.016,.026,.058),((.014,.024,.085),(.42,.045,.030))),env='rain16',wet=1),
'ad21':dict(era=2021,main=(.010,.018,.042),second=(.46,.045,.028),halo=True,glove=((.026,.034,.072),(.018,.020,.027),(.014,.022,.050),((.40,.040,.028),(.52,.34,.030))),env='night21',wet=0)}
SW=(0,.605,-.50,-math.atan2(EYE[1]-.605,EYE[2]+.50))
def tag(before,k):
    for o in set(D.objects)-before:o[k]=1
def assemble(id,parts=('tub','wheel')):
    c=CFG[id];s=reset();info={};b=set(D.objects)
    root=T(*SW[:3],rx=SW[3]);b=set(D.objects)
    info['wheel']=wheel.build(c['era']);tag(b,'wheel');b2=set(D.objects);g=c['glove'];poses.add(c['era'],*g);tag(b2,'hand')
    for o in set(D.objects)-b:o.matrix_world=root@o.matrix_world
    b=set(D.objects);info['tub']=build(c['era'],c)
    if c['wet']:wetall()
    d,tm=dummies()
    for q in d:q.visible_camera=False;q['dummy']=1
    wide=c['era']>=2017;tw=.8125 if wide else .745;ww=.36 if wide else .305
    for sx in(1,-1):
        o=lathe('tyred',[(.2,-ww/2),(.32,-ww/2),(.335,-ww*.4),(.335,ww*.4),(.32,ww/2),(.2,ww/2)],tm,48,T(sx*tw,.33,-1.72,ry=math.pi/2));o['dummy']=1;o.visible_camera=False
    for o in D.objects:
        if o.type=='MESH':o.matrix_world=M_G2B@o.matrix_world
    return s,c,info
def env_for(c,exp=1.):
    e=c['env'];up=np.load(f'out/skyeq_{e}.npy');m=up.mean(1,keepdims=True).repeat(1024,1).astype(np.float32);h=256;el=(np.arange(h)+.5)/h*90
    if e=='night21': # 赛道泛光灯：一圈高亮灯带
        m=m*1.0;az=np.arange(1024);band=np.exp(-((el-30)/7)**2)[:,None];m+=(band*(1+.9*np.cos(az/1024*2*np.pi*14)[None])*.55)[...,None]*np.array([1,.97,.90]);gnd=np.array([.16,.155,.15])
    elif e=='sun20':gnd=np.array([.42,.41,.36])
    else:gnd=np.array([.20,.21,.205])
    az=(np.arange(1024)/1024-.5)*360 # 天空并不均匀：左前上方更亮，给座舱里带来明暗
    if e!='night21':
        a0,e0=np.radians(-42),np.radians(52);cs=np.sin(np.radians(el))[:,None]*np.sin(e0)+np.cos(np.radians(el))[:,None]*np.cos(e0)*np.cos(np.radians(az)[None]-a0);lob=np.exp((cs-1)*9);k=(.62+2.6*lob) if e.startswith('rain') else (.8+1.2*lob);m=m*k[...,None]
    g=np.ones((h,1024,3),np.float32)*gnd;hor=m[:3].mean((0,1));t=np.clip(el/12,0,1)[:,None,None];g=g*t+(hor*.55+gnd*.45)*(1-t);env=np.concatenate([m[::-1],g]);world_eq(env.astype(np.float32),exp)
if __name__=='__main__':
    import sys
    id=sys.argv[1];s,c,info=assemble(id);env_for(c);cam=cam_eye(g2b(EYE),g2b([0,.80-math.tan(math.radians(9)),-1+.02]),fov=50)
    a=dict(w=1500,h=700,spp=8);[a.__setitem__(k,int(v)) for k,v in (q.split('=') for q in sys.argv[2:])]
    render(f'out/c_{id}.jpg',a['w'],a['h'],a['spp'],exp={'sun20':-.8,'night21':1.}.get(c['env'],-.3));print('TRIS',sum(len(p.vertices)-2 for o in D.objects if o.type=='MESH' and not o.get('dummy') for p in o.data.polygons))
