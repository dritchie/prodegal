"""Study 06. Compare auxiliary losses at fixed head penalties and held-out splits."""
from six_results import *
train6=train122+tr6
held=sum(evals,[])+te6
bad=neg[0]+nr6
badtest=neg[1]+ne6
assert list(map(len,[train6,held,bad,badtest]))==[163,56,70,38]
assert not set(ids(train6+bad))&set(ids(held+badtest))
styles=np.zeros(len(keys),int)
styles[:len(style)]=style
for g in five.groups+list(first.values()):
    styles[[keys.index(k) for k in g['images']]]=g['style']
def st(rows):
    return np.array([np.bincount(styles[row],minlength=5).argmax() for row in indices(rows)])
def check(y,good,rejected):
    m=metrics(good,y)
    a=y[indices(good)].max(1)
    b=y[indices(rejected)].max(1)
    mask=st(good)[:,None]==st(rejected)
    correct=(a[:,None]>b)
    return [float(m[:,0].mean()),float(correct.mean()),float(correct[mask].mean()),int(m[:,2].sum()),int(m[:,3].sum())]
def train_head(x,reg,good,negative,method,weight):
    # Objective in score space, optimized by L-BFGS. Group membership fixes style strata.
    ix=ids(good+negative)
    h=x[ix]; n=len(good)
    edge=np.array(pairidx(good))
    left,right=np.argsort(ix)[np.searchsorted(np.sort(ix),edge)].T
    win=left[::5]
    same=st(good)[:,None]==st(negative)
    pos,negidx=np.where(same)
    aa=win[pos]
    bb=n*4+negidx*4
    if method=='all':
        aa=(pos[:,None,None]*4+np.arange(4)[None,:,None]+np.zeros((1,1,4),int)).ravel()
        bb=(bb[:,None,None]+np.arange(4)[None,None,:]+np.zeros((1,4,1),int)).ravel()
    if method=='winner':
        aa=np.repeat(aa,4)
        bb=(bb[:,None]+np.arange(4)).ravel()
    styleidx=np.r_[st(good),st(negative)]
    # The nuisance offsets parameterize acceptance thresholds only, never the ranking score.
    h=h-h.mean(0)
    count=len(left)
    def loss(w):
        y=h@w[:-5]
        delta=y[right]-y[left]
        val=np.logaddexp(0,delta).sum()+reg*.5*(w@w)
        grad=1/(1+np.exp(-delta))
        dy=np.bincount(right,grad,len(h))-np.bincount(left,grad,len(h))
        db=np.zeros(5)
        if method in ('all','winner'):
            t=y[bb]-y[aa]
            fac=weight*count/len(t)
            val+=fac*np.logaddexp(0,t).sum()
            a=fac/(1+np.exp(-t))
            dy+=np.bincount(bb,a,len(h))-np.bincount(aa,a,len(h))
        if method in ('binary','set'):
            # Balanced BCE. 'set' predicts whether at least one artwork clears a threshold.
            if method=='binary':
                rows=np.r_[win,np.arange(4*n,len(h))]
                idx=np.r_[styleidx[:n],np.repeat(styleidx[n:],4)]
                raw=y[rows]
            else:
                idx=styleidx
                mat=y.reshape(-1,4)
                raw=np.logaddexp.reduce(mat,axis=1)-np.log(4)
            sign=np.where(np.arange(len(raw))<n,-1.,1.)
            wt=weight*count*.5*np.where(sign<0,1/n,1/(len(raw)-n))
            z=sign*(raw+w[-5:][idx])
            val+=wt@np.logaddexp(0,z)
            a=sign*wt/(1+np.exp(-z))
            db=np.bincount(idx,a,minlength=5)
            if method=='binary':dy[rows]+=a
            else:dy+=(a[:,None]*np.exp(mat-raw[:,None])/4).ravel()
        return val,np.r_[h.T@dy,db]+reg*w
    w=np.zeros(h.shape[1]+5)
    val,g=loss(w)
    hist=[]
    for _ in range(400):
        if np.linalg.norm(g)<1e-5:break
        v=g.copy()
        alpha=[]
        for s,t,r in reversed(hist):
            alpha.append(r*(s@v));v-=alpha[-1]*t
        if hist:v*=hist[-1][0]@hist[-1][1]/(hist[-1][1]@hist[-1][1])
        for (s,t,r),a in zip(hist,reversed(alpha)):v+=s*(a-r*(t@v))
        step=1.
        while True:
            nxt=w-step*v
            score,ng=loss(nxt)
            if score<=val-1e-4*step*(v@g):break
            step*=.5
            assert step>1e-12
        s,t=nxt-w,ng-g
        if s@t>1e-15:hist=(hist+[(s,t,1/(s@t))])[-12:]
        w,val,g=nxt,score,ng
    assert np.linalg.norm(g)<.001
    return x@w[:-5],w
def run6():
    out=Path('models163')
    out.mkdir(exist_ok=True)
    (out/'.gitignore').write_text('*\n')
    results={};weights={};pred={}
    for name,x,reg in [('SigLIP',norm(np.load(d/'SigLIP2.npy')[:,0].astype(float)),1.),('TIPS',norm(np.load(d/'TIPS.npy')[:,2].astype(float)),.1)]:
        for method in ('BT','all','winner','binary','set'):
            for weight in ([0] if method=='BT' else [.1,.5]):
                key=f'{name}-{method}-{weight}'
                y,w=train_head(x,reg,train6,bad,method,weight)
                weights[key]=w;pred[key]=y
                if method=='BT':
                    a,b=np.array(pairidx(train6)).T
                    z=x[a]-x[b]
                    assert np.allclose(w[:-5],z.T@solve(z@z.T,reg),atol=.0002)
                results[key]=[check(y,held,badtest),check(y,te6,ne6)]
                print(key,np.round(results[key][0],3),np.round(results[key][1][:3],3),flush=True)
    np.savez(out/'weights.npz',**weights)
    np.savez(out/'predictions.npz',**pred)
    (out/'results.json').write_text(json.dumps(results))
if __name__=='__main__':run6()
