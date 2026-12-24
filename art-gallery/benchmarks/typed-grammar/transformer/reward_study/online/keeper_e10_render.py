"""Render native images ahead of review. Publish in sample order, never speed order."""
from keeper_e10_draw import d,out,sp,json
from PIL import Image
import hashlib
def save(path,value):
    temp=path.with_suffix('.part')
    temp.write_text(json.dumps(value,separators=(',',':')))
    temp.replace(path)
def render(n,row,*,d=d,out=out,thumbnail=True):
    cache=d/f'render-{n}.json'
    if cache.exists():return json.loads(cache.read_text())
    info=dict(id=n,status=row['stage'])
    if row['stage']=='ready':
        try:
            raw=sp.run(['node','online/review_pixels.mjs','900'],input=json.dumps(row['graph']).encode(),stdout=sp.PIPE,stderr=sp.PIPE,check=True,timeout=420).stdout
            assert len(raw)==900*900*4
            im=Image.frombytes('RGBA',(900,900),raw).convert('RGB')
            name=f'{n}.webp'
            im.save(out/name,'WEBP',lossless=True,method=1)
            if thumbnail:im.resize((240,240),Image.Resampling.LANCZOS).save(out/f'{n}-s.webp','WEBP',quality=90,method=2)
            info.update(status='ok',sha=hashlib.sha256((out/name).read_bytes()).hexdigest())
        except (sp.SubprocessError,ValueError,AssertionError) as exc:
            info.update(status='failed',error=str(exc)[:200])
    save(cache,info)
    return info
