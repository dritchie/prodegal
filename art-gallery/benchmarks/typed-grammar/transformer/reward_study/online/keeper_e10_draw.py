from pathlib import Path
import subprocess as sp,json,sys,gzip
d=Path('online/keeper_e10_live')
out=Path('../../../../dist/graph-training/rloo/keeper-e10/live')
for p in [d,out]:p.mkdir(parents=True,exist_ok=True)
def fetch(start,stop):
    cmd=f'cd ~/prodegal && PATH=tools/node-v22.16.0-linux-x64/bin:$PATH PYTHONPATH=tools/quant-packages:src/rloo.rWm79o HF_HUB_OFFLINE=1 envs/title-lora/bin/python - {start} {stop}'
    with open('online/keeper_e10_sample.py','rb') as src,sp.Popen([sys.executable,'../../../title-lora/cuda/remote.py',cmd],stdin=src,stdout=sp.PIPE) as p:
        for b in range(start,stop):
            n=int.from_bytes(p.stdout.read(8),'big')
            assert 0<n<50000000,n
            blob=p.stdout.read(n)
            obj=json.loads(gzip.decompress(blob))
            assert len(obj['rows'])==64 and obj['seed']==6301200+b
            dest=d/f'{b}.json.gz'
            tmp=dest.with_suffix('.part')
            tmp.write_bytes(blob)
            tmp.replace(dest)
            print('Sampled',b,flush=True)
        assert p.wait()==0
if __name__=='__main__':fetch(int(sys.argv[1]),int(sys.argv[2]))
