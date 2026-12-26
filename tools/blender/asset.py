# 座舱实时资产：python asset.py level
# 输出 out/geo/cp_{id}_{hi,lo}.json（按部件分组的几何、材质号、顶点遮蔽）与 out/tex/{id}_whl.png（印刷 | 透明度 | 正面遮蔽）
from posew import *
from posew import _R
import sys,json,base64,glove as GL,poses
from mathutils.bvhtree import BVHTree
from PIL import Image
id=sys.argv[1];FAST='fast' in sys.argv;s,c,info=assemble(id);era=c['era']
E0=np.array(EYE,float);[D.objects.remove(o) for o in list(D.objects) if o.name.split('.')[0]=='band'];objs=[o for o in D.objects if o.type=='MESH' and not o.get('dummy')]
base=lambda n:n.split('.')[0]
# ---------- 分组 ----------
def group(o):
    n=base(o.name)
    if o.get('hand'):return 'hand' if n.endswith('right') else None
    if o.get('pad'):return 'padR' if o['pad']>0 else 'padL'
    if o.get('wheel'):return 'wheel'
    if o.get('pillar'):return 'pillar'
    if o.get('susp'):return 'susp'
    if o.get('mirror'):return 'mirR' if o['mirror']==1 else 'mirL'
    return 'tub'
# ---------- 材质表：颜色、粗糙度、金属、清漆、清漆粗糙、细节层、每米平铺、法线强度、绒光、脏污 ----------
LY=dict(smooth=0,carbon=1,rubber=2,knit=3,suit=4,grain=5,metal=6,foam=7,braid=8)
def P(c=None,r=.5,m=0,k=0,kr=.1,t='grain',s=60,b=.5,sh=0,d=.3):return dict(c=list(c or(.02,.02,.022)),r=r,m=m,k=k,kr=kr,t=LY[t],s=s,b=b,sh=sh,d=d)
CB=(.013,.0135,.015);wet=c['wet']
matte=era>2008
ME={'paint1':P(c['main'],.42 if matte else .34,c.get('metal',0),.55 if matte else 1.,.30 if matte else .07,'smooth',9,.12,d=.35),'paint2':P(c['second'],.42,0,.55 if matte else 1.,.30 if matte else .08,'smooth',9,.12,d=.35),
 'tub_carbon':P(CB,.42,0,.8,.20,'carbon',1/.0176,.55,d=.45),'tub_matte':P((.016,.016,.0175),.52,0,.25,.45,'carbon',1/.0176,.6,d=.75),'ext_carbon':P(CB,.40,0,1.,.10,'carbon',1/.0192,.45,d=.35),
 'wheel_carbon':P(CB,.44,0,.45,.26,'carbon',1/.0144,.65,d=.35),'wheel_carbon_b':P(CB,.44,0,.4,.32,'carbon',1/.0144,.6,d=.3),'paddle':P(CB,.40,0,1.,.12,'carbon',1/.0144,.45,d=.15),'colm':P(CB,.42,0,.7,.2,'carbon',1/.016,.5),
 'grip':P((.0145,.0145,.0152),.74,t='rubber',s=26,b=.85,d=.5),'gaiter':P((.014,.014,.015),.72,t='rubber',s=30,b=.5,d=.5),'rubberseal':P((.012,.012,.012),.74,t='rubber',s=22,b=.4,d=.45),
 'headrest':P((.026,.026,.029),.92,t='foam',s=16,b=.9,sh=.30,d=.6),'cuff':P([x*.55 for x in c['glove'][0]],.92,t='knit',s=22,b=.9,sh=.30,d=.45),'suit':P(c['glove'][2],.90,t='suit',s=20,b=.75,sh=.22,d=.5),'glove':P((1,1,1),.9,t='smooth',s=10,b=0,sh=.30,d=0),
 'braid':P((.022,.022,.024),.72,t='braid',s=90,b=1.),'braid2':P((.016,.016,.018),.72,t='braid',s=90,b=1.),'halo':P((.0125,.013,.0145),.50,0,.30,.34,'smooth',12,.35,d=.35),
 'alu2':P((.42,.43,.45),.36,1,t='metal',s=18,b=.35,d=.4),'alu':P((.46,.47,.49),.34,1,t='metal',s=24,b=.3,d=.3),'ti2':P((.30,.275,.25),.38,1,t='metal',s=30,b=.3,d=.4),'ti':P((.34,.31,.285),.36,1,t='metal',s=30,b=.3,d=.4),'ano_black':P((.030,.031,.034),.42,.8,t='metal',s=30,b=.25,d=.3),
 'lcdglass':P((.004,.004,.005),.10,0,1.,.05,'smooth',4,.02,d=.1),'inlet':P((.003,.003,.003),.95,d=0),'hole':P((.003,.003,.003),.95,d=0),'seam':P((.005,.005,.005),.9,d=0),'bulkdark':P((.008,.008,.009),.8,d=.4),'campod':P((.016,.016,.018),.40,0,.6,.15,'smooth',10,.2)}
mats=[];mix={}
def mid(name):
    b=base(name)
    if b not in mix:
        if b in ME:p=ME[b]
        else:
            r=REG.get(b) or REG.get(name);p=P(r['c'],r['r'],r['m'],r['k'],.12,'metal' if r['m']>.5 else 'grain',60 if r['m']<.5 else 26,.45,r['sh'],min(.5,r['d']+.1)) if r else P()
            if not r:print('默认材质',b)
        mix[b]=len(mats);mats.append(dict(p,n=b))
    return mix[b]
# ---------- 白天穹下的遮蔽 ----------
w=s.world or D.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes.clear();bg=w.node_tree.nodes.new('ShaderNodeBackground');ou=w.node_tree.nodes.new('ShaderNodeOutputWorld');bg.inputs[0].default_value=(1,1,1,1);bg.inputs[1].default_value=1.;w.node_tree.links.new(bg.outputs[0],ou.inputs[0])
ao=D.materials.new('ao');ao.use_nodes=True;ao.node_tree.nodes.clear();df=ao.node_tree.nodes.new('ShaderNodeBsdfDiffuse');df.inputs[0].default_value=(.10,.10,.10,1);ot=ao.node_tree.nodes.new('ShaderNodeOutputMaterial');ao.node_tree.links.new(df.outputs[0],ot.inputs[0])
orig={}
for o in objs:
    if o.data.users>1:o.data=o.data.copy()
    orig[o.name]=[m.name if m else 'x' for m in o.data.materials]
def allao():
    for o in D.objects:
        if o.type=='MESH':
            for i in range(len(o.data.materials)):o.data.materials[i]=ao
allao();s.cycles.max_bounces=3
# 方向盘正面：正交投影的遮蔽图，0.30 x 0.20 米
wm=np.array(M_G2B)@np.array(_R);cd=D.cameras.new('or');cam=D.objects.new('or',cd);C.scene.collection.objects.link(cam);cd.type='ORTHO';cd.ortho_scale=.30;cam.matrix_world=Matrix((wm@np.array(T(0,0,.25))).tolist());cd.clip_start=.01;cd.clip_end=.6;s.camera=cam
hid=[]
for o in D.objects:
    if o.type=='MESH':
        v=bool(o.get('wheel')) and not o.get('hand')
        if o.visible_camera!=v:hid.append(o)
        o.visible_camera=v
s.render.resolution_x,s.render.resolution_y=(1536,1024);s.cycles.samples=32 if FAST else 96;s.cycles.use_denoising=True;s.render.film_transparent=True;s.view_settings.view_transform='Raw';s.render.image_settings.file_format='OPEN_EXR';s.render.image_settings.color_depth='16';s.render.filepath=os.path.abspath(f'out/ao_{id}.exr');bpy.ops.render.render(write_still=True)
import OpenEXR
ex=OpenEXR.File(f'out/ao_{id}.exr');ch=ex.channels();A=(ch['RGBA'].pixels if 'RGBA' in ch else np.stack([ch[k].pixels for k in 'RGBA'],-1)).astype(np.float32);AO=np.clip(A[...,0]/.10,0,1)
if era!=2008:
    pr=Image.open(f'print_{era}.png').resize((1536,1024),Image.LANCZOS);q=np.asarray(pr).astype(np.float32)/255;a=q[...,3]
    from scipy.ndimage import distance_transform_edt
    ix=distance_transform_edt(a<.5,return_distances=False,return_indices=True);rgb=q[...,:3][tuple(ix)]
else:
    pr=Image.open('print_2008.png').resize((1536,1024),Image.LANCZOS);q=np.asarray(pr).astype(np.float32)/255;a=q[...,3];rgb=q[...,:3]
Image.fromarray((np.concatenate([rgb,np.stack([a,AO**.5,a],-1)],0)*255+.5).astype(np.uint8)).save(f'out/tex/{id}_whl.png')
# ---------- 减面与加密 ----------
RT={'gripb':.12,'sleeve_right':.22,'cuff_right':.55,'hloom':.55,'back':.45,'ledr':.6,'nose':.85,'gait':.8,'plate':.6}
def act(o):C.view_layer.objects.active=o
for o in list(objs):
    n=base(o.name)
    if o.get('hand') and not n.endswith('right'):continue
    if n=='glove_right':continue
    if n in RT:m=o.modifiers.new('d','DECIMATE');m.ratio=RT[n];act(o);apply(o)
    if n in('inner','rim','cowl'):m=o.modifiers.new('s','SUBSURF');m.subdivision_type='SIMPLE';m.levels=1;act(o);apply(o)
# 手套换成低模（同一拓扑的三个姿势），UV 来自手套图集
uvz=np.load('out/hand_uv.npz');GL.DSP=.0;hp=[]
for k,(fl,th) in enumerate(((poses.FL0,poses.TH0),(poses.FL1,poses.TH0),(poses.FL0,poses.TH1))):
    o,_,_=poses.right(era,ao,fl,th,sub=1,name=f'hp{k}');co=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('co',co);hp.append(co.reshape(-1,3).copy())
    if k:D.objects.remove(o)
    else:gl=o
old=[o for o in objs if base(o.name)=='glove_right'][0];objs.remove(old);D.objects.remove(old);gl['hand']=1;gl.name='glove_right';orig[gl.name]=['glove'];gl.matrix_world=Matrix((np.array(M_G2B)@np.array(_R)).tolist());objs.append(gl)
allao()
use=[o for o in objs if group(o)]
bpy.ops.object.select_all(action='DESELECT')
for o in use:
    a=o.data.color_attributes.new('ao','FLOAT_COLOR','CORNER');o.data.color_attributes.active_color=a;o.select_set(True)
for o in D.objects:o.visible_camera=True
act(use[0]);s.cycles.samples=24 if FAST else 160;s.cycles.use_denoising=False;s.render.bake.target='VERTEX_COLORS';bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS')
# ---------- 收集 ----------
B2G=G2B.T;GR={}
def loops(o):
    me=o.data;me.calc_loop_triangles();n=len(me.loop_triangles);tv=np.empty(n*3,np.int32);me.loop_triangles.foreach_get('vertices',tv);tl=np.empty(n*3,np.int32);me.loop_triangles.foreach_get('loops',tl);sn=np.empty(n*9,np.float32);me.loop_triangles.foreach_get('split_normals',sn);mi=np.empty(n,np.int32);me.loop_triangles.foreach_get('material_index',mi)
    co=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);M=np.array(o.matrix_world);V=(co.reshape(-1,3)@M[:3,:3].T+M[:3,3])@B2G.T;Nn=sn.reshape(-1,3)@np.linalg.inv(M[:3,:3])@B2G.T;Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)+1e-9
    if np.linalg.det(M[:3,:3])<0:Nn=-Nn
    ac=np.empty(len(me.loops)*4,np.float32);me.color_attributes['ao'].data.foreach_get('color',ac);ac=ac.reshape(-1,4)[:,0]
    # 顶点平均，去掉烘焙噪点（硬边处按法线分开，所以只在同一平滑组里平均：用量化法线做键）
    return tv,tl,V,Nn,mi,ac[tl]
for o in use:
    g=group(o);tv,tl,V,Nn,mi,a=loops(o);n=len(tv);ids=np.array([mid(x) for x in orig[o.name]] or [0]);nm=base(o.name);w=np.ones(n);x1=np.zeros(n);uv=np.zeros((n,2));d1=np.zeros((n,3));d2=np.zeros((n,3));P0=V[tv]
    if nm=='sleeve_right':w=sleeve_w(V)[tv]
    if nm=='glove_right':
        uv=np.empty((n,2));lu=uvz['uv'];uv=lu[tl];Rw=_R[:3,:3];d1=((hp[1]-hp[0])@Rw.T)[tv];d2=((hp[2]-hp[0])@Rw.T)[tv]
    if g=='susp':
        if o.get('sw1'):w=np.ones(n);x1=np.ones(n)
        else:A_=np.array(o['sa']);B_=np.array(o['sb']);q=((P0-A_)@(B_-A_))/((B_-A_)@(B_-A_));w=np.clip(q,0,1);x1=w*o['ss']
    GR.setdefault(g,[]).append(dict(P=P0,N=Nn,a=np.clip(a,0,1),m=np.repeat(ids[mi],3),w=w,x=x1,uv=uv,d1=d1,d2=d2))
fmt=lambda b:base64.b64encode(b).decode()
SW_C=np.array(SW[:3])
eyes=[E0+np.array(q) for q in([0,0,0],[0,.045,0],[0,-.045,0],[0,0,.06],[0,.03,-.08],[.03,0,0],[-.03,0,0])]
def cull(sc,sel,es):
    """sc:[(P(n*3,3) 三角形顶点)] 场景全部遮挡体；sel 要判断的三角形起止"""
    V=np.concatenate(sc);F=np.arange(len(V)).reshape(-1,3);bv=BVHTree.FromPolygons(V.tolist(),F.tolist());T3=V.reshape(-1,3,3);k=np.zeros(sel[1]-sel[0],bool);ce=T3[sel[0]:sel[1]].mean(1);pt=[ce]+[ce*.2+T3[sel[0]:sel[1],j]*.8 for j in range(3)]
    for e in es:
        ev=Vector(e)
        for p in pt:
            for i in np.nonzero(~k)[0]:
                d=p[i]-e;L=np.linalg.norm(d);h=bv.ray_cast(ev,Vector(d/L),L+.01)
                if h[0] is None or h[3]>L-.0016:k[i]=True
    return k
def cat(g):
    L=GR[g];return {k:np.concatenate([q[k] for q in L]) for k in L[0]}
G_={g:cat(g) for g in GR};mir=lambda P:P*np.array([-1,1,1])
tubP=[G_[g]['P'] for g in G_ if g in('tub','susp','mirL','mirR','pillar')];whP=[G_[g]['P'] for g in G_ if g in('wheel','padL','padR')];ha=G_['hand']
KP={}
def rt(P,a,w=None):return rot(P,np.ones(len(P)) if w is None else w,a)
if FAST:
    for g in G_:KP[g]=np.ones(len(G_[g]['P'])//3,bool)
else:
    # 车身：不把手和方向盘当遮挡（它们会动）；中柱可以隐藏，也不算遮挡
    st=[g for g in G_ if g in('tub','susp','mirL','mirR')];off=0;sc=[G_[g]['P'] for g in st]
    k=cull(sc,(0,sum(len(p) for p in sc)//3),eyes);
    for g in st:n=len(G_[g]['P'])//3;KP[g]=k[off:off+n];off+=n
    if 'pillar' in G_:KP['pillar']=np.ones(len(G_['pillar']['P'])//3,bool)
    ws=[g for g in('wheel','padL','padR') if g in G_]
    for a in(0,.7,-.7,1.25,-1.25):
        sc=[rt(p,a) for p in whP]+[rt(ha['P'],a,ha['w'])];tot=sum(len(p) for p in sc)//3;k=cull(sc,(0,tot),eyes[:5:2] if a else eyes[:5]);off=0
        for g in ws+['hand']:n=len(G_[g]['P'])//3;KP[g]=k[off:off+n]|(KP[g] if g in KP else False);off+=n
    # 左手是右手的镜像：把相机镜像过去再判一次，等价于反向转动
    for g in('padL','padR'):
        if g in KP:KP[g][:]=True
    # 手指会动：手套保留一圈
    print({g:(round(float(KP[g].mean()),3),int(KP[g].sum())) for g in KP})
def export(tag,ratio):
    out={'info':info,'sw':list(SW),'eye':EYE,'mats':mats,'era':era,'g':{}}
    for g in G_:
        q=G_[g];k3=np.repeat(KP[g],3);d={k:v[k3] for k,v in q.items()};n=len(d['P'])
        key=np.c_[np.round(d['P']*20000),np.round(d['N']*24),d['m'],np.round(d['uv']*4096)].astype(np.int32);u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();cnt=np.bincount(inv);av=lambda x:np.bincount(inv,x)/cnt
        P_=d['P'][ix];N_=np.stack([av(d['N'][:,i]) for i in range(3)],1);N_/=np.linalg.norm(N_,axis=1,keepdims=True)+1e-9;a_=av(d['a']);F=inv.reshape(-1,3)
        # 遮蔽在相邻顶点间轻微平滑一次，压掉采样噪点
        s1=np.zeros(len(P_));c1=np.zeros(len(P_))
        for i,j in((0,1),(1,2),(2,0),(1,0),(2,1),(0,2)):np.add.at(s1,F[:,i],a_[F[:,j]]);np.add.at(c1,F[:,i],1)
        a_=a_*.6+.4*np.where(c1>0,s1/np.maximum(c1,1),a_)
        M_=d['m'][ix];W_=d['w'][ix];X_=d['x'][ix];UV=d['uv'][ix];D1,D2=d['d1'][ix],d['d2'][ix]
        if ratio<1: # 用 Blender 的边折叠再减一档，属性由最近顶点取回
            import fast_simplification as FS
            wk=np.round(P_*20000).astype(np.int64);_,wi,wv=np.unique(wk,axis=0,return_index=True,return_inverse=True);wv=wv.ravel();wp=P_[wi];wf=wv[F];wf=wf[(wf[:,0]!=wf[:,1])&(wf[:,1]!=wf[:,2])&(wf[:,0]!=wf[:,2])]
            # 小零件和平板原样保留，只简化面数多的连通块
            from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
            n_=len(wp);_,lb=connected_components(coo_matrix((np.ones(len(wf)*3),(wf.ravel(),wf[:,[1,2,0]].ravel())),shape=(n_,n_)),directed=False);fl=lb[wf[:,0]];ct=np.bincount(fl,minlength=lb.max()+1);big=ct[fl]>240;VV=[wp.astype(np.float32)];FF=[wf[~big]];o0=n_
            tr_=ratio if g!='hand' else .75
            for L in np.unique(fl[big]):
                q_=wf[fl==L];u_,iv=np.unique(q_,return_inverse=True);a1,b1=FS.simplify(wp[u_].astype(np.float32),iv.reshape(-1,3).astype(np.int32),target_reduction=1-max(tr_,200/len(q_)),agg=2);VV.append(np.asarray(a1,np.float32));FF.append(np.asarray(b1).reshape(-1,3)+o0);o0+=len(a1)
            nv=np.concatenate(VV);nf=np.concatenate(FF).astype(np.int32)
            # 每个角：在位置最近的若干原顶点里挑法线最接近面法线、材质与面心一致的
            from scipy.spatial import cKDTree
            tr=cKDTree(P_);fc=cKDTree(P_[F].mean(1));fn=np.cross(nv[nf[:,1]]-nv[nf[:,0]],nv[nf[:,2]]-nv[nf[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12;_,fi=fc.query(nv[nf].mean(1));fm=M_[F[fi,0]];cp=nv[nf].reshape(-1,3);cnm=np.repeat(fn,3,0);cm_=np.repeat(fm,3);ds,ii=tr.query(cp,k=min(12,len(P_)));sco=ds*60-(N_[ii]*cnm[:,None]).sum(-1)+(M_[ii]!=cm_[:,None])*3.;pick=ii[np.arange(len(cp)),sco.argmin(1)]
            al=(N_[pick]*cnm).sum(1)>.35;NN=np.where(al[:,None],N_[pick],cnm);key=np.c_[np.repeat(np.arange(1),len(cp)),nf.ravel(),np.round(NN*24),cm_,pick if g=='hand' else pick*0].astype(np.int32);u,ix2,inv2=np.unique(key,axis=0,return_index=True,return_inverse=True);inv2=inv2.ravel();P_,N_,a_,M_,W_,X_,UV,D1,D2=cp[ix2],NN[ix2],a_[pick][ix2],cm_[ix2],W_[pick][ix2],X_[pick][ix2],UV[pick][ix2],D1[pick][ix2],D2[pick][ix2];F=inv2.reshape(-1,3)
        # 三角形按顶点局部性排一下，索引用增量存，压缩后更小
        o_=np.lexsort((F.min(1),));F=F[o_];_,fst=np.unique(F.ravel(),return_index=True);order=F.ravel()[np.sort(fst)];rm=np.empty(len(P_),np.int64);rm[order]=np.arange(len(order));F=rm[F];sel=order;P_,N_,a_,M_,W_,X_,UV,D1,D2=[x[sel] for x in(P_,N_,a_,M_,W_,X_,UV,D1,D2)]
        lo,hi=P_.min(0),P_.max(0);nb=np.c_[np.round(N_*127),np.round(np.sqrt(np.clip(a_,0,1))*127)].astype(np.int8);r=dict(n=len(P_),t=len(F),lo=lo.tolist(),hi=hi.tolist(),p=fmt(np.round((P_-lo)/(hi-lo+1e-9)*65535).astype(np.uint16).tobytes()),nm=fmt(nb.tobytes()),mt=fmt(np.c_[M_,np.round(W_*255),np.round(X_*255),M_*0].astype(np.uint8).tobytes()),i=fmt((F.astype(np.uint16) if len(P_)<65536 else F.astype(np.uint32)).tobytes()),w32=int(len(P_)>=65536))
        if g=='hand':
            mx=float(max(abs(D1).max(),abs(D2).max(),1e-6));r.update(uv=fmt(np.round(np.clip(UV,0,1)*65535).astype(np.uint16).tobytes()),dk=mx,d=fmt(np.round(np.c_[D1,D2]/mx*127).astype(np.int8).tobytes()))
        out['g'][g]=r
    json.dump(out,open(f'out/geo/cp_{id}_{tag}.json','w'));print(tag,{g:(q['n'],q['t']) for g,q in out['g'].items()},sum(q['t'] for q in out['g'].values()),round(os.path.getsize(f'out/geo/cp_{id}_{tag}.json')/1e6,2),'MB')
export('hi',1.);export('lo',.34)
