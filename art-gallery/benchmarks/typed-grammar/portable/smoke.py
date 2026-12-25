"""Check an actual token batch and an optimizer/checkpoint round trip, without touching a run."""
import hashlib,json,sys,tempfile
from pathlib import Path
import torch
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'transformer'))
from model import Model,CONFIG
root=Path(sys.argv[1])
m=json.loads((root/'manifest.json').read_text())
v=json.loads((root/'vocab.json').read_text())
assert hashlib.sha256((root/'vocab.json').read_bytes()).hexdigest()==m['vocabulary']
item=next(f for f in m['files'] if f['split']=='train')
data=(root/(item['stem']+'.bin')).read_bytes()
assert hashlib.sha256(data).hexdigest()==item['bin']
tokens=torch.frombuffer(bytearray(data),dtype=torch.int16).long()
assert tokens[0].item()==v.index('bos') and tokens[-1].item()==v.index('end')
torch.set_num_threads(2)
config=dict(CONFIG,vocab=len(v),context=max(CONFIG['context'],(m['all']['max']+15)//16*16))
model=Model(**config)
opt=torch.optim.AdamW(model.parameters())
x=tokens[:65]
loss=torch.nn.functional.cross_entropy(model(x[:-1].unsqueeze(0))[0],x[1:])
assert torch.isfinite(loss)
loss.backward()
opt.step()
with tempfile.TemporaryDirectory() as folder:
    file=Path(folder)/'latest.pt'
    torch.save(dict(model=model.state_dict(),opt=opt.state_dict()),file)
    ck=torch.load(file,weights_only=True,map_location='cpu')
    replica=Model(**config)
    replica.load_state_dict(ck['model'])
    newopt=torch.optim.AdamW(replica.parameters())
    newopt.load_state_dict(ck['opt'])
    assert torch.equal(replica(x[None]),model(x[None]))
    assert newopt.state[next(replica.parameters())]['step'].item()==1
print('CPU checkpoint smoke passed',config)
