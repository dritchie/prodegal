"""Isolate CUDA faults from the policy process. stdin/stdout carry trusted local batches."""
import os
import pickle
import select
import signal
import subprocess
import sys
from pathlib import Path


def worker(resolution=192):
    sys.path.insert(0,str(Path(__file__).resolve().parent/'benchmarks/typed-grammar/renderer'))
    import torch
    import fused
    import structures
    from renderer import Renderer
    torch.set_num_threads(1)
    assert structures.native_workers_enabled() and hasattr(fused.lib,'noise_field')
    with Renderer('cuda',cpu_workers=4,resolution=resolution) as renderer:
        while True:
            try:
                graphs=pickle.load(sys.stdin.buffer)
            except EOFError:
                break
            try:
                batches=(renderer.prepare(graphs[i:i+8]) for i in range(0,len(graphs),8))
                images=torch.cat(list(renderer.render_batches(batches)))
                assert images.shape==(len(graphs),3,resolution,resolution)
                result=images.permute(0,2,3,1).contiguous().cpu().numpy()
            except Exception as exc:
                result=repr(exc)[:220]
            pickle.dump(result,sys.stdout.buffer,protocol=5)
            sys.stdout.buffer.flush()
            if isinstance(result,str):
                break


class Worker:
    proc=None

    def __init__(self,resolution=192):
        self.resolution=resolution

    def close(self):
        if self.proc:
            self.proc.stdin.close()
            try:
                self.proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()
            self.proc.stdout.close()
            self.proc=None

    def request(self,group):
        if self.proc is None:
            self.proc=subprocess.Popen([sys.executable,__file__,str(self.resolution)],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
        try:
            pickle.dump([g for i,g in group],self.proc.stdin,protocol=5)
            self.proc.stdin.flush()
            if not select.select([self.proc.stdout],[],[],40 if len(group)>1 else 20)[0]:
                return 'Render timeout'
            return pickle.load(self.proc.stdout)
        except (EOFError,BrokenPipeError,OSError) as exc:
            return repr(exc)

    def render(self,graphs,rows):
        pixels={}
        def render_part(group):
            result=self.request(group)
            if isinstance(result,str):
                self.close()
                print('render retry' if len(group)>1 else 'render failed',
                      rows[group[0][0]]['id'],len(group),result[:90],flush=True)
                if len(group)==1:
                    rows[group[0][0]].update(stage='render',error=result)
                    return
                mid=len(group)//2
                render_part(group[:mid])
                render_part(group[mid:])
            else:
                for (i,_),rgb in zip(group,result,strict=True):
                    pixels[i]=rgb
        for i in range(0,len(graphs),32):
            render_part(graphs[i:i+32])
        return pixels


if __name__=='__main__':
    worker(int(sys.argv[1]) if len(sys.argv)>1 else 192)
