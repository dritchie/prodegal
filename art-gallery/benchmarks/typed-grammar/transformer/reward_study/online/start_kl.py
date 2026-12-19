"""Stage a fresh, isolated epoch-10 run. Execute from reward_study."""
from pathlib import Path
import shutil,numpy as np
base=Path('online')
d=base/'fresh250'
d.mkdir(exist_ok=True)
shutil.copy(base/'fresh00/head.npz',d)
w=np.load(d/'head.npz')['weight']
shards=sorted(Path('models163/tips163').glob('*.npz'))[:10]
ids=np.concatenate([np.load(f)['ids'] for f in shards])
x=np.concatenate([np.load(f)['x'] for f in shards])[np.char.startswith(ids,'0-')]
assert len(x)>=4900
print('epoch 10 calibration draws',len(x))
np.save(d/'cal.npy',x/np.linalg.norm(x,axis=1,keepdims=True)@w)
code=(base/'round.py').read_text()
for old,new in [
 ('from rloo import','from kl_update import'),('limit=25','limit=250'),
 ('612701','816250'),('12000000+step','38000000+step'),
 ("cost=np.log2(r['generatedNodes']/stats['nodes'])","cost=max(0.,np.log2(r['generatedNodes']/32))"),
 ('if step in [0,10,20] or step>=limit:', 'if step%50==0 or step>=limit:'),
 ('                np.savez(out/', '            np.savez(out/'),
 ('                archive=torch.cat',"""                if step==0:assert abs(extra['kl'])<1e-5
                archive=torch.cat""")]:
    assert code.count(old)==1
    code=code.replace(old,new)
(d/'round.py').write_text(code)
for f in ['kl_update.py','blind_draw.py']:shutil.copy(base/f,d)
script=(base/'round12/run.sh').read_text().split('envs/title-lora/bin/python -u runs/blind')[0].replace('online12.tips125','fresh250.b2')
(d/'run.sh').write_text(script+'''envs/title-lora/bin/python -u "$d/blind_draw.py" 250 fresh250.b2 > "$d/blind.log" 2>&1
''')
