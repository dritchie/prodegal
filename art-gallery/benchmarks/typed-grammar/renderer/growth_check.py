"""Check every ordered coordinate and metadata value against Python growth."""

import math

import _growth
import numpy as np

from structures import growth_lines


def run():
    config = dict(
        seed=0xFFFFFFFF,
        subdivisionSpacing=0.015,
        repulsionRadius=0.032,
        neighborSpacing=0.027,
        springStrength=0.32,
        repulsionStrength=0.16,
        guideInfluence=0.016,
        flowInfluence=0.0015,
        outwardForce=0.001,
        initialRadius=0.3,
        initialPoints=60,
        initialJitter=0.05,
        subdivisionJitter=0.0012,
        maxCurvePoints=480,
        iterations=40,
        historyInterval=6,
        retainHistory=True,
        strokeWidth=0.002,
    )
    rng = np.random.default_rng(237)
    field = rng.random((96, 96))
    velocity = tuple(rng.random((96, 96)) - 0.5 for _ in range(2))
    # Mixed open and closed contours, including duplicate vertices, seam
    # samples and enough points to activate multithreaded updates.
    paths = [([(0.0, j / 24), (0.5, j / 24), (0.5, j / 24), (1.0, j / 24)], False) for j in range(25)]
    paths += [
        (
            [
                (0.5 + 0.2 * math.cos(i * math.tau / 20), 0.5 + 0.2 * math.sin(i * math.tau / 20))
                for i in range(20)
            ],
            True,
        ),
        ([(0.0, 0.0), (0.0, 0.0)], False),
    ]
    for s, guide, vel, initial in [
        (config, 0.6, (0.0, 0.0), None),
        (config, field, velocity, None),
        (dict(config, iterations=9), field, velocity, paths),
        (dict(config, iterations=3, retainHistory=False), 0.5, (0.1, -0.2), paths),
        (config, field, velocity, []),
    ]:
        reference = growth_lines(s, guide, vel, initial, threads=0)
        for threads in (1, 4):
            for width in _growth.widths:
                actual = growth_lines(s, guide, vel, initial, threads=threads, lanes=width)
                assert actual == reference, (width, threads, len(reference), len(actual))
        print(len(reference), "segments matched", _growth.widths)
    try:
        growth_lines(dict(config, subdivisionSpacing=0.00005), field, velocity, paths[:1], threads=1)
    except ValueError as error:
        assert "budget" in str(error)
    else:
        raise AssertionError("accepted oversized initial contours")


if __name__ == "__main__":
    run()
