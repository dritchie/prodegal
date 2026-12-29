"""Called by the supervised trends publisher before each checkpoint goes live."""
from pathlib import Path
import json,subprocess,sys
def update(folder,steps):
    here=Path(__file__).resolve().parent
    dest=folder/'mmd-history.json'
    rows=json.loads(dest.read_bytes()) if dest.exists() else []
    missing=sorted(set(steps)-{r['step'] for r in rows})
    if not missing:return
    cmd='cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088 && source ../../../env.sh && python grammar_mmd_history.py '+('--supervised ' if folder.name=='sl9' else '')+' '.join(str(int(n)) for n in missing)
    raw=subprocess.check_output([sys.executable,'../../../../title-lora/cuda/remote.py','--host','kalachakra',cmd],cwd=here,timeout=300)
    added=json.loads(raw.splitlines()[-1])
    assert [r['step'] for r in added]==missing
    rows.extend(added)
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(sorted(rows,key=lambda r:r['step']),allow_nan=False))
    tmp.replace(dest)
if __name__=='__main__':
    path=Path('../../../../../dist/graph-training/rloo/keeper-e10/mmd9')
    update(path,[0,*json.loads((path/'run.json').read_bytes())['ready']])
