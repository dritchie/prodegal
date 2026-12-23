"""Follow continuous Floor training and audit disjoint evaluation draws only."""
import fcntl,json,subprocess as sp,sys,time,traceback
from pathlib import Path
from keeper_e10_draw import d,out
from keeper_e10_render import save
root=d/'dpp'
remote=[sys.executable,'../../../title-lora/cuda/remote.py']
read=lambda p:json.loads(p.read_text())
def snapshot(end):
    cmd=f'cd ~/prodegal/runs/keeper-floor-{end} || exit 1; test ! -f metrics.jsonl || cat metrics.jsonl; if test -f complete; then echo complete; elif kill -0 $(cat pid) 2>/dev/null; then echo running; else echo stopped; fi'
    lines=sp.check_output(remote+[cmd],timeout=100).splitlines()
    rows=[json.loads(v) for v in lines[:-1]]
    ready=len(rows)==253
    rows=rows[:250]
    nodes=[r.pop('counts') for r in rows]
    assert all(r['batch']==end-250+i and 'grad' in r and len(nodes[i])==r['rendered'] for i,r in enumerate(rows))
    prev=read(out/f'floor{end-250}-run.json')['rows']
    counts=read(out/f'floor{end-250}-nodes.json')
    assert len(prev)==len(counts)==end-1250
    status=lines[-1].decode()
    data=dict(rows=prev+rows,limit=end,updated=time.time(),ready=[],alive=status=='running',complete=status=='complete',stopped=status=='stopped')
    for prefix in (['floorlive'] if end==2000 else [f'floor{end}','floorlive']):
        save(out/f'{prefix}-nodes.json',counts+nodes)
        save(out/f'{prefix}-run.json',data)
    print(time.ctime(),end,len(rows),status,ready,flush=True)
    return ready
def audit(end):
    for name in ['freeze_blind','blind_results']:
        sp.run([sys.executable,f'online/{name}.py',str(end),'--keeper','--audit','--floor'],check=True)
    if not (root/f'floor{end}-matched.json').exists():
        payload=Path('online/dpp_compare_remote.py').read_bytes()
        cmd=f'cd ~/prodegal; OPENBLAS_NUM_THREADS=1 envs/title-lora/bin/python - {end}'
        with (root/f'floor{end}-matched.gz').open('wb') as f:
            sp.run(remote+[cmd],input=payload,stdout=f,check=True,timeout=600)
        sp.run(['node','online/dpp_compare.mjs',str(end)],check=True)
    sp.run([sys.executable,'online/floor_summary.py',str(end),'--floor','--keeper'],check=True)
    print('Audit complete',end,flush=True)
def direct_follow():
    lock=(root/'direct-monitor.lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    # Keep the old partial block intact. Only updates up to the saved state carry over.
    for suffix in ('run','nodes'):
        data=read(out/f'floor3750-{suffix}.json')
        if suffix=='run':
            data.update(limit=3620,rows=data['rows'][:2620])
            assert data['rows'][-1]['batch']==3619
        else:data=data[:2620]
        save(out/f'floor3620-{suffix}.json',data)
    while True:
        try:
            state=sp.check_output(remote+['cd ~/prodegal/runs/keeper-direct-loop && cat current && (kill -0 $(cat pid) 2>/dev/null && echo live || echo stopped)'],timeout=100).split()
            end=int(state[0])
            assert end in range(3870,5621,250)
            for n in range(3870,end,250):
                path=out/f'floor{n}-run.json'
                if not path.exists() or not read(path)['complete']:snapshot(n)
            ready=snapshot(end)
            for n in range(3870,end+1,250):
                if (n<end or ready) and not (out/f'floor{n}-comparison.json').exists():audit(n)
            if state[1]==b'stopped':break
        except Exception:traceback.print_exc()
        time.sleep(35)
def follow():
    lock=(root/'floor-monitor.lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    while True:
        try:
            state=sp.check_output(remote+['cd ~/prodegal/runs/keeper-floor-loop && cat current && (test ! -f STOP && kill -0 $(cat pid) && echo live || echo stopped)'],timeout=100).split()
            end=int(state[0])
            for n in range(2250,end,250):
                path=out/f'floor{n}-run.json'
                if not path.exists() or not read(path)['complete']:snapshot(n)
            ready=snapshot(end)
            if state[1]==b'stopped':break
            for n in range(2000,end+1,250):
                if (n<end or ready) and not (out/f'floor{n}-comparison.json').exists():
                    audit(n)
        except Exception:traceback.print_exc()
        time.sleep(35)
if __name__=='__main__':direct_follow() if '--direct' in sys.argv else follow()
