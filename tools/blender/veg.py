from lib import *
import sys,OpenEXR
rng=np.random.default_rng(int(sys.argv[2]) if len(sys.argv)>2 else 1)
def setup(w,h,spp,ortho,loc,look,up=(0,0,1)):
    s=C.scene;c=cam_eye(loc,look,up);c.data.type='ORTHO';c.data.ortho_scale=ortho;c.data.sensor_fit='HORIZONTAL';s.render.resolution_x=w;s.render.resolution_y=h;s.cycles.samples=spp;s.render.film_transparent=True;vl=s.view_layers[0];vl.use_pass_normal=True;vl.use_pass_diffuse_color=True;s.cycles.transparent_max_bounces=16
    try:s.render.image_settings.media_type='MULTI_LAYER_IMAGE'
    except Exception:pass
    s.render.image_settings.file_format='OPEN_EXR_MULTILAYER';s.render.image_settings.color_depth='16'
def uniform_sky(top=1.,bot=.35):
    el=np.linspace(-90,90,64);v=np.where(el>0,top*(.75+.25*np.sin(np.radians(np.clip(el,0,90)))),bot);world_eq(np.repeat(np.repeat(v[::-1,None,None],128,1),3,2).astype(np.float32),1.)
def leafmat(name,cols,trans=.35,rough=.5):
    m=N(name);a=m.n('ShaderNodeAttribute',attribute_name='col');m.l(a.outputs['Color'],m.b.inputs['Base Color']);m.set(Roughness=rough,Specular_IOR_Level=.35)
    t=m.n('ShaderNodeBsdfTranslucent');m.l(a.outputs['Color'],t.inputs[0]);x=m.n('ShaderNodeMixShader');x.inputs[0].default_value=trans;m.l(m.b.outputs[0],x.inputs[1]);m.l(t.outputs[0],x.inputs[2]);m.l(x.outputs[0],m.t.nodes['Material Output'].inputs[0]);return m.m
def rawmesh(name,V,F,mat,col=None,smooth=False):
    me=D.meshes.new(name);n=len(V);k=F.shape[1];me.vertices.add(n);me.vertices.foreach_set('co',np.asarray(V,np.float32).ravel());me.loops.add(F.size);me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32));me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,F.size,k,dtype=np.int32));me.update()
    if col is not None:a=me.color_attributes.new('col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[col,np.ones(n)].astype(np.float32).ravel())
    o=D.objects.new(name,me);C.scene.collection.objects.link(o);me.materials.append(mat)
    if smooth:me.polygons.foreach_set('use_smooth',[True]*len(F))
    return o
def blades(P,H,W,lean,cols,seg=3):
    """草叶：P 根部 (n,2)"""
    n=len(P);a=rng.random(n)*2*np.pi;d=np.stack([np.cos(a),np.sin(a)],1);s=np.stack([-d[:,1],d[:,0]],1);V=[];C_=[]
    for i in range(seg+1):
        t=i/seg;w=W*(1-t**1.6)*.5;c=P+d*(lean*t*t)[:,None];z=H*t*(1-.35*(lean/np.maximum(H,1e-4))*t*.6)
        for q in(-1,1):V.append(np.c_[c+s*(w*q)[:,None],z]);C_.append(cols*(.45+.75*t))
    V=np.stack(V,1);m=V.shape[1];F=[]
    for i in range(seg):F.append(np.array([2*i,2*i+1,2*i+3,2*i+2]))
    F=(np.arange(n)[:,None,None]*m+np.stack(F)[None]).reshape(-1,4);return V.reshape(-1,3),F,np.stack(C_,1).reshape(-1,3)
GC=np.array([[.060,.115,.022],[.075,.130,.028],[.050,.095,.020],[.110,.140,.040],[.17,.15,.07]])
def grasscol(n,dry=.1,sat=1.):
    p=np.array([.34,.28,.22,.16-dry*.0,.0]);p[4]=dry;p/=p.sum();c=GC[rng.choice(5,n,p=p)]*(.7+.6*rng.random((n,1)));return c
def ground():
    s=reset();uniform_sky(1,.3);S=1.6;n=52000;P=rng.random((n,2))*S;cl=np.sin(P[:,0]*2*np.pi/S*3+1)*np.sin(P[:,1]*2*np.pi/S*2)*.5+.5;H=.022+.030*rng.random(n)**1.4+.012*cl;L=H*(.35+1.1*rng.random(n));c=grasscol(n,.09);V,F,K=blades(P,H,.0026+.0022*rng.random(n),L,c);m=leafmat('g',None)
    base=rawmesh('b',V,F,m,K)
    for i in(-1,0,1):
        for j in(-1,0,1):
            if i or j:o=D.objects.new('c',base.data);C.scene.collection.objects.link(o);o.location=(i*S,j*S,0)
    so=simple('soil',(.055,.040,.026),.95,bump=(90,.8,.01));mesh('s',[(-S,-S,0),(2*S,-S,0),(2*S,2*S,0),(-S,2*S,0)],[(0,1,2,3)],so)
    setup(1024,1024,int(sys.argv[3]),S,(S/2,S/2,2),(S/2,S/2,0),(0,1,0))
def tufts():
    """4 种草丛侧视卡片，横排"""
    s=reset();uniform_sky(1,.45);m=leafmat('g',None,.4)
    for k in range(4):
        n=[900,700,520,260][k];hh=[.10,.16,.26,.13][k];x=(rng.random(n)-.5)*.86;x=np.sign(x)*abs(x/.43)**1.1*.43;P=np.c_[x+k+.5,(rng.random(n)-.5)*.16];H=hh*(.45+.75*rng.random(n))*(1-.55*(abs(x)/.45)**2);c=grasscol(n,[.06,.12,.30,.05][k]);V,F,K=blades(P,H,.0035+.003*rng.random(n),H*(.2+.9*rng.random(n)),c,5);rawmesh('t',V,F,m,K)
        if k==2:
            q=60;P=np.c_[(rng.random(q)-.5)*.7+k+.5,(rng.random(q)-.5)*.1];H=.22+.14*rng.random(q);V,F,K=blades(P,H,np.full(q,.0016),H*.3,np.tile([[.30,.24,.12]],(q,1)),5);rawmesh('st',V,F,m,K)
    setup(2048,512,int(sys.argv[3]),4,(2,-3,.5),(2,0,.5))
def tree(kind,seed):
    global rng;rng=np.random.default_rng(seed);segs=[];tips=[]
    def grow(p,d,L,r,lv):
        n=max(3,int(L/.25));q=p.copy()
        for i in range(n):
            d=d+rng.normal(size=3)*PR['wob']*(.35 if lv==0 else 1)+np.array([0,0,PR['up'] if lv else .0]);d/=np.linalg.norm(d);e=q+d*L/n;r2=r*(1-.55*(i+1)/n);segs.append((q.copy(),e.copy(),r*(1-.55*i/n),r2,lv));q=e
            if lv<PR['lv'] and i>=n*PR['start'][min(lv,2)]:
                for _ in range(PR['nb'][lv]):
                    a=rng.random()*2*np.pi;u=np.cross(d,[.3,.5,.8]);u/=np.linalg.norm(u);w=np.cross(d,u);sp=math.radians(PR['ang'][lv]*(.7+.6*rng.random()));nd=d*math.cos(sp)+(u*math.cos(a)+w*math.sin(a))*math.sin(sp);f=1-.55*(i/n) if PR.get('cone') else (.65+.5*rng.random());grow(q,nd,L*PR['rat'][lv]*f,r2*.55,lv+1)
            if lv>=PR['lv']-1:tips.append((q.copy(),d.copy()))
    if kind=='oak':PR=dict(wob=.13,up=.05,lv=3,start=(.38,.25,.2),nb=(2,1,2),ang=(58,50,48),rat=(.62,.52,.42));grow(np.zeros(3),np.array([0,0,1.]),6.6,.22,0);lf=(.13,.065,15,.42);lc=np.array([[.045,.085,.020],[.060,.100,.024],[.035,.068,.018],[.085,.115,.030]])
    elif kind=='euc':PR=dict(wob=.10,up=.06,lv=3,start=(.55,.35,.2),nb=(1,1,2),ang=(38,42,50),rat=(.50,.50,.42));grow(np.zeros(3),np.array([.02,0,1.]),10.5,.20,0);lf=(.16,.030,12,.42);lc=np.array([[.060,.090,.045],[.075,.100,.050],[.050,.075,.036],[.10,.11,.055]])
    elif kind=='pine':PR=dict(wob=.03,up=-.02,lv=2,start=(.12,.15,.2),nb=(5,3,2),ang=(82,48,40),rat=(.30,.32,.3),cone=1);grow(np.zeros(3),np.array([0,0,1.]),11,.17,0);lf=(.10,.012,16,.13);lc=np.array([[.025,.050,.020],[.032,.060,.022],[.020,.040,.018],[.045,.065,.026]])
    elif kind=='bush':PR=dict(wob=.16,up=.03,lv=2,start=(.0,.1,.1),nb=(5,3,2),ang=(65,55,48),rat=(.75,.5,.42));grow(np.zeros(3),np.array([0,0,1.]),2.0,.06,0);lf=(.09,.05,16,.24);lc=np.array([[.050,.088,.022],[.065,.105,.026],[.040,.070,.018],[.09,.11,.035]])
    V=[];F=[];n=0;K=6
    for a,b,r1,r2,lv in segs:
        d=b-a;d/=np.linalg.norm(d)+1e-9;u=np.cross(d,[.31,.7,.2]);u/=np.linalg.norm(u);w=np.cross(d,u);t=np.arange(K)/K*2*np.pi;c=np.cos(t)[:,None]*u+np.sin(t)[:,None]*w;V.append(np.r_[a+c*r1,b+c*r2]);F.append(np.array([[i,(i+1)%K,(i+1)%K+K,i+K] for i in range(K)])+n);n+=2*K
    bark=simple('bark',(.13,.105,.08) if kind!='euc' else (.34,.29,.23),.9,bump=(24,.8,.02),var=.4);rawmesh('w',np.concatenate(V),np.concatenate(F),bark,None,True)
    L,Wd,cnt,spr=lf;P=np.array([t[0] for t in tips]);n=len(P)*cnt;c=np.repeat(P,cnt,0)+rng.normal(size=(n,3))*spr*np.array([1,1,.75]);ax=rng.normal(size=(n,3))+np.array([0,0,-.5 if kind=='euc' else .1]);ax/=np.linalg.norm(ax,axis=1,keepdims=True);nr=rng.normal(size=(n,3))+np.array([0,0,1.1]);sd=np.cross(ax,nr);sd/=np.linalg.norm(sd,axis=1,keepdims=True)+1e-9;k=(.6+.8*rng.random(n))[:,None]
    pts=[(-.5,0),(-.15,.5),(.2,.42),(.5,0),(.2,-.42),(-.15,-.5)];V=np.stack([c+ax*(a*L)*k+sd*(b*Wd)*k for a,b in pts],1).reshape(-1,3);F=np.arange(n)[:,None]*6+np.arange(6)[None];col=lc[rng.integers(0,4,n)]*(.65+.7*rng.random((n,1)));rawmesh('l',V,F,leafmat('leaf',None,.38),np.repeat(col,6,0));return np.concatenate([V,np.concatenate([[s[1]] for s in segs])])
def palm(seed):
    global rng;rng=np.random.default_rng(seed);H=7.;V=[];F=[];n=0;K=12
    for i in range(60):
        z=H*i/59;r=.17-.03*i/59+(.02 if i%2 else 0)+(.10*max(0,i-50)/9);t=np.arange(K)/K*2*np.pi;V.append(np.c_[np.cos(t)*r+.12*math.sin(z*.3),np.sin(t)*r,np.full(K,z)])
        if i:F.append(np.array([[j,(j+1)%K,(j+1)%K+K,j+K] for j in range(K)])+(i-1)*K)
    rawmesh('w',np.concatenate(V),np.concatenate(F),simple('bark',(.17,.13,.09),.95,bump=(14,1.,.03),var=.4),None,True);top=np.array([.12*math.sin(H*.3),0,H]);LV=[];LC=[]
    for f in range(58):
        a=rng.random()*2*np.pi;e=math.radians(rng.uniform(-48,82));L=rng.uniform(2.1,3.0);h=np.array([math.cos(a),math.sin(a),0]);m=74;p=top+rng.normal(size=3)*.06;ang=e;cc=np.array([.075,.105,.035])*(.6+.6*rng.random()) if e>-.35 else np.array([.21,.16,.085])*(.6+.6*rng.random());
        for i in range(m):
            t=i/m;d=h*math.cos(ang)+np.array([0,0,math.sin(ang)]);ang-=(1.15+.5*(e>.5))/m*(1+t);p=p+d*L/m;sd=np.cross(d,[0,0,1.]);sd/=np.linalg.norm(sd)+1e-9;up=np.cross(sd,d);l=.52*math.sin(math.pi*min(1,t*.86+.12))**.6
            for q in(-1,1):
                v=sd*q*.78+d*.55+up*.28+rng.normal(size=3)*.06;v/=np.linalg.norm(v);w=d*.017;e2=p+v*l+np.array([0,0,-.10*l]);LV+= [p-w,p+w,e2];LC+=[cc*.7,cc*.7,cc*1.2]
    LV=np.array(LV);rawmesh('l',LV,np.arange(len(LV)).reshape(-1,3),leafmat('leaf',None,.3),np.array(LC));return np.concatenate([LV,np.concatenate(V)])
def treecard(kind,seed,spp):
    s=reset();uniform_sky(1,.30);P=palm(seed) if kind=='palm' else tree(kind,seed);x0,x1=np.percentile(P[:,0],[.2,99.8]);cx=(x0+x1)/2;w=(x1-x0)*1.04;h=np.percentile(P[:,2],99.9)*1.02;W,Hh=768,1024;sc=max(w,h*W/Hh);print('SIZE',kind,seed,round(sc,2),round(sc*Hh/W,2),round(h,2),len(P));cz=sc*Hh/W/2;setup(W,Hh,spp,sc,(cx,-40,cz),(cx,0,cz));C.scene.camera.data.clip_end=200
if __name__=='__main__':
    k=sys.argv[1];sd=int(sys.argv[2]);sp=int(sys.argv[3])
    if k=='ground':ground()
    elif k=='tufts':tufts()
    else:treecard(k,sd,sp)
    C.scene.render.filepath=os.path.abspath(f'out/veg_{k}_{sd}.exr');bpy.ops.render.render(write_still=True)
