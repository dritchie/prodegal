"""Compact a copied Site for hosting; never mutate the research workspace.
Keep all measurements/configs and full graphs as compressed downloads. Preview
selection is consecutive by index, independent of score. Expanded comparisons use reduced previews.
"""
import hashlib,os,json,sys,gzip,tarfile,shutil
from pathlib import Path
site=Path(sys.argv[1]).resolve();source=Path('art-gallery').resolve()
assert site!=source and (site/'.openai/hosting.json').exists()
root=site/'dist/generator-search'
data=json.loads((root/'data.js').read_text().split('=',1)[1].strip().rstrip(';'))
complete={str(r['config']['iteration']) for r in data['iterations']}
for d in (root/'iterations').iterdir():
 if d.name not in complete:shutil.rmtree(d)
eligible={r['seed'] for rec in data['iterations'] if rec['config']['iteration']==81 for r in rec['rows'] if r['choices']['appearance'] in ('gradient','atmosphere')}
previews={}
for rec in data['iterations']:
 i=rec['config']['iteration'];d=root/'iterations'/str(i)
 for r in rec['rows']:
  limit=16 if r['split']=='final' else 8 if r['split']=='validation' else 2
  r['published']=int(r['id'].split('-')[-1])<limit
  if 81<=i<=84 and r['seed'] in eligible:r['published']=True
  if i in (77,78):
   index=int(r['id'].split('-')[-1])
   r['published']=index<4 or index in json.loads((root/'changed-pairs.json').read_text())
  if not r['published']:
   for ext in ['.webp','.png']:(d/r['image']).with_suffix(ext).unlink(missing_ok=True)
   r['choices']={'field':r['choices']['field']};r.pop('edits',None)
 for row in rec['rows']:
  if not row['published']:continue
  image=d/row['image']
  if 81<=i<=84:
   from PIL import Image
   with Image.open(image) as im:preview=im.resize((224,224),Image.Resampling.LANCZOS)
   preview.save(image,quality=91)
  original=previews.setdefault(hashlib.sha256(image.read_bytes()).digest(),image)
  if original!=image:
   row['image']=os.path.relpath(original,d)
   image.unlink()
 paths={row['id']:row['image'] for row in rec['rows']}
 if not (d/'results.json').exists() and (d/'results.json.gz').exists():
  with gzip.open(d/'results.json.gz','rt') as f:record=json.load(f)
  if any(row['image']!=paths[row['id']] for row in record['rows']):
   for row in record['rows']:row['image']=paths[row['id']]
   with gzip.open(d/'results.json.gz','wt') as f:json.dump(record,f,separators=(',',':'))
  continue
 full=Path('/private/tmp/prodegal-search/full-programs')/str(i)
 assert len(list(full.glob('*.json')))==len(rec['rows'])
 with tarfile.open(d/'full-programs.tar.xz','w:xz',preset=3) as archive:
  for p in sorted(full.glob('*.json')):archive.add(p,arcname=p.name)
 (d/'full-programs.zip').unlink(missing_ok=True)
 keep={Path(r['program']).name for r in rec['rows'] if r['published']}
 for p in (d/'programs').glob('*.json'):
  if p.name not in keep:p.unlink()
 record=json.loads((d/'results.json').read_text());published={r['id']:r['published'] for r in rec['rows']}
 for row in record['rows']:row['published']=published[row['id']];row['image']=paths[row['id']]
 record['publication']={'selection':'First 8 validation, 2 search, 16 final draws, by index; reduced previews.','fullGraphs':'full-programs.tar.xz'}
 if 81<=i<=84:record['publication']['selection']='First eight draws plus all eligible soft fields. Expanded cohort previews are reduced to 224px.'
 if i in (77,78):record['publication']['selection']='First four draws and every changed pair.'
 (d/'results.json').write_text(json.dumps(record,separators=(',',':')))
 for name in ['results.json','snapshot.json']:
  p=d/name
  with gzip.open(str(p)+'.gz','wb',compresslevel=9) as f:f.write(p.read_bytes())
  p.unlink()
 (d/'manifest.json').unlink(missing_ok=True) # results.json.gz contains every manifest row plus measured scores
 for p in list(d.glob('*.npz'))+list(d.glob('*.log')):p.unlink()
(root/'data.js').write_text('window.GENERATOR_SEARCH='+json.dumps(data,separators=(',',':')).replace('<','\\u003c')+';\n')
p=root/'search.js';t=p.read_text().replace('/results.json"','/results.json.gz"').replace('/full-programs.zip"','/full-programs.tar.xz"').replace('/snapshot.json','/snapshot.json.gz');p.write_text(t)
p=root/'index.html';t=p.read_text().replace('first 24 validation and first 12 search draws; the original search retains its previous preview selection','first 8 validation and first 2 search draws from every iteration').replace('first 32 draws','first 16 draws');p.write_text(t)
print('Hosted Site MiB',round(sum(p.stat().st_size for p in (site/'dist').rglob('*') if p.is_file())/2**20,2))
if (root/'style-data/study.json').exists():
 from stage_style import stage
 stage(root)
 shutil.rmtree(root/'style-data')
 from compact import compact
 compact(root)
