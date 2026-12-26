from lib import *
from glove import sleeve
EYE=[0,.845,-.08]
def paint(name,col,rough=.28,flake=.35,dust=.18,metal=0.,groove=None):
    m=N(name);v=m.n('ShaderNodeTexVoronoi');m.l(m.obj(),v.inputs['Vector']);v.inputs['Scale'].default_value=2600
    c=m.mix(m.math('MULTIPLY',m.ramp(v.outputs['Color'],.75,1),flake*.5),col,tuple(min(1,x*1.8+.05) for x in col));n2=m.noise(7,6,.62);n3=m.noise(90,3)
    c=m.mix(m.math('MULTIPLY',m.ramp(n2,.45,.78),dust),c,(.17,.15,.125));sp=m.ramp(m.noise(380,2,.5),.70,.76,0,.55*dust*3);c=m.mix(sp,c,(.05,.045,.04));c=ao_dirt(m,c,.45,.012,(.02,.019,.018))
    m.l(c,m.b.inputs['Base Color']);m.set(Metallic=metal,Roughness=rough,Coat_Weight=1.,Specular_IOR_Level=.5);m.l(m.math('ADD',m.math('MULTIPLY',m.ramp(n2,.35,.75),.14),.035),m.b.inputs['Coat Roughness']);m.l(m.bump(m.noise(260,2),.04,.0004),m.b.inputs['Coat Normal']);return m.m
def wetall(skip=('glove','suit','cuff','ledlens','lcdglass')):
    for m in D.materials:
        if not m.node_tree or 'Principled BSDF' not in m.node_tree.nodes:continue
        t=m.node_tree;b=t.nodes['Principled BSDF']
        if any(m.name.startswith(s) for s in skip):
            if m.name[:4] in('glov','suit','cuff'):
                l=b.inputs['Base Color'].links
                if l:
                    q=t.nodes.new('ShaderNodeMix');q.data_type='RGBA';q.blend_type='MULTIPLY';q.inputs[0].default_value=1;q.inputs[7].default_value=(.55,.55,.57,1);src=l[0].from_socket;t.links.new(src,q.inputs[6]);t.links.new(q.outputs[2],b.inputs['Base Color'])
                b.inputs['Coat Weight'].default_value=.25;b.inputs['Coat Roughness'].default_value=.45
            continue
        w=N.__new__(N);w.m=m;w.t=t;w.b=b;hs=[]
        ge=w.n('ShaderNodeNewGeometry');sx=w.n('ShaderNodeSeparateXYZ');w.l(ge.outputs['Normal'],sx.inputs[0]);up=w.ramp(sx.outputs[2],-.25,.55,.35,1)
        for sc,rmax,th in((330,.45,.66),(640,.45,.42),(1150,.44,.25),(2100,.42,.15)):
            v=w.n('ShaderNodeTexVoronoi');w.l(w.obj(),v.inputs['Vector']);v.inputs['Scale'].default_value=sc;s=w.n('ShaderNodeSeparateColor');w.l(v.outputs['Color'],s.inputs[0]);r=w.math('MULTIPLY',w.math('MULTIPLY',w.ramp(s.outputs[0],th,1),rmax),up);q=w.math('DIVIDE',v.outputs['Distance'],w.math('ADD',r,.002));hs.append(w.math('MULTIPLY',w.math('SQRT',w.math('MAXIMUM',w.math('SUBTRACT',1.,w.math('MULTIPLY',q,q)),0.)),w.math('MULTIPLY',r,1/sc)))
        h=w.math('MAXIMUM',w.math('MAXIMUM',hs[0],hs[1]),w.math('MAXIMUM',hs[2],hs[3]))
        for inp in(('Coat Normal',) if 'glass' not in m.name else ('Normal','Coat Normal')):
            l=b.inputs[inp].links;src=l[0].from_socket if l else None;k=w.bump(h,1.,1.0,src);w.l(k,b.inputs[inp])
        if 'glass' not in m.name:
            b.inputs['Coat Weight'].default_value=1.;b.inputs['Coat IOR'].default_value=1.42
            for l in list(b.inputs['Coat Roughness'].links):t.links.remove(l)
            b.inputs['Coat Roughness'].default_value=.05
def tube(name,pts,r,mat,n=14,seg=60,flat=1.,up=(0,1,0),xf=None):
    p=smooth_loop(pts,max(2,seg//max(1,len(pts)-1)),False);rr=(lambda t:r) if not callable(r) else r
    return sweep(name,p,lambda i,t:ell(rr(t)*flat,rr(t),n),mat,xf,up=up,ang=180)
def foil(name,pts,chord,thick,mat,n=26,seg=30,ends=(1.,1.),twist=0.,up=None):
    """弦向沿车长的翼型杆：前缘圆、后缘尖。chord/thick 可为 t 的函数；ends 两端厚度倍数（与车身的过渡圆角）"""
    P=smooth_loop(pts,max(2,seg//max(1,len(pts)-1)),False) if len(pts)>2 else np.linspace(pts[0],pts[1],seg);P=np.asarray(P,float);m=len(P);tg=np.gradient(P,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True);ch=chord if callable(chord) else (lambda t:chord);th=thick if callable(thick) else (lambda t:thick)
    u=np.linspace(0,2*np.pi,n,endpoint=False);x=.5*(1-np.cos(u));y=np.sign(np.sin(u))*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4)*5;v=[];f=[]
    for i in range(m):
        t=i/(m-1);z=np.array([0,math.sin(twist),math.cos(twist)]);z=z-tg[i]*(z@tg[i]);z/=np.linalg.norm(z);w=np.cross(tg[i],z);e0=1+(ends[0]-1)*math.exp(-t*m/2.6);e1=1+(ends[1]-1)*math.exp(-(1-t)*m/2.6);e=e0*e1
        for a,b in zip(x,y):v.append(P[i]+z*(a-.36)*ch(t)*(1+.35*(e-1))+w*b*th(t)*.5*e)
        if i:
            for q in range(n):a=(i-1)*n+q;b=(i-1)*n+(q+1)%n;f.append((a,b,b+n,a+n))
    f.append(list(range(n)));f.append([(m-1)*n+q for q in range(n)][::-1]);return mesh(name,v,f,mat,True,60)
def build(era,cfg):
    """cfg: main, second, halo(bool), num。全部坐标为游戏坐标，最后统一转换。"""
    keep=set(D.objects);old=era==2008;wide=era>=2017;out={}
    cb=carbon('tub_carbon',gloss=.16,coat=.9,tow=.0022,dust=.22,rot=45);cm=carbon('tub_matte',gloss=.42,coat=.35,tow=.0022,dust=.5,base=(.02,.02,.022));ck=carbon('ext_carbon',gloss=.07,coat=1,tow=.0024,dust=.15)
    p1=paint('paint1',cfg['main'],metal=cfg.get('metal',0.));p2=paint('paint2',cfg['second']);blk=simple('rubberseal',(.018,.018,.018),.7,bump=(400,.3,.0006),dirt=.4);alu=simple('alu2',(.5,.51,.53),.35,metal=1,bump=(600,.1,.0003),dirt=.5);tit=simple('ti2',(.36,.33,.30),.38,metal=1,dirt=.5);gold=simple('gold',(.55,.38,.12),.4,metal=1,dirt=.3)
    foam=N('headrest');w=foam.n('ShaderNodeTexWave',bands_direction='DIAGONAL');foam.l(foam.obj(),w.inputs['Vector']);w.inputs['Scale'].default_value=300;foam.l(foam.mix(foam.ramp(foam.noise(14,5),.45,.8,0,.5),(.030,.030,.033),(.085,.078,.068)),foam.b.inputs['Base Color']);foam.set(Roughness=.86,Sheen_Weight=.2,Specular_IOR_Level=.25);foam.l(foam.bump(w.outputs['Fac'],.25,.0006,foam.bump(foam.noise(22,3),.5,.006)),foam.b.inputs['Normal']);foam=foam.m
    # ---- 护圈与舱壁 ----
    rimh=.0
    half=[(0,.668,-.690),(.07,.667,-.684),(.135,.662,-.660),(.185,.656,-.610),(.222,.652,-.530),(.248,.652,-.42),(.264,.655,-.28),(.272,.664,-.12),(.274,.682,.04),(.272,.705,.20),(.268,.725,.36)]
    if old: half=[(x*.98,y+.006,z) for x,y,z in half]
    rim=smooth_loop([(-x,y,z) for x,y,z in half[::-1]]+half[1:],8,False)
    sweep('rim',rim,lambda i,t:np.array([[-.012,-.020],[-.013,-.004],[-.010,.004],[-.003,.0085],[.006,.0085],[.0125,.004],[.0150,-.006],[.0155,-.020]]),cb,up=(0,1,0),ang=60)
    sweep('seal',rim+np.array([0,.0065,0]),lambda i,t:ell(.0042,.0048,8)+np.array([-.004,.002]),blk,up=(0,1,0),ang=180)
    n=len(rim);v=[];f=[];c0=np.array([0,0,0]);lv=[(0,-.012,.0),(.004,-.05,.0),(.010,-.12,.0),(.012,-.20,.01),(.03,-.29,.05),(.09,-.34,.10)]
    for k,(ins,dy,_) in enumerate(lv):
        for p in rim:
            d=np.array([p[0],0,p[2]+.10]);d/=np.linalg.norm(d)+1e-9;q=p-d*(ins+.002);v.append((q[0],p[1]+dy,q[2]))
        if k:
            for i in range(n-1):a=(k-1)*n+i;f.append((a,a+1,a+n+1,a+n))
    mesh('inner',v,f,cm,True,180);mesh('floor',[(-.3,.32,-1.2),(.3,.32,-1.2),(.3,.32,.6),(-.3,.32,.6)],[(0,1,2,3)],cm)
    # 舱内：护垫、线束、开关、铭牌
    for s in(1,-1):
        pd=smooth_loop([(s*.246,.575,-.50),(s*.262,.572,-.32),(s*.267,.575,-.12),(s*.268,.585,.06)],10,False);sweep('pad',pd,lambda i,t:ell(.010*min(1,min(t,1-t)*14+.3),.040,20,3.2),foam,up=(0,1,0),ang=180)
        tube('loom',[(s*.232,.628,-.56),(s*.250,.622,-.42),(s*.262,.628,-.25),(s*.266,.640,-.08),(s*.264,.655,.10)],.0042,simple('braid',(.03,.03,.032),.75,bump=(1800,.9,.0008)),10,80)
        for z,x,y in((-.47,.243,.625),(-.30,.258,.6255),(-.13,.2645,.636)):
            tube('clip',[(s*x,y-.0085,z),(s*(x-.0065),y,z),(s*x,y+.0085,z)],.0011,alu,6,10);lathe('scr',[(.0030,0),(.0030,.0018),(.0012,.0022),(0,.0014)],tit,14,T(s*(x+.001),y+.0125,z,ry=-s*math.pi/2))
    tube('tubeR',[(.224,.610,-.57),(.244,.603,-.44),(.258,.604,-.27),(.262,.610,-.05)],.0028,simple('bluetube',(.04,.10,.28),.4),8,60);tube('tubeL',[(-.224,.612,-.57),(-.244,.606,-.44),(-.258,.607,-.27),(-.262,.612,-.05)],.0026,simple('redtube',(.35,.03,.02),.45),8,60)
    lab=lambda t,x,y,z,ry,w,h,bg,fg:label(t,x,y,z,ry,w,h,bg,fg)
    # 右侧灭火/断电拨杆，左侧制动平衡旋钮
    bx=outline('swbox',[rrect(.052,.030,.004,5)],.007,.002,simple('swbox',(.028,.028,.03),.5,bump=(900,.2,.0003),dirt=.4),T(.246,.600,-.385,ry=-math.pi/2+.10),3)
    for i,cc in enumerate(((.5,.03,.02),(.6,.36,.02))):
        lathe('tgn',[(.0052,0),(.0052,.0022),(.0040,.0032),(0,.0032)],alu,6,T(.2375,.600,-.398+i*.026,ry=-math.pi/2));tube('tgl',[(.236,.600,-.398+i*.026),(.224,.604+.004*i,-.398+i*.026)],lambda t:.0016+.0012*t,simple('tg%d'%i,cc,.4),10,8)
    lathe('bias',[(.013,0),(.0135,.002),(.0135,.013),(.012,.015),(0,.015)],simple('biask',(.35,.03,.02),.4,metal=.6,dirt=.4),60,T(-.245,.603,-.40,ry=math.pi/2),mod=lambda i,q,z:q*(1-.05*(i%4<2)) if q>.0132 else q)
    # 头枕
    hy=.0 if wide else -.012
    for s in(1,-1):
        hp=smooth_loop([(s*.222,.716+hy,-.10),(s*.224,.722+hy,-.05),(s*.222,.730+hy,.03),(s*.212,.738+hy,.14),(s*.190,.745+hy,.26)],10,False)
        sweep('head',hp,lambda i,t:ell(.036*min(1,.45+t*6),.062*min(1,.40+t*7),26,3.4),foam,up=(0,1,0),ang=180)
        sweep('headtop',hp+np.array([s*.036,.012,0]),lambda i,t:ell(.024*min(1,.5+t*6),.048*min(1,.5+t*6),20,3.),cb,up=(0,1,0),ang=60)
        lathe('hpin',[(.006,0),(.006,.004),(.004,.006),(0,.006)],gold,20,T(s*.252,.775+hy,.0,rx=-math.pi/2))
    # ---- 机身外壳 ----
    top0=.655
    if old: S=[[-.66,.535,.250,.132,3.2],[-.80,.538,.236,.128,3.2],[-1.05,.535,.208,.118,3.0],[-1.45,.525,.172,.104,2.8],[-1.85,.500,.140,.090,2.6],[-2.25,.455,.108,.070,2.4],[-2.6,.405,.075,.046,2.2],[-2.80,.385,.045,.026,2.0]]
    elif era==2016: S=[[-.66,.530,.252,.134,3.4],[-.80,.528,.236,.130,3.4],[-1.05,.515,.210,.120,3.2],[-1.50,.485,.176,.108,3.0],[-1.90,.430,.142,.092,2.8],[-2.20,.360,.112,.072,2.6],[-2.45,.285,.085,.052,2.4],[-2.72,.235,.052,.034,2.2]]
    else: S=[[-.66,.525,.256,.138,3.4],[-.80,.522,.240,.134,3.4],[-1.05,.510,.214,.124,3.3],[-1.50,.485,.178,.112,3.1],[-1.90,.440,.145,.096,2.9],[-2.25,.370,.112,.074,2.6],[-2.55,.295,.082,.052,2.4],[-2.78,.245,.052,.034,2.2]]
    loft('nose',sm_secs(S,10),p1,None,72,True,60);SS=sm_secs(S,24);topy=lambda z:float(np.interp(-z,-SS[:,0],SS[:,1]+SS[:,3]));hwz=lambda z:float(np.interp(-z,-SS[:,0],SS[:,2]))
    # 方向盘后面的隔板：碳纤维面板、加强筋、铆钉、转向柱、线束与管路
    q0=S[0];se=lambda k,n=72:[(np.sign(math.cos(a))*abs(math.cos(a))**(2/q0[4])*q0[2]*k,np.sign(math.sin(a))*abs(math.sin(a))**(2/q0[4])*q0[3]*k) for a in np.linspace(0,2*math.pi,n,endpoint=False)]
    BX=T(0,q0[1],q0[0]+.006);hol=[[(x+cx,y+cy) for x,y in rrect(w,h,r,5)] for cx,cy,w,h,r in((-.150,.062,.070,.040,.012),(.150,.062,.070,.040,.012),(-.078,.066,.040,.032,.010),(.078,.066,.040,.032,.010))]
    outline('bulk',[se(.998)]+hol,.0035,.0012,cm,BX,2);mesh('bulkb',[(-.24,.40,q0[0]-.004+.0045),(.24,.40,q0[0]+.0005),(.24,.655,q0[0]+.0005),(-.24,.655,q0[0]+.0005)],[(0,1,2,3)],simple('bulkdark',(.010,.010,.011),.75,bump=(300,.4,.0008)))
    for x0,x1,y0,y1 in((-.21,.21,.030,.030),(-.042,-.042,.032,.112),(.042,.042,.032,.112)):tube('rib',[(x0,q0[1]+y0,q0[0]+.011),(x1,q0[1]+y1,q0[0]+.011)],.0042,cm,10,8,1.5)
    for a in np.linspace(.12,math.pi-.12,17):
        c_,s_=math.cos(a),math.sin(a);lathe('rivet',[(.0034,0),(.0030,.0014),(0,.0018)],tit,14,T(np.sign(c_)*abs(c_)**(2/q0[4])*q0[2]*.93,q0[1]+abs(s_)**(2/q0[4])*q0[3]*.915,q0[0]+.0095))
    gait=simple('gaiter',(.016,.016,.017),.68,bump=(500,.3,.0006),dirt=.5);d_=np.array([0,-math.sin(-.30),0]);tube('column',[(0,.598,-.53),(0,.585,-.60),(0,.570,q0[0]+.004)],.017,alu,28,16)
    sweep('gait',np.array([[0,.572+.0105*t,q0[0]+.004+.045*t] for t in np.linspace(0,1,60)]),lambda i,t:ell(.036-.013*t+.0028*math.sin(t*50),.036-.013*t+.0028*math.sin(t*50),36),gait,up=(0,1,0),ang=180)
    brd=simple('braid2',(.022,.022,.024),.75,bump=(1800,.9,.0008));hs=simple('hshrink',(.05,.045,.012),.55,dirt=.4)
    for i,(x,r) in enumerate(((-.108,.0056),(-.096,.0040),(.100,.0050),(.113,.0036),(.122,.0030))):
        s_=1 if x>0 else -1;P_=[(x*.55,.560,q0[0]+.030),(x*.80,.600+.004*(i%3),q0[0]+.032),(x,.628+.005*(i%2),q0[0]+.024),(x*1.28,.640,q0[0]+.026),(s_*.196,.632,q0[0]+.050),(s_*.226,.622,-.56)];tube('hloom',P_,r,brd,10,60);tube('hs',[P_[2],tuple(np.array(P_[2])+.25*(np.array(P_[3])-np.array(P_[2])))],r*1.18,hs if i%2 else gait,10,6)
    for x in(-.062,.062):lathe('conn',[(.0115,0),(.0115,.010),(.0100,.0115),(.0100,.019),(.0085,.020),(0,.018)],alu if x>0 else tit,30,T(x,q0[1]+.092,q0[0]+.010),mod=lambda i,q,z:q*(1-.05*(i%3<1)) if q>.0112 else q)
    def topat(x,z):
        i=int(np.argmin(abs(SS[:,0]-z)));s=SS[i];return s[1]+s[3]*max(0,1-abs(x/s[2])**s[4])**(1/s[4])
    # 舱口前罩：由护圈外缘落到机身侧面
    v=[];f=[];m=0
    for p in rim:
        d=np.array([p[0],0,0 if abs(p[0])>.2 else (p[2]+.4)]);d/=np.linalg.norm(d)+1e-9;fr=max(0,min(1,(-p[2]-.50)/.18));row=[]
        for t in np.linspace(0,1,9):
            o=.014+.085*t*(1-.25*fr);dy=-.004-.012*t-.13*t**2.6*(1-fr)-.02*fr*t;row.append((p[0]+d[0]*o,p[1]+dy,p[2]+d[2]*o))
        v+=row
    for i in range(n-1):
        for k in range(8):a=i*9+k;f.append((a,a+1,a+10,a+9))
    mesh('cowl',v,f,p1,True,70)
    for s in(1,-1):loft('side',sm_secs([[-.62,.50,.05,.13,3.2,s*.235],[-.30,.50,.06,.15,3.2,s*.285],[.10,.52,.06,.16,3.2,s*.305],[.60,.54,.06,.17,3.2,s*.30]],6),p1,None,40)
    # 侧箱 + 导流
    for s in(1,-1):
        z0=-.12 if wide else -.30;loft('pod',sm_secs([[z0,.455,.150,.115,3.6,s*.54],[z0+.03,.455,.176,.135,3.6,s*.54],[z0+.30,.452,.195,.140,3.4,s*.545],[.7,.44,.19,.135,3.2,s*.54]],6),p1,None,48,True,60)
        loft('podin',[[z0-.002,.455,.130,.095,3.6,s*.54],[z0+.004,.455,.130,.095,3.6,s*.54]],(D.materials.get('inlet') or simple('inlet',(.004,.004,.004),.9)),None,40)
        if not old:
            for z,x,h in((-.42,.50,.46),(-.55,.40,.40)) if wide else ((-.45,.47,.40),):outline('vane',[smooth_loop([(0,0),(.12,.0),(.17,.10),(.16,h-.05),(.10,h),(.03,h-.02),(-.02,.12)],5)],.003,.0012,ck,T(s*x,.08,z,ry=math.pi/2+s*.22),2)
            outline('floor',[[(0,0),(.32,.02),(.36,.40),(.34,.9),(0,.9)]],.004,.0015,ck,T(s*.34,.085,-.42,rx=math.pi/2,sx=s),2)
    # 车鼻细节：接缝、快拆螺钉、皮托管、天线、色带
    sz=lambda z:[(x,topat(x,z)+.0004,z) for x in np.linspace(-.92,.92,33)*hwz(z)]
    for z in(-.86,-1.32,-2.05):
        sweep('seam',np.array(sz(z)),lambda i,t:np.array([[-.0009,-.001],[.0009,-.001],[.0009,.0004],[-.0009,.0004]]),simple('seam',(.006,.006,.006),.9),up=(0,1,0),ang=10)
        for x in(-.75,-.35,.35,.75):
            x*=hwz(z);zz=z+.022;y=topat(x,zz);lathe('dzus',[(.0062,0),(.0060,.0008),(.0030,.0011),(.0008,.0004),(0,.0004)],tit,20,T(x,y,zz,rx=-math.pi/2,ry=0))
    # 中央色带
    zs=np.linspace(-.90,-2.70,60);v=[];f=[]
    for i,z in enumerate(zs):
        w0=.030+.022*(i/59)
        for x in np.linspace(-w0,w0,7):v.append((x,topat(x,z)+.0006,z))
        if i:
            for k in range(6):a=(i-1)*7+k;f.append((a,a+1,a+8,a+7))
    mesh('band',v,f,p2,True,180)
    yb=topat(0,-1.12);tube('pitot',[(0,yb-.005,-1.12),(0,yb+.050,-1.135),(0,yb+.062,-1.15)],lambda t:.0046-.001*t,ck,14,16);tube('pitotn',[(0,yb+.061,-1.14),(0,yb+.0615,-1.235)],lambda t:.0028-.0009*t,alu,12,8)
    lathe('antb',[(.012,0),(.011,.004),(.004,.010),(.0035,.012)],blk,24,T(.05,topat(.05,-.98)-.001,-.98,rx=-math.pi/2));tube('ant',[(.05,topat(.05,-.98),-.98),(.05,topat(.05,-.98)+.085,-.968)],lambda t:.0024-.0012*t,blk,8,8)
    for s in(1,-1): # 鼻侧摄像头舱
        z=-2.02 if not old else -2.3;y=topat(hwz(z)*.6,z);loft('cam',[[z-.055,y+.022,.006,.006,2,s*(hwz(z)+.02)],[z-.03,y+.022,.022,.016,2.4,s*(hwz(z)+.02)],[z+.03,y+.022,.024,.017,2.6,s*(hwz(z)+.02)],[z+.06,y+.022,.014,.010,2.2,s*(hwz(z)+.02)]],simple('campod',(.02,.02,.022),.35,coat=.6),None,28)
    # ---- 光环 ----
    if cfg['halo']:
        hm=N('halo');hm.set(Coat_Weight=.35,Coat_Roughness=.32,Specular_IOR_Level=.4);hn=hm.noise(16,5);hm.l(hm.mix(hm.ramp(hn,.4,.8,0,.45),(.016,.017,.019),(.05,.047,.043)),hm.b.inputs['Base Color']);hm.l(hm.math('ADD',.40,hm.math('MULTIPLY',hn,.2)),hm.b.inputs['Roughness']);hm.l(hm.bump(hm.noise(700,2),.12,.0003),hm.b.inputs['Normal']);hm=hm.m
        h=[(0,.950,-.655),(.085,.952,-.637),(.165,.953,-.575),(.234,.951,-.468),(.282,.945,-.32),(.304,.930,-.14),(.312,.893,.04),(.312,.850,.20),(.306,.780,.33),(.300,.70,.40)]
        hp=smooth_loop([(-x,y,z) for x,y,z in h[::-1]]+h[1:],8,False);hs=lambda i,t:(lambda q,k:np.stack([np.where(q[:,0]<0,q[:,0]*(1+.42*k),q[:,0]),q[:,1]*(1-.30*k*np.clip(-q[:,0]/.03,0,1))],1))(ell(.0262+.0050*math.exp(-((t-.5)/.10)**2),.0228+.0016*math.exp(-((t-.5)/.12)**2),30,2.25),math.exp(-((abs(t-.5)-.20)/.10)**2));sweep('halo',hp,hs,hm,up=(0,1,0),ang=180)
        # 整流罩分缝与小翼
        for i in(26,40,len(hp)-41,len(hp)-27):
            sweep('hseam',[hp[i]-(hp[i+1]-hp[i-1])*.03,hp[i]+(hp[i+1]-hp[i-1])*.03],lambda k,t:ell(.0270,.0240,28,2.3),blk,up=(0,1,0))
        # 中柱：流线截面，弦长约 100，最厚约 17，上下端展宽后并入顶环与车鼻
        zt=-.655;sp=smooth_loop([(0,.9560,-.650),(0,.9300,-.662),(0,.8700,-.690),(0,.8000,-.727),(0,.7300,-.772),(0,.6800,-.806),(0,.6420,-.832)],8,False);m_=len(sp);u=np.linspace(0,2*np.pi,34,endpoint=False);x=.5*(1-np.cos(u));y=np.sign(np.sin(u))*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4)*5;v=[];f=[]
        for i,p in enumerate(sp):
            t=i/(m_-1);top=math.exp(-((t)/.075)**1.5);bot=math.exp(-((1-t)/.10)**1.4);ch=.098+.050*top+.075*bot+.012*t;th=.0172+.070*top+.034*bot
            for a_,b_ in zip(x,y):v.append((p[0]+b_*th*.5,p[1],p[2]+(a_-.40)*ch))
            if i:
                for q in range(34):a=(i-1)*34+q;c=(i-1)*34+(q+1)%34;f.append((a,c,c+34,a+34))
        o=mesh('strut',v,f,hm,True,180);o['pillar']=1
        # 中柱脚座：底板与四颗螺栓
        yb=topat(0,-.83);o=loft('strutfoot',[[-.905,yb-.012,.010,.016,2,0],[-.88,yb-.008,.026,.016,2.2,0],[-.82,yb-.004,.034,.017,2.6,0],[-.775,yb-.004,.030,.017,2.4,0],[-.745,yb-.006,.012,.014,2,0]],hm,None,36,True,180)
        for zz in(-.872,-.79):
            for sx in(1,-1):lathe('bolt',[(.0050,0),(.0050,.0030),(.0040,.0040),(.0020,.0040),(.0020,.0015),(0,.0015)],tit,18,T(sx*.0235,topat(.0235,zz)+.0065,zz,rx=-math.pi/2))
        # 顶环上的气动附件：前缘小翼与两排涡流片
        for sx in(1,-1):
            foil('hwing',[(sx*.030,.9790,-.668),(sx*.080,.9850,-.655),(sx*.122,.9840,-.628)],.034,.0042,ck,20,16,(1.5,1.),-.10);foil('hwpost',[(sx*.050,.972,-.655),(sx*.050,.982,-.660)],.020,.0035,ck,16,6)
            for i in range(5):
                q=hp[len(hp)//2+sx*(13+i*4)];foil('vg',[(q[0],q[1]+.022,q[2]),(q[0]+sx*.002,q[1]+.034,q[2]+.004)],.020,.0024,ck,14,5)
        # 后部安装座：伸到头枕两侧的支臂与接耳
        for sx in(1,-1):
            loft('hmount',[[.02,.838,.020,.030,2.6,sx*.318],[.10,.815,.024,.048,2.8,sx*.318],[.20,.775,.026,.060,2.8,sx*.314],[.32,.725,.026,.050,2.8,sx*.306]],ck,None,30,True,180)
            for zz,yy in((.07,.846),(.13,.832)):lathe('bolt',[(.0055,0),(.0055,.0035),(.0040,.0045),(0,.0040)],tit,18,T(sx*.300,yy,zz,ry=-sx*math.pi/2))
        # 原创图形：顶环前缘两段色带（用细环贴面表示）
        for i in(len(hp)//2-9,len(hp)//2+9):
            seg=hp[i-1:i+2];sweep('hband',seg,lambda k,t:ell(.0269,.0239,28,2.3),p2,up=(0,1,0),ang=180)
    else:
        if old: # 小挡风唇
            pass
    # ---- 后视镜 ----
    mx,my,mz,mw,mh=(.565,.748,-.76,.152,.050) if wide else (.485,.735,-.68,.150,.056) if not old else (.468,.728,-.72,.150,.055);out['mir']=[]
    for s in(1,-1):
        yaw=-s*(.30 if wide else .25);X=T(s*mx,my,mz,ry=yaw);n0=set(D.objects)
        loft('mirh',sm_secs([[-.088,0,.020,.006,2.0],[-.074,0,.050,.018,2.4],[-.045,0,.076,.028,3.0],[-.012,0,.0835,.0322,4.0],[.004,0,.0835,.0325,4.4]],6),ck if wide else p1,X,56,False,180)
        outline('mirlip',[rrect(.167,.065,.015,8),rrect(mw+.002,mh+.002,.010,8)],.0030,.0012,ck,X@T(z=.003),3)
        out['mir'].append([s*mx,my,mz,yaw,mw,mh])
        if wide: # 两根扁平翼型支架 + 镜壳下的导流片 + 外侧立片
            foil('ms1',[(s*(mx-.055),my-.022,mz-.030),(s*(mx-.135),my-.060,mz+.010),(s*.345,.640,-.640),(s*.250,.612,-.600)],lambda t:.013+.007*t,.0050,ck,24,34,(1.3,2.0));foil('ms2',[(s*(mx+.030),my-.030,mz-.025),(s*(mx+.022),.640,-.600),(s*(mx+.010),.560,-.340)],lambda t:.015+.010*t,.0048,ck,24,26,(1.3,1.8))
            foil('mvane',[(s*(mx-.105),my-.046,mz-.020),(s*mx,my-.052,mz-.030),(s*(mx+.098),my-.040,mz-.045)],.046,.0042,ck,22,24,(1,1),-.12);outline('mend',[smooth_loop([(-.050,-.036),(.020,-.040),(.034,-.010),(.022,.030),(-.030,.032),(-.056,.002)],5)],.0016,.0008,ck,T(s*(mx+.099),my-.012,mz-.030,ry=math.pi/2),2)
        elif not old:foil('ms1',[(s*(mx-.050),my-.026,mz-.022),(s*(mx-.105),my-.062,mz-.006),(s*.305,.660,-.640),(s*.215,.636,-.650)],lambda t:.016+.008*t,.0056,ck,24,34,(1.3,2.1));foil('mfin',[(s*(mx+.030),my-.030,mz-.020),(s*(mx+.034),my-.052,mz-.012)],.040,.0036,ck,18,8)
        else:foil('ms1',[(s*(mx-.050),my-.026,mz-.022),(s*(mx-.100),my-.060,mz-.004),(s*.300,.655,-.640),(s*.215,.632,-.650)],lambda t:.017+.008*t,.0058,ck,24,34,(1.3,2.0))
        for o in set(D.objects)-n0:o['mirror']=1 if s>0 else 2
    # ---- 前悬挂与前翼 ----
    FZ=-1.72;tw=.8125 if wide else .745;ww=.36 if wide else .305;xo=tw-ww*.46;yh=topy(FZ);wy=.335 if wide else .330;out['fw']=[tw,wy,FZ]
    def link(name,a,b,ch,th,steer=0,mat=ck,joint=True):
        """a 车身端，b 立柱端。两端是钛合金关节，杆身是碳纤维翼型"""
        a,b=np.array(a,float),np.array(b,float);d=(b-a)/np.linalg.norm(b-a);n0=set(D.objects);foil(name,[tuple(a),tuple(b-d*.016)],ch,th,mat,24,18,(1.9,.92))
        if joint:lathe('rodend',[(0,-.020),(.0068,-.020),(.0068,-.004),(.0088,0),(.0088,.012),(.0060,.015),(0,.015)],tit,20,Matrix.Translation(Vector(b-d*.004))@Vector((0,0,1)).rotation_difference(Vector(d)).to_matrix().to_4x4())
        for o in set(D.objects)-n0:o['sa']=list(map(float,a));o['sb']=list(map(float,b));o['ss']=steer
    for s in(1,-1):
        cx=hwz(FZ)*.95;sd=1 if s>0 else 2;n1=set(D.objects)
        if wide: # 2020/21：上叉臂抬高到立柱外伸臂，下叉臂多连杆，推杆接立柱，转向拉杆贴近上叉臂前腿
            yu=yh-.018;yl=yh-.158;ou,ol=(s*xo,.545,FZ+.004),(s*xo,.205,FZ)
            link('uwf',(s*cx*.92,yu,FZ-.25),ou,.050,.0125);link('uwr',(s*cx,yu-.012,FZ+.29),(s*xo,.545,FZ+.030),.046,.0120);link('lwf',(s*cx,yl+.030,FZ-.27),ol,.056,.0135);link('lwr',(s*cx,yl-.012,FZ+.30),(s*xo,.205,FZ+.030),.052,.0130);link('push',(s*cx*.86,yu+.010,FZ+.03),(s*(xo+.004),.250,FZ+.018),.030,.0170);link('track',(s*cx*.95,yu-.030,FZ-.12),(s*xo,.500,FZ-.120),.034,.0110,1)
        else:
            yu=yh-.030;yl=yh-.160;ou,ol=(s*xo,.500,FZ),(s*xo,.215,FZ)
            link('uwf',(s*cx,yu,FZ-.26),ou,.046,.0122);link('uwr',(s*cx,yu-.004,FZ+.27),(s*xo,.500,FZ+.026),.044,.0118);link('lwf',(s*cx,yl,FZ-.28),ol,.052,.0130);link('lwr',(s*cx,yl,FZ+.27),(s*xo,.215,FZ+.026),.050,.0126);link('push',(s*cx*.88,yu+.006,FZ+.02),(s*(xo+.004),.248,FZ+.016),.028,.0165);link('track',(s*cx,yu-.045,FZ+.15),(s*xo,.445,FZ+.135),.032,.0106,1)
        n2=set(D.objects)
        # 立柱、刹车导风筒、制动盘罩、卡钳与液压管：随轮上下并随转向
        uy=(ou[1]+ol[1])/2;loft('upright',sm_secs([[FZ-.055,uy,.012,(ou[1]-ol[1])*.36,2.6,s*(xo+.004)],[FZ,uy,.018,(ou[1]-ol[1])*.56,3.2,s*(xo+.006)],[FZ+.055,uy,.012,(ou[1]-ol[1])*.36,2.6,s*(xo+.004)]],4),alu,None,28,True,60)
        lathe('duct',[(.168,0),(.176,.006),(.178,.085),(.166,.095),(.120,.098),(.055,.092),(.050,.060),(0,.060)],ck,72,T(s*(xo+.030),wy,FZ,ry=-s*math.pi/2))
        loft('scoop',sm_secs([[FZ-.235,wy+.028,.022,.078,3.4,s*(xo-.052)],[FZ-.200,wy+.028,.027,.084,3.4,s*(xo-.050)],[FZ-.120,wy+.018,.026,.080,3.,s*(xo-.036)],[FZ-.030,wy+.006,.018,.070,2.6,s*(xo-.018)]],5),ck,None,36,True,60);loft('scoopin',[[FZ-.2365,wy+.028,.0185,.074,3.4,s*(xo-.052)],[FZ-.230,wy+.028,.0185,.074,3.4,s*(xo-.052)]],D.materials['inlet'],None,36)
        for i in range(3 if wide else 2):outline('dfin',[smooth_loop([(-.10,0),(.09,.010),(.11,.030),(.02,.034),(-.10,.012)],4)],.0014,.0006,ck,T(s*(xo-.055+.004*i),wy-.115+.055*i,FZ+.02,rx=math.pi/2),1)
        lathe('hubn',[(.046,0),(.046,.014),(.030,.016),(.026,.030),(0,.030)],alu,40,T(s*(xo-.010),wy,FZ,ry=-s*math.pi/2))
        for o in set(D.objects)-n2:o['ss']=1;o['sw1']=1
        n3=set(D.objects);tube('hose',[(s*cx,yu-.004,FZ+.24),(s*(cx+.16),yu-.004,FZ+.20),(s*(xo-.07),.505,FZ+.07),(s*(xo-.03),.44,FZ+.03)],.0036,D.materials['rubberseal'],8,30);tube('hose',[(s*cx,yu-.012,FZ+.25),(s*(cx+.17),yu-.012,FZ+.21),(s*(xo-.08),.49,FZ+.08),(s*(xo-.03),.40,FZ+.04)],.0028,tit,8,30)
        for o in set(D.objects)-n3:o['sa']=[s*cx,yu,FZ+.24];o['sb']=[s*(xo-.03),.42,FZ+.03];o['ss']=0
        # 车身端的安装座
        for q in[p for p in n2-n1 if p.name.split('.')[0] in('uwf','uwr','lwf','lwr')]:
            a_=q['sa'];lathe('boss',[(.0,-.004),(.026,-.004),(.030,.0),(.026,.007),(.014,.010),(0,.010)],ck,28,T(a_[0]-s*.004,a_[1],a_[2],ry=s*math.pi/2,sy=.55))
        for o in set(D.objects)-n1:
            if o.name.split('.')[0]!='boss':o['susp']=sd
    fw=(2.0 if wide else 1.8 if not old else 1.4)/2;air=lambda ch,th,ca:np.array([[t*ch,ca*math.sin(math.pi*t)+th*math.sin(math.pi*math.sqrt(t))] for t in np.linspace(0,1,14)]+[[t*ch,ca*math.sin(math.pi*t)-th*.35*math.sin(math.pi*t)] for t in np.linspace(1,0,14)[1:-1]])
    def wing(y,z,ch,ang,x0,x1,mat,ca=.02):
        S=air(ch,.012,ca);c,s=math.cos(ang),math.sin(ang);v=[];f=[];m=len(S);xs=np.linspace(x0,x1,18)
        for x in xs:
            for a,b in S:v.append((x,y+a*s+b*c+.02*math.exp(-(abs(x)/.25)**2)*0,z+a*c-b*s))
        for i in range(len(xs)-1):
            for k in range(m):a=i*m+k;b=i*m+(k+1)%m;f.append((a,b,b+m,a+m))
        mesh('wing',v,f,mat,True,60)
    wing(.095,-2.95,.30,.05,-fw,fw,p2)
    for i in range(1 if old else 3):
        for s in(1,-1):wing(.135+.045*i,-2.68+.10*i,.15,.30+.18*i,s*.17,s*fw,[ck,p1,ck][i],.018)
    for s in(1,-1):outline('ep',[smooth_loop([(0,0),(.48,0),(.52,.10),(.50,.26),(.30,.27),(.05,.16)],4)],.004,.0015,p1,T(s*fw,.075,-2.93,ry=-math.pi/2,sx=1),2);loft('pylon',[[-2.80,.20,.010,.10,2,s*.085],[-2.55,.21,.012,.10,2,s*.085]],p1,None,20)
    if old:
        for s in(1,-1):
            wing(.60,-1.30,.16,.10,s*.20,s*.42,p2,.012);outline('bargeb',[smooth_loop([(0,0),(.30,0),(.36,.16),(.30,.42),(.12,.44),(.02,.25)],5)],.003,.0012,ck,T(s*.42,.07,-1.05,ry=-math.pi/2-s*.18),2)
        # 舱内仪表：2008 年显示屏在车身上
        X=T(0,.7285,-.622,rx=-.28);bz=simple('dashbez',(.02,.02,.022),.5,bump=(900,.15,.0003),dirt=.35);outline('dash',[rrect(.150,.052,.007,6),rrect(.112,.030,.002,3,0,-.004)],.012,.002,bz,X,3);g=N('lcdglass');g.set(Base_Color=(.03,.034,.030,1),Roughness=.15,Coat_Weight=1,Coat_Roughness=.05);outline('dashg',[rrect(.114,.032,.001,2,0,-.004)],.0005,.0001,g.m,X@T(z=.006),1);out['dash']=[0,.7285,-.622,-.28,0,-.004,.0072,.110,.028];out['dleds']=[]
        for i in range(10):
            x=(i-4.5)*.0118;lathe('led',[(0,.0018),(.0020,.0014),(.0030,.0004),(.0032,-.001)],simple('ledlens',(.10,.10,.105),.25,coat=1) if i==0 else D.materials['ledlens'],16,X@T(x,.0185,.0125));out['dleds'].append([x,.0185,.0148])
        loft('dashhood',[[-.72,.700,.060,.020,2.6],[-.66,.722,.082,.032,3.2],[-.632,.7285,.082,.031,4]],cb,None,40)
    for o in set(D.objects)-keep:o['static']=1
    return out
def label(*a):pass
def dummies():
    """只挡光、相机看不见的驾驶员身体与前轮"""
    dk=simple('suitdummy',(.035,.035,.04),.9);tm=simple('tyredummy',(.02,.02,.02),.8);o=[]
    def sph(c,r,m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16);q=C.object;q.matrix_world=Matrix.Translation(c)@Matrix.Diagonal((*r,1));q.data.materials.append(m);o.append(q)
    sph((0,.40,.22),(.21,.26,.15),dk);sph((0,.80,.09),(.13,.16,.155),dk)
    return o,tm
