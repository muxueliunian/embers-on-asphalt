import numpy as np,sys
from PIL import Image
W,H=int(sys.argv[1]),int(sys.argv[2]);R=[]
def aces(x): return np.clip(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0,1)
for i in sys.argv[3:]:
    a=np.fromfile(f'out/sky_{i}.f32',np.float32).reshape(H,W,4)[::-1,:,:3]; print(i,a.mean((0,1)),np.percentile(a,[1,50,99]),a.max(),np.isnan(a).sum())
    k=.45/np.median(a); 
    if 'night' in i: k=.06/np.median(a)
    R.append((aces(a*k)**(1/2.2)*255).astype(np.uint8))
Image.fromarray(np.vstack(R)).save('out/sky.jpg')
