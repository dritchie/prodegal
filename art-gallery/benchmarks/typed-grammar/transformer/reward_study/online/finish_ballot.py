"""Collect blind_draw outputs and expand as needed for a style-balanced ballot.
Run after starting sync7.py and scheduling blind_draw on Endymion.
Example: python3 online/finish_ballot.py 1775 online12.tips125 blind1775.tips125
"""
import os,sys,time,shlex,subprocess,shutil
from pathlib import Path
target,checkpoint,remote=sys.argv[1:]
assert target.isdigit()
number=6+(int(target)-275)//250
run=Path(f'online/round{number}')/checkpoint
d=Path('online/blind'+target)
d.mkdir(exist_ok=True)
gateway=[sys.executable,'../../../title-lora/cuda/remote.py']
def ready():
    metrics=run/'metrics.jsonl'
    return metrics.exists() and len(metrics.read_text().splitlines())==253
while not ready():
    time.sleep(45)
shutil.copyfile(run.parent/'head.npz',d/'head.npz')
env=dict(os.environ,BLIND_GATEWAY='1',BLIND_RUN='runs/'+remote,
         BLIND_CHECKPOINT=checkpoint,BLIND_PYTHON='env PATH=tools/node-v22.16.0-linux-x64/bin:/usr/local/bin:/usr/bin:/bin PYTHONPATH=tools/quant-packages:src/rloo.rWm79o:runs/probe122 HF_HUB_OFFLINE=1 envs/title-lora/bin/python')
cmd='cd prodegal/runs/'+shlex.quote(remote)+' && test -s '+target+'-2.npz && tar cf - run.log 0-[012][.-]* '+target+'-[012][.-]*'
for attempt in range(30):
    with subprocess.Popen([*gateway,cmd],stdout=subprocess.PIPE) as proc:
        extract=subprocess.run(['tar','xf','-','-C',d],stdin=proc.stdout)
        if proc.wait()==0 and extract.returncode==0:break
    time.sleep(25)
else:raise RuntimeError('Check evaluation on Endymion')
for tool in ['blind_groups','freeze_blind','trend_details','trends']:
    print(tool,flush=True)
    subprocess.run([sys.executable,'-u',f'online/{tool}.py',target],env=env,check=True)
