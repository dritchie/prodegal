"""Fill unprocessed frozen feature chunks from the far end via one encoder session."""
from keeper_e10_train import d,out,read,validate
from pathlib import Path
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import io,numpy as np,shlex,subprocess as sp,sys,hashlib,zipfile,time
remote="""
from probe_extract import net
import torch,sys,zipfile,io,numpy as np
from PIL import Image
models=[net(k)[0].eval().cuda() for k in ['TIPS','SigLIP2']]
with torch.inference_mode():
    while True:
        size=int.from_bytes(sys.stdin.buffer.read(8),'big')
        if not size:break
        z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read(size)))
        features=[]
        for name,model in zip(['t','s'],models):
            keys=[k for k in z.namelist() if k.startswith(name)]
            parts=[]
            for i in range(0,len(keys),12):
                arr=np.stack([np.asarray(Image.open(io.BytesIO(z.read(k))).convert('RGB')) for k in keys[i:i+12]])
                x=torch.from_numpy(arr).cuda().float()/255
                if name=='t':
                    h=model(x.permute(0,3,1,2))[2].mean(1)
                else:
                    h=model((x*2-1).permute(0,3,1,2)).last_hidden_state.mean(1)
                parts.append(torch.nn.functional.normalize(h,dim=1).cpu().numpy())
            features.append(np.concatenate(parts))
        sys.stdout.buffer.write(np.stack(features).astype('<f4').tobytes())
        sys.stdout.buffer.flush()
"""
files=['full_features.npz','sig.npz']
def pack(pair):
    key,digest=pair
    raw=(out/(key+'.webp')).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==digest
    img=Image.open(io.BytesIO(raw)).convert('RGB')
    assert img.size==(900,900)
    result=[]
    for size in (448,224):
        buf=io.BytesIO()
        img.resize((size,size),Image.Resampling.BILINEAR).save(buf,'WEBP',lossless=True,method=1)
        result.append(buf.getvalue())
    return result
def main(step_only=None):
    data=read(d/'votes.json')
    ids,_=validate(data)
    review=step_only is not None or '--reviews' in sys.argv
    if review:
        keys=list(map(str,ids[:12]))
        hashes=data['hashes'][:12]
        for step in ([step_only] if step_only else (250,500)):
            for row in read(out/f'blind{step}-v2/manifest.json'):
                keys.append(f"blind{step}-v2/"+row['file'])
                hashes.append(row['sha'])
        ids=keys
        data=dict(hashes=hashes)
    root=d/('review-features' if review else 'features')
    if step_only:root=d/f'review-features-{step_only}'
    root.mkdir(exist_ok=True)
    cmd='cd ~/prodegal && PYTHONPATH=tools/quant-packages:src/rloo.rWm79o:runs/probe122 HF_HUB_OFFLINE=1 envs/title-lora/bin/python -c '+shlex.quote('exec('+'bytes.fromhex('+repr(remote.encode().hex())+')'+')')
    with sp.Popen([sys.executable,'../../../title-lora/cuda/remote.py',cmd],stdin=sp.PIPE,stdout=sp.PIPE) as proc,ThreadPoolExecutor(5) as pool:
        for n in ([0,*range(12,len(ids),192)] if review else [0,*reversed(range(192,len(ids),192))]):
            folder=(root if n else d/'features')/str(n)
            if n and folder.exists():continue
            stop=n+192 if n else 12
            keys=list(map(str,ids[n:stop]))
            digests=data['hashes'][n:stop]
            buf=io.BytesIO()
            with zipfile.ZipFile(buf,'w') as z:
                for key,parts in zip(keys,pool.map(pack,zip(keys,digests)),strict=True):
                    for name,blob in zip('ts',parts):z.writestr(name+key,blob)
            payload=buf.getvalue()
            proc.stdin.write(len(payload).to_bytes(8,'big')+payload)
            proc.stdin.flush()
            x=np.frombuffer(proc.stdout.read(2*len(keys)*768*4),dtype='<f4').reshape(2,len(keys),768)
            assert np.allclose(np.linalg.norm(x,axis=-1),1)
            if not n:
                for name,vec in zip(files,x):
                    np.testing.assert_allclose(np.load(folder/name)['x'][:12],vec,atol=1e-6)
                print('Both encoders match the live job',flush=True)
                continue
            if folder.exists():break
            tmp=root/f'pending-{n}'
            tmp.mkdir(exist_ok=True)
            for name,vec in zip(files,x):
                np.savez(tmp/name,x=vec,keys=keys,hashes=digests)
            if folder.exists():break
            tmp.rename(folder)
            print(time.ctime(),n,len(keys),flush=True)
        proc.stdin.close()
        assert proc.wait()==0
if __name__=='__main__':main()
