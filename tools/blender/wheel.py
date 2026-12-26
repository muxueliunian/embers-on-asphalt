from lib import *
import prints as pr
from PIL import ImageDraw
RED=(196,32,28);YEL=(232,184,28);GRN=(28,142,70);BLU=(34,92,176);WHT=(232,232,226);ORG=(226,104,24);PUR=(120,72,160);CYA=(40,160,180);BLK=(22,23,25);GRY=(120,124,128)
lin=lambda c:tuple(((v/255+.055)/1.055)**2.4 if v>10 else v/255/12.92 for v in c)
# 每个年代的布局：按钮 (x,y,直径mm,颜色,标签,标签位置) 旋钮 (x,y,半径mm,档数,名,刻度) 拨轮 拨杆
LAY={
2008:dict(btn=[(-.078,.052,11,GRN,'N','u'),(.078,.052,11,YEL,'P','u'),(-.052,.058,9.5,BLU,'RAD','u'),(.052,.058,9.5,WHT,'DRK','u'),(-.086,.024,9.5,GRN,'+10','d'),(.086,.024,9.5,GRN,'+1','d'),(-.028,.050,9,RED,'R','u'),(.028,.050,9,ORG,'BB','u'),(-.086,-.004,9.5,RED,'-','d'),(.086,-.004,9.5,YEL,'OIL','d'),(-.050,.016,9,WHT,'LIM','d'),(.050,.016,9,CYA,'ACK','d')],
  rot=[(-.052,-.030,9.5,9,'DIFF',None),(0,-.044,10.5,11,'MAP',None),(.052,-.030,9.5,9,'TC',None),(-.022,.012,7.5,7,'WING',None),(.022,.012,7.5,7,'FUEL',None)],tog=[],thumb=[]),
2016:dict(btn=[(-.080,.056,11,GRN,'N','u'),(.080,.056,11,YEL,'PIT','u'),(-.081,.031,10,RED,'-10','u'),(.081,.031,10,BLU,'+1','u'),(-.084,.006,10,BLU,'RADIO','u'),(.084,.006,10,ORG,'OT','u'),(-.069,-.018,9.5,WHT,'DRINK','u'),(.069,-.018,9.5,PUR,'PC','u'),(-.054,-.072,9.5,BLK,'BB-','u'),(.054,-.072,9.5,BLK,'BB+','u')],
  rot=[(-.038,-.042,10,10,'TYRE',None),(0,-.050,11,12,'MODE',None),(.038,-.042,10,10,'CHRG',None)],tog=[],thumb=[(-.0905,-.032,'DIFF'),(.0905,-.032,'EB')]),
2020:dict(btn=[(-.083,.058,10.5,GRN,'N','u'),(.083,.058,10.5,YEL,'PL','u'),(-.066,.061,9.5,PUR,'RS','u'),(.066,.061,9.5,CYA,'DRS','u'),(-.084,.034,10,RED,'-10','u'),(.084,.034,10,BLU,'+10','u'),(-.085,.011,10,WHT,'TALK','u'),(.085,.011,10,ORG,'OT','u'),(-.071,-.010,9,GRN,'-1','u'),(.071,-.010,9,GRN,'+1','u'),(-.058,-.076,9.5,GRY,'BB-','u'),(.058,-.076,9.5,GRY,'BB+','u'),(-.022,-.078,8.5,BLU,'MARK','u'),(.022,-.078,8.5,RED,'ACK','u')],
  rot=[(-.040,-.042,10.5,12,'STRAT',None),(0,-.046,11.5,16,'FUNC',None),(.040,-.042,10.5,12,'HPP',None)],tog=[],thumb=[(-.0905,-.030,'ENTRY'),(-.0905,-.050,'MID'),(.0905,-.030,'EXIT')]),
2021:dict(btn=[(-.081,.057,11,YEL,'PIT','u'),(.081,.057,11,GRN,'N','u'),(-.063,.061,9,RED,'FAIL','u'),(.063,.061,9,CYA,'DRS','u'),(-.083,.032,10,BLU,'RADIO','u'),(.083,.032,10,RED,'OT','u'),(-.083,.008,10,RED,'-10','u'),(.083,.008,10,GRN,'+1','u'),(-.070,-.014,9.5,WHT,'DRINK','u'),(.070,-.014,9.5,PUR,'PC','u'),(-.052,-.074,9.5,BLU,'BB-','u'),(.052,-.074,9.5,ORG,'BB+','u'),(0,-.080,8.5,WHT,'DISP','u')],
  rot=[(-.040,-.040,10.5,10,'TYRE',None),(0,-.044,11,12,'MODE',None),(.040,-.040,10.5,12,'CHRG',None)],tog=[],thumb=[(-.0905,-.034,'DIFF'),(.0905,-.034,'EB')])}
def build(era,accent=(.02,.02,.022)):
    L=LAY[era];lcd=era!=2008;out=[]
    im=pr.new();d=ImageDraw.Draw(im)
    # 印刷：标签、刻度
    for x,y,dia,c,t,pos in L['btn']:
        r=dia/2000+.0020
        yy=y+(r+.0022 if pos=='u' else -r-.0022);dark=sum(c)<330
        pr.tag(d,x,yy,t,c,(245,245,240) if dark else (12,12,14),1.75)
    for x,y,r,n,t,lb in L['rot']:
        pr.dial(d,x,y,r/1000+.0012,n,-140,140,lb,mm=1.55 if n<13 else 1.35);pr.text(d,x,y-r/1000-.0062,t,2.0,(240,240,236),'black')
    for x,y,t in L['thumb']: pr.text(d,x*.835,y+.0065,t,1.45)
    for sx in(-1,1):
        d.line([pr.P(sx*.054,-.012),pr.P(sx*.060,-.022),pr.P(sx*.060,-.058)],fill=(150,152,150,255),width=5)
    pf=os.path.abspath(f'print_{era}.png');im.save(pf)
    cf=carbon('wheel_carbon',gloss=.12,coat=.85,tow=.0018,dust=.16,print_img=(pf,.30,.20),rot=45);cb=carbon('wheel_carbon_b',gloss=.30,coat=.5,tow=.0018,dust=.1)
    blk=simple('blk_plastic',(.018,.018,.019),.48,bump=(900,.15,.0003),dirt=.35);ano=simple('ano_black',(.03,.031,.034),.34,metal=.85,bump=(1500,.08,.0002),dirt=.4)
    alu=simple('alu',(.55,.56,.58),.32,metal=1,bump=(700,.08,.0002),dirt=.5);tit=simple('ti',(.42,.38,.34),.35,metal=1,dirt=.6)
    # 面板
    half=[(0,.0745),(.045,.0745),(.080,.0725),(.099,.066),(.112,.058),(.1165,.050),(.110,.040),(.1035,.030),(.1015,.012),(.1005,-.012),(.1015,-.034),(.104,-.050),(.1055,-.062),(.100,-.074),(.088,-.0835),(.068,-.0900),(.040,-.0935),(0,-.0945)] if lcd else [(0,.066),(.045,.067),(.078,.066),(.100,.062),(.114,.054),(.1165,.046),(.109,.036),(.103,.022),(.099,.004),(.096,-.014),(.092,-.032),(.084,-.046),(.066,-.058),(.040,-.064),(0,-.066)]
    pts=half+[(-x,y) for x,y in half[::-1][1:-1]];lp=smooth_loop(pts,6)
    outline('plate',[lp],.0045,.0016,cf,T(z=0),4);outline('back',[lp*.955+np.array([0,0])],.013,.004,cb,T(z=-.017),4)
    # 握把：硅胶/麂皮
    gx=[(.108,.056),(.122,.0565),(.1345,.050),(.1405,.036),(.1425,.018),(.1430,0),(.1420,-.018),(.1385,-.036),(.1310,-.052),(.1200,-.064),(.106,-.070)] if lcd else [(.108,.052),(.122,.053),(.1340,.047),(.1400,.034),(.1420,.016),(.1420,-.002),(.1395,-.020),(.133,-.036),(.121,-.047),(.106,-.052),(.092,-.052)]
    gm=N('grip');nn=gm.noise(420,2,.5);v=gm.n('ShaderNodeTexVoronoi');gm.l(gm.obj(),v.inputs['Vector']);v.inputs['Scale'].default_value=620
    if lcd: gm.l(gm.bump(v.outputs['Distance'],.55,.0006,gm.bump(gm.noise(60,3),.25,.002)),gm.b.inputs['Normal']);gm.set(Roughness=.62,Specular_IOR_Level=.35);col=(.020,.020,.022)
    else: gm.l(gm.bump(gm.noise(1500,2,.7),.8,.0007,gm.bump(gm.noise(70,3),.3,.002)),gm.b.inputs['Normal']);gm.set(Roughness=.93,Sheen_Weight=.35,Sheen_Roughness=.4,Specular_IOR_Level=.2);col=(.026,.025,.025)
    gm.l(gm.mix(gm.ramp(gm.noise(55,4),.45,.75,0,.6),col,(.075,.070,.064)),gm.b.inputs['Base Color'])
    stitch=simple('stitch',(.42,.42,.40) if lcd else (.5,.48,.44),.8)
    for sx in(1,-1):
        p=smooth_loop([(x*sx,y,-.004) for x,y in gx],7,False);n=len(p)
        def sec(i,t):
            e=min(1,min(t,1-t)*7);e=e*e*(3-2*e);fb=1+.05*math.cos((t-.18)*2*math.pi*4.2)*(1 if .15<t<.85 else 0);return ell((.0095+.0070*e)*(1 if lcd else .94),(.0085+.0095*e)*fb*(1 if lcd else .94),26,2.35)
        sweep('grip',p,sec,gm.m,up=(0,0,1),ang=70)
        # 内侧缝线
        q=p.copy();c=np.array([sx*.105,-.004,0]);dirv=(c-q);dirv[:,2]=0;dirv/=np.linalg.norm(dirv,axis=1,keepdims=True)
        for k in range(8,n-8,1):
            t=k/(n-1);e=min(1,min(t,1-t)*7);e=e*e*(3-2*e);a=(.0095+.0070*e)*(1 if lcd else .94);b=(.0085+.0095*e)*(1 if lcd else .94);w=1.12
            c0=q[k]+dirv[k]*a*math.cos(w)*.98;c0[2]+=b*math.sin(w)*1.0+.0005;tg=q[k+1]-q[k-1];tg/=np.linalg.norm(tg);s=dirv[k]*.0016+tg*.0009;sweep('st',[c0-s,c0+np.array([0,0,.0006]),c0+s],lambda i,t:ell(.00034,.00034,6),stitch,caps=False)
    glass=N('lcdglass');glass.set(Base_Color=(.004,.004,.005,1),Roughness=.06,Coat_Weight=1,Coat_Roughness=.03);sc=None
    if lcd:
        by=.0215;outline('bezel',[rrect(.112,.071,.006,6,0,by-.0005),rrect(.0955,.0545,.0018,3,0,by-.002)],.0032,.0010,blk,T(z=.0058),3)
        outline('glass',[rrect(.0962,.0552,.001,2,0,by-.002)],.0005,.0001,glass.m,T(z=.0062),1)
        ly=by+.0308;nl=15;sp=.0063;outline('ledbar',[rrect(.104,.0062,.0028,6,0,ly)],.0008,.0004,glass.m,T(z=.0088),2)
        for i in range(nl):lathe('led',[(0,.0011),(.0012,.0009),(.0019,.0003),(.0020,-.0004)],simple('ledlens',(.10,.10,.105),.25,coat=1) if i==0 else D.materials['ledlens'],16,T((i-(nl-1)/2)*sp,ly,.0094))
        out=dict(screen=[0,by-.002,.0068,.0950,.0540],leds=[[(i-(nl-1)/2)*sp,ly,.0107] for i in range(nl)])
    else: out=dict(screen=None,leds=[])
    # 按钮：阳极氧化护圈 + 彩色帽
    cm={}
    for x,y,dia,c,t,pos in L['btn']:
        if c not in cm:L_=lin(c);y_=.3*L_[0]+.55*L_[1]+.15*L_[2];cm[c]=simple('cap%d'%len(cm),tuple(max(.012,(v*.74+y_*.26)*.60+.006) for v in L_),.60,bump=(420,.25,.0004),var=.28,dirt=.7,ddist=.004,spec=.35)
        r=dia/2000;lathe('collar',[(r+.0018,.0040),(r+.0018,.0066),(r+.0014,.0072),(r+.0006,.0072),(r+.0003,.0068),(r+.0003,.0040)],ano,36,T(x,y,0))
        lathe('cap',[(0,.0086),(r*.55,.0088),(r*.82,.0093),(r*.94,.0091),(r*.99,.0084),(r*1.0,.0050)],cm[c],32,T(x,y,0))
        lathe('nut',[(r+.0030,.0040),(r+.0030,.0050),(r+.0026,.0054),(r+.0016,.0054)],alu,6,T(x,y,0,rz=.3),ang=20)
    # 旋钮
    rub=simple('knob',(.022,.022,.024),.42,bump=(1200,.1,.0002),dirt=.45);wp=simple('whitepaint',(.78,.78,.75),.5)
    for i,(x,y,rr,n,t,lb) in enumerate(L['rot']):
        r=rr/1000*.80;R0=T(x,y,0,rz=math.radians([-52,24,75,-15,40][i%5]));col=[(.26,.03,.025),(.03,.065,.20),(.21,.125,.025),(.03,.13,.06),(.18,.18,.18)][i%5]
        lathe('kbase',[(r*1.16,.0040),(r*1.16,.0056),(r*1.08,.0064),(r*.9,.0066)],ano,40,R0)
        lathe('knob',[(r*1.0,.0062),(r*1.02,.0070),(r*.98,.0150),(r*.93,.0162),(r*.80,.0166),(0,.0166)],rub,72,R0,mod=lambda i,q,z:q*(1-.045*(i%4<2)) if q>r*.9 and .0065<z<.0158 else q,ang=30)
        lathe('ktop',[(r*.78,.0166),(r*.76,.0170),(0,.0170)],simple('ktop%d'%i,col,.4,metal=.5,dirt=.3),32,R0)
        o=outline('bar',[rrect(r*.36,r*1.7,r*.16,4)],.0024,.0007,rub,R0@T(z=.0188),2);o=outline('ptr',[rrect(.0011,r*.72,.0003,2,0,r*.42)],.0003,.0001,wp,R0@T(z=.0213),1)
    # 拨轮
    for x,y,t in L['thumb']:
        s=1 if x>0 else -1;xx=x-s*.0015
        outline('slot',[rrect(.0085,.0165,.002,4)],.0010,.0004,ano,T(xx,y,.0050),2)
        lathe('tw',[(0,-.0024),(.0062,-.0024),(.0067,-.0019),(.0067,.0019),(.0062,.0024),(0,.0024)],simple('tw',(.55,.36,.03) if t in('MID','EB') else (.04,.17,.42),.45,metal=.4,dirt=.4),48,T(xx,y,.0034,ry=math.pi/2),mod=lambda i,q,z:q*(1-.09*(i%4<2)) if q>.0063 else q)
    # 螺丝
    scr=[(.096,.0585),(.108,-.066),(.090,-.0775),(.030,-.0885),(.0605,.0535),(.0605,-.018)] if lcd else [(.104,.050),(.076,-.047),(.034,-.058),(.064,.036),(.0,.058)]
    for x,y in scr:
        for s in((1,-1) if x else (1,)):
            lathe('scr',[(.0030,.0040),(.0030,.0054),(.0024,.0062),(.0013,.0064),(.0013,.0050),(0,.0050)],tit,24,T(x*s,y,0));lathe('hex',[(.00132,.00645),(.00132,.0052),(0,.0052)],blk,6,T(x*s,y,0,rz=x*50))
    # 背面：换挡与离合拨片
    pd=carbon('paddle',gloss=.10,coat=1,tow=.0018,dust=.06)
    for s in(1,-1):
        a=[(.050,.030),(.085,.036),(.120,.041),(.150,.040),(.160,.030),(.158,.012),(.148,.002),(.120,.002),(.085,.004),(.050,.008)];o_=outline('shift',[smooth_loop([(x*s,y) for x,y in a],5)],.0016,.0008,pd,T(z=-.037,ry=s*.05),2);o_['pad']=s
        a=[(.050,-.018),(.085,-.018),(.120,-.022),(.146,-.028),(.150,-.040),(.140,-.050),(.115,-.046),(.085,-.040),(.050,-.036)];outline('clutch',[smooth_loop([(x*s,y) for x,y in a],5)],.0016,.0008,pd,T(z=-.040,ry=s*.05),2)
        lathe('pivot',[(.004,-.030),(.004,-.044),(.0025,-.045),(0,-.045)],alu,20,T(s*.058,.018,0))
    lathe('hub',[(.030,-.028),(.031,-.040),(.034,-.044),(.034,-.058),(.026,-.062),(.026,-.075)],ano,64);lathe('qr',[(.037,-.047),(.038,-.049),(.038,-.055),(.037,-.057)],simple('qr',(.42,.05,.03),.35,metal=.9),64);lathe('col',[(.018,-.07),(.018,-.30)],carbon('colm'),40)
    return out
if __name__=='__main__':
    import sys
    era=int(sys.argv[1]) if len(sys.argv)>1 else 2020
    s=reset();build(era);root=T(0,.655,-.485,rx=-.30);M=M_G2B@root
    for o in list(D.objects):o.matrix_world=M@o.matrix_world
    up=np.load('out/skyeq_rain08.npy') if os.path.exists('out/skyeq_rain08.npy') else np.ones((256,1024,3))*.8
    m=up.mean(1,keepdims=True).repeat(1024,1);env=np.concatenate([m[::-1],np.ones_like(m)*.12]);world_eq(env,1.3)
    cam_eye(g2b([0,.80,.02]),g2b([0,.655,-.485]),fov=27);render(f'out/w_{era}.jpg',1600,1100,24,exp=.4);print('tris',sum(len(o.data.polygons) for o in D.objects if o.type=='MESH'))
