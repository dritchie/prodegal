"""Render each checked graph in a fresh, time-limited worker."""
import concurrent.futures, hashlib, json, pathlib, subprocess, sys
from PIL import Image, ImageStat
root=pathlib.Path(sys.argv[1] if len(sys.argv)>1 and sys.argv[1]!='pilot' else 'runs/graph15-v1')/('pilot-review' if 'pilot' in sys.argv else 'review')
rows=json.loads((root/'checks.json').read_text())
def render(r):
    if r['stage']!='ready':return
    r['stage']='render'
    try:
        raw=subprocess.run(['node','--max-old-space-size=512','src/graph15/render.mjs',str(root/(r['id']+'.json'))],
            timeout=20,capture_output=True,check=True).stdout
        if len(raw)!=192*192*4:raise ValueError('Bad pixel buffer')
        im=Image.frombytes('RGBA',(192,192),raw).convert('RGB')
        r['contrast']=round(ImageStat.Stat(im.convert('L')).stddev[0],2)
        r['hash']=hashlib.sha256(im.tobytes()).hexdigest()
        im.save(root/(r['id']+'.webp'),lossless=True)
        r['stage']='rendered'
    except (subprocess.SubprocessError,ValueError) as e:r['error']=type(e).__name__
with concurrent.futures.ThreadPoolExecutor(6) as pool:list(pool.map(render,rows))
(root/'review.json').write_text(json.dumps(rows))
from collections import Counter
for temp in [1,.85]:
    print(temp,Counter(r['stage'] for r in rows if r['temp']==temp))
