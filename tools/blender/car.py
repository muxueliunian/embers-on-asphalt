# 对手车整车几何：python car.py era -> out/geo/car_era.json（位置、材质编号、顶点环境光遮蔽）
from tub import *
import sys,json,base64
from mathutils.bvhtree import BVHTree
era=int(sys.argv[1]);s=reset();old=era==2008;wide=era>=2017
cfg=dict(main=(.4,.4,.4),second=(.4,.1,.1),halo=wide);build(era,cfg)
drop=('inner','floor_','pad','loom','clip','scr','tubeR','tubeL','swbox','tgn','tgl','bias','hpin','dzus','seam','seal','hseam','antb','pitotn','dash','led','rim.0','floor.0')
for o in list(D.objects):
    n=o.name.split('.')[0]
    if n in('inner','pad','loom','clip','scr','tubeR','tubeL','swbox','tgn','tgl','bias','hpin','dzus','seam','seal','hseam','antb','ant','pitotn','dash','dashg','dashhood','led','podin','bulk','bulkb','rib','rivet','column','gait','hloom','hs','conn','hose','conn2','screw','bolt','label','mlab') :D.objects.remove(o)
    elif n=='floor' and len(o.data.vertices)<=4:D.objects.remove(o)
p1,p2=D.materials['paint1'],D.materials['paint2'];ck=D.materials['ext_carbon'];blk=D.materials['rubberseal'];tit=D.materials['ti2']
W=.74 if not wide else .80
# 引擎盖 + 进气口 + 鲨鱼鳍
loft('cover',sm_secs([[.34,.80,.125,.150,2.6],[.46,.79,.150,.190,2.5],[.80,.70,.165,.235,2.4],[1.2,.585,.150,.235,2.3],[1.6,.485,.115,.180,2.2],[2.0,.42,.075,.110,2.1],[2.22,.40,.050,.07,2.]],7),p1,None,44)
loft('airbox',[[.335,.835,.098,.088,2.6],[.36,.835,.100,.090,2.6],[.42,.832,.115,.105,2.6]],p1,None,36);loft('airin',[[.330,.835,.082,.070,2.6],[.345,.835,.082,.070,2.6]],simple('hole',(.004,.004,.004),.9),None,30)
outline('fin',[[(.75,.88),(1.0,.875),(2.05,.80 if not old else .62),(2.08,.45),(1.4,.6),(.8,.8)]],.005,.002,p2,T(0,0,0,ry=-math.pi/2),2)
for sx in(1,-1):
    z0=-.12 if wide else -.30
    loft('podr',sm_secs([[.55,.445,.20,.145,3.3,sx*.535],[.9,.40,.18,.140,2.9,sx*.47],[1.25,.33,.14,.120,2.6,sx*.36],[1.62,.27,.085,.085,2.3,sx*.22]],7),p1,None,36)
    loft('inlet',[[z0-.004,.455,.128,.094,3.6,sx*.54],[z0+.002,.455,.128,.094,3.6,sx*.54]],D.materials['hole'],None,32)
# 底板与扩散器
fl=W-.10;outline('plank',[[(-fl*.55,-.85),(fl*.55,-.85),(fl,-.35),(fl,1.05),(fl*.72,1.45),(fl*.62,1.75),(-fl*.62,1.75),(-fl*.72,1.45),(-fl,1.05),(-fl,-.35)]],.010,.003,ck,T(0,.085,0,rx=math.pi/2),2)
v=[];f=[];n=14;dw=.52 if wide else .50
for i in range(n):
    t=i/(n-1);z=1.70+.55*t;y=.10+(.24 if wide else .19)*t**1.35
    for x in(-dw,dw):v.append((x,y,z))
    if i:a=2*(i-1);f.append((a,a+1,a+3,a+2))
o=mesh('diff',v,f,ck);o.modifiers.new('s','SOLIDIFY').thickness=.008;apply(o)
for x in np.linspace(-dw,dw,7 if not old else 5):outline('strake',[[(1.72,.055),(2.24,.075),(2.26,.10+(.24 if wide else .19)),(1.72,.105)]],.003,.001,ck,T(x,0,0,ry=-math.pi/2),1)
# 尾翼
def air(ch,th,ca):return np.array([[t*ch,ca*math.sin(math.pi*t)+th*math.sin(math.pi*math.sqrt(t))] for t in np.linspace(0,1,16)]+[[t*ch,ca*math.sin(math.pi*t)-th*.35*math.sin(math.pi*t)] for t in np.linspace(1,0,16)[1:-1]])
def rwing(y,z,ch,ang,w,mat,ca,drop=0,n=22):
    S=air(ch,.014,ca);c,s_=math.cos(ang),math.sin(ang);v=[];f=[];m=len(S);xs=np.linspace(-w,w,n)
    for x in xs:
        dy=-drop*max(0,(abs(x)/w-.55)/.45)**2
        for a,b in S:v.append((x,y+dy+a*s_-b*c*1.,z+a*c+b*s_))
    for i in range(n-1):
        for k in range(m):a=i*m+k;b=i*m+(k+1)%m;f.append((a,b,b+m,a+m))
    mesh('rw',v,f,mat,True,60)
rw=(.505 if wide else .485 if old else .39);ry=.79 if wide else .92
rwing(ry-.02,1.96,.30,.16,rw,ck,.035,.05 if wide else 0);rwing(ry+.055,2.205,.155,.62,rw,p1,.02)
eh=.60 if wide else .52
for sx in(1,-1):
    ep=[(1.90,ry-.09),(1.93,ry+.13),(2.36,ry+.15),(2.40,ry+.02),(2.34,ry-.22),(2.30,ry-eh),(2.12,ry-eh),(2.08,ry-.25)];outline('rep',[smooth_loop(ep,3)],.006,.0025,p1,T(sx*rw,0,0,ry=-math.pi/2),2)
    for k in range(5):outline('lv',[[(1.98+k*.012,ry+.085-k*.022),(2.20,ry+.10-k*.022),(2.20,ry+.094-k*.022),(1.98+k*.012,ry+.079-k*.022)]],.0075,.0005,blk,T(sx*rw,0,0,ry=-math.pi/2),1)
outline('rpyl',[smooth_loop([(1.90,.42),(2.00,ry-.02),(2.10,ry-.02),(2.10,.42)],3)],.010,.004,ck,T(0,0,0,ry=-math.pi/2),2)
if old:rwing(.36,2.05,.16,.12,.46,ck,.012)
lathe('exh',[(.052,0),(.056,.0),(.056,.16),(.048,.16),(.046,.02),(0,.02)],tit,32,T(0,.52,2.12)) if not old else [lathe('exh',[(.038,0),(.042,0),(.042,.12),(.034,.12),(.032,.02),(0,.02)],tit,28,T(sx*.24,.60,1.20,rx=-.35,ry=sx*.1)) for sx in(1,-1)]
loft('gbox',sm_secs([[1.7,.30,.12,.11,3],[2.2,.31,.085,.085,3],[2.40,.31,.06,.075,3.4]],4),ck,None,28);outline('lh',[rrect(.115,.145,.02,5)],.014,.004,blk,T(0,.315,2.405),2)
FZ=1.62;xo=(.77 if wide else .71)-.17;arm=lambda a,b,r=.0095,fl_=2.4:tube('arm',[a,tuple(np.add(a,b)*.5),b],r,ck,12,8,flat=fl_,up=(0,1,0))
for sx in(1,-1):
    arm((sx*.10,.44,FZ-.30),(sx*xo,.46,FZ));arm((sx*.10,.44,FZ+.28),(sx*xo,.46,FZ+.02));arm((sx*.12,.24,FZ-.32),(sx*xo,.20,FZ));arm((sx*.12,.24,FZ+.30),(sx*xo,.20,FZ+.02));arm((sx*.09,.34,FZ),(sx*xo,.33,FZ),.020,1.2);lathe('duct',[(.155,0),(.16,.006),(.16,.09),(.05,.09),(0,.085)],ck,36,T(sx*(xo+.03),.33,FZ,ry=-sx*math.pi/2))
# 头盔与头枕
hl=simple('helmet',(.5,.5,.5),.25);v=ell(1,1,10);bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=26);q=C.object;q.name='helm';me=q.data;co=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);co=co.reshape(-1,3);co=np.c_[co[:,0]*.128,co[:,2]*.150,co[:,1]*.150];low=co[:,1]<-.05;co[low,0]*=.90;co[:,2]-=.018*(co[:,1]<-.02);co+=np.array([0,.812,.06]);me.vertices.foreach_set('co',co.astype(np.float32).ravel());me.materials.clear();me.materials.append(hl);me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));me.materials.append(blk)
for p in me.polygons:
    c=p.center
    if c[2]<-.03 and .795<c[1]<.862:p.material_index=1
loft('hrest',sm_secs([[.17,.765,.20,.06,3],[.26,.80,.20,.09,3],[.34,.80,.17,.10,3]],5),blk,None,36)
# 导出
ID={'paint1':0,'paint2':1,'ext_carbon':2,'tub_carbon':2,'tub_matte':2,'rubberseal':3,'hole':3,'inlet':3,'headrest':3,'campod':3,'halo':3,'helmet':5}
V=[];F=[];M=[];n=0
for o in D.objects:
    if o.type!='MESH':continue
    k=len(o.data.polygons)
    nm=o.name.split('.')[0]
    if k>260 and nm not in('helm',):
        r=.55 if k<900 else .30 if k<3000 else .17;m=o.modifiers.new('d','DECIMATE');m.ratio=r;apply(o)
    me=o.data;me.calc_loop_triangles();A=np.array(o.matrix_world);
    lt=len(me.loop_triangles);t=np.empty(lt*3,np.int32);me.loop_triangles.foreach_get('vertices',t);ln=np.empty(lt*9,np.float32);me.loop_triangles.foreach_get('split_normals',ln);mi=np.empty(lt,np.int32);me.loop_triangles.foreach_get('material_index',mi)
    v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',v);v=v.reshape(-1,3)@A[:3,:3].T+A[:3,3];ln=ln.reshape(-1,3)@np.linalg.inv(A[:3,:3]);ln/=np.linalg.norm(ln,axis=1,keepdims=True)+1e-9
    if np.linalg.det(A[:3,:3])<0:t=t.reshape(-1,3)[:,::-1].ravel();ln=ln.reshape(-1,3,3)[:,::-1].reshape(-1,3)
    ids=np.array([ID.get(m.name,4) for m in me.materials]) if me.materials else np.array([2])
    V.append(np.c_[v[t],ln]);M.append(np.repeat(ids[mi],3))
V=np.concatenate(V);M=np.concatenate(M)
key=np.c_[np.round(V[:,:3]*4000),np.round(V[:,3:]*20),M].astype(np.int32);u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();P=V[ix][:,:3];Nn=V[ix][:,3:];I=M[ix];F=inv.reshape(-1,3);F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
# 遮蔽：含四个轮子与地面
tv=[P];tf=[F];n=len(P);tw=.80 if wide else .73
for z in(-1.72,1.62):
    for sx in(1,-1):
        a=np.arange(24)/24*2*np.pi;ring=np.concatenate([np.c_[np.full(24,sx*tw+q),.33+np.cos(a)*.33,z+np.sin(a)*.33] for q in(-.16,.16)]);fc=[(i,(i+1)%24,24+i) for i in range(24)]+[((i+1)%24,24+(i+1)%24,24+i) for i in range(24)];tv.append(ring);tf.append(np.array(fc)+n);n+=48
bv=BVHTree.FromPolygons(np.concatenate(tv).tolist(),np.concatenate(tf).tolist());rng=np.random.default_rng(1);k=22;g=(1+5**.5)/2;dirs=[]
for i in range(k):z=1-(i+.5)/k;r=math.sqrt(1-z*z);dirs.append((r*math.cos(2*math.pi*i/g),r*math.sin(2*math.pi*i/g),z))
ao=np.zeros(len(P))
for i in range(len(P)):
    nn=Vector(Nn[i]);p=Vector(P[i])+nn*.004;q=nn.to_track_quat('Z','Y');s_=0
    for d in dirs:
        w=q@Vector(d)
        if w.y<0:
            tt=-p.y/w.y;gr=.35 if tt>1.2 else .12
        else:gr=1.
        h=bv.ray_cast(p,w,1.6);s_+=(gr if h[0] is None else .06)*d[2]
    ao[i]=s_/sum(d[2] for d in dirs)
lo,hi=P.min(0),P.max(0);b=lambda a:base64.b64encode(a.tobytes()).decode()
os.makedirs('out/geo',exist_ok=True);json.dump(dict(n=len(P),t=len(F),lo=lo.tolist(),hi=hi.tolist(),pos=b(np.round((P-lo)/(hi-lo)*65535).astype(np.uint16)),nrm=b(np.round(Nn*127).astype(np.int8)),id=b(I.astype(np.uint8)),ao=b((ao.clip(0,1)*255).astype(np.uint8)),idx=b(F.astype(np.uint32))),open(f'out/geo/car_{era}.json','w'));print('CAR',era,len(P),len(F),os.path.getsize(f'out/geo/car_{era}.json')//1024,'KB ao',ao.mean())
if len(sys.argv)>2:
    for o in D.objects:
        if o.type=='MESH':o.matrix_world=M_G2B@o.matrix_world
    tm=simple('tyredummy',(.02,.02,.02),.8)
    for z in(-1.72,1.62):
        for sx in(1,-1):lathe('ty',[(.2,-.16),(.32,-.16),(.335,-.13),(.335,.13),(.32,.16),(.2,.16)],tm,48,M_G2B@T(sx*tw,.33,z,ry=math.pi/2))
    up=np.load('out/skyeq_rain08.npy');m=up.mean(1,keepdims=True).repeat(1024,1);env=np.concatenate([m[::-1],np.ones_like(m)*.2]);world_eq(env,1.);cam_eye(g2b([1.6,1.5,6.2]),g2b([0,.45,1.0]),fov=22);render(f'out/car_{era}.jpg',1000,560,6)
