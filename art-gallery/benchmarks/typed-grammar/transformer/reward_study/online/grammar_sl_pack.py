"""Pack the four training splits in frozen feature-bank order using the actual decoding masks."""
from grammar_keeper_groups import records,root
import sys,subprocess,json,numpy as np
sys.path.insert(0,'../../../portable')
from number_data import unit
from pathlib import Path
out=Path('grammar_sl9')
schema=json.loads((out/'schema.json').read_bytes())
fields=dict(zip(schema['keys'],schema['stats']))
bank=np.load('keeper-mmd/meta.npz')
labels=[];train=[];graphs=[]
for name in ['bench','active','active2','active3']:
 d=root/('grammar_'+name)
 z=np.load(d/('split.npz' if name=='bench' else 'labels.npz'))
 ix=z['fold']!=0 if name=='bench' else z['source']!='test'
 train.extend(ix);labels.extend(z['y'][ix])
 ids=z['ids'][ix]
 wanted=set(ids)
 g={r['id']:r['graph'] for r in records(root/'grammar_live' if name=='bench' else d,name=='bench') if r['id'] in wanted}
 graphs.extend(g[i] for i in ids)
 print(name,len(graphs))
np.testing.assert_array_equal(np.flatnonzero(train),bank['tr'])
assert len(labels)==21725 and sum(labels)==2513
groups=bank['dino'][:len(labels)]
weights=1/(20.+np.bincount(groups)[groups])
tokens=[];nums=[];masks=[];offset=[0];choices=[];kept=[];missing=[]
with subprocess.Popen(['node','../../../portable/numbers.mjs'],stdin=-1,stdout=-1,text=True) as js:
 def ask(x):
    print(json.dumps(x,separators=(',',':')),file=js.stdin,flush=True)
    return json.loads(js.stdout.readline())
 ask(dict(traceVocab=schema['vocab']))
 for i,g in enumerate(graphs):
    row=ask(dict(traceGraph=g))
    if any(t is None or (m==-1 and v[0] not in fields) for t,v,m in row) or len(row)>2560:
        missing.append(i);continue
    kept.append(i)
    for t,v,m in row:
        tokens.append(t);nums.append(unit(v[1],fields[v[0]]) if m==-1 else 0);masks.append(m)
    offset.append(len(tokens))
 choices=ask(dict(traceChoices=True))
 js.stdin.close()
print('missing',len(missing),missing[:20],'kept positives',np.array(labels)[kept].sum(),'max length',max(np.diff(offset)))
assert len(missing)<100
legal=np.zeros((len(choices),len(schema['vocab'])),bool)
for i,c in enumerate(choices):legal[i,c]=True
np.savez_compressed(out/'dataset.tmp.npz',t=np.array(tokens,'i'),u=np.array(nums,'f'),m=np.array(masks,'i'),offset=offset,legal=legal,
    y=np.array(labels,bool)[kept],w=weights[kept],ix=kept)
(out/'dataset.tmp.npz').replace(out/'dataset.npz')
