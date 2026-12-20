from reg500 import ha,hb,hdirect,hy,held as held_mask
from binary500 import *
def measures(s,q):
    y=t[q];u=s[q]
    dif=u[y==1,None]-u[y==0]
    order=np.argsort(-u)
    precision=(np.cumsum(y[order])/np.arange(1,len(y)+1))[y[order]==1]
    return np.array([((dif>0)+.5*(dif==0)).mean(),precision.mean(),(np.logaddexp(0,u)-y*u).mean(),y[order[:round(.1*len(y))]].mean()])
folds=[np.load(d/f'cv{j}.npz') for j in range(len(splits))]
out=np.stack([f['out'] for f in folds])
# Use predictions from every repeat to fit final calibration, without counting labels five times.
full=raw(np.unique(F),True)
final,params=predict(np.mean([f['inner'] for f in folds],0),full,new)
np.savez(d/'classifier.npz',**params,heads=np.load(d/'heads.npy'),center=X[new].mean(0),labels=labels)
labels=labels[:-1]+['earlyMixed','rankMixed','rankFresh']
def blends(o):
    return np.concatenate([o[...,:-1],np.stack([(o[...,i]+o[...,j])*.5 for i,j in [(0,4),(1,4),(1,2)]],-1)],-1)
out=blends(out);final=blends(final)
held=(source==12)&(family<0)&~anchor
assert held.sum()==55 and not set(keys[held])&set(keys[eligible])
strata=dict(new=new,random=new&(role=='random'),challenger=new&(role=='keeper'),disagreement=new&(role=='disagreement'),latest=new&(source==14))
strict=Y==1
hard=((anchor[A]|anchor[B])&strict)
# Within-set comparisons between explicit keep and pass answers on first-time images.
mask=new[A]&new[B]&(t[A]!=t[B])
results=[]
print('held',held.sum(),t[held].sum(),'within',mask.sum(),'anchor',hard.sum())
for j,label in enumerate(labels):
    u=out[:,:,j]
    diff=u[:,A]-u[:,B]
    stats={k:np.mean([measures(v,m) for v in u],axis=0).tolist() for k,m in strata.items()}
    stats.update(held=measures(final[:,j],held).tolist(),within=float(((diff[:,mask]*(t[A]-t[B])[mask])>0).mean()),rank=float((diff[:,strict]>0).mean()),hard=float((diff[:,hard]>0).mean()))
    print(label,np.round(stats['new'],3),np.round([stats[k][0] for k in ['random','challenger','disagreement','latest','held']],3),np.round([stats[k] for k in ['within','rank','hard']],3))
    results.append(stats)
print('params',params['best'],params['stack'],params['coef'])
# Always compare scores for the same fitted model. Aggregate ties as half.
indices=np.flatnonzero(new)
ys,ns=np.flatnonzero(new&(t==1)),np.flatnonzero(new&(t==0))
fam,inv=np.unique(family[new],return_inverse=True)
boot=np.random.default_rng(500).multinomial(len(fam),np.ones(len(fam))/len(fam),size=3000)
acc=np.zeros((len(labels),len(fam),len(fam)))
den=np.zeros_like(acc[0])
for rep,fold in enumerate(splits):
    ff=np.full(N,-1)
    for i in range(5):ff[np.isin(family,F[fold==i])]=i
    ii,jj=np.where(ff[ys,None]==ff[ns])
    ij=np.searchsorted(fam,family[ys[ii]]),np.searchsorted(fam,family[ns[jj]])
    np.add.at(den,ij,1)
    for j in range(len(labels)):
        delta=out[rep,ys[ii],j]-out[rep,ns[jj],j]
        np.add.at(acc[j],ij,(delta>0)+.5*(delta==0))
def resample(a):return ((boot@a)*boot).sum(1)
counts=resample(den)
for j,name in enumerate(labels):
    r=results[j]
    r['auc']=float(acc[j].sum()/den.sum())
    r['ci']=np.quantile(resample(acc[j]-acc[0])/counts,[.025,.975]).tolist()
    r['vsrank']=np.quantile(resample(acc[j]-acc[1])/counts,[.025,.975]).tolist()
    print(name,round(r['auc'],3),np.round(r['ci'],3),np.round(r['vsrank'],3))
audit=read(web.parent/'dual500/trends/data.json')['rows']
feats={}
for b in range(3):
    z=np.load(base/'dual500'/f'500-{b}.npz')
    feats.update({f'500-{b}-{i}':v for i,v in zip(z['valid'],z['tips'])})
draws=np.stack([feats[r['name']] for r in audit])
mat=((draws-X[new].mean(0))@np.load(d/'heads.npy').T-params['mu'])/params['sd']
mat=mat[:,params['best']]
pred=mat*params['coef'][:,0]+params['coef'][:,1]
scores=blends(np.c_[pred,pred[:,[0,2]].mean(1),mat[:,[0,2]]@params['stack'][:2]+params['stack'][2],np.zeros(len(mat))])
for j,r in enumerate(results):
    ids=scores[:,j].argsort()[::-1][:40]
    r['top']=[audit[i]['name'] for i in ids]
    r['area']=float(np.median([audit[i]['active'] for i in ids]))
    print(labels[j],round(r['area'],3),len(set(r['top'])&set(results[0]['top'])))
(web/'data.json').write_text(json.dumps(dict(labels=labels,results=results),allow_nan=False))
# Collapse each fitted predictor to a portable linear logit on combined features.
heads=np.load(d/'heads.npy')
basis=(heads/params['sd'][:,None])[params['best']]
offset=-(basis@X[new].mean(0))-(params['mu']/params['sd'])[params['best']]
def pack(mat,add):
    out=mat*params['coef'][:,0]+add*params['coef'][:,1]
    return blends(np.c_[out,out[:,[0,2]].mean(1),mat[:,[0,2]]@params['stack'][:2]+add*params['stack'][2],np.zeros(len(mat))])
weights=pack(basis.T,0)
bias=pack(offset[None,:],1)[0]
np.testing.assert_allclose(X@weights+bias,final,atol=1e-7)
np.testing.assert_allclose(draws@weights+bias,scores,atol=1e-7)
np.savez(d/'frozen.npz',labels=labels,weights=weights,bias=bias)
for j in [0,1,2,4,9]:
    print(labels[j], 'reserved direct', ((final[ha,j]>final[hb,j])&hdirect&(hy[held_mask]==1)).sum())
