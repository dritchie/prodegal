"""Cross-graph regression checks with the JavaScript oracle and dispatch trace."""

import os
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from unittest.mock import patch

import torch

import structures
from check import program
from hybrids import hybrid
from oracle import Oracle
from renderer import Renderer


def examples():
    for i, steps in enumerate((5, 2, 7)):
        waves = dict(op="waves", seed=71 + i, frequency=5 + i)
        # Unequal depths, resolutions, iteration counts, palette and controls.
        a = dict(op="reaction", seed=8 + i, iterations=steps, seedField=waves)
        b = dict(op="deposition", seed=9 + i, iterations=steps)
        g = program(dict(op="mix", a=a, b=b, amount=0.3 + i / 10), "glaze")
        g["pipeline"] = [dict(op="grain", amount=0.1 + i / 10)]
        yield g
        g = program(dict(op="fluid", seed=7 + i, iterations=steps), "relief", light=0.2 + i * 0.1)
        g["layers"].append(program(waves, "iridescent", light=0.6)["layers"][0] | {"opacity": 0.4})
        yield g
        yield program(dict(op="fbm", seed=i, octaves=3, frequency=5 + i), "ink")
        yield program(dict(op="julia", seed=i, iterations=steps), "glaze")
    # A self density binding uses current luminance before the artwork
    # bundle exists. A computed density channel is a different quantity.
    g = program(waves)
    g["pipeline"] = [
        dict(op="grain", amount=0.6, mask=dict(op="channel", parent="self", channel="density"))
    ]
    yield g
    yield hybrid("shade")
    yield hybrid("multiscale")
    yield program(
        dict(op="artworkChannel", channel="height", artwork=program(dict(op="waves", seed=35)))
    )
    yield program(
        dict(
            op="growth",
            seed=55,
            iterations=3,
            initialContours=dict(op="isocontour", a=waves, isoLevel=0.5),
        )
    )
    yield program(dict(op="physarum", seed=5, iterations=2))
    yield program(dict(op="flame", seed=101, samplesPerPixel=1))


def run():
    torch.set_num_threads(1)
    graphs = list(examples())
    with Oracle() as oracle:
        plans = oracle.prepare(graphs)
        expected = torch.stack([oracle.reference(g) for g in graphs]).permute(0, 3, 1, 2)
    with Renderer() as r:
        assert r.pool is None
    with Renderer(cpu_workers=2) as r:
        kind = ThreadPoolExecutor if structures.native_workers_enabled() else ProcessPoolExecutor
        assert isinstance(r.pool, kind)
    with patch.object(structures, "_growth", None), Renderer(cpu_workers=2) as r:
        assert isinstance(r.pool, ProcessPoolExecutor)
    with patch.dict(os.environ, PRODEGAL_GROWTH_THREADS="0"), Renderer(cpu_workers=2) as r:
        assert isinstance(r.pool, ProcessPoolExecutor)
    check_pool(plans, expected, "process")
    check_pool(plans, expected, "thread")
    with Renderer(microbatch=1) as renderer:
        assert torch.equal(renderer.render_prepared(plans), expected)


def check_pool(plans, expected, backend):
    torch.set_num_threads(2)
    trace = []
    with Renderer(trace=trace, microbatch=4, cpu_workers=2, cpu_backend=backend) as renderer:
        actual = renderer.render_prepared(plans)
        assert renderer.worker is None
        assert torch.equal(actual, expected), (actual != expected).flatten(1).sum(1)
        assert max(len(ids) for op, ids in trace) <= 4
        shared = {op for op, ids in trace if len(set(ids)) > 1}
        print("Shared kernels", sorted(shared))
        required = {
            "waves",
            "reaction",
            "deposition",
            "fluid",
            "paint:glaze",
            "paint:relief",
            "paint:iridescent",
            "mix",
            "fbm",
            "julia",
            "stage:grain",
            "blend:normal",
            "rgb",
        }
        assert not required - shared, required - shared
        assert any(
            op == "waves" and len(set(ids)) > 1 and any(i >= 13 for i in ids) for op, ids in trace
        )
        reverse = renderer.render_prepared(plans[::-1])
        assert torch.equal(reverse.flip(0), actual)
    assert renderer.pool is None
    assert torch.get_num_threads() == 2
    torch.set_num_threads(1)


if __name__ == "__main__":
    run()
