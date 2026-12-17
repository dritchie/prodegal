"""Refresh the localhost RLOO report until training exits. No changes to remote files."""
import base64
import json
import re
import subprocess
import sys
from pathlib import Path

here=Path(__file__).resolve().parent
out=here.parents[2]/'dist/graph-training/rloo'
out.mkdir(exist_ok=True)
remote=here.parents[1]/'title-lora/cuda/remote.py'
name=sys.argv[1]
score=sys.argv[2] if len(sys.argv)>2 else 'score'
assert re.fullmatch(r'score[0-9]*',score)
assert re.fullmatch(r'rloo\.[a-zA-Z0-9]+',name)

reader=r"""
import base64,json,sys,time
from pathlib import Path
n=sys.argv[1]
score=sys.argv[2]
root=Path('runs')/n
def log(key):
    return Path('logs')/(n+'-'+key)
def read(f):
    if f.exists() and f.stat().st_size:
        try:return json.loads(f.read_text())
        except ValueError:pass
def lines(f):
    if f.exists():
        for s in f.read_text().splitlines():
            if s.endswith('}'):
                try:yield json.loads(s)
                except ValueError:pass
sent=set()
night=root/'overnight'
follow=log('night-launch.log').exists()
for _ in range(1600):
    galleries=[]
    sources=list(root.glob('gallery-*/rows.json'))
    if follow:
        sources.extend(p for p in night.glob('gallery-*/rows.json')
                       if int(p.parent.name.split('-')[-1])>500)
    for metadata in sorted(sources,key=lambda p:int(p.parent.name.split('-')[-1])):
        rows=read(metadata)
        if not rows:continue
        step=int(metadata.parent.name.split('-')[-1])
        for i,r in enumerate(rows):
            if r['stage']!='rendered':continue
            key=f'{step}-{i}'
            if key not in sent:
                pixels=(metadata.parent/f'{i}.webp').read_bytes()
                print(json.dumps(dict(key=key,image=base64.b64encode(pixels).decode())))
                sent.add(key)
        galleries.append(dict(step=step,rows=rows))
    events=list(lines(root/'metrics.jsonl'))
    end=read(log('train-exit.json'))
    phase='train' if log('train.log').exists() else score
    gate=read(night/'state.json') if follow else None
    if follow and end and not end['exit_code']:
        phase='night'
        end=read(log('night-exit.json'))
        extra=list(lines(night/'metrics.jsonl'))
        if extra:events=events[:500]+extra
    gpu=[t for t in lines(log(phase+'-telemetry.jsonl')) if 'temperature_c' in t]
    status='Training' if phase=='train' else 'Calibrating'
    if phase=='night':
        status=gate['status'] if gate else 'Checking continuation'
    for part in ['cal',score,'smoke']:
        state=read(log(part+'-exit.json'))
        if state and state['exit_code']:end=state
    if end:status='Stopped' if end['exit_code'] else 'Complete'
    sampled=sum(s.endswith(']\n') for s in (root/'calibration.jsonl').open())*128
    print(json.dumps(dict(status=status,events=events,galleries=galleries,baseline=read(root/'reference.json'),
        sampled=sampled,processed=128*len(list(root.glob('cal-*.pt'))),timestamp=time.time(),
        gpu=gpu[-1] if gpu else None,end=end,overnight=gate,follow=follow)),flush=True)
    if end:break
    time.sleep(20)
"""
proc=subprocess.Popen([sys.executable,remote,'cd ~/prodegal && python3 -u - '+name+' '+score],
                      stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
proc.stdin.write(reader)
proc.stdin.close()
for line in proc.stdout:
    update=json.loads(line)
    if 'image' in update:
        key=update['key']
        assert re.fullmatch(r'\d+-\d+',key)
        (out/(key+'.webp')).write_bytes(base64.b64decode(update['image']))
    else:
        tmp=out/'progress.tmp.json'
        if update.get('follow'):
            tmp=out/'follow.tmp.json'
        tmp.write_text(line)
        tmp.replace(out/('follow.json' if update.get('follow') else 'progress.json'))
        print(update['status'],update['processed'],len(update['events']),flush=True)
sys.exit(proc.wait())
