"""Tensor primitives. JS values round at Float32Array stores."""

import math

import torch

import fused


def f(x):
    return x.float().double()


def grid(n, device):
    x = torch.arange(n, dtype=torch.float64, device=device)
    return x[None, :].expand(n, n), x[:, None].expand(n, n)


def sample(a, x, y, boundary="repeat", *, batched=False):
    n = a.shape[int(batched)]
    if boundary == "repeat":
        x, y = (x.fmod(n) + n).fmod(n), (y.fmod(n) + n).fmod(n)
    i, j = x.floor().long(), y.floor().long()
    dx, dy = x - i, y - j

    def coord(t):
        if boundary == "repeat":
            return t % n
        if boundary == "mirror":
            t = t % (2 * n)
            return torch.minimum(t, 2 * n - 1 - t)
        return t.clamp(0, n - 1)

    def at(i, j):
        if batched:
            row = torch.arange(len(a), device=a.device)[:, None, None]
            z = a[row, coord(j), coord(i)]
        else:
            z = a[coord(j), coord(i)]
        if boundary == "transparent":
            valid = (i >= 0) & (i < n) & (j >= 0) & (j < n)
            z = z * (valid[..., None] if a.ndim == 3 else valid)
        return z

    if a.ndim == 3 + int(batched):
        dx, dy = dx[..., None], dy[..., None]
    return (at(i, j) * (1 - dx) + at(i + 1, j) * dx) * (1 - dy) + (
        at(i, j + 1) * (1 - dx) + at(i + 1, j + 1) * dx
    ) * dy


def resize(a, n):
    if len(a) == n:
        return a
    x, y = grid(n, a.device)
    return f(sample(a, x / n * len(a), y / n * len(a)))


def norm(a, reference=192, calibration=None):
    a = f(a)
    b = a if calibration is None else calibration
    if reference and len(b) > reference:
        x, y = grid(reference, b.device)
        b = sample(b, x / reference * len(b), y / reference * len(b))
    low, high = torch.aminmax(b)
    return f(torch.where(high - low < 1e-8, 0.5, ((a - low) / (high - low)).clamp(0, 1)))


def rng(seed):
    mask = 0xFFFFFFFF
    while True:
        seed = (seed + 0x6D2B79F5) & mask
        t = ((seed ^ (seed >> 15)) * (1 | seed)) & mask
        t ^= (t + ((t ^ (t >> 7)) * (61 | t))) & mask
        yield (
            (t ^ (t >> 14)) * (1.0 / 4294967296)
            if isinstance(t, int)
            else (t ^ (t >> 14)).double() / 4294967296
        )


def random_grid(seed, n, device):
    return random_values(seed, n * n, device).reshape(n, n)


def random_values(seed, count, device):
    x = torch.arange(1, count + 1, device=device)
    z = (seed + x * 0x6D2B79F5) & 0xFFFFFFFF
    t = ((z ^ (z >> 15)) * (1 | z)) & 0xFFFFFFFF
    t ^= (t + ((t ^ (t >> 7)) * (61 | t))) & 0xFFFFFFFF
    return (t ^ (t >> 14)).double() / 4294967296


def fbm(x, y, seed, s):
    if (isinstance(seed, int) and fused.noise_enabled(x.device)
            and x.dtype == y.dtype == torch.float64 and x.shape == y.shape
            and not (x.requires_grad or y.requires_grad)):
        return fused.noise_field(x, y, seed, s)
    perlin = s.get("basis") == "perlin"
    total, weight = 0, 0.5
    for k in range(max(1, min(12, round(s.get("octaves", 5))))):
        i, j = x.floor().long(), y.floor().long()
        u, v = x - i, y - j

        def corner(a, b):
            h = ((i + a) * 374761393 + (j + b) * 668265263 + seed + k * 37) & 0xFFFFFFFF
            h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
            h = h ^ (h >> 16)
            if not perlin:
                return h.double() / 4294967295
            g = h >> 29
            dx, dy = u - a, v - b
            return torch.where(
                g < 4,
                torch.where(g < 2, dx, dy) * (1 - 2 * (g & 1)),
                (dx * (1 - 2 * (g & 1)) + dy * (1 - (g & 2))) * math.sqrt(0.5),
            )

        def fade(t):
            return t**3 * (t * (t * 6 - 15) + 10) if perlin else t * t * (3 - 2 * t)

        p, q = fade(u), fade(v)
        z = (corner(0, 0) * (1 - p) + corner(1, 0) * p) * (1 - q) + (
            corner(0, 1) * (1 - p) + corner(1, 1) * p
        ) * q
        total = total + weight * (0.5 + 0.5 * z if perlin else z)
        x, y = x * s.get("lacunarity", 2.03) + 5.2, y * s.get("lacunarity", 2.03) + 1.7
        weight *= s.get("persistence", 0.5)
    return total


def sdf(x, y, shape, detail):
    def box(w, h):
        a, b = x.abs() - w, y.abs() - h
        return torch.hypot(a.relu(), b.relu()) + torch.maximum(a, b).clamp_max(0)

    if shape == "circle":
        return torch.hypot(x, y) - 0.24
    if shape == "box":
        return box(0.26, 0.17)
    if shape == "roundedBox":
        return box(0.22, 0.14) - 0.04
    if shape == "capsule":
        return torch.hypot(x - x.clamp(-0.2, 0.2), y) - 0.09
    if shape == "ring":
        return (torch.hypot(x, y) - 0.22).abs() - 0.035
    if shape == "cross":
        return torch.minimum(box(0.08, 0.28), box(0.28, 0.08))
    if shape == "crescent":
        return torch.maximum(torch.hypot(x, y) - 0.27, 0.24 - torch.hypot(x - 0.12, y + 0.02))
    if shape == "diamond":
        points = [(0, -0.32), (0.22, 0), (0, 0.32), (-0.22, 0)]
    elif shape == "heart":
        points = [
            (
                0.288 * math.sin(t) ** 3,
                -0.018
                * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)),
            )
            for t in (i / 40 * math.tau for i in range(40))
        ]
    else:
        count = {"triangle": 3, "pentagon": 5, "octagon": 8, "star": 10}.get(shape, 6)
        points = []
        for i in range(count):
            t = i / count * math.tau - math.pi / 2
            r = 0.24 * (0.3 + detail * 0.4) if shape == "star" and i % 2 else 0.24
            points.append((r * math.cos(t), r * math.sin(t)))
    inside = torch.zeros_like(x, dtype=torch.bool)
    d = torch.full_like(x, math.inf)
    for i, (ax, ay) in enumerate(points):
        bx, by = points[i - 1]
        dx, dy = bx - ax, by - ay
        t = (((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)).clamp(0, 1)
        d = torch.minimum(d, torch.hypot(x - ax - t * dx, y - ay - t * dy))
        if dy:
            inside ^= ((ay > y) != (by > y)) & (x < dx * (y - ay) / dy + ax)
    return torch.where(inside, -d, d)


def source(s, x, y, warp):
    op = s["op"]
    seed = s.get("seed", 0)
    if op == "shapes":
        dx, dy = x - s.get("x", 0.5), y - s.get("y", 0.5)
        d = torch.hypot(dx, dy)
        if s.get("profile") == "soft":
            if s["shape"] == "band":
                t = s.get("angle", 0)
                d = (dx * math.cos(t) + dy * math.sin(t)).abs()
            if s["shape"] == "spots":
                d = torch.minimum(
                    d,
                    torch.minimum(
                        0.8 * torch.hypot(x + s.get("x", 0.5) - 1, y + s.get("y", 0.5) - 1),
                        1.4 * torch.hypot(x - 0.5, y - 0.5),
                    ),
                )
            r, w = s.get("radius", 0.3), s.get("softness", 0.1)
            z = ((r - d) / w).sigmoid() if w else (d <= r).double()
            return 1 - s.get("strength", 1) * (z if s.get("invert") else 1 - z)
        if s.get("shape") == "circle" and s.get("profile") == "bands" and "frequency" in s:
            return (
                0.5
                + 0.5 * (d * s.get("bandFrequency", s["frequency"] * math.tau) + s.get("phase", 0)).sin()
            )
    r = rng(seed)
    next(r)
    angle = next(r) * 6.283
    c, t = math.cos(angle), math.sin(angle)
    u, v = (x - 0.5) * c - (y - 0.5) * t, (x - 0.5) * t + (y - 0.5) * c
    if op in ("fbm", "ridged", "noise"):
        scale = s.get("frequency", 2 + s.get("scale", 0.5) * 12)
        z = fbm(u * scale + 20, v * scale + 20, seed, s)
        return norm(1 - (2 * z - 1).abs() if op == "ridged" else z)
    if op == "julia":
        a, b = u * s["viewScale"], v * s["viewScale"]
        live = torch.ones_like(x, dtype=torch.bool)
        k = torch.zeros_like(x)
        for _ in range(s["iterations"]):
            live &= a * a + b * b < s["escapeRadius"] ** 2
            k += live
            a, b = a * a - b * b + s["real"], 2 * a * b + s["imaginary"]
        return norm(k / s["iterations"])
    u, v = warp(u, v)
    if not s.get("shape"):
        circle = torch.hypot(((u + 0.5) * 3).fmod(1) - 0.5, ((v + 0.5) * 3).fmod(1) - 0.5) - 0.2
        d = torch.minimum(circle, torch.maximum(u.abs() - 0.22, v.abs() - 0.3))
    else:
        d = sdf(u * s["coordinateScale"], v * s["coordinateScale"], s["shape"], s["starIndentation"])
    if s.get("profile") == "fill":
        return norm((-d * s["fillSharpness"]).sigmoid())
    if s.get("profile") == "outline":
        return norm((-d.abs() * s["outlineSharpness"]).exp())
    return norm(0.5 + 0.5 * (d * s["bandFrequency"]).sin())


def distance(a, threshold):
    n = len(a)
    i = torch.arange(n, device=a.device)
    costs = (i[:, None] - i).square().float()

    def unsigned(mask):
        z = torch.where(mask, 0.0, float(2 * n * n))
        for _ in range(2):
            # Limit scratch space when terraces request the 420px reference.
            rows = max(1, 4_000_000 // (n * n))
            z = torch.cat([(chunk[:, None, :] + costs).amin(-1) for chunk in z.split(rows)]).T
        return f(z.double().sqrt() / n) - 0.5 / n

    mask = a >= threshold
    return torch.where(mask, -unsigned(~mask), unsigned(mask))
