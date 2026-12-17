import math

import torch

import fused
from kernels import f, grid, random_grid, random_values, resize, sample


def palette(s, v):
    colors = torch.tensor(s["rgb"], device=v.device, dtype=v.dtype)
    t = v.clamp(0, 1) * 3.999
    i = t.long()
    return torch.lerp(colors[i], colors[i + 1], (t - i)[..., None])


def material(s, rgb, a):
    op = s.get("treatment", s.get("op"))
    if op == "glaze":
        absorb = s["baseAbsorption"] + a * s["concentrationScale"]
        return ((rgb - 1) * absorb[..., None]).exp() * (0.65 + 0.35 * rgb)
    dx, dy = [(a.roll(-1, d) - a.roll(1, d)) * s["slopeStrength"] for d in (1, 0)]
    cosine = (1 + dx * dx + dy * dy).rsqrt()
    if op == "relief":
        t = s.get("light", 0.25) * 6.283
        light = ((dx * math.cos(t) + dy * math.sin(t) + s["lightElevation"]) * cosine).clamp(0, 1)[
            ..., None
        ]
        return rgb * (s["ambient"] + light * s["diffuse"]) + light ** s["shininess"] * s["specular"]
    return film(s, rgb, a, dx, dy)


def film(s, rgb, a, dx, dy):
    cosine = (1 + dx * dx + dy * dy).rsqrt()
    eta = s["refractiveIndex"]
    inside = (1 - (1 - cosine * cosine) / (eta * eta)).sqrt()
    thickness = s["baseThickness"] + a * s["thicknessRange"]
    fresnel = 0.04 + 0.96 * (1 - cosine) ** 5
    waves = a.new_tensor([650, 510, 440])
    interference = 0.5 + 0.5 * ((4 * math.pi * eta * thickness * inside)[..., None] / waves).cos()
    return (
        rgb * (0.35 + 0.45 * cosine[..., None])
        + (0.15 + 0.55 * interference) * (0.35 + 0.65 * fresnel[..., None])
    ).clamp(0, 1)


def pattern(s, a, x):
    hatch = s.get("op") == "hatching" or s.get("treatment") == "ink"
    phase = a * s["lineFrequency"] + (x * s["hatchSlope"] if hatch else 0)
    edge = ((s["lineWidth"] - (phase * math.pi).sin().abs()) * s["lineSharpness"]).clamp(0, 1)
    if hatch:
        return 0.1 + 0.85 * edge, s["baseCoverage"] + edge * (1 - s["baseCoverage"])
    return 0.3 + 0.7 * a, edge


def blur(rgb, radius):
    r = max(1, int(radius))
    for dim in (1, 0):
        n = len(rgb)
        i = torch.arange(-r, n + r, device=rgb.device).clamp(0, n - 1)
        rgb = f(rgb.index_select(dim, i).unfold(dim, 2 * r + 1, 1).mean(-1))
    return rgb


def effect(s, a, seed, guide):
    op = s["op"]
    n = len(a)
    x, y = grid(n, a.device)
    if op in ("bloom", "soften"):
        src = f((a - s["threshold"]).relu() * s["highlightGain"]) if op == "bloom" else a
        soft = blur(blur(src, n * s["blurRadius"]), n * s["secondaryRadius"])
        if op == "bloom":
            return 1 - (1 - a.clamp(0, 1)) * (-soft * s["intensity"]).exp()
        return torch.lerp(a, soft, s["blendAmount"])
    if op == "directional":
        angle = s["angle"] * 6.283
        length = n * s["blurLength"] / 4
        b = (
            sum(
                sample(a, x + math.cos(angle) * k * length, y + math.sin(angle) * k * length, "clamp")
                for k in range(-4, 5)
            )
            / 9
        )
        return torch.lerp(a, b, s["blendAmount"])
    if op in ("chromatic", "chromaticDispersion"):
        shift = n * s["channelShift"]
        z = f(
            torch.stack(
                [
                    sample(a[..., 0], x + shift, y, "clamp"),
                    a[..., 1],
                    sample(a[..., 2], x - shift, y, "clamp"),
                ],
                -1,
            )
        )
        if guide is None:
            return z
        t = guide * 6.283
        dx, dy = t.cos() * n * s["samplingDistance"], t.sin() * n * s["samplingDistance"]
        return (z + sample(z, x + dx, y + dy) + sample(z, x - dx, y - dy)) / 3
    if op == "grain":
        noise = random_grid(s.get("seed", seed) + 873, 420, a.device)
        return a + resize(f((noise - 0.5) * s["amount"] * 0.1), n)[..., None]
    if op == "vignette":
        d = (x / n - s["centerX"]) ** 2 + (y / n - s["centerY"]) ** 2
        return a * (1 - d * s["amount"] * s["falloff"])[..., None]
    raise NotImplementedError(op)


def composite(a, b, mode, weight):
    if mode == "screen":
        b = 1 - (1 - a) * (1 - b)
    elif mode == "multiply":
        b = a * b
    elif mode == "difference":
        b = (a - b).abs()
    elif mode == "softlight":
        b = (1 - 2 * b) * a * a + 2 * b * a
    elif mode != "normal":
        raise NotImplementedError(mode)
    return f(torch.lerp(a, b, weight[..., None]))


class MarkStream:
    """The gallery shares a random stream between successive particle layers."""

    def __init__(self, seed, device):
        self.seed = seed
        self.device = device

    def advance(self, count):
        self.seed = (self.seed + count * 0x6D2B79F5) & 0xFFFFFFFF

    def dots(self, a, n, count):
        # An accepted mark consumes four draws, a rejected one only three.
        # Evaluate both possibilities for every offset. Compose the successor
        # map by repeated squaring to recover every start in logarithmic rounds.
        draws = random_values(self.seed, 4 * count, self.device)
        x, y, test, r = draws.unfold(0, 4, 1).unbind(-1)
        x, y = x * n, y * n
        z = sample(a, x / n * len(a), y / n * len(a))
        accepted = test <= z
        jump = torch.arange(len(x), device=self.device) + 3 + accepted.long()
        steps = torch.arange(count + 1, device=self.device)
        offsets = torch.zeros_like(steps)
        for bit in range(count.bit_length()):
            offsets = torch.where(
                (steps & (1 << bit)) != 0, jump[offsets.clamp_max(len(x) - 1)], offsets
            )
            jump = jump[jump.clamp_max(len(x) - 1)]
        self.advance(offsets[-1])
        starts = offsets[:-1]
        selected = starts[accepted[starts]]
        return x[selected], y[selected], z[selected], r[selected]

    def strokes(self, count):
        points = random_values(self.seed, 2 * count, self.device).reshape(count, 2)
        self.advance(2 * count)
        return points.unbind(-1)


def marks(s, a, n, random, velocity):
    from raster import paint_marks

    if velocity is None:
        count = s["dotCount"]
        if count <= 0:
            return a.new_zeros((n, n)), a.new_zeros((n, n))
        x, y, z, r = random.dots(a, n, count)
        radius = ((s["radiusMin"] + r * s["radiusRange"]) * n / 420).clamp_min(0.65 * n / 420)
        maximum = max(0.65, s["radiusMin"] + max(0, s["radiusRange"])) * n / 420
        return paint_marks(x, y, z, radius, n, s["dotOpacity"], maximum)

    # Integrate every path in parallel, then restore stroke/step/substep
    # order before applying the gallery's last-writer rule.
    x, y = random.strokes(s["strokeCount"])
    speed = 1.9 * n / 420 * s["speedScale"]
    influence = s.get("fieldInfluence", 0) if s.get("treatment") == "filaments" else 0
    if fused.enabled(a) and not callable(velocity) and len(x) and s["steps"] > 0:
        packed = fused.paths(x, y, a, velocity, n, s["steps"], speed, influence)
    else:
        x, y = x * n, y * n
        start = sample(a, x / n * len(a), y / n * len(a))
        live = torch.ones_like(x, dtype=torch.bool)
        paths = []
        for _ in range(s["steps"]):
            if callable(velocity):
                vx, vy = velocity(x / n, y / n)
            else:
                vx, vy = (sample(t, x / n * len(t), y / n * len(t)) for t in velocity)
            if influence:
                angle = sample(a, x / n * len(a), y / n * len(a)) * 6.283
                vx, vy = vx + angle.cos() * influence, vy + angle.sin() * influence
            xx, yy = x + vx * speed, y + vy * speed
            paths.append(torch.stack([x, y, xx - x, yy - y, start, live], -1))
            live = live & (xx >= 0) & (xx < n) & (yy >= 0) & (yy < n)
            x, y = torch.where(live, xx, 0.0), torch.where(live, yy, 0.0)
        if not paths:
            return a.new_zeros((n, n)), a.new_zeros((n, n))
        packed = torch.stack(paths, 1)
    x, y, dx, dy, z, live = packed.reshape(-1, 6).unbind(-1)
    parts = (torch.hypot(dx, dy) * 420 / n).ceil().long().clamp_min(1)
    radius = max(0.65, s["strokeRadius"]) * n / 420
    # Beyond a canvas diagonal, even a trajectory leaving a corner cannot
    # contribute more samples. Retain the original spacing in the denominator.
    counts = parts.clamp_max(math.ceil((math.sqrt(2) * n + radius) * 420 / n) + 2) * live.long()
    ids = torch.arange(len(x), device=x.device).repeat_interleave(counts)
    k = torch.arange(len(ids), device=x.device) - (counts.cumsum(0) - counts)[ids]
    px, py = (p[ids] + d[ids] * k / parts[ids] for p, d in ((x, dx), (y, dy)))
    return paint_marks(px, py, z[ids], torch.full_like(px, radius), n, s["strokeOpacity"], radius)
