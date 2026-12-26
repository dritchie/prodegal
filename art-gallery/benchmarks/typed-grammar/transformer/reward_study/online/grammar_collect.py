"""Receive completed feature matrices from the worker, resuming by verified shard."""
import hashlib,subprocess,sys
from pathlib import Path
D=Path("online/grammar_bench")
code="""
import sys,hashlib,time
from pathlib import Path
for j in range(start,48):
    path=Path(f'{j:03}.npz')
    while not path.exists():time.sleep(2)
    raw=path.read_bytes()
    sys.stdout.buffer.write(len(raw).to_bytes(8,'big')+hashlib.sha256(raw).digest()+raw)
    sys.stdout.buffer.flush()
"""
if __name__=='__main__':
    first=next((j for j in range(48) if not (D/f'{j:03}.npz').exists()),48)
    if first<48:
        remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088; python3 -c 'exec(bytes.fromhex(\""+(f'start={first}\n'+code).encode().hex()+"\"))'"
        with subprocess.Popen([sys.executable,'../../../title-lora/cuda/remote.py','--host','kalachakra',remote],stdout=-1) as p:
            for j in range(first,48):
                n=int.from_bytes(p.stdout.read(8),'big')
                assert 0<n<3000000,n
                digest=p.stdout.read(32)
                raw=p.stdout.read(n)
                assert hashlib.sha256(raw).digest()==digest
                tmp=D/'recv.tmp'
                tmp.write_bytes(raw);tmp.replace(D/f'{j:03}.npz')
                print('Received',j,flush=True)
            assert not p.wait()
