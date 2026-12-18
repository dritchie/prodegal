"""Score previously unseen candidates using the already fitted adapter."""
from dataset import *
import subprocess,sys,shlex,io
sys.path.append(str(here.parent))
import study_three as st
seen=[st.ids.index(k) for g in read(root/'study-v3.json') for k in g['images']]
idx=[i for i in st.candidates() if i not in seen and st.dist[i,seen].min()>.045]
# Include eight calibration images to check that the saved adapter reproduces its scores.
names=[k.split('/')[1] for k in keys[:8]]+[st.ids[i] for i in idx]
buf=io.BytesIO()
with zipfile.ZipFile(buf,'w') as archive:
    prior=np.load(work/'art.npz')
    archive.writestr('fit','[]')
    weights=io.BytesIO()
    np.savez(weights,**{k:prior[k] for k in ['aq','bq','av','bv','delta']})
    archive.writestr('weights',weights.getvalue())
    for k in names:archive.writestr(k,st.z.read(k))
code=(here/'adapters.py').read_text().split('n=len(z.namelist())')[0]+"""
weights=np.load(io.BytesIO(z.read('weights')))
aq,bq,av,bv,delta=[torch.from_numpy(weights[k]).cuda() for k in ['aq','bq','av','bv','delta']]
names=z.namelist()[2:]
outputs=[]
with torch.no_grad():
    for start in range(0,len(names),16):
        batch=[Image.open(io.BytesIO(z.read(k))).convert('RGB') for k in names[start:start+16]]
        res,h,q,k,val,features,score=cache([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in batch])
        query=q+F.linear(F.linear(h[:,:1],aq),bq)
        value=val+F.linear(F.linear(h,av),bv)
        vec=finish(res,query,k,value)
        pred=F.linear(vec,art.w+delta,art.b).flatten()*10
        outputs.append(torch.cat([features,pred[:,None]],1).cpu().numpy())
out=io.BytesIO()
np.savez_compressed(out,names=names,values=np.concatenate(outputs))
sys.stdout.buffer.write(out.getvalue())
"""
cmd='cd ~/prodegal && PYTHONPATH=tools/quant-packages:src/rloo.rWm79o envs/title-lora/bin/python -c '+shlex.quote('exec(bytes.fromhex('+repr(code.encode().hex())+'))')
result=subprocess.run([sys.executable,here.parents[2]/'title-lora/cuda/remote.py',cmd],input=buf.getvalue(),stdout=subprocess.PIPE)
if result.returncode:sys.exit(result.returncode)
data=np.load(io.BytesIO(result.stdout))
print('Max check error',np.max(abs(data['values'][:8,-1]-prior['pred0'][:8])))
assert np.allclose(data['values'][:8,-1],prior['pred0'][:8],atol=.001)
(work/'four.npz').write_bytes(result.stdout)
