"""Copy checksummed, complete benchmark outputs from the isolated Aerlevsedi run."""
import hashlib,io,subprocess as sp,sys,tarfile,time
from pathlib import Path
d=Path('balanced')
(d/'fits').mkdir(exist_ok=True)
root='~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced'
def remote(cmd):
    return sp.check_output([sys.executable,'../../../../title-lora/cuda/remote.py','--host','aerlevsedi',f'cd {root} && '+cmd],timeout=180)
while True:
    print(time.ctime(),flush=True)
    status=remote('tail -2 extract.log; tail -2 fit.log; tail -2 blind.log; test ! -f blind-results.npz || echo READY').decode()
    print(status,flush=True)
    if status.endswith('READY\n'):break
    time.sleep(60)
blob=remote('tar cf - fits blind-results.npz')
checks={k:v for v,k in (line.split() for line in remote('sha256sum fits/* blind-results.npz').decode().splitlines())}
with tarfile.open(fileobj=io.BytesIO(blob)) as tar:
    for f in tar:
        if not f.isfile():continue
        p=Path(f.name)
        assert p.parent==Path('fits') or f.name=='blind-results.npz'
        raw=tar.extractfile(f).read()
        assert hashlib.sha256(raw).hexdigest()==checks.pop(f.name)
        (d/p).write_bytes(raw)
assert not checks and len(list((d/'fits').glob('*.npz')))==20
sp.run(['python3.10','-u','balanced_heads_report.py'],check=True)
print('complete')
