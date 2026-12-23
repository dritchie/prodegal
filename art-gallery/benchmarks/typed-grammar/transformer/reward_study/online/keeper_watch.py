"""Continuous dashboard mirror. Run from reward_study with --loop or once."""
import json,sys,time,traceback,inspect,subprocess
from pathlib import Path
from keeper_e10_draw import out,d
def remote(first):
    import json,os,shutil
    from pathlib import Path
    c=Path('runs/keeper-continuous')
    limit=int((c/'current').read_text())
    ready=[]
    for n in range(1250,limit+1,250):
        root=Path(f'runs/keeper-e10.v3-{n}')
        if (root/'complete').exists() or (root/'audit-ready').exists() or ((root/'metrics.jsonl').exists() and len((root/'metrics.jsonl').read_text().splitlines())==253):ready.append(n)
        if n<=first or not (root/'metrics.jsonl').exists():continue
        for line in (root/'metrics.jsonl').read_text().splitlines()[:250]:
            m=json.loads(line)
            j=m['batch']
            if j<first:continue
            rows=json.loads((root/f'batch-{j}.json').read_text())['rows']
            values=sorted(r['generatedNodes'] for r in rows if r['stage']=='rendered')
            print(json.dumps([m,values]))
    print(json.dumps(dict(limit=limit,ready=ready,stopped=(c/'STOP').exists(),alive=Path('/proc/'+(c/'pid').read_text().strip()).exists(),freeGB=round(shutil.disk_usage('.').free/1e9,1))))
def save(p,data):
    tmp=p.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,separators=(',',':')))
    tmp.replace(p)
def sync():
    path=out/'continuous.json'
    hist=out/'continuous-nodes.json'
    rows=json.loads((path if path.exists() else out/'rl1250.json').read_text())['rows']
    counts=json.loads((hist if hist.exists() else out/'node-counts.json').read_text())
    n=min(len(rows),len(counts),len(rows) if path.exists() else 1250)
    rows,counts=rows[:n],counts[:n]
    assert n>=1000
    code=inspect.getsource(remote)+f'\nremote({n})\n'
    lines=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','cd ~/prodegal && python3 -'],input=code.encode(),timeout=150).splitlines()
    for line in lines[:-1]:
        m,v=json.loads(line)
        assert m['batch']==len(rows) and len(v)==m['rendered'] and abs(sum(v)/len(v)-m['generatedNodes'])<1e-6
        rows.append(m);counts.append(v)
    status=json.loads(lines[-1])
    save(hist,counts)
    save(path,dict(rows=rows,updated=time.time(),**status))
    print(time.ctime(),len(rows),status,flush=True)
    return status
if __name__=='__main__':
    if '--loop' not in sys.argv:sync()
    else:
        while True:
            try:
                if sync()['stopped']:break
            except Exception:traceback.print_exc()
            time.sleep(45)
