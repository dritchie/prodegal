"""Mirror only aggregate style statistics to localhost alongside rl_progress.py."""
import json
from pathlib import Path
import re
import subprocess
import sys

here=Path(__file__).resolve().parent
out=here.parents[2]/'dist/graph-training/rloo'
remote=here.parents[1]/'title-lora/cuda/remote.py'
name=sys.argv[1]
assert re.fullmatch(r'rloo\.[a-zA-Z0-9]+',name)
reader="""
import json,sys,time
from pathlib import Path
path=Path('runs')/sys.argv[1]/'styles/summary.json'
last=None
while True:
    stamp=path.stat().st_mtime_ns
    if stamp!=last:
        text=path.read_text()
        print(text,flush=True)
        if json.loads(text)['done']:break
        last=stamp
    time.sleep(15)
"""
proc=subprocess.Popen([sys.executable,remote,'cd ~/prodegal && python3 -u - '+name],
                      stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
proc.stdin.write(reader)
proc.stdin.close()
for line in proc.stdout:
    summary=json.loads(line)
    tmp=out/'styles.tmp.json'
    tmp.write_text(line)
    tmp.replace(out/'styles.json')
    print('Styles updated at',summary['windows'][-1]['step'],flush=True)
sys.exit(proc.wait())
