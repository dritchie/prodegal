"""Mirror progress locally and prepare the first KL ballot after evaluation."""
from pathlib import Path
import subprocess as sp,sys,time,os,json,shutil,traceback
web=Path('../../../../dist/graph-training/rloo/fresh250')
web.mkdir(exist_ok=True)
d=Path('online/blind250')
d.mkdir(exist_ok=True)
py=sys.executable
remote=[py,'../../../title-lora/cuda/remote.py']
run='runs/fresh250.b2'
os.environ.update(BLIND_GATEWAY='1',BLIND_RUN=run,BLIND_CHECKPOINT='fresh250.b2',
 BLIND_PYTHON='env PATH=tools/node-v22.16.0-linux-x64/bin:/usr/local/bin:/usr/bin:/bin PYTHONPATH=tools/quant-packages:src/rloo.rWm79o:runs/probe122 HF_HUB_OFFLINE=1 envs/title-lora/bin/python')
def sync():
    raw=sp.check_output([*remote,f'cd prodegal/{run} && cat metrics.jsonl && test -s 250-2.npz && echo ready || echo waiting'],timeout=80).splitlines()
    rows=[json.loads(x) for x in raw[:-1]]
    assert rows and rows[-1]['batch']==len(rows)-1
    tmp=web/'tmp'
    tmp.write_text(json.dumps(rows))
    tmp.replace(web/'data.json')
    print(len(rows),raw[-1],flush=True)
    if raw[-1]!=b'ready':return False
    if not (d/'complete').exists():
        with sp.Popen([*remote,f'cd prodegal/{run} && tar cf - head.npz {{0,250}}-{{0,1,2}}.{{json,npz}} {{0,250}}-{{0,1,2}}-*.webp batch-25[012].json features-25[012].npz'],stdout=sp.PIPE) as proc:
            sp.run(['tar','xf','-','-C',d],stdin=proc.stdout,check=True)
            assert proc.wait()==0
        for pat in ('batch-*','features-*'):
            for f in d.glob(pat):shutil.copy(f,'online/fresh250')
        (d/'complete').touch()
    sp.run([py,'online/blind_groups.py','250','--quotas','30','5','5','0'],check=True)
    sp.run([py,'online/freeze_blind.py','250'],check=True)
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
