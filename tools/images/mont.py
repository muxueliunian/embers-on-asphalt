import sys
from PIL import Image
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);L=[Image.open(f).convert('RGB') for f in sys.argv[4:]];h=int(w*L[0].height/L[0].width);W=Image.new('RGB',(w*c,h*((len(L)+c-1)//c)))
for i,a in enumerate(L):W.paste(a.resize((w,h),Image.LANCZOS),((i%c)*w,(i//c)*h))
W.save(o,quality=90)
