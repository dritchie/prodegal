"""Per-draw CUDA latency with a hard wall-clock deadline and warm renderer."""
import hashlib
import json
import os
from pathlib import Path
import select
import signal
import subprocess
import sys
import time

LIMIT = 20


def worker(folder):
    import torch
    from renderer import Renderer
    import fused
    import structures

    torch.set_num_threads(1)
    assert fused.lib and hasattr(fused.lib, 'noise_field') and structures.native_workers_enabled()
    with Renderer("cuda", cpu_workers=4) as renderer:
        warm = dict(version=2, seed=1, fieldFormat='literal-v1',
                    image=dict(op='applyPalette', palette=4, field=dict(op='waves', seed=88, frequency=4)))
        renderer.render([warm])
        torch.cuda.synchronize()
        print(json.dumps(dict(device=torch.cuda.get_device_name())), flush=True)
        for line in sys.stdin:
            try:
                graph = json.loads((folder / (line.strip()+'.json')).read_text())
                images, backend = renderer.render([graph])
                assert backend == ['torch'] and images.is_cuda and images.dtype == torch.uint8
                assert images.shape == (1, 3, 192, 192)
                pixels = images[0].permute(1, 2, 0).contiguous().cpu().numpy().tobytes()
                torch.cuda.synchronize()
                result = dict(stage='rendered', digest=hashlib.sha256(pixels).hexdigest())
            except Exception as exc:
                result = dict(stage='error', error=repr(exc)[:300])
            print(json.dumps(result), flush=True)


def stop(p):
    if p is not None:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        p.wait()


def run(folder, out):
    rows = json.loads((folder/'checks.json').read_text())
    p = None
    start = time.monotonic()
    with out.open('x') as f:
        try:
            for i,r in enumerate(rows, 1):
                if r['stage'] == 'ready':
                    if p is None:
                        p = subprocess.Popen([sys.executable, __file__, str(folder), '--worker'],
                                             stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                             text=True, start_new_session=True)
                        print(json.loads(p.stdout.readline()), flush=True)
                    t = time.monotonic()
                    print(r['id'], file=p.stdin, flush=True)
                    ready = select.select([p.stdout], [], [], LIMIT)[0]
                    line = p.stdout.readline() if ready else ''
                    dt = time.monotonic()-t
                    if not ready or dt > LIMIT:
                        r.update(stage='timeout')
                    elif not line:
                        r.update(stage='error', error='Worker exited')
                    else:
                        r.update(json.loads(line))
                    r.update(seconds=dt)
                    if r['stage'] != 'rendered':
                        print(r, flush=True)
                        stop(p)
                        p = None
                print(json.dumps(r), file=f, flush=True)
                if i % 128 == 0:
                    print(i, round(time.monotonic()-start, 2), flush=True)
        finally:
            if p and p.poll() is None:
                p.stdin.close()
                try:
                    p.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    stop(p)


if __name__ == '__main__':
    if sys.argv[2] == '--worker':
        worker(Path(sys.argv[1]))
    else:
        run(Path(sys.argv[1]), Path(sys.argv[2]))
