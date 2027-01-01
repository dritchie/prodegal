"""Match measured foreground layouts and visual reviews. Never score or filter a gallery."""
from pathlib import Path
import json,sys,importlib.util
import numpy as np
from collections import Counter
spec=importlib.util.spec_from_file_location('spatial_echo',Path(__file__).with_name('spatial-echo.py'))
e=importlib.util.module_from_spec(spec)
spec.loader.exec_module(e)
r=e.root
def read(path):
    e.stop()
    return json.loads(path.read_text())

def vote(study):
    folder=r/study
    if not (folder/'votes.json').exists():return
    ballots=read(folder/'votes.json')
    sides=[v['first'] for v in read(folder/'pairs.json')]
    assert len(ballots)==2 and len(sides)==64
    for k in [0,1]:
        points=[0,0]
        for case in ['choices','strong','novel']:
            by=[]
            for b in ballots:
                by.append({i for i,side in enumerate(sides)
                           if (b['choices'][i]==side if case=='choices' else f'{i:02}'+side in b[case])})
            if case!='choices':points=[p+len(s) for p,s in zip(points,by)]
            print(study,k,case,list(map(len,by)),len(by[0]&by[1]),sorted(by[0]&by[1]))
        print('points',points)
        sides=['B' if s=='A' else 'A' for s in sides]

def enclosed(a):
    # Large enclosed regions in the low-valued side of the threshold.
    cells=set(map(tuple,np.argwhere(~a)))
    sizes=[]
    while cells:
        x,y=cells.pop()
        pending=[(x,y)]
        size=0
        edge=False
        while pending:
            x,y=pending.pop()
            if x in (0,59) or y in (0,59):edge=True
            size+=1
            for q in ((x,y+1),(x,y-1),(x-1,y),(x+1,y)):
                if q in cells:
                    cells.remove(q)
                    pending.append(q)
        if not edge:sizes.append(size)
    return sorted(sizes,reverse=True)

idx={(s['id'],s['j']):i for i,s in enumerate(read(r/'references/signals.json'))}
def geometry(group,slot=1):
    masks=[]
    holes=[]
    for i in range(64):
        lin=read(r/group/f'{i:02}.json')['lineage']
        s=lin['signals'][slot]
        source=read(r/'references/scalars-v2'/f"{idx[s['id'],s['j']]}.json")
        a=np.array(source['layout']).reshape(60,60)>=lin['cut']['level']
        assert abs(a.mean()-lin['cut']['area'])<.01
        masks.append(a)
        if any(x>=180 for x in enclosed(a)):holes.append(i)
    a=np.asarray(masks,dtype=np.float32)
    flat=a.reshape(64,-1)
    joint=np.maximum.reduce([flat@np.rot90(view,turn,axes=(1,2)).reshape(64,-1).T
                             for view in [a,a[:,:,::-1]] for turn in range(4)])
    sizes=flat.sum(1)
    iou=joint/(sizes[:,None]+sizes[None,:]-joint)
    np.fill_diagonal(iou,0)
    print(group,'holes >=5%',len(holes),holes,'IoU',round(float(np.median(iou.max(1))),3))
    print('same shape',[(int(i),int(j),round(float(iou[i,j]),3)) for i,j in zip(*np.where(np.triu(iou,1)>=.85))][:16])

def appearance(group):
    v=e.features(group)
    sets=[f'best-1730-{i}' for i in range(3)]
    library=np.concatenate([e.features(s) for s in sets])
    sim=e.similarities(np.concatenate([v,library]))[:64]
    close=sim[:,64:].argmax(1)
    twins=sim[:,64:].max(1)
    keys=[f'{sets[k//64]}/{k%64:02}' for k in close]
    def med(x):return round(float(np.median(x)),4)
    print(group,'nearest within',med(sim[:,:64].max(1)),'to 1730',med(twins))
    print('highest likeness',[(int(i),keys[i],round(float(twins[i]),3)) for i in np.argsort(-twins)[:6]])
    print('nearest methods',Counter(read(r/(key+'.json'))['lineage'].get('experiment','free') for key in keys).most_common(5))
    if not (e.saved/'shadows'/(group+'.json')).exists():return
    print('dark spread',med([q['spread'] for q in read(e.saved/'shadows'/(group+'.json'))]),
          'broad hues',sum(read(e.saved/'color-scale'/group/f'{i}.json')['block']>=.05 for i in range(64)))
if __name__=='__main__':
    for group in sys.argv[1:] or ['penumbraOpen','penumbraLit']:
        appearance(group)
    if len(sys.argv)==1:
        vote('penumbra')
        geometry('penumbraOpen')
        geometry('palisadeNew')
        geometry('damaskOpen')
