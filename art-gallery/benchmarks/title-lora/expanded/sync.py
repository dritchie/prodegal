"""Synchronize only authored-experiment metadata and comparison outputs locally."""
import json,base64,shlex,subprocess,time,tarfile,io
from pathlib import Path
ROOT=Path(__file__).resolve().parent;WORK=ROOT.parent/'work';WEB=ROOT.parents[2]/'dist/title-lora-expanded'
code='''import tarfile,sys
from pathlib import Path
with tarfile.open(fileobj=sys.stdout.buffer,mode="w|") as t:
 for run in ("expanded-authored-v1","expanded-comparison-v1"):
  for name in ("run.json","metrics.jsonl","best.json","complete.json","evaluation.json"):
   p=Path.home()/"prodegal/runs"/run/name
   if p.exists():t.add(p,arcname=run+"/"+name)
'''
command='python3 -c '+shlex.quote('import base64;exec(base64.b64decode('+repr(base64.b64encode(code.encode()).decode())+'))')
while True:
 try:
  raw=subprocess.check_output(['python3',str(ROOT.parent/'cuda/remote.py'),command],timeout=90)
  with tarfile.open(fileobj=io.BytesIO(raw)) as t:
   for m in t.getmembers():
    if not m.isfile():continue
    run,name=m.name.split('/');assert run in ('expanded-authored-v1','expanded-comparison-v1')
    target=WORK/('cuda-'+run)/name;target.parent.mkdir(exist_ok=True);target.write_bytes(t.extractfile(m).read())
  run=WORK/'cuda-expanded-authored-v1';metrics=[]
  if (run/'metrics.jsonl').exists():
   for l in (run/'metrics.jsonl').read_text().splitlines():
    try:metrics.append(json.loads(l))
    except ValueError:pass
  latest=next((m for m in reversed(metrics) if m['kind']=='train'),{})
  best=json.loads((run/'best.json').read_text()) if (run/'best.json').exists() else {}
  evaluation=WORK/'cuda-expanded-comparison-v1/evaluation.json';models=list(json.loads(evaluation.read_text())['models']) if evaluation.exists() else []
  status=f"Step {latest.get('step',0)}/600; best expanded validation {best.get('validation_loss','pending')}."
  if (run/'complete.json').exists():status='Training complete. Comparison models finished: '+', '.join(models)
  (WEB/'progress.json').write_text(json.dumps({'status':status}));print(status,flush=True)
  if len(models)==3:break
 except Exception as e:print('Sync:',str(e),flush=True)
 time.sleep(30)
