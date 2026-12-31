"""Mirror pilot histories and completed evaluation draws. Run supervised from online/."""
import json,sys,time,subprocess,tarfile,io,os
from pathlib import Path
from datetime import datetime,timezone
extended='--to250' in sys.argv
run='pilot250' if extended else 'pilot50'
root=Path('grammar_'+run)
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/pilot-data')
if extended:out=out.parent/'pilot250-data'
out.mkdir(exist_ok=True)
def remote(cmd):
    return subprocess.check_output([sys.executable,'../../../../title-lora/cuda/remote.py','--host','aerlevsedi' if run=='nearest9' else 'taranoke' if run=='coverage9' else 'kalachakra','cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/'+run+' && '+cmd],timeout=300)
def write(path,blob):
    tmp=path.with_suffix('.tmp');tmp.write_bytes(blob);tmp.replace(path)
def sync():
    cmd="""import glob,json,os,time;paths=['config.json']+glob.glob('*/history.json')+glob.glob('*/eval.json')+glob.glob('done.json');print(json.dumps(dict(files={p:json.load(open(p)) for p in paths},age=time.time()-max(os.stat(p).st_mtime for p in paths))))"""
    data=json.loads(remote('python3 -c "' +cmd+'"'))
    data['updated']=datetime.now(timezone.utc).isoformat()
    files=data['files']
    write(out/'progress.json',json.dumps(data).encode())
    print(data['updated'],{k:len(v) for k,v in files.items()},flush=True)
    for name in ['initial',*files['config.json']['arms']]:
        for i in range(len(files.get(name+'/eval.json',[]))):
            key=f'{name}/eval{i}'
            local=root/key
            if (local/'complete').exists():continue
            local.mkdir(parents=True,exist_ok=True)
            raw=remote('cd '+key+' && tar cf - rows.gz features.npz *.webp')
            with tarfile.open(fileobj=io.BytesIO(raw)) as t:
                for member in t:
                    assert member.isfile() and Path(member.name).name==member.name
                    write(local/member.name,t.extractfile(member).read())
            assert len(list(local.glob('*.webp')))==files[name+'/eval.json'][i]['valid']
            (local/'complete').touch()
    return 'done.json' in files
if __name__=='__main__':
    while not sync():time.sleep(20)
