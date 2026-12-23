"""Mirror combined keeper RLOO metrics independently of the training process."""
import time,sys,json,subprocess,traceback
from keeper_e10_draw import out
from keeper_e10_render import save
target=1250 if "--1250" in sys.argv else 1000 if '--1000' in sys.argv else 500 if '--500' in sys.argv else 250
start={250:0,500:250,1000:750,1250:1000}[target]
prior=json.loads((out/('rl1000.json' if start>=750 else 'rl500.json' if start==500 else 'rl2.json')).read_text())['rows'][:start] if start else []
while True:
    try:
        cmd='cd ~/prodegal/runs/keeper-e10.v2 && cat metrics.jsonl && if test -f complete; then echo done; else echo pending; fi'
        if start:cmd=cmd.replace('keeper-e10.v2',f'keeper-e10.v2-{target}')
        if start>=750:
            cmd=cmd.replace('v2-','v3-').replace('cat metrics.jsonl','(test ! -e metrics.jsonl || cat metrics.jsonl)')
        lines=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd],timeout=90).splitlines()
        rows=prior+list(map(json.loads,lines[:-1]))
        assert all(r['batch']==i for i,r in enumerate(rows))
        done=lines[-1]==b'done'
        save(out/(f'rl{target}.json' if start else 'rl2.json'),dict(rows=rows,complete=done,updated=time.time()))
        print(time.ctime(),len(rows),done,flush=True)
        if done:break
    except Exception:traceback.print_exc()
    time.sleep(40)
