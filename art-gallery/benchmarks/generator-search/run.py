from search_policy import check_manifest, check_recipe
import sys,subprocess,json,hashlib,time,os
from pathlib import Path
config,out=sys.argv[1:3];train=sys.argv[3] if len(sys.argv)>3 else '96';test=sys.argv[4] if len(sys.argv)>4 else '32'
check_recipe(json.loads(Path(config).read_text()))
started=time.time()
if '--prepared' not in sys.argv:
 prepares=[subprocess.Popen(['node','art-gallery/benchmarks/generator-search/prepare.mjs',config,out,train,test,str(i),'4']) for i in range(4)]
 for p in prepares:
  if p.wait():raise RuntimeError('Planning failed')
 parts=[json.loads((Path(out)/f'manifest-{i}.json').read_text()) for i in range(4)]
 m=parts[0];m['rows']=sorted([r for part in parts for r in part['rows']],key=lambda r:(r['split']!='search',int(r['id'].split('-')[-1])));m['count']=len(m['rows']);(Path(out)/'manifest.json').write_text(json.dumps(m,separators=(',',':')))
 for i in range(4):(Path(out)/f'manifest-{i}.json').unlink()
check_manifest(out)
logs=[open(out+f'/render-{i}.log','w') for i in range(4)]
ps=[subprocess.Popen(['node','art-gallery/benchmarks/generator-search/render.mjs',out,str(i),'4'],stdout=logs[i],stderr=subprocess.STDOUT) for i in range(4)]
for p in ps:
 if p.wait():raise RuntimeError('Render failed; inspect worker logs.')
for f in logs:f.close()
p=Path(out)/'manifest.json';m=json.loads(p.read_text())
for r in m['rows']:r['sha256']=hashlib.sha256((Path(out)/r['image']).read_bytes()).hexdigest()
p.write_text(json.dumps(m,indent=2))
subprocess.run([sys.executable,'art-gallery/benchmarks/aesthetic-review/score.py','artclip','--report',out,'--assets','/private/tmp/prodegal-aesthetic'],check=True)
print('Iteration completed in',round(time.time()-started),'seconds',flush=True)
