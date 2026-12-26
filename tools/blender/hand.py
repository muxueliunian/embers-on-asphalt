import json,struct,numpy as np,os
def load(side):
    b=open(os.path.join(os.environ.get('HAND_DIR',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','node_modules','@webxr-input-profiles','assets','dist','profiles','generic-hand')),f'{side}.glb'),'rb').read()
    l=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+l]); bn=b[20+l+8:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0)
        t={5126:'f4',5123:'u2',5121:'u1',5125:'u4'}[a['componentType']];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];sz=np.dtype(t).itemsize*n;st=v.get('byteStride',sz)
        if st==sz: return np.frombuffer(bn,t,a['count']*n,o).reshape(-1,n)
        return np.stack([np.frombuffer(bn,t,n,o+k*st) for k in range(a['count'])])
    m=[n for n in j['nodes'] if 'mesh' in n][0]; pr=j['meshes'][m['mesh']]['primitives'][0]; A=pr['attributes']; sk=j['skins'][m['skin']]
    J=sk['joints'];par={}
    for i,n in enumerate(j['nodes']):
        for c in n.get('children',[]): par[c]=i
    return dict(V=acc(A['POSITION']).astype(float),N=acc(A['NORMAL']),UV=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else None,J=acc(A['JOINTS_0']),W=acc(A['WEIGHTS_0']).astype(float),F=acc(pr['indices']).reshape(-1,3),names=[j['nodes'][q]['name'] for q in J],par=[J.index(par[q]) if par.get(q) in J else -1 for q in J],IB=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float))
if __name__=='__main__':
    for s in('left','right'):
        h=load(s);print(s,h['V'].shape,h['F'].shape,h['V'].min(0),h['V'].max(0))
        for i,n in enumerate(h['names']):
            B=np.linalg.inv(h['IB'][i]);print(i,n,h['par'][i],B[:3,3].round(4),'X',B[:3,0].round(2),'Z',B[:3,2].round(2))
