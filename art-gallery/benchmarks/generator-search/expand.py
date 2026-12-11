"""Score soft-field changes and fill the unaffected strata from the paired control."""
from quality import root,json,sys
import subprocess,shutil,hashlib
from pathlib import Path
here=Path(__file__).parent
base=root/'iterations/81'
read=lambda p:json.loads(p.read_text())
def save(p,v):p.write_text(json.dumps(v,separators=(',',':')))
for i in sys.argv[1:]:
 p=root/'iterations'/i
 m=read(p/'manifest-0.json')
 # Sampler v8 differs outside these strata only by two zero-weight features.
 def common(config):
  return {k:v for k,v in config.items() if k not in ('iteration','name','description','samplerVersion','softFlow','markShare','shapeSoftFields')}
 c=read(p/'config.json');ref=read(base/'config.json')
 assert c['samplerVersion']==8 and ref['samplerVersion']==7 and common(c)==common(ref)
 assert not any(k.startswith('structure:tonal') for k in c['predictor']['weights'])
 control=read(base/'manifest.json')['rows']
 eligible=[r['seed'] for r in control if r['choices']['appearance'] in ('gradient','atmosphere')]
 assert [r['seed'] for r in m['rows']]==eligible
 save(p/'manifest.json',m)
 workers=[subprocess.Popen(['node',here/'render.mjs',p,str(j),'4']) for j in range(4)]
 assert all(w.wait()==0 for w in workers)
 subprocess.run([sys.executable,here.parent/'aesthetic-review/score.py','artclip','--report',p,'--assets','/private/tmp/prodegal-aesthetic'],check=True)
 scores=read(p/'artclip-scores.json')
 scores['benchmarkScope']='Only eligible seeds. Other scores copied from paired control 81.'
 changed={r['seed']:r for r in m['rows']}
 refs={r['id']:r for r in read(base/'artclip-scores.json')['results']}
 assert len(control)==512 and set(changed)<={r['seed'] for r in control}
 m['rows']=[]
 for r in control:
  if r['seed'] in changed:
   row=changed[r['seed']]
   row['sha256']=hashlib.sha256((p/row['image']).read_bytes()).hexdigest()
  else:
   row=dict(r)
   for key in ['id','image','program']:row[key]=r[key].replace('i81-',f'i{i}-')
   shutil.copyfile(base/r['image'],p/row['image'])
   save(p/row['program'],dict(read(base/r['program']),title=row['id']))
   scores['results'].append(dict(id=row['id'],score=refs[r['id']]['score'],reusedFrom=r['id']))
  m['rows'].append(row)
 m['count']=len(control)
 save(p/'manifest.json',m);save(p/'artclip-scores.json',scores)
 subprocess.run(['node',here/'graph_diversity.mjs',i],check=True)
 subprocess.run([sys.executable,here/'diversity.py',i],check=True)
 subprocess.run([sys.executable,here/'contact_sheet.py',i],check=True)
