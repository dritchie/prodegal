"""Mirror progress locally and prepare the first KL ballot after evaluation."""
from pathlib import Path
import subprocess as sp,sys,time,os,json,shutil,traceback
target=int(sys.argv[1]) if len(sys.argv)>1 else 250
assert target in (250,500,750,1000,1250)
start=target-250
web=Path(f'../../../../dist/graph-training/rloo/fresh{target}')
web.mkdir(exist_ok=True)
d=Path(f'online/blind{target}')
d.mkdir(exist_ok=True)
py=sys.executable
remote=[py,'../../../title-lora/cuda/remote.py']
run=f'runs/fresh{target}.b2'
os.environ.update(BLIND_GATEWAY='1',BLIND_RUN=run,BLIND_CHECKPOINT=Path(run).name,
 BLIND_PYTHON='env PATH=tools/node-v22.16.0-linux-x64/bin:/usr/local/bin:/usr/bin:/bin PYTHONPATH=tools/quant-packages:src/rloo.rWm79o:runs/probe122 HF_HUB_OFFLINE=1 envs/title-lora/bin/python')
def sync():
    if (web/"ready.json").exists():return True
    raw=sp.check_output([*remote,f'cd prodegal/{run} && cat metrics.jsonl && test -s {target}-2.npz && echo ready || echo waiting'],timeout=80).splitlines()
    rows=[json.loads(x) for x in raw[:-1]]
    if not rows:return False
    assert rows[-1]['batch']==start+len(rows)-1
    tmp=web/'tmp'
    tmp.write_text(json.dumps(rows))
    tmp.replace(web/'data.json')
    print(len(rows),raw[-1],flush=True)
    if raw[-1]!=b'ready':return False
    if not (d/'complete').exists():
        with sp.Popen([*remote,f'cd prodegal/{run} && tar cf - head.npz {{0,{target}}}-{{0,1,2}}.{{json,npz}} {{0,{target}}}-{{0,1,2}}-*.webp batch-{target//10}[012].json features-{target//10}[012].npz'],stdout=sp.PIPE) as proc:
            sp.run(['tar','xf','-','-C',d],stdin=proc.stdout,check=True)
            assert proc.wait()==0
        for pat in ('batch-*','features-*'):
            for f in d.glob(pat):shutil.copy(f,f'online/fresh{target}')
        (d/'complete').touch()
    if target in (1000,1250):
        if not (web.parent/f'online-blind{target}/groups.json').exists():
            sp.run([py,'online/mixed.py',str(target)],check=True)
    else:sp.run([py,'online/blind_groups.py',str(target),'--quotas','30','5','5','0'],check=True)
    sp.run([py,'online/freeze_blind.py',str(target)],check=True)
    (web/'ready.json').write_text('true')
    return True
errors=0
while True:
    try:
        if sync():break
        errors=0
    except Exception:
        traceback.print_exc()
        errors+=1
        if errors>=8:raise
    time.sleep(45)
