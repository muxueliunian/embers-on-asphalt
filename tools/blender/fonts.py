import re,base64,os
from fontTools.ttLib import TTFont
d=os.environ.get('INTER_DIR','../../node_modules/@pmndrs/assets/fonts').rstrip('/')+'/'
for n in ['inter_bold','inter_medium','inter_black']:
    s=open(d+n+'.woff.js').read();m=re.search(r'base64,([A-Za-z0-9+/=]+)',s);open(n+'.woff','wb').write(base64.b64decode(m[1]));f=TTFont(n+'.woff');f.flavor=None;f.save(n+'.ttf');print(n,len(f.getGlyphOrder()))
