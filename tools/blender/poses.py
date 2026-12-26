from glove import *
import glove as GL, wheel2
def grips(era):
    """握把、拇指台、上臂的中心线与半径，给手指做推出"""
    if era==2008:
        gx=[(.108,.052),(.122,.053),(.1340,.047),(.1400,.034),(.1420,.016),(.1420,-.002),(.1395,-.020),(.133,-.036),(.121,-.047),(.106,-.052)];return [smooth_loop([(x,y,-.004,.0155,.0170) for x,y in gx],8,False)]
    L=wheel2.S[era];return [smooth_loop(L[k],10,False) for k in('grip','arm','pod') if L[k]]
def pusher(era):
    G=grips(era);T_=[np.gradient(P[:,:3],axis=0) for P in G];T_=[t/np.linalg.norm(t,axis=1,keepdims=True) for t in T_]
    def f(V,k=1.02):
        V=np.array(V,float)
        for P,t in zip(G,T_):
            i=np.argmin(((V[:,None]-P[None,:,:3])**2).sum(-1),1);d=V-P[i,:3];tt=t[i];al=(d*tt).sum(1);d=d-tt*al[:,None];n=np.cross([0,0,1.],tt);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9;b=np.cross(tt,n);u=(d*n).sum(1)/P[i,3];v=(d*b).sum(1)/P[i,4];r=np.sqrt(u*u+v*v);m=(r<k)&(abs(al)<.006);q=np.where(m,k/np.maximum(r,.15),1.);V=V+d*(q-1)[:,None]
        return V
    return f
FL0=[(34,58,30),(52,66,40),(58,68,40),(60,66,38)]
FL1=[(50,72,40),(62,74,44),(58,68,40),(60,66,38)]   # 食指中指向后扣，拉拨片
TH0=THUMB
TH1={'thumb-metacarpal':(-2,40,8),'thumb-phalanx-proximal':(2,34,10),'thumb-phalanx-distal':(-4,16,8)} # 拇指内收，按键
def placement(s,era):
    B=np.eye(4);B[:3,:3]=np.array([[1,0,0],[0,0,-1],[0,1,0]]);tilt=np.array(T(0,0,0,rx=math.radians(38),ry=0,rz=math.radians(-s*8)));yaw=np.array(T(ry=math.radians(s*14)));piv=np.eye(4);piv[:3,3]=-np.array([.012*s,-.030,.010]);at=np.eye(4);at[:3,3]=np.array([s*(.1535 if era!=2008 else .1520),.005 if era!=2008 else .004,.004]);return at@yaw@tilt@B@piv
def right(era,gm,flex=FL0,thumb=TH0,sub=3,name=None):
    return glove('right',gm,None,placement(1,era),flex,thumb,sub=sub,push=pusher(era),name=name)
def add(era,main,accent,suit,g=None,sub=3):
    """右手 + 护腕 + 袖子，左手是镜像"""
    gm=glove_mat('glove',main,accent,g=g);cm=fabric('suit',suit);cf=simple('cuff',tuple(x*.5 for x in main),.9,bump=(300,.4,.001),sheen=.2)
    o,jt,M=right(era,gm,sub=sub);wr=(M@np.r_[jt['wrist'],1])[:3];d=(M[:3,:3]@np.array([0,1,0]));d/=np.linalg.norm(d)
    cu=sleeve('cuff_right',wr-d*.012,wr+d*.044,.0338,.0352,cf,3,n=40,wr=.35);el=wr+d*.05+np.array([.05,-.14,.17]);sl=cloth_sleeve('sleeve_right',wr+d*.030,el,.0405,.058,cm,6)
    for q in(o,cu,sl):
        me=q.data.copy();me.transform(Matrix.Diagonal((-1,1,1,1)));me.flip_normals();k=D.objects.new(q.name.replace('right','left'),me);C.scene.collection.objects.link(k)
    return [(1,wr,d)]
