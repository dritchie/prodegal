"""Stream only public numeric metrics through the project's authenticated SSH helper."""
import json,subprocess,sys
from pathlib import Path
here=Path(__file__).resolve().parent
out=here.parents[2]/'dist/graph-training'
out.mkdir(exist_ok=True)
remote=here.parents[1]/'title-lora/cuda/remote.py'
command="""
import json,time
from pathlib import Path
logs=Path('logs')
def rows(f):
    lines=[]
    for line in f.read_text().splitlines():
        try:lines.append(json.loads(line))
        except ValueError:pass
    return lines
for i in range(150):
    events=rows(Path('runs/graph15-v1/events.jsonl'))
    sensors=[r for r in rows(logs/'graph15-v1-telemetry.jsonl') if 'temperature_c' in r]
    end=logs/'graph15-v1-exit.json'
    status=json.loads(end.read_text()) if end.exists() else None
    print(json.dumps(dict(events=events,status=status,
      temp=sensors[-1]['temperature_c'],peak=max(r['temperature_c'] for r in sensors),power=sensors[-1]['power_limit_w'],
      timestamp=sensors[-1]['unix_time'])))
    if status:break
    time.sleep(30)
"""
proc=subprocess.Popen([sys.executable,remote,'cd ~/prodegal && python3 -u -'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
proc.stdin.write(command)
proc.stdin.close()
for line in proc.stdout:
    info=json.loads(line)
    stage=out/'progress.tmp'
    stage.write_text(line)
    stage.replace(out/'progress.json')
    v=[e for e in info['events'] if 'validation' in e][-1]
    last=info['events'][-1]
    print(last['step'],last['tokens'],'probe',v['step'],round(v['validation'],4),'degrees',info['temp'],info['status'],flush=True)
sys.exit(proc.wait())
