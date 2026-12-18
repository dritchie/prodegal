from pathlib import Path
import json,hashlib,collections,os
import numpy as np
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[4]/'dist/graph-training/rloo'
work=Path('models85/study05')
def read(f):return json.loads(f.read_text())
d=read(Path.home()/'Downloads/artwork-review-v5-100.json')
votes=d['votes']
groups=read(work/'five.json')
manifest=read(root/'study-v5.json')
assert d['study']=='prodegal-best-worst-v5' and len(groups)==len(votes)==len(manifest)==100
seen=set()
for j,(v,g,h) in enumerate(zip(votes,groups,manifest),1):
    assert v['group']==j and v['family']==h['family']==f'five-{j}' and v['images']==h['images']
    for k,r in zip(v['images'],g['rows'],strict=True):
        img=Image.open(root/(k+'.webp')).convert('RGB')
        assert hashlib.sha256(img.tobytes()).hexdigest()[:16]==k.split('/')[-1]
        assert r['id'] not in seen
        seen.add(r['id'])
        src=Path('/tmp/sel85match')/(r['id']+'.webp')
        if src.exists():assert img.tobytes()==Image.open(src).convert('RGB').tobytes()
    a,b=v['best'],v['worst']
    if v['reason']:
        assert v['reason'] in ('equal','reject','similar','mismatch','skip') and a==b==None
        order=None
    else:
        assert a!=b and {a,b}<=set(v['images'])
        order=[2 if k==a else 0 if k==b else 1 for k in v['images']]
    g.update(i=j,reason=v['reason'],order=order,images=v['images'])
assert len(seen)==400
test=[g for g in groups if g['split']=='test']
train=[g for g in groups if g['split']=='train']
assert len(test)==40 and len(train)==60
def sheets():
    for ix,part in enumerate([train[:20],* [test[i:i+10] for i in range(0,40,10)]]):
        size=94 if not ix else 150
        im=Image.new('RGB',((4*size+46)*2,(size+7)*(len(part)//2)),'#242424')
        draw=ImageDraw.Draw(im)
        for j,g in enumerate(part):
            x=(j%2)*(size*4+46);y=j//2*(size+7)
            label=str(j+1+(ix-1)*10) if ix else (g['reason'] or str(1+g['order'].index(2))+'>'+str(1+g['order'].index(0)))
            draw.text((x+1,y+size//2),label,fill='white')
            for l,k in enumerate(g['images']):
                im.paste(Image.open(root/(k+'.webp')).resize((size-2,size-2)),(x+44+l*size,y))
        im.save('/tmp/blindfive%d.jpg'%ix,quality=94)
if __name__=='__main__':sheets()
def pairs(g,y):
    a=np.array(g['order'])
    i,j=np.where(a[:,None]>a)
    return (np.sign(y[i]-y[j])+1)/2
def stats(part):
    ranked=[g for g in part if g['order']]
    if not ranked:return
    y=[np.array([r['s'] for r in g['rows']]) for g in ranked]
    hits=np.array([pairs(g,z) for g,z in zip(ranked,y)])
    top=np.array([z.argmax(0)==g['order'].index(2) for g,z in zip(ranked,y)])
    print(len(part),len(ranked),sum(g['reason']=='reject' for g in part),hits.sum((0,1)),top.sum(0))
if __name__=='__main__':
    for part in [test,train,groups]:stats(part)
    for k in ('control','pressure','late','rhythm','conflict'):
        print(k);stats([g for g in groups if g['kind']==k])
    for i in range(5):stats([g for g in groups if g['style']==i])
panel=[line.split() for line in Path('panel5.txt').read_text().splitlines()]
assert len(panel)==3 and all(len(p)==40 for p in panel)
for g,t in zip(test,zip(*panel)):
    g['judges']=list(t)
    g['panel']=next((k for suffix,k in [('r','reject'),('e','equal')] if sum(c.endswith(suffix) for c in t)>=2),'rank')
    g['pred']=[sum((int(c[0])==i)-(int(c[1])==i) for c in t) for i in range(1,5)]
if __name__=='__main__':
    print(collections.Counter((g['reason'],g['panel']) for g in test))
    for sel in [test,[g for g in test if g['panel']=='rank']]:
        ranked=[g for g in sel if g['order']]
        hits=np.array([pairs(g,np.array(g['pred'])) for g in ranked])
        print(len(ranked),hits.sum(),(hits==1).sum(),(hits==.5).sum())
    for kind in ('late','pressure'):
        for g in groups:
            if g['kind']!=kind or not g['order']:continue
            z=np.array([r['step']==3565 if kind=='late' else r['s'][[2,1,3,2][g['rep']]] for r in g['rows']])
            h=z.argsort()[-2:]
            print(kind,g['i'],g['order'].index(2) in h,g['order'].index(0) in h)
if __name__=='__main__':
    for g in groups:
        g['hits']=pairs(g,np.array([r['s'] for r in g['rows']])).sum(0).tolist() if g['order'] else [0]*4
    (root/'study05/results.json').write_text(json.dumps(groups))
    (root/'five.html').write_text(Path('five.html').read_text())
