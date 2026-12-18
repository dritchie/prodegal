"""Create blind judge sheets, then select and freeze a disagreement study."""
from compare import *
import sys,io
from PIL import Image,ImageDraw
sys.path.append(str(here.parent))
import study_three as st

seen=[st.ids.index(k) for g in read(root/'study-v3.json') for k in g['images']]
available=[i for i in st.candidates() if i not in seen and st.dist[i,seen].min()>.045]
edges=np.array(pairidx(train))
sx=np.vstack([sig,st.x])
linear=fitlinear(sx,edges)[len(sig):]
prior=np.load(work/'scores.npz')
assert np.allclose(linear[pos],prior['SigLIP linear'])
ix=np.array(indices(train)).ravel()
def norm(h):
    return (h-h[ix].mean(0))/np.linalg.norm(h[ix]-h[ix].mean(0),axis=1).mean()
mlp=nonlinear(norm(sx),edges)[len(sig):]
assert np.allclose(mlp[pos],prior['SigLIP nonlinear'])
def sheet(groups,name,columns=4,side=72):
    width=4*(side+2)+28
    page=Image.new('RGB',(columns*width,((len(groups)+columns-1)//columns)*(side+5)),'#363636')
    draw=ImageDraw.Draw(page)
    for i,g in enumerate(groups):
        left=i%columns*width
        y=i//columns*(side+5)
        draw.text((left,y+side//2),str(i+1),fill='white')
        for j,k in enumerate(g):
            im=Image.open(io.BytesIO(st.z.read(st.ids[k])))
            page.paste(im.resize((side,side)),(left+24+(side+2)*j,y))
    page.save(work/(name+'.png'))
def propose(seed):
    rng=np.random.default_rng(seed)
    groups=[]
    for label in range(5):
        arr=np.array([i for i in available if st.style[i]==label])
        for i in arr:
            cand=arr[st.dist[i,arr]>.135]
            cost=abs(st.p[cand]-st.p[i]).sum(1)
            b=cand[np.argsort(cost)[:32]]
            triplets=rng.choice(b,(240,3))
            j,k,l=triplets.T
            ok=(st.dist[j,k]>.135)&(st.dist[j,l]>.135)&(st.dist[k,l]>.135)
            for rest in triplets[ok]:
                g=tuple(sorted([int(i),*map(int,rest)]))
                if len({st.family(st.ids[q]) for q in g})==4:groups.append(g)
    return np.array(sorted(set(groups)))
def pick(g,quality,labels,avoid=()):
    used=set(avoid)
    out=[]
    for label in labels:
        for j in np.argsort(-quality):
            a=g[j].tolist()
            if st.style[a[0]]!=label or used.intersection(a):continue
            if used and st.dist[np.ix_(a,list(used))].min()<.04:continue
            used.update(a)
            out.append(a)
            break
    return out
def propose_ai():
    g=propose(811)
    rng=np.random.default_rng(244)
    # Ask judges about diverse sets with one clearly low learned score.
    low=np.sort(linear[g],1)
    quality=(low[:,1]-low[:,0])+.3*np.ptp(linear[g],axis=1)-st.p[g].std(1).sum(1)*1.8+rng.random(len(g))*.2
    groups=pick(g,quality,[0,1,2,3,4]*3+[0,1,2,4,0,4,0,4,0])
    for row in groups:rng.shuffle(row)
    print(len(groups))
    (work/'ai4.json').write_text(json.dumps(groups))
    sheet(groups,'judge4',3,145)

saved=np.load(work/'four.npz')
assert list(saved['names'][8:])==[st.ids[i] for i in available]
lora=np.full(len(st.ids),np.nan)
lora[available]=saved['values'][8:,-1]
def second():
    g=propose(915)
    rng=np.random.default_rng(295)
    a=linear[g]
    b=lora[g]
    # Prefer model disagreements and close calls, excluding obvious universal losers.
    disagree=np.sign(a[:,:,None]-a[:,None,:])!=np.sign(b[:,:,None]-b[:,None,:])
    quality=disagree.sum((1,2))/12-st.p[g].std(1).sum(1)*1.3+.2*rng.random(len(g))
    groups=pick(g,quality,[0,1,2,3,4]*5+[0,1,2,4]*3+[4,0,4])
    for row in groups:rng.shuffle(row)
    print(len(groups))
    (work/'ai4b.json').write_text(json.dumps(groups))
    for j in range(2):sheet(groups[j*20:j*20+20],f'judge4b{j}',2,121)
    sheet(groups,'small4b',4,68)

def publish():
    items=[]
    def add(kind,series,nums):
        groups=read(work/('ai4'+series+'.json'))
        judges=[line.split() for line in (here/('panel4'+series+'.txt')).read_text().splitlines()]
        for i in nums:
            g=groups[i-1]
            votes=[v[i-1] for v in judges]
            assert all(sorted(v)==list('1234') for v in votes)
            if kind=='panel':
                top={int(v[0])-1 for v in votes}
                assert len(top)==1 and top.pop() in (np.argmin(linear[g]),np.argmin(lora[g]))
            if kind=='adapter':assert np.argmax(linear[g])!=np.argmax(lora[g])
            if kind=='raw':assert np.argmax(st.s[g])!=np.argmax(linear[g])
            if kind=='bottom':assert np.argmin(linear[g])!=np.argmin(lora[g])
            items.append((kind,g,votes))
    add('panel','b',[7,15,17,26])
    add('adapter','b',[5,6,11,18,21,23,25,34,40])
    add('raw','',[1,5,8,10,16,21])
    add('bottom','b',[9,16,19,28])
    used=[i for _,g,_ in items for i in g]
    g=propose(871)
    quality=-st.p[g].std(1).sum(1)
    controls=pick(g,quality,[0,1,2,3,4],used)
    items.extend(('control',a,[]) for a in controls)
    sheet(controls,'ordinary',2,92)
    rng=random.Random(275)
    rng.shuffle(items)
    plan=[]; predictions={}
    out=root/'study04'
    out.mkdir(exist_ok=True)
    for i,(kind,g,votes) in enumerate(items):
        name='four-'+str(i+1)
        keys=[st.ids[j] for j in g]
        assert len(set(st.style[g]))==1
        assert min(st.dist[h,j] for h,j in itertools.combinations(g,2))>.135
        predictions[name]=dict(selection=kind,judges=[[keys[int(c)-1] for c in v] for v in votes],
            scores={k:dict(raw=st.s[j],linear=linear[j],nonlinear=mlp[j],lora=lora[j],source=st.sources[k]) for k,j in zip(keys,g)})
        for k in keys:
            (out/(k+'.webp')).write_bytes(st.z.read(k))
            if k.startswith('gallery'):(out/st.sources[k]).write_bytes((st.pool/st.sources[k]).read_bytes())
        rng.shuffle(keys)
        plan.append(dict(family=name,images=['study04/'+k for k in keys],prompt=kind=='panel' or i in (5,16)))
    idx=[j for _,g,_ in items for j in g]
    assert len(set(idx))==112 and (st.dist[np.ix_(idx,idx)]+np.eye(len(idx))).min()>.04
    (out/'predictions.json').write_text(json.dumps(predictions,indent=2))
    (root/'study-v4.json').write_text(json.dumps(plan,indent=2))
    print(len(plan),plan[0])
if __name__=='__main__':
    propose_ai()
    second()
    publish()
