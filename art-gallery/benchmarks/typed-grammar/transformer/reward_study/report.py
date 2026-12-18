"""Generate the localhost benchmark data. No human test decisions go into fitting."""
from compare import *

full=np.load(work/'scores.npz')
results=read(work/'summary.json')
rows=[]
def summary(v):
    corrects=correct(v)
    return [float(corrects.mean()),float(corrects[:,2].mean())]
for j,r in enumerate(blind):
    row=dict(id=j+1,version=r['version'],kind=r['kind'],images=r['images'],reason=r['reason'],
             best=r['images'].index(r['best']) if r['best'] else None,
             worst=r['images'].index(r['worst']) if r['worst'] else None,
             judges=rank[:,j].tolist(),confidence=conf[:,j].tolist(),responses=actions[:,j].tolist(),consensus=choice[j])
    if r['kind']!='variant':
        row['scores']={k:full[k][indices([r])[0]].tolist() for k in full.files}
    rows.append(row)
judges=[summary(panel(np.eye(3,dtype=int)[i,:,None]*np.ones_like(conf))) for i in range(3)]
out=dict(rows=rows,models=results,judges=judges+[summary(majority),summary(weighted)])
(root/'judges-local.json').write_text(json.dumps(out,allow_nan=False))
