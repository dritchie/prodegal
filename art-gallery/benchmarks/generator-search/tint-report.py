"""Verify the terminal paint intervention and shuffle matched sides for review."""
import os,subprocess,json,random
from PIL import Image
from hue_counts import root,stats
p=root/'tintStudy'
out=p/'blind'
out.mkdir(exist_ok=True)
refs=json.loads(subprocess.check_output(['node','--input-type=module','-e','import {candidates} from "./tint-study.mjs";console.log(JSON.stringify(candidates().map(x=>x.id)))']))
sides=list('AB'*32)
random.Random(12317).shuffle(sides)
pairs=[]
control=root/'tintOriginal'
control.mkdir(exist_ok=True)
for i,(ref,side) in enumerate(zip(refs,sides)):
 if (root/'STOP').exists():raise SystemExit(2)
 paths=[root/(ref+'.png'),p/f'{i:02}.png']
 graphs=[json.loads(q.with_suffix('.json').read_text()) for q in paths]
 for g in graphs:
  del g['images'][0]['colors'],g['colorPalette'],g['lineage']
 assert graphs[0]==graphs[1]
 for letter,q in [('A',paths[int(side!='A')]),('B',paths[int(side!='B')]),('base',paths[0])]:
  dest=(out/f'{i:02}-{letter}.png' if letter!='base' else control/f'{i:02}.png')
  if not dest.exists():os.link(q,dest)
  assert os.path.samefile(q,dest)
  with Image.open(dest) as im:
   assert im.size==(900,900)
   im.verify()
 pairs.append(dict(original=side,ref=ref))
for start in range(0,64,16):
 dest=out/f'{start:02}.jpg'
 if dest.exists():continue
 if (root/'STOP').exists():raise SystemExit(2)
 files=[str(out/f'{i:02}-{k}.png') for i in range(start,start+16) for k in 'AB']
 temp=dest.with_suffix('.part.jpg')
 subprocess.run(['montage',*files,'-tile','8x4','-geometry','192x192+2+2','-background','#151513',str(temp)],check=True)
 temp.replace(dest)
(p/'pairs.json').write_text(json.dumps(pairs))
stats('tintOriginal')
stats('tintStudy')
