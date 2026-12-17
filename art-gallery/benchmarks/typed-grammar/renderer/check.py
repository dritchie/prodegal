import torch

from oracle import Oracle as Renderer
from renderer import BINARY, UNARY


def program(field, treatment="applyPalette", **kwargs):
    layer = dict(
        field=field, treatment=treatment, palette=1, opacity=1, blend="normal", frequency=0.31, **kwargs
    )
    return dict(version=2, fieldFormat="literal-v1", seed=123, layers=[layer], effects=[], pipeline=[])


def fixtures():
    a = dict(op="gyroid", seed=99, frequency=8)
    b = dict(op="waves", seed=15, frequency=3)
    constant = dict(op="constant", value=0.33)
    yield program(constant)
    yield program(a, "ink", mask=b)
    yield program(b, "glaze")
    for mode in ("nearest", "boundaries"):
        yield program(dict(op="cells", seed=1, siteCount=7, distanceMode=mode), "contours")
    for op in sorted(UNARY):
        n = dict(op=op, amount=0.2)
        n["field" if op == "field" else "a"] = a
        if op == "linearRemap":
            n.update(inputMin=0.2, inputMax=0.8, outputMin=0.8, outputMax=0.1)
        yield program(n, alpha=constant)
    for op in sorted(BINARY):
        yield program(dict(op=op, a=a, b=b, amount=0.2))
    yield program(dict(op="normalize", a=constant))


def compare(r, graphs):
    actual, routes = r.render(graphs)
    assert routes == ["torch"] * len(graphs)
    expected = torch.stack([r.reference(g) for g in graphs]).permute(0, 3, 1, 2)
    delta = (actual.cpu().int() - expected.int()).abs()
    print("max channel error per graph", delta.flatten(1).amax(1).tolist())
    assert delta.max() == 0
    return expected, actual.cpu()


if __name__ == "__main__":
    torch.set_num_threads(4)
    with Renderer(microbatch=6) as r:
        graphs = list(fixtures())
        compare(r, graphs)
        from hybrids import hybrid

        nested = [
            hybrid("multiscale"),
            program(dict(op="reaction", seed=71, iterations=5), "iridescent"),
            program(dict(op="cells", seed=51, siteCount=119, distanceMode="boundaries")),
            program(dict(op="tiles", seed=24, gridSize=4)),
            dict(program(dict(op="constant", value=0.3)), pipeline=[dict(op="grain", amount=0.2)]),
        ]
        mixed = graphs[:4] + nested + graphs[4:6]
        _, actual = compare(r, mixed)
        reverse = r.render(mixed[::-1])[0]
        assert torch.equal(actual, reverse.cpu().flip(0))
        assert r.render([])[0].shape == (0, 3, 192, 192)
        from renderer import Renderer as Production

        with Production(microbatch=4) as production:
            prepared = r.prepare(mixed)
            actual = production.render_prepared(prepared)
            assert production.worker is None
            assert torch.equal(actual, production.render(mixed)[0])
            try:
                production.request("render", [graphs[0]])
            except ValueError:
                pass
            else:
                raise AssertionError("reference pixels available to decoder")
            invalid = [program({"op": "unknown"})]
            try:
                production.render(invalid)
            except NotImplementedError:
                pass
            else:
                raise AssertionError("unknown node accepted")
