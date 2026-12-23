"""Incrementally mirror generated node counts for the two keeper training segments."""
import json,sys,subprocess,time,traceback
from keeper_e10_draw import out
from keeper_e10_render import save
from pathlib import Path

def extract(start):
    for step in range(start,1250):
        root=Path('runs/keeper-e10.v2'+('-1000' if step>=500 else '-500' if step>=250 else ''))
        if step>=750:root=Path('runs/keeper-e10.v3-1000')
        if step>=1000:root=Path("runs/keeper-e10.v3-1250")
        path=root/f'batch-{step}.json'
        if not path.exists():break
        rows=json.loads(path.read_text())['rows']
        print(json.dumps(sorted(r['generatedNodes'] for r in rows if r['stage']=='rendered')))

if __name__=='__main__':
    import inspect
    path=out/'node-counts.json'
    counts=json.loads(path.read_text()) if path.exists() else []
    while len(counts)<1250:
        try:
            code='import json\nfrom pathlib import Path\n'+inspect.getsource(extract)+f'\nextract({len(counts)})\n'
            raw=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','cd ~/prodegal && python3 -'],input=code.encode(),timeout=100)
            rows=json.loads((out/'rl1250.json').read_text())['rows']
            for row,line in zip(rows[len(counts):1250],raw.splitlines()):
                values=json.loads(line)
                assert len(values)==row['rendered'] and abs(sum(values)/len(values)-row['generatedNodes'])<1e-6
                counts.append(values)
            save(path,counts)
            print(time.ctime(),len(counts),flush=True)
        except Exception:traceback.print_exc()
        if len(counts)<1250:time.sleep(45)
