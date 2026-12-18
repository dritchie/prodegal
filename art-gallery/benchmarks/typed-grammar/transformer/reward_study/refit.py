"""Fit on ranked Study 04 groups plus original training groups in a fresh REWARD_WORK."""
from dataset import *
import subprocess,sys
v=read(folder/'artwork-review-v4-28.json')
manifest=read(root/'study-v4.json')
assert v['study']=='prodegal-best-worst-v4' and len(v['votes'])==len(manifest)==28
combined=train.copy()
for i,(r,g) in enumerate(zip(v['votes'],manifest),1):
    assert r['group']==i and r['images']==g['images'] and r['family']==g['family']
    if not r['reason']:
        combined.append(r)
        keys.extend(r['images'])
assert len(combined)==85 and len(test)==16
ids=[k.split('/')[-1] for k in keys]
assert len(set(ids))==len(ids)
edges=np.array(pairidx(combined))
assert edges.shape==(425,2)
if __name__=='__main__':
    work.mkdir(parents=True,exist_ok=False)
    with zipfile.ZipFile(work/'input.zip','w') as z:
        z.writestr('fit',json.dumps([edges.tolist()]))
        for i,k in enumerate(keys):z.write(root/(k+'.webp'),str(i))
    subprocess.run([sys.executable,here/'run_remote.py'],check=True)
