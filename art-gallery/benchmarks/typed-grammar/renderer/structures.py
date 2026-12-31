"""Ordered geometry construction and serial, seeded particle systems."""

import math
import os
from collections import defaultdict, deque
from math import ceil, cos, floor, sin, tau

import numpy as np
import torch

import fused
from kernels import f, grid, norm, resize, rng, sample

try:
    import _growth
except ModuleNotFoundError as exc:
    if exc.name != "_growth":
        raise
    _growth = None


def hypot(a, b):
    # V8 scales the operands by their largest magnitude before summing.
    m = max(abs(a), abs(b))
    return m * math.sqrt((a / m) * (a / m) + (b / m) * (b / m)) if m else 0.0


def reader(a):
    if not torch.is_tensor(a):
        return lambda x, y: a
    z = a.cpu().tolist()
    n = len(z)

    def at(x, y):
        x, y = ((x * n) % n + n) % n, ((y * n) % n + n) % n
        i, j = int(x), int(y)
        u, v = x - i, y - j
        p, q = (i + 1) % n, (j + 1) % n
        return (z[j][i] * (1 - u) + z[j][p] * u) * (1 - v) + (z[q][i] * (1 - u) + z[q][p] * u) * v

    return at


def _native_particles():
    return hasattr(_growth, "trail") and not os.getenv("PRODEGAL_DISABLE_PARTICLES")


def native_workers_enabled():
    """Prefer threads only when the three main worker loops release the GIL."""
    return (
        _native_particles()
        and hasattr(_growth, "run")
        and int(os.environ.get("PRODEGAL_GROWTH_THREADS", "4")) > 0
    )


def _flame_grid(s, guide, n=192):
    r = rng(s["seed"])
    transforms = s.get("transforms")
    if transforms is None:
        transforms = [
            dict(
                angle=next(r) * tau,
                scale=s["transformScaleMin"] + next(r) * s["transformScaleRange"],
                x=(next(r) - 0.5) * s["transformTranslationRange"],
                y=(next(r) - 0.5) * s["transformTranslationRange"],
                variation=int(next(r) * 4),
            )
            for _ in range(s["transformCount"])
        ]
    table = [
        (cos(t["angle"]), sin(t["angle"]), t["scale"], t["x"], t["y"], t["variation"])
        for t in transforms
    ]
    if _native_particles():
        # Procedural transforms use five draws each before the first orbit step.
        draws = 5 * len(table) if s.get("transforms") is None else 0
        seed = (s["seed"] + draws * 0x6D2B79F5) & 0xFFFFFFFF
        result = _growth.flame(
            table, seed, _host_array(guide), n, s["samplesPerPixel"], s["burnIn"],
            s["viewScale"], s["guideBase"],
        )
        # Older prebuilt extensions apply log1p before clamping. A frozen
        # guide gives every visit to a pixel the same sign, so negative,
        # -inf and NaN deposits all correspond to zero emitted intensity.
        return np.fmax(result, 0, out=result)
    x = y = 0
    visits = [0] * (n * n)
    for i in range(n * n * s["samplesPerPixel"] + s["burnIn"]):
        c, t, k, dx, dy, mode = table[int(next(r) * len(table))]
        u, v = k * (x * c - y * t) + dx, k * (x * t + y * c) + dy
        d = u * u + v * v + 0.1
        if mode == 0:
            x, y = u, v
        elif mode == 1:
            x, y = sin(u * 2), sin(v * 2)
        elif mode == 2:
            x, y = u * sin(d) - v * cos(d), u * cos(d) + v * sin(d)
        else:
            x, y = u / d * 0.6, v / d * 0.6
        j, h = floor((x / s["viewScale"] + 0.5) * n), floor((y / s["viewScale"] + 0.5) * n)
        if i > s["burnIn"] and 0 <= j < n and 0 <= h < n:
            visits[h * n + j] += 1
    at = reader(guide)
    z = np.zeros(n * n, np.float32)
    for i, count in enumerate(visits):
        if count:
            # Signed drivers may suppress a visit, but cannot deposit negative intensity.
            inc = max(0.0, s["guideBase"] + at(i % n / n, i // n / n))
            val = 0.0
            for _ in range(count):
                val = float(np.float32(val + inc))
            z[i] = math.log1p(val)
    return z.reshape(n, n)


def flame(s, guide, device, n=192):
    return norm(torch.from_numpy(_flame_grid(s, guide, n)).to(device), n)


def _trail_grid(s, guide, vel):
    if _native_particles():
        return _growth.trail(s, s["seed"] & 0xFFFFFFFF, _host_array(guide), *map(_host_array, vel))
    r = rng(s["seed"])
    n = 96
    agents = [[next(r) * n, next(r) * n, next(r) * tau] for _ in range(s["agentCount"])]
    a = np.zeros((n, n), np.float32)
    at, ux, uy = reader(guide), reader(vel[0]), reader(vel[1])

    def sense(x, y, t):
        x, y = x + cos(t) * s["sensorDistance"], y + sin(t) * s["sensorDistance"]
        i, j = floor(x) % n, floor(y) % n
        p, q = (i + 1) % n, (j + 1) % n
        u, v = x % 1, y % 1
        return (
            (float(a[j, i]) * (1 - u) + float(a[j, p]) * u) * (1 - v)
            + (float(a[q, i]) * (1 - u) + float(a[q, p]) * u) * v
            + at(x / n, y / n) * s["guideInfluence"]
        )

    for _ in range(s["iterations"]):
        for agent in agents:
            x, y, t = agent
            l, c, h = (
                sense(x, y, t - s["sensorAngle"]),
                sense(x, y, t),
                sense(x, y, t + s["sensorAngle"]),
            )
            t += (
                (next(r) - 0.5) * s["randomTurning"]
                if c >= max(l, h)
                else (-1 if l > h else 1) * s["turnAngle"]
            )
            dx, dy = ux(x / n, y / n), uy(x / n, y / n)
            x = (x + cos(t) * s["speed"] + dx * s["flowInfluence"] + n) % n
            y = (y + sin(t) * s["speed"] + dy * s["flowInfluence"] + n) % n
            agent[:] = x, y, t
            a[int(y), int(x)] = float(a[int(y), int(x)]) + s["depositAmount"]
        z = torch.from_numpy(a).double()
        d = s["trailDiffusion"]
        adjacent = z.roll(1, 1) + z.roll(-1, 1) + z.roll(1, 0) + z.roll(-1, 0)
        a = ((z * (1 - d) + adjacent * d / 4) * s["trailRetention"]).float().numpy()
    return a


def physarum(s, guide, vel, device):
    return norm(torch.from_numpy(_trail_grid(s, guide, vel)).to(device))


def gabor(s, guide, vel, x, y):
    if isinstance(s["seed"], int) and fused.noise_enabled(x.device, gabor=True):
        return norm(fused.gabor(s, guide, vel, x, y))
    k = s["cellFrequency"]
    i, j = (x * k).floor().long(), (y * k).floor().long()
    angle = (
        s["orientation"]
        + torch.atan2(sample(vel[1], x * 96, y * 96), sample(vel[0], x * 96, y * 96))
        * s["flowInfluence"]
    )
    angle += sample(guide, x * 96, y * 96) * s["guideInfluence"]
    result = 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            seed = (s["seed"] ^ ((i + dx) * 73856093) ^ ((j + dy) * 19349663)) & 0xFFFFFFFF
            r = rng(seed)
            a, b = x * k - (i + dx + next(r)), y * k - (j + dy + next(r))
            result += (-(a * a + b * b) * s["envelopeFalloff"]).exp() * (
                (a * angle.cos() + b * angle.sin()) * s["carrierFrequency"] + next(r) * tau
            ).cos()
    return norm(0.5 + result * 0.25)


def contours(z, level):
    if hasattr(_growth, "contours") and not os.getenv("PRODEGAL_DISABLE_CONTOURS"):
        yield from _growth.contours(_host_array(z), level)
        return
    n = len(z)
    a = z.cpu().tolist()
    vertices, adj, edges = {}, defaultdict(list), []
    for y in range(n - 1):
        for x in range(n - 1):
            p = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]
            v = [a[j][i] for i, j in p]
            cross = []
            for k in range(4):
                j = (k + 1) % 4
                if (v[k] >= level) == (v[j] >= level):
                    continue
                key = tuple(sorted((p[k], p[j])))
                if key not in vertices:
                    t = (level - v[k]) / (v[j] - v[k])
                    vertices[key] = tuple((u + (w - u) * t) / n for u, w in zip(p[k], p[j]))
                cross.append(key)
            if len(cross) == 4 and (v[0] - level) * (v[2] - level) < (v[1] - level) * (v[3] - level):
                cross = [cross[0], cross[3], cross[1], cross[2]]
            for a1, b in zip(cross[::2], cross[1::2]):
                adj[a1].append(len(edges))
                adj[b].append(len(edges))
                edges.append((a1, b))
    seen = set()
    for start in [k for k in adj if len(adj[k]) == 1] + [k for k, _ in edges]:
        k = start
        points = [vertices[k]]
        closed = False
        while True:
            idx = next((i for i in adj[k] if i not in seen), None)
            if idx is None:
                break
            seen.add(idx)
            u, v = edges[idx]
            k = v if k == u else u
            if k == start:
                closed = True
                break
            if math.dist(vertices[k], points[-1]) > 1e-10:
                points.append(vertices[k])
        if len(points) >= 2 + closed:
            yield points, closed


def tiles(s, r, guide):
    n = s["gridSize"]

    def flags(w, h):
        return [[next(r) < s["connectionProbability"] for _ in range(w)] for _ in range(h)]

    rows, cols = flags(n, n + 1), flags(n + 1, n)
    for y in range(n):
        for x in range(n):
            ports = [
                p
                for p, on in zip(
                    [(0.5, 0), (0.5, 1), (0, 0.5), (1, 0.5)],
                    [rows[y][x], rows[y + 1][x], cols[y][x], cols[y][x + 1]],
                )
                if on
            ]
            center = (
                0.25 + next(r) * 0.25 + guide((x + 0.5) / n, (y + 0.5) / n) * s["guideInfluence"],
                0.3 + next(r) * 0.4,
            )
            for p in ports:
                end = ports[1] if len(ports) == 2 else center
                prev = ((x + p[0]) / n, (y + p[1]) / n)
                for j in range(1, 13):
                    t = j / 12
                    q = tuple(
                        (i + ((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c)) / n
                        for i, a, b, c in zip((x, y), p, center, end)
                    )
                    yield prev, q, t, y * n + x, s["strokeWidth"]
                    prev = q
                if len(ports) == 2:
                    break


def fracture(s, r, guide):
    def pick(k):
        return s[k + "Min"] + next(r) * (s[k + "Max"] - s[k + "Min"])

    tips = [
        (
            (
                s["startMinX"] + next(r) * (s["startMaxX"] - s["startMinX"]),
                s["startMinY"] + next(r) * (s["startMaxY"] - s["startMinY"]),
            ),
            pick("initialAngle"),
        )
        for _ in range(min(s["initialCracks"], s["maxTips"]))
    ]
    used = {}
    e = s["gradientStep"]
    for step in range(s["iterations"]):
        for i, tip in enumerate(tips[:]):
            if tip is None:
                continue
            (x, y), a = tip
            dx, dy = guide(x + e, y) - guide(x - e, y), guide(x, y + e) - guide(x, y - e)
            a += (next(r) - 0.5) * s["turnRange"] + (dx * cos(a) + dy * sin(a)) * s["guideInfluence"]
            q = x + cos(a) * s["stepLength"], y + sin(a) * s["stepLength"]
            key = tuple(int(t * 128) for t in q)
            if min(q) < 0 or max(q) >= 1 or used.get(key, i) != i:
                tips[i] = None
                continue
            used[key] = i
            yield (x, y), q, step / s["iterations"], i, s["crackWidth"]
            tips[i] = q, a
            if len(tips) < s["maxTips"] and next(r) < s["branchProbability"]:
                tips.append((q, a + (-1 if next(r) < 0.5 else 1) * pick("branchAngle")))


def branches(s, r, guide, velocity):
    targets = [(next(r), next(r)) for _ in range(s["attractorCount"])]
    targets = [p for p in targets if next(r) < 0.15 + 0.85 * guide(*p)]
    points = [(s["startX"], s["startY"])]
    parents, children = [-1], [[]]

    def eligible(i):
        if s["maxChildren"] and len(children[i]) >= s["maxChildren"]:
            return False
        if len(children[i]) != 1 or not s["minForkSpacing"]:
            return True
        queue = [(i, -1, 0)]
        while queue:
            j, prev, d = queue.pop()
            if j != i and len(children[j]) >= 2:
                return False
            for k in children[j] + [parents[j]]:
                if k >= 0 and k != prev:
                    length = d + math.dist(points[j], points[k])
                    if length < s["minForkSpacing"]:
                        queue.append((k, j, length))
        return True

    for _ in range(s["iterations"]):
        if not targets or len(points) >= s["maxPoints"]:
            break
        can = [eligible(i) for i in range(len(points))]
        remaining, forces = [], defaultdict(lambda: [0.0, 0.0])
        # Target order determines the order in which new branches compete.
        distances = torch.cdist(
            torch.tensor(targets, dtype=torch.float64),
            torch.tensor(points, dtype=torch.float64),
            compute_mode="donot_use_mm_for_euclid_dist",
        )
        keep = distances.amin(1) >= s["removalDistance"]
        distances[:, ~torch.tensor(can)] = math.inf
        ds, indices = distances.min(1)
        for p, ok, d, i in zip(targets, keep.tolist(), ds.tolist(), indices.tolist()):
            if ok:
                remaining.append(p)
                if d < s["attractionRadius"]:
                    d = hypot(p[0] - points[i][0], p[1] - points[i][1])
                    for k in range(2):
                        forces[i][k] += (p[k] - points[i][k]) / d
        targets = remaining
        if not forces:
            break
        for i, (x, y) in forces.items():
            if len(points) >= s["maxPoints"]:
                break
            if not eligible(i):
                continue
            u, v = velocity(*points[i])
            x += u * s["flowInfluence"]
            y += v * s["flowInfluence"] - s["upwardBias"]
            d = hypot(x, y) or 1
            q = tuple(max(0, min(1, p + a / d * s["stepLength"])) for p, a in zip(points[i], (x, y)))
            children[i].append(len(points))
            children.append([])
            parents.append(i)
            points.append(q)
    mass = [1] * len(points)
    for i in reversed(range(1, len(points))):
        mass[parents[i]] += mass[i]
    for i in range(1, len(points)):
        yield (
            points[parents[i]],
            points[i],
            i / len(points),
            i,
            s["baseWidth"] + math.sqrt(mass[i]) * s["thicknessScale"],
        )


def paths_to_lines(paths, width, age=0, region=None):
    for idx, (points, closed) in enumerate(paths):
        for a, b in zip(points, points[1:] + points[: int(closed)]):
            yield a, b, age, idx if region is None else region, width


# Polynomial coefficients and argument reduction adapted from fdlibm.
# Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
# Developed at SunPro, a Sun Microsystems, Inc. business.
# Permission to use, copy, modify, and distribute this software is freely
# granted, provided that this notice is preserved.
def growth_circle(angle):
    """V8-style sine and cosine for initial ring angles in [0, 2π).

    Use split π/2 reduction and the fdlibm kernel polynomials. Even a
    one-bit difference can change which overlapping segment wins later.
    """
    quadrant = round(angle / (math.pi / 2))
    main = angle - quadrant * 1.5707963267341256
    tail = quadrant * 6.077100506506192e-11
    x = main - tail
    y = (main - x) - tail
    z = x * x
    v = z * x
    s1 = -1.66666666666666324348e-1
    r = 8.33333333332248946124e-3 + z * (
        -1.98412698298579493134e-4
        + z
        * (
            2.75573137070700676789e-6
            + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)
        )
    )
    sine = x - ((z * (0.5 * y - v * r) - y) - v * s1) if quadrant else x + v * (s1 + z * r)
    r = z * (
        4.16666666666666019037e-2
        + z
        * (
            -1.38888888888741095749e-3
            + z
            * (
                2.48015872894767294178e-5
                + z
                * (
                    -2.75573143513906633035e-7
                    + z * (2.08757232129817482790e-9 - z * 1.13596475577881948265e-11)
                )
            )
        )
    )
    # Split the subtraction for larger reduced arguments.
    q = 0 if abs(x) < 0.3 else 0.28125 if abs(x) > 0.78125 else floor(abs(x) * 2**21) / 2**23
    cosine = (1 - q) - ((0.5 * z - q) - (z * r - x * y))
    return ((cosine, sine), (-sine, cosine), (-cosine, -sine), (sine, -cosine))[quadrant % 4]


def initial_paths(s, r, initial):
    spacing = s["subdivisionSpacing"]
    paths = []
    if initial is None:
        points = []
        for i in range(s["initialPoints"]):
            t = i / s["initialPoints"] * tau
            points.append(
                tuple(
                    max(
                        0.07,
                        min(
                            0.93, 0.5 + q * (s["initialRadius"] + (next(r) - 0.5) * s["initialJitter"])
                        ),
                    )
                    for q in growth_circle(t)
                )
            )
        paths.append((points, True))
    else:
        for ps, closed in initial:
            ps = ps + ps[: int(closed)]
            lengths = [0]
            for a, b in zip(ps, ps[1:]):
                lengths.append(lengths[-1] + hypot(a[0] - b[0], a[1] - b[1]))
            if lengths[-1] < 1e-9:
                continue
            steps = max(3 if closed else 1, ceil(lengths[-1] / spacing))
            points = []
            k = 0
            for i in range(steps + int(not closed)):
                d = i / steps * lengths[-1]
                while lengths[k + 1] < d:
                    k += 1
                weight = (d - lengths[k]) / (lengths[k + 1] - lengths[k] or 1)
                points.append(tuple(a + (b - a) * weight for a, b in zip(ps[k], ps[k + 1])))
            paths.append((points, closed))
    return paths


def grow(s, r, guide, velocity, initial):
    """Serial reference for checking native growth and running without a build."""
    spacing = s["subdivisionSpacing"]
    radius = s["repulsionRadius"]
    paths = initial_paths(s, r, initial)
    for step in range(s["iterations"]):
        buckets = defaultdict(list)
        available = 12000
        for c, (ps, closed) in enumerate(paths):
            available -= len(ps)
            for j, (x, y) in enumerate(ps):
                buckets[floor(x / radius), floor(y / radius)].append((c, j, x, y))
        if available < 0:
            raise ValueError("growth exceeds contour budget")
        moved = []
        for c, (ps, closed) in enumerate(paths):
            out = []
            for i, (x, y) in enumerate(ps):
                if not closed and i in (0, len(ps) - 1):
                    out.append((x, y))
                    continue
                near = ((i - 1) % len(ps), (i + 1) % len(ps))
                g = guide(x, y)
                rest = s["neighborSpacing"] + g * s["guideInfluence"]
                dx = dy = 0.0
                for j in near:
                    u, v = x - ps[j][0], y - ps[j][1]
                    d = hypot(u, v) or 1
                    dx += u / d * (rest - d) * s["springStrength"]
                    dy += v / d * (rest - d) * s["springStrength"]
                neighbors = [
                    item
                    for yy in (-1, 0, 1)
                    for xx in (-1, 0, 1)
                    for item in buckets.get((floor(x / radius) + xx, floor(y / radius) + yy), ())
                ]
                if initial is None:
                    neighbors.sort()
                for ci, j, px, py in neighbors:
                    if ci == c and (j == i or j in near):
                        continue
                    u, v = x - px, y - py
                    d = hypot(u, v)
                    if 0 < d < radius:
                        dx += u / d * (radius - d) * s["repulsionStrength"]
                        dy += v / d * (radius - d) * s["repulsionStrength"]
                flow = velocity(x, y)
                # Use literal bounds like the gallery. 1 - 0.07 is one ULP below 0.93.
                lo = 0.07 if initial is None else 0
                out.append(
                    tuple(
                        max(
                            lo,
                            min(
                                0.93 if initial is None else 1,
                                p
                                + force
                                + w * s["flowInfluence"]
                                + ((p - 0.5) * s["outwardForce"] * g if initial is None else 0),
                            ),
                        )
                        for p, force, w in zip((x, y), (dx, dy), flow)
                    )
                )
            points = []
            spare = s["maxCurvePoints"] - len(out) - int(initial is None)
            for i, p in enumerate(out):
                points.append(p)
                q = out[(i + 1) % len(out)]
                if (
                    (closed or i < len(out) - 1)
                    and available > 0
                    and spare > 0
                    and hypot(p[0] - q[0], p[1] - q[1]) > spacing
                ):
                    points.append(
                        tuple(
                            (u + v) / 2
                            + ((next(r) - 0.5) * s["subdivisionJitter"] if initial is None else 0)
                            for u, v in zip(p, q)
                        )
                    )
                    spare -= 1
                    available -= 1
            moved.append((points, closed))
        paths = moved
        if step == s["iterations"] - 1 or (s["retainHistory"] and step % s["historyInterval"] == 0):
            yield from paths_to_lines(
                paths,
                s["strokeWidth"],
                step / s["iterations"],
                step // s["historyInterval"] if initial is None else None,
            )


def raster(lines, n, device, channel="density", reference=192):
    from raster import geometry

    return geometry(lines if isinstance(lines, list) else list(lines), n, device, channel, reference)


def _host_simulation(s, guide, vel):
    # Both executors receive read-only host inputs. Only the renderer uses CUDA.
    if s["op"] == "flame":
        return _flame_grid(s, torch.from_numpy(guide))
    return _trail_grid(s, torch.from_numpy(guide), tuple(map(torch.from_numpy, vel)))


def growth_lines(s, guide, velocity, initial, *, threads=None, lanes=None):
    """Return ordered segments. Only host data enters the native extension."""
    seed = s.get("seed", 0)
    if threads is None:
        threads = int(os.environ.get("PRODEGAL_GROWTH_THREADS", "4"))
    if lanes is None:
        lanes = int(os.environ.get("PRODEGAL_GROWTH_LANES", "0"))
    if _growth is None or not threads or s["repulsionRadius"] < 0.001:

        def read(z):
            return reader(torch.from_numpy(z) if isinstance(z, np.ndarray) else z)

        u, v = map(read, velocity)
        return list(grow(s, rng(seed), read(guide), lambda x, y: (u(x, y), v(x, y)), initial))

    paths = initial_paths(s, rng(seed), initial)
    # Circular seeding consumes two Mulberry32 draws per vertex. Contours
    # consume none. Subsequent jitter draws stay serial inside the kernel.
    ring = initial is None
    if ring:
        seed += 2 * s["initialPoints"] * 0x6D2B79F5
    return _growth.run(
        s,
        paths,
        ring,
        seed & 0xFFFFFFFF,
        _host_array(guide),
        *map(_host_array, velocity),
        threads,
        lanes or (4 if 4 in _growth.widths else _growth.widths[-1]),
    )


def _host_array(z):
    return z.cpu().numpy() if torch.is_tensor(z) else z


def structure(g, s, n):
    op = s["op"]
    seed = rng(s.get("seed", 0))
    if op == "isocontour":
        paths = contours(g.field(s["a"], 128), s.get("isoLevel", 0.5))
        return raster(paths_to_lines(paths, s.get("width", 0.002)), n, g.device)
    bias = {"growth": "growthBias", "branches": "attractorDensity", "fracture": "fractureBias"}.get(op)
    guide = g.field(s.get("driver", s.get(bias, 0.5)), 96)
    default = s.get({"growth": "growthVelocity", "branches": "branchVelocity"}.get(op), (0, 0))
    vel = g.flow(s["flow"]) if "flow" in s else tuple(torch.full_like(guide, w) for w in default)
    pool = getattr(g, "pool", None)
    if pool and op in ("flame", "physarum"):
        from dag import Background

        job = pool.submit(
            _host_simulation,
            s,
            _host_array(guide),
            tuple(map(_host_array, vel)) if op == "physarum" else (),
        )
        return Background(job, lambda z: norm(resize(norm(torch.from_numpy(z).to(g.device)), n)))
    if op == "flame":
        return norm(resize(flame(s, guide, g.device), n))
    if op == "physarum":
        return norm(resize(physarum(s, guide, vel, g.device), n))
    if op == "gabor":
        x, y = grid(n, g.device)
        return gabor(s, guide, vel, x / n, y / n)
    guide = guide if "driver" in s else s.get(bias, 0.5)
    vel = vel if "flow" in s else default
    if op in ("branches", "tiles") and hasattr(_growth, op) and not os.getenv("PRODEGAL_DISABLE_TREES"):
        args = (s, s.get("seed", 0) & 0xFFFFFFFF, _host_array(guide))
        if op == "branches":
            lines = _growth.branches(*args, *map(_host_array, vel))
        else:
            lines = _growth.tiles(*args)
        return _draw(g, s, n, lines, False)
    if op == "fracture" and _native_fracture():
        lines = _growth.fracture(s, s.get("seed", 0) & 0xFFFFFFFF, _host_array(guide))
        return _draw(g, s, n, lines, False)
    if op != "growth":
        at = reader(guide)
        u, v = map(reader, vel)

    def velocity(x, y):
        return u(x, y), v(x, y)

    initial = None
    if op == "growth":
        spec = s.get("initialContours")
        if spec is not None:
            if spec["op"] == "isocontour":
                initial = contours(g.field(spec["a"], 128), spec.get("isoLevel", 0.5))
            elif spec["op"] in ("branches", "fracture", "growth", "tiles") and not spec.get("channel"):
                if hasattr(g, "initial_lines"):
                    initial = segment_paths(g.initial_lines)
                else:
                    nested = type(g)(g.device)
                    nested.field(spec, 128)
                    initial = segment_paths(nested.lines)
            else:
                initial = segment_paths(skeleton(g.field(spec, 128)))
        elif "initialField" in s:
            initial = contours(g.field(s["initialField"], 128), s.get("isoLevel", 0.5))
        if pool:
            from dag import Background

            job = pool.submit(
                growth_lines,
                s,
                _host_array(guide),
                tuple(map(_host_array, vel)),
                list(initial) if initial is not None else None,
            )
            return Background(job, lambda lines: _draw(g, s, n, lines, initial is not None))
        lines = growth_lines(s, guide, vel, initial)
    elif op == "branches":
        lines = branches(s, seed, at, velocity)
    elif op == "tiles":
        lines = tiles(s, seed, at)
    elif op == "fracture":
        lines = fracture(s, seed, at)
    else:
        raise NotImplementedError(op)
    return _draw(g, s, n, list(lines), initial is not None)


def _draw(g, s, n, lines, seeded):
    op = s["op"]
    g.lines.extend(lines)
    if op == "fracture" and s.get("channel") == "region":
        return norm(regions(lines, n, g.device))
    result = raster(lines, n, g.device, s.get("channel", "density"))
    return result if seeded and not lines else norm(result)


def _native_fracture():
    return hasattr(_growth, "fracture") and not os.getenv("PRODEGAL_DISABLE_FRACTURE")


def regions(lines, n, device, reference=192):
    m = 192
    blocked = raster(lines, m, "cpu", reference=reference).flatten().numpy() > 0.15
    if _native_fracture():
        return torch.from_numpy(_growth.regions(lines, blocked, n)).to(device)
    labels = np.zeros(m * m, np.float32)

    def adjacent(k):
        if k % m:
            yield k - 1
        if k % m < m - 1:
            yield k + 1
        if k >= m:
            yield k - m
        if k < m * (m - 1):
            yield k + m

    idx = 0
    for i in range(m * m):
        if labels[i] or blocked[i]:
            continue
        idx += 1
        labels[i] = idx * 0.61803398875 % 1
        q = deque([i])
        while q:
            k = q.popleft()
            for j in adjacent(k):
                if not labels[j] and not blocked[j]:
                    labels[j] = labels[k]
                    q.append(j)
    q = deque(np.flatnonzero(labels).tolist())
    while q:
        k = q.popleft()
        for j in adjacent(k):
            if not labels[j]:
                labels[j] = labels[k]
                q.append(j)
    coverage = np.zeros((n, n), np.float32)
    for (x, y), (u, v), _, _, width in lines:
        x, y, u, v = x * n, y * n, u * n, v * n
        dx, dy = u - x, v - y
        d = dx * dx + dy * dy
        radius = (max(1 / m, width) + 0.35 / m) * n
        reach = radius + 0.5 * n / m
        for j in range(max(0, ceil(min(y, v) - reach)), min(n, floor(max(y, v) + reach) + 1)):
            for i in range(max(0, ceil(min(x, u) - reach)), min(n, floor(max(x, u) + reach) + 1)):
                t = max(0, min(1, ((i - x) * dx + (j - y) * dy) / d)) if d else 0
                w = max(0, min(1, (radius - hypot(i - x - t * dx, j - y - t * dy)) / (n / m) + 0.5))
                coverage[j, i] = max(coverage[j, i], w * w * (3 - 2 * w))
    ij = np.minimum(m - 1, np.floor(np.arange(n) / n * m + 0.5).astype(int))
    data = labels.reshape(m, m)[ij[:, None], ij] * (1 - coverage.astype(np.float64))
    return f(torch.from_numpy(data).to(device))


def segment_paths(lines):
    """Stop at junctions, then trace the remaining closed cycles."""
    points, adj, edges, unique = {}, defaultdict(list), [], set()
    for a, b, *_ in lines:
        i, j = (tuple(round(t, 9) for t in p) for p in (a, b))
        pair = frozenset((i, j))
        if i == j or pair in unique:
            continue
        unique.add(pair)
        points[i], points[j] = a, b
        adj[i].append(len(edges))
        adj[j].append(len(edges))
        edges.append((i, j))
    used = set()
    starts = [(k, i) for k, ids in adj.items() if len(ids) != 2 for i in ids]
    for start, i in starts + [(a, k) for k, (a, b) in enumerate(edges)]:
        if i in used:
            continue
        p = start
        path = [points[p]]
        while i not in used:
            used.add(i)
            a, b = edges[i]
            p = b if p == a else a
            if p == start:
                break
            path.append(points[p])
            if len(adj[p]) != 2:
                break
            i = next((k for k in adj[p] if k not in used), i)
        if len(path) >= 2 + int(p == start):
            yield path, p == start


def skeleton(a):
    """Zhang–Suen thinning with a nonperiodic one-pixel border."""
    n = len(a)
    z = torch.nn.functional.pad(a >= 0.25, (1, 1, 1, 1))
    # A fixed point stays fixed. On CUDA, check only after several full
    # passes to amortize the scalar synchronization across both substeps.
    passes = 4 if z.is_cuda else 1
    iteration = 0
    while True:
        iteration += 1
        check = iteration % passes == 0
        changed = False
        for step in (0, 1):
            offsets = [(0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1), (1, 0), (1, 1)]
            p = [z.roll((dy, dx), (0, 1)) for dx, dy in offsets]
            count = torch.stack(p).sum(0)
            changes = torch.stack([~p[i] & p[(i + 1) % 8] for i in range(8)]).sum(0)
            forbidden = p[0] & p[6] & (p[2] | p[4]) if step else p[2] & p[4] & (p[0] | p[6])
            remove = z & (count >= 2) & (count <= 6) & (changes == 1) & ~forbidden
            z &= ~remove
            if check:
                changed = changed | remove.any()
        if check and not changed:
            break
    mask = z.tolist()
    for j, i in z.nonzero().tolist():
        for dx, dy in ((1, 0), (0, 1), (1, 1), (-1, 1)):
            if mask[j + dy][i + dx] and not (dx and dy and (mask[j][i + dx] or mask[j + dy][i])):
                yield ((i - 1) / n, (j - 1) / n), ((i + dx - 1) / n, (j + dy - 1) / n)
