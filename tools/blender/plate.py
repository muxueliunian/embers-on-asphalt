# 渲染座舱贴片：python plate.py level part(tub|wheel) scale spp
from posew import *
import sys,OpenEXR,json
from PIL import Image
from mathutils.bvhtree import BVHTree
id,part,scale,spp=sys.argv[1],sys.argv[2],float(sys.argv[3]),int(sys.argv[4])
s,c,info=assemble(id);env_for(c);arm={'armp':AR,'armn':-AR}.get(part)
if part=='geo':pass
# AOV：粗糙度、清漆
vl=s.view_layers[0];vl.use_pass_normal=True;vl.use_pass_diffuse_color=True;a=vl.aovs.add();a.name='rough';a.type='VALUE'
for m in D.materials:
    t=m.node_tree
    if not t or 'Principled BSDF' not in t.nodes:continue
    b=t.nodes['Principled BSDF'];q=t.nodes.new('ShaderNodeOutputAOV');q.aov_name='rough';cw=b.inputs['Coat Weight'].default_value;inp=b.inputs['Coat Roughness'] if cw>.5 else b.inputs['Roughness']
    if inp.links:t.links.new(inp.links[0].from_socket,q.inputs['Value'])
    else:q.inputs['Value'].default_value=inp.default_value
for o in D.objects:
    if o.type!='MESH' or o.get('dummy'):continue
    w=bool(o.get('wheel') or o.get('hand'));vis=w if part!='tub' else not w;o.visible_camera=vis
    if arm and w:
        me=o.data
        if me.users>1:me=o.data=me.copy()
        co=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);M=np.array(o.matrix_world);P=(co.reshape(-1,3)@M[:3,:3].T+M[:3,3])@G2B;q=sleeve_w(P) if o.name.startswith('sleeve') else np.ones(len(P));P=rot(P,q,arm)
        if o.name.startswith(('sleeve','glove','cuff')):o.matrix_world=Matrix.Identity(4);me.vertices.foreach_set('co',(P@G2B.T).astype(np.float32).ravel());me.update()
        else: # 刚体部分整体转，材质坐标不变
            I=np.eye(4);g=np.array([rot(np.array([p]),np.ones(1),arm)[0] for p in([0,0,0],[1,0,0],[0,1,0],[0,0,1])]);I[:3,:3]=(g[1:]-g[0]).T;I[:3,3]=g[0];B=np.eye(4);B[:3,:3]=G2B;o.matrix_world=Matrix((B@I@B.T).tolist())@o.matrix_world
if part=='tub':
    cam=cam_eye(g2b(EYE),g2b([0,EYE[1],-1]),fov=60);d=cam.data;d.type='PANO';d.panorama_type='EQUIRECTANGULAR';d.longitude_min,d.longitude_max=math.radians(-80),math.radians(80);d.latitude_min,d.latitude_max=math.radians(-50),math.radians(36);W,H=int(5120*scale),int(2752*scale)
else:
    ctr=np.array(SW[:3]);cam=cam_eye(g2b(EYE),g2b(ctr),up=g2b(np.array(T(rx=SW[3]))[:3,1]),fov=62);W,H=int(2560*scale),int(2048*scale)
if arm:
    r=json.load(open(f'out/geo_{id}.json'))['wheel']['arm']['rc'][0 if arm>0 else 1];s.render.use_border=True;s.render.use_crop_to_border=False;s.render.border_min_x,s.render.border_max_x,s.render.border_min_y,s.render.border_max_y=r[0],r[0]+r[2],1-r[1]-r[3],1-r[1]
s.render.resolution_x,s.render.resolution_y=W,H;s.cycles.samples=spp;s.render.film_transparent=True;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.04
s.render.image_settings.media_type='MULTI_LAYER_IMAGE' if hasattr(s.render.image_settings,'media_type') else None
s.render.image_settings.file_format='OPEN_EXR_MULTILAYER';s.render.image_settings.color_depth='16';f=os.path.abspath(f'out/pl_{id}_{part}.exr');s.render.filepath=f;s.view_settings.exposure=0;bpy.ops.render.render(write_still=True)
json.dump(info,open(f'out/info_{id}.json','w'))
