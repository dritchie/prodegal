"""From online/ under portable/watch.py. Use the two TIPS assets from grammar_setup.sh in mmd-rebuild/."""
from pathlib import Path
import hashlib,json,sys,time
import numpy as np
from PIL import Image
import torch
import torch.nn.functional as F

cache=Path('mmd-rebuild')
base=Path('../../../../../dist/graph-training/rloo/keeper-e10')
assert hashlib.sha256((cache/'image_encoder.py').read_bytes()).hexdigest()=='7e8194f1c93d002cdd96c60bdb3ac71443dc669eb172478a6178992c83828c53'
sys.path.insert(0,str(cache))
import image_encoder
device='mps' if torch.backends.mps.is_available() else 'cpu'
torch.set_num_threads(6)
model=image_encoder.vit_base(img_size=448,patch_size=14,ffn_layer='mlp',block_chunks=0,init_values=1.,interpolate_antialias=True,interpolate_offset=0.)
with np.load(cache/'tips.npz') as ck:
    model.load_state_dict({k:torch.from_numpy(ck[k]) for k in ck})
model.eval().to(device)
mid=[]
def hook(module,args,v):
    v=v[:,model.num_register_tokens+1:]
    mid.append(F.normalize(F.layer_norm(v,(768,)).mean(1),dim=1))
for i in [3,7,9,10]:
    model.blocks[i].register_forward_hook(hook)

@torch.inference_mode()
def encode(paths):
    xs=[]
    for path in paths:
        with Image.open(path) as im:
            xs.append(np.array(im.convert('RGB').resize((448,448),Image.Resampling.BILINEAR)))
    mid.clear()
    v=model(torch.from_numpy(np.stack(xs)).to(device).float().permute(0,3,1,2)/255)[2]
    return F.normalize(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1).flatten(1),dim=1).cpu().numpy()

def run(name,paths):
    start=time.monotonic()
    blocks=[]
    for i in range(0,len(paths),12):
        p=cache/f'{name}-{i}.npy'
        if not p.exists():
            x=encode(paths[i:i+12])
            assert np.isfinite(x).all()
            np.save(cache/'tmp.npy',x)
            (cache/'tmp.npy').replace(p)
        blocks.append(np.load(p))
        if i%120==0:print(name,i,round(time.monotonic()-start,2),flush=True)
    x=np.concatenate(blocks)
    assert x.shape==(len(paths),3840)
    np.save(cache/'tmp.npy',x)
    (cache/'tmp.npy').replace(cache/f'{name}.npy')
    print(name,len(paths),'complete',flush=True)

def draws(folder):
    return [d/f'{i}.webp' for d in [Path(folder)/f'eval{j}' for j in range(4)] for i in np.load(d/'features.npz')['ix']]
print(device,flush=True)
run('reference',draws('grammar_pilot250/initial')[:48])
run('keepers',[base/r['file'] for r in json.loads((base/'keeper-atlas/data.json').read_text())])
for step in sys.argv[1:]:
    run(step,draws('grammar_mmd9/'+str(int(step))+'/reuse'))
