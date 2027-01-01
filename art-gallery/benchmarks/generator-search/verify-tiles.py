"""Compare the three gallery pages with the original blind test.
Only unchanged works inherit an earlier critic's rating.
"""
import json
from pathlib import Path
from PIL import Image

root=Path('../../dist/atelier/runs')
def read(path):
 return json.loads(path.read_text())

def verify():
 changed=[]
 for page in range(3):
  for i in range(64):
   if (root/'STOP').exists():raise SystemExit(2)
   old,new=[root/f'best-{v}-{page}'/f'{i:02}.png' for v in [1434,1439]]
   a,b=[read(p.with_suffix('.json')) for p in (old,new)]
   slot=b['lineage']['gallery']
   assert slot['revision']==1439 and slot['index']==i and slot['page']==page
   slot['revision']=1434
   if a==b:
    assert new.read_bytes()==old.read_bytes(),new
   else:
    assert (page,i)==(2,9)
    fit=b['lineage'].pop('tileFit')
    assert fit=={'from':3,'to':4}
    t=b['images'][0]['field']
    assert t['symmetry']['mode']=='dihedral' and t['a']['op']=='tiles'
    assert t['a']['gridSize']==fit['to']
    t['a']['gridSize']=fit['from']
    # Color fitting follows the grid change. Measure the same palette
    # algorithm on each input and check its replay in best-test.mjs.
    for graph in [a,b]:
     assert graph['images'][0]['colors']==graph['colorPalette']['colors']
     graph['images'][0].pop('colors')
     for k in ['colors','lch']:graph['colorPalette'].pop(k)
     graph['lineage'].pop('hueSplits',None)
    assert a==b
    changed.append([page,i])
   with Image.open(new) as im:
    assert im.size==(900,900)
    assert any(lo!=hi for lo,hi in im.convert('RGB').getextrema()),new
 assert changed==[[2,9]]
 print('191 exact replays, one tile correction, no constant images.')

def record():
 check=read(root/'comparison-1439/maintenance.json')
 assert check['notes'] and isinstance(check['strong'],bool) and isinstance(check['novel'],bool)
 assert not check['novel'] or check['strong']
 for page in range(3):
  source=f'best-1434-{page}'
  row=read(root/source/'review.json')
  row['source']=source
  row['notes']='Independent review of the unchanged works on '+source+'. '+row['notes']
  if page==2:
   row['notes']+=' The observation on 09 refers to the original. Independent review of its replacement follows. '+check['notes']
   for k in ['strong','novel']:
    row[k]=sorted((set(row[k])-{9})|({9} if check[k] else set()))
  dest=root/f'best-1439-{page}'/'review.json'
  if dest.exists():assert read(dest)==row
  else:
   tmp=dest.with_suffix('.tmp')
   tmp.write_text(json.dumps(row,indent=2))
   tmp.replace(dest)

if __name__=='__main__':
 import sys
 verify()
 if sys.argv[1:]==['--record']:record()
