"""Create a held-out checkpoint test. Run from reward_study after blind_draw.py."""
import json,hashlib
from pathlib import Path
import numpy as np
from PIL import Image

import argparse,subprocess,shlex,sys,os
parser=argparse.ArgumentParser()
parser.add_argument('target',type=int,nargs='?',default=275)
parser.add_argument('--adaptive',action='store_true',help='Separate follow-up to an existing blind study')
parser.add_argument('--dry-run',action='store_true')
parser.add_argument('--quotas',type=int,nargs=4,metavar=('NEITHER','HYPER','WALL','BOTH'))
parser.add_argument('--refill',help='Command to generate and sync one batch pair. Receives target and batch number.')
args=parser.parse_args()
if not args.dry_run and args.refill is None and 'BLIND_RUN' in os.environ:
    args.refill=shlex.join([sys.executable,'online/refill.py'])
target=args.target
assert target>0
study=('adaptive' if args.adaptive else 'blind')+str(target)
d=Path(f'online/{study}')
root=Path('../../../../dist/graph-training/rloo')
out=root/f'online-{study}'
if not args.dry_run:
    if (out/'results.json').exists():raise FileExistsError('Completed ballot')
    out.mkdir(exist_ok=True)
prior={k.split('/')[-1] for i in range(7) for g in json.loads((root/f'online-{i:02}/groups.json').read_text()) for k in g['images']}
if target==525:
    prior.update(k.split('/')[-1] for g in json.loads((root/'online-blind275/groups.json').read_text()) for k in g['images'])
    prior.update(hashlib.sha256(Image.open(f).convert('RGB').tobytes()).hexdigest()[:20] for f in (root/'online-07').glob('*.webp'))
if target not in (275,525):
    prior.update(hashlib.sha256(Image.open(f).convert('RGB').tobytes()).hexdigest()[:20] for f in root.glob('online-[0-9]*/*.webp') if '-' in f.stem)
    for prior_file in root.glob('online-*/groups.json'):
        if prior_file.parent!=out or args.dry_run:
            prior.update(k.split('/')[-1] for g in json.loads(prior_file.read_text()) for k in g['images'])
batch_count=3
while all((d/f'{step}-{batch_count}.npz').exists() for step in (0,target)):
    batch_count+=1
while True:
    names=[]
    digests=[]
    sig=[]
    pol=[]
    for step in (0,target):
        for b in range(batch_count):
            z=np.load(d/f'{step}-{b}.npz')
            sig.extend(z['sig'])
            digests.extend(z['hashes'].tolist())
            names.extend(f'{step}-{b}-{i}' for i in z['valid'])
            pol.extend([step]*len(z['valid']))
    sig=np.array(sig,dtype=float)
    pol=np.array(pol)
    proto=np.load(next(Path('online/round1/rloo.rWm79o/styles').glob('*.npz')))
    text=proto['text'].mean(1)
    style=(sig@(text/np.linalg.norm(text,axis=1,keepdims=True)).T).argmax(1)
    for step in (0,target):print(step,np.bincount(style[pol==step]))
    rng=np.random.default_rng(813000+target)
    free=np.ones(len(sig),bool)
    assert len(names)==len(digests)
    from collections import Counter
    counts=Counter(digests)
    free &= np.array([h not in prior and counts[h]==1 for h in digests])
    print('excluded',sum(~free))
    from adaptive import families,select
    flags=families(d,names)
    quotas=args.quotas or [30,5,5,0]
    if sum(quotas)!=40 or any(q<0 for q in quotas):
        parser.error('Family quotas must be nonnegative integers totaling 40')
    for step in (0,target):
        print(step,'eligible by family and style',np.bincount(5*flags[free&(pol==step)]+style[free&(pol==step)],minlength=20).reshape(4,5))
    groups=select(rng,free,sig,pol,style,flags,target,quotas)
    if groups is not None:break
    if not args.refill or batch_count>=min(100,target):
        raise SystemExit(f'No balanced match in {batch_count} batches per policy. Supply --refill or expand pool.')
    subprocess.run([*shlex.split(args.refill),str(target),str(batch_count)],check=True,env=dict(os.environ,BLIND_STUDY=study))
    before=batch_count
    while all((d/f'{step}-{batch_count}.npz').exists() for step in (0,target)):
        batch_count+=1
    if before==batch_count:raise RuntimeError('Refill returned no complete batch pair')
assert np.all(np.bincount(style[np.array(groups)[:,0]],minlength=5)==8)
assert len(set(np.ravel(groups)))==160
assert all(len(set(flags[g]))==len(set(style[g]))==1 and (pol[g]==target).sum()==2 for g in groups)
assert np.bincount(flags[np.array(groups)[:,0]],minlength=4).tolist()==quotas
print('Matched 40 groups',quotas,'styles',np.bincount(style[np.array(groups)[:,0]],minlength=5))
if args.dry_run:raise SystemExit
# Additional batches can be synchronized as metadata only until selection.
missing=[names[i]+'.webp' for i in np.ravel(groups) if not (d/(names[i]+'.webp')).exists()]
if missing:
    cmd='cd prodegal/'+shlex.quote(os.environ['BLIND_RUN'])+' && '+shlex.join(['tar','cf','-',*missing])
    with subprocess.Popen([sys.executable,'../../../title-lora/cuda/remote.py',cmd],stdout=subprocess.PIPE) as transfer:
        subprocess.run(['tar','xf','-','-C',d],stdin=transfer.stdout,check=True)
        if transfer.wait():raise SystemExit('Image transfer failed')
# Independent presentation order with balanced positions.
orders=[]
for _ in range(20):
    a=rng.permutation([0,0,target,target])
    orders.extend([a,target-a])
rng.shuffle(orders)
manifest=[]
key=[]
sheet=Image.new('RGB',(1000,680),'#292929')
seen=set()
for j,(g,order) in enumerate(zip(groups,orders,strict=True)):
    imgs=[]
    files=[]
    for i,s in enumerate(order):
        k=int(rng.choice([n for n in g if pol[n]==s]))
        g.remove(k)
        files.append(names[k])
        f=d/(names[k]+'.webp')
        im=Image.open(f).convert('RGB')
        h=hashlib.sha256(im.tobytes()).hexdigest()[:20]
        assert h==digests[k] and h not in seen|prior
        seen.add(h)
        (out/(h+'.webp')).write_bytes(f.read_bytes())
        imgs.append(out.name+'/'+h)
        sheet.paste(im.resize((59,59)),(j%4*250+i*60,j//4*68))
    manifest.append(dict(family=f'{study}-{j+1}',images=imgs,prompt=False,askKeep=True))
    key.append(dict(files=files,mapping=int(flags[k]),style=int(style[k]),current=(order==target).tolist()))
assert len(seen)==160 and (np.array(orders).sum(0)==20*target).all()
(d/'plan.json').write_text(json.dumps(key))
if target not in (275,525) or not (out/'groups.json').exists():
    if target in (250,500,750):
        for m in manifest:m['ranking']='tiers'
    from review_pixels import prepare_details
    prepare_details(d,out,key,manifest,blind=True)
    from full_features import extract
    extract(d,out/'detail',[Path(k).name for m in manifest for k in m['images']])
(out/'groups.json').write_text(json.dumps(manifest))
sheet.save(d/'sheet.jpg',quality=94)
