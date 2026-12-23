"""Mirror the bounded 250-step DPP run without mixing in the old policy."""
import json,subprocess,sys,time,traceback
from keeper_e10_draw import out
from keeper_e10_render import save
branch='floor' if '--floor' in sys.argv else 'dpp'
limit=2000 if '--2000' in sys.argv else 1750 if '--1750' in sys.argv else 1500 if '--1500' in sys.argv else 1250
prefix=branch
prior=[];prior_counts=[]
if limit>1250:
    prev=f'floor{limit-250}' if limit>=1750 else 'floor'
    assert branch=='floor'
    prior=json.loads((out/f'{prev}-run.json').read_text())['rows']
    prior_counts=json.loads((out/f'{prev}-nodes.json').read_text())
    assert len(prior)==len(prior_counts)==limit-1250 and prior[-1]['batch']==limit-251
    prefix=f'floor{limit}'
while True:
    try:
        cmd=f"""cd ~/prodegal/runs/keeper-{branch}-{limit} || exit 1
test ! -f metrics.jsonl || cat metrics.jsonl
if test -f complete; then echo done; elif kill -0 $(cat pid) 2>/dev/null; then echo running; else echo stopped; fi"""
        raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd.replace('\n','; ')],timeout=90).splitlines()
        rows=[json.loads(line) for line in raw[:-1]][:250]
        counts=[r.pop('counts') for r in rows]
        assert all(r['batch']==limit-250+i and 'grad' in r and len(counts[i])==r['rendered'] for i,r in enumerate(rows))
        save(out/f'{prefix}-nodes.json',prior_counts+counts)
        save(out/f'{prefix}-run.json',dict(rows=prior+rows,updated=time.time(),limit=limit,ready=[],alive=raw[-1]==b'running',stopped=raw[-1]==b'stopped',complete=raw[-1]==b'done'))
        print(time.ctime(),len(rows),raw[-1],flush=True)
        if raw[-1]!=b'running':break
    except Exception:traceback.print_exc()
    time.sleep(30)
