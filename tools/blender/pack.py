import os,shutil,glob,sys
from PIL import Image
o=os.environ.get('GAME_DIR',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','game')).rstrip('/')+'/'
for id in ['br08','gb20','br16','ad21']:
    for q in('hi','lo'):
        f=f'out/geo/cp_{id}_{q}.json'
        if os.path.exists(f):shutil.copy(f,o+'geo/')
    f=f'out/tex/{id}_whl.png'
    if os.path.exists(f):
        im=Image.open(f);im.save(o+f'tex/{id}_whl_hi.webp',quality=90,method=6);im.resize((768,1024),Image.LANCZOS).save(o+f'tex/{id}_whl_lo.webp',quality=88,method=6)
    im=Image.open(f'out/tex/{id}_glove_c.png').convert('RGB');im.save(o+f'tex/{id}_glove_c_hi.webp',quality=88,method=6);im.resize((512,512),Image.LANCZOS).save(o+f'tex/{id}_glove_c_lo.webp',quality=86,method=6)
im=Image.open('out/tex/glove_n.png').convert('RGB');im.save(o+'tex/glove_n_hi.webp',quality=88,method=6);im.resize((512,512),Image.LANCZOS).save(o+'tex/glove_n_lo.webp',quality=88,method=6)
for q in('hi','lo'):shutil.copy(f'out/tex/detail_{q}.webp',o+'tex/')
