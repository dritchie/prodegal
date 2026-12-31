"""Second GPU optionally samples, renders and embeds half a rollout. Credit and learning remain global."""
import os,sys,subprocess,time,atexit
from multiprocessing import Pipe
from multiprocessing.connection import Connection
import numpy as np

def serve(Renderer,pixels,score,net=None,js=None,draw=None):
    with Connection(int(os.environ['PRODEGAL_RENDER_FD'])) as conn, Renderer('cuda',microbatch=16,cpu_workers=2,resolution=384) as renderer:
        while True:
            try:rows,folder=conn.recv()
            except EOFError:return
            if isinstance(rows,str) and rows=='generate':
                import torch
                seed,weights=folder
                net.load_state_dict({k:torch.from_numpy(v) for k,v in weights.items()})
                torch.cuda.synchronize()
                conn.send(seed)
                conn.send(draw(js,seed,64))
                continue
            images=pixels(renderer,rows,folder,auditing=True)
            conn.send((images,[r.get('error') for r in rows]))
            conn.send(score([images[i] for i in sorted(images)])[2])

class Pair:
    def __init__(self,split=False):
        self.conn,child=Pipe()
        fd=child.fileno()
        args=[sys.executable,'-u','grammar_pilot.py','--continuous','--coverage']
        if split:args.extend(['--dual-render','--split-generation'])
        self.worker=subprocess.Popen(args,
            env=dict(os.environ,CUDA_VISIBLE_DEVICES='1',PRODEGAL_RENDER_FD=str(fd)),
            pass_fds=(fd,))
        child.close()
        atexit.register(self.close)
    def close(self):
        self.conn.close()
        try:self.worker.wait(timeout=5)
        except subprocess.TimeoutExpired:self.worker.terminate()
    def recv(self):
        if not self.conn.poll(600):raise TimeoutError('Second renderer stalled')
        return self.conn.recv()
    def generate(self,net,js,seed,draw):
        # Use a separate 32-bit CUDA seed stream, stable across supervisor retries.
        other_seed=seed ^ (1<<31)
        start=time.monotonic()
        weights={k:v.detach().cpu().numpy() for k,v in net.state_dict().items()}
        self.conn.send(('generate',(other_seed,weights)))
        if self.recv()!=other_seed:raise RuntimeError('Generation worker out of sync')
        self.sync_seconds=time.monotonic()-start
        left,a=draw(js,seed,64)
        right,b=self.recv()
        if not len(left)==len(right)==len(a)==len(b)==64:
            raise RuntimeError('Incomplete generation shard')
        return left+right,a+b
    def collect(self,renderer,rows,folder,pixels,score,predict,head):
        assert len(rows)==128
        self.conn.send((rows[64:],folder))
        images=pixels(renderer,rows[:64],folder)
        first=sorted(images)
        other,errors=self.recv()
        for r,error in zip(rows[64:],errors):
            if error is not None:r['error']=error
        images.update({64+i:im for i,im in other.items()})
        assert len(images)>=.9*len(rows)
        rendered=time.monotonic()
        left=score([images[i] for i in first])[2]
        right=self.recv()
        assert len(left)==len(first) and len(right)==len(other)
        features=np.concatenate((left,right))
        return images,rendered,predict(features,head),features
