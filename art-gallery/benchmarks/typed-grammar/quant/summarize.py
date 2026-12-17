"""Report paired measurements. Do not select the quantizer using aesthetic scores."""
from pathlib import Path
import json,numpy as np
root=Path('runs/quant-v1')
dest=root/'review'
rows=sorted((json.loads(p.read_text()) for p in root.glob('*.metrics')),key=lambda row:row['i'])
matched=[r for r in rows if not r['errors']]
vectors=np.stack([np.load(root/f"{r['i']}.npy") for r in matched])
def get(k):return np.array([r[k] for r in matched])
score,similarity,contrast,pixels,cos=[get(k) for k in ['score','ssim','contrast','mae','cos']]
def changed(a,b):
    return int(((a>=.05)&(b<.01)).sum())
summary=[]
for i in range(5):
    feats=vectors[:,i]
    matrix=feats@feats.T
    dist=1-matrix[np.triu_indices(len(feats),1)]
    np.fill_diagonal(matrix,-np.inf)
    delta=score[:,i]-score[:,0]
    summary.append(dict(
        ssim=float(np.median(similarity[:,i])),ssim10=float(np.quantile(similarity[:,i],.1)),
        mae=float(pixels[:,i].mean()),cos=float(np.median(cos[:,i])),cos10=float(np.quantile(cos[:,i],.1)),
        under90=int((cos[:,i]<.90).sum()),large=int((pixels[:,i]>.1).sum()),newFlat=changed(contrast[:,0],contrast[:,i]),
        flat=int((contrast[:,i]<.01).sum()),score=float(score[:,i].mean()),
        delta=float(delta.mean()),absDelta=float(np.abs(delta).mean()),distance=float(dist.mean()),
        nearest=float(np.median(1-matrix.max(1)))))
print('measured',len(rows),'matched',len(matched))
for d in summary:print({k:round(v,4) for k,v in d.items()})
inspect=[r['i'] for r in sorted(matched,key=lambda r:r['cos'][3])[:6]]
inspect+=[r['i'] for r in sorted(matched,key=lambda r:r['cos'][4]-r['cos'][3],reverse=True)[:4]]
inspect+=[r['i'] for r in sorted(matched,key=lambda r:r['score'][3]-r['score'][0],reverse=True)[:3]]
inspect+=[r['i'] for r in matched[:6]]
print('inspect',*inspect)
(dest/'review.json').write_text(json.dumps(dict(rows=rows,matched=len(matched),summary=summary,inspect=inspect),allow_nan=False))
