"""Render a saved chain with both backends and save the CUDA image for inspection."""
import json
from pathlib import Path
import sys
import time

import torch
from PIL import Image
from oracle import Oracle


def check(path, output):
    torch.set_num_threads(1)
    graph = json.loads(path.read_text())
    with Oracle("cuda", cpu_workers=4) as renderer:
        reference = renderer.reference(graph)
        warm = dict(version=2, seed=1, fieldFormat='literal-v1',
                    image=dict(op='applyPalette', palette=4, field=dict(op='waves', seed=88, frequency=4)))
        renderer.render([warm])
        torch.cuda.synchronize()
        start = time.perf_counter()
        images, backend = renderer.render([graph])
        assert backend == ['torch'] and images.is_cuda
        pixels = images[0].permute(1, 2, 0).contiguous().cpu()
        torch.cuda.synchronize()
        elapsed = time.perf_counter()-start
        delta = (pixels.int()-reference.int()).abs()
        Image.fromarray(pixels.numpy()).save(output)
        print(json.dumps(dict(seconds=elapsed, max_delta=delta.max().item(),
                              different=delta.count_nonzero().item())))


if __name__ == '__main__':
    check(Path(sys.argv[1]), sys.argv[2])
