"""Run inside ~/prodegal/runs/probe122 with the same model and preprocessing as probe_extract."""
import sys,json
from probe_extract import net,d,Image,np,torch
pool=d.parent/'selection85'
dest=d/'tips163'
dest.mkdir(exist_ok=True)
names=[r['id'] for f in sorted(pool.glob('?-??.metrics')) for r in json.loads(f.read_text())]
assert len(set(names))==len(names)==20000
model,size=net('TIPS')
model.eval().cuda()
@torch.inference_mode()
def encode(keys):
    imgs=[np.asarray(Image.open(pool/(k+'.webp')).convert('RGB').resize((size,size),Image.Resampling.BILINEAR)) for k in keys]
    x=torch.from_numpy(np.stack(imgs)).cuda().float()/255.
    return model(x.permute(0,3,1,2))[2].mean(1).cpu().numpy()
for j in range(0,len(names),504):
    file=dest/f'{j:05}.npz'
    keys=names[j:j+504]
    if not file.exists():
        x=np.concatenate([encode(keys[i:i+12]) for i in range(0,len(keys),12)])
        assert np.isfinite(x).all()
        np.savez(file.with_suffix('.part.npz'),ids=keys,x=x)
        file.with_suffix('.part.npz').replace(file)
    print(j+len(keys),flush=True)
