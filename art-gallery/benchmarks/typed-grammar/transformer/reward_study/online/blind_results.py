"""Validate and unblind the ballot, then refit after evaluating frozen predictions."""
from pathlib import Path
import json, hashlib, math
from collections import Counter
from PIL import Image
root=Path('../../../../dist/graph-training/rloo')
import sys
target=int(sys.argv[1]) if len(sys.argv)>1 else 275
assert target>0
if '--mixture-pilot' in sys.argv:
    from grammar_pilot_trends import report
    report()
    raise SystemExit
if '--direct' in sys.argv:
    from direct_results import run
    run(True)
    raise SystemExit
if '--audit' in sys.argv:
    from keeper_checkpoint_audit import report
    report()
    raise SystemExit
if '--keeper' in sys.argv:
    from keeper_e10_blind import freeze
    assert int(sys.argv[1])>0
    freeze(voted=True)
    raise SystemExit
if '--dual' in sys.argv:
    assert int(sys.argv[1]) in (250,500,750)
    from dual_review import freeze
    freeze(voted=True)
    raise SystemExit
study=('adaptive' if '--adaptive' in sys.argv else 'blind')+str(target)
d=Path(f'online/{study}')
out=root/f'online-{study}'
read=lambda p:json.loads(p.read_text())
if study in ('adaptive750','blind1000','blind1250'):
    from mixed_results import process
    import subprocess
    print(process(target,read(Path.home()/f'Downloads/artwork-round-{study}-tiers-40.json')))
    if target in (1000,1250):subprocess.run([sys.executable,'online/trends.py',str(target)],check=True)
    raise SystemExit
manifest=read(out/'groups.json')
tiered=manifest[0].get('ranking')=='tiers'
suffix='-tiers' if tiered else ''
v=read(Path.home()/f'Downloads/artwork-round-{study}{suffix}-40.json')
study_id=f'prodegal-online-round-{study}'
if tiered:
    from tiers import parse_tiers
    parse_tiers(v,manifest,study_id+'-tiers-v1')
else:
    assert v['study']==study_id
rows=[]
seen=set()
for i,(r,g,p) in enumerate(zip(v['votes'],read(out/'groups.json'),read(d/'plan.json'),strict=True),1):
    assert r['group']==i and g['family']==r['family']==f'{study}-{i}' and g['images']==r['images']
    if g.get('detail'):
        for key,digest in zip(g['images'],g['detailHashes'],strict=True):
            f=root/Path(key).parent/'detail'/(Path(key).name+'.webp')
            assert hashlib.sha256(f.read_bytes()).hexdigest()==digest
    a=g['images']
    c=p['current']
    assert len(a)==4 and sum(c)==2
    for k,f,s in zip(a,p['files'],c,strict=True):
        src=d/(f+'.webp')
        assert f.split('-')[0]==(str(target) if s else '0')
        assert k==out.name+'/'+hashlib.sha256(Image.open(src).convert('RGB').tobytes()).hexdigest()[:20]
        assert src.read_bytes()==(root/(k+'.webp')).read_bytes()
        seen.add(k)
    if tiered:
        rows.append(dict(number=i,images=a,current=c,style=p['style'],mapping=p['mapping'],
                         tiers=r['tiers'],keepers=r['keepers'],reason=r['reason']))
        continue
    b,w=r['best'],r['worst']
    if r['reason'] is None:
        assert b in a and w in a and b!=w and r['keepAsked']
    else:
        assert not b and not w and r['keep'] is None
    rows.append(dict(number=i,images=a,current=c,style=p['style'],best=b,worst=w,reason=r['reason'],keep=r['keep']))
assert len(rows)==40 and len(seen)==160
if tiered:
    import numpy as np,subprocess
    frozen=np.load(d/'predictions.npz')
    for name in ('review','rollout'):
        for row,scores in zip(rows,frozen[name].reshape(-1,4),strict=True):
            row[name]=scores.tolist()
    # Four cross-policy comparisons per ranked set. Keep actual ties explicit.
    counts=Counter()
    for row in rows:
        if row['tiers'] is None:continue
        t=row['tiers']
        for a,cur in enumerate(row['current']):
            if not cur:continue
            for b,other in enumerate(row['current']):
                if not other:counts['win' if t[a]<t[b] else 'loss' if t[a]>t[b] else 'tie']+=1
    print('Cross-policy comparisons',counts)
    (out/'results.json').write_text(json.dumps(rows))
    subprocess.run([sys.executable,'online/trends.py',str(target)],check=True)
    raise SystemExit
for t in [None,*range(5)]:
    sub=[r for r in rows if t is None or r['style']==t]
    ranks=[r for r in sub if r['best']]
    def source(r,k):return r['current'][r['images'].index(r[k])]
    print(t,Counter(r['reason'] for r in sub),Counter((source(r,'best'),source(r,'worst')) for r in ranks),Counter((source(r,'best'),r['keep']) for r in ranks))
    if t is None:
        n=len(ranks);x=sum(source(r,'best') for r in ranks)
        print(x,n,min(1,2*sum(math.comb(n,j) for j in range(min(x,n-x)+1))/2**n))
        z=1.96
        print([(x+z*z/2+s*z*math.sqrt(x*(n-x)/n+z*z/4))/(n+z*z) for s in [-1,1]])
identifier=study if study.startswith('adaptive') else target
frozen=Path(f'online/feedback/predictions-{identifier}.npz')
if frozen.exists():
    import numpy as np
    with np.load(frozen) as predictions:
        for name in ('baseline','updated'):
            for row,scores in zip(rows,predictions[name].reshape(-1,4),strict=True):
                row[name]=((-scores).argsort().argsort()+1).tolist()
(out/'results.json').write_text(json.dumps(rows))

# Evaluate against earlier labels before allowing this ballot into the next head.
if target>=775:
    import subprocess
    subprocess.run([sys.executable,'online/refit_feedback.py'],check=True)
if target>=1525:
    subprocess.run([sys.executable,'online/trends.py',str(target)],check=True)
