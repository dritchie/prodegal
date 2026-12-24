"""Compare visible hue coverage in independent draws and an earlier blind ballot."""
from pathlib import Path
import numpy as np,json
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from keeper_e10_draw import d,out
from keeper_e10_render import save
from floor_live_moe import probabilities
def read(p):return json.loads(p.read_text())
def analyze(p):
    with Image.open(p) as im:
        x=np.asarray(im.convert('RGB').resize((96,96),Image.Resampling.BOX).convert('HSV'),float)
    h,s,v=x.reshape(-1,3).T
    h=h*360/255
    chroma=s*v/255**2
    def band(lo,hi,c=.075):return ((h>=lo)&(h<hi)&(chroma>=c)).mean()
    return [band(10,50),band(155,215),band(0,360),band(15,45,.12),band(165,205,.12),band(0,55,.05),band(145,225,.05),*np.histogram(h[chroma>=.075],bins=np.arange(0,361,30))[0]/len(h)]
def main():
    data={}
    model=dict(np.load(d/'versions/direct1750-3620/model.npz'))
    with ThreadPoolExecutor(6) as pool:
        for step in [0,1750,2500,3500,3620,3870,4120,4370,4620,4870,'votes']:
            if step=='votes':
                path=out/'blind-direct1750-3620-v2'
                r=read(path/'results.json')
                rows=[dict(name=a['file'],score=p,keep=a['keep'],policy=a['policy']) for a,p in zip(r['rows'],r['models'][19]['scores'])]
            else:
                path=d/'eval1000' if not step else out/f'floor-audit{step}'
                rows=[]
                for i in range(3):
                    z=np.load(path/f'0-{i}.npz' if not step else d/f'floor-audit{step}/features-{step+i}.npz')
                    for j,p in zip(z['valid'],probabilities(z['tips'],model)):
                        rows.append(dict(name=(f'0-{i}' if not step else str(step+i))+'-'+str(j),score=p))
                rows.sort(key=lambda a:-a['score'])
            for a,m in zip(rows,pool.map(analyze,[path/(a['name']+'.webp') for a in rows])):
                a['h']=m
            data[str(step)]=rows
            print(step,len(rows),flush=True)
    save(d/'palette4870.json',data)
if __name__=='__main__':main()

def report():
    import re,subprocess
    pos={op:args.index('palette') for op,args in read(out.parents[3]/'graph-tokens/vocab.json')['ops'] if 'palette' in args}
    data=read(d/'palette4870.json')
    for s,a in data.items():
        if s=='0':
            ids={}
            for b in range(3):
                for j,seq in enumerate(read(d/f'eval1000/0-{b}.json')['ids']):ids[f'0-{b}-{j}']=seq
            codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps([ids[x['name']] for x in a]).encode()))
        elif s=='votes':codes=[r['code'] for r in read(out/'blind-direct1750-3620-v2/results.json')['rows']]
        else:
            codes={r['name']:r['code'] for r in read(out/f'floor-audit{s}/data.json')['rows']}
            codes=[codes[x['name']] for x in a]
        for x,c in zip(a,codes,strict=True):
            x['p']=[int(v.split(',')[pos[k]]) for k,v in re.findall(r'=(\w+)\((.*)\)',c) if k in pos]
        p=[j for x in a for j in x['p']]
        print(s,len(a),sum(0 in x['p'] for x in a),sum(0 in x['p'] for x in a[:40]),np.bincount(p,minlength=8),sum(min(x['h'][:2])>=.05 and 0 in x['p'] for x in a))
    save(out/'palette4870.json',data)
if __name__=='__main__':report()
