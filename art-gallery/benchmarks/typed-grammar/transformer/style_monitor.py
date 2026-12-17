"""CPU-only, read-only tracking of the RLOO model's image-style distribution."""
import json
from pathlib import Path
import sys
import time
import numpy as np
import torch

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'generator-search'))
import style_encoder as styles


def prototypes(folder):
    file=folder/(styles.SIGNATURE+'.npz')
    if not file.exists():
        from transformers import AutoModel, AutoProcessor
        path=Path('models/neighbor-pinned')/styles.REVISION
        processor=AutoProcessor.from_pretrained(path,local_files_only=True)
        model=AutoModel.from_pretrained(path,local_files_only=True).eval()
        # Use the original prompts, tokenizer, softmax and averaging code.
        original=styles.encoder
        try:
            styles.encoder=lambda:(processor,model,'cpu')
            text,scale=styles.encode_text(styles.PROMPTS)
        finally:
            styles.encoder=original
        assert text.shape==(5,3,768) and np.isfinite(text).all() and scale>0
        np.savez(file,text=text,scale=scale)
    with np.load(file) as data:
        return data['text'],float(data['scale'])


def summarize(rows,x,proto,step,first):
    scores=np.array([r['artclip'] for r in rows])
    assert x.shape==(len(rows),768) and np.isfinite(scores).all()
    assert np.allclose(np.linalg.norm(x,axis=1),1.,atol=1e-4)
    w=styles.probabilities(x,*proto)
    assert np.allclose(w.sum(axis=1),1.)
    leaders=np.argsort(-scores,kind='stable')[:len(rows)//5]
    def distribution(weights):
        p=weights.mean(0)
        return dict(share=p.tolist(),entropy=float(-p@np.log(p)/np.log(len(p))))
    return dict(step=step,first=first,n=len(rows),topN=len(leaders),all=distribution(w),
                top=distribution(w[leaders]),mean=(scores@w/w.sum(axis=0)).tolist(),
                overall=float(scores.mean()))


def calibration(root,proto):
    rows=[]
    vectors=[]
    for i in range(64):
        batch,x=torch.load(root/f'cal-{i:02}.pt',weights_only=True,map_location='cpu')
        valid=[r for r in batch if r['stage']=='rendered']
        assert len(valid)==len(x)
        rows.extend(valid)
        vectors.append(x)
    result=summarize(rows,torch.cat(vectors).numpy(),proto,0,0)
    ref=json.loads((root/'reference.json').read_text())
    assert len(rows)==ref['count'] and abs(result['overall']-ref['mean'])<1e-4
    return result


def window(root,path):
    # The checkpoint is atomically replaced at a training boundary. mmap
    # avoids reading model/optimizer tensors. Never pair rows with the
    # later evaluation-only batch saved at the same policy step.
    ck=torch.load(path,weights_only=True,map_location='cpu',mmap=True)
    step=ck['step']
    x=ck['archive'].numpy().copy()
    del ck
    rows=[]
    i=step
    while len(rows)<len(x):
        i-=1
        parent=root if i<500 else root/'overnight'
        batch=json.loads((parent/f'batch-{i:03}.json').read_text())
        valid=[r for r in batch['rows'] if r['stage']=='rendered']
        assert batch['metrics']['updates']==i+1 and len(valid)==batch['metrics']['rendered']
        assert [r['index'] for r in valid]==sorted(r['index'] for r in valid)
        rows=valid+rows
    return step,i+1,rows[-len(x):],x


def monitor(root):
    torch.set_num_threads(1)
    folder=root/'styles'
    folder.mkdir(exist_ok=True)
    proto=prototypes(folder)
    baseline=calibration(root,proto)
    night=root/'overnight'
    results={}
    previous=None
    def add(path):
        nonlocal previous
        step,first,rows,x=window(root,path)
        if step in results:
            return
        ids=[r['index'] for r in rows]
        if previous is not None:
            old_ids,old=previous
            if ids[0] in old_ids:
                overlap=len(old_ids)-old_ids.index(ids[0])
                assert old_ids[-overlap:]==ids[:overlap] and np.array_equal(old[-overlap:],x[:overlap])
        previous=ids,x
        results[step]=summarize(rows,x,proto,step,first)
        print(step,first,results[step]['all'],flush=True)

    add(root/'latest.pt')
    for path in sorted(night.glob('checkpoint-*.pt'),key=lambda p:int(p.stem.split('-')[1])):
        add(path)
    if (folder/'start.pt').exists():
        add(folder/'start.pt')
    last=None
    while True:
        done=(Path('logs')/(root.name+'-continue-exit.json')).exists()
        current=night/'latest.pt'
        stamp=current.stat().st_mtime_ns
        if stamp!=last or done:
            add(current)
            payload=dict(names=styles.NAMES,signature=styles.SIGNATURE,baseline=baseline,
                         windows=[results[k] for k in sorted(results)],done=done,timestamp=time.time())
            tmp=folder/'summary.tmp'
            tmp.write_text(json.dumps(payload,allow_nan=False))
            tmp.replace(folder/'summary.json')
            last=stamp
        if done:break
        time.sleep(15)


if __name__=='__main__':
    monitor(Path(sys.argv[1]))
