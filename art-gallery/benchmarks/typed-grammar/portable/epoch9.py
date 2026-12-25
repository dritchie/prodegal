"""Fixed unranked sample, with native renders and all failed attempts retained."""
from number_eval import *
from PIL import Image
from types import SimpleNamespace
root=Path('training/mixture-v1')
out=Path('scratch/epoch9-loaded')
out.mkdir(parents=True,exist_ok=True)
def sample():
    ck=torch.load(root/'epoch-09.pt',map_location='cpu',weights_only=True)
    assert len(ck['history'])==9
    assert ck['config']['schema_sha256']==hashlib.sha256((root/'schema.json').read_bytes()).hexdigest()
    schema=json.loads((root/'schema.json').read_bytes())
    d=SimpleNamespace(schema=schema,vocab=schema['vocab'])
    model=Network('mixture',**ck['config']['model']).cuda().eval()
    model.load_state_dict(ck["model"],strict=True)
    assert torch.equal(model.embed.weight.cpu(),ck["model"]["embed.weight"])
    rows=[]
    torch.manual_seed(927401)
    with bridge() as js,torch.autocast('cuda',dtype=torch.bfloat16):
        for j in range(4):
            rows.extend(generate(model,d,js,64,ck['config']['model']['context']))
            print('sampled',len(rows),flush=True)
    save(out/'raw.json',rows)

def render(ids):
    try:
        raw=subprocess.run([sys.executable,here/'number_pixels.py','900'],
            input=json.dumps([rows[i]['g'] for i in ids]).encode(),stdout=-1,stderr=-1,timeout=200,check=True).stdout
        imgs=np.frombuffer(raw,np.uint8).reshape(len(ids),900,900,3)
    except (ValueError,subprocess.SubprocessError) as exc:
        print('retry',ids,str(exc),str(getattr(exc,'stderr',b''))[-300:],flush=True)
        if len(ids)==1:
            rows[ids[0]]['error']=type(exc).__name__
            return
        mid=len(ids)//2
        render(ids[:mid]);render(ids[mid:])
        return
    for i,x in zip(ids,imgs):
        rows[i]['solid']=bool((x==x[0,0]).all())
        rows[i]['image']=str(i)+'.png'
        im=Image.fromarray(x)
        im.save(out/rows[i]['image'],compress_level=2)
        im.resize((300,300),Image.Resampling.LANCZOS).save(out/f't{i}.webp',quality=90)
if not (out/'raw.json').exists():sample()
rows=json.loads((out/'raw.json').read_bytes())
if (out/'draws.json').exists():rows=json.loads((out/'draws.json').read_bytes())
ids=[i for i,r in enumerate(rows) if 'g' in r and 'image' not in r]
for j in range(0,len(ids),32):
    render(ids[j:j+32])
    save(out/'draws.json',rows)
    print('rendered',sum('image' in r for r in rows),flush=True)
assert all('image' in r or 'error' in r for r in rows)
print('complete',flush=True)
