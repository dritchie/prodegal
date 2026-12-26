"""Active keeper gallery. Run via portable/watch.py from reward_study."""
import gzip,json,random,subprocess,sys,threading,time,traceback
from concurrent.futures import ThreadPoolExecutor
import grammar_keepers as g

round_id=3 if '--round3' in sys.argv else 2 if '--round2' in sys.argv else 1
second=round_id>=2
start=800+25*(round_id-1)
quota=dict(test=40,random=40,neighbor=48,disagree=64,high=8) if second else dict(test=40,random=64,neighbor=48,disagree=32,high=16)
def schedule(part):
    slots=[k for k,n in quota.items() for _ in range(n)]
    random.Random(17011+part).shuffle(slots)
    return slots

def fetch_all():
    for part in range(start,start+25):
        path=g.d/f'{part}.gz'
        while not path.exists():
            try:
                cmd=f'cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/active{round_id} && test -f {part}.gz && cat {part}.gz'
                blob=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','--host','kalachakra',cmd],timeout=100)
                groups=json.loads(gzip.decompress(blob))
                assert all(len(groups[k])>=n for k,n in quota.items())
                ids=[r['id'] for group in groups.values() for r in group]
                assert len(ids)==len(set(ids)) and all(i//1000==part for i in ids)
                tmp=path.with_suffix('.tmp')
                tmp.write_bytes(blob);tmp.replace(path)
                print('Cached',part,flush=True)
            except Exception as exc:
                print(exc,flush=True)
                time.sleep(12)

def batch_size(rendered,paused):
    # Fixed ballots render to completion independently of review progress.
    return 0 if paused else min(36,max(0,5000-rendered))

def supply():
    threading.Thread(target=fetch_all,daemon=True).start()
    book=g.book
    previous=json.loads((g.d.parent/'grammar_live/manifest.json').read_bytes())
    seen={r['sha'] for r in previous['items']+book['items']}
    if second:
        seen.update(r['sha'] for r in json.loads((g.d.parent/'grammar_active/manifest.json').read_bytes())['items'])
    if round_id==3:
        seen.update(r['sha'] for r in json.loads((g.d.parent/'grammar_active2/manifest.json').read_bytes())['items'])
    part=None
    with ThreadPoolExecutor(6) as pool:
        jobs={}
        while len(book['items'])<5000:
            try:
                with g.lock:n=batch_size(len(book['items']),g.ballot['paused'])
                if n<=0:
                    g.status='Ready'
                    time.sleep(.5);continue
                block,i=divmod(len(book['items']),200)
                if part!=start+block:
                    path=g.d/f'{start+block}.gz'
                    if not path.exists():
                        g.status='Waiting for candidates'
                        time.sleep(2);continue
                    groups=json.loads(gzip.decompress(path.read_bytes()))
                    part=start+block
                    slots=schedule(part)
                offsets=book.setdefault('offsets',{}).setdefault(str(part),dict.fromkeys(quota,0))
                cursor=offsets.copy()
                batch=[]
                for k in slots[i:i+n]:
                    row=groups[k][cursor[k]]
                    if row['id'] not in jobs:
                        jobs[row['id']]=pool.submit(g.draw,row)
                    batch.append((k,row))
                    cursor[k]+=1
                g.status='Rendering at 900 × 900'
                for k,row in batch:
                    r=jobs.pop(row['id']).result()
                    with g.lock:
                        offsets[k]+=1
                        accepted=r['status']=='ok' and r['sha'] not in seen
                        if r['status']!='ok':book['failed']+=1
                        elif r['sha'] in seen:book['duplicates']+=1
                        else:
                            seen.add(r['sha'])
                            book.setdefault('assignment',{})[str(r['id'])]=[k,row.get('anchor')]
                            book['items'].append(dict(id=r['id'],sha=r['sha']))
                        g.save(g.manifest,book)
                        if not accepted or g.ballot["paused"]:break
            except Exception:
                traceback.print_exc()
                g.status='Retrying in 15 seconds'
                time.sleep(15)
    g.status='All images ready'

if __name__=='__main__':
    suffix=str(round_id) if second else ''
    g.study=f'grammar-active-v{round_id}'
    g.port=8790+round_id
    g.d=g.d.parent/f'grammar_active{suffix}'
    g.out=g.out.parent/f'active{suffix}-live'
    g.manifest=g.d/'manifest.json'
    g.votes=g.d/'votes.json'
    g.serve(supply)
