"""Run on stdin in balanced/ with the pinned portable environment. No fitting."""
import sys
import numpy as np
from pathlib import Path

folders=list(map(Path,['grammar_bench','grammar_active','grammar_active2','grammar_active3']))
labs=[np.load(f/('labels.npz' if i else 'split.npz')) for i,f in enumerate(folders)]
rows=[]
for f,l in zip(folders,labs):
    ids=l['ids']
    for i in range(0,len(ids),256):
        with np.load(f/f'{i//256:03}.npz') as a:
            np.testing.assert_array_equal(a['ids'],ids[i:i+256])
            rows.append(a['x'])
for j in range(2):
    for i in range(0,1500,12):
        rows.append(np.load(f'blind-{j}-{i}.npz')['x'])
x=np.concatenate(rows)
del rows
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
y=np.concatenate([l['y'] for l in labs])[tr]
center=np.load('grammar_active3/combo_moe10-0.npz')['center']
w=np.load('fits/linear-False-0.npy').astype('f')
s=x@w[:-1]-center@w[:-1]+.1*w[-1]
np.testing.assert_allclose(s[-3000:],np.load('blind-results.npz')['linear-False'],atol=.0002)
a=np.load('fits/linear-False.npz')
np.testing.assert_allclose(s[a['te']],a['s'],atol=.0002)
parts=np.einsum('ijk,jk->ij',(x-center).reshape(-1,10,768),w[:-1].reshape(10,768),dtype=np.float64)
np.testing.assert_allclose(parts.sum(1)+.1*w[-1],s,atol=.0003)
np.savez(sys.stdout.buffer,parts=parts,s=s)
