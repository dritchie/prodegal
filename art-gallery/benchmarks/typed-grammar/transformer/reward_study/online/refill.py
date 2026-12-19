"""Use --refill 'python3 online/refill.py' with blind_groups.py.
BLIND_RUN is the remote evaluation directory relative to ~/prodegal,
BLIND_CHECKPOINT is the run name, BLIND_PYTHON the usual Python launcher
(including env PYTHONPATH=... if needed). Use the same values as blind_draw.py.
"""
import os,shlex,subprocess,sys
from pathlib import Path
step,batch=map(int,sys.argv[1:])
host=os.getenv('BLIND_HOST','endymion')
run=os.environ['BLIND_RUN']
checkpoint=os.environ['BLIND_CHECKPOINT']
launcher=shlex.split(os.environ['BLIND_PYTHON'])
dest=Path('online')/os.getenv('BLIND_STUDY',f'blind{step}')
if os.getenv('BLIND_GATEWAY'):
    gateway=[sys.executable,'../../../title-lora/cuda/remote.py']
    # Amortize loading both encoders. Transfer only metadata until selection.
    end=min(batch+3,100,step)
    files=shlex.join([f'{policy}-{b}.{ext}' for b in range(batch,end)
                      for policy in (0,step) for ext in ('json','npz')])
    cmd=shlex.join([*launcher,f'{run}/extra_draw.py',str(step),checkpoint,str(batch),str(end)])
    subprocess.run([*gateway,'cd prodegal && cat > '+shlex.quote(run+'/extra_draw.py')+' && '+cmd],
                   input=Path('online/blind_draw.py').read_bytes(),check=True)
    with subprocess.Popen([*gateway,f'cd prodegal/{shlex.quote(run)} && tar cf - {files}'], stdout=subprocess.PIPE) as transfer:
        subprocess.run(['tar','xf','-','-C',dest],stdin=transfer.stdout,check=True)
        if transfer.wait():raise SystemExit('Batch transfer failed')
    raise SystemExit

remote=f'{host}:prodegal/{run}/'
subprocess.run(['scp','online/blind_draw.py',remote+'extra_draw.py'],check=True)
cmd=shlex.join([*launcher,f'{run}/extra_draw.py',str(step),checkpoint,str(batch)])
subprocess.run(['ssh',host,'cd prodegal && '+cmd],check=True)
for policy in (0,step):
    subprocess.run(['rsync','-a',f'--include={policy}-{batch}-*.webp',
                    f'--include={policy}-{batch}.json',f'--include={policy}-{batch}.npz',
                    '--exclude=*',remote,str(dest)+'/'],check=True)
