# 转动姿态：袖子越靠肘部转得越少，与 cockpit.js 顶点着色器一致
from scene import *
AR=.86
def rot(V,w,a):
    C_=np.array(SW[:3]);k=np.array([0,-math.sin(SW[3]),math.cos(SW[3])]);p=V-C_;t=(a*w)[:,None];c,s=np.cos(t),np.sin(t);return C_+p*c+np.cross(k,p)*s+k*(p@k)[:,None]*(1-c)
_R=np.array(T(*SW[:3],rx=SW[3]))
def sleeve_w(V,rng=None):
    """V: 游戏坐标，单只袖子的顶点"""
    z=((V-_R[:3,3])@_R[:3,:3])[:,2];lo,hi=(z.min(),z.max()) if rng is None else rng;return 1-np.clip(((z-lo)/(hi-lo)-.05)/.95,0,1)*.92
