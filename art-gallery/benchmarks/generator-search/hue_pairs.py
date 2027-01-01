"""Reviewer sheets made only from full native PNGs. No color adjustments."""
from hue_counts import root,out,stats
from PIL import Image,ImageDraw,ImageFont
import json,random,sys
trial=sys.argv[1] if len(sys.argv)>1 else 'hueTrial'
stats(trial)
rng=random.Random(446 if trial=="hueTrial" else 879)
order=[False,True]*32
rng.shuffle(order)
rows=[]
def skeleton(g):
 if isinstance(g,dict):return {k:skeleton(v) for k,v in g.items() if k not in ('colorPalette','colorDesign','colors','hueSplits')}
 if isinstance(g,list):return list(map(skeleton,g))
 return g
def ramps(g):
 if isinstance(g,dict):
  if isinstance(g.get('colors'),list):yield g['colors']
  for k,v in g.items():
   if k!='colorPalette':yield from ramps(v)
 if isinstance(g,list):
  for v in g:yield from ramps(v)
font=ImageFont.load_default(size=15)
for block in range(4):
 sheet=Image.new('RGB',(4*440,4*242),'#242424')
 draw=ImageDraw.Draw(sheet)
 for k in range(16):
  i=16*block+k
  x,y=k%4*440,k//4*242
  paths=[root/r/f'{i:02}' for r in ('1356',trial)]
  a,b=[json.loads(p.with_suffix('.json').read_text()) for p in paths]
  assert skeleton(a)==skeleton(b)
  assert a['colorPalette']['latents']==b['colorPalette']['latents']
  assert list(ramps(a))!=list(ramps(b))
  rows.append(dict(id=i,method=b['lineage']['colorDesign'],new='A' if order[i] else 'B',before=list(ramps(a)),after=list(ramps(b))))
  if order[i]:paths.reverse()
  for j,path in enumerate(paths):
   with Image.open(path.with_suffix('.png')) as im:
    assert im.size==(900,900)
    sheet.paste(im.convert('RGB').resize((210,210),Image.Resampling.LANCZOS),(x+j*212,y))
   draw.text((x+j*212,y+211),f'{i:02}'+['A','B'][j],fill='white',font=font)
 sheet.save(out/f'{trial}-{block}.jpg',quality=96)
(out/f'{trial}-pairs.json').write_text(json.dumps(rows))
