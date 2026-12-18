"""Build Study 03 from the Study 02 candidate pool and frozen feature cache."""
from itertools import combinations
import json,io,os,zipfile,random
from pathlib import Path
from collections import Counter
import numpy as np
from PIL import Image,ImageDraw

root=Path(__file__).resolve().parents[3]/'dist/graph-training/rloo'
pool=Path(os.environ['POOL'])
read=lambda path:json.loads(path.read_text())
data=np.load(pool/'features.npz')
ids=data['ids'].tolist()
x,p,s=(data[k] for k in ('x','p','scores'))
style=p.argmax(axis=1)
z=zipfile.ZipFile(pool/'images.zip')
sources=read(pool/'sources.json')
dist=1-x@x.T
def family(k):
    if k.startswith('rl'):
        step,index=map(int,k[2:].split('-'))
        if step>=700:return 'eval'+str(index)
    if k.startswith('v'):return k.split('-')[-1]
    return k
def candidates():
    used=set()
    for n in (1,2):
        for g in read(root/f'study-v{n}.json'):
            for img in g['images']:
                if img.startswith('studies/'):
                    used.add(read(root/(img[:-2]+'.json'))['source'])
                elif img.startswith('study02/'):used.add(sources[img[8:]])
                else:used.add('graph-training/rloo/programs/'+img+'.json')
    prev=[i for i,k in enumerate(ids) if sources[k] in used]
    available=[]
    for i,k in enumerate(ids):
        if dist[i,prev].min()<.035:continue
        im=np.asarray(Image.open(io.BytesIO(z.read(k))).convert('L'))
        if im.std()<9 or np.percentile(im,95)<53:continue
        available.append(i)
    return available

def shortlist():
    available=candidates()
    print('Candidates:',np.bincount(style[available]))
    groups=[]
    used=set()
    rng=np.random.default_rng(742)
    # Match on class probabilities only. Use embeddings as a separation constraint.
    for mode,quotas in [('matched',[9,7,7,5,8]),('open',[12,10,10,7,11])]:
        for label,n in enumerate(quotas):
            a=np.array([i for i in available if style[i]==label and i not in used])
            batch=[]
            for i in rng.permutation(a):
                b=a[(dist[i,a]>=.135)]
                if mode=='matched':b=b[abs(s[b]-s[i])<=3]
                if len(b)<3:continue
                b=b[np.argsort(abs(p[b]-p[i]).sum(1))[:22]]
                j,k,l=np.array(list(combinations(b,3))).T
                ok=(dist[j,k]>=.135)&(dist[j,l]>=.135)&(dist[k,l]>=.135)
                g=np.stack([np.full(len(j),i),j,k,l],1)[ok]
                if mode=='matched':g=g[np.ptp(s[g],axis=1)<=3]
                if len(g)==0:continue
                loss=p[g].std(axis=1).sum(1)-.15*p[g,label].mean(1)+rng.uniform(0,.05,len(g))
                for ix in loss.argsort()[:60]:
                    batch.append((loss[ix],g[ix].tolist()))
            count=0
            for _,g in sorted(batch):
                if used.intersection(g) or len({family(ids[j]) for j in g})!=4:continue
                if used and dist[np.ix_(g,list(used))].min()<.04:continue
                groups.append((mode,label,g))
                used.update(g)
                count+=1
                if count==n:break
            print(mode,label,count,len(groups))
    return groups

def sheet(groups):
    page=Image.new('RGB',(3*347,((len(groups)+2)//3)*84),'#333333')
    draw=ImageDraw.Draw(page)
    for i,(_,_,g) in enumerate(groups):
        left=i%3*347
        y=i//3*84
        draw.text((left,y+33),str(i),fill='white')
        for j,k in enumerate(g):
            im=Image.open(io.BytesIO(z.read(ids[k])))
            page.paste(im.resize((79,79)),(left+21+81*j,y))
    page.save(pool/'three.jpg',quality=93)
# Visual review of the shortlist. Omit outliers and sets dominated by noise.
chosen=[0,1,2,3,4,5,6,7,8,10,11,12,14,16,17,18,20,21,22,25,26,28,30,31,33,34,
        36,37,38,39,40,41,42,43,44,45,48,49,50,52,53,55,56,57,58,60,61,62,63,66,67,68,70,71,72,73,74,75,76,78]

def publish(short):
    for i,pos,key in [(38,1,'rl0-1'),(74,3,'rl0-16'),(43,1,'rl0-22')]:
        short[i][2][pos]=ids.index(key)
    selected=[short[i] for i in chosen]
    indices=[i for _,_,g in selected for i in g]
    assert len(set(indices))==240
    assert np.min(dist[np.ix_(indices,indices)]+np.eye(240))>.04
    rng=random.Random(32177)
    counts=Counter(family(ids[i]) for i in indices)
    out=root/'study03'
    out.mkdir(exist_ok=True)
    ratings={}
    plan=[]
    distances=[]
    for mode,label,g in selected:
        assert all(style[i]==label for i in g)
        assert len(set(family(ids[i]) for i in g))==4
        if mode=='matched':assert np.ptp(s[g])<=3
        for i,j in combinations(g,2):
            assert dist[i,j]>=.135
            distances.append(dist[i,j])
        files=[]
        for i in g:
            k=ids[i]
            path=out/(k+'.webp')
            path.write_bytes(z.read(k))
            if k.startswith('gallery'):
                (out/sources[k]).write_bytes((pool/sources[k]).read_bytes())
            ratings[k]=dict(source=sources[k],score=s[i],style=p[i].tolist())
            files.append(k)
        rng.shuffle(files)
        plan.append(dict(kind=mode,images=files,split='train'))
    for mode,n in [('matched',5),('open',7)]:
        possible=[group for group in plan if group['kind']==mode and all(counts[family(k)]==1 for k in group['images'])]
        for group in rng.sample(possible,n):group['split']='test'
    rng.shuffle(plan)
    # Mix score conditions throughout, with no more than two consecutive sets of one style.
    order=[]
    while plan:
        options=[g for g in plan if len(order)<2 or len({style[ids.index(v['images'][0])] for v in [*order[-2:],g]})>1]
        g=(options or plan)[0]
        plan.remove(g)
        order.append(g)
    for n in range(0,60,5):order[rng.randrange(n,n+5)]['prompt']=True
    print(Counter((g['kind'],g['split']) for g in order),np.median(distances))
    (out/'metadata.json').write_text(json.dumps(ratings,indent=2))
    (root/'study-v3.json').write_text(json.dumps(order,indent=2)+'\n')
    sheet([short[i] for i in (38,74,43)])

if __name__=='__main__':
    groups=shortlist()
    sheet(groups)
    publish(groups)
