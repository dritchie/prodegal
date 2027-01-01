"""Build comparison sheets, protocol and replay links from the native study outputs."""
import json,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from collections import Counter
root=Path(__file__).resolve().parents[2]/'dist/atelier/runs'
out=root/'routing'
out.mkdir(exist_ok=True)
def save(path,obj):
 path.with_suffix('.part').write_text(json.dumps(obj,indent=1))
 path.with_suffix('.part').replace(path)
def table(side,i):
 return root/('signal'+side)/f'{i:02}'
images=[]
for i in range(64):
 gs=[json.loads(table(side,i).with_suffix('.json').read_text()) for side in 'AB']
 a,b=[g['lineage'] for g in gs]
 assert a['signals']==b['signals'] and a['mode']==b['mode'] and a['label']!=b['label']
 assert gs[0]['colorPalette']==gs[1]['colorPalette']
 images.append(dict(id=i,mode=a['mode'],transport=a['transport'],labels=[a['label'],b['label']],fields=a['signals']))
for block in range(4):
 sheet=Image.new('RGB',(4*460,4*254),'#161616')
 d=ImageDraw.Draw(sheet)
 font=ImageFont.load_default(size=16)
 for k in range(16):
  i=block*16+k
  x,y=k%4*460,k//4*254
  for j,side in enumerate('AB'):
   with Image.open(table(side,i).with_suffix('.png')) as im:
    assert im.size==(900,900)
    sheet.paste(im.convert('RGB').resize((220,220),Image.Resampling.LANCZOS),(x+j*222,y))
   d.text((x+j*222,y+222),f'{i:02}{side}',fill='white',font=font)
 sheet.save(out/f'sheet{block}.jpg',quality=94)
save(out/'pairs.json',images)
print(Counter((r['mode'],r['labels'][0]) for r in images))
