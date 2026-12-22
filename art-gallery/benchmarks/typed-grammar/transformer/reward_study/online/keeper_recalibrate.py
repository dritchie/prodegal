"""Re-score the original calibration draws and rebuild the rolling archive at 384."""
from round import Online, out, torch, np, json, rr, BATCH
old=out.parent/'keeper-e10.v2-1000'
state=torch.load(old/'policy-750.pt',map_location='cpu',weights_only=True)
assert state['step']==750 and state['optimizer']['state']
steps=[]
prev=[]
for j in reversed(range(700,750)):
    f=np.load(old/f'features-{j}.npz')
    steps.insert(0,j)
    prev.insert(0,f['sig'])
    if sum(map(len,prev))>=rr.ARCHIVE:break
assert np.array_equal(np.vstack(prev)[-rr.ARCHIVE:],state['archive'].numpy())
sc=Online()
def batch(key,ids,start):
    path=out/f'replay-{key}.pt'
    if not path.exists():
        rows,valid,v,_,pix=sc.score(ids,start)
        assert pix[valid[0]].shape==(384,384,3)
        rr.save((valid,v,[rows[i]['tips'] for i in valid]),path)
    return torch.load(path,weights_only=True,map_location='cpu')
try:
    scores=[]
    for j in range(3):
        a=json.loads((out.parent/f'keeper-e10.v1/0-{j}.json').read_text())
        valid,v,q=batch(f'q{j}',a['ids'],a['start'])
        assert valid==a['valid']
        scores.extend(q)
    assert len(scores)==383
    np.save(out/'cal.npy',np.asarray(scores,dtype=np.float32))
    print('keeper',np.mean(scores),np.std(scores))
    current=[]
    for j in steps:
        ids=json.loads((old/f'batch-{j}.json').read_text())['ids']
        valid,v,_=batch(f'a{j}',ids,91000000+(j+6)*BATCH)
        assert np.array_equal(valid,np.load(old/f'features-{j}.npz')['valid'])
        current.append(v)
        print('archive',j,len(v))
    vectors=[]
    for j,line in enumerate((out.parent/'rloo.rWm79o/calibration.jsonl').read_text().splitlines()):
        _,v,_=batch(f'd{j}',json.loads(line),j*BATCH)
        vectors.append(v)
        print('distance',j,len(v))
    assert len(vectors)==64
    v=torch.cat(vectors)
    d=rr.distance(v[rr.ARCHIVE:],v[:rr.ARCHIVE])
    stats=dict(dmean=d.mean().item(),dsd=d.std().item())
    print(stats)
    rr.save(dict(stats=stats,archive=torch.cat(current)[-rr.ARCHIVE:].clone()),out/'reference.pt')
finally:sc.close()
