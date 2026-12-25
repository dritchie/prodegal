"""One working directory per GPU machine. Never read a historical run."""
import argparse,os,sys,hashlib,subprocess,gzip,json,tempfile,fcntl
from pathlib import Path
here=Path(__file__).resolve().parent
lang=here.parent/'language'
renderer=here.parent/'renderer'
transformer=here.parent/'transformer'
python=sys.executable

def run(*cmd,**kw):
    subprocess.run(list(map(str,cmd)),check=True,**kw)

def check(gpu):
    with tempfile.TemporaryDirectory() as tmp:
        run('node',lang/'corpus.mjs',tmp,input=b'{"part":0,"size":1000,"first":0}\n',stdout=subprocess.DEVNULL)
        data=gzip.decompress((Path(tmp)/'part-0000.jsonl.gz').read_bytes())
        if hashlib.sha256(data).hexdigest()!='e414d2c21c503e2ed3c3e318be748314f3070f53fe56694007497c6a5013a968':
            raise ValueError('Generator fixture mismatch. Use a separate corpus directory.')
        print('Generator fixture OK')
        if gpu:
            sys.path[:0]=[str(lang),str(renderer)]
            import _growth,torch
            from filter192 import Session
            from ctypes import CDLL
            CDLL(str(renderer/'_fused.so'))
            rows=list(map(json.loads,data.splitlines()[:32]))
            session=Session()
            try:
                result=session.render(rows)
                assert len(result)==32 and not any(isinstance(x,str) for x in result)
                assert result[3][0]==1
                print('CUDA batch 32 OK',session.device)
            finally:session.close()

def main():
    p=argparse.ArgumentParser()
    p.add_argument('stage',choices=['fixture','check','generate','filter','tokens','train'])
    p.add_argument('--work',type=Path,default=here/'runtime')
    p.add_argument('--workers',type=int,default=8)
    p.add_argument('--epoch',type=int,default=1)
    args=p.parse_args()
    if not __debug__:raise RuntimeError('Python assertions must be enabled')
    work=args.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    os.chdir(work)
    os.environ['PYTHONPATH']=os.pathsep.join(map(str,[renderer,lang,transformer]))
    os.environ['ART_LANGUAGE']=str(lang)
    stage=args.stage
    if stage in ('fixture','check'):return check(stage=='check')
    guard=Path('pipeline.lock').open('a')
    fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
    if stage=='generate':
        check(False)
        run(python,lang/'corpus.py','graphs','--workers',args.workers)
        run(python,lang/'verify-corpus.py','graphs')
    elif stage=='filter':
        assert json.loads(Path('graphs/verification.json').read_text())['phase']=='verified'
        # Either process exiting abnormally must restart both from durable reports.
        import time
        children=[]
        try:
            for name in ('refill192.py','filter192.py'):
                children.append(subprocess.Popen([python,'-u',str(lang/name)]))
            while any(proc.poll() is None for proc in children):
                if any(proc.returncode not in (None,0) for proc in children):break
                time.sleep(2)
            if any(proc.poll()!=0 for proc in children):raise RuntimeError('Filter pair interrupted')
            assert json.loads(Path('filter192/manifest.json').read_text())['kept']==1000000
        finally:
            for proc in children:
                if proc.poll() is None:proc.terminate()
            for proc in children:proc.wait()
    elif stage=='tokens':
        run(python,here/'tokens.py','--workers',args.workers)
    elif stage=='train':
        assert args.epoch>=1
        os.environ['ART_TOKENS']=str(work/'tokens')
        out=Path('training')/f'epoch-{args.epoch:03d}'
        resume=(out/'latest.pt').exists()
        options=['--resume'] if resume else ([args.epoch,out.parent/f'epoch-{args.epoch-1:03d}','--extend'] if args.epoch>1 else [])
        run(python,transformer/'train.py',out,*options)
        assert json.loads((out/'events.jsonl').read_text().splitlines()[-1])['complete']

if __name__=='__main__':main()
