"""Mirror the bounded 1000–1250 DPP run without mixing in the old policy."""
import json,subprocess,sys,time,traceback
from keeper_e10_draw import out
from keeper_e10_render import save
branch='floor' if '--floor' in sys.argv else 'dpp'
while True:
    try:
        cmd=f"""cd ~/prodegal/runs/keeper-{branch}-1250 || exit 1
test ! -f metrics.jsonl || cat metrics.jsonl
if test -f complete; then echo done; elif kill -0 $(cat pid) 2>/dev/null; then echo running; else echo stopped; fi"""
        raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py',cmd.replace('\n','; ')],timeout=90).splitlines()
        rows=[json.loads(line) for line in raw[:-1]][:250]
        counts=[r.pop('counts') for r in rows]
        assert all(r['batch']==1000+i and 'grad' in r and len(counts[i])==r['rendered'] for i,r in enumerate(rows))
        save(out/f'{branch}-nodes.json',counts)
        save(out/f'{branch}-run.json',dict(rows=rows,updated=time.time(),limit=1250,ready=[],alive=raw[-1]==b'running',stopped=raw[-1]==b'stopped',complete=raw[-1]==b'done'))
        print(time.ctime(),len(rows),raw[-1],flush=True)
        if raw[-1]!=b'running':break
    except Exception:traceback.print_exc()
    time.sleep(30)
