"""Pool all four batches before computing TIPS MMD². Run from keeper12088."""
import sys, json, hashlib
from pathlib import Path
sys.path.insert(0,'packages')
from grammar_patches import tips,mid
from grammar_mmd import *
from PIL import Image
torch.set_num_threads(2)
@torch.inference_mode()
def embed(folder,ids):
    result=[]
    for start in range(0,len(ids),12):
        images=[]
        for i in ids[start:start+12]:
            with Image.open(folder/f'{i}.webp') as im:
                images.append(np.asarray(im.convert('RGB').resize((448,448),Image.Resampling.BILINEAR)))
        x=torch.tensor(np.stack(images),device='cuda').float()/255
        mid.clear()
        v=tips(x.permute(0,3,1,2))[2]
        result.append(normalize(torch.stack([normalize(v.mean(1),dim=1),*mid],1).flatten(1),dim=1))
    return torch.cat(result)
run='sl9' if '--supervised' in sys.argv else 'mmd9'
def measure(step):
    path=Path(f'{run}/{step}/reuse' if step else 'pilot250/initial')
    parts=[]
    for j in range(4):
        folder=path/f'eval{j}'
        ids=np.load(folder/'features.npz')['ix']
        parts.append(embed(folder,ids))
    x=torch.cat(parts)
    k=kernel(x,x,target.scale).double()
    cross=kernel(x,target.y,target.scale).double()@weights
    within=(k.sum()-k.trace())/(len(x)*(len(x)-1))
    values=within-2*cross.mean(0)+constant
    if step:
        stats=json.loads((path/'eval.json').read_bytes())
        for j,z in enumerate(parts):
            assert len(z)==stats[j]['valid']
            K=kernel(z,z,target.scale).double()
            pooled=(K.sum()-K.trace())/(len(z)*(len(z)-1))
            check=pooled-2*(kernel(z,target.y,target.scale)@target.w).mean()+target.constant
            assert abs(check.item()-stats[j]['mmd2'])<2e-5,(j,check.item(),stats[j]['mmd2'])
    return dict(step=step,n=len(x),weighted=values[0].item(),equal=values[1].item())
p=Path(f'{run}/target.npz')
assert hashlib.sha256(p.read_bytes()).hexdigest()==json.loads(Path(f'{run}/config.json').read_text())['target_sha256']
target=Target(p)
weights=torch.stack([target.w,torch.ones_like(target.w)],1).double()
weights/=weights.sum(0)
constant=(weights*(kernel(target.y,target.y,target.scale).double()@weights)).sum(0)
assert len(target.y)==2513 and abs(constant[0].item()-target.constant)<1e-5
print(json.dumps([measure(int(s)) for s in sys.argv[1:] if s.isdigit()],allow_nan=False))
