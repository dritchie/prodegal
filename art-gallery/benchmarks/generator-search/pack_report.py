"""Preserve full programs in a ZIP while publishing compact viewer programs."""
from pathlib import Path
import json,zipfile,sys
root=Path('art-gallery/dist/generator-search');cache=Path('/private/tmp/prodegal-search/full-programs')
for d in (root/'iterations').iterdir():
 if sys.argv[1:] and d.name not in sys.argv[1:]:continue
 if not (d/'results.json').exists():continue
 saved=cache/d.name;saved.mkdir(parents=True,exist_ok=True)
 for p in (d/'programs').glob('*.json'):
  raw=p.read_text();g=json.loads(raw)
  if not (saved/p.name).exists():(saved/p.name).write_text(raw)
  g.get('genome',{}).get('generationTrace',{}).pop('steps',None)
  p.write_text(json.dumps(g,separators=(',',':')))
 with zipfile.ZipFile(d/'full-programs.zip','w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  for p in saved.glob('*.json'):z.write(p,p.name)
 for name in ['manifest.json','artclip-scores.json','results.json']:
  p=d/name;p.write_text(json.dumps(json.loads(p.read_text()),separators=(',',':')))
print('Site MiB:',round(sum(p.stat().st_size for p in Path('art-gallery/dist').rglob('*') if p.is_file())/2**20,2))
