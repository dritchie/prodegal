"""Hide both the side label and the generator behind each individual work."""
import json, os, random, sys
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[2]/'dist/atelier/runs'
def prepare(revision,page,seed):
    parent=root/f'comparison-{revision}'/str(page)
    out=parent/'mixed'
    out.mkdir(exist_ok=True)
    order=json.loads((parent/'order.json').read_text())
    rng=random.Random(seed+page)
    deck=[]
    pools={s:rng.sample(range(64),64) for s in order}
    for start in range(0,128,32):
        labels=list('AB'*16)
        rng.shuffle(labels)
        panel=Image.new('RGB',(8*202,4*202),(23,23,21))
        for j,s in enumerate(labels):
            if (root/'STOP').exists():raise SystemExit(2)
            i=pools[s].pop()
            deck.append([s,i])
            source=parent/s/f'{i:02}.png'
            dest=out/f'{start+j:03}.png'
            if not dest.exists():os.link(source,dest)
            assert dest.samefile(source)
            with Image.open(dest) as im:
                assert im.size==(900,900)
                panel.paste(im.convert('RGB').resize((200,200),Image.Resampling.LANCZOS),(202*(j%8),202*(j//8)))
        file=out/f'panel-{start:03}.jpg'
        panel.save(file.with_suffix('.tmp'),'JPEG',quality=95)
        file.with_suffix('.tmp').replace(file)
    assert len(set(map(tuple,deck)))==128
    save(parent/'mixed-order.json',deck)
def save(p,data):
    if p.exists():assert json.loads(p.read_text())==data
    else:
        tmp=p.with_suffix('.tmp')
        tmp.write_text(json.dumps(data,indent=2))
        tmp.replace(p)
def score(revision,page):
    parent=root/f'comparison-{revision}'/str(page)
    order=json.loads((parent/'order.json').read_text())
    deck=json.loads((parent/'mixed-order.json').read_text())
    v=json.load(sys.stdin)
    assert set(v['novel'])<=set(v['strong'])<=set(range(128))
    assert v['notes'] and len(deck)==128
    for k in ['strong','novel']:assert len(v[k])==len(set(v[k]))
    out={}
    for s,run in order.items():
        out[run]={k:sorted(deck[i][1] for i in v[k] if deck[i][0]==s) for k in ['strong','novel']}
        print(run,*(len(a) for a in out[run].values()))
    save(parent/'mixed-review.json',dict(raw=v,results=out))
if __name__=='__main__':
    if len(sys.argv)==4:prepare(*map(int,sys.argv[1:]))
    else:score(*map(int,sys.argv[1:]))
