"""Compare equal-budget acquisition strategies against the same two reserved ballots."""
from balanced import d,old,out,read,anchors,orig,reserved,trained,X,root
from head_comparison1250 import G,Y,W,roots
from tiers import parse_tiers,fit_tiers
from pathlib import Path
import numpy as np,json,hashlib,sys

def load(folder,export):
    plan=read(folder/'plan.json')
    z=np.load(folder/'full_features.npz')
    path=root/('online-'+folder.name)
    groups=read(path/'groups.json')
    assert len(groups)==len(plan)==40 and len(set(z['hashes']))==160
    assert {p['anchor'] for p in plan}=={p['anchor'] for p in orig}
    held=[]
    for i,(p,group) in enumerate(zip(plan,groups,strict=True)):
        a=anchors[p['anchor']]
        assert p['reserved']==(a['group'] in reserved)
        held.append(p['reserved'])
        kinds=sorted(r['kind'] for r in p['items'])
        assert kinds==sorted(['keeper','mutation','high','low' if folder==d else 'high'])
        for j,r in enumerate(p['items']):
            k=r['key']
            assert z['keys'][4*i+j]==k and group['images'][j]==path.name+'/'+k
            assert z['hashes'][4*i+j]==group['detailHashes'][j]==hashlib.sha256((path/'detail'/(k+'.webp')).read_bytes()).hexdigest()
    g,y,w,_=parse_tiers(export,groups,'prodegal-online-round-'+folder.name+'-tiers-v1')
    return z['x'],g,y,w,np.array(held)[g[:,0,0]//4]

def compare(export):
    datasets=[load(old,read(old/'votes.json')),load(d,export)]
    available=~np.isin(roots,reserved)
    heads={'baseline':trained(reserved)}
    for label,(x,g,y,w,test) in zip(['corrective','balanced'],datasets):
        train=np.concatenate([G[available],g[~test]+len(X)])
        seen=np.unique(train)
        heads[label]=fit_tiers(np.vstack([X,x])[seen],np.searchsorted(seen,train),
            np.vstack([Y[available],y[~test]]),np.vstack([W[available],w[~test]]),l2=.125)
    results={}
    for label,(x,g,y,w,test) in zip(['corrective','balanced'],datasets):
        a,b=g[test].transpose(2,0,1)
        results[label]={}
        for name,head in heads.items():
            m=(x[a]-x[b])@head
            results[label][name]=dict(sets=len(m),strict=int((y[test]==1).sum()),
                correct=int(((m>0)&(y[test]==1)).sum()),
                loss=float(np.average(np.logaddexp(0,m)-y[test]*m,weights=w[test])) if len(m) else None)
    return results

if __name__=='__main__':
    export=read(Path(sys.argv[1]))
    result=compare(export)
    print(result)
    if '--check' not in sys.argv:
        (d/'votes.json').write_text(json.dumps(export))
        (d/'evaluation.json').write_text(json.dumps(result))
