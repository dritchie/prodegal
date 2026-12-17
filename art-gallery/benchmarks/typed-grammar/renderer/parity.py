import argparse
import base64

import torch

from check import fixtures, program
from compiler import Compiler
from dag import DAG
from hybrids import hybrid
from oracle import Oracle as Renderer

a = dict(op="gyroid", seed=44, frequency=4)
b = dict(op="waves", seed=13, frequency=7)
v = dict(op="gradient", field=a, amount=0.4)


def cases():
    for g in fixtures():
        yield g["layers"][0]["field"]
    yield dict(op="field", field=b)
    yield dict(op="symmetry", a=b, symmetry=dict(mode="mirrorXY"))
    yield dict(op="growth", seed=2, iterations=3, initialContours=dict(op="tiles", seed=3, gridSize=2))
    yield dict(
        op="growth",
        seed=2,
        iterations=3,
        initialContours=dict(op="shapes", shape="circle", profile="outline", seed=9),
    )
    for k in [
        "height",
        "density",
        "edge",
        "normalX",
        "normalY",
        "distance",
        "luminance",
        "speed",
        "vorticity",
        "orientation",
        "chemA",
        "chemB",
        "age",
        "region",
        "thickness",
        "tangent",
        "coverage",
    ]:
        yield dict(
            op="artworkChannel", channel=k, artwork=program(dict(op="tiles", gridSize=3, seed=21))
        )
    for op in ("tiles", "gabor", "growth", "branches", "fracture", "physarum", "flame"):
        yield dict(op=op, seed=47, iterations=8, samplesPerPixel=1)
    yield dict(op="fracture", seed=2, channel="region", iterations=35)
    yield dict(op="isocontour", a=a, isoLevel=0.5)
    yield dict(
        op="growth", seed=5, iterations=3, initialContours=dict(op="isocontour", a=a, isoLevel=0.5)
    )
    for op in ["fbm", "ridged", "julia", "cells", "fluid", "reaction", "deposition"]:
        yield dict(
            op=op, seed=154, frequency=5, iterations=7, basis="perlin" if op == "ridged" else "value"
        )
    yield dict(op="reaction", seed=10, iterations=25, seedField=a, feedField=b)
    for shape in [
        "box",
        "circle",
        "star",
        "heart",
        "pentagon",
        "roundedBox",
        "ring",
        "cross",
        "diamond",
        "crescent",
        "capsule",
    ]:
        yield dict(op="shapes", shape=shape, profile="bands", seed=51)
    yield dict(op="shapes", shape="spots", profile="soft", seed=5)
    for op in [
        "terrace",
        "distanceTransform",
        "advect",
        "warp",
        "multiply",
        "add",
        "mix",
        "difference",
    ]:
        yield dict(op=op, a=a, b=b, flow=v, amount=0.35)
    for mode in [
        "mirrorXY",
        "dihedral",
        "rotate",
        "kelvin",
        "mobius",
        "logPolar",
        "wallpaper",
        "hyperbolic",
        "joukowski",
    ]:
        yield dict(op="transform", a=a, symmetry=dict(mode=mode, angle=0.41))
    for kind in [
        "twist",
        "bend",
        "taper",
        "pinch",
        "ripple",
        "wave",
        "noise",
        "displace",
        "curl",
        "flow",
    ]:
        yield dict(op="deform", a=a, warps=[dict(type=kind, amount=0.4, driver=b, flow=v, seed=9)])
    for op in ["stipplePattern", "traceFlow", "contourBands", "hatching"]:
        for key in ["coverage", "value"]:
            spec = dict(
                op=op, seed=2, field=b, strokeCount=20, steps=9, dotCount=400, fieldInfluence=0.2
            )
            if op == "traceFlow":
                spec["flow"] = v
            yield dict(op="patternChannel", source=spec, channel=key)


def images():
    yield from fixtures()
    yield dict(program(a), pipeline=[dict(op="deform", warps=[dict(type="twist", amount=0.35)])])
    yield dict(program(b), pipeline=[dict(op="transform", symmetry=dict(mode="logPolar", ratio=2))])
    for op in ["shade", "multiscale", "relief"]:
        yield hybrid(op)
    yield program(
        dict(op="multiply", a=dict(op="constant", value=0.2), b=dict(op="constant", value=0.3))
    )
    for t in ["relief", "iridescent", "filaments", "stipple"]:
        yield program(a, t, light=0.4, strokeCount=30, steps=13, dotCount=250, flow=v)
    for op in [
        "bloom",
        "soften",
        "directional",
        "chromaticDispersion",
        "grain",
        "vignette",
        "glaze",
        "relief",
        "iridescent",
    ]:
        yield dict(program(a), pipeline=[dict(op=op, amount=0.6, angle=0.3, mask=b, guide=b)])
    for blend in ["normal", "multiply", "screen", "difference", "softlight"]:
        g = program(a)
        g["layers"].append(dict(program(b, "contours")["layers"][0], blend=blend, opacity=0.61))
        yield g


def run(r):
    errors = []
    missing = {k: set(names) for k, names in r.request("inventory").items()}
    counts = dict(image=0, field=0, velocity=0)

    def test(spec, kind, n=192):
        counts[kind] += 1
        if kind == "field":
            missing["scalar"].discard(spec["op"])
            if spec["op"] == "patternChannel":
                missing["pattern"].discard(spec["source"]["op"])
            for w in spec.get("warps", []):
                missing["warp"].discard(w["type"])
        elif kind == "velocity":
            missing["velocity"].discard(spec["op"])
        if kind == "image":
            for l in spec.get("layers", []):
                missing["treatment"].discard(l["treatment"])
            for stage in spec.get("pipeline", []):
                missing["stage"].discard(stage["op"])
            if spec["version"] == 3:
                missing["hybrid"].discard(spec["graph"]["nodes"]["root"]["method"])
            ref = r.reference(spec)
            got = r.render([spec])[0][0].permute(1, 2, 0)
            limit = 0
        else:
            data = bytearray(base64.b64decode(r.request(kind, [spec, n])))
            ref = torch.frombuffer(data, dtype=torch.float32).reshape(-1, n, n)
            s = r.request("prepare", [program(spec)])[0]["layers"][0]["field"]
            dag = DAG(r)
            graph = Compiler(dag)
            if kind == "velocity":
                root = dag.add("pair", torch.stack, graph.flow(s))
                got = dag.execute([root])[0]
            else:
                got = torch.stack(dag.execute([graph.field(s, n)]))
            limit = 2e-5
        diff = (ref.double() - got.cpu().double()).abs()
        if not diff.max() <= limit:
            print(
                kind,
                str(spec)[:125],
                spec.get("symmetry"),
                diff.max().item(),
                diff.mean().item(),
                flush=True,
            )
            errors.append(spec)

    for spec in cases():
        test(spec, "field")
    for spec in [
        v,
        dict(op="vectorChannel", artwork=program(b)),
        dict(v, op="curl"),
        dict(v, op="directionField"),
        dict(op="vector", x=a, y=b),
        dict(op="add", a=v, b=v),
        dict(op="mix", a=v, b=v),
        dict(op="fluid", seed=14, iterations=3),
    ]:
        test(spec, "velocity", 96)
    for mode in ("kelvin", "logPolar", "wallpaper", "mobius", "joukowski", "hyperbolic"):
        test(
            dict(op="transform", inputType="velocity", a=v, symmetry=dict(mode=mode, angle=0.27)),
            "velocity",
            96,
        )
    # The snapped coordinate at (19, 34) must retain its tangential velocity.
    test(
        dict(
            op="transform",
            inputType="velocity",
            a=v,
            symmetry=dict(
                mode="wallpaper",
                angle=2.0535135163104457,
                cx=-0.05780780780780781,
                cy=-0.05380380380380381,
                zoom=0.9207843137254902,
                group="p4g",
                frequency=3.653153153153153,
                boundary="mirror",
            ),
        ),
        "velocity",
        96,
    )
    for g in images():
        test(g, "image")
    print(counts)
    assert not any(missing.values()), missing
    assert not errors, len(errors)


if __name__ == "__main__":
    torch.set_num_threads(2)
    parser = argparse.ArgumentParser()
    parser.add_argument("--device", default="cpu")
    with Renderer(parser.parse_args().device) as r:
        run(r)
