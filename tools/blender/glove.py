from lib import *
import hand as H
from scipy.spatial.transform import Rotation as Ro
from scipy.sparse import coo_matrix,diags
from collections import Counter
def pose(side,flex,thumb,spread=(4,0,-4,-8)):
    h=H.load(side);nm={n:i for i,n in enumerate(h['names'])};s=1 if side=='right' else -1
    rest=[np.linalg.inv(m) for m in h['IB']];n=len(rest);G=[None]*n
    par={}
    for f in('index','middle','ring','pinky'):
        ch=[f'{f}-finger-{k}' for k in('metacarpal','phalanx-proximal','phalanx-intermediate','phalanx-distal','tip')]
        par[ch[0]]='wrist'
        for a,b in zip(ch,ch[1:]):par[b]=a
    ch=['thumb-metacarpal','thumb-phalanx-proximal','thumb-phalanx-distal','thumb-tip'];par[ch[0]]='wrist'
    for a,b in zip(ch,ch[1:]):par[b]=a
    # 局部旋转（全局轴，绕关节）
    R={}
    for q,f in enumerate(('index','middle','ring','pinky')):
        a=flex[q];ax=rest[nm[f'{f}-finger-phalanx-proximal']][:3,0]  # 关节 X 轴 = 屈曲轴
        R[f'{f}-finger-phalanx-proximal']=Ro.from_rotvec(np.array([1,0,0])*math.radians(spread[q])*0+ax*0)
        for k,ang in zip(('phalanx-proximal','phalanx-intermediate','phalanx-distal'),a):
            j=nm[f'{f}-finger-{k}'];ax=rest[j][:3,0];R[f'{f}-finger-{k}']=Ro.from_rotvec(ax*math.radians(ang)*FS)
        R[f'{f}-finger-phalanx-proximal']=Ro.from_rotvec(np.array([s,0,0])*math.radians(spread[q]))*R[f'{f}-finger-phalanx-proximal']
    for k,rv in thumb.items():R[k]=Ro.from_rotvec(np.radians(np.array(rv,float)*np.array([1,s,s])))  # (x, y镜像, z镜像)
    done={}
    def g(name):
        if name in done:return done[name]
        i=nm[name];M=np.eye(4)
        if name in R:
            p=rest[i][:3,3];M[:3,:3]=R[name].as_matrix();M[:3,3]=p-M[:3,:3]@p
        if name in par:M=g(par[name])@M
        done[name]=M;return M
    X=np.stack([g(k) for k in h['names']]);V=np.c_[h['V'],np.ones(len(h['V']))];W=h['W']/h['W'].sum(1,keepdims=True)
    P=np.einsum('vk,vkij,vj->vi',W,X[h['J']],V)[:,:3]
    # 焊接重复顶点
    key=np.round(h['V'],5);u,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();m=len(u);cnt=np.bincount(inv);Q=np.stack([np.bincount(inv,P[:,k])/cnt for k in range(3)],1);F=inv[h['F']];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])]
    full=np.zeros((len(V),n));np.add.at(full,(np.arange(len(V))[:,None],h['J']),W);w=np.stack([np.bincount(inv,full[:,k])/cnt for k in range(n)],1);restu=np.stack([np.bincount(inv,h['V'][:,k])/cnt for k in range(3)],1)
    return Q,F,w,h['names'],restu,{k:(g(k)@np.r_[rest[nm[k]][:3,3],1])[:3] for k in h['names']}
FS=-1
DSP=1.
def lap(V,F,it=1,k=.5,mask=None):
    n=len(V);i=np.r_[F[:,0],F[:,1],F[:,2]];j=np.r_[F[:,1],F[:,2],F[:,0]];A=coo_matrix((np.ones(len(i)*2),(np.r_[i,j],np.r_[j,i])),(n,n)).tocsr();A.data[:]=1;L=diags(1/np.maximum(1,np.asarray(A.sum(1)).ravel()))@A
    for _ in range(it):
        d=L@V-V;V=V+d*(k if mask is None else (k*mask)[:,None])
    return V
def normals(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);o=np.zeros_like(V)
    for k in range(3):np.add.at(o,F[:,k],n)
    return o/(np.linalg.norm(o,axis=1,keepdims=True)+1e-12)
FLEX=[(38,62,30),(58,72,42),(62,74,42),(62,70,40)]
THUMB={'thumb-metacarpal':(-8,26,0),'thumb-phalanx-proximal':(-6,24,6),'thumb-phalanx-distal':(-10,22,10)}
def glove(side,mat_,cuffmat,place,flex=FLEX,thumb=THUMB,thick=.0021,sub=3,push=None,name=None):
    """place: 手局部 (x,y,z) -> 方向盘局部 4x4"""
    V,F,w,names,rest,jt=pose(side,flex,thumb);s=1 if side=='right' else -1
    V=lap(V,F,3,.5);V=V+normals(V,F)*thick;V=lap(V,F,2,.35)
    if push:
        Mi=np.linalg.inv(np.array(place));tw=lambda A,X:(np.c_[X,np.ones(len(X))]@np.array(A).T)[:,:3]
        for _ in range(3):V=tw(Mi,push(tw(place,V)));V=lap(V,F,1,.25)
    M=np.array(place);P=(np.c_[V,np.ones(len(V))]@M.T)[:,:3]
    o=mesh(name or 'glove_'+side,P,F,mat_,True,180)
    me=o.data
    def attr(n,a):
        q=me.attributes.new(n,'FLOAT','POINT');q.data.foreach_set('value',a.astype(np.float32))
    ix=lambda sub_:sum(w[:,i] for i,n in enumerate(names) if sub_ in n)
    attr('fing',ix('phalanx-intermediate')+ix('phalanx-distal')+ix('tip'));attr('prox',ix('proximal'));attr('thumb',ix('thumb'))
    wi=lambda *k:sum((w[:,i] for i,n in enumerate(names) if all(q in n for q in k)),np.zeros(len(w)))
    jn=np.zeros(len(w))
    for f in('index','middle','ring','pinky'):
        p,i_,d_=wi(f,'proximal'),wi(f,'intermediate'),wi(f,'distal')+wi(f,'tip');jn=np.maximum(jn,np.maximum(4*p*i_,4*i_*d_))
    tm=wi('thumb','metacarpal');tp=wi('thumb','proximal');td=wi('thumb','distal')+wi('thumb','tip');jn=np.maximum(jn,np.maximum(4*tm*tp*.8,4*tp*td));attr('joint',jn)
    # 沿手指方向的坐标：四指取 -Y，拇指取拇指骨方向
    td_=h_dir(side);lon=-rest[:,1]*(1-np.clip(tm+tp+td,0,1))+(rest@td_)*np.clip(tm+tp+td,0,1);attr('lon',lon)
    for k,n in enumerate(('rx','ry','rz')):attr(n,rest[:,k]*(s if k==0 else 1))
    m=o.modifiers.new('s','SUBSURF');m.levels=m.render_levels=sub;apply(o)
    # 真实位移：关节处的横向褶皱、手背的松垮起伏、指侧外露的缝份
    me=o.data;n=len(me.vertices);co=np.empty(n*3,np.float32);me.vertices.foreach_get('co',co);co=co.reshape(-1,3);no=np.empty(n*3,np.float32);me.vertices.foreach_get('normal',no);no=no.reshape(-1,3)
    def ga(k):
        q=np.empty(n,np.float32);me.attributes[k].data.foreach_get('value',q);return q
    J,LO,X,Y,Z,Fi,Pr,Th=[ga(k) for k in('joint','lon','rx','ry','rz','fing','prox','thumb')];nz=_n3
    q=np.stack([X,Y,Z],1);wob=nz(q*90,3);wv=np.sin((LO*1500)+wob*4.5+nz(q*40,9)*3);wr=np.abs(wv)**.7*np.sign(wv);on=np.clip(Fi+Pr+Th,0,1)
    d=J**.8*wr*.00062+nz(q*55,5)*(.0011*(1-on)+.0005*on)+nz(q*np.array([1,.55,1])*150,7)*.00035
    se=np.exp(-((X-.0222)/.0010)**2)*np.clip(on*1.2,0,1);d+=se*.0010
    co+=no*d[:,None]*DSP
    if push:co=push(co,1.012).astype(np.float32)
    me.vertices.foreach_set('co',co.ravel());me.update()
    return o,jt,M
def h_dir(side):
    h=H.load(side);nm=h['names'];p=lambda k:np.linalg.inv(h['IB'][nm.index(k)])[:3,3];d=p('thumb-tip')-p('thumb-metacarpal');return d/np.linalg.norm(d)
def _n3(p,seed=0):
    """三维值噪声，三层，约 -1..1"""
    rng=np.random.default_rng(seed);T_=rng.random((32,32,32))*2-1;o=0
    for k,a in((1,.6),(2.1,.28),(4.3,.14)):
        x=p*k+seed*3.7;i=np.floor(x).astype(int);f=x-i;f=f*f*(3-2*f);i&=31;j=(i+1)&31;v=0
        for c in range(8):
            b=[(c>>u)&1 for u in range(3)];ix=[np.where(b[u],j[:,u],i[:,u]) for u in range(3)];w=np.prod([f[:,u] if b[u] else 1-f[:,u] for u in range(3)],0);v=v+T_[ix[0],ix[1],ix[2]]*w
        o=o+v*a
    return o*1.6
def glove_mat(name,main,accent,palm=(.02,.02,.022),g=None):
    m=N(name)
    A=lambda n:m.n('ShaderNodeAttribute',attribute_name=n).outputs['Fac']
    rx,ry,rz=A('rx'),A('ry'),A('rz');fing,prox,thumb=A('fing'),A('prox'),A('thumb')
    cb=m.n('ShaderNodeCombineXYZ');[m.l(a,cb.inputs[i]) for i,a in enumerate((rx,ry,rz))];R=cb.outputs[0]
    lon,jo=A('lon'),A('joint')
    palmK=m.math('MULTIPLY',m.ramp(rx,.0225,.0212),m.ramp(thumb,.66,.60))
    sd=m.math('ABSOLUTE',m.math('SUBTRACT',rx,.0222));groove=m.ramp(m.math('ABSOLUTE',m.math('SUBTRACT',sd,.0013)),.0006,.0001)
    # 指节以后换成深色弹性织物，分界处有一道车线
    acc=m.ramp(fing,.47,.53);sk2=m.ramp(m.math('ABSOLUTE',m.math('SUBTRACT',fing,.50)),.10,.02)
    n1=m.noise(60,4,.6,R);c=m.mix(m.ramp(n1,.3,.7,0,.30),main,tuple(x*.66 for x in main));c2=m.mix(m.ramp(n1,.3,.7,0,.4),accent,tuple(x*.55 for x in accent));c=m.mix(acc,c,c2);c=m.mix(palmK,c,palm)
    if g: # 手背原创图形：两道 V 形条
        tv=m.math('ADD',lon,m.math('MULTIPLY',m.math('ABSOLUTE',m.math('SUBTRACT',rz,.012)),.80));bk=m.math('MULTIPLY',m.ramp(rx,.0245,.0265),m.ramp(thumb,.40,.25))
        for (a0,a1),gc in zip(((.000,.0105),(.0145,.0180)),g):
            k_=m.math('MULTIPLY',m.math('MULTIPLY',m.ramp(tv,a0-.0004,a0+.0004),m.ramp(tv,a1+.0004,a1-.0004)),bk);c=m.mix(k_,c,gc)
        # 拇指根部的包边
        k_=m.math('MULTIPLY',m.math('MULTIPLY',m.ramp(fing,.30,.36),m.ramp(fing,.46,.42)),m.math('SUBTRACT',1.,palmK));c=m.mix(k_,c,g[0])
    # 双排车线：沿指侧缝份两边
    st=m.math('GREATER_THAN',m.math('FRACT',m.math('MULTIPLY',lon,360)),.40);so=m.math('ABSOLUTE',m.math('SUBTRACT',rx,.0250));stl=m.math('MULTIPLY',m.ramp(so,.00055,.0003),st)
    c=m.mix(m.math('MULTIPLY',stl,.75),c,(.42,.42,.40));dk=m.math('MAXIMUM',m.math('MULTIPLY',groove,.7),m.math('MULTIPLY',sk2,.6));c=m.mix(dk,c,tuple(x*.22 for x in main))
    # 掌面与指腹的硅胶防滑印花
    dv=m.n('ShaderNodeTexVoronoi');m.l(R,dv.inputs['Vector']);dv.inputs['Scale'].default_value=330;dv.inputs['Randomness'].default_value=0.;dots=m.math('MULTIPLY',m.ramp(dv.outputs['Distance'],.40,.30),m.math('MULTIPLY',m.ramp(rx,.0205,.0190),m.ramp(m.math('ADD',fing,prox),.3,.6)))
    c=m.mix(m.math('MULTIPLY',dots,.85),c,(.02,.02,.021))
    # 使用痕迹：关节磨旧、褶皱里积灰
    c=m.mix(m.ramp(m.noise(28,5,.65,R),.45,.8,0,.50),c,(.085,.078,.068));wl=m.n('ShaderNodeTexNoise');m.l(R,wl.inputs['Vector']);wl.inputs['Scale'].default_value=95;c=m.mix(m.math('MULTIPLY',m.ramp(jo,.3,.9),m.ramp(wl.outputs['Fac'],.45,.65,0,.35)),c,tuple(x*.45 for x in main));c=ao_dirt(m,c,.6,.006,(.02,.019,.018))
    m.l(c,m.b.inputs['Base Color']);m.set(Specular_IOR_Level=.20,Sheen_Weight=.35,Sheen_Roughness=.5);m.l(m.mix(m.math('MAXIMUM',m.math('MULTIPLY',palmK,.6),dots),(.93,)*3,(.42,)*3),m.b.inputs['Roughness'])
    w1=m.n('ShaderNodeTexWave',bands_direction='Y');m.l(R,w1.inputs['Vector']);w1.inputs['Scale'].default_value=560;w1.inputs['Distortion'].default_value=.8
    w2=m.n('ShaderNodeTexWave',bands_direction='Z');m.l(R,w2.inputs['Vector']);w2.inputs['Scale'].default_value=440;w2.inputs['Distortion'].default_value=.8
    knit=m.math('MULTIPLY',w1.outputs['Fac'],w2.outputs['Fac']);b=m.bump(knit,.55,.00038)
    b=m.bump(m.noise(210,3,.6,m.scale(R,(1,2.2,1))),.5,.0011,b);b=m.bump(m.noise(60,3,.55,m.scale(R,(1,2.2,.9)),.8),.55,.0035,b);b=m.bump(m.math('MAXIMUM',groove,m.math('MULTIPLY',sk2,.8)),-.9,.0011,b);b=m.bump(stl,.8,.0006,b);b=m.bump(dots,.9,.0009,b);m.l(b,m.b.inputs['Normal']);return m.m
def sleeve(name,a,b,ra,rb,mat,seed=1,bend=(0,0,0),n=90,m=72,wr=1.):
    """从手腕 a 到手肘 b 的袖子，带横向褶皱"""
    rng=np.random.default_rng(seed);a,b=np.array(a,float),np.array(b,float);v=[];f=[];ax=b-a;L=np.linalg.norm(ax);ax/=L;u=np.cross(ax,[0,0,1]);u/=np.linalg.norm(u);w=np.cross(ax,u);ph=rng.random(12)*7
    for i in range(n):
        t=i/(n-1);c=a+ax*L*t+np.array(bend)*math.sin(math.pi*t);r=ra+(rb-ra)*t**.8
        for k in range(m):
            q=2*math.pi*k/m;e=min(1,t*9)
            d=0
            for j in range(5):
                fr=(6,10,17,29,43)[j];d+=(.0042,.0034,.0020,.0009,.0004)[j]*math.sin(fr*t*1.35+ph[j]+(1.1+.6*j)*math.sin(q*(1+(j%2))+ph[j+5])*1.4)
            d=abs(d)*1.6-.002;v.append(c+(u*math.cos(q)+w*math.sin(q)*.94)*(r+d*e*wr))
        if i:
            for k in range(m):p=(i-1)*m+k;z=(i-1)*m+(k+1)%m;f.append((p,z,z+m,p+m))
    return mesh(name,v,f,mat,True,180)
def fabric(name,col,stripe=None):
    m=N(name);v=m.obj();w1=m.n('ShaderNodeTexWave',bands_direction='DIAGONAL');m.l(v,w1.inputs['Vector']);w1.inputs['Scale'].default_value=420
    n=m.noise(26,5,.6);c=m.mix(m.ramp(n,.35,.7,0,.35),col,tuple(x*.6 for x in col));c=m.mix(m.ramp(m.noise(11,5),.52,.8,0,.35),c,(.10,.09,.08));m.l(ao_dirt(m,c,.55,.02,(.02,.02,.02)),m.b.inputs['Base Color']);m.set(Roughness=.88,Sheen_Weight=.25,Specular_IOR_Level=.2);m.l(m.bump(m.noise(900,2,.6),.25,.0004,m.bump(m.noise(120,4),.35,.0014)),m.b.inputs['Normal']);return m.m

def cloth_sleeve(name,a,b,ra,rb,mat,seed=1,grow=.16,frames=34):
    """布料解算的袖子：两端固定、面料偏长，自然堆出褶皱"""
    rng=np.random.default_rng(seed);a,b=np.array(a,float),np.array(b,float);ax=b-a;L=np.linalg.norm(ax);ax/=L;u=np.cross(ax,[0,0,1]);u/=np.linalg.norm(u);w=np.cross(ax,u);n=78;m=56;v=[];f=[]
    K=8.  # 放大解算，避免过小尺度的数值问题
    for i in range(n):
        t=i/(n-1);r=ra+(rb-ra)*t**.8
        for k in range(m):
            q=2*math.pi*k/m;rr=r*(1+.012*math.sin(3*q+9*t*6+seed)+.010*rng.normal());v.append((a+ax*L*t+(u*math.cos(q)+w*math.sin(q))*rr)*K)
        if i:
            for k in range(m):p=(i-1)*m+k;z=(i-1)*m+(k+1)%m;f.append((p,z,z+m,p+m))
    o=mesh(name,v,f,mat,True,180);g=o.vertex_groups.new(name='pin');g.add(list(range(2*m))+list(range((n-2)*m,n*m)),1.,'REPLACE')
    arm=sweep('armc',[(a+ax*L*t)*K for t in np.linspace(-.02,1.02,24)],lambda i,t:ell((ra+(rb-ra)*t)*K*.86,(ra+(rb-ra)*t)*K*.86,24),mat,ang=180);cm_=arm.modifiers.new('c','COLLISION');arm.collision.thickness_outer=.01
    c=o.modifiers.new('cl','CLOTH');st=c.settings;st.quality=6;st.mass=.25;st.vertex_group_mass='pin';st.shrink_min=-grow;st.tension_stiffness=st.compression_stiffness=22;st.shear_stiffness=8;st.bending_stiffness=.35;st.air_damping=3;c.collision_settings.distance_min=.012;c.collision_settings.use_self_collision=False;st.effector_weights.gravity=.35;c.point_cache.frame_start=1;c.point_cache.frame_end=frames
    sc=C.scene;sc.frame_start=1;sc.frame_end=frames
    for i in range(1,frames+1):sc.frame_set(i)
    apply(o);D.objects.remove(arm);sc.frame_set(1)
    co=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('co',co);o.data.vertices.foreach_set('co',(co/K));o.data.update()
    s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=1;apply(o);return o
