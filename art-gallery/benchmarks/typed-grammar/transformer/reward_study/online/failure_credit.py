"""Add failed trajectories after computing DPP credit on rendered images."""
import torch

FAILURE_ADVANTAGE = -10.0

def policy_credit(rows, valid, advantages):
    assert valid == [i for i,r in enumerate(rows) if r['stage']=='rendered']
    assert len(valid)==len(advantages)
    full=torch.full((len(rows),),FAILURE_ADVANTAGE,dtype=torch.float32)
    full[valid]=torch.as_tensor(advantages,dtype=torch.float32)
    assert torch.isfinite(full).all()
    for r,a in zip(rows,full.tolist()):
        r['advantage']=a
    return full
