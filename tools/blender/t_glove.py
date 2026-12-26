from glove import *
import wheel,sys
s=reset();wheel.build(int(sys.argv[1]))
import poses
poses.add(int(sys.argv[1]),(.46,.46,.455),(.022,.028,.040),(.018,.030,.055))
root=T(0,.655,-.485,rx=-.30);M=M_G2B@root
for o in list(D.objects):
    if not o.get('w'):o.matrix_world=M@o.matrix_world
up=np.load('out/skyeq_rain08.npy');m=up.mean(1,keepdims=True).repeat(1024,1);env=np.concatenate([m[::-1],np.ones_like(m)*.12]);world_eq(env,1.3)
v=sys.argv[2] if len(sys.argv)>2 else 'eye'
if v=='eye':cam_eye(g2b([0,.80,.02]),g2b([0,.645,-.485]),fov=33)
elif v=='side':cam_eye(g2b([.62,.9,-.05]),g2b([.13,.655,-.485]),fov=24)
elif v=='back':cam_eye(g2b([.3,.75,-1.1]),g2b([.13,.655,-.485]),fov=24)
elif v=='zoom':cam_eye(g2b([0,.80,.02]),g2b([.14,.65,-.46]),fov=16)
render(f'out/g_{v}.jpg',900,620,int(sys.argv[3]) if len(sys.argv)>3 else 8,exp=.4)
