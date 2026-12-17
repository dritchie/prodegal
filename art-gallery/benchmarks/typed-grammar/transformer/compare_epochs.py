"""Compare complete epochs on validation data only."""
import json, sys
from pathlib import Path

def folder(i):
    return Path('runs')/('graph15-v1' if i==1 else f'graph15-e{i}')

def summarize(i):
    path=folder(i)
    info=json.loads((path/'events.jsonl').read_text().splitlines()[-1])
    assert info['complete']
    metrics=json.loads((path/'raw/tokens.json').read_text())
    assert abs(info['full_validation']-metrics['all']['loss'])<.002
    parts=[metrics[k] for k in ('operation','reference','seed slot','enum','other')]
    structure=sum(m['loss']*m['n'] for m in parts)/sum(m['n'] for m in parts)
    rows=json.loads((path/'review/review.json').read_text())
    stats=[]
    for t,n in [(1,1024),(.85,512)]:
        a=[r for r in rows if r['temp']==t]
        assert len(a)==n
        b=[r for r in a if r['stage']=='rendered']
        stats.append(dict(t=t,n=n,decoded=sum(r['stage'] not in ('syntax','context') for r in a),
                          rendered=len(b),contrast=sum(r['contrast']<2.55 for r in b),
                          length=sum(r['length'] for r in b)/max(1,len(b))))
    return dict(epoch=i,loss=info['full_validation'],structure=structure,stats=stats,
                numbers=metrics['number']['loss'],refs=metrics['reference']['loss'],
                ops=metrics['operation']['loss'])

if __name__=='__main__':
    epoch=int(sys.argv[1])
    history=[summarize(i) for i in range(1,epoch+1)]
    best=min(history,key=lambda r:r['loss'])['epoch']
    stale=epoch>=3 and all(min(r[k] for r in history[-2:])>=min(r[k] for r in history[:-2])-0.0005
                          for k in ('loss','structure'))
    if epoch>=10:
        # Count even the smallest improvement on the full split.
        stale=epoch-best>=2
    result=dict(history=history,best=best,stale=stale)
    print(json.dumps(result),flush=True)
    if epoch>1:
        (folder(epoch)/'comparison.json').write_text(json.dumps(result))
        if stale:(folder(epoch)/'stop').touch()
