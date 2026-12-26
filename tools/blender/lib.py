import bpy,bmesh,numpy as np,math,os
from mathutils import Vector,Matrix,Euler
D=bpy.data;C=bpy.context
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.use_denoising=True;s.view_settings.view_transform='Standard';s.render.threads_mode='AUTO';s.cycles.max_bounces=8;s.cycles.sample_clamp_indirect=6
    return s
# 游戏坐标 (x右,y上,z后) <-> Blender (x右,y前,z上)
G2B=np.array([[1,0,0],[0,0,-1],[0,1,0]],float)
def g2b(p): return np.asarray(p,float)@G2B.T
M_G2B=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def link(o,mat=None,smooth=True,ang=None):
    C.scene.collection.objects.link(o)
    if mat is not None and not o.data.materials: o.data.materials.append(mat)
    if o.type=='MESH':
        o.data.polygons.foreach_set('use_smooth',[smooth]*len(o.data.polygons))
        if smooth and ang is not None:
            o.data.set_sharp_from_angle(angle=math.radians(ang))
    return o
def mesh(name,v,f,mat=None,smooth=True,ang=40,xf=None):
    v=np.asarray(v,float)
    m=D.meshes.new(name);m.from_pydata(v.tolist(),[],[list(map(int,q)) for q in f]);m.update()
    bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(m);bm.free()
    o=D.objects.new(name,m);link(o,mat,smooth,ang)
    if xf is not None:o.matrix_world=xf
    return o
def T(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1): return Matrix.Translation((x,y,z))@Euler((rx,ry,rz),'XYZ').to_matrix().to_4x4()@Matrix.Diagonal((sx,sy,sz,1))
def outline(name,loops,ext,bev,mat,xf=None,res=3,smooth_ang=35,cyc=True):
    """2D 轮廓挤出并倒角。loops: [(pts,bezier?)]，厚度 2*ext"""
    c=D.curves.new(name,'CURVE');c.dimensions='2D';c.fill_mode='BOTH';c.extrude=max(0,ext-bev);c.bevel_depth=bev;c.bevel_resolution=res;c.offset=-bev
    for p in loops:
        s=c.splines.new('POLY');s.points.add(len(p)-1)
        for q,a in zip(s.points,p): q.co=(a[0],a[1],0,1)
        s.use_cyclic_u=True
    o=D.objects.new(name,c);C.scene.collection.objects.link(o);dg=C.evaluated_depsgraph_get();me=D.meshes.new_from_object(o.evaluated_get(dg));D.objects.remove(o);bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6);bm.to_mesh(me);bm.free();me.materials.clear();o=D.objects.new(name,me);link(o,mat,True,smooth_ang)
    if xf is not None:o.matrix_world=xf
    return o
def smooth_loop(pts,n=8,closed=True):
    """Catmull-Rom 加密"""
    P=np.asarray(pts,float);N=len(P);o=[]
    for i in range(N if closed else N-1):
        p0,p1,p2,p3=[P[(i+k)%N] if closed else P[min(max(i+k,0),N-1)] for k in(-1,0,1,2)]
        for j in range(n):
            t=j/n;o.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
    if not closed:o.append(P[-1])
    return np.array(o)
def rrect(w,h,r,n=6,cx=0,cy=0):
    o=[]
    for sx,sy,a in((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for i in range(n+1):
            t=math.radians(a+90*i/n);o.append((cx+sx*(w/2-r)+r*math.cos(t),cy+sy*(h/2-r)+r*math.sin(t)))
    return o
def circle(r,n=32,cx=0,cy=0): return [(cx+r*math.cos(2*math.pi*i/n),cy+r*math.sin(2*math.pi*i/n)) for i in range(n)]
def lathe(name,prof,mat,n=48,xf=None,ang=35,mod=None):
    """绕 Z 旋转。prof:[(r,z)]；mod(theta,r,z)->r 用于滚花"""
    v=[];f=[];m=len(prof)
    for i in range(n):
        t=2*math.pi*i/n
        for r,z in prof:
            q=mod(i,r,z) if mod else r;v.append((q*math.cos(t),q*math.sin(t),z))
    for i in range(n):
        for j in range(m-1):
            a=i*m+j;b=((i+1)%n)*m+j;f.append((a,b,b+1,a+1))
    if prof[0][0]>1e-7:f.append([i*m for i in range(n)][::-1])
    if prof[-1][0]>1e-7:f.append([i*m+m-1 for i in range(n)])
    o=mesh(name,v,f,mat,True,ang,xf)
    bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-7);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free();return o
def sweep(name,path,sec,mat,xf=None,closed=False,up=(0,0,1),caps=True,ang=50):
    """sec(i,t)->Nx2 截面，沿 path 扫掠。截面 x=法向 y=副法向"""
    P=np.asarray(path,float);n=len(P);v=[];f=[];up=np.asarray(up,float)
    tan=np.gradient(P,axis=0) if not closed else np.roll(P,-1,0)-np.roll(P,1,0)
    tan/=np.linalg.norm(tan,axis=1,keepdims=True)+1e-12;pu=None
    for i in range(n):
        t=tan[i];b=up-t*np.dot(up,t)
        if np.linalg.norm(b)<1e-3:b=np.array([0,1,0])-t*t[1]
        b/=np.linalg.norm(b);nn=np.cross(b,t);s=np.asarray(sec(i,i/(n-1)));m=len(s)
        v.extend(P[i]+nn*s[:,0:1]+b*s[:,1:2])
    for i in range(n if closed else n-1):
        for k in range(m):
            a=i*m+k;b=i*m+(k+1)%m;c=((i+1)%n)*m+(k+1)%m;d=((i+1)%n)*m+k;f.append((a,b,c,d))
    if caps and not closed:f.append(list(range(m))[::-1]);f.append([(n-1)*m+k for k in range(m)])
    return mesh(name,v,f,mat,True,ang,xf)
def ell(a,b,n=20,e=2.):
    t=np.linspace(0,2*np.pi,n,endpoint=False);c,s=np.cos(t),np.sin(t);return np.stack([a*np.sign(c)*abs(c)**(2/e),b*np.sign(s)*abs(s)**(2/e)],1)
def loft(name,secs,mat,xf=None,seg=48,caps=True,ang=50,sub=0):
    """secs:[z,cy,hw,hh,e,cx,(底部压平)] 游戏坐标系里沿 z 放样"""
    v=[];f=[]
    for s in secs:
        z,cy,hw,hh,e=s[:5];cx=s[5] if len(s)>5 else 0;q=ell(hw,hh,seg,e)
        for a in q:v.append((cx+a[0],cy+a[1],z))
    for j in range(len(secs)-1):
        for k in range(seg):a=j*seg+k;b=j*seg+(k+1)%seg;f.append((a,b,b+seg,a+seg))
    if caps:f.append(list(range(seg)));f.append([(len(secs)-1)*seg+k for k in range(seg)][::-1])
    return mesh(name,v,f,mat,True,ang,xf)
def sm_secs(secs,n=8):
    L=max(len(s) for s in secs);S=np.array([list(s)+[0]*(L-len(s)) for s in secs],float);return smooth_loop(S,n,False)
def subsurf(o,l):
    m=o.modifiers.new('s','SUBSURF');m.levels=l;m.render_levels=l;return o
def apply(o):
    dg=C.evaluated_depsgraph_get();me=D.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg);o.modifiers.clear();o.data=me;return o
def boolean(o,cut,op='DIFFERENCE'):
    m=o.modifiers.new('b','BOOLEAN');m.object=cut;m.operation=op;m.solver='EXACT';apply(o);D.objects.remove(cut);return o
# ---------- 材质 ----------
class N:
    def __init__(s,name):
        s.m=D.materials.new(name);s.m.use_nodes=True;s.t=s.m.node_tree;s.b=s.t.nodes['Principled BSDF']
    def n(s,ty,**k):
        q=s.t.nodes.new(ty)
        for a,b in k.items():setattr(q,a,b)
        return q
    def l(s,a,b):s.t.links.new(a,b)
    def set(s,**k):
        for a,b in k.items():s.b.inputs[a.replace('_',' ')].default_value=b
        return s
    def math(s,op,a,b=0.,c=None,clamp=False):
        q=s.n('ShaderNodeMath',operation=op,use_clamp=clamp)
        for i,v in enumerate([a,b]+([c] if c is not None else [])):
            if isinstance(v,(int,float)):q.inputs[i].default_value=v
            else:s.l(v,q.inputs[i])
        return q.outputs[0]
    def mix(s,f,a,b,ty='MIX'):
        q=s.n('ShaderNodeMix',data_type='RGBA',blend_type=ty)
        for i,v in((0,f),(6,a),(7,b)):
            if isinstance(v,(int,float)):q.inputs[i].default_value=v
            elif isinstance(v,(tuple,list)):q.inputs[i].default_value=tuple(v)+((1,) if len(v)==3 else ())
            else:s.l(v,q.inputs[i])
        return q.outputs[2]
    def obj(s):
        if not hasattr(s,'_o'):s._o=s.n('ShaderNodeTexCoord').outputs['Object']
        return s._o
    def scale(s,v,k):
        q=s.n('ShaderNodeMapping');s.l(v,q.inputs[0]);q.inputs['Scale'].default_value=k if isinstance(k,(tuple,list)) else (k,k,k);return q.outputs[0]
    def noise(s,scale,det=4,rough=.55,vec=None,dist=0,out=0):
        q=s.n('ShaderNodeTexNoise');s.l(vec or s.obj(),q.inputs['Vector']);q.inputs['Scale'].default_value=scale;q.inputs['Detail'].default_value=det;q.inputs['Roughness'].default_value=rough;q.inputs['Distortion'].default_value=dist;return q.outputs[out]
    def ramp(s,v,a,b,lo=0.,hi=1.):
        q=s.n('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP');s.l(v,q.inputs[0]);
        for i,x in zip((1,2,3,4),(a,b,lo,hi)):q.inputs[i].default_value=x
        return q.outputs[0]
    def bump(s,h,st=.2,d=.001,nrm=None):
        q=s.n('ShaderNodeBump');q.inputs['Strength'].default_value=st;q.inputs['Distance'].default_value=d;s.l(h,q.inputs['Height'])
        if nrm:s.l(nrm,q.inputs['Normal'])
        return q.outputs[0]
    def img(s,path,vec,box=False,nc=False,blend=.25,ext='REPEAT',interp='Linear'):
        im=D.images.load(path,check_existing=True);im.colorspace_settings.name='Non-Color' if nc else 'sRGB'
        q=s.n('ShaderNodeTexImage',image=im,extension=ext,interpolation=interp);s.l(vec,q.inputs[0])
        if box:q.projection='BOX';q.projection_blend=blend
        return q
def ao_dirt(m,col,k=.5,dist=.03,dirt=(.03,.028,.025)):
    a=m.n('ShaderNodeAmbientOcclusion',samples=6);a.inputs['Distance'].default_value=dist;f=m.ramp(a.outputs['AO'],.25,.85,k,0);return m.mix(f,col,dirt)
def weave_tex():
    """2x2 斜纹碳布：高度 + 每束方向。一个平铺 = 8 束"""
    f=os.path.abspath('tex_weave.png')
    if os.path.exists(f):return f
    n=1024;t=8;y,x=np.mgrid[0:n,0:n]/n*t;i=np.floor(x).astype(int);j=np.floor(y).astype(int);fx=x-i-.5;fy=y-j-.5;warp=((i+j)%4)<2
    def h(u,v,k): return (1-(2*abs(u))**2.6*.8)*(1-.16*(2*abs(v))**2)
    # 沿束方向的起伏：4 束周期
    pw=((j-(-i)%4+y-j)%4);wv=.5+.5*np.cos((((y+i)%4)-1)*np.pi/2);wh=.5+.5*np.cos((((x+j)%4)-3)*np.pi/2)
    H=np.where(warp,h(fx,fy,0)*(.62+.38*wv),h(fy,fx,0)*(.62+.38*wh));rng=np.random.default_rng(3);fib=rng.random((n,1));fibx=np.repeat(rng.random((1,n)),n,0);fiby=np.repeat(rng.random((n,1)),n,1)
    H=H*.93+.07*np.where(warp,fibx,fiby)
    from PIL import Image
    Image.fromarray((np.stack([np.clip(H,0,1),warp*1.,np.where(warp,fibx,fiby)],-1)*255).astype(np.uint8)).save(f);return f
def carbon(name='carbon',gloss=.06,coat=1.,tow=.002,base=(.016,.017,.019),dust=.12,scuff=0.,print_img=None,rot=0,wear=.0):
    m=N(name);o=m.obj();mp=m.n('ShaderNodeMapping');m.l(o,mp.inputs[0]);k=1/(tow*8);mp.inputs['Scale'].default_value=(k,k,k);mp.inputs['Rotation'].default_value=(0,0,math.radians(rot))
    w=m.img(weave_tex(),mp.outputs[0],box=True,nc=True);sp=m.n('ShaderNodeSeparateColor');m.l(w.outputs[0],sp.inputs[0])
    c=m.mix(m.math('MULTIPLY',sp.outputs[1],.55),base,tuple(x*2.1 for x in base));c=m.mix(m.math('MULTIPLY',sp.outputs[2],.35),c,(.05,.052,.056))
    m.l(m.bump(sp.outputs[0],.55,tow*.16),m.b.inputs['Normal']);m.set(Metallic=.0,Roughness=.38,Coat_Weight=coat,Coat_Roughness=gloss,Specular_IOR_Level=.7)
    n2=m.noise(9,6,.6);n3=m.noise(140,3,.6)
    d=m.math('MULTIPLY',m.ramp(n2,.42,.72),dust);c=m.mix(d,c,(.20,.18,.155));cr=m.math('ADD',m.math('MULTIPLY',m.ramp(n2,.35,.7),.22),gloss);cr=m.math('ADD',cr,m.math('MULTIPLY',m.ramp(n3,.62,.75),.08));m.l(cr,m.b.inputs['Coat Roughness'])
    if print_img:
        c=m_print(m,c,*print_img)
    m.l(c,m.b.inputs['Base Color']);return m.m
def m_print(m,c,path,w,h,cx=0,cy=0):
    """正面平面投影的印刷层（带 alpha）"""
    mp=m.n('ShaderNodeMapping');m.l(m.obj(),mp.inputs[0]);mp.inputs['Scale'].default_value=(1/w,1/h,1);mp.inputs['Location'].default_value=(.5-cx/w,.5-cy/h,0);t=m.img(path,mp.outputs[0],ext='CLIP')
    g=m.n('ShaderNodeNewGeometry');s=m.n('ShaderNodeSeparateXYZ');tc=m.n('ShaderNodeTexCoord');m.l(tc.outputs['Normal'],s.inputs[0]);f=m.math('MULTIPLY',t.outputs['Alpha'],m.math('GREATER_THAN',s.outputs[2],.6));return m.mix(f,c,t.outputs['Color'])
REG={}
def simple(name,col,rough=.5,metal=0,coat=0,bump=None,var=.15,spec=.5,sheen=0,dirt=0.,ddist=.004):
    m=N(name);REG[m.m.name]=dict(c=list(map(float,col[:3])),r=rough,m=metal,k=coat,sh=sheen,d=dirt);n2=m.noise(40,4);c=m.mix(m.math('MULTIPLY',n2,var*2),tuple(x*(1-var) for x in col),tuple(min(1,x*(1+var)) for x in col))
    if dirt:c=ao_dirt(m,c,dirt,ddist)
    m.l(c,m.b.inputs['Base Color']);m.set(Metallic=metal,Coat_Weight=coat,Specular_IOR_Level=spec,Sheen_Weight=sheen);m.l(m.math('ADD',m.math('MULTIPLY',m.noise(65,3),.16),rough-.08),m.b.inputs['Roughness'])
    if bump:m.l(m.bump(m.noise(bump[0],3,.6),bump[1],bump[2]),m.b.inputs['Normal'])
    return m.m
def emis(name,col,k=1):
    m=N(name);m.set(Base_Color=(0,0,0,1),Emission_Color=tuple(col)+(1,),Emission_Strength=k);return m.m
def world_eq(arr,k=1.):
    """arr HxWx3 float 等距柱状图（自上而下），方向按游戏坐标 lon=atan2(x,-z)"""
    h,w,_=arr.shape;im=D.images.new('env',w,h,float_buffer=True);im.colorspace_settings.name='Non-Color';a=np.ones((h,w,4),np.float32);a[...,:3]=arr[::-1];im.pixels.foreach_set(a.ravel())
    W=D.worlds.new('w');C.scene.world=W;W.use_nodes=True;t=W.node_tree;e=t.nodes.new('ShaderNodeTexEnvironment');e.image=im;mp=t.nodes.new('ShaderNodeMapping');tc=t.nodes.new('ShaderNodeTexCoord');mp.inputs['Rotation'].default_value=(0,0,math.radians(90));t.links.new(tc.outputs['Generated'],mp.inputs[0]);t.links.new(mp.outputs[0],e.inputs[0]);t.links.new(e.outputs[0],t.nodes['Background'].inputs[0]);t.nodes['Background'].inputs[1].default_value=k
def cam_eye(eye,look,up=(0,0,1),fov=60,name='cam'):
    c=D.cameras.new(name);o=D.objects.new(name,c);C.scene.collection.objects.link(o);d=Vector(look)-Vector(eye);z=-d.normalized();u=Vector(up);x=u.cross(z).normalized();y=z.cross(x);o.matrix_world=Matrix((x,y,z)).transposed().to_4x4();o.location=eye;c.sensor_fit='VERTICAL';c.angle=math.radians(fov);c.clip_start=.01;C.scene.camera=o;return o
def render(path,w,h,spp,transparent=False,fmt='JPEG',exp=0.):
    s=C.scene;s.render.resolution_x=w;s.render.resolution_y=h;s.render.resolution_percentage=100;s.cycles.samples=spp;s.render.film_transparent=transparent;s.view_settings.exposure=exp;s.render.image_settings.file_format=fmt;s.render.filepath=os.path.abspath(path);bpy.ops.render.render(write_still=True)
