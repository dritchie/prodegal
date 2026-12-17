"""Test image DAGs against the independent JS renderer, including real replays."""
import argparse
import json
from pathlib import Path

import torch
from oracle import Oracle


def examples():
    def color(*rgb):
        return dict(op="solidColor", color=list(rgb))

    def composite(a, b, mask=1, blend="normal"):
        return dict(op="composite", foreground=a, background=b, blend=blend,
                    mask=dict(op="constant", value=mask) if isinstance(mask, (float, int)) else mask)

    def art(image):
        return dict(version=2, fieldFormat="literal-v1", seed=9, image=image)

    red, blue, green = color(1, 0, 0), color(0, 0, 1), color(0, 1, 0)
    field = dict(op="waves", frequency=5, seed=17)
    a = composite(red, blue, 0.25)
    b = composite(green, blue, field)
    yield "nested", art(composite(a, b, 0.5))
    yield "literal zero", art(composite(red, blue, 0))
    yield "shared", art(composite(a, a, 0.4, "difference"))
    paint = dict(op="applyPalette", field=field, alpha=0.65, palette=2)
    yield "coverage", art(composite(composite(paint, paint, 0.25), red, field))
    yield "maps", art(dict(paint, field=dict(op="deform", a=field, warps=[
        dict(type=t, amount=0.25, frequency=0.4) for t in ["twist", "wave", "bend", "pinch"]
    ])))
    yield "previous", dict(version=2, layerFormat="explicit-compositing-v4",
                           fieldFormat="literal-v1", seed=2, effects=[], layers=[
                               dict(image=paint), dict(image=green),
                               dict(image=blue, composite=dict(op="composite",
                                    background=dict(op="previousComposite", index=0),
                                    mask=dict(op="constant", value=0.5)))])


def run(device, folder):
    torch.set_num_threads(2)
    samples = list(examples())
    if folder:
        samples += [(p.stem, json.loads(p.read_text())) for p in sorted(folder.glob("*-*.json"))]
    with Oracle(device) as renderer:
        for i in range(0, len(samples), 4):
            group = samples[i:i+4]
            graphs = [g for _, g in group]
            expected = torch.stack([renderer.reference(g) for g in graphs])
            actual = renderer.render(graphs)[0].permute(0, 2, 3, 1).cpu()
            if not i:
                assert (actual[1] == torch.tensor([0, 0, 255])).all()
            delta = (actual.int() - expected.int()).abs()
            print(device, [k for k, _ in group], delta.flatten(1).amax(1).tolist(), flush=True)
            assert delta.max() == 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--folder", type=Path)
    args = parser.parse_args()
    run(args.device, args.folder)
