# 两代方向盘：模压握把（体素合并成一体）、拇指台、滚轮、碳纤维面板、屏罩、旋钮、拨片。功能布局参考公开技术文章，图形全部自拟。
from lib import *
import wheel as W1
from wheel import RED,YEL,GRN,BLU,WHT,ORG,PUR,CYA,BLK,GRY,lin
import prints as pr
from PIL import ImageDraw
AMB=(236,160,24);MAG=(222,52,150);SKY=(120,196,222);LIM=(150,196,60)
S={
2021:dict(
 plate=[(0,.0820),(.040,.0820),(.066,.0800),(.074,.0720),(.0775,.0560),(.0765,.0300),(.0760,.0060),(.0745,-.0200),(.0725,-.0480),(.0690,-.0740),(.0600,-.0900),(.0400,-.0955),(0,-.0975)],
 grip=[(.1265,.0670,-.006,.0125,.0120),(.1365,.0540,-.001,.0150,.0150),(.1415,.0300,.002,.0160,.0172),(.1425,.0020,.002,.0160,.0178),(.1415,-.0260,.000,.0158,.0176),(.1370,-.0530,-.004,.0154,.0168),(.1300,-.0780,-.009,.0148,.0156),(.1235,-.0960,-.013,.0138,.0145)],
 arm=[(.1290,.0660,-.005,.0115,.0110),(.1130,.0665,-.002,.0118,.0100),(.0950,.0600,-.002,.0128,.0095),(.0780,.0530,-.003,.0135,.0090),(.0660,.0500,-.004,.0130,.0080)],
 pod=[(.1400,-.0040,.000,.0140,.0140),(.1220,-.0035,.001,.0135,.0120),(.1040,-.0030,.002,.0195,.0125),(.0900,-.0030,.001,.0225,.0110),(.0740,-.0030,-.003,.0210,.0080)],
 low=None,
 btn=[(-.1000,.0600,12.5,GRN,'N'),(.1000,.0600,12.5,RED,'PIT'),(-.0835,.0500,10.5,WHT,'-10'),(.0835,.0500,10.5,WHT,'+1'),(-.0700,.0130,9.5,RED,'RAD'),(.0700,.0130,9.5,AMB,'FAIL'),(-.0672,-.0265,9.0,SKY,'BB-'),(.0672,-.0265,9.0,SKY,'BB+'),(-.0655,-.0420,9.0,YEL,'DRK'),(.0655,-.0420,9.0,YEL,'REV'),(-.1335,.0385,9.5,RED,'OT'),(.1335,.0385,9.5,RED,'PC')],
 rot=[(-.0330,-.0330,12.0,12,'TYRE',BLU,'phase'),(.0330,-.0345,12.0,11,'CHRG',SKY,'arrow'),(-.0445,-.0715,10.0,9,'FUEL',WHT,None),(0,-.0690,10.5,8,'DISP',YEL,'red'),(.0445,-.0725,10.0,10,'MODE',MAG,None)],
 tw=[(-.1290,.0600,'DIFF',0),(.1290,.0600,'TORQ',0),(-.0935,-.0030,'BBAL',1),(.0935,-.0030,'MID',1)],
 scr=[(.0835,.0655),(.0715,.0320),(.0700,.0000),(.0640,-.0590),(.0560,-.0865),(.0200,-.0925),(.0700,.0750)],
 screen=(.0285,.0960,.0545),bez=(.1240,.0745),led=(15,.0061,.0640),side=3,top=True),
2016:dict(
 plate=[(0,.0730),(.045,.0730),(.074,.0715),(.0860,.0650),(.0900,.0540),(.0830,.0360),(.0790,.0180),(.0780,-.0100),(.0790,-.0380),(.0800,-.0620),(.0760,-.0800),(.0620,-.0905),(.0380,-.0940),(0,-.0950)],
 grip=[(.1080,.0600,-.004,.0110,.0110),(.1250,.0570,-.002,.0135,.0135),(.1370,.0420,.001,.0150,.0165),(.1415,.0180,.002,.0155,.0175),(.1420,-.0080,.002,.0155,.0176),(.1390,-.0340,.000,.0152,.0172),(.1300,-.0570,-.004,.0145,.0160),(.1130,-.0730,-.008,.0130,.0140),(.0930,-.0790,-.010,.0120,.0120)],
 arm=[(.1180,.0600,-.003,.0115,.0110),(.0980,.0580,-.003,.0125,.0095),(.0780,.0540,-.004,.0130,.0080)],
 pod=[(.1400,.0020,.000,.0130,.0135),(.1200,.0020,.001,.0125,.0115),(.1020,.0010,.002,.0165,.0115),(.0880,.0000,.000,.0175,.0100),(.0740,.0000,-.004,.0170,.0075)],
 low=[(.1000,-.0780,-.009,.0120,.0110),(.0800,-.0760,-.008,.0120,.0090),(.0660,-.0740,-.008,.0120,.0080)],
 btn=[(-.0795,.0570,11.5,GRN,'N'),(.0795,.0570,11.5,YEL,'PIT'),(-.0985,.0560,10.0,RED,'OT'),(.0985,.0560,10.0,BLU,'PC'),(-.0700,.0300,9.5,RED,'-10'),(.0700,.0300,9.5,GRN,'+1'),(-.0690,.0100,9.5,BLU,'RAD'),(.0690,.0100,9.5,ORG,'FAIL'),(-.0680,-.0105,9.0,WHT,'DRK'),(.0680,-.0105,9.0,PUR,'REV'),(-.0660,-.0700,9.0,GRY,'BB-'),(.0660,-.0700,9.0,GRY,'BB+'),(-.0200,-.0835,8.5,SKY,'MARK'),(.0200,-.0835,8.5,YEL,'ACK')],
 rot=[(-.0445,-.0370,11.5,10,'TYRE',ORG,None),(0,-.0400,12.5,12,'MODE',RED,'red'),(.0445,-.0370,11.5,11,'CHRG',GRN,'arrow'),(-.0420,-.0700,8.8,8,'FUEL',WHT,None),(.0420,-.0700,8.8,8,'DISP',YEL,None)],
 tw=[(-.0915,.0005,'DIFF',1),(.0915,.0005,'MID',1)],
 scr=[(.0890,.0470),(.0670,.0460),(.0720,-.0290),(.0730,-.0530),(.0560,-.0860),(.0330,.0690),(.0720,.0675)],
 screen=(.0205,.0900,.0500),bez=(.1120,.0690),led=(15,.0058,.0525),side=0,top=False),
2020:dict(
 plate=[(0,.0770),(.050,.0770),(.0780,.0750),(.0880,.0680),(.0890,.0560),(.0830,.0420),(.0800,.0200),(.0800,-.0150),(.0820,-.0450),(.0830,-.0660),(.0780,-.0820),(.0640,-.0925),(.0380,-.0955),(0,-.0960)],
 grip=[(.1100,.0640,-.004,.0115,.0110),(.1270,.0610,-.002,.0140,.0135),(.1380,.0450,.001,.0155,.0165),(.1420,.0190,.002,.0158,.0176),(.1420,-.0090,.002,.0158,.0178),(.1385,-.0370,.000,.0154,.0172),(.1300,-.0620,-.005,.0146,.0158),(.1200,-.0790,-.010,.0136,.0142)],
 arm=[(.1200,.0640,-.003,.0118,.0110),(.0990,.0610,-.003,.0128,.0095),(.0790,.0570,-.004,.0130,.0080)],
 pod=[(.1400,-.0020,.000,.0135,.0135),(.1200,-.0020,.001,.0130,.0118),(.1030,-.0060,.002,.0200,.0118),(.0900,-.0070,.000,.0225,.0105),(.0760,-.0070,-.004,.0210,.0075)],
 low=None,
 btn=[(-.0800,.0620,10.5,GRN,'N'),(.0800,.0620,10.5,YEL,'PL'),(-.0990,.0610,10.0,PUR,'RS'),(.0990,.0610,10.0,CYA,'DRS'),(-.0710,.0390,9.5,RED,'-10'),(.0710,.0390,9.5,BLU,'+10'),(-.0710,.0200,9.5,WHT,'TALK'),(.0710,.0200,9.5,ORG,'OT'),(-.0700,.0010,9.0,GRN,'-1'),(.0700,.0010,9.0,GRN,'+1'),(-.0690,-.0720,9.0,GRY,'BB-'),(.0690,-.0720,9.0,GRY,'BB+'),(-.0220,-.0830,8.5,BLU,'MARK'),(.0220,-.0830,8.5,RED,'ACK')],
 rot=[(-.0445,-.0410,11.5,12,'STRAT',PUR,None),(0,-.0440,12.5,16,'FUNC',BLU,'red'),(.0445,-.0410,11.5,12,'HPP',GRN,None)],
 tw=[(-.0935,-.0070,'ENTRY',1),(.0935,-.0070,'EXIT',1)],
 scr=[(.0880,.0500),(.0690,.0540),(.0740,-.0250),(.0750,-.0500),(.0560,-.0880),(.0330,.0735),(.0720,.0710)],
 screen=(.0250,.0950,.0540),bez=(.1180,.0730),led=(15,.0061,.0590),side=0,top=False)}
def body(name,L,mat,sx):
    """握把 + 上臂 + 拇指台：扫掠体求并后体素化、平滑，得到一体模压的软过渡"""
    obs=[]
    def tubeR(pts,n=12,groove=False,close=(1,1)):
        P=smooth_loop(pts,n,False);m=len(P)
        def sec(i,t):
            e0=min(1,(t*m+1.0)/5) if close[0] else 1;e1=min(1,((1-t)*m+1.0)/5) if close[1] else 1;e=math.sqrt(max(.04,1-(1-e0)**2))*math.sqrt(max(.04,1-(1-e1)**2));a,b=P[i,3]*e,P[i,4]*e;q=ell(a,b,30,2.35)
            if groove and .22<t<.86: # 背面四道指槽，正面拇指处压平
                g=math.cos((t-.22)/.64*2*math.pi*4);back=np.clip(-q[:,1]/b,0,1);q=q*(1+.055*g*back[:,None])
            return q
        q=P[:,:3].copy();q[:,0]*=sx;o=sweep('bd',q,sec,mat,up=(0,0,1),ang=180);obs.append(o)
    tubeR(L['grip'],10,True);tubeR(L['arm'],8);tubeR(L['pod'],8)
    if L['low']:tubeR(L['low'],8)
    C.view_layer.objects.active=obs[0];bpy.ops.object.select_all(action='DESELECT')
    for o in obs:o.select_set(True)
    bpy.ops.object.join();o=C.view_layer.objects.active;o.name=name
    m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=.00125;apply(o)
    m=o.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=9;apply(o)
    # 拇指台滚轮槽
    for x,y,t,k in L['tw']:
        if x*sx<0:continue
        c=outline('cut',[rrect(.0098 if k else .0090,.0205 if k else .0180,.003,5)],.012,.0005,mat,T(x,y,.014),2);boolean(o,c)
    o.data.materials.clear();o.data.materials.append(mat);o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));o.data.set_sharp_from_angle(angle=math.radians(50));return o
def arc(d,x,y,r0,r1,a0,a1,col,n=24):
    p=[pr.P(x+math.sin(math.radians(a0+(a1-a0)*i/n))*r1,y+math.cos(math.radians(a0+(a1-a0)*i/n))*r1) for i in range(n+1)]+[pr.P(x+math.sin(math.radians(a1+(a0-a1)*i/n))*r0,y+math.cos(math.radians(a1+(a0-a1)*i/n))*r0) for i in range(n+1)];d.polygon(p,fill=col+(255,))
def printing(era,L):
    im=pr.new();d=ImageDraw.Draw(im);wh=(236,237,232)
    for x,y,dia,c,t in L['btn']:
        lum=.3*c[0]+.59*c[1]+.11*c[2];fg=(14,14,16) if lum>105 else (244,244,240);k=.40 if len(t)<3 else .30 if len(t)==3 else .235;pr.text(d,x,y,t,dia*k,fg,'black')
    for x,y,rr,n,t,c,sty in L['rot']:
        r=rr/1000;R0,R1=r+.0008,r+.0042
        if sty=='phase':
            seg=[(-150,-92,(238,238,234)),(-92,-40,(238,238,234)),(-40,6,GRN),(6,60,YEL),(60,96,ORG),(96,128,RED),(128,160,BLU)]
            for a0,a1,cc in seg:arc(d,x,y,R0,R1,a0,a1-2,cc)
            for i in range(n):
                a=math.radians(-140+280*i/(n-1));pr.text(d,x+math.sin(a)*(R0+R1)/2,y+math.cos(a)*(R0+R1)/2,str(i+1),1.75,(14,14,16),'black')
        else:
            if sty=='red':arc(d,x,y,R0+.0001,R1,-30,125,RED,40);arc(d,x,y,R0+.0001,R1,-75,-32,GRN,16)
            if sty=='arrow':
                for s in(1,-1):arc(d,x,y,R0+.0014,R0+.0022,s*18,s*58,wh);a=math.radians(s*62);b=math.radians(s*52);d.polygon([pr.P(x+math.sin(a)*(R0+.0018),y+math.cos(a)*(R0+.0018)),pr.P(x+math.sin(b)*(R0+.0001),y+math.cos(b)*(R0+.0001)),pr.P(x+math.sin(b)*(R0+.0036),y+math.cos(b)*(R0+.0036))],fill=wh+(255,))
                pr.text(d,x-r*1.18,y+r*.72,'FILL',1.15,wh);pr.text(d,x+r*1.20,y+r*.72,'DRAIN',1.15,wh)
            for i in range(n):
                a=math.radians(-140+280*i/(n-1));s,cc=math.sin(a),math.cos(a)
                if sty=='arrow' and abs(math.degrees(a))<72:continue
                d.line([pr.P(x+s*(R0+.0002),y+cc*(R0+.0002)),pr.P(x+s*(R0+.0013),y+cc*(R0+.0013))],fill=wh+(255,),width=5);pr.text(d,x+s*(R0+.0028),y+cc*(R0+.0028),str(i+1),1.7 if n<13 else 1.4,wh)
        pr.text(d,x,y-r*.02,t,2.15 if len(t)<5 else 1.75,wh,'black')
    for x,y,t,k in L['tw']:
        s=1 if x>0 else -1;pr.text(d,x+(-s*.0115 if k else 0),y+(0 if k else -.0142),t,1.6,wh,'bold')
        for j,q in enumerate((-.0056,-.0019,.0019,.0056)):pr.text(d,x,y+q,str(14-j if k else 6-j),1.9,wh,'black')
    by,sw,sh=L['screen'];pr.text(d,0,by-sh/2-.0052,'DISPLAY UNIT  12V',1.0,(130,134,136),'medium')
    for x,y,t in((-.058,L['plate'][-2][1]+.0085,'SN 04'),(.058,L['plate'][-2][1]+.0085,'MAX 2 Nm')):pr.text(d,x,y,t,.95,(150,152,152),'medium')
    return im
def build(era):
    if era==2008:return W1.build(2008)
    L=S[era];out={};im=printing(era,L);pf=os.path.abspath(f'print_{era}.png');im.save(pf)
    cf=carbon('wheel_carbon',gloss=.20,coat=.55,tow=.0018,dust=.16,print_img=(pf,.30,.20),rot=45);cb=carbon('wheel_carbon_b',gloss=.30,coat=.5,tow=.0018,dust=.1)
    blk=simple('blk_plastic',(.016,.016,.017),.52,bump=(900,.15,.0003),dirt=.35);ano=simple('ano_black',(.03,.031,.034),.40,metal=.8,bump=(1500,.08,.0002),dirt=.4)
    alu=simple('alu',(.55,.56,.58),.32,metal=1);tit=simple('ti',(.42,.38,.34),.35,metal=1,dirt=.6);rubg=simple('grip',(.020,.020,.021),.68,bump=(700,.4,.0005),dirt=.4)
    pts=L['plate']+[(-x,y) for x,y in L['plate'][::-1][1:-1]];lp=smooth_loop(pts,6)
    outline('plate',[lp],.0046,.0014,cf,T(z=0),4);outline('back',[lp*.955],.0125,.004,cb,T(z=-.0165),4)
    outline('gasket',[lp*1.004],.0006,.0002,blk,T(z=-.0048),1)
    for sx in(1,-1):body('gripb',L,rubg,sx)
    by,sw,sh=L['screen'];bw,bh=L['bez'];n,sp,ly=L['led'];zc=by+(ly+.004-by-sh/2)/2 # 屏罩：外框、内斜面、灯条
    hb=[(-bw/2,by-sh/2-.0075),(bw/2,by-sh/2-.0075),(bw/2+.003,by-sh/2+.004),(bw/2+(.007 if L['side'] else .001),by+sh*.12),(bw/2+(.005 if L['side'] else .001),ly-.002),(bw/2-.006,ly+.0068),(-bw/2+.006,ly+.0068),(-bw/2-(.005 if L['side'] else .001),ly-.002),(-bw/2-(.007 if L['side'] else .001),by+sh*.12),(-bw/2-.003,by-sh/2+.004)]
    rd=lambda q:np.array(q) if False else smooth_poly(q,.0045)
    outline('bezel',[rd(hb),rrect(sw+.0022,sh+.0022,.0022,4,0,by)],.0042,.0012,blk,T(z=.0066),4);outline('bezin',[rrect(sw+.0060,sh+.0060,.0035,5,0,by),rrect(sw-.0005,sh-.0005,.0012,3,0,by)],.0012,.0005,blk,T(z=.0064),2)
    glass=N('lcdglass');glass.set(Base_Color=(.004,.004,.005,1),Roughness=.06,Coat_Weight=1,Coat_Roughness=.03);glass=glass.m;outline('glass',[rrect(sw,sh,.001,2,0,by)],.0005,.0001,glass,T(z=.0062),1)
    led=simple('ledlens',(.14,.14,.145),.28,coat=1);leds=[]
    def LED(x,y):lathe('ledr',[(.0027,0),(.0027,.0004),(.0021,.0006),(.0020,0)],blk,16,T(x,y,.0108));lathe('led',[(0,.0013),(.0011,.0011),(.0018,.0004),(.0020,-.0004)],led,16,T(x,y,.0108));leds.append([x,y,.0122])
    for i in range(n):LED((i-(n-1)/2)*sp,ly)
    ns=len(leds)
    for sx in(-1,1):
        for k in range(L['side']):LED(sx*(bw/2+.0012),by+sh*.42-k*.0085)
    out.update(screen=[0,by,.0070,sw-.0012,sh-.0012],leds=leds,nshift=ns)
    if L['top']: # 顶部碳纤维护罩
        sweep('shroud',smooth_loop([(-.084,.0640,-.004),(-.066,.0800,-.004),(-.030,.0842,-.004),(.030,.0842,-.004),(.066,.0800,-.004),(.084,.0640,-.004)],10,False),lambda i,t:ell(.0030,.0115,20,3),cb,up=(0,0,1),ang=60)
    cm={}
    for x,y,dia,c,t in L['btn']:
        if c not in cm:l=lin(c);yy=.3*l[0]+.55*l[1]+.15*l[2];cm[c]=simple('cap%d'%len(cm),tuple(max(.014,(v*.82+yy*.18)*.66+.006) for v in l),.62,bump=(420,.25,.0004),spec=.35)
        r=dia/2000;z=.0046 if abs(x)<.09 else .0085 if abs(x)<.12 else .0155
        lathe('collar',[(r+.0021,z-.004),(r+.0021,z+.0022),(r+.0016,z+.0030),(r+.0007,z+.0030),(r+.0004,z+.0024),(r+.0004,z-.002)],ano,40,T(x,y,0));lathe('cap',[(0,z+.0040),(r*.70,z+.0041),(r*.88,z+.0044),(r*.96,z+.0040),(r*1.0,z+.0032),(r*1.0,z-.002)],cm[c],36,T(x,y,0))
        if t in('PIT','N','FAIL','OT'): # 防误触半圈护沿
            a0=.9 if x<0 else math.pi-.9-1.6;p=[(x+(r+.0032)*math.cos(a0+1.6*i/18+math.pi/2*(1 if x<0 else 0)),y+(r+.0032)*math.sin(a0+1.6*i/18+math.pi/2*(1 if x<0 else 0)),z+.0030) for i in range(19)];sweep('guard',p,lambda i,t:ell(.0010,.0040,10,3),ano,up=(0,0,1),ang=50)
    rub=simple('knob',(.020,.020,.022),.50,bump=(1200,.1,.0002),dirt=.45);wp=simple('whitepaint',(.80,.80,.77),.5);skirt=simple('skirt',(.014,.014,.015),.45)
    kr={}
    for i,(x,y,rr,m_,t,c,sty) in enumerate(L['rot']):
        r=rr/1000;R0=T(x,y,0,rz=math.radians([-20,34,58,-46,15][i%5]))
        if c not in kr:kr[c]=simple('ring%d'%len(kr),tuple(v*.70+.006 for v in lin(c)),.5)
        lathe('kbase',[(r+.0050,.0042),(r+.0050,.0050),(r+.0046,.0054),(r*.98,.0056)],skirt,56,T(x,y,0));lathe('kring',[(r*.98,.0054),(r*.98,.0070),(r*.93,.0076),(r*.74,.0077)],kr[c],48,R0)
        k=r*.72;lathe('knob',[(k*1.03,.0070),(k*1.03,.0085),(k,.0092),(k*.985,.0196),(k*.93,.0208),(k*.86,.0212),(0,.0212)],rub,80,R0,mod=lambda i,q,z:q*(1-.05*(i%4<2)) if q>k*.95 and .009<z<.020 else q,ang=30)
        outline('ptr',[rrect(.0014,r*.26,.0003,2,0,r*.86)],.0004,.0001,wp,R0@T(z=.0078),1);outline('ptr2',[rrect(.0010,.0092,.0002,1)],.0002,.0001,wp,R0@T(y=k*1.0,z=.0145,rx=math.pi/2),1)
    twc=[simple('tw%d'%i,c,.5,metal=0.,dirt=.4) for i,c in enumerate(((.018,.018,.020),(.018,.018,.020)))]
    for i,(x,y,t,k) in enumerate(L['tw']):
        R=.0125 if k else .0110;zc=(.0135 if k else .0110)-R+.0024;w=.0031 if k else .0027
        lathe('tw',[(0,-w),(R*.93,-w),(R,-w*.8),(R,w*.8),(R*.93,w),(0,w)],twc[k],60,T(x,y,zc,ry=math.pi/2),mod=lambda i,q,z:q*(1-.055*(i%5<1)) if q>R*.95 else q,ang=25)
        outline('twp',[rrect(.0024,.0010,.0002,1)],.0003,.0001,wp,T(x-(1 if x>0 else -1)*(.0066 if k else -.0060),y,.0135 if k else .0118),1)
    for x,y in L['scr']:
        for s in(1,-1):
            z=.0046 if abs(x)<.08 else .0070;lathe('scr',[(.0027,z-.001),(.0027,z+.0010),(.0022,z+.0017),(.0012,z+.0018),(.0012,z+.0006),(0,z+.0006)],tit,24,T(x*s,y,0))
    # 背面：换挡拨片（会动）、离合拨片、快拆毂
    pd=carbon('paddle',gloss=.10,coat=1,tow=.0018,dust=.06);h=.0035 if era==2021 else 0
    for s in(1,-1):
        a=[(.046,.030),(.080,.040+h),(.112,.047+h),(.140,.047+h),(.151,.038),(.152,.018),(.146,.006),(.124,.003),(.085,.006),(.046,.010)];o=outline('padR' if s>0 else 'padL',[smooth_loop([(x*s,y) for x,y in a],5)],.0017,.0008,pd,T(z=-.036,ry=s*.05),2);o['pad']=s
        a=[(.050,-.016),(.085,-.018),(.118,-.024),(.141,-.032),(.146,-.046),(.136,-.056),(.112,-.052),(.083,-.042),(.050,-.034)];outline('clutch',[smooth_loop([(x*s,y) for x,y in a],5)],.0016,.0008,pd,T(z=-.041,ry=s*.05),2)
        lathe('pivot',[(.0045,-.028),(.0045,-.044),(.003,-.045),(0,-.045)],alu,20,T(s*.056,.020,0));lathe('pivot',[(.0045,-.028),(.0045,-.046),(.003,-.047),(0,-.047)],alu,20,T(s*.058,-.026,0))
    lathe('hub',[(.030,-.028),(.031,-.040),(.034,-.044),(.034,-.058),(.026,-.062),(.026,-.075)],ano,64);lathe('qr',[(.037,-.047),(.038,-.049),(.038,-.055),(.037,-.057)],simple('qr',(.42,.05,.03),.35,metal=.9),64);lathe('col',[(.018,-.07),(.018,-.30)],carbon('colm'),40)
    return out
def smooth_poly(q,r,n=5):
    """圆角多边形"""
    q=np.array(q,float);o=[];m=len(q)
    for i in range(m):
        a,b,c=q[i-1],q[i],q[(i+1)%m];u=(a-b)/np.linalg.norm(a-b);v=(c-b)/np.linalg.norm(c-b);k=min(r,np.linalg.norm(a-b)*.45,np.linalg.norm(c-b)*.45);p0,p2=b+u*k,b+v*k
        for j in range(n+1):
            t=j/n;o.append((1-t)**2*p0+2*t*(1-t)*b+t*t*p2)
    return np.array(o)
if __name__=='__main__':
    import sys
    era=int(sys.argv[1]);s=reset();build(era)
    hands=len(sys.argv)>2 and 'h' in sys.argv[2]
    if hands:
        import poses;poses.add(era,(.46,.46,.455),(.022,.028,.040),(.018,.030,.055))
    root=T(0,.655,-.485,rx=-.30);M=M_G2B@root
    for o in list(D.objects):o.matrix_world=M@o.matrix_world
    up=np.load('out/skyeq_rain08.npy');m=up.mean(1,keepdims=True).repeat(1024,1);az=np.arange(1024)/1024*2*np.pi;m=m*(1+.8*np.cos(az-1))[None,:,None];env=np.concatenate([m[::-1],np.ones_like(m)*.12]);world_eq(env.astype(np.float32),1.3)
    v=sys.argv[2] if len(sys.argv)>2 else ''
    if 's' in v:cam_eye(g2b([.45,.90,-.10]),g2b([.06,.655,-.485]),fov=26)
    elif 'b' in v:cam_eye(g2b([.35,.75,-1.0]),g2b([.0,.655,-.485]),fov=30)
    else:cam_eye(g2b([0,.80,.02]),g2b([0,.655,-.485]),fov=27)
    render(f'out/w_{era}{v}.jpg',1500,1040,24,exp=.4);print('tris',sum(len(o.data.polygons) for o in D.objects if o.type=='MESH'))
