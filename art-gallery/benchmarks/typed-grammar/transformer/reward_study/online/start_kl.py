"""Stage a fresh, isolated epoch-10 run. Execute from reward_study."""
from pathlib import Path
import shutil,numpy as np
import sys
target=int(sys.argv[1]) if len(sys.argv)>1 else 250
assert target in (250,500,750,1000,1250)
base=Path('online')
d=base/f'fresh{target}'
d.mkdir(exist_ok=True)
if target==250:
    shutil.copy(base/'fresh00/head.npz',d)
else:
    if target in (1000,1250):
        from keeper_results import stage_prior
        h=stage_prior(d)
        n=800 if target==1000 else 1000
        assert h['l2']==.125 and h['x'].shape in ((n,768),(n+40,768)) and len(h['groups'])>=141
    else:
        h=np.load(base/f'blind{target-250}/refit.npz')
        assert (h['groups'].shape,(h['targets']==1).sum())=={500:((73,6,2),311),750:((108,6,2),488)}[target]
    np.savez(d/'head.npz',weight=h['weight'])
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
if target>250:
    start=target-250
    # The old checkpoint RNG also generated the post-training audit draws.
    code=code.replace('limit=250',f'limit={target}').replace('start=0',f"start={start}\n        assert (out/'restart.pt').exists()")
    code=code.replace("torch.cuda.set_rng_state(state['rng'])",f"assert {start}<=start<limit\n            if start=={start}:torch.manual_seed({816000+target})\n            else:torch.cuda.set_rng_state(state['rng'])")
    code=code.replace('==start\n',f'==start-{start}\n').replace('38000000+step',f'{37000000+4000*target}+step')
(d/'round.py').write_text(code)
for f in ['kl_update.py','blind_draw.py']:shutil.copy(base/f,d)
script=(base/'round12/run.sh').read_text().split('envs/title-lora/bin/python -u runs/blind')[0].replace('online12.tips125',f'fresh{target}.b2')
(d/'run.sh').write_text(script+f'''envs/title-lora/bin/python -u "$d/blind_draw.py" {target} fresh{target}.b2 > "$d/blind.log" 2>&1
''')
