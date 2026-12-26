"""Compare on a common held-out sample. Repeated IDs within a topology resample together."""
from grammar_fit import *
from grammar_history import legacy
from keeper_losses import sigmoid,evaluate,correct
from keeper_e10_train import out,save

def evaluate_models(fresh=True):
    plan=json.loads((D/('fresh-plan.json' if fresh else 'plan.json')).read_text())
    data=np.load(D/'split.npz')
    mask=data['fold']==0
    y=data['y'][mask]
    train=np.load(D/'x.npy',mmap_mode='r')[~mask]
    old=np.load(legacy/'direct1750-3620/holdout.npz')
    scores={};reports={}
    chosen=D/'selected';chosen.mkdir(exist_ok=True)
    def add(name,source,s,cv=None,config=None,check=None,full=None,development=None):
        assert s.shape==y.shape and np.isfinite(s).all()
        scores[name]=s
        reports[name]=dict(source=source,test=evaluate(y,s),cv=cv,config=config,
            development=evaluate(data['y'][~mask],development) if development is not None else None,
            original=evaluate(old['y'],check) if check is not None else None,
            full=evaluate(data['y'],full) if full is not None else None)
    for key,p in plan.items():
        src,head=key.split('-')
        idx=p['idx']
        x=old['x'];dev=train
        if head[0]=='w':
            w=int(head[1:])
            model=np.load(D/f'{key}-0.npz')
            if src=='TIPS':x=x[:,:768]*np.sqrt(2);dev=train[:,:768]*np.sqrt(2)
            if src=='SigLIP2':x=x[:,768:]*np.sqrt(2);dev=train[:,768:]*np.sqrt(2)
            store(chosen/(key+'.npz'),weight=model['w'][idx],bias=model['b'][idx],positive_weight=w,reg=p['reg'])
            back=correct(x@model['w'][idx]+model['b'][idx],w)
            name='Linear' if w==1 else f'Linear ×{w}' if w else 'Focal'
            if src in ('SigLIP2','TIPS'):name+=' · '+src
            add(('Combined' if src=='Combined' else 'Grammar')+' · '+name,src,model['scores'][idx],p['cv'][idx],f"L2 {p['reg']}",back,development=correct(dev@model['w'][idx]+model['b'][idx],w))
        else:
            model=np.load(D/f'{src}-m{idx}-0.npz')
            store(chosen/(key+'.npz'),**{k:model[k] for k in ['w','a','center','basis']})
            back=moe.predict(x,model)[0]
            k,r,g=p['config']
            add(f'{src} · MoE {k}',src,model['scores'],p['cv'][idx][0],f'Expert {r:g}, gate {g:g}',back,development=moe.predict(dev,model)[0])
    for name,l,m in ([] if fresh else archived()):
        a=np.load(D/('old-'+name+'.npz'))
        with np.load(l) as q,np.load(m) as z:
            for key,b in [('linear',old['x']@q['weight']+q['bias']),('moe',moe.predict(old['x'],z)[0])]:
                add(name+' · '+('Linear' if key=='linear' else 'MoE'),'Historical',a[key][mask],check=b,full=a[key])
                if name in ('R0','direct1750-3620'):
                    # A constant offset preserves the ordering. Fit on development data only.
                    lo,hi=-30.,30.
                    for _ in range(60):
                        mid=(lo+hi)*.5
                        if sigmoid(a[key][~mask]+mid).mean()<data['y'][~mask].mean():lo=mid
                        else:hi=mid
                    add(name+' · '+('Linear' if key=='linear' else 'MoE')+' + offset','Offset',a[key][mask]+mid,config=f'Intercept {mid:+.3f}',check=b+mid)
    paired(y,data['fam'][mask],scores,reports)
    prior=data['y'][~mask].mean()
    result=dict(models=reports,prior=float(prior),null=float(-np.mean(y*np.log(prior)+(1-y)*np.log(1-prior))),
        ids=data['ids'][mask].tolist(),truth=y.astype(int).tolist(),
        probabilities={name:sigmoid(s).round(7).tolist() for name,s in scores.items()})
    save(out.parent/'grammar-benchmark.json',result)
    for name,r in reports.items():
        a=r['test']
        print(name,*[round(a[k],4) for k in ['loss','ap','auc','top','top5','expected']],flush=True)

def paired(y,family,scores,reports):
    # Identical bootstrap samples across all methods, grouped by graph structure.
    _,idx=np.unique(family,return_inverse=True)
    groups=idx.max()+1
    rng=np.random.default_rng(390781)
    names=list(scores)
    base=names.index('Grammar · Linear')
    ll=np.array([np.logaddexp(0,s)-y*s for s in scores.values()])
    draws=np.zeros((2000,len(names),3))
    order=[(-s).argsort(kind='stable') for s in scores.values()]
    for start in range(0,len(draws),100):
        b=draws[start:start+100]
        weights=rng.multinomial(groups,np.full(groups,1/groups),size=len(b))[:,idx].astype(float)
        n=weights.sum(1)
        b[:,:,0]=weights@ll.T/n[:,None]
        for j,ix in enumerate(order):
            hit=y[ix].astype(bool)
            w=weights[:,ix]
            ends=w.cumsum(1)
            pos=w[:,hit]
            cum=pos.cumsum(1)
            b[:,j,1]=(pos*cum/np.maximum(ends[:,hit],1)).sum(1)/cum[:,-1]
            b[:,j,2]=np.minimum(pos,np.maximum(0,np.round(n[:,None]/10)-ends[:,hit]+pos)).sum(1)
    for j,name in enumerate(names):
        reports[name]['ci']=np.percentile(draws[:,j],[2.5,97.5],axis=0).T.tolist()
        reports[name]['delta']=np.percentile(draws[:,j]-draws[:,base],[2.5,97.5],axis=0).T.tolist()
if __name__=='__main__':evaluate_models('--include-history' not in sys.argv)
