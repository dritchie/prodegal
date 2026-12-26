"""Run from online/ under portable/watch.py. Only send resized images to Kalachakra."""
import sys,time,hashlib,subprocess
from pathlib import Path
code="""
import sys,hashlib,os
f=sys.stdin.buffer
for i in range(20):
    n=int.from_bytes(f.read(8),'big')
    assert 0<n<512*1024*1024
    h=f.read(32)
    d=f.read(n)
    assert n==len(d) and hashlib.sha256(d).digest()==h
    with open('upload.tmp','wb') as stream:stream.write(d)
    os.replace('upload.tmp',f'{i:03}.zip')
"""
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/active3 && python3 -c 'exec(bytes.fromhex(\""+code.encode().hex()+"\"))'"
with subprocess.Popen([sys.executable,'../../../../title-lora/cuda/remote.py','--host','kalachakra',remote],stdin=-1) as p:
    for j in range(20):
        file=Path(f'grammar_active3/{j:03}.zip')
        while not file.exists():time.sleep(2)
        raw=file.read_bytes()
        p.stdin.write(len(raw).to_bytes(8,'big')+hashlib.sha256(raw).digest()+raw)
        print(j,flush=True)
    p.stdin.close()
    assert p.wait()==0
