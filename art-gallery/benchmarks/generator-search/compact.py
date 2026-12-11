"""Compress the staged search index without dropping sortable outputs."""
import gzip,json,sys
from pathlib import Path
def compact(root):
 assert root.resolve()!=Path('art-gallery/dist/generator-search').resolve()
 a=root/'data.js';b=root/'batches.js'
 data=json.loads(a.read_text().split('=',1)[1].strip().rstrip(';')) if a.exists() else json.loads(gzip.decompress((root/'index.json.gz').read_bytes()))
 data['iterations']=[r for r in data['iterations'] if r['config']['iteration']<=84]+json.loads(b.read_text().split('push(...',1)[1].strip().removesuffix(');'))
 for run in data['iterations']:
  for r in run['rows']:
   if int(r['id'].split('-')[0][1:])<85 or r['program'].endswith('.gz'):continue
   file=(root/'iterations'/str(run['config']['iteration'])/r['program']).resolve()
   assert root.resolve() in file.parents
   packed=file.with_suffix('.json.gz')
   if file.exists():
    packed.write_bytes(gzip.compress(file.read_bytes(),mtime=0))
    file.unlink()
   assert packed.exists()
   r['program']+='.gz'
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
