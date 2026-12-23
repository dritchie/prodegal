"""Disjoint post-update samples only. Never read a pending blind ballot."""
import sys,json,subprocess,shutil
import numpy as np
from PIL import Image
import trends as t
from keeper_versions import d,out,scores,sigmoid
from keeper_e10_render import save
step=t.target
paused='--paused' in sys.argv
if paused:assert t.floor and step>1750 and step%250
assert t.keeper and step>=1000 and (paused or step%250==0 or (t.floor and step>3620 and (step-3620)%250==0))
floor='--floor' in sys.argv
dpp='--dpp' in sys.argv or floor
branch='floor' if floor else 'dpp'
folder=d/(f'{branch}-audit{step}' if dpp else f'audit{step}')
if dpp:
    t.dest=out/f'{branch}-audit{step}'
    t.dest.mkdir(exist_ok=True)
folder.mkdir(exist_ok=True)
def freeze():
    if (folder/'scores.npz').exists():return
    if not (folder/'downloaded').exists():
        files=' '.join(f'batch-{i}.json features-{i}.npz {i}-[0-9].webp {i}-[0-9][0-9].webp {i}-[0-9][0-9][0-9].webp' for i in range(step,step+3))
        run=f'keeper-{branch}' if dpp else 'keeper-e10.v3'
        expected=3 if paused else 253
        cmd=f'cd ~/prodegal/runs/{run}-{step} && test -s policy-{step}.pt && test "$(wc -l < metrics.jsonl)" = {expected} && tar cf - {files}'
        with subprocess.Popen([sys.executable,'../../../title-lora/cuda/remote.py',cmd],stdout=subprocess.PIPE) as p:
            subprocess.run(['tar','xf','-','-C',folder],stdin=p.stdout,check=True)
            assert p.wait()==0
        (folder/'downloaded').touch()
    rows=[];features=[];names=[]
    for i in range(step,step+3):
        f=np.load(folder/f'features-{i}.npz')
        batch=t.read(folder/f'batch-{i}.json')['rows']
        rows.extend(batch[j] for j in f['valid'])
        names.extend(f'{i}-{j}' for j in f['valid'])
        features.extend(f['tips'])
    predictions=scores(np.asarray(features,float),1250 if floor else step if dpp or step!=1250 else 1001)
    if floor and step>=2000:
        from keeper_versions import floor_scores
        x=np.asarray(features,float)
        predictions=floor_scores(x,step if step>3620 else 2000)
        primary='Floor 1750 MoE'
        if step>3620:
            from keeper_versions import root,predict
            model_dir=root/'direct1750-3620'
            linear=np.load(model_dir/'linear.npz')
            predictions['Direct linear']=x@linear['weight']+linear['bias']
            primary='Direct MoE'
            predictions[primary]=predict(x,np.load(model_dir/'model.npz'))[0]
        predictions={primary:predictions[primary],**predictions}
    elif floor:predictions={'through-1000 linear':predictions['through-1000 linear'],**predictions}
    p=sigmoid(np.stack(list(predictions.values())))
    np.testing.assert_allclose(p[0],[r['quality'] for r in rows],atol=1e-5)
    assert all((folder/(name+'.webp')).is_file() for name in names)
    np.savez(folder/'scores.npz',names=names,models=list(predictions),p=p)
def report():
    z=np.load(folder/'scores.npz')
    rows=t.pool(step,folder)
    assert set(z['names'])=={r['name'] for r in rows}
    np.testing.assert_allclose([r['score'] for r in rows],[dict(zip(z['names'],z['p'][0]))[r['name']] for r in rows],atol=1e-5)
    for r in rows:
        im=t.measure(r,folder)
        r['black']=int((np.asarray(im.convert('L'))<32).mean()>=.99)
    def summary(group):
        g=t.summarize(group)
        g['black']=sum(r['black'] for r in group)
        g['uniqueImages']=len(set(r['digest'] for r in group))
        g['meanScore']=float(np.mean([r['score'] for r in group]))
        return g
    groups={k:summary(b) for k,b in [('all',rows),('top',rows[:40]),('bottom',rows[-40:])]}
    stats={}
    for name,p in zip(z['models'],z['p']):
        stats[str(name)]=dict(mean=float(p.mean()),overlap=len(set(p.argsort()[-40:])&set(z['p'][0].argsort()[-40:])))
    metrics=t.read(out/'continuous.json')['rows'][step-250:step]
    if paused:
        metrics=[m for m in t.read(out/'floorlive-run.json')['rows'] if step-step%250<=m['batch']<step]
        assert [m['batch'] for m in metrics]==list(range(step-step%250,step))
    elif floor and step>=1500:metrics=t.read(out/f'floor{step}-run.json')['rows'][-250:]
    elif dpp:metrics=t.read(out/f'{branch}-run.json')['rows']
    assert len(metrics)==(step%250 if paused else 250)
    keys='quality reward aesthetic diversity distance penalty generatedNodes nodes waste kl grad seconds rendered'.split()
    if dpp:keys=[k for k in keys if k not in ('aesthetic','diversity')]+['gain','utility']
    training={k:[float(np.mean([m[k] for m in block])) for block in (metrics[:50],metrics[-50:],metrics)] for k in keys}
    for k,b in [('top',rows[:16]),('bottom',rows[:-17:-1])]:
        sheet=Image.new('RGB',(1024,1024))
        for i,r in enumerate(b):sheet.paste(Image.open(folder/(r['name']+'.webp')).resize((256,256)),(256*(i%4),256*(i//4)))
        sheet.save(t.dest/(k+'.jpg'),quality=95)
    for r in rows:
        del r['shape']
        shutil.copyfile(folder/(r['name']+'.webp'),t.dest/(r['name']+'.webp'))
    save(t.dest/'data.json',dict(step=step,training=training,groups=groups,models=stats,rows=rows))
    print(step,len(rows),groups['all']['meanScore'],len(stats))
