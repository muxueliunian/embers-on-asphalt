# 由高模 cp_{id}_hi.json 生成手机档 cp_{id}_lo.json：小零件和平板原样保留，只简化面数多的连通块。python lo.py id... [ratio]
import sys,json,base64,os,numpy as np,fast_simplification as FS
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
R0=float(sys.argv[-1]) if '.' in sys.argv[-1] else .36
RT={'hand':.72,'padL':1.,'padR':1.}
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);enc=lambda a:base64.b64encode(a.tobytes()).decode()
def one(r,ratio):
    n=r['n'];lo,hi=np.array(r['lo']),np.array(r['hi']);P=lo+(hi-lo)*dec(r['p'],np.uint16).reshape(n,3)/65535;nm=dec(r['nm'],np.int8).reshape(n,4);N=nm[:,:3]/127.;mt=dec(r['mt'],np.uint8).reshape(n,4);F=dec(r['i'],np.uint32 if r['w32'] else np.uint16).astype(np.int64).reshape(-1,3);uv=dec(r['uv'],np.uint16).reshape(n,2) if 'uv' in r else None;D=dec(r['d'],np.int8).reshape(n,6) if 'd' in r else None
    k=np.round((P-lo)*15000).astype(np.int64);_,wi,wv=np.unique(k,axis=0,return_index=True,return_inverse=True);wv=wv.ravel();wp=P[wi];wf=wv[F];ok=(wf[:,0]!=wf[:,1])&(wf[:,1]!=wf[:,2])&(wf[:,0]!=wf[:,2]);wf=wf[ok];wm=mt[F[ok][:,0],0]
    m=len(wp);_,lb=connected_components(coo_matrix((np.ones(len(wf)*3),(wf.ravel(),wf[:,[1,2,0]].ravel())),shape=(m,m)),directed=False);fl=lb[wf[:,0]];ct=np.bincount(fl,minlength=lb.max()+1);big=ct[fl]>220;V=[wp.astype(np.float32)];Q=[wf[~big]];o=m
    for L in np.unique(fl[big]):
        q=wf[fl==L];u,iv=np.unique(q,return_inverse=True);a,b=FS.simplify(wp[u].astype(np.float32),iv.reshape(-1,3).astype(np.int32),target_reduction=1-max(ratio,min(1.,180/len(q)),.62 if len(q)<700 else 0),agg=2);a=np.asarray(a,np.float32);b=np.asarray(b).reshape(-1,3);ar_=lambda v,f:.5*np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1).sum()
        a0=ar_(wp,q);bb=np.abs(np.concatenate([a.min(0)-wp[u].min(0),a.max(0)-wp[u].max(0)])).max() if len(b) else 9
        if len(b)<8 or ar_(a,b)<.90*a0 or bb>.004: # 简化后缺了面积或缩了边界：退到较轻的简化，再不行就保留原样
            a,b=FS.simplify(wp[u].astype(np.float32),iv.reshape(-1,3).astype(np.int32),target_reduction=.35,agg=1);a=np.asarray(a,np.float32);b=np.asarray(b).reshape(-1,3)
            if len(b)<8 or ar_(a,b)<.95*a0:a,b=wp[u].astype(np.float32),iv.reshape(-1,3)
        V.append(a);Q.append(b+o);o+=len(a)
    nv=np.concatenate(V);nf=np.concatenate(Q).astype(np.int64)
    fn=np.cross(nv[nf[:,1]]-nv[nf[:,0]],nv[nf[:,2]]-nv[nf[:,0]]);ar=np.linalg.norm(fn,axis=1);nf=nf[ar>1e-12];fn=(fn/np.maximum(ar,1e-12)[:,None])[ar>1e-12]
    tr=cKDTree(P);fc=cKDTree(P[F].mean(1));_,fi=fc.query(nv[nf].mean(1));fm=mt[F[fi,0],0];cp=nv[nf].reshape(-1,3);cn=np.repeat(fn,3,0);cm=np.repeat(fm,3);ds,ii=tr.query(cp,k=min(14,n));sc=ds*60-(N[ii]*cn[:,None]).sum(-1)+(mt[ii,0]!=cm[:,None])*3.;pk=ii[np.arange(len(cp)),sc.argmin(1)]
    al=(N[pk]*cn).sum(1)>.35;NN=np.where(al[:,None],N[pk],cn);key=np.c_[nf.ravel(),np.round(NN*24),cm,pk if uv is not None else pk*0].astype(np.int64);_,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();G=inv.reshape(-1,3)
    G=G[np.argsort(G.min(1),kind='stable')];_,fst=np.unique(G.ravel(),return_index=True);od=G.ravel()[np.sort(fst)];rm=np.empty(len(ix),np.int64);rm[od]=np.arange(len(od));G=rm[G];s=ix[od];p=cp[s];pp=pk[s];M=mt[pp].copy();M[:,0]=cm[s];l2,h2=p.min(0),p.max(0);b4=np.c_[np.round(NN[s]*127),nm[pp,3]].astype(np.int8)
    o=dict(n=len(p),t=len(G),lo=l2.tolist(),hi=h2.tolist(),p=enc(np.round((p-l2)/(h2-l2+1e-9)*65535).astype(np.uint16)),nm=enc(b4),mt=enc(M),i=enc(G.astype(np.uint16 if len(p)<65536 else np.uint32)),w32=int(len(p)>=65536))
    if uv is not None:o.update(uv=enc(uv[pp].astype(np.uint16)),dk=r['dk'],d=enc(D[pp].astype(np.int8)))
    return o
for id in [a for a in sys.argv[1:] if '.' not in a]:
    j=json.load(open(f'out/geo/cp_{id}_hi.json'));j['g']={g:one(r,RT.get(g,R0)) for g,r in j['g'].items()};f=f'out/geo/cp_{id}_lo.json';json.dump(j,open(f,'w'));print(id,{g:r['t'] for g,r in j['g'].items()},sum(r['t'] for r in j['g'].values()),os.path.getsize(f)//1024,'KB')
