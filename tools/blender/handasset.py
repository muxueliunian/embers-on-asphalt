# 手套贴图：高模 -> 低模 UV 图集。python handasset.py br08,gb20,br16,ad21 size
from poses import *
import glove as GL,scene as SC,sys,json
from PIL import Image
ids=sys.argv[1].split(',');SZ=int(sys.argv[2]);s=reset();era=2021
def uvmesh(sub):
    """低模：每个年代握姿不同但拓扑与 UV 相同，UV 只展一次"""
    GL.DSP=.0;o,_,_=right(era,None,sub=sub,name='low');return o
lo=uvmesh(1);C.view_layer.objects.active=lo;bpy.ops.object.select_all(action='DESELECT');lo.select_set(True)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(72),island_margin=.012,area_weight=.6);bpy.ops.object.mode_set(mode='OBJECT')
me=lo.data;me.calc_loop_triangles();uv=np.empty(len(me.loops)*2,np.float32);me.uv_layers.active.data.foreach_get('uv',uv);lv=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',lv);lt=np.empty(len(me.loop_triangles)*3,np.int32);me.loop_triangles.foreach_get('loops',lt)
np.savez('out/hand_uv.npz',uv=uv.reshape(-1,2),lv=lv,lt=lt.reshape(-1,3));print('low verts',len(me.vertices),'tris',len(lt)//3)
GL.DSP=1.;hi=None
def bake(id,normal):
    global hi
    c=SC.CFG[id]['glove'];gm=glove_mat('glove_'+id,c[0],c[1],g=c[3])
    if hi is None:hi,_,_=right(era,gm,sub=3,name='high')
    else:hi.data.materials.clear();hi.data.materials.append(gm)
    m=D.materials.new('bk');m.use_nodes=True;nt=m.node_tree;im=D.images.new('b'+id,SZ,SZ,float_buffer=True,is_data=True);n=nt.nodes.new('ShaderNodeTexImage');n.image=im;nt.nodes.active=n;lo.data.materials.clear();lo.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT');hi.select_set(True);lo.select_set(True);C.view_layer.objects.active=lo;s.cycles.samples=8;s.cycles.use_denoising=False;r={}
    def go(ty,**k):
        bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=.004,max_ray_distance=.010,margin=10,**k);a=np.empty(SZ*SZ*4,np.float32);im.pixels.foreach_get(a);return a.reshape(SZ,SZ,4)[::-1,:,:3].copy()
    alb=go('DIFFUSE',pass_filter={'COLOR'});Image.fromarray((np.clip(alb,0,1)**(1/2.2)*255+.5).astype(np.uint8)).save(f'out/tex/{id}_glove_c.png')
    if normal:
        nr=go('NORMAL',normal_space='TANGENT');rg=go('ROUGHNESS');Image.fromarray((np.clip(np.stack([nr[...,0],nr[...,1],rg[...,0]],-1),0,1)*255+.5).astype(np.uint8)).save('out/tex/glove_n.png')
for i,id in enumerate(ids):bake(id,i==0);print('baked',id)
