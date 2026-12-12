"""Compress the staged search index without dropping sortable outputs."""
import hashlib,gzip,json,sys
from pathlib import Path
def compact(root):
 assert root.resolve()!=Path('art-gallery/dist/generator-search').resolve()
 a=root/'data.js';b=root/'batches.js'
 data=json.loads(a.read_text().split('=',1)[1].strip().rstrip(';')) if a.exists() else json.loads(gzip.decompress((root/'index.json.gz').read_bytes()))
 data['iterations']=[r for r in data['iterations'] if r['config']['iteration']<=84]+json.loads(b.read_text().split('push(...',1)[1].strip().removesuffix(');'))
 for run in data['iterations']:
  cfg=run['config']
  if 'predictorIndex' in cfg:cfg['predictor']=data['predictors'][cfg.pop('predictorIndex')]
 unique={}
 # Shared draws keep their choices once, alongside the compressed index.
 data["packedStats"]=True
 choices={}
 # One byte stream per source run avoids a separate tar entry per thumbnail.
 # Record exact WebP slices in both the download and the shared draw index.
 previews={};opened=set()
 for run in data['iterations']:
  if not run.get('completeBatch'):continue
  for row in run['rows']:
   key=row['id']
   if key not in previews:
    image=root/'batches'/(key+'.webp')
    bundle=root/'batches'/(key.split('-')[0]+'.bin')
    payload=image.read_bytes()
    digest=hashlib.sha256(payload).digest()
    if digest not in unique:
     with bundle.open('ab' if bundle.name in opened else 'wb') as out:
      opened.add(bundle.name)
      unique[digest]=(f'../../batches/{bundle.name}',[out.tell(),out.write(payload)])
    row['image'],row['slice']=unique[digest]
    previews[key]=(row['image'],row['slice'])
    image.unlink()
   else:
    row['image'],row['slice']=previews[key]
 for run in data['iterations']:
  if not run.get('completeBatch'):continue
  path=root/'batches'/f"{run['config']['iteration']}.json.gz"
  batch=json.loads(gzip.decompress(path.read_bytes()))
  # Downloads use the identical configuration already in the report index.
  path.with_suffix('').unlink(missing_ok=True)
  for row in batch['rows']:
   row['image'],row['slice']=previews[row['id']]
   detail=dict(choices=row['choices'],edits=row.pop('edits'))
   assert choices.setdefault(row['id'],detail)==detail
   row['choices']=dict(field=detail['choices']['field'])
  # The client downloads the same statistics from the reconstructed index.
  assert batch == run
  path.unlink()
 choices=dict(sorted(choices.items(),key=lambda item:json.dumps(item[1]['choices'],sort_keys=True)))
 (root/'batches/choices.json.gz').write_bytes(gzip.compress(json.dumps(choices,separators=(',',':')).encode(),mtime=0))
 # Earlier iterations have standalone configurations linked from the audit.
 script=root/'search.js'
 script.write_text(script.read_text().replace('/config.json"', '/config.json.gz"'))
 for cfg in (root/'iterations').glob('*/config.json'):
  cfg.with_suffix('.json.gz').write_bytes(gzip.compress(cfg.read_bytes(),mtime=0))
  cfg.unlink()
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
 predictors={}
 data['predictors']=[]
 for run in data['iterations']:
  cfg=run['config']
  if 'predictor' not in cfg:continue
  model=cfg.pop('predictor')
  key=json.dumps(model,sort_keys=True)
  if key not in predictors:
   predictors[key]=len(predictors)
   data['predictors'].append(model)
  cfg['predictorIndex']=predictors[key]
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
