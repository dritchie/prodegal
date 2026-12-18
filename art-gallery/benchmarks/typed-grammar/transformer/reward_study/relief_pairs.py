from relief import *
import subprocess,zipfile,io
from PIL import Image
dest=out/'lighting'
dest.mkdir(exist_ok=True)
todo={}
for x in data:
    if x['source']!='Authored generator' or not x['a'] or x['b'] or x['key'].startswith('studies/'):continue
    path=sources[x['key'].split('/')[-1]]
    f=root.parents[1]/path
    if not f.exists():f=Path(os.environ['POOL'])/path
    obj=read(f)
    g=obj.get('genome',obj)
    if g['version']==2 and any(l.get('treatment')=='relief' for l in g['layers']):
        todo[x['key']]=g
print(len(todo),flush=True)
(dest/'todo.json').write_text(json.dumps(todo))
subprocess.run(['node','relief_pairs.mjs',dest],check=True)
kept=[]
with zipfile.ZipFile(dest/'paired.zip','w') as archive:
    for i,k in enumerate(todo):
        if not (dest/f'{i}-1.rgb').exists():continue
        imgs=[Image.frombytes('RGBA',(192,192),(dest/f'{i}-{j}.rgb').read_bytes()).convert('RGB') for j in range(2)]
        a,b=[np.array(im,float) for im in imgs]
        err=abs(a-np.array(Image.open(root/(k+'.webp')).convert('RGB'))).mean()
        delta=abs(a-b).mean()
        if err>10 or delta<3:continue
        kept.append(dict(key=k,err=err,delta=delta))
        for j,im in enumerate(imgs):
            buf=io.BytesIO()
            im.save(buf,format='WEBP',lossless=True)
            archive.writestr(f'{i}-{j}.webp',buf.getvalue())
(dest/'kept.json').write_text(json.dumps(kept))
print(len(kept))
