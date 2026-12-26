from grammar_robust_report import stats,neighbor_pairs,out
from grammar_robust import f,y,ids,fam,sigmoid,D
import numpy as np,json
S=D.parent/'grammar_spatial'
folds=range(5)
def assemble(read):
    z=np.zeros(len(y))
    for j in folds:z[f==j]=read(j)
    return z
base=assemble(lambda j:np.load(D/f'Grammar-w1-{j}.npz')['scores'][2])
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
for tag in ['layer4','layer8','layer10','layer11','plus4','plus8','plus10','plus11','layers','grid1_0.25','grid2_0.25','grid1_1.0','grid2_1.0']:
    a=np.load(S/(tag+'.npz'))
    for reg,s in zip(a['regs'],a['s']):
        add('Pyramid' if tag.startswith('grid') else 'Intermediate',f'{tag} L2 {reg:g}',s)
seeds=(132,265,398)
check=assemble(lambda j:np.load(S/f'skip-{j}.npz')['s'])
np.testing.assert_allclose(check,base,atol=.00002)
for kind in ['attention','adapter']:
    for w in (16,32):
        pred=np.zeros((3,12,len(f)))
        for k,seed in enumerate(seeds):
            for j in folds:
                pred[k][:,f==j]=np.load(S/f'{kind}_{w}_{seed}-{j}.npz')['s']
        for e in range(12):
            add(kind.title(),f'{w} hidden, epoch {e+1}',pred[:,e].mean(0))
def eligible(m):return m['loss']<=baseline['loss']+.005 and m['ap']>=baseline['ap']-.01
selected={'Linear':base};settings={};cv={}
for kind,opts in options.items():
    cv[kind]={key:m for key,(s,m) in opts.items()}
    viable=[k for k,(s,m) in opts.items() if eligible(m)]
    best=max(viable or opts,key=lambda k:opts[k][1]['tail'])
    log=min(opts,key=lambda k:opts[k][1]['loss'])
    selected[kind]=opts[best][0]
    settings[kind]=[best,len(viable),log]
    print(kind,settings[kind])
    if log!=best:selected[kind+' · loss']=opts[log][0]
res={'settings':settings,'cv':cv,'sets':{}}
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
res['intervals']=intervals(selected)
(out/'grammar-spatial.json').write_text(json.dumps(res))
np.savez(S/'selected.npz',**selected)

