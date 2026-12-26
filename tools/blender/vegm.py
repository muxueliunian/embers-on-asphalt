from vegfin import *
W=Image.new('RGB',(2048,1100),(140,160,180))
def put(f,x,y,w):
    C,A,N,D=load(f);h=int(C.shape[0]*w/C.shape[1]);im=Image.fromarray((np.dstack([srgb(C/np.maximum(A,1e-3)[...,None]*1.6),A])*255).clip(0,255).astype('uint8')).resize((w,h));W.paste(im,(x,y),im)
put('out/veg_oak_3.exr',0,0,420);put('out/veg_euc_5.exr',420,0,420);put('out/veg_palm_2.exr',840,0,420);put('out/veg_ground_1.exr',1280,0,560);put('out/veg_tufts_1.exr',0,580,2048)
W.save('out/m.jpg')
