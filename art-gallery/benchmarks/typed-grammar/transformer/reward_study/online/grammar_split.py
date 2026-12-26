"""Group by reachable operation DAG, including ports but excluding all parameter values."""
from grammar_pack import *
import numpy as np
from keeper_e10_train import split
def family(graph):
    labels={}
    rows=[]
    def visit(i):
        if i not in labels:
            n=graph[i]
            connections=[]
            for port,r in sorted(n['inputs'].items()):
                node,key=r.split('.',1)
                connections.append((port,node if node.startswith('@') else visit(int(node)),key))
            labels[i]=len(rows)
            rows.append((n['form'],connections))
        return labels[i]
    visit(len(graph)-1)
    return repr(rows)
if __name__=='__main__':
    data=json.loads((root/'votes.json').read_bytes())
    ids=data['viewed']
    y=np.isin(ids,data['keepers']).astype(float)
    records={}
    meta={r['id']:r for r in json.loads(Path('grammar_live/manifest.json').read_bytes())['items']}
    for part in sorted({meta[i]['part'] for i in ids}):
        for line in gzip.open(f'grammar_live/part-{part:04}.jsonl.gz'):
            r=json.loads(line)
            if r['id'] in meta:
                assert r['seed']==meta[r['id']]['seed']
                records[r['id']]=family(r['graph'])
    _,fam=np.unique([records[i] for i in ids],return_inverse=True)
    fold=split(fam,y)
    for j in range(5):
        assert not set(fam[fold==j]) & set(fam[fold!=j])
        print(j,(fold==j).sum(),y[fold==j].sum(),len(set(fam[fold==j])))
    print(len(set(fam)),np.bincount(fam).max())
    np.savez(root/'split.npz',ids=ids,y=y,fold=fold,fam=fam)
