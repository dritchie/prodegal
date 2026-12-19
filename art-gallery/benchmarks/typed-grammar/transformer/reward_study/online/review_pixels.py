"""Render selected decoded graphs for comparison only, keeping scoring inputs intact."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import subprocess,json,hashlib
from PIL import Image
def render(items,dest):
    dest.mkdir(exist_ok=True)
    def one(item):
        key,graph=item
        path=dest/(key+'.webp')
        if path.exists() and Image.open(path).size==(900,900):return
        raw=subprocess.run(['node',str(Path(__file__).with_suffix('.mjs')),'900'],input=json.dumps(graph).encode(),stdout=subprocess.PIPE,check=True,timeout=480).stdout
        im=Image.frombytes('RGBA',(900,900),raw).convert('RGB')
        im.save(path,lossless=True,method=1)
    with ThreadPoolExecutor(4) as pool:
        for i,_ in enumerate(pool.map(one,items),1):
            if i%20==0:print(i,flush=True)
if __name__=='__main__':
    d=Path('online/blind525')
    out=Path('../../../../dist/graph-training/rloo/online-blind525')
    graphs=json.loads((d/'graphs.json').read_text())
    req=json.loads((d/'request.json').read_text())
    keys=[Path(k).name for g in json.loads((out/'groups.json').read_text()) for k in g['images']]
    assert len(keys)==len(graphs)==len(req)==160
    assert all(g['index']==r['index'] for g,r in zip(graphs,req))
    render([(k,g['graph']) for k,g in zip(keys,graphs)],out/'detail')

def prepare_details(d,out,plan,manifest,blind=False):
    """Replay selected programs with the exact original decoder indices."""
    cache={}
    requests=[]
    keys=[]
    for g,m in zip(plan,manifest,strict=True):
        for name,key in zip(g['files'],m['images'],strict=True):
            f=d/name
            b,i=f.name.rsplit('-',1)
            i=int(i)
            batch=f.parent/((b if blind else 'batch-'+b)+'.json')
            if batch not in cache:cache[batch]=json.loads(batch.read_text())
            data=cache[batch]
            if blind:
                index=data['start']+i
            else:
                index=data['rows'][i]['index']
            requests.append(dict(temp=1,index=index,ids=data['ids'][i]))
            keys.append(Path(key).name)
    raw=subprocess.run(['python3','../../../title-lora/cuda/remote.py',
        'cd ~/prodegal; tools/node-v22.16.0-linux-x64/bin/node src/rloo.rWm79o/evaluate.mjs rollout'],
        input=(json.dumps(requests)+'\n').encode(),stdout=subprocess.PIPE,check=True).stdout
    graphs=json.loads(raw)
    assert len(graphs)==len(keys) and all(g['index']==r['index'] for g,r in zip(graphs,requests))
    render([(k,g['graph']) for k,g in zip(keys,graphs)],out/'detail')
    for m in manifest:
        m['resolution']=900
        m['detail']=True
        m['detailHashes']=[hashlib.sha256((out/'detail'/(Path(key).name+'.webp')).read_bytes()).hexdigest() for key in m['images']]
