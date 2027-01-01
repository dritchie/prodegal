"""Check the matched gallery against both independent comparisons."""
from pathlib import Path
import json
from PIL import Image
root=Path('../../dist/atelier/runs')
def verify():
 changed=[]
 for page in range(3):
  for i in range(64):
   if (root/'STOP').exists():raise SystemExit(2)
   old,new=[root/f'best-{v}-{page}'/f'{i:02}.png' for v in [1419,1421]]
   a,b=[json.loads(p.with_suffix('.json').read_text()) for p in (old,new)]
   slot=b['lineage']['gallery']
   assert slot['revision']==1421
   slot['revision']=1419
   if a==b:assert new.read_bytes()==old.read_bytes()
   else:
    assert (page,i)==(1,27)
    # In the separate level study the old palette is frozen. The integrated
    # replay fits the accent to the corrected contour before painting.
    study=json.loads((root/'isoTrial/02.json').read_text())
    assert b['lineage']['hueSplits'][0]['k']==1 and study['lineage']['hueSplits'][0]['k']==2
    assert b['lineage']['hueSplits'][0]['share']>.1
    for data in [b,study]:
     data['lineage'].pop('hueSplits')
     assert data['colorPalette']['colors']==data['images'][0]['colors']
     data['images'][0]['colors'].pop(1)
     for k in ('colors','lch'):data['colorPalette'][k].pop(1)
    assert b==study
    changed.append([page,i])
   with Image.open(new) as im:
    assert im.size==(900,900)
    assert any(lo!=hi for lo,hi in im.convert('RGB').getextrema()),new
 assert changed==[[1,27]]
 print('191 exact replays, one independently tested correction. No constant images.')
 return changed
if __name__=='__main__':verify()
