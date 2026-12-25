"""Run real CUDA forward/backward and trainer recovery on a disposable fixture only."""
from pathlib import Path
import gzip,hashlib,json,os,subprocess,sys,tempfile
from tokens import build
here=Path(__file__).resolve().parent
with tempfile.TemporaryDirectory(dir=here/'state') as temp:
    work=Path(temp)
    src=work/'fixture'
    src.mkdir()
    subprocess.run(['node',here.parent/'language/corpus.mjs',src],input=b'{"part":0,"first":0,"size":1000}\n',stdout=subprocess.DEVNULL,check=True)
    file=src/'part-0000.jsonl.gz'
    assert hashlib.sha256(gzip.decompress(file.read_bytes())).hexdigest()=='e414d2c21c503e2ed3c3e318be748314f3070f53fe56694007497c6a5013a968'
    # Small fixture for checking the training code. No examples enter the actual dataset.
    (src/'manifest.json').write_text('{"kept":1000,"shards":1}')
    build(src,work/'tokens',1,True)
    def train(*args):
        subprocess.run([sys.executable,here.parent/'transformer/train.py',*args],
                       cwd=work,env=dict(os.environ,ART_TOKENS=str(work/'tokens')),check=True)
    train('e1')
    train('e2','2','e1','--extend')
    train('e2','--resume')
    metrics=[json.loads(line) for line in (work/'e2/events.jsonl').read_text().splitlines()]
    assert all(m['complete'] and m['epoch']==2 for m in metrics[-2:])
    assert metrics[-1]['full_validation']==metrics[-2]['full_validation']
    print('CUDA optimizer, epoch extension and checkpoint reload passed')
