"""Oracle checks for the active combinations and saved recipes."""

import torch

from check import program
from oracle import Oracle as Renderer


def hybrid(method):
    layers = [
        program(dict(op=op, seed=i + 61, frequency=5.1)) for i, op in enumerate(("gyroid", "waves"))
    ]
    nodes = {k: dict(kind="source", genome=g) for k, g in zip("ab", layers)}
    nodes["root"] = dict(
        kind="hybrid",
        seed=8,
        method=method,
        a="a",
        b="b",
        stack=[],
        amount=0.35,
        detail=0.35,
        variant=1,
        materialChannel="height",
        guideChannel="height",
        effect="bloom",
        mask=dict(op="channel", parent="a", channel="height"),
        pipeline=[],
    )
    return dict(version=3, fieldFormat="literal-v1", seed=34, graph=dict(root="root", nodes=nodes))


if __name__ == "__main__":
    torch.set_num_threads(1)
    errors = []
    with Renderer() as r:
        for method in [
            "shade",
            "relief",
            "multiscale",
            "mask",
            "effects",
            "chromaticDispersion",
            "advect",
            "iridescent",
            "coupled",
            "guided",
            "grow",
            "fracture",
            "deposit",
            "recursive",
        ]:
            g = hybrid(method)
            try:
                ref = r.reference(g)
                got = r.render([g])[0][0].permute(1, 2, 0)
                d = (got.int() - ref.int()).abs()
                print(method, int(d.max()), float(d.double().mean()), flush=True)
                if d.max() > 0:
                    errors.append(method)
            except Exception as e:
                print(method, e, flush=True)
                errors.append(method)
    assert not errors, errors
