"""Typed expression evaluator for nested artworks and multi-resolution simulations."""

import json
import math

import torch

import compatibility
import fused
import paint
import solvers
import spatial
import structures
from kernels import distance, f, grid, norm, resize, sample, source
from renderer import BINARY, LEAVES, UNARY, execute


def gradient(a):
    if fused.fields_enabled(a):
        return fused.field_gradient(a)
    n = len(a)
    x, y = grid(n, a.device)
    h = n / 420
    return (
        f((sample(a, x + h, y) - sample(a, x - h, y)) * 0.5),
        f((sample(a, x, y + h) - sample(a, x, y - h)) * 0.5),
    )


def stage_velocity(b):
    """Match engine.js stageBundle without mutating a shared DAG input."""
    if "u" in b and "v" in b:
        return b["u"], b["v"]
    height = b["height"] if "height" in b else channel(b, "luminance")
    dx, dy = gradient(height)
    return (b["u"] if "u" in b else f(dy * 30),
            b["v"] if "v" in b else f(-dx * 30))


def stage_channel(b, key):
    # Image-only stages need not carry a simulation bundle. Derive missing
    # fields on demand from the current stage, after any spatial transforms.
    if key in b:
        return b[key]
    if key in ("chemA", "chemB", "coverage"):
        return torch.full_like(b["color"][..., 0], 0 if key == "chemB" else 1)
    if key in ("density", "height"):
        return channel(b, "luminance")
    if key in ("speed", "vorticity", "orientation"):
        u, v = stage_velocity(b)
        b = dict(b, u=u, v=v)
    if key in ("normalX", "normalY", "age", "region", "thickness", "tangent") and "height" not in b:
        b = dict(b, height=channel(b, "luminance"))
    return channel(b, key)


def channel(b, key):
    if key in b:
        return b[key]
    if key == "luminance":
        r, g, v = b["color"].unbind(-1)
        return f(r * 0.2126 + g * 0.7152 + v * 0.0722)
    if key == "edge":
        return norm(torch.hypot(*gradient(channel(b, "luminance"))), 420)
    if key == "density":
        return f((0.65 * norm(channel(b, "luminance"), 420) + 0.65 * channel(b, "edge")).clamp(0, 1))
    if key == "distance":
        d = torch.where(channel(b, "density") > 0.55, 0.0, float(len(b["color"]))).double()
        i = torch.arange(len(d), device=d.device)
        for _ in range(2):
            for j in range(len(d)):
                if j:
                    d[j] = torch.minimum(d[j], d[j - 1] + 1)
                    d[j, 1:] = torch.minimum(d[j, 1:], f(d[j - 1, :-1] + 1.414))
                d[j] = (d[j] - i).cummin(0).values + i
            d = d.flip((0, 1))
        return f((d / (len(d) * 0.13)).clamp(0, 1))
    if key in ("normalX", "normalY"):
        x, y = gradient(b["height"])
        return f(0.5 + 5 * (x if key == "normalX" else y) / (1 + 100 * (x * x + y * y)).sqrt())
    if key == "speed":
        return norm(torch.hypot(b["u"], b["v"]), 420)
    if key == "vorticity":
        return norm(gradient(b["v"])[0] - gradient(b["u"])[1], 420)
    if key == "orientation":
        return f((torch.atan2(b["v"], b["u"]) + math.pi) / math.tau)
    if key in ("age", "region", "thickness", "tangent"):
        return structures.raster(
            b.get("lines", []),
            len(b["height"]),
            b["height"].device,
            "orientation" if key == "tangent" else key,
        )
    raise NotImplementedError(key)


def first_flow(n):
    if not isinstance(n, dict):
        return None
    if (
        n.get("op") in ("fluid", "directionField", "gradient", "curl", "vector", "vectorChannel")
        or n.get("inputType") == "velocity"
    ):
        return n
    for k in (
        "source",
        "a",
        "b",
        "field",
        "flow",
        "driver",
        "initialContours",
        "initialField",
        "seedField",
        "feedField",
        "x",
        "y",
    ):
        child = first_flow(n.get(k))
        if child:
            return child
    for warp in n.get("warps", []):
        child = first_flow(warp)
        if child:
            return child


class Graph:
    def __init__(self, device):
        self.device = device
        self.cache = {}
        self.lines = []
        self.flows = {}
        self.chemistry = None
        self.binding = None
        self.parents = {}

    def field(self, s, n=192):
        if isinstance(s, (int, float)):
            return torch.full((n, n), float(s), device=self.device, dtype=torch.float64)
        if s["op"] == "channel":
            if s.get("parent") in self.parents:
                return channel(self.parents[s["parent"]], s["channel"])
            return stage_channel(self.binding, s["channel"])
        key = (n, json.dumps(s, sort_keys=True))
        if key not in self.cache:
            self.cache[key] = f(self.scalar(s, n))
        return self.cache[key]

    def flow(self, s):
        key = json.dumps(s, sort_keys=True)
        if key not in self.flows:
            self.flows[key] = self.vector(s)
        return self.flows[key]

    def fluid(self, s):
        key = ("fluid", json.dumps({k: v for k, v in s.items() if k != "output"}, sort_keys=True))
        if key not in self.cache:
            self.cache[key] = solvers.fluid(s, self.device)
        return self.cache[key]

    def sampler(self, s):
        # TraceFlow samples the angle continuously before converting to velocity.
        if s["op"] == "directionField":
            field = self.field(s["field"], 192)

            def direction(x, y):
                angle = sample(field, x * 192, y * 192) * s.get("turns", 1) * math.tau
                return angle.cos() * s.get("amount", 1), angle.sin() * s.get("amount", 1)

            return direction
        if s["op"] in ("add", "vectorAdd"):
            left, right = self.sampler(s["a"]), self.sampler(s["b"])
            return lambda x, y: tuple(a + b for a, b in zip(left(x, y), right(x, y)))
        u, v = self.flow(s)
        return lambda x, y: (sample(u, x * 96, y * 96), sample(v, x * 96, y * 96))

    def vector(self, s):
        op = s["op"]
        m = s.get("amount", 0.5 if op == "mix" else 1)
        if op == "fluid":
            b = self.fluid(s)
            return b["u"], b["v"]
        if op == "vectorChannel":
            b = (
                Graph(self.device).art(s["artwork"], 96, True)
                if s.get("artwork")
                else self.parents.get(s.get("parent"), self.binding)
            )
            u, v = stage_velocity(b)
            return resize(u, 96), resize(v, 96)
        if op == "vector":
            return tuple(f((self.field(s[k], 96) - 0.5) * 2 * m) for k in ("x", "y"))
        if op in ("add", "vectorAdd"):
            # The gallery rounds the complete sum, including continuous
            # direction samples, only when writing the final velocity grid.
            x, y = grid(96, self.device)
            return tuple(f(v) for v in self.sampler(s)(x / 96, y / 96))
        if op in ("mix", "vectorMix"):
            return tuple(f(a * (1 - m) + b * m) for a, b in zip(self.flow(s["a"]), self.flow(s["b"])))
        if op in ("transform", "vectorTransform"):
            return spatial.vectors(*self.flow(s["a"]), s["symmetry"])
        if op == "directionField":
            t = self.field(s["field"], 192)[::2, ::2] * s.get("turns", 1) * math.tau
            return f(t.cos() * m), f(t.sin() * m)
        if op in ("gradient", "curl"):
            a = self.field(s["field"], 96)
            x, y = [(a.roll(-1, d) - a.roll(1, d)) * 48 for d in (1, 0)]
            scale = m / torch.hypot(x, y).clamp_min(1)
            return (f(y * scale), f(-x * scale)) if op == "curl" else (f(x * scale), f(y * scale))
        raise NotImplementedError(op)

    def warp(self, s, n):
        return lambda u, v: spatial.deform(
            u, v, s.get("warps", []), lambda a: self.field(a, n), self.flow
        )

    def transform(self, a, s):
        if s["op"] == "deform":
            return spatial.resample(a, s, self.warp(s, len(a)))
        return spatial.resample(a, s["symmetry"])

    def scalar(self, s, n):
        op = s["op"]
        if op in LEAVES | BINARY | UNARY:
            if op == "normalize":
                return norm(self.field(s["a"], n), s.get("reference", 192))
            if op == "field":
                return self.field(s["field"], n)
            keys = ("a", "b") if op in BINARY else ("a",) if op in UNARY else ()
            args = [self.field(s[k], n)[None] for k in keys]
            z = execute(op, [s], args, self.device, n)[0]
            return z
        x, y = grid(n, self.device)
        if op in ("fbm", "ridged", "noise", "julia", "shapes"):
            return source(s, x / n, y / n, self.warp(s, n))
        if op in ("transform", "symmetry", "deform"):
            out = self.transform(self.field(s["a"], n), s)
            return out if op == "deform" else norm(out)
        if op == "distanceTransform":
            return distance(self.field(s["a"], n), s.get("threshold", 0.5))
        if op == "terrace":
            levels = s["levels"]

            def plate(m):
                return f((self.field(s["a"], m) * levels + 1e-6).floor() / levels)

            return norm(plate(n), 192, plate(420))
        if op == "fold":
            dx, dy = x - n / 2, y - n / 2
            radius = torch.hypot(dx, dy)
            angle = (
                (torch.atan2(dy, dx) + math.tau) % (math.tau / s["sectors"]) - math.pi / s["sectors"]
            ).abs()
            return norm(
                sample(
                    self.field(s["a"], n), n / 2 + angle.cos() * radius, n / 2 + angle.sin() * radius
                )
            )
        if op == "warp":
            a, b = self.field(s["a"], n), self.field(s["b"], n)
            boundary = s.get("boundary", "mirror")
            k = n * s["amount"] * s["displacementScale"]
            offset = sample(b, x + s["offsetX"] * n, y + s["offsetY"] * n, boundary)
            return norm(sample(a, x + (b - 0.5) * k, y + (offset - 0.5) * k, boundary))
        if op == "advect":
            u, v = self.flow(s["flow"])
            if fused.fields_enabled(u, advect=True):
                return norm(fused.advect_field(self.field(s["a"], n), u, v, s["steps"], s["stepSize"]))
            x, y = x / n * 96, y / n * 96
            for _ in range(s["steps"]):
                x, y = x - sample(u, x, y) * s["stepSize"], y - sample(v, x, y) * s["stepSize"]
            return norm(sample(self.field(s["a"], n), x / 96 * n, y / 96 * n))
        if op == "reaction":
            seed, feed = [self.field(s[k], 96) if k in s else None for k in ("seedField", "feedField")]
            u, v, a = solvers.reaction(s, self.device, seed, feed)
            if self.chemistry is None:
                self.chemistry = u, v
            return norm(resize(a, n))
        if op == "fluid":
            return norm(resize(self.fluid(s)[s["output"]], n))
        if op == "artworkChannel":
            return channel(Graph(self.device).art(s["artwork"], n, True), s["channel"])
        if op in ("patternChannel", "hatching", "contourBands", "traceFlow", "stipplePattern"):
            p = s.get("source", s)
            random = paint.MarkStream(p.get("seed", 0), self.device)

            def run(z):
                if z["op"] in ("stipplePattern", "traceFlow"):
                    return paint.marks(
                        z,
                        self.field(z["field"], 192),
                        n,
                        random,
                        self.sampler(z["flow"]) if "flow" in z else None,
                    )
                a = self.field(z["field"], max(n, 192))
                return paint.pattern(z, sample(a, x / n * len(a), y / n * len(a), "clamp"), x / n)

            for prior in p.get("randomBefore", []):
                run(prior)
            return run(p)[0 if s.get("channel") == "value" else 1]
        if op == "deposition":
            guide = self.field(s.get("driver", 0.5), 96)
            vel = self.flow(s["flow"]) if "flow" in s else (0, 0)
            return norm(resize(solvers.deposition(s, guide, vel), n))
        return structures.structure(self, s, n)

    def pipeline(self, b, stages, seed):
        for i, s in enumerate(stages):
            self.binding = b
            op = s["op"]
            n = len(b["color"])
            if op in ("transform", "deform"):
                if b.get("lines"):
                    for k in ("age", "region", "thickness", "tangent"):
                        b[k] = channel(b, k)
                prev = b
                fields = {k: a for k, a in b.items() if k not in ("lines", "u", "v")}
                if (op == "deform" and fused.deformation_enabled(b["color"])
                        and all(a.shape[:2] == (n, n) for a in fields.values())):
                    # All scalar and RGB channels share the map and its footprint.
                    planes = [a.reshape(n, n, -1) for a in fields.values()]
                    packed = self.transform(torch.cat(planes, -1), s)
                    parts = packed.split([a.shape[-1] for a in planes], -1)
                    b = {k: z.reshape_as(fields[k]) for k, z in zip(fields, parts, strict=True)}
                else:
                    b = {k: self.transform(a, s) for k, a in fields.items()}
                if "u" in prev:
                    b["u"], b["v"] = spatial.vectors(
                        prev["u"],
                        prev["v"],
                        s.get("symmetry", s),
                        self.warp(s, n) if op == "deform" else None,
                    )
                continue
            a = b["color"]
            if op in ("glaze", "relief", "iridescent"):
                h = self.field(s["field"], n) if "field" in s else b["height"]
                z = paint.material(s, a, h)
                weight = s.get("amount", 1)
            else:
                z = paint.effect(
                    s, a, seed + i * 997, self.field(s["guide"], n) if "guide" in s else None
                )
                weight = 1
            mask = self.field(s.get("mask", 1), n)
            b = dict(b, color=f(torch.lerp(a, f(z), (weight * mask).clamp(0, 1)[..., None])))
        return b

    def bundle(self, g, n, b):
        color, height, coverage = b["color"], b["height"], b["coverage"]
        size = len(color)
        b["color"] = f((color.clamp(0, 1) * 255).round() / 255)
        if size != n and fused.fields_enabled(height) and height.shape == coverage.shape == (size, size):
            b["color"], b["height"], b["coverage"] = fused.bundle_resize(
                b["color"], height, coverage, n
            )
        elif size != n:
            i, j = grid(n, self.device)
            count = math.ceil(size / n)
            b["color"] = f(
                sum(
                    sample(
                        b["color"],
                        (i + (u + 0.5) / count) / n * size,
                        (j + (v + 0.5) / count) / n * size,
                    )
                    for u in range(count)
                    for v in range(count)
                )
                / count**2
            )
            b["height"], b["coverage"] = resize(height, n), resize(coverage, n)
        b["density"] = channel(b, "density")
        dx, dy = gradient(b["height"])
        b["u"], b["v"] = f(dy * 30), f(-dx * 30)
        for l in g["images"]:
            if l["kind"] != "paint":
                continue
            flow = first_flow(l["field"]) or (l.get("flow") if l["treatment"] == "filaments" else None)
            if flow:
                u, v = self.flow(flow)
                for spec in (l.get("symmetry"), g.get("symmetry")):
                    if spec:
                        u, v = spatial.vectors(u, v, spec)
                b["u"], b["v"] = resize(u, n), resize(v, n)
                break
        b["chemA"], b["chemB"] = (
            [resize(z, n) for z in self.chemistry]
            if self.chemistry
            else (torch.ones_like(b["height"]), torch.zeros_like(b["height"]))
        )
        b["lines"] = list(self.lines)
        return b

    def art(self, g, n, bundle):
        # Single-artwork helper for legacy mask expressions. Keep image
        # planning in one place, even when a mask requests nested artwork.
        from compiler import Compiler
        from dag import DAG
        from renderer import Renderer

        dag = DAG(Renderer(self.device))
        return dag.execute([Compiler(dag).art(g, n, bundle)])[0]

    def pixels(self, g):
        return (self.art(g, 192, False)["color"].clamp(0, 1) * 255).round().byte()


def combine(s, a, b):
    op, h, m = s["method"], s["settings"], s["amount"]
    n = len(a["color"])
    out = {k: f((a[k] + b[k]) * 0.5) for k in ("density", "coverage", "chemA", "chemB", "u", "v")}
    ca, cb = a["color"], b["color"]
    if op == "shade":
        w = h["geometryWeight"]
        geo = norm(channel(a, s["materialChannel"]) * w + a["density"] * (1 - w), 420)
        broad = paint.blur(cb, n * h["blurRadius"])
        material = cb * (0.4 + m * 0.5) + broad * (0.6 - m * 0.5)
        color = material * (h["ambient"] + h["diffuse"] * geo ** h["shadingExponent"])[
            ..., None
        ] + ca * 0.12 * (1 - m)
        height = 0.8 * a["height"] + 0.2 * b["height"]
        out["density"] = a["density"]
    elif op == "multiscale":
        r = n * h["blurRadius"]
        low = paint.blur(cb, r * h["backgroundRadiusRatio"])
        color = (
            low * (0.45 + m * 0.2) + cb * 0.25 + (ca - paint.blur(ca, r)) * (0.8 + m * 1.3) + ca * 0.12
        )
        height = b["height"] + (a["height"] - paint.blur(a["height"], r)) * m
    elif op == "relief":
        relief = channel(a, "distance" if s["variant"] % 2 else "density")
        sign = 1 if s["variant"] < 2 else -1
        height = f(b["height"] + sign * (relief - 0.5) * m * h["heightScale"])
        dx, dy = [z * h["slopeStrength"] for z in gradient(height)]
        angle = s["detail"] * 6.283
        light = (
            (dx * math.cos(angle) + dy * math.sin(angle) + h["lightElevation"])
            / (1 + dx * dx + dy * dy).sqrt()
        ).clamp(0, 1)[..., None]
        color = (cb * 0.88 + ca * 0.12) * (h["ambient"] + light * h["diffuse"]) + light ** h[
            "shininess"
        ] * h["specular"]
    else:
        graph = Graph(ca.device)
        graph.parents = dict(a=a, b=b)
        color, height = compatibility.legacy(s, a, b, out, channel, gradient, graph)
    lines = (a.get("lines", []) + b.get("lines", []) + out.get("lines", []))[:20000]
    return dict(out, color=f(color.clamp(0, 1)), height=f(height), lines=lines)
