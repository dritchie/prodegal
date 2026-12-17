"""Measure growth only, using exact inputs captured from real renderer programs."""

import argparse
import json
import statistics
import time
from pathlib import Path
from unittest.mock import patch

import _growth
import torch

import structures
from renderer import Renderer


def run(path, output, names, repeats):
    torch.set_num_threads(1)
    data = torch.load(path, weights_only=True)
    rows = []
    original = structures.growth_lines
    for name in names:
        i = data["names"].index(name)
        jobs = []

        def record(s, guide, velocity, initial):
            inputs = (
                s,
                structures._host_array(guide),
                tuple(map(structures._host_array, velocity)),
                list(initial) if initial is not None else None,
            )
            jobs.append(inputs)
            return original(*inputs)

        with patch.object(structures, "growth_lines", record):
            got = Renderer().render_prepared([data["plans"][i]])[0]
        assert torch.equal(got, data["expected"][i]), name
        for j, args in enumerate(jobs):
            row = dict(
                name=name,
                index=j,
                seeded=args[-1] is not None,
                iterations=args[0]["iterations"],
                trials=[],
            )

            def trial(threads, lanes):
                start = time.perf_counter()
                lines = original(*args, threads=threads, lanes=lanes)
                return lines, (time.perf_counter() - start) * 1000

            reference, ms = trial(0, 1)
            row.update(python_ms=ms, segments=len(reference))
            print(name, j, "Python", ms, "ms", len(reference), "segments", flush=True)
            for threads in (1, 2, 4, 8):
                for lanes in _growth.widths:
                    samples = []
                    for _ in range(repeats):
                        lines, elapsed = trial(threads, lanes)
                        assert reference == lines, (name, j, threads, lanes)
                        samples.append(elapsed)
                    row["trials"].append(dict(threads=threads, lanes=lanes, times_ms=samples))
                    print(threads, lanes, round(statistics.median(samples), 3), flush=True)
            rows.append(row)
            output.write_text(json.dumps(rows, indent=2))
    assert rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path")
    parser.add_argument("output", type=Path)
    parser.add_argument("names", nargs="*", default=["100-0567", "100-0198", "100-0060"])
    parser.add_argument("--repeats", type=int, default=3)
    args = parser.parse_args()
    run(args.path, args.output, args.names, args.repeats)
