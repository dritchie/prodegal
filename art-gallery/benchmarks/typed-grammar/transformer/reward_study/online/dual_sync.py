"""Mirror the isolated combined run and stage its first adaptive review."""
from pathlib import Path
import json,subprocess as sp,sys,time,traceback
target=int(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1].isdigit() else 250
assert target in (250,500,750)
d=Path(f'online/dual{target}')
web=Path(f'../../../../dist/graph-training/rloo/dual{target}')
web.mkdir(exist_ok=True)
remote=[sys.executable,'../../../title-lora/cuda/remote.py']
prefix=f'cd ~/prodegal/runs/dual{target}.v1 && '
def write(file,data):
    tmp=web/(file+'.tmp')
    tmp.write_text(json.dumps(data))
    tmp.replace(web/file)
def sync():
    lines=sp.check_output(remote+[prefix+'''{ cat metrics.jsonl 2>/dev/null; if test -f complete; then echo complete; else tail -1 run.log; fi; }'''],timeout=100).splitlines()
    if not lines:return False
    rows=list(map(json.loads,lines[:-1]))
    assert all(r['batch']==target-250+i for i,r in enumerate(rows))
    message=lines[-1].decode()
    write('state.json',dict(ready=False,message=message if message.startswith(('Calibration','Restored')) else 'Initializing epoch 10'))
    write('data.json',rows)
    print(time.ctime(),len(rows),message[:90],flush=True)
    return message=='complete' and len(rows)==253

if __name__=='__main__':
    while not (web/'ready.json').exists():
        try:
            if sync():
                if not (d/'downloaded').exists():
                    cmd=prefix+('tar cf - {0,%d}-{0,1,2}.{json,npz} {0,%d}-{0,1,2}-*.webp batch-%d[012].json features-%d[012].npz'%(target,target,target//10,target//10))
                    with sp.Popen(remote+[cmd],stdout=sp.PIPE) as proc:
                        sp.run(['tar','xf','-','-C',d],stdin=proc.stdout,check=True)
                        assert proc.wait()==0
                    (d/'downloaded').touch()
                sp.run([sys.executable,'online/dual_review.py',str(target)],check=True)
                sp.run([sys.executable,'online/freeze_blind.py',str(target),'--dual'],check=True)
                write('state.json',dict(ready=True))
                write('ready.json',True)
                break
        except Exception:traceback.print_exc()
        time.sleep(45)
