"""Stage the matched construction comparisons separately from the iteration browser."""
import json,sys
from pathlib import Path
from PIL import Image
from style_report import study,config
from style_metrics import path,bank

def build(out, trials):
 folder=out/'pairs'
 folder.mkdir(exist_ok=True,parents=True)
 rows=[]
 for i in trials:
  parent=config(i)['detailBase']
  for a,b in zip(study(parent),study(i),strict=True):
   assert a['seed']==b['seed']
   if b['run']!=i:continue
   for r in (a,b):
    target=folder/(r['id']+'.webp')
    if not target.exists():
     with Image.open(path(r)) as im:im.save(target,quality=87,method=3)
   rows.append([i,parent,a['seed'],*[r[k] for r in (a,b) for k in ('id','artclip','nodes')]])
   if i in (1141,1142):
    # Identify the actual preset by matching the individual trial renders.
    presets=(1129,1130,1137,1139) if i==1141 else (1133,1134,1138,1140)
    labels=['Lit Ink','Soft Relief','Matte Relief','Bristle']
    rows[-1].append(next(label for run,label in zip(presets,labels)
                         if bank(run)[b['seed']]['sha256']==b['sha256']))
 template=Path(__file__).with_name('construction_review.html').read_text()
 (out/'constructions.html').write_text(template.replace('PAIRS_JSON',json.dumps(rows)))
 print(len(rows),'matched comparisons')

if __name__=='__main__':build(Path(sys.argv[1]),list(map(int,sys.argv[2:])))
