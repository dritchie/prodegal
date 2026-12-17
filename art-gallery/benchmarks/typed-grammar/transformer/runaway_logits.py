"""CPU teacher forcing on saved graph15 draws. Run from the endymion project root."""
import json
import sys
from pathlib import Path

import torch
from model import Model
from context_report import load


@torch.inference_mode()
def measure(run):
    config, samples = load(run)
    ck = torch.load(Path(config['checkpoint'])/'latest.pt', map_location='cpu', weights_only=True)
    assert ck['step'] == config['step']
    model = Model(**ck['config']['model'])
    model.load_state_dict(ck['model'])
    model.eval()
    limit = ck['config']['model']['context']
    ops = json.loads(Path('data/tokens-v1/vocab.json').read_text())['ops']
    roots = {32+i for i,(op,_) in enumerate(ops) if op in ('art','hybrid')}
    for (temp, index), ids in samples.items():
        # Logits immediately before the next opcode or EOS, including the
        # first position after the original cap when available.
        positions = []
        root = False
        for i,t in enumerate(ids[:limit+1]):
            if 32 <= t < 212 or t == 2:
                if root:
                    positions.append(i)
                root = t in roots
        if not positions:
            continue
        logits = model(torch.tensor([ids[:positions[-1]]]))[0, [i-1 for i in positions]]
        prob = (logits/temp).softmax(-1)[:,2].tolist()
        top = logits.argmax(-1).tolist()
        print(json.dumps([temp,index,list(zip(positions,prob,top))]))


if __name__ == '__main__':
    torch.set_num_threads(3)
    measure(sys.argv[1])
