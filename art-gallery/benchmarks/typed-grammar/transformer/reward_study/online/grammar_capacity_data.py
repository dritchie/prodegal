"""Round 2 capacity experiment. All selection uses four development folds."""
from grammar_spatial_fit import *
R=Path('capacity2')
R.mkdir(exist_ok=True)
x=torch.cat(torch.load('spatial/global.pt',weights_only=True)[:5],1)/math.sqrt(5)
for j,d in enumerate(['grammar_active','grammar_active2'],1):
    a=np.load(d+'/labels.npz')
    blocks=[np.load(f'active{j}/features{i}.npz') for i in range(20)]
    np.testing.assert_array_equal(np.concatenate([b['ids'] for b in blocks]),a['ids'])
    x=torch.cat([x,torch.from_numpy(np.concatenate([b['x'] for b in blocks]))])
    y=np.r_[y,a['y']]
    family=np.r_[a['oldfam'] if j==1 else family,a['fam']]
    f=np.r_[f,(a['source']!='test').astype(int)]
train=f!=0
_,group=np.unique(family[train],return_inverse=True)
f[train]=1+np.random.default_rng(326).permutation(group.max()+1)[group]%4
assert train.sum()==17725 and y[train].sum()==1872
x=x.cuda().double()
check=np.load('active2/results.npz')
