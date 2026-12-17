"""Grammar-masked temperature-one rollouts and teacher-forced RLOO."""
import json
import sys
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

import constraints
from model import Model

BASE = Path("runs/graph15-e10/latest.pt")
BATCH = 128


def load():
    torch.set_num_threads(2)
    vocab = json.loads(Path("data/tokens-v1/vocab.json").read_text())
    constraints.setup(vocab)
    checkpoint = torch.load(BASE, weights_only=True, map_location="cpu")
    assert checkpoint["step"] == 16834
    cfg = checkpoint["config"]["model"]
    model = Model(**cfg)
    model.load_state_dict(checkpoint["model"])
    return model.eval().cuda(), cfg, vocab


@torch.inference_mode()
@torch.autocast("cuda", dtype=torch.bfloat16)
def sample(model, cfg, vocab, n=BATCH):
    limit = cfg["context"]
    buf = torch.ones((n,limit), dtype=torch.long, device="cuda")
    cache = [torch.empty((2,n,cfg["heads"],limit,cfg["width"]//cfg["heads"]),
                         dtype=torch.bfloat16, device="cuda") for _ in model.blocks]
    active = torch.arange(n, device="cuda")
    done = torch.zeros(n, dtype=torch.bool, device="cuda")
    grammar = constraints.Batch(vocab,n)
    for pos in range(limit-1):
        x = buf[:,pos:pos+1].index_select(0,active)
        logits = model(x,cache,pos)[:,0].float()
        logits.masked_fill_(~torch.from_numpy(grammar.allowed).cuda(), -torch.inf)
        token = (logits-torch.empty_like(logits).exponential_().log()).argmax(-1)
        buf[active,pos+1] = token
        grammar.step(token.tolist())
        done |= token==2
        if (pos+1)%64 == 0:
            keep = (~done).nonzero().flatten()
            if not keep.numel():
                break
            if keep.numel()<.8*active.numel():
                grammar.prune(keep.tolist())
                active = active.index_select(0,keep)
                done = done.index_select(0,keep)
                for j in range(len(cache)):
                    cache[j] = cache[j].index_select(1,keep)
    return [r[:r.index(2)+1] if 2 in r else r for r in buf.tolist()]


if __name__ == "__main__":
    root = Path(sys.argv[1])
    model, cfg, vocab = load()
    torch.manual_seed(817203)
    with (root/"calibration.jsonl").open("x") as f:
        for i in range(64):
            ids = sample(model,cfg,vocab)
            print(json.dumps(ids,separators=(',',':')),file=f,flush=True)
            print("calibration sampled", (i+1)*BATCH, flush=True)
