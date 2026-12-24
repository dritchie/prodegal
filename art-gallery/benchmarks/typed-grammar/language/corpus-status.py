"""Mirror aggregate counters only. Both Endymion jobs survive a disconnected reader."""
from pathlib import Path
import json,subprocess,sys
dest=Path('../../../dist/graph-corpus/status.json')
remote="""import json,time,pathlib
p=pathlib.Path('data/grammar-v2-million/graphs')
while True:
    g=json.loads((p/'status.json').read_text())
    v=json.loads((p/'verification.json').read_text())
    print(json.dumps(dict(generation=g,verification=v)),flush=True)
    if v['phase'] in ('verified','failed') or g['phase']=='failed':break
    time.sleep(6)
"""
cmd="cd ~/prodegal; python3 -c 'exec(bytes.fromhex(\""+remote.encode().hex()+"\"))'"
with subprocess.Popen([sys.executable,'../../title-lora/cuda/remote.py',cmd],stdout=subprocess.PIPE,text=True) as proc:
    for line in proc.stdout:
        state=json.loads(line)
        tmp=dest.with_suffix('.json.tmp')
        tmp.write_text(line)
        tmp.replace(dest)
        print(state['generation']['graphs'],state['verification']['verified'],flush=True)
    sys.exit(proc.wait())
