"""Acceptance rule for v2 pretraining and review, before any image encoding."""
import numpy as np

def single_color(rgb):
    """Use native final RGB, without resizing, rounding, tolerance or subsampling."""
    if rgb.ndim != 3 or rgb.shape[2] != 3 or not rgb.size:
        raise ValueError('Expected a nonempty H × W × 3 RGB array')
    return bool(np.all(rgb == rgb[0,0]))

def accept_render(rgb):
    if rgb.shape != (900,900,3) or not np.isfinite(rgb).all():
        raise ValueError('Expected a complete finite native 900 × 900 render')
    return not single_color(rgb)
