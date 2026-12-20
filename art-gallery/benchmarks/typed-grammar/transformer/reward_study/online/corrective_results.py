"""Score the locked family split. Never append evaluation labels to the training fit."""
from corrective import *
from tiers import parse_tiers,fit_tiers

def evaluate(export):
    groups=read(out/'groups.json')
    plan=read(d/'plan.json')
    anchors=read(d/'anchors.json')
    val=read(d/'reserved.json')
    z=np.load(d/'full_features.npz')
    assert groups==read(d/'groups.json') and len(groups)==len(plan)==40
    assert len(set(val))==10 and not set(val)&set(family[challenge])
    assert len({anchors[p['anchor']]['group'] for p in plan})==40
    assert {anchors[p['anchor']]['group'] for p in plan if p['reserved']}==set(val)
    for i,(p,g) in enumerate(zip(plan,groups)):
        a=anchors[p['anchor']]
        assert p['reserved']==(a['group'] in val)
        assert sorted(r['kind'] for r in p['items'])==['high','high','keeper','mutation']
        for j,r in enumerate(p['items']):
            k=r['key']
            assert g['images'][j]==out.name+'/'+k and z['keys'][4*i+j]==k
            assert g['detailHashes'][j]==z['hashes'][4*i+j]==hashlib.sha256((out/'detail'/(k+'.webp')).read_bytes()).hexdigest()
    g,y,w,k=parse_tiers(export,groups,'prodegal-online-round-corrective1250-tiers-v1')
    old=~np.isin(roots,val)
    test=np.array([p['reserved'] for p in plan])
    train=~test[g[:,0,0]//4]
    assert not np.isin(roots[old],val).any()
    before=trained(val)
    # Use only the 30 development families. Evaluation images never enter optimizer inputs.
    x=z['x']
    fitx=np.vstack([X,x])
    fg=np.concatenate([G[old],g[train]+len(X)])
    fy=np.concatenate([Y[old],y[train]])
    fw=np.concatenate([W[old],w[train]])
    seen=np.unique(fg)
    assert not np.intersect1d(seen,len(X)+np.flatnonzero(np.repeat(test,4))).size
    after=fit_tiers(fitx[seen],np.searchsorted(seen,fg),fy,fw,l2=.125)
    result={}
    for held,label in [(True,'evaluation'),(False,'development')]:
        pairs=[]
        for i,(p,v) in enumerate(zip(plan,export['votes'])):
            if test[i]!=held or not v['tiers']:continue
            j=next(q for q,r in enumerate(p['items']) if r['kind']=='keeper')
            for q,r in enumerate(p['items']):
                if r['kind']!='high':continue
                diff=x[i*4+j]-x[i*4+q]
                pairs.append([i+1,int(np.sign(v['tiers'][q]-v['tiers'][j])),float(diff@before),float(diff@after)])
        result[label]=dict(pairs=pairs,ranked=len(pairs)//2,preferences=[sum(t[1]==v for t in pairs) for v in [1,0,-1]],
            correct=[sum(t[1]*t[j]>0 for t in pairs) for j in [2,3]])
    return result

if __name__=='__main__':
    export=read(Path(sys.argv[1]))
    result=evaluate(export)
    print({k:{t:v for t,v in r.items() if t!='pairs'} for k,r in result.items()})
    if '--check' not in sys.argv:
        write('votes.json',export)
        write('evaluation.json',result)
