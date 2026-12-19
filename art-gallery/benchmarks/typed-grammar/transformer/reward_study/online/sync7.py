"""Fetch completed batches incrementally and rebuild the local report."""
from pathlib import Path
import subprocess as sp,sys,time
from round_paths import run,start,number
assert number in (7,8,9,10,11,12)
run.mkdir(exist_ok=True,parents=True)
def sync():
    local=run/'metrics.jsonl'
    n=len(local.read_text().splitlines()) if local.exists() else 0
    cmd=f"""set -e; cd ~/prodegal/runs/{run.name};
count=$(wc -l <metrics.jsonl);
tmp=$(mktemp -d);
head -n "$count" metrics.jsonl > "$tmp/metrics.jsonl";
files=();
for ((i={start}+{n}; i<{start}+count; i++)); do
 files+=(batch-$i.json features-$i.npz);
 if (( (i-{start})%50==0 )); then files+=($i-*.webp); fi;
done;
tar -cf - run.log "${{files[@]}}" -C "$tmp" metrics.jsonl;
unlink "$tmp/metrics.jsonl"; rmdir "$tmp";
"""
    with sp.Popen([sys.executable,'../../../title-lora/cuda/remote.py',cmd],stdout=sp.PIPE) as proc:
        sp.run(['tar','-xf','-','-C',run],stdin=proc.stdout,check=True)
        if proc.wait(): raise sp.CalledProcessError(proc.returncode, "remote")
    count=len(local.read_text().splitlines())
    if count:
        sp.run([sys.executable,'online/report.py',{7:'--seventh',8:'--eighth',9:'--ninth',10:'--tenth',11:'--eleventh',12:'--twelfth'}[number]],check=True,stdout=sp.DEVNULL)
    print(count,flush=True)
    return count
if __name__=='__main__':
    last=-1
    stale=0
    while True:
        try: n=sync()
        except sp.CalledProcessError: n=last
        stale=stale+1 if n==last else 0
        if stale>=5:raise RuntimeError('Check remote progress')
        if n==253 or '--once' in sys.argv:break
        last=n
        time.sleep(100)
