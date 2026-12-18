from pathlib import Path
import json,os,zipfile,io,hashlib
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
dist=Path(__file__).resolve().parents[3]/'dist'
root=dist/'graph-training/rloo'
pool=Path(os.environ['POOL'])
variants='gallery0 gallery4 gallery11 gallery12 archive2 archive10 archive14 legacy3 legacy8 legacy11 grammar3 grammar24 grammar26 epoch101 epoch1020 early10 early31 middle7 late2 late13'.split()
def read(p):
    return json.loads(p.read_text())
if __name__=='__main__':
    excluded={read(root/f'studies/{g}.json')['source'] for g in variants}
    candidates={}
    for g in read(root/'follow.json')['galleries']:
        step=g['step']
        if step>2900:continue
        for i,r in enumerate(g['rows']):
            if r['stage']=='rendered':
                key=f'{step}-{i}'
                candidates['rl'+key]=(root/(key+'.webp'),f'graph-training/rloo/programs/{key}.json')
    for i in range(1,301):
        candidates['grammar'+str(i)]=(dist/f'type-only/{i}.webp',f'type-only/{i}.json')
    for folder in ['aesthetic-review']+['generator-search/iterations/'+str(k) for k in [8,37,60,90,200,400,600,800,999,1100,1174]]:
        for path in sorted((dist/folder/'images').glob('*.png')):
            candidates[path.stem]=(path,folder+'/programs/'+path.stem+'.json')
    for path in sorted(pool.glob('gallery*.rgb')):
        candidates[path.stem]=(path,path.stem+'.json')
    def make(k):
        path,source=candidates[k]
        if source in excluded or not path.exists() or not (dist/source).exists() and not (pool/source).exists():return
        im=Image.frombytes('RGBA',(192,192),path.read_bytes()) if path.suffix=='.rgb' else Image.open(path)
        im=im.convert('RGB').resize((192,192),Image.Resampling.LANCZOS)
        if max(high-low for low,high in im.getextrema())<35:return
        buf=io.BytesIO()
        im.save(buf,format='WEBP',lossless=True,method=1)
        return k,source,buf.getvalue()
    seen=set()
    sources={}
    with ThreadPoolExecutor(6) as workers,zipfile.ZipFile(pool/'images.zip','w') as z:
        for item in workers.map(make,candidates):
            if not item:continue
            k,source,data=item
            digest=hashlib.sha256(data).digest()
            if digest in seen:continue
            seen.add(digest)
            z.writestr(k,data)
            sources[k]=source
    (pool/'sources.json').write_text(json.dumps(sources))
    print(len(sources))
