from veg import *
def person(x0,pose,poncho):
    cl=np.array([[.55,.05,.04],[.04,.10,.32],[.60,.60,.58],[.03,.03,.035],[.10,.11,.13],[.62,.42,.05],[.05,.22,.12],[.35,.36,.38],[.50,.18,.04],[.08,.05,.16]]);sk=np.array([[.55,.36,.26],[.42,.25,.17],[.22,.12,.075],[.62,.44,.34]])[rng.integers(4)];c=cl[rng.integers(10)]*(.6+.6*rng.random());pants=np.array([[.03,.04,.08],[.05,.05,.055],[.22,.18,.13],[.02,.02,.022]])[rng.integers(4)];hair=np.array([[.02,.015,.012],[.09,.05,.025],[.25,.18,.10],[.35,.34,.33]])[rng.integers(4)]
    M=lambda n,q:simple(n,tuple(float(v) for v in q),.85,bump=(60,.4,.006));mc,ms,mp,mh=M('c',c),M('s',sk),M('p',pants),M('h',hair);s=.94+.12*rng.random();w=.9+.3*rng.random();up=pose!='sit';hy=(.0 if not up else .42)
    P=lambda a:tuple(np.array([x0,0,0])+np.array(a)*s)
    def limb(a,b,r1,r2,m):p=smooth_loop([P(a),tuple((np.array(P(a))+P(b))/2+rng.normal(size=3)*.008),P(b)],4,False);sweep('l',p,lambda i,t:ell((r1+(r2-r1)*t)*s,(r1+(r2-r1)*t)*s,12),m,up=(0,1,.1),ang=180)
    hz=.45+hy;sh=hz+.50
    if up:
        for q in(-1,1):limb((q*.09*w,0,hz+.05),(q*.10*w,-.02,.0),.085*w,.06,mp)
    else:
        for q in(-1,1):limb((q*.09*w,.05,hz),(q*.13*w,-.40,hz+.02),.088*w,.07,mp);limb((q*.13*w,-.40,hz+.02),(q*.12*w,-.38,.0),.068,.05,mp)
    if poncho:
        pc=M('po',[[.55,.56,.58],[.10,.22,.50],[.62,.55,.10],[.45,.05,.05]][rng.integers(4)]);pc.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.3;lo=hz-.18
        prof=[(lo,.30,.24),(hz+.15,.27,.21),(sh-.08,.24,.16),(sh+.02,.13,.11),(sh+.10,.125,.13),(sh+.27,.11,.125),(sh+.33,.05,.06)]
        v=[];f=[];K=22
        for i,(z,a,b) in enumerate(prof):
            for k in range(K):t=2*math.pi*k/K;q=1+.05*math.sin(5*t+i);v.append(P((a*w*math.cos(t)*q,b*math.sin(t)*q+.0,z)))
            if i:f+=[((i-1)*K+k,(i-1)*K+(k+1)%K,i*K+(k+1)%K,i*K+k) for k in range(K)]
        mesh('po',v,f,pc,True,180);bpy.ops.mesh.primitive_uv_sphere_add(radius=.088*s,location=P((0,-.045,sh+.165)),segments=16,ring_count=12);C.object.data.materials.append(ms);return
    v=[];f=[];K=20;prof=[(hz-.06,.16,.12),(hz+.12,.155,.115),(hz+.30,.18,.125),(sh-.06,.195,.115),(sh+.01,.13,.085),(sh+.05,.055,.055),(sh+.10,.05,.05)]
    for i,(z,a,b) in enumerate(prof):
        for k in range(K):t=2*math.pi*k/K;v.append(P((a*w*math.cos(t),b*w*math.sin(t),z)))
        if i:f+=[((i-1)*K+k,(i-1)*K+(k+1)%K,i*K+(k+1)%K,i*K+k) for k in range(K)]
    mesh('t',v,f,mc,True,180)
    for q in(-1,1):
        if up and rng.random()<.6:e=(q*.32,-.10,sh+.10+.1*rng.random());h=(q*(.18+.15*rng.random()),-.18,sh+.42+.15*rng.random())
        elif rng.random()<.3:e=(q*.30,-.12,sh-.22);h=(q*.10,-.26,sh+.0)
        else:e=(q*.27*w,-.02,sh-.28);h=(q*.14,-.26,hz+.10)
        limb((q*.185*w,0,sh-.05),e,.058*w,.047,mc);limb(e,h,.044,.035,ms if rng.random()<.6 else mc);bpy.ops.mesh.primitive_uv_sphere_add(radius=.045*s,location=P(h),segments=10,ring_count=8);C.object.data.materials.append(ms)
    H=P((0,-.02,sh+.21));bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=H,segments=20,ring_count=14);o=C.object;o.scale=(.078*s,.094*s,.115*s);o.data.materials.append(ms);bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=(H[0],H[1]+.018,H[2]+.026),segments=20,ring_count=14);o=C.object;o.scale=(.084*s,.095*s,.108*s);cap=rng.random()<.45;o.data.materials.append(mc if cap else mh)
    if cap:outline('brim',[rrect(.13,.10,.045,6)],.006,.003,mc,T(H[0],H[1]-.12,H[2]+.055,rx=.15),1)
    if rng.random()<.3:mesh('g',[(H[0]-.07,H[1]-.093,H[2]+.0),(H[0]+.07,H[1]-.093,H[2]),(H[0]+.07,H[1]-.09,H[2]+.035),(H[0]-.07,H[1]-.09,H[2]+.035)],[(0,1,2,3)],M('gl',(.01,.01,.012)))
if __name__=='__main__':
    wet=sys.argv[1]=='wet';s=reset();uniform_sky(1,.3);n=16
    for i in range(n):person(i*.62+.31,'up' if rng.random()<.42 else 'sit',wet and rng.random()<.72)
    # 椅背
    st=simple('seat',(.10,.11,.12),.6)
    for i in range(n):outline('seat',[rrect(.44,.36,.05,5)],.02,.008,st,T(i*.62+.31,.22,.62,rx=math.pi/2),2)
    setup(2480,496,int(sys.argv[3]),n*.62,(n*.31,-8,.96),(n*.31,0,.96));C.scene.render.filepath=os.path.abspath(f'out/veg_crowd_{sys.argv[1]}{sys.argv[2]}.exr');bpy.ops.render.render(write_still=True)
