"""Bundle frozen weights and inference checks for the paused Floor policy."""
from keeper_versions import root,d,np,predict,sigmoid
from floor_live_moe import verified_head
from pathlib import Path
from hashlib import sha256
import shutil
folder=root/'direct1750-3620'
stage=d/'direct1750-3620/launch'
stage.mkdir(exist_ok=True)
shutil.copyfile(folder/'model.npz',stage/'head.npz')
src=Path('online/floor_live_moe.py').read_text()
(stage/'floor_live_moe.py').write_text(src.replace('Verified Floor 1750 MoE','Verified direct MoE'))
shutil.copyfile('online/direct_loop.sh',stage/'loop.sh')
x=np.load(d/'direct1750-3620/3620-30.npz')['tips']
np.savez(stage/'check.npz',x=x,p=sigmoid(predict(x.astype(float),np.load(stage/'head.npz'))[0]))
verified_head(stage)
(stage/'hashes').write_text(''.join(f'{sha256((stage/name).read_bytes()).hexdigest()}  {name}\n' for name in ['head.npz','check.npz','floor_live_moe.py']))
