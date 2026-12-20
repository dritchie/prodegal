"""Stage isolated epoch-10 RLOO with a new ranking-only head."""
import numpy as np,json,shutil
from pathlib import Path
from rank_solver import solve
from kl_template import build
from tiers import parse_tiers
base=Path('online')
d=base/'dual250'
d.mkdir(exist_ok=True)
old=base/'allkeep1250'
read=lambda p:json.loads(p.read_text())
g,y,w,_=parse_tiers(read(old/'votes.json'),read(old/'groups.json'),'prodegal-online-round-allkeep1250-tiers-v1')
assert len(g)==40
z=np.load(base/'spatial1250/split.npz')
f=np.load(old/'full_features.npz')
x=np.hstack([np.vstack([z['x'],f['x']]),np.vstack([np.load(base/'spatial1250/pooled.npy'),f['sig']])]).astype(float)/np.sqrt(2)
plan=read(old/'plan.json')
families=np.r_[z['family'],[r.get('family',400+i) for i,r in enumerate(plan)]]
train=np.r_[~np.isin(z['family'],read(old/'reserved.json')),[not r['reserved'] for r in plan]]
assert train.sum()==340 and not set(families[train])&set(families[~train])
a,b=np.vstack([z['g'],g+len(z['x'])])[train].transpose(2,0,1)
Y,W=np.vstack([z['y'],y])[train],np.vstack([z['w'],w])[train]
weight=solve((x[a]-x[b]).reshape(-1,1536),Y.ravel(),W.ravel(),np.full(1536,.125))
ref=read(Path('../../../../dist/graph-training/rloo/online-allkeep1250/results.json'))['results'][0]
delta=x[-160:]@weight-np.ravel(ref['scores'])
assert np.ptp(delta)<1e-5 and ref['alpha']==0
np.savez(d/'head.npz',weight=weight)
np.savez(d/'training.npz',train=train,family=families,x=x,groups=np.stack([a,b],-1),y=Y,w=W)
print('training',train.sum(),'strict',(Y==1).sum(),'score delta range',np.ptp(delta))
code=build(base)
def change(a,b):
    global code
    assert code.count(a)==1,a
    code=code.replace(a,b)
change('816250','941250')
change('38000000','81000000')
change('v=F.normalize(self.siglip','enc=self.siglip')
change(').pooler_output.float(),dim=1)',''')
            v=F.normalize(enc.pooler_output.float(),dim=1)
            mean=F.normalize(enc.last_hidden_state.float().mean(1),dim=1)
            t=torch.cat([t,mean],dim=1)/(2**.5)
            assert t.shape[1]==self.w.numel()==1536''')
change("cal=np.load(out/'cal.npy')",'''assert not (out/'restart.pt').exists()
        torch.manual_seed(941000)
        values=[]
        for i in range(4):
            ids=sample(model,cfg,vocab,BATCH)
            rows,valid,_,_,_=sc.score(ids,80000000+i*BATCH)
            values.extend(rows[j]['tips'] for j in valid)
            print('Calibration',i+1,len(values),flush=True)
        cal=np.array(values)
        assert len(cal)>=460 and np.isfinite(cal).all()
        np.save(out/'cal.npy',cal)
        print('Epoch 10 mean, sd',cal.mean(),cal.std(),flush=True)''')
code=code[:code.index("        if (out/'restart.pt')")]+code[code.index("        for step in range(start"):]
(d/'round.py').write_text(code)
shutil.copy(base/'kl_update.py',d)
(d/'blind_draw.py').write_text((base/'blind_draw.py').read_text().replace('728100','938100').replace('20000000+100','82000000+100'))
(d/'run.sh').write_text('''set -eu
cd ~/prodegal
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
export PYTHONPATH="$HOME/prodegal/tools/quant-packages:$HOME/prodegal/src/rloo.rWm79o:$HOME/prodegal/runs/probe122"
export HF_HUB_OFFLINE=1
d=runs/dual250.v1
test ! -e "$d/metrics.jsonl"
test ! -e "$d/restart.pt"
envs/title-lora/bin/python -u "$d/round.py" >> "$d/run.log" 2>&1
test "$(wc -l < "$d/metrics.jsonl")" = 253
envs/title-lora/bin/python -u "$d/blind_draw.py" 250 dual250.v1 > "$d/blind.log" 2>&1
touch "$d/complete"
''')
