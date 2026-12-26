from grammar_robust_report import stats,neighbor_pairs,out
from grammar_robust import f,y,ids,fam,sigmoid,D
import numpy as np,json
S=D.parent/'grammar_spatial'
folds=range(5)
def assemble(read):
    z=np.zeros(len(y))
    for j in folds:z[f==j]=read(j)
    return z
base=np.load(S/'layers.npz')['s'][2]
def ranks(s):
    r=np.zeros(len(y))
    for j in folds:
        a=s[f==j]
        r[f==j]=(a.argsort().argsort()+.5)/len(a)
    return r
br=ranks(base)
pairs=neighbor_pairs()
def measure(s,r,mask):
    m=stats(mask,s,r,br)
    m['local']=np.mean([s[i]>s[neighbors] for i,neighbors in pairs if mask[i]])
    return m
dev=f!=0
baseline=measure(base,br,dev)
options={}
def add(kind,name,s):
    options.setdefault(kind,{})[name]=(s,measure(s,ranks(s),dev))
for path in sorted(S.glob('combo_grid*.npz')):
    a=np.load(path)
    for reg,s in zip(a['regs'],a['s']):
        add('Pyramid',f'{path.stem[6:]} L2 {reg:g}',s)
assert len(options['Pyramid'])==32
routing={}
for i in range(12):
    files=[np.load(S/f'combo_moe{i}-{j}.npz') for j in folds]
    k,r,g=files[0]['config']
    route=np.mean([a['routing'] for a in files[1:]])
    label=f'{int(k)} experts, L2 {r:g}, gate {g:g}'
    routing[label]=float(route)
    if route>.05:
        add(f'{int(k)} experts',label,assemble(lambda j:files[j]['s'].mean(0)))
def eligible(m):return m['loss']<=baseline['loss']+.005 and m['ap']>=baseline['ap']-.01
selected={'Intermediate':base};settings={};cv={}
for kind,opts in options.items():
    cv[kind]={key:m for key,(s,m) in opts.items()}
    viable=[k for k,(s,m) in opts.items() if eligible(m)]
    best=max(viable or opts,key=lambda k:opts[k][1]['tail'])
    log=min(opts,key=lambda k:opts[k][1]['loss'])
    selected[kind]=opts[best][0]
    settings[kind]=[best,len(viable),log]
    print(kind,settings[kind])
    if log!=best:selected[kind+' · loss']=opts[log][0]
selected['Original linear']=np.load(S/'selected.npz')['Linear']
res={'routing':routing,'settings':settings,'cv':cv,'sets':{}}
for label,mask in [('Development',dev),('Holdout',~dev),('All',np.ones(len(y),bool))]:
    res['sets'][label]={}
    for name,s in selected.items():
        m=measure(s,ranks(s),mask)
        res['sets'][label][name]=m
        print(label,name,*(round(m[k],4) for k in ['tail','bottom','rescued','lost','top','ap','loss','low','sparse','rare','local']))
res['names']=list(selected)
res['keepers']=[{'id':int(ids[i]),'test':bool(f[i]==0),'r':[]} for i in np.where(y==1)[0]]
for s in selected.values():
    for row,t in zip(res['keepers'],ranks(s)[y==1]):row['r'].append(round(t,6))
for row,i in zip(res['keepers'],np.where(y==1)[0]):
    row['prob']=[round(float(sigmoid(s[i])),7) for s in selected.values()]
from grammar_spatial_audit import intervals
res['intervals']=intervals(selected,'Intermediate')
from grammar_spatial_audit import wt,truth
def boot_tail(s):
    order=s[~dev].argsort()
    pos=truth[order]==1
    w=wt[:,order]
    hit=w[:,pos]
    ranks=(w.cumsum(1)[:,pos]-.5*hit)/w.sum(1,keepdims=True)
    count=np.maximum(1,np.rint(.1*hit.sum(1)))
    take=np.clip(count[:,None]-hit.cumsum(1)+hit,0,hit)
    return (take*ranks).sum(1)/count
ref=boot_tail(base)
for name,s in selected.items():
    res['intervals'][name].append(np.percentile(boot_tail(s)-ref,[2.5,97.5]).tolist())
(out/'grammar-combo.json').write_text(json.dumps(res))
np.savez(S/'combined.npz',**selected)

