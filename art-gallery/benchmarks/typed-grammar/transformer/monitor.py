"""Publish aggregate continuation metrics on localhost."""
import json,subprocess,sys
from pathlib import Path
here=Path(__file__).resolve().parent
out=here.parents[2]/'dist/graph-training'
remote=here.parents[1]/'title-lora/cuda/remote.py'
command="""
import json,time
from pathlib import Path
from compare_epochs import folder,summarize
def read(p):
    return json.loads(p.read_text())
history=[summarize(1)]
for _ in range(1500):
    i=max(i for i in range(2,25) if (folder(i)/'events.jsonl').exists())
    p=folder(i)
    events=[json.loads(x) for x in (p/'events.jsonl').read_text().splitlines() if x.endswith('}')]
    probe=[r for r in events if 'validation' in r]
    status='Training'
    end=False
    for stage in ('train','sample'):
        path=Path('logs')/f'graph15-e{i}-{stage}-exit.json'
        if i==5 and stage=='sample' and Path('logs/graph15-e5-verify.log').exists():
            path=Path('logs/graph15-e5-verify-exit.json')
        if not path.exists():break
        exitstatus=read(path)
        if exitstatus['exit_code'] or exitstatus['stop_reason']:
            status='Stopped';end=True;break
        status='Sampling' if stage=='train' else 'Rendering'
    if (p/'comparison.json').exists():
        c=read(p/'comparison.json')
        history=c['history']
        end=c['stale'] or i in (5,9,24)
        status='Plateau' if c['stale'] else 'Complete' if end else 'Next epoch'
    elif i>2:history=read(folder(i-1)/'comparison.json')['history']
    print(json.dumps(dict(epoch=i,step=events[-1]['step'],steps=events[0]['steps'],probe=probe[-1]['validation'],status=status,history=history,end=end)))
    if end:break
    time.sleep(30)
"""
proc=subprocess.Popen([sys.executable,remote,'cd ~/prodegal && PYTHONPATH=src/graph15 python3 -u -'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
proc.stdin.write(command)
proc.stdin.close()
for line in proc.stdout:
    d=json.loads(line)
    stage=out/'continuation.tmp'
    stage.write_text(line)
    stage.replace(out/'continuation.json')
    print(d['epoch'],d['step'],d['status'],round(d['probe'],5),flush=True)
sys.exit(proc.wait())
