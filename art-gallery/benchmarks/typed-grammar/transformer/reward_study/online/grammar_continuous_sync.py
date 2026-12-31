"""Supervised localhost mirror for the two-pass Kalachakra run. Run from online/."""
import grammar_pilot_sync as sync
from grammar_pilot_sync import Path,write,json,sys,time,subprocess,tarfile,io
import gzip,shutil
triple='--triple' in sys.argv
sat='--sat' in sys.argv
prune='--prune' in sys.argv
assert not prune or sat
assert not sat or triple
coverage='--coverage' in sys.argv
nearest='--nearest' in sys.argv
mmd='--mmd' in sys.argv or coverage or nearest
sl='--supervised' in sys.argv
sync.run='nearest9' if nearest else 'coverage9' if coverage else 'sl9' if sl else 'mmd9' if mmd else 'prune9' if prune else 'sat9' if sat else 'triple9' if triple else 'continuous9'
root=Path('grammar_'+sync.run)
out=sync.out.parent/sync.run
out.mkdir(exist_ok=True)
def publish(n,files):
    p=out/str(n)
    p.mkdir(exist_ok=True)
    d=root/str(n)
    d.mkdir(exist_ok=True)
    if n==250 and not (triple or mmd):
        if not (d/'reuse').exists():(d/'reuse').symlink_to(Path('grammar_pilot250/reuse').resolve())
        files=json.loads((out.parent/'pilot250-data/progress.json').read_bytes())['files']
    else:
        for i in range(4):
            key=f'reuse/eval{i}'
            local=d/key
            if (local/'complete').exists():continue
            local.mkdir(parents=True,exist_ok=True)
            raw=sync.remote(f'cd {n}/{key} && tar cf - rows.gz features.npz *.webp')
            with tarfile.open(fileobj=io.BytesIO(raw)) as t:
                for member in t:
                    assert member.isfile() and Path(member.name).name==member.name
                    write(local/member.name,t.extractfile(member).read())
            assert len(list(local.glob('*.webp')))==files['reuse/eval.json'][i]['valid']
            (local/'complete').touch()
    write(p/'progress.json',json.dumps(dict(files=files)).encode())
    for name in ['freeze_blind','blind_results']:
        subprocess.run([sys.executable,'online/'+name+'.py',str(n),'--mixture-pilot','--continuous']+(['--nearest'] if nearest else [])+(['--coverage'] if coverage else [])+(['--triple'] if triple else [])+(['--sat'] if sat else [])+(['--prune'] if prune else [])+(['--mmd'] if mmd else [])+(['--supervised'] if sl else []),cwd='..',check=True)
    gallery=[]
    for j in range(4):
        folder=d/'reuse'/f'eval{j}'
        for i,r in enumerate(json.loads(gzip.decompress((folder/'rows.gz').read_bytes()))):
            k=j*128+i
            if 'q' in r:
                write(p/f'{k}.json',json.dumps(r['g']).encode())
                dest=p/'reuse'/f'eval{j}'/f'{i}.webp'
                dest.parent.mkdir(exist_ok=True,parents=True)
                if not dest.exists():shutil.copyfile(folder/dest.name,dest)
                gallery.append(dict(q=r['q'],nodes=r['nodes'],file=str(dest.relative_to(p))))
            else:gallery.append(None)
    write(p/'gallery.json',json.dumps(gallery).encode())
    print('Published',n,flush=True)
def mirror():
    ready=sorted(int(x.parent.name) for x in out.glob('*/gallery.json'))
    if sl:ready=[n for n in ready if n%5000==0]
    cmd="""import json,time,glob,os,shutil
h=json.load(open('history.json'))
reports={k.split('/')[0]:{'config.json':json.load(open('config.json')),'done.json':{},'reuse/eval.json':json.load(open(k.replace('done.json','reuse/eval.json')))} for k in glob.glob('*/done.json') if int(k.split('/')[0])>LAST}
print(json.dumps(dict(history=h,reports=reports,age=time.time()-os.stat('history.json').st_mtime,stopped=os.path.exists('STOP'),free=shutil.disk_usage('.').free)))"""
    data=json.loads(gzip.decompress(sync.remote('python3 -c "' +';'.join(cmd.splitlines()).replace('LAST',str(max(ready or [0 if triple or mmd else 250])))+'" | gzip')))
    rows=data['history']
    if not rows:return
    assert len(rows)==rows[-1]['step']
    if not sl:
        counts=[r.pop('counts') for r in rows]
        write(out/'counts.json',json.dumps(counts).encode())
    def update():
        if sl:
            counts=[]
            for n in ready:
                ev=json.loads((out/str(n)/'progress.json').read_bytes())['files']['reuse/eval.json']
                batch=sorted(c for e in ev for c in e['counts'])
                counts.append(batch)
                if n<=len(rows):
                    rows[n-1].update(valid=len(batch),nodes=sum(batch)/len(batch),
                        **{k:sum(e[k] for e in ev)/4 for k in ['quality','mmdTerm','reward']})
            write(out/'counts.json',json.dumps(counts).encode())
            checkpoints=[]
            for n in ready:
                if n>len(rows):continue
                block=rows[n-5000:n]
                checkpoints.append(dict(rows[n-1],**{k:sum(r[k] for r in block)/5000 for k in ('loss','keeperLL','nonkeeperLL','update')}))
            write(out/'dashboard.json',json.dumps(dict(rows=checkpoints,ready=ready,current=len(rows),
                limit=max(ready or [0])+5000,updated=time.time(),alive=data['age']<180,stopped=data['stopped'])).encode())
        write(out/'run.json',json.dumps(dict(rows=rows,ready=ready,limit=(max(ready or [0])//5000+1)*5000 if sl else 250+max(ready or [0 if triple or mmd else 250]),updated=time.time(),alive=data['age']<180,stopped=data['stopped'],free=data['free'])).encode())
    update()
    print(time.ctime(),len(rows),ready,flush=True)
    if not ready and not (triple or mmd):publish(250,None);ready.append(250);update()
    for n in sorted(map(int,data['reports'])):
        if sl and n%5000:continue
        publish(n,data['reports'][str(n)])
        ready.append(n);update()
if __name__=='__main__':
    while True:
        mirror()
        if (out/"run.json").exists() and json.loads((out/"run.json").read_text()).get("stopped"):break
        time.sleep(5 if sl else 25)
