from graph_probe import *
from collections import Counter
import re
sources=read(Path(os.environ['POOL'])/'sources.json')
def graph_flags(g):
    a=b=False
    if isinstance(g,dict):
        a=g.get('op')=='relief' or g.get('treatment')=='relief'
        b=g.get('method')=='relief' and g.get('kind')=='hybrid'
        g=[v for k,v in g.items() if k not in ('generationTrace','lineage','controls','history','metadata')]
    if isinstance(g,list):
        for x in g:
            u,v=graph_flags(x)
            a|=u;b|=v
    return a,b
def src(path):
    if isinstance(path,int):return "Authored generator"
    if '/programs/' in path and 'rloo/' in path:
        step=int(Path(path).stem.split('-')[0])
        return 'RL' if step else 'Epoch 10'
    if 'epoch' in path:return 'Epoch 10'
    if 'type-only/' in path:return 'Grammar'
    return 'Authored generator'
def old(k):
    if k.startswith('studies/'):
        h=read(root/(k.rsplit('-',1)[0]+'.json'))
        return src(h['source']),*graph_flags(h['g'])
    path=sources[k.split('/')[-1]]
    f=root.parents[1]/path
    if not f.exists():f=Path(os.environ['POOL'])/path
    return src(path),*graph_flags(read(f))
flags=np.array([[any(re.fullmatch('relief[0-9]*',x) for x in r['ops']),'cross_relief' in r['ops']] for r in records])
steps=np.array([r['step'] for r in records])
data=[]
trainkeys=set(keys[i] for i in ids(train6+bad))
def add(j,v):
    for k in v['images']:
        if j<5:source,a,b=old(k)
        else:
            i=index[mapping[k]]
            a,b=flags[i]
            source='RL' if steps[i] else 'Epoch 10'
        vote=v['reason'] or ('best' if k==v['best'] else 'worst' if k==v['worst'] else 'middle')
        data.append(dict(study=j,key=k,source=source,a=a,b=b,vote=vote,training=k in trainkeys))
for r in rows:add(r['version'],r)
for r in read(folder/'artwork-review-v4-28.json')['votes']:add(4,r)
for r in five.votes:add(5,r)
for r in first.values():add(6,r)
def stats(part):
    return [len(part),sum(int(x['a'] or x['b']) for x in part),sum(int(x['b']) for x in part),Counter(x['vote'] for x in part if x['a'] or x['b'])]
sel=np.load(out/'study7scores.npy')
pools=[]
for step in [-1,0,100,500,3565]:
    avail=np.flatnonzero(steps==step) if step>=0 else np.arange(len(steps))
    rng=np.random.default_rng(45282+[-1,0,100,500,3565].index(step)-1)
    draws=np.stack([rng.choice(avail,256,replace=False) for _ in range(2000)])
    wins=draws[np.arange(len(draws))[:,None],sel[draws].argmax(1)]
    pools.append((step,avail,wins))
if __name__=='__main__':
    for s in ['Authored generator','Grammar','Epoch 10','RL']:
        for tr in (False,True):
            print(s,tr,stats([x for x in data if x['source']==s and (not tr or x['training'])]))
    for step,avail,wins in pools:
        print(step,np.round([flags[avail].any(1).mean(),flags[avail,1].mean()],3),flags[wins].any(2).mean(0),flags[wins,1].mean(0))
    for g in [r for r in rows if r['kind']=='variant']:print(g['family'],read(root/('studies/'+g['family']+'.json'))['source'])
