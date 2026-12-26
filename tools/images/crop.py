import sys
from PIL import Image
f,x,y,w,h,s,o=sys.argv[1:8]
im=Image.open(f).crop((int(x),int(y),int(x)+int(w),int(y)+int(h)));im=im.resize((int(int(w)*float(s)),int(int(h)*float(s))),Image.LANCZOS);im.save(o,quality=90)
