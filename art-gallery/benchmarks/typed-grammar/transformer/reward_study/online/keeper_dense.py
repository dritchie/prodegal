"""One selected edit per valid step-750 graph, using the same selector as training."""
from audit_prune import *
import audit_prune as a
import grammar_prune_reward as pr
import random
out=Path('keeper-estimator')
prior=json.loads(Path('prune9/prior.json').read_text())
def request(**kw):
 bridge.stdin.write(json.dumps(kw)+'\n');bridge.stdin.flush()
 return json.loads(bridge.stdout.readline())
with subprocess.Popen(['node','../../../audit_tmp.mjs'],text=True,stdin=-1,stdout=-1) as a.js,pr.pruning_bridge() as bridge,Renderer('cuda',microbatch=16,cpu_workers=2,resolution=384) as a.renderer:
 optional=request(pruningSchema=True)
 for j in range(4):
    dest=out/f'dense{j}.json'
    if dest.exists():continue
    p=Path('prune9/750/reuse')/f'eval{j}'
    rows=json.load(gzip.open(p/'rows.gz'))
    traces=torch.load(p/'rollout.pt',map_location='cpu',weights_only=False)[0]
    rng=random.Random(800+j)
    edits=[];data=[]
    for i in np.load(p/'features.npz')['ix']:
        r=rows[i];v=ask(trace=[x[:2] for x in traces[i]])
        assert v['g']==r['g']
        e=pr.select(v['a'],optional,rng,prior,lambda x:request(pruningEdit=x))
        data.append(dict(i=int(i),q=r['q'],cost=0))
        if e:edits.append((data[-1],e))
    for (r,e),im in zip(edits,batch([e['g'] for r,e in edits])):
        if im is None:r['failed']=True;continue
        orig=np.asarray(Image.open(p/f"{r['i']}.webp").convert('RGB'),dtype='f')
        rms=float(np.sqrt(np.mean((orig-im)**2))/255)
        r.update(rms=rms,removed=e['d'],cost=pr.cost(rows[r['i']]['nodes'],e['d'],rms))
    save(dest,data);print(j,len(data),len(edits))
print('complete')
