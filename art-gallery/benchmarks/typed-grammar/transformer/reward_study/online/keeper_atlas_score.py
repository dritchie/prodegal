"""Run in keeper12088. Load exactly the saved benchmark weights and feature transforms."""
from pathlib import Path
source=Path('head_bench_fit.py').read_text()
exec(source[:source.index('with torch.no_grad():\n pred=torch.stack')])
import sys
negative='--negative' in sys.argv
idx=np.flatnonzero(labels[tr]==int(not negative))
assert len(idx)==(19212 if negative else 2513)
data=dict(index=tr[idx],ids=np.concatenate([a['ids'] for a in labs])[tr[idx]])
with torch.no_grad():
 for name in ['base','tanh','gaussian','spline','tips','siglip','dino','control','spectral']:
    h,t=features(name)
    preds=[]
    for seed in range(1 if name in ('tips','siglip','dino') else 3):
        if name in ('base','spectral','control'):model=Expert(seed)
        elif name in ('tips','siglip','dino'):model=nn.Sequential(nn.Linear(h.shape[1],1),nn.Flatten(0))
        else:model=Projection(name)
        if name!='base':model.load_state_dict(torch.load(d/f'{name}-{seed}.pt',map_location='cpu',weights_only=True))
        model.cuda().eval()
        preds.append(model(torch.cat([t,h[idx]])).cpu().numpy())
    s=np.mean(preds,0)
    np.testing.assert_allclose(s[:len(t)],np.load(d/f'final-{name}.npz')['s'],atol=.0002)
    data[name]=s[len(t):].astype(float)
 enc=np.stack([data[k] for k in ['tips','siglip','dino']])
 data['ensemble']=enc.mean(0)
 data['conservative']=enc.mean(0)-enc.std(0)
 save('nonkeeper-atlas' if negative else 'keeper-atlas',**data)
 print('verified',len(idx))
