"""Score previously screened shards for active review on Kalachakra."""
import gzip,json,sys,hashlib
from grammar_spatial_fit import *
from grammar_patches import mid,tips,sig
sys.path.insert(0,str(Path('../../../../renderer').resolve()))
from renderer import Renderer
round_id=3 if '--round3' in sys.argv else 2 if '--round2' in sys.argv else 1
second=round_id>=2
start=800+25*(round_id-1)
dest=Path(f'active{round_id}')
dest.mkdir(exist_ok=True)
x=(torch.cat(torch.load(R/'global.pt',weights_only=True)[:5],1)/math.sqrt(5)).cuda()
train=np.flatnonzero(f!=0)
head=np.load(R/'layers.npz')['weights'][2]
s=np.load(R/'layers.npz')['s'][2]
for prior in range(1,round_id):
    prev=Path(f'active{prior}')
    a=np.load('grammar_active/labels.npz' if prior==1 else 'grammar_active2/labels.npz')
    blocks=[np.load(prev/f'features{j}.npz') for j in range(20)]
    np.testing.assert_array_equal(np.concatenate([b['ids'] for b in blocks]),a['ids'])
    x=torch.cat([x,torch.from_numpy(np.concatenate([b['x'] for b in blocks])).cuda()])
    train=np.r_[train,len(y)+np.flatnonzero(a['source']!='test')]
    ids=np.r_[ids,a['ids']]
    y=np.r_[y,a['y']]
    fam=np.r_[a['oldfam'] if prior==1 else fam,a['fam']]
    head=np.load(prev/'head-Combined.npz')['w']
    assert len(train)==9725+4000*prior and y[train].sum()==[565,1118,1872][prior]
def fit(seed=None,ix=None):
    if ix is None:ix=np.random.default_rng(seed).choice(train,len(train))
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
if second:
    # Recompute out-of-fold keeper scores with all training sets, grouped by topology.
    _,groups=np.unique(fam[train],return_inverse=True)
    fold=np.random.default_rng(326).permutation(groups.max()+1)[groups]%4
    s=np.full(len(y),np.nan)
    for j in range(4):
        w=fit(ix=train[fold!=j])
        test=train[fold==j]
        s[test]=x[test].cpu().numpy()@w[:-1]+w[-1]
    assert np.isfinite(s[train]).all()
positive=train[y[train]==1]
anchors=positive[s[positive].argsort()[:len(positive)//5]]
print('Training images, keepers, anchors',len(train),len(positive),len(anchors))
weights=torch.tensor(np.stack([head]+[fit(i) for i in range(12)]),device='cuda',dtype=torch.float32)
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
    for part in range(start,start+25):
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
        stop=115 if second else 140
        pool=rows[stop:]
        batches=(renderer.prepare([r['g'] for r in pool[i:i+32]]) for i in range(0,len(pool),32))
        z=torch.cat([features(images) for images in renderer.render_batches(batches)])
        assert len(z)==len(pool) and z.isfinite().all()
        prob=(z@weights[:,:-1].T+weights[:,-1]).sigmoid()
        sim=(z@x[anchors].T).cpu().numpy()
        groups={'test':rows[:55],'random':rows[55:stop],'neighbor':[],'disagree':[],'high':[]}
        used=set()
        for j in rng.permutation(len(anchors))[:66]:
            i=next(i for i in (-sim[:,j]).argsort() if i not in used)
            used.add(i)
            groups['neighbor'].append(dict(pool[i],anchor=int(ids[anchors[j]])))
        for name,score,n in [('disagree',prob[:,1:].std(1),86 if second else 46),('high',prob[:,0],18 if second else 26)]:
            for i in (-score).argsort().tolist():
                if i in used:continue
                groups[name].append(pool[i]);used.add(i)
                if len(groups[name])==n:break
        tmp=path.with_suffix('.tmp')
        with gzip.open(tmp,'wt',compresslevel=2) as stream:json.dump(groups,stream,separators=(',',':'))
        tmp.replace(path)
        print(part,len(rows),prob[:,0].mean().item(),time.ctime())
