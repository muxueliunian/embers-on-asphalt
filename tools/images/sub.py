import os,sys
GAME=os.environ.get('GAME_DIR',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','game'))+'/'
def sub(p,L):
    s=open(GAME+p).read()
    for a,b in L:
        if a not in s: print('MISS',p,a[:70]); continue
        s=s.replace(a,b)
    open(GAME+p,'w').write(s)
