"""Compress the staged search index without dropping sortable outputs."""
import gzip,json,sys
from pathlib import Path
def compact(root):
 assert root.resolve()!=Path('art-gallery/dist/generator-search').resolve()
 a=root/'data.js';b=root/'batches.js'
 data=json.loads(a.read_text().split('=',1)[1].strip().rstrip(';')) if a.exists() else json.loads(gzip.decompress((root/'index.json.gz').read_bytes()))
 data['iterations']=[r for r in data['iterations'] if r['config']['iteration']<=84]+json.loads(b.read_text().split('push(...',1)[1].strip().removesuffix(');'))
 # Shared draws keep their choices once, alongside the compressed index.
 choices={}
 for run in data['iterations']:
  if not run.get('completeBatch'):continue
  path=root/'batches'/f"{run['config']['iteration']}.json.gz"
  batch=json.loads(gzip.decompress(path.read_bytes()))
  for row in batch['rows']:
   detail=dict(choices=row['choices'],edits=row.pop('edits'))
   assert choices.setdefault(row['id'],detail)==detail
   row['choices']=dict(field=detail['choices']['field'])
  path.write_bytes(gzip.compress(json.dumps(batch,separators=(',',':')).encode(),mtime=0))
 (root/'batches/choices.json.gz').write_bytes(gzip.compress(json.dumps(choices,separators=(',',':')).encode(),mtime=0))
 # One compressed program dictionary per source run avoids per-file tar overhead.
 for d in (root/'iterations').iterdir():
  if not d.name.isdigit() or int(d.name)<85:continue
  programs={}
  for f in (d/'programs').glob('*.json'):
   programs[f.stem]=json.loads(f.read_bytes())
  if programs:
   (d/'programs.json.gz').write_bytes(gzip.compress(json.dumps(programs,separators=(',',':')).encode(),mtime=0))
   for f in (d/'programs').glob('*.json*'):f.unlink()
 for run in data['iterations']:
  for r in run['rows']:
   bank=r['id'].split('-')[0][1:]
   if int(bank)>=85:
    r['program']=f"../{bank}/programs.json.gz"
    r['bundled']=True
 # A graph can have historical and recounted node totals under the same ID.
 table={};draws=[]
 for run in data['iterations']:
  if not run.get('completeBatch'):continue
  refs=[]
  for r in run.pop('rows'):
   k=(r['id'],r['nodes'])
   if k not in table:
    table[k]=len(draws)
    draws.append(r)
   assert draws[table[k]]==r
   refs.append(table[k])
  run['drawRefs']=refs
 data['draws']=draws
 (root/'index.json.gz').write_bytes(gzip.compress(json.dumps(data,separators=(',',':')).encode(),mtime=0))
 a.unlink(missing_ok=True);b.unlink()
 p=root/'index.html';s=p.read_text()
 if '<script src="data.js' in s:
  s=s[:s.index('<script src="data.js')]+'<script defer src="load-report.js"></script>'+s[s.index('</head>'):]
  p.write_text(s)
 # Per-worker and raw intermediate outputs are already represented in results.
 for pattern in ['manifest-*.json','artclip-scores.json','graph-diversity.json']:
  for f in (root/'iterations').glob('*/'+pattern):f.unlink()
if __name__=='__main__':compact(Path(sys.argv[1])/'dist/generator-search')
