"""Replay a timeout_check corpus with identical RGB readback and SHA-256 checks."""
import hashlib
import json
from pathlib import Path
import sys
import time

import torch
import fused
import structures
from renderer import Renderer


def run(folder, baseline, sizes):
    rows = [r for r in map(json.loads, baseline.read_text().splitlines()) if r['stage']=='rendered']
    assert len({r['id'] for r in rows}) == len(rows) > 0
    torch.set_num_threads(1)
    assert fused.lib and hasattr(fused.lib, 'noise_field') and structures.native_workers_enabled()
    for size in sizes:
        with Renderer('cuda', cpu_workers=4) as renderer:
            warm = dict(version=2, seed=1, fieldFormat='literal-v1',
                        image=dict(op='applyPalette', palette=4, field=dict(op='waves',seed=88,frequency=4)))
            renderer.render([warm])
            torch.cuda.synchronize()
            torch.cuda.reset_peak_memory_stats()

            def batches():
                for start in range(0,len(rows),size):
                    yield renderer.prepare([json.loads((folder/(r['id']+'.json')).read_text())
                                            for r in rows[start:start+size]])

            n = 0
            changed = []
            start = time.perf_counter()
            outputs = renderer.render_batches(batches()) if size > 1 else map(renderer.render_prepared,batches())
            for images in outputs:
                assert images.dtype==torch.uint8 and images.is_cuda
                assert images.shape==(min(size,len(rows)-n),3,192,192)
                rgb = images.permute(0,2,3,1).contiguous().cpu().numpy()
                torch.cuda.synchronize()
                for image in rgb:
                    if hashlib.sha256(image.tobytes()).hexdigest()!=rows[n]['digest']:
                        changed.append(rows[n]['id'])
                    n += 1
                if n%512==0:
                    print(size,n,round(time.perf_counter()-start,2),file=sys.stderr,flush=True)
            elapsed=time.perf_counter()-start
            assert n==len(rows)
            print(json.dumps(dict(batch=size,count=n,seconds=elapsed,changed=changed,
                                  peak=torch.cuda.max_memory_allocated())),flush=True)


if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]),list(map(int,sys.argv[3:])))
