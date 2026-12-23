"""Read-only replay on Endymion. Pass both npz heads as a zip on stdin."""
from pathlib import Path
import numpy as np,sys,io,json,zipfile
from dpp_reward import credit
def score(x,l,m):
    v=(x-m['center'])
    z=np.c_[v@m['basis'],np.ones(len(x))]*.15
    y=np.c_[v,np.full(len(x),.1)]
    logits=[];routes=[]
    for w,a in zip(m['w'],m['a']):
        p=z@a[0];p=np.exp(p-p.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
        logits.append(y@w+(p*(z@a[1])).sum(1))
        routes.append(p)
    return 1/(1+np.exp(-np.array([x@l['weight']+l['bias'],np.mean(logits,0)]))),np.array(routes)
if __name__=='__main__':
    z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
    l,m=[dict(np.load(io.BytesIO(z.read(k+'.npz')))) for k in ['linear','model']]
    center=np.load('center.npy')
    params=json.loads(Path('scale.json').read_text())
    for i in range(1500,1750):
        f=np.load(f'features-{i}.npz')
        b=json.loads(Path(f'batch-{i}.json').read_text())['rows']
        rows=[b[k] for k in f['valid']]
        x=f['tips'].astype(float)
        q,routes=score(x,l,m)
        q=np.vstack([[r['quality'] for r in rows],q])
        nodes=[r['generatedNodes'] for r in rows]
        a=[credit(v,f['dino'],nodes,center=center,**params) for v in q]
        np.testing.assert_allclose(a[0][0],[r['reward'] for r in rows],atol=1e-5)
        print(json.dumps(dict(step=i,q=q.tolist(),nodes=nodes,adv=[r[1].tolist() for r in a],gain=[r[2].tolist() for r in a],cost=a[0][3].tolist()),separators=(',',':')))
