"""Kernels for compatible ready nodes, with a leading independent graph dimension."""

import math

import torch

import fused
import paint
from kernels import f, grid, norm
from renderer import execute


def scalar(specs, args, device, key):
    (n,) = key
    op = specs[0]["op"]
    values = [torch.stack(ts) for ts in zip(*args)]
    if op == "normalize" and any(s.get("reference", 192) != 192 for s in specs):
        return [norm(a, s.get("reference", 192)) for s, (a,) in zip(specs, args)]
    return f(execute(op, specs, values, device, n)).unbind()


def rgb(specs, args, device, key):
    color = torch.stack([a[0]["color"] for a in args])
    return (color.clamp(0, 1) * 255).round().byte().unbind()


def palette(specs, values):
    colors = values.new_tensor([s["rgb"] for s in specs])
    t = values.clamp(0, 1) * 3.999
    i = t.long()
    row = torch.arange(len(specs), device=values.device)[:, None, None]
    return torch.lerp(colors[row, i], colors[row, i + 1], (t - i)[..., None])


def controls(specs, device):
    def param(k, default=None):
        return torch.tensor([s.get(k, default) for s in specs], device=device, dtype=torch.float64)[
            :, None, None
        ]

    return param


def material(specs, color, a):
    op = specs[0].get("treatment", specs[0].get("op"))
    p = controls(specs, a.device)
    if op == "glaze":
        absorb = p("baseAbsorption") + a * p("concentrationScale")
        return ((color - 1) * absorb[..., None]).exp() * (0.65 + 0.35 * color)
    dx, dy = [(a.roll(-1, d) - a.roll(1, d)) * p("slopeStrength") for d in (-1, -2)]
    if op == "iridescent":
        film = {k: p(k) for k in ("refractiveIndex", "baseThickness", "thicknessRange")}
        return paint.film(film, color, a, dx, dy)

    def trig(fn):
        return a.new_tensor([fn(s.get("light", 0.25) * 6.283) for s in specs])[:, None, None]

    cosine = (1 + dx * dx + dy * dy).rsqrt()
    light = ((dx * trig(math.cos) + dy * trig(math.sin) + p("lightElevation")) * cosine).clamp(0, 1)
    return (
        color * (p("ambient") + light * p("diffuse"))[..., None]
        + (light ** p("shininess") * p("specular"))[..., None]
    )


def shade(specs, args, device, key):
    n, first = key
    op = specs[0]["treatment"]
    a = torch.stack([row[0] for row in args])
    if op in ("ink", "contours"):
        p = controls(specs, device)
        params = {k: p(k) for k in ["lineFrequency", "lineWidth", "lineSharpness"]}
        if op == "ink":
            params.update(hatchSlope=p("hatchSlope"), baseCoverage=p("baseCoverage"))
        v, alpha = paint.pattern(dict(params, treatment=op), a, grid(n, device)[0] / n)
        color = palette(specs, v)
        if first and op == "contours":
            color = torch.lerp(
                a.new_tensor([s["rgb"][0] for s in specs])[:, None, None], color, alpha[..., None]
            )
            alpha = torch.ones_like(a)
    elif op in ("filaments", "stipple"):
        v, alpha = [torch.stack(ts) for ts in zip(*(r[1] for r in args))]
        color = palette(specs, v)
    else:
        color = palette(specs, a)
        if op == "applyPalette":
            alpha = torch.stack([r[1] for r in args]).clamp(0, 1)
        elif op in ("glaze", "relief", "iridescent"):
            color = material(specs, color, a)
            alpha = torch.ones_like(a)
        else:
            raise NotImplementedError(op)
    return [dict(color=c, height=h, coverage=w) for c, h, w in zip(f(color), a, f(alpha))]


def composite(specs, args, device, key):
    n, mode, first, back_premul, front_premul, remap = key

    def stack(i, k):
        return torch.stack([r[i][k] for r in args])

    opacity = controls(specs, device)("opacity", 1)
    mask = torch.stack([r[2] for r in args])
    alpha = stack(1, "coverage")
    w = alpha * opacity * (0.12 + 0.88 * mask if remap else mask.clamp(0, 1))
    if any(r[3] is not None for r in args):
        w *= torch.stack([r[3] if r[3] is not None else torch.ones_like(r[2]) for r in args])
    height = stack(1, "height") * opacity
    b = stack(1, "color")
    if front_premul:
        b = torch.where(alpha[..., None] > 0, b / alpha[..., None], 0.0)
    if first:
        color = f(b * w[..., None])
        coverage = f(1 - (1 - w))
    else:
        height = height + stack(0, "height")
        back = stack(0, "color")
        if not back_premul:
            back = back * stack(0, "coverage")[..., None]
        color = paint.composite(back, b, mode, w)
        coverage = f(1 - (1 - stack(0, "coverage")) * (1 - w))
    return [dict(color=c, height=h, coverage=z) for c, h, z in zip(color, f(height), coverage)]


def vector(specs, args, device, key):
    op = specs[0]["op"]
    p = controls(specs, device)
    m = p("amount", 0.5 if op == "mix" else 1)
    a = torch.stack([r[0] for r in args])
    if op == "vector":
        x, y = (a - 0.5) * 2 * m, (torch.stack([r[1] for r in args]) - 0.5) * 2 * m
    elif op == "directionField":
        t = a[:, ::2, ::2] * p("turns", 1) * math.tau
        x, y = t.cos() * m, t.sin() * m
    else:
        x, y = [(a.roll(-1, d) - a.roll(1, d)) * 48 for d in (-1, -2)]
        scale = m / torch.hypot(x, y).clamp_min(1)
        x, y = (y * scale, -x * scale) if op == "curl" else (x * scale, y * scale)
    return zip(f(x), f(y))


def procedural(specs, args, device, key):
    """Rotate each source by its own seeded angle on the same coordinate grid."""
    from kernels import fbm, rng
    from renderer import normalize

    n, basis, octaves = key
    op = specs[0]["op"]
    p = controls(specs, device)

    def angle(s):
        r = rng(s.get("seed", 0))
        next(r)
        return next(r) * 6.283

    angles = [angle(s) for s in specs]
    if op != "julia" and fused.noise_enabled(device):
        params = [
            (s.get("seed", 0) & 0xFFFFFFFF, s.get("lacunarity", 2.03),
             s.get("persistence", 0.5), math.cos(a), math.sin(a),
             s.get("frequency", 2 + 12 * s.get("scale", 0.5)))
            for s, a in zip(specs, angles, strict=True)
        ]
        z = fused.noise_sources(params, device, key, op == "ridged")
        return f(normalize(z)).unbind()
    x, y = grid(n, device)
    c, t = [x.new_tensor([fn(a) for a in angles])[:, None, None] for fn in (math.cos, math.sin)]
    x, y = x / n - 0.5, y / n - 0.5
    u, v = x * c - y * t, x * t + y * c
    if op == "julia":
        a, b = u * p("viewScale"), v * p("viewScale")
        live = torch.ones_like(a, dtype=torch.bool)
        count = torch.zeros_like(a)
        escape = p("escapeRadius").square()
        iterations = p("iterations")
        real, imag = p("real"), p("imaginary")
        for i in range(max(s["iterations"] for s in specs)):
            live &= (i < iterations) & (a * a + b * b < escape)
            count += live
            a, b = a * a - b * b + real, 2 * a * b + imag
        z = count / iterations
    else:
        scale = x.new_tensor([s.get("frequency", 2 + 12 * s.get("scale", 0.5)) for s in specs])[
            :, None, None
        ]
        seed = torch.tensor([s.get("seed", 0) for s in specs], device=device, dtype=torch.long)[
            :, None, None
        ]
        z = fbm(
            u * scale + 20,
            v * scale + 20,
            seed,
            dict(
                basis=basis,
                octaves=octaves,
                lacunarity=p("lacunarity", 2.03),
                persistence=p("persistence", 0.5),
            ),
        )
        if op == "ridged":
            z = 1 - (2 * z - 1).abs()
    return f(normalize(z)).unbind()


def stage(specs, args, device, key):
    # Only uniform tensor operations enter this dispatch. A blur's radii
    # determine its window shapes, so the planner includes them in its key.
    op = specs[0]["op"]
    n, pipeline, _, _ = key
    p = controls(specs, device)
    color = torch.stack([r[0]["color"] for r in args])
    if op in ("relief", "glaze", "iridescent"):
        z = material(
            specs, color, torch.stack([a if a is not None else b["height"] for b, a, _ in args])
        )
        amount = p("amount", 1)
    else:
        amount = 1
        if op == "grain":
            from kernels import random_values, sample

            seed = torch.tensor([s["seed"] + 873 for s in specs], device=device, dtype=torch.long)[
                :, None
            ]
            noise = random_values(seed, 420 * 420, device).reshape(-1, 420, 420)
            z = f((noise - 0.5) * p("amount") * 0.1)
            if n != 420:
                x, y = grid(n, device)
                z = f(sample(z, x / n * 420, y / n * 420, batched=True))
            z = color + z[..., None]
        elif op == "vignette":
            x, y = grid(n, device)
            d = (x / n - p("centerX")) ** 2 + (y / n - p("centerY")) ** 2
            z = color * (1 - d * p("amount") * p("falloff"))[..., None]
        elif op == "directional":
            from kernels import sample

            x, y = grid(n, device)
            length = n * p("blurLength") / 4
            c, t = [
                x.new_tensor([fn(s["angle"] * 6.283) for s in specs])[:, None, None]
                for fn in (math.cos, math.sin)
            ]
            b = (
                sum(
                    sample(color, x + c * k * length, y + t * k * length, "clamp", batched=True)
                    for k in range(-4, 5)
                )
                / 9
            )
            z = torch.lerp(color, b, p("blendAmount")[..., None])
        else:
            r, q = key[2:]
            blur = torch.vmap(lambda a: paint.blur(paint.blur(a, r), q))
            if op == "bloom":
                soft = blur(
                    f((color - p("threshold")[..., None]).relu() * p("highlightGain")[..., None])
                )
                z = 1 - (1 - color.clamp(0, 1)) * (-soft * p("intensity")[..., None]).exp()
            else:
                z = torch.lerp(color, blur(color), p("blendAmount")[..., None])
    z = f(z)
    if pipeline:
        mask = torch.stack([r[2] for r in args])
        z = f(torch.lerp(color, z, (amount * mask).clamp(0, 1)[..., None]))
    return [dict(row[0], color=c) for row, c in zip(args, z)]


def pattern(specs, args, device, key):
    from kernels import sample

    n, op = key
    x, y = grid(n, device)
    m = max(n, 192)
    a = sample(torch.stack([r[0] for r in args]), x / n * m, y / n * m, "clamp", batched=True)
    p = controls([s.get("source", s) for s in specs], device)
    params = {k: p(k) for k in ("lineFrequency", "lineWidth", "lineSharpness")}
    if op == "hatching":
        params.update(hatchSlope=p("hatchSlope"), baseCoverage=p("baseCoverage"))
    value, alpha = paint.pattern(dict(params, op=op), a, x / n)
    return [f(v if s.get("channel") == "value" else w) for s, v, w in zip(specs, value, alpha)]
