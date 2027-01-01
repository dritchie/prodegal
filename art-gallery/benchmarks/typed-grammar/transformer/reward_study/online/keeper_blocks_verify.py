"""Re-evaluate near-boundary holdout decisions using actual fp32 weight edits."""
import subprocess
from keeper_survey import out,te,s,np,json,Path,labs
out=out.parent/'keeper-blocks'
data=np.load(out/'scores.npz')
spec=json.loads((out/'edits.json').read_text())
jobs={}
for name,r in spec.items():
    if name=='Original':continue
    k,=np.flatnonzero((data['settings']==[r['layer_index'],r['out_proj'],r['fc2']]).all(1))
    u=s+data['d'][:,k]+r['logit_bias']
    test=np.r_[te,np.arange(len(s)-3000,len(s))]
    ix=test[abs(u[test])<.025]
    files=[]
    for i in ix:
        n=int(i)
        for f,l in zip(['grammar_bench','grammar_active','grammar_active2','grammar_active3'],labs):
            if n<len(l['ids']):
                files.append((f+'/%03d.zip'%(n//256),'224/'+str(l['ids'][n])))
                break
            n-=len(l['ids'])
        else:files.append((['head-bench/old.zip','blind6000/images.zip'][n//1500],str(n%1500)))
    jobs[name]=(r,ix.tolist(),files)
src=Path('keeper_blocks.py').read_text().split('grid=list')[0]
src+='\njobs='+repr(jobs)+'\n'+"""
import json
results={}
for name,(r,ix,files) in jobs.items():
    layer=layers[r['layer_index']]
    mods=[layer.self_attn.out_proj,layer.mlp.fc2]
    original=[(m.weight.clone(),m.bias.clone()) for m in mods]
    def evaluate(x):
        h=model(x,output_hidden_states=True)
        mid=F.layer_norm(h.hidden_states[11],(768,))
        return F.normalize(mid.mean(1),dim=1)@w[4]+F.normalize(h.last_hidden_state.mean(1),dim=1)@w[0]
    values=[]
    for j in range(0,len(files),24):
        imgs=[]
        for p,k in files[j:j+24]:
            with zipfile.ZipFile(p) as z:
                imgs.append(Image.open(io.BytesIO(z.read(k))).convert('RGB').resize((224,224),Image.Resampling.BILINEAR))
        u=torch.tensor(np.stack(imgs),device='cuda').float().permute(0,3,1,2)/255*2-1
        base=evaluate(u)
        for m,g in zip(mods,[r['out_proj'],r['fc2']]):
            m.weight.mul_(g)
            m.bias.mul_(g)
        values.extend((evaluate(u)-base).tolist())
        for m,(weight,bias) in zip(mods,original):
            m.weight.copy_(weight)
            m.bias.copy_(bias)
    results[name]=[ix,values]
print(json.dumps(results))
"""
raw=subprocess.check_output(['python3','../../../../title-lora/cuda/remote.py','--host','aerlevsedi','cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && python -'],input=src.encode())
results=json.loads(raw)
for name,(ix,d) in results.items():
    assert ix==jobs[name][1] and len(ix)==len(d) and np.isfinite(d).all()
    print(name,len(ix))
(out/'verified.json').write_bytes(raw)
