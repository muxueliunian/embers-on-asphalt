import OpenEXR,numpy as np,sys
from PIL import Image
from scipy.ndimage import distance_transform_edt
def load(f):
    F=OpenEXR.File(f);ch={}
    for i in range(len(F.parts)):ch.update(F.channels(i))
    def rgb(k):
        n=[x for x in ch if k in x]
        if len(n)==1 and ch[n[0]].pixels.ndim==3:return ch[n[0]].pixels.astype(np.float32)
        return np.stack([ch[x].pixels.astype(np.float32) for s in 'RGBXYZA' for x in n if x.endswith('.'+s)],-1)
    C=rgb('Combined');return C[...,:3],C[...,3],rgb('Normal')[...,:3],rgb('Diffuse Color')[...,:3]
def srgb(x):return np.clip(x,0,1)**(1/2.2)
def fill(x,m):
    ix=distance_transform_edt(~m,return_distances=False,return_indices=True);return x[tuple(ix)]
