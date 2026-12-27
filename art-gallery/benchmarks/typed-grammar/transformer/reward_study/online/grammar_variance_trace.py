"""Record constrained actions for the exact native epoch-9 draws. Run in keeper12088."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path('../../..').resolve()))
import number_eval as ev
from number_eval import *
from types import SimpleNamespace
d=Path('variance')
d.mkdir(exist_ok=True)
src=Path('../epoch9-loaded')
root=Path('../../training/mixture-v1')
def load9():
    ck=torch.load(root/'epoch-09.pt',map_location='cpu',weights_only=True)
    model=Network('mixture',**ck['config']['model']).cuda().eval()
    model.load_state_dict(ck['model'])
    return model
if __name__=='__main__':
    model=load9()
    schema=json.loads((root/'schema.json').read_bytes())
    data=SimpleNamespace(schema=schema,vocab=schema['vocab'])
    old=json.loads((src/'raw.json').read_bytes())
    ids={v:i for i,v in enumerate(data.vocab)}
    original=ev.ask
    def trace(proc,row):
        global state
        if 'actions' in row:
            for i,(r,x) in enumerate(zip(state,row['actions'])):
                if isinstance(r,list):hist[i].append((ids[x],0.,r))
                elif r and 'k' in r:hist[i].append((2,values.pop(0),[]))
            assert not values
        state=original(proc,row)
        return state
    def physical_trace(x,s):
        values.append(x)
        return physical(x,s)
    ev.ask=trace
    ev.physical=physical_trace
    values=[]
    torch.manual_seed(927401)
    with bridge() as js,torch.autocast('cuda',dtype=torch.bfloat16):
        for j in range(4):
            hist=[[] for _ in range(64)]
            rows=generate(model,data,js,64,2560)
            assert rows==old[j*64:j*64+64],j
            assert all(len(h)==r['length'] for h,r in zip(hist,rows))
            with gzip.open(d/f'{j}.gz','wt') as out:json.dump(hist,out)
            print('matched',j,time.ctime())
