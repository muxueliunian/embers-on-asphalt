# 导出座舱几何：剔除看不见的面，量化。python geo.py level
from posew import *
import sys,json,base64
from mathutils.bvhtree import BVHTree
id=sys.argv[1];s,c,info=assemble(id);out={}
B2G=G2B.T
from posew import _R
# 手套细分很密，导出前减面
for o in D.objects:
    if o.name.startswith('glove_'):
        m=o.modifiers.new('d','DECIMATE');m.ratio=.11;C.view_layer.objects.active=o;apply(o)
def gather(sel):
    V=[];F=[];A=[];n=0
    for o in D.objects:
        if o.type!='MESH' or o.get('dummy') or not sel(o):continue
        me=o.data;me.calc_loop_triangles();v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',v);v=v.reshape(-1,3);M=np.array(o.matrix_world);v=v@M[:3,:3].T+M[:3,3];t=np.empty(len(me.loop_triangles)*3,np.int32);me.loop_triangles.foreach_get('vertices',t);V.append(v@B2G.T);F.append(t.reshape(-1,3)+n);n+=len(v);A.append(np.full(len(v),2 if o.name.startswith('sleeve') else 1 if o.get('hand') and not o.name.startswith('sleeve') else 0))
    return np.concatenate(V),np.concatenate(F),np.concatenate(A)
def cull(V,F,eyes,occ=None):
    bv=BVHTree.FromPolygons(V.tolist(),F.tolist());keep=np.zeros(len(F),bool);ce=V[F].mean(1)
    pts=[ce]+[ce*.25+V[F[:,k]]*.75 for k in range(3)]
    for e in eyes:
        ev=Vector(e)
        for P in pts:
            for i in np.nonzero(~keep)[0]:
                p=P[i];d=p-e;L=np.linalg.norm(d)
                h=bv.ray_cast(ev,Vector(d/L),L+.01)
                if h[0] is not None and (h[2]==i or h[3]>L-.0012):keep[i]=True
    return keep
E0=np.array(EYE);J=[E0,E0+[.02,.01,0],E0+[-.02,.01,0],E0+[0,-.012,-.02]]
def full(V,F,Vt,a,w,e=E0):
    """每个顶点在姿态 a 下是否完全可见（含掠射角判断）；eroded：一环内都可见"""
    P=rot(Vt,w,a);bv=BVHTree.FromPolygons(P.tolist(),F.tolist());vis=np.zeros(len(P),bool)
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);vn=np.zeros_like(P)
    for k in range(3):np.add.at(vn,F[:,k],n)
    vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-12
    ev=Vector(e)
    for i,p in enumerate(P):
        d=p-e;L=np.linalg.norm(d);d/=L;h=bv.ray_cast(ev,Vector(d),L+.01);vis[i]=(h[0] is None or h[3]>L-.0011)
    # 法线朝向不保证，用绝对值判断掠射
    g=np.abs(np.einsum('ij,ij->i',vn,(P-e)/np.linalg.norm(P-e,axis=1,keepdims=True)));vis&=g>.10
    fv=vis[F].all(1);er=vis.copy();er[F[~fv].ravel()]=False;return P,vis,er
def proj(P):
    k=SW[3];d=P-E0;fw=np.array([0,math.sin(k),-math.cos(k)]);up=np.array([0,math.cos(k),math.sin(k)]);z=d@fw;t=math.tan(math.radians(31));return np.stack([d[:,0]/(z*t*1.25),-(d@up)/(z*t)],1)*.5+.5
def pack(name,V,F,A=None,kind=None):
    ex=None;k=cull(V,F,J if name=='tub' else J[:3])
    if A is not None:
        for a in(-1.25,-AR,-.45,.45,AR,1.25):k|=cull(rot(V,A,a),F,J[:1])
        F=F[k];vs=[];pr=[]
        for a in(0,AR,-AR):
            P,v,e=full(V,F,V,a,A);vs.append(np.where(e,255,np.where(v,14,0)).astype(np.uint8));pr.append(proj(P))
        used=np.zeros(len(V),bool);used[F.ravel()]=True;bad=used&(vs[0]<200)
        # 只有手与袖子换用侧转贴片；方向盘本体只在正面看不到处才用
        for q in(1,2):
            m=(kind==0)&(vs[0]>200);vs[q][m]=np.minimum(vs[q][m],1)
        H=np.stack(vs,1);rc=[]
        for q in(1,2):
            m=used&(vs[q]>1);p=pr[q][m];rc.append([*np.clip(p.min(0)-.012,0,1),*np.clip(p.max(0)+.012,0,1)])
        w_=max(r[2]-r[0] for r in rc);h_=max(r[3]-r[1] for r in rc);rc=[[float(min(r[0],1-w_)),float(min(r[1],1-h_)),float(w_),float(h_)] for r in rc];ex=dict(a=AR,rc=rc);print('rects',rc,'none',(used&(H.max(1)==0)).mean())
    else:F=F[k];H=None
    u,inv=np.unique(F,return_inverse=True);V=V[u];F=inv.reshape(-1,3)
    lo,hi=V.min(0),V.max(0);q=np.round((V-lo)/(hi-lo)*65535).astype(np.uint16)
    r=dict(n=len(V),t=len(F),lo=lo.tolist(),hi=hi.tolist(),pos=base64.b64encode(q.tobytes()).decode(),idx=base64.b64encode(F.astype(np.uint32).tobytes()).decode())
    if A is not None:
        r['w']=base64.b64encode((A[u]*255).clip(0,255).astype(np.uint8).tobytes()).decode();H=np.c_[H[u],np.where(kind[u]==0,3,kind[u])].astype(np.uint8);r['h']=base64.b64encode(H.tobytes()).decode();r['arm']=ex
    print(name,'verts',len(V),'tris',len(F),'kept',k.mean().round(3));return r
part=lambda o:bool(o.get('wheel') or o.get('hand'))
V,F,_=gather(lambda o:not part(o));out['tub']=pack('tub',V,F)
V,F,A=gather(part)
# 手臂权重：沿袖子从手腕到手肘
w=np.ones(len(V));L=(V-_R[:3,3])@_R[:3,:3];sl=A==2
for sx in(1,-1):
    m=sl&(np.sign(L[:,0])==sx)
    if m.any():w[m]=sleeve_w(V[m])
out['wheel']=pack('wheel',V,F,w,A);info['arm']=[list(map(float,x)) for x in CFG[id]['glove']];out['info']=info;out['sw']=list(SW);out['eye']=EYE
json.dump(out,open(f'out/geo_{id}.json','w'));print(os.path.getsize(f'out/geo_{id}.json')/1e6)
