"""Matched coverage timings. Force recorded grammar paths while still sampling every token."""
import os, sys, time, json, subprocess
from pathlib import Path
from multiprocessing import Pipe
from multiprocessing.connection import Connection
import grammar_dual
import torch
import numpy as np

work = Path('gpu-bench')
clock = time.monotonic

def generate(p, js, count, seed, compact=False, tape=None):
    # Keep the grammar, sampler and RNG shapes unchanged. Compact only the expensive
    # attention/FFN path, moving KV prefixes when at least a quarter have finished.
    original = p.net.hidden
    ask = p.ev.ask
    saved = []
    active = list(range(count))
    index = None
    def capture(proc,msg):
        if 'actions' in msg:
            if tape is None:
                saved.append(msg['actions'])
            else:
                msg['actions'] = tape[len(saved)]
                saved.append(None)
        return ask(proc,msg)
    def hidden(x,u,cache,t):
        nonlocal active,index
        keep = [j for j,i in enumerate(active) if p.state[i] and 'ops' not in p.state[i] and 'error' not in p.state[i]]
        if len(keep) <= .75*len(active):
            active = [active[j] for j in keep]
            index = torch.tensor(active,device=x.device)
            take = torch.tensor(keep,device=x.device)
            for pair in cache:
                for v in pair:
                    v[:len(active),:,:t].copy_(v[:,:,:t].index_select(0,take))
        if index is None:
            return original(x,u,cache,t)
        small = [(k[:len(active)],v[:len(active)]) for k,v in cache]
        h = original(x.index_select(0,index),u.index_select(0,index),small,t)
        return h.new_zeros((count,1,h.size(2))).index_copy_(0,index,h)
    p.ev.ask = capture
    if compact: p.net.hidden = hidden
    p.hist = [[] for _ in range(count)]
    torch.manual_seed(seed)
    try:
        rows = p.ev.generate(p.net,p.data,js,count,2560)
        assert all(len(h)==r['length'] for h,r in zip(p.hist,rows))
        return rows,p.hist,saved
    finally:
        p.ev.ask = ask
        p.net.hidden = original

def worker(Renderer,pixels,score):
    p=sys.modules['grammar_pilot']
    with Connection(int(os.environ['PRODEGAL_RENDER_FD'])) as c, p.bridge() as js, Renderer('cuda',microbatch=16,cpu_workers=2,resolution=384) as renderer:
        c.send('ready')
        while True:
            try: cmd,args=c.recv()
            except EOFError: return
            if cmd=='sync':
                p.net.load_state_dict({k:torch.from_numpy(v) for k,v in args.items()})
                torch.cuda.synchronize()
                c.send('ok')
            elif cmd=='draw':
                rows,h,_=generate(p,js,64,*args)
                c.send((rows,h))
            else:
                images=pixels(renderer,args,work,auditing=True)
                start=clock()
                c.send((images,[r.get('error') for r in args]))
                elapsed=clock()-start
                c.send((score([images[i] for i in sorted(images)])[2],elapsed))

def main(p):
    state=torch.load(work/'fixed.pt',map_location='cpu',weights_only=True)
    p.target.history=state['coverage_load'].numpy()
    parent,child=Pipe()
    fd=child.fileno()
    proc=subprocess.Popen([sys.executable,'-u',__file__,*sys.argv[1:]],
        env=dict(os.environ,CUDA_VISIBLE_DEVICES='1',PRODEGAL_RENDER_FD=str(fd)),pass_fds=(fd,))
    child.close()
    def recv():
        if not parent.poll(180): raise TimeoutError('GPU 1')
        return parent.recv()
    try:
        assert recv()=='ready'
        with p.bridge() as js,p.Renderer('cuda',microbatch=16,cpu_workers=4,resolution=384) as renderer:
            for j in range(-1,4):
                if (work/'STOP').exists(): return
                dest=work/f'{j}.json'
                if j>=0 and dest.exists(): continue
                p.net.load_state_dict(state['model'])
                opt=torch.optim.AdamW(p.net.parameters(),lr=1e-6,weight_decay=0.,fused=True)
                opt.load_state_dict(state['optimizer'])
                torch.cuda.synchronize()
                seed=938000+j
                m=dict(step=state['step'],seed=seed)
                start=clock()
                rows,traces,tape=generate(p,js,128,seed)
                m['base']=clock()-start
                m['length']=max(map(len,traces))
                m['positions']=sum(map(len,traces))
                print(j,m)
                start=clock()
                parent.send(('sync',{k:v.detach().cpu().numpy() for k,v in p.net.state_dict().items()}))
                assert recv()=='ok'
                m['sync']=clock()-start
                halves=[[a[i:i+64] for a in tape] for i in (0,64)]
                # Replay tapes are benchmark-only. Split timing includes their transfer.
                for mode in ['compact','split','both']:
                    start=clock()
                    if mode=='compact':
                        drawn,_,_=generate(p,js,128,seed,True,tape)
                    else:
                        parent.send(('draw',(seed+100,mode=='both',halves[1])))
                        drawn,_,_=generate(p,js,64,seed,mode=='both',halves[0])
                        other,_=recv()
                        drawn+=other
                    m[mode]=clock()-start
                    assert drawn==rows,mode
                    print(j,mode,m[mode])
                for split in ([True,False] if j%2 else [False,True]):
                    label='dual' if split else 'single'
                    start=clock()
                    if split: parent.send(('render',rows[64:]))
                    imgs=p.pixels(renderer,rows[:64] if split else rows,work)
                    left=sorted(imgs)
                    wait=clock()
                    if split:
                        other,errors=recv()
                        imgs.update({64+i:v for i,v in other.items()})
                        m['wait']=clock()-wait
                    rendered=clock()
                    features=p.score([imgs[i] for i in left])[2]
                    if split:
                        right,m['send']=recv()
                        features=np.concatenate((features,right))
                    q=p.predict(features,p.head)
                    m[label+'Render']=rendered-start
                    m[label+'Score']=clock()-rendered
                    if 'valid' in m:
                        assert ix==sorted(imgs)
                        m['maxDelta']=float(abs(q-previous).max())
                    previous=q
                    ix=sorted(imgs)
                    m['valid']=len(ix)
                    print(j,label,len(ix),clock()-start)
                start=clock()
                _,v,_=p.target.compute(q,features,work)
                adv=np.zeros(128)
                adv[ix]=v
                m['credit']=clock()-start
                start=clock()
                items,kl=p.replay(traces,adv)
                for _ in range(2):p.policy.update(items,opt,'global')
                assert np.isfinite(p.policy.evaluate(items)['kl'])
                torch.cuda.synchronize()
                m['update']=clock()-start
                del items,opt
                print(j,m)
                dest.with_suffix('.tmp').write_text(json.dumps(m))
                dest.with_suffix('.tmp').replace(dest)
    finally:
        parent.close()
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:proc.terminate()

if __name__=='__main__':
    grammar_dual.serve=worker
    import grammar_pilot as p
    main(p)
