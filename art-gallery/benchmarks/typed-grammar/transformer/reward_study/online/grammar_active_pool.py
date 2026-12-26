"""Score previously screened shards for active review on Kalachakra."""
import gzip,json,sys,hashlib
from grammar_spatial_fit import *
from grammar_patches import mid,tips,sig
sys.path.insert(0,str(Path('../../../../renderer').resolve()))
from renderer import Renderer
dest=Path('active1')
dest.mkdir(exist_ok=True)
x=(torch.cat(torch.load(R/'global.pt',weights_only=True)[:5],1)/math.sqrt(5)).cuda()
train=np.flatnonzero(f!=0)
# Bottom fifth of training keepers according to out-of-fold logits.
s=np.load(R/'layers.npz')['s'][2]
positive=train[y[train]==1]
anchors=positive[s[positive].argsort()[:len(positive)//5]]
def fit(seed):
    ix=np.random.default_rng(seed).choice(train,len(train))
    a=x[ix].double()
    c=a.mean(0);a-=c
    t=torch.from_numpy(y[ix]).cuda().double()
    def objective(u):
        w=torch.from_numpy(u).cuda()
        logit=a@w[:-1]+.1*w[-1]
        err=logit.sigmoid()-t
        loss=F.binary_cross_entropy_with_logits(logit,t,reduction='sum')+.025*(w[:-1]@w[:-1])
        grad=torch.cat((a.T@err+.05*w[:-1],(.1*err.sum()).view(1)))
        return loss.item(),grad.cpu().numpy()
    u=minimize(objective,np.zeros(a.shape[1]+1))
    return np.r_[u[:-1],.1*u[-1]-c.cpu().numpy()@u[:-1]]
weights=torch.tensor(np.stack([np.load(R/'layers.npz')['weights'][2]]+[fit(i) for i in range(12)]),device='cuda',dtype=torch.float32)
@torch.inference_mode()
def features(images):
    result=[]
    for batch in images.split(12):
        parts=[]
        for size in (448,224):
            a=F.interpolate(batch.float()/255,size=(size,size),mode='bilinear',align_corners=False)
            mid.clear()
            v=tips(a)[2] if size==448 else sig(a*2-1).last_hidden_state
            assert len(mid)==4
            parts.append([F.normalize(v.mean(1),dim=1),*mid])
        result.append(torch.cat([torch.cat(t,1) for t in zip(*parts)],1)/math.sqrt(10))
    return torch.cat(result)
with Renderer('cuda',microbatch=32,cpu_workers=4,resolution=192) as renderer:
    for part in range(800,825):
        path=dest/f'{part}.gz'
        if path.exists():continue
        root=Path('../../filter192')/f'part-{part:04}'
        info=json.loads(root.with_suffix('.json').read_bytes())
        blob=root.with_suffix('.jsonl.gz').read_bytes()
        assert not info.get('recovered') and hashlib.sha256(blob).hexdigest()==info['sha256']
        rows=[json.loads(line) for line in gzip.decompress(blob).splitlines()]
        assert len(rows)==info['kept'] and len(rows)>400
        rng=np.random.default_rng(50121+part)
        rng.shuffle(rows)
        # Reserve unseen uniform candidates before computing any acquisition scores.
        pool=rows[140:]
        batches=(renderer.prepare([r['g'] for r in pool[i:i+32]]) for i in range(0,len(pool),32))
        z=torch.cat([features(images) for images in renderer.render_batches(batches)])
        assert len(z)==len(pool) and z.isfinite().all()
        prob=(z@weights[:,:-1].T+weights[:,-1]).sigmoid()
        sim=(z@x[anchors].T).cpu().numpy()
        groups={'test':rows[:55],'random':rows[55:140],'neighbor':[],'disagree':[],'high':[]}
        used=set()
        for j in rng.permutation(len(anchors))[:66]:
            i=next(i for i in (-sim[:,j]).argsort() if i not in used)
            used.add(i)
            groups['neighbor'].append(dict(pool[i],anchor=int(ids[anchors[j]])))
        for name,score,n in [('disagree',prob[:,1:].std(1),46),('high',prob[:,0],26)]:
            for i in (-score).argsort().tolist():
                if i in used:continue
                groups[name].append(pool[i]);used.add(i)
                if len(groups[name])==n:break
        tmp=path.with_suffix('.tmp')
        with gzip.open(tmp,'wt',compresslevel=2) as stream:json.dump(groups,stream,separators=(',',':'))
        tmp.replace(path)
        print(part,len(rows),prob[:,0].mean().item(),time.ctime())
