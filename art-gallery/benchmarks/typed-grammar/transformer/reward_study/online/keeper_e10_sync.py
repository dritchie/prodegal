"""Mirror combined keeper RLOO metrics independently of the training process."""
import time,sys,json,subprocess,traceback
from keeper_e10_draw import out
from keeper_e10_render import save
continuing='--500' in sys.argv
prior=json.loads((out/'rl2.json').read_text())['rows'][:250] if continuing else []
while True:
    try:
        cmd='cd ~/prodegal/runs/keeper-e10.v2 && cat metrics.jsonl && if test -f complete; then echo done; else echo pending; fi'
        if continuing:cmd=cmd.replace('keeper-e10.v2','keeper-e10.v2-500')
        lines=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd],timeout=90).splitlines()
        rows=prior+list(map(json.loads,lines[:-1]))
        assert all(r['batch']==i for i,r in enumerate(rows))
        done=lines[-1]==b'done'
        save(out/('rl500.json' if continuing else 'rl2.json'),dict(rows=rows,complete=done,updated=time.time()))
        print(time.ctime(),len(rows),done,flush=True)
        if done:break
    except Exception:traceback.print_exc()
    time.sleep(40)
