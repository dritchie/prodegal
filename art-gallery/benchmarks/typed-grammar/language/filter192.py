"""Render the frozen graph corpus. Keep source records immutable, checkpoint each shard."""
import collections, fcntl, gzip, hashlib, json, multiprocessing as mp, os, sys, time
from pathlib import Path

SIZE=192
BATCH=32
def classify(images):
    import torch
    assert images.dtype==torch.uint8 and images.ndim==4 and tuple(images.shape[1:])==(3,SIZE,SIZE)
    colors=images[:,:,:1,:1]
    uniform=(images==colors).flatten(1).all(1)
    return torch.cat((uniform[:,None],colors[:,:,0,0]),1).tolist()

def worker(conn):
    import torch
    from renderer import Renderer
    torch.set_num_threads(1)
    with Renderer('cuda',microbatch=BATCH,cpu_workers=4,resolution=SIZE) as renderer:
        # An exact one-level change at the last pixel must survive.
        test=torch.zeros((2,3,SIZE,SIZE),device='cuda',dtype=torch.uint8)
        test[:,1]=93
        test[1,2,-1,-1]=1
        assert classify(test)==[[1,0,93,0],[0,0,93,0]]
        conn.send(('ready',torch.cuda.get_device_name()))
        while True:
            task=conn.recv()
            if task is None:return
            try:
                inputs=(renderer.prepare([r['g'] for r in task[i:i+BATCH]]) for i in range(0,len(task),BATCH))
                result=[]
                for images in renderer.render_batches(inputs):
                    result.extend(classify(images))
                assert len(result)==len(task)
                conn.send(('ok',result))
            except Exception as exc:
                conn.send(('error',repr(exc)[:500]))
                return

class Session:
    proc=None
    restarts=0
    def start(self):
        for attempt in range(6):
            try:
                self.launch()
                return
            except (EOFError,OSError,RuntimeError) as exc:
                self.close()
                self.restarts+=1
                print('Worker startup failed',attempt+1,repr(exc),flush=True)
                if attempt==5:raise
                time.sleep(2**attempt)
    def launch(self):
        ctx=mp.get_context('spawn')
        self.pipe,child=ctx.Pipe()
        self.proc=ctx.Process(target=worker,args=(child,))
        try:self.proc.start()
        except BaseException:
            self.pipe.close()
            self.proc=None
            raise
        finally:child.close()
        if not self.pipe.poll(90):raise RuntimeError('CUDA init timeout')
        code,self.device=self.pipe.recv()
        assert code=='ready'
    def close(self):
        if self.proc:
            try:self.pipe.send(None)
            except (EOFError,BrokenPipeError,OSError):pass
            self.proc.join(3)
            if self.proc.is_alive():
                self.proc.kill()
                self.proc.join()
            self.pipe.close()
            self.proc.close()
            self.proc=None
    def render(self,rows,retry=True):
        if self.proc is None:self.start()
        try:
            self.pipe.send(rows)
            if not self.pipe.poll(150):raise RuntimeError('Render timeout')
            status,result=self.pipe.recv()
            if status=='ok':return result
            raise RuntimeError(result)
        except (EOFError,BrokenPipeError,OSError,RuntimeError) as e:
            self.close()
            self.restarts+=1
            print('Retry',rows[0]['id'],len(rows),repr(e),flush=True)
            if len(rows)==1:
                if retry:return self.render(rows,False)
                return [str(e)[:500]]
            split=(len(rows)//(2*BATCH))*BATCH or len(rows)//2
            return self.render(rows[:split])+self.render(rows[split:])

def save(path,obj):
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_bytes(obj if isinstance(obj,bytes) else json.dumps(obj,separators=(',',':')).encode())
    tmp.replace(path)

def main():
    source=Path('graphs')
    out=Path('filter192')
    out.mkdir(exist_ok=True)
    lock=(out/'lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    manifest=json.loads((source/'manifest.json').read_text())
    assert json.loads((source/'verification.json').read_text())['phase']=='verified'
    total=sum(s['size'] for s in manifest['shards'])
    assert total==1000000
    queue=Path('refill192')
    session=Session()
    bounds=[]
    metadata=Path('metadata')
    resume_info=metadata/'resume.json'
    recovered=json.loads(resume_info.read_text()) if resume_info.exists() else None
    prefix=recovered['prefix'] if recovered else 0
    def shards():
        yield from manifest['shards'][prefix:]
        if recovered:
            while not (metadata/'verified-prefix.json').exists():
                update('waiting')
                time.sleep(10)
            recovered_errors=[]
            for i in range(prefix):
                stem=f'part-{i:04d}'
                saved=json.loads((out/(stem+'.json')).read_text())
                assert saved['source']==manifest['shards'][i]['sha256']
                assert saved['sha256']==hashlib.sha256((out/(stem+'.jsonl.gz')).read_bytes()).hexdigest()
                recovered_errors.extend(saved['errors'])
            assert len(recovered_errors)==300
            errors[:0]=recovered_errors
        while kept<total:
            path=queue/f'part-{finished:04d}.json'
            while not path.exists():
                update('waiting')
                time.sleep(3)
            meta=json.loads(path.read_text())
            assert meta['spec']==manifest['spec'] and meta['first']==done
            assert meta['part']==finished and 0<meta['size']<=total-kept
            yield meta
    done=kept=fail=finished=0
    discarded=[]
    errors=[]
    history=[]
    start=time.time()
    downtime=0
    if (out/'status.json').exists():
        prev=json.loads((out/'status.json').read_text())
        downtime=prev.get('downtime',0)+max(0,start-prev['updated'])
        session.restarts=prev.get('restarts',0)
    if recovered:
        assert prefix==612
        start=json.loads((out/'part-0000.json').read_text())['started']
        discarded=json.loads((metadata/'endymion-612000.json').read_text())['discarded']
        assert len(discarded)==93146
        done,kept,fail,finished=612000,518554,300,612
        bounds=list(range(25000,done,25000))+[done]
    last=time.time()
    def update(phase):
        nonlocal last
        now=time.time()
        rendered=kept+len(discarded)
        assert done==rendered+fail
        progress=queue/'progress.json'
        generated=json.loads(progress.read_text())['generated'] if progress.exists() else 0
        if now-last>=30 or kept==total:
            history.append([round(now),done,rendered,len(discarded)])
            last=now
        audit=metadata/'recovery.json'
        extra=dict(recovered=recovered,audit=json.loads(audit.read_text()) if audit.exists() else None) if recovered else {}
        save(out/'status.json',dict(**extra,phase=phase,downtime=downtime,started=start,updated=now,total=total,done=done,
             generated=generated,ends=bounds,rendered=rendered,kept=kept,discarded=len(discarded),failed=fail,shards=finished,
             device=getattr(session,'device','CUDA'),batch=BATCH,size=SIZE,restarts=session.restarts,
             recent=discarded[-96:],errors=errors[-5:],history=history[-120:]))
    try:
        for shard in shards():
            stem="part-%04d"%shard['part']
            report=out/(stem+'.json')
            keep=out/(stem+'.jsonl.gz')
            if report.exists():
                saved=json.loads(report.read_text())
                assert saved['source']==shard['sha256'] and saved['sha256']==hashlib.sha256(keep.read_bytes()).hexdigest()
                start=saved['started']
                kept+=saved['kept']
                discarded.extend(saved['discarded'])
                errors.extend(saved['errors'])
                fail+=len(saved['errors'])
                done+=shard['size']
                if finished%25==0:bounds.append(done)
                else:bounds[-1]=done
                finished+=1
                continue
            if session.proc is None:
                update('starting')
                session.start()
                update('rendering')
            folder=source if finished<len(manifest['shards']) else queue
            compressed=(folder/(stem+'.jsonl.gz')).read_bytes()
            assert hashlib.sha256(compressed).hexdigest()==shard['sha256']
            lines=gzip.decompress(compressed).splitlines(keepends=True)
            assert len(lines)==shard['size']
            accepted=[]
            cut=len(discarded)
            first_error=len(errors)
            for offset in range(0,len(lines),256):
                block=lines[offset:offset+256]
                rows=[json.loads(line) for line in block]
                result=session.render(rows)
                assert len(block)==len(result)
                for row,line,decision in zip(rows,block,result):
                    assert row['id']==done
                    if isinstance(decision,str):
                        errors.append([done,decision])
                        fail+=1
                    elif decision[0]:
                        discarded.append([done,*decision[1:]])
                    else:
                        accepted.append(line)
                        kept+=1
                    done+=1
                if offset+len(block)<len(lines):update('rendering')
            payload=gzip.compress(b''.join(accepted),compresslevel=2,mtime=0)
            save(keep,payload)
            saved=dict(source=shard['sha256'],sha256=hashlib.sha256(payload).hexdigest(),started=start,
                       kept=len(accepted),discarded=discarded[cut:],errors=errors[first_error:])
            save(report,saved)
            if finished%25==0:bounds.append(done)
            else:bounds[-1]=done
            finished+=1
            update('rendering')
            print(stem,done,kept,len(discarded),fail,round((done-fail)/(time.time()-start),2),flush=True)
        assert kept==total and done==total+fail+len(discarded)
        save(out/'manifest.json',dict(size=SIZE,batch=BATCH,total=done,goal=total,kept=kept,discarded=len(discarded),
                                       errors=errors,shards=finished,rule='all RGB pixels identical'))
        update('complete')
    except BaseException:
        update('failed')
        raise
    finally:session.close()
if __name__=='__main__':main()
