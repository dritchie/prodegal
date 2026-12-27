"""Keep invalid palette lookups from poisoning the training CUDA context."""
import torch
def guard_palette():
    import batch_ops
    original=batch_ops.palette
    def checked(specs,values):
        if not torch.isfinite(values).all().item():
            raise ValueError('Nonfinite scalar supplied to palette')
        if any(len(s['rgb'])<5 for s in specs):
            raise ValueError('Too few palette stops')
        return original(specs,values)
    batch_ops.palette=checked
