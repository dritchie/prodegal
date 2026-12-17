"""CPU comparison of every saved graph against gallery pixels, one JSON row per graph."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import torch

from oracle import Oracle as Renderer

dist = Path(__file__).resolve().parents[3] / "dist"
files = sorted((dist / "graph-training").glob("*-*.json"))


def check(r, g, got):
    got = got.permute(1, 2, 0)
    expected = r.reference(g)
    diff = (got.int() - expected.int()).abs()
    return dict(
        maximum=int(diff.max()), mean=float(diff.double().mean()), changed=int((diff > 0).any(-1).sum())
    )


def chunk(paths):
    torch.set_num_threads(1)
    results = []
    with Renderer() as r:
        graphs = [json.loads(p.read_text()) for p in paths]
        try:
            pixels = r.render(graphs)[0]
        except Exception as error:
            return [dict(name=p.stem, error=repr(error)) for p in paths]
        for p, g, got in zip(paths, graphs, pixels, strict=True):
            try:
                result = check(r, g, got)
            except Exception as error:
                result = dict(error=repr(error))
            results.append(dict(name=p.stem, **result))
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("ids", nargs="*", help="Optional saved IDs. Default is every saved graph.")
    parser.add_argument("--batch", type=int, default=4, help="Programs per mixed comparison")
    args = parser.parse_args()
    if args.batch < 1:
        parser.error("positive batch required")
    selected = [p for p in files if not args.ids or p.stem in args.ids]
    if not selected or set(args.ids) - {p.stem for p in selected}:
        parser.error("missing saved programs")

    # Distribute expensive growth programs first, without changing graph contents.
    def cost(p):
        s = p.read_text()
        return s.count('"initialContours"') * 100000 + len(s)

    selected.sort(key=cost, reverse=True)
    failed = False
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        tasks = [
            pool.submit(chunk, selected[i : i + args.batch])
            for i in range(0, len(selected), args.batch)
        ]
        for job in as_completed(tasks):
            for row in job.result():
                print(json.dumps(row), flush=True)
                failed |= "error" in row or row["maximum"] != 0
    raise SystemExit(int(failed))
