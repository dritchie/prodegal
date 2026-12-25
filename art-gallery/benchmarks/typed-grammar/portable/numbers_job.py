"""Run under watch.py on the worker. Never load CUDA while waiting for the corpus."""
import json,os,fcntl,time,sys,subprocess,hashlib
from pathlib import Path
here=Path(__file__).resolve().parent
dest=Path('training/numbers')
def phase(name):
    tmp=dest/'progress.tmp'
    tmp.write_text(json.dumps(dict(phase=name,time=time.time())))
    tmp.replace(dest/'progress.json')
    print(name,flush=True)
def ready():
    for p in ('filter192/manifest.json','filter192/status.json','metadata/verified-prefix.json'):
        if not Path(p).exists():return False
    m,s,v=[json.loads(Path(p).read_bytes()) for p in ('filter192/manifest.json','filter192/status.json','metadata/verified-prefix.json')]
    return m['kept']==s['kept']==1000000 and s['phase']=='complete' and v['shards']==612 and v['failures']==300

def main():
    dest.mkdir(parents=True,exist_ok=True)
    with (dest/'job.lock').open('a') as guard,Path('pipeline.lock').open('a') as lock:
        fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
        phase('Waiting for verified corpus')
        while not ready():time.sleep(60)
        fcntl.flock(lock,fcntl.LOCK_EX)
        if not ready():raise RuntimeError('Corpus changed')
        phase('Preparing split')
        if not (dest/'index.json').exists():
            subprocess.run([sys.executable,'-u',here/'number_data.py'],check=True)
        index=json.loads((dest/'index.json').read_bytes())
        assert [sum(r[0]==k for r in index) for k in range(3)]==[45000,2500,2500]
        assert len(set(r[1] for r in index))==50000
        stats=dict(lengths=[sum(r[k] for r in index)/len(index) for k in (3,5)],split_sha256=hashlib.sha256((dest/'index.json').read_bytes()).hexdigest())
        (dest/'split.json').write_text(json.dumps(stats))
        phase('Training four models')
        subprocess.run([sys.executable,'-u',here/'number_train.py'],check=True)
        phase('Evaluating samples and numerical gradients')
        subprocess.run([sys.executable,'-u',here/'number_eval.py'],check=True)
        assert (dest/'complete.json').exists()
        phase('Complete')
if __name__=='__main__':main()
