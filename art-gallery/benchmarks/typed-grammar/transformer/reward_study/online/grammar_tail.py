"""Exploratory out-of-fold diagnostics across the grammar review, no refitting."""
import numpy as np,json,io,zipfile
from pathlib import Path
from PIL import Image
D=Path(__file__).parent/'grammar_bench'
def flatness(j):
    result=[]
    with zipfile.ZipFile(D/f'{j:03}.zip') as z:
        for k in z.namelist():
            if not k.startswith('224/'):continue
            im=np.asarray(Image.open(io.BytesIO(z.read(k))).convert('RGB'),dtype=np.int16)
            delta=np.maximum(abs(im[1:,1:]-im[:-1,1:]),abs(im[1:,1:]-im[1:,:-1])).max(-1)
            result.append([(delta<=t).mean() for t in (1,3,8)])
    return result
def scores():
    split=np.load(D/'split.npz')
    ids,y,f=split['ids'],split['y']==1,split['fold']
    models={}
    for name,p in json.loads((D/'fresh-plan.json').read_bytes()).items():
        s=np.zeros(len(ids))
        for j in range(5):
            if 'moe' in name:s[f==j]=np.load(D/f"Grammar-m{p['idx']}-{j}.npz")['scores']
            else:s[f==j]=np.load(D/f'{name}-{j}.npz')['scores'][p['idx']]
        prob=1/(1+np.exp(-s))
        rank=np.empty(len(ids))
        for j in range(5):
            m=f==j;rank[m]=s[m].argsort().argsort()/m.sum()
        models[name]=(prob,rank)
    return ids,y,f,models
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    if not (D/'flat.npy').exists():
        with ProcessPoolExecutor(5) as p:np.save(D/'flat.npy',np.vstack(list(p.map(flatness,range(48)))))
    ids,y,f,models=scores()
    p,r=models['Grammar-w1']
    x=np.load(D/'x.npy').astype('f')
    near=np.zeros((len(y),50),int)
    for j in range(5):
        ix=np.where(f==j)[0]; tr=np.where((f!=0)&(f!=j))[0]
        sims=x[ix]@x[tr].T
        near[ix]=tr[(-sims).argsort()[:,:50]]
    np.save(D/'neighbors.npy',near)
    flat=np.load(D/'flat.npy')
    for a in flat.T:
        for g in np.array_split(a.argsort(),5):
            pos=g[y[g]];neg=g[~y[g]]
            print('%.3f'%a[g].mean(),len(pos),round(p[g].sum(),1),sum(r[pos]<.5),sum(r[pos]>=.9),round((r[pos,None]>r[neg]).mean(),3),round(100*y[near[pos]].mean(),2))
        print()
    for t in [.01,.02,.05,.1]:
        low=y&(p<t)
        print(t,low.sum(),sum(p<t),round(p[p<t].sum(),1),sum(~y[near[low]].any(1)),sum((r<.5)&low))
    print('bottom half',sum(y&(r<.5)),sum(p[r<.5]))
    low=y&(r<.5)
    for key,(v,z) in models.items():print(key,sum(y&(z<.5)),sum(low&(z>=.5)),sum(low&(z>=.75)),sum(y&(v<.02)))
    path=D/'misses.png'
    sheet=Image.new('RGB',(960,640))
    for j,i in enumerate(np.where(y)[0][p[y].argsort()[:24]]):
        with zipfile.ZipFile(D/f'{i//256:03}.zip') as z:
            sheet.paste(Image.open(io.BytesIO(z.read(f'224/{ids[i]}'))).resize((159,159)),((j%6)*160,(j//6)*160))
    sheet.save(path)
    # Label-free local percentiles among other out-of-fold predictions in the same fold.
    fam=np.load(D/'split.npz')['fam']
    local=np.zeros(len(y))
    for j in range(5):
        ix=np.where(f==j)[0]
        sims=x[ix]@x[ix].T
        sims[fam[ix,None]==fam[ix]]=-np.inf
        peers=ix[(-sims).argsort()[:,:50]]
        local[ix]=(p[ix,None]>p[peers]).mean(1)
    print('low local scores',np.round(local[low],2))
    order=np.argsort(flat[:,1]);sparse=np.zeros(len(y),bool);sparse[order[3*len(y)//5:]]=True
    print('sparse, remaining')
    for m in (sparse,~sparse):
        print(m.sum(),sum(m&y),p[m].sum(),sum(m&low),sum(y&m&(r>=.9)),sum(y&m&(p<.02)),sum(y&m&(local>=.9)))
    for k in [0,.2,.5,1.]:
        selected=np.zeros(len(y),bool)
        for j in range(5):
            ix=np.where(f==j)[0]
            n=round(len(ix)/10)
            keep=ix[r[ix].argsort()[::-1][:round((1-k)*n)]]
            selected[keep]=True
            rest=ix[~selected[ix]]
            if n>len(keep):selected[rest[np.lexsort((r[rest],local[rest]))[::-1][:n-len(keep)]]]=True
        print(k,sum(selected),sum(selected&y),sum(selected&y&sparse),sum(selected&low),sum(selected&sparse))
    report=Path(__file__).resolve().parents[5]/'dist/graph-training/rloo/keeper-e10'
    def card(i):
        return dict(id=int(ids[i]),keep=bool(y[i]),p=float(p[i]))
    rows=[]
    for i in np.where(y)[0][p[y].argsort()]:
        peers=near[i]
        rows.append(dict(**card(i),rank=float(r[i]),local=float(local[i]),neighbors=[card(j) for j in peers[:5]],
            n=int(y[peers].sum()),alternatives={k:float(z[i]) for k,(v,z) in models.items()}))
    (report/'grammar-tail.json').write_text(json.dumps(rows))
