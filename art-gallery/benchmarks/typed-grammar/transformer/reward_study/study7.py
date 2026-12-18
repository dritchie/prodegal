"""Re-score the unchanged selection pool. Select new blind groups after excluding previous annotations."""
from graph_probe import *
import selection
report=root/'tips-selection'
report.mkdir(exist_ok=True)
files=sorted(pool.glob('?-??.metrics'))
sig=np.concatenate([np.load(f.with_suffix('.npy')) for f in files]).astype(float)
def get_tips():
    batches=[np.load(f) for f in sorted((out/'tips163').glob('*.npz'))]
    assert np.concatenate([b['ids'] for b in batches]).tolist()==record_keys
    x=norm(np.concatenate([b['x'] for b in batches]).astype(float))
    ref=norm(np.load(d/'TIPS.npy')[-940:,2].astype(float))
    print('Min cosine',np.min((ref*x[ids940]).sum(1)))
    assert np.min((ref*x[ids940]).sum(1))>.9999
    return x
def graph_scores(tips):
    g=np.load(out/'graphs.npz')
    h=g['x'].astype(float)
    counts=g['counts'].astype(float)
    graph=dict(Length=np.log1p(counts.sum(1,keepdims=True)),Operations=norm(counts))
    for j in range(6):
        graph[f'Layer {4 if j<3 else 8} · {["mean","nodes","last"][j%3]}']=norm(h[:,j])
    heads=np.load(out/'graph_heads.npz')
    ans={}
    for k,r in read(out/'graph_eval.json').items():
        a=heads[k]
        y=tips@a[:768]*np.sqrt(1-r['share'])
        if k!='TIPS':y+=graph[k.removeprefix('TIPS + ')]@a[768:]*r['scale']
        ans[k]=y
    return ans
def choose(score,graph):
    rng=np.random.default_rng(73058)
    p=np.array([r['p'] for r in records])
    style=p.argmax(1)
    free=(p.max(1)>.42)&np.array([r['m'][2]>.035 for r in records])
    for chunk in np.array_split(ids940,20):
        free[(sig@sig[chunk].T).max(1)>.945]=False
    anchors=np.column_stack([score[:,:3],graph['TIPS'],graph['TIPS + Layer 8 · last']])
    groups=[]
    for t in range(5):
        plans=[('difference',6),('tail',3),('graph',3),('control',3)]
        for kind,n in plans:
            for j in range(n):
                for attempt in range(350):
                    ids=np.flatnonzero(free&(style==t))
                    sample=rng.choice(ids,min(len(ids),[32,64,128][j%3] if attempt<60 else 8 if attempt<180 else 4),replace=False)
                    if kind=='control':g=[int(sample[0])]
                    elif kind=='tail':
                        g=[int(sample[anchors[sample,j].argmax()])]
                    else:
                        a,b=(3,4) if kind=='graph' else (0,1+j%2)
                        g=[int(sample[anchors[sample,k].argmax()]) for k in (a,b)]
                        if g[0]==g[1] or sig[g[0]]@sig[g[1]]>.9:continue
                    while len(g)<4:
                        avail=ids[(sig[ids]@sig[g].T).max(1)<.90]
                        if not len(avail):break
                        cost=np.linalg.norm(p[avail]-p[g].mean(0),axis=1)+3*(1-sig[avail]@sig[g].T).mean(1)
                        if kind=='tail' and len(g)==1:
                            avail=avail[anchors[avail,j]>np.percentile(anchors[ids,j],85)]
                            if not len(avail):break
                            cost=np.linalg.norm(p[avail]-p[g].mean(0),axis=1)+3*(1-sig[avail]@sig[g].T).mean(1)
                        g.append(int(rng.choice(avail[np.argsort(cost)[:6]])))
                    if len(g)==4:break
                else:raise ValueError((kind,t,j,len(ids)))
                free[(sig@sig[g].T).max(1)>.945]=False
                rng.shuffle(g)
                groups.append(dict(kind=kind,style=t,askKeep=j%3==1,split='test' if j%3==0 else 'train',
                    ids=[record_keys[i] for i in g],scores=score[g].tolist(),graph={k:v[g].tolist() for k,v in graph.items()}))
    rng.shuffle(groups)
    assert len(groups)==75 and len(set(k for g in groups for k in g['ids'])-set(mapping.values()))==300
    return groups
if __name__=='__main__':
    tips=get_tips()
    weights=np.load(out/'weights.npz')
    score=np.column_stack([(sig if name.startswith('Sig') else tips)@weights[name][:-5] for name in ['TIPS-BT-0','TIPS-binary-0.1','TIPS-set-0.1','SigLIP-BT-0']])
    np.save(out/'study7scores.npy',score)
    selection.report(files,scores_override=score,destination=report)
    unseen=report/'fresh'
    unseen.mkdir(exist_ok=True)
    selection.report(files,scores_override=score,destination=unseen,include=~np.isin(record_keys,list(mapping.values())))
    graph=graph_scores(tips)
    groups=choose(score,graph)
    (out/'seven.json').write_text(json.dumps(groups))
    names=set(read(unseen/'report.json')['images'])|set(read(report/'report.json')['images'])|{k for g in groups for k in g['ids']}
    (out/'files.txt').write_text(''.join(k+'.webp\n' for k in sorted(names)))
