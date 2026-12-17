"""Compatibility operations for saved artwork preceding the typed grammar."""

import math

import torch

import paint
import solvers
import structures
from kernels import f, fbm, grid, norm, random_values, resize, rng, sample
from raster import guided_marks


def mask(expr, a, b, graph, channel):
    op = expr["op"]
    n = len(a["color"])
    x, y = grid(n, a["color"].device)
    if op == "channel":
        return channel(a if expr.get("parent") == "a" else b, expr["channel"])
    if op == "radial":
        r = rng(expr["seed"])
        u, v = next(r), next(r)
        return f(0.5 + 0.5 * (torch.hypot(x / n - u, y / n - v) * expr.get("scale", 4) * 8).sin())
    if (
        op in ("field", "constant", "isocontour", "distanceTransform", "shapes")
        or op == "fbm"
        and expr.get("coordinateSpace") != "legacyMask"
    ):
        return graph.field(expr, n)
    if op in ("noise", "fbm", "waves", "cells"):
        u, v = x / n, y / n
        r = rng(expr["seed"])
        next(r)
        next(r)
        t = next(r) * 6.28
        scale = expr.get("scale", 1)
        if op == "waves":
            return f(0.5 + 0.5 * ((u * math.cos(t) + v * math.sin(t)) * scale * 3).sin())
        if op == "cells":
            return f(1 - ((u * scale + (v * 5).sin()).sin() * (v * scale).cos()).abs())
        scale = expr.get("frequency", scale)
        return f(fbm(u * scale + 2, v * scale + 2, expr["seed"], expr))
    p = mask(expr["a"], a, b, graph, channel)
    q = mask(expr["b"], a, b, graph, channel) if expr.get("b") else None
    m = expr.get("amount", 0.5)
    if op == "normalize":
        return norm(p, 420)
    if op == "add":
        return f(p + q)
    if op == "multiply":
        return f(p * q)
    if op == "mix":
        return norm(p * (1 - m) + q * m, 420)
    if op == "difference":
        return norm((p - q).abs(), 420)
    if op == "invert":
        return norm(1 - p, 420)
    if op == "ridge":
        return norm(1 - (p * 2 - 1).abs(), 420)
    if op == "threshold":
        return norm(((p - m) * expr["sharpness"]).sigmoid(), 420)
    if op == "warp":
        boundary = expr.get("boundary", "mirror")
        dy = sample(q, x + n * expr["maskOffsetX"], y + n * expr["maskOffsetY"], boundary)
        k = n * m * expr["maskDisplacementScale"]
        return norm(sample(p, x + (q - 0.5) * k, y + (dy - 0.5) * k, boundary), 420)
    raise NotImplementedError(op)


def guided(s, h, a, b, channel, gradient):
    ca, cb = a["color"], b["color"]
    n = len(ca)
    x, y, z = random_values(s["seed"], 3 * h["strokeCount"], ca.device).reshape(-1, 3).T
    x, y = x * n, y * n
    live = z <= sample(a["density"], x, y) * 0.8 + 0.2
    drivers = torch.stack([*gradient(channel(b, s["guideChannel"])), a["u"], a["v"]], -1)
    positions = []
    for _ in range(h["steps"]):
        positions.append(torch.where(live[:, None], torch.stack([x, y], -1), math.nan))
        gx, gy, u, v = sample(drivers, x, y).unbind(-1)
        dx, dy = (-gx, -gy) if s["variant"] % 2 else (-gy, gx)
        dx, dy = (
            dx * h["guideStrength"] + u * h["flowInfluence"],
            dy * h["guideStrength"] + v * h["flowInfluence"],
        )
        speed = torch.hypot(dx, dy)
        step = n / 420 * h["stepLength"] / torch.where(speed == 0, 1.0, speed)
        x, y = x + dx * step, y + dy * step
        live &= (x >= 0) & (y >= 0) & (x < n) & (y < n)
    points = f(torch.stack(positions, 1).reshape(-1, 2))
    x, y = points[points[:, 0].isfinite()].T
    colors = (sample(cb, x, y) * 1.25 + sample(ca, x, y) * 0.25 + 0.08).clamp(0, 1)
    return guided_marks(
        cb * h["backgroundContribution"] + ca * 0.12,
        x,
        y,
        colors,
        max(0.7, h["strokeRadius"]) * n / 420,
        h["strokeOpacity"],
    )


def legacy(s, a, b, out, channel, gradient, graph):
    op, h, m = s["method"], s["settings"], s["amount"]
    ca, cb = a["color"], b["color"]
    n = len(ca)
    x, y = grid(n, ca.device)
    height = (a["height"] + b["height"]) * 0.5
    if op in ("mask", "effects"):
        weights = norm(mask(s["mask"], a, b, graph, channel), 420)
    if op == "mask":
        idx = (weights * 255).long()
        hist = torch.bincount(idx.flatten(), minlength=256).double()
        spatial = f((hist.cumsum(0) - hist * 0.5) / (n * n))[idx]
        t = ((spatial - 0.5) * h["contrast"] + 0.5).clamp(0.03, 0.97)
        if s["variant"] == 1:
            t = (t + h["edgeInfluence"] * (channel(a, "edge") - channel(b, "edge"))).clamp(0, 1)
        if s["variant"] == 2:
            t = 0.5 + h["bandAmplitude"] * (spatial * h["bandFrequency"] * math.pi).sin()
        color = torch.lerp(cb, ca, t[..., None])
        height = torch.lerp(b["height"], a["height"], weights)
    elif op == "advect":
        for _ in range(h["steps"]):
            dx, dy = sample(a["u"], x, y), sample(a["v"], x, y)
            x, y = x - dx * n / 96 * h["stepSize"], y - dy * n / 96 * h["stepSize"]
        height = sample(b["height"], x, y)
        color = torch.lerp(sample(cb, x, y), ca, h["sourceContribution"])
    elif op == "coupled":
        cfg = dict(h, seed=s["seed"], feedVariation=0)
        u, v, z = solvers.reaction(
            cfg, ca.device, resize(a["density"], 96), resize(channel(b, s["guideChannel"]), 96)
        )
        out["chemA"], out["chemB"] = resize(u, n), resize(v, n)
        out["density"] = growth = resize(z, n)
        height = (b["height"] + growth) * 0.5
        t = (growth * 1.4).clamp(0, 1)[..., None]
        color = cb * (0.35 + t * 0.5) + ca * (1 - t) * 0.55 + t**4 * ca.new_tensor([0.12, 0.15, 0.18])
    elif op == "iridescent":
        height = a["height"]
        dx, dy = gradient(height)
        color = paint.film(h, cb, a["density"], dx * h["slopeStrength"], dy * h["slopeStrength"])
    elif op == "guided":
        color, out["density"] = guided(s, h, a, b, channel, gradient)
    elif op in ("effects", "chromaticDispersion"):
        color = f(paint.effect(h["effectSpec"], cb, s["seed"], None))
        if s["variant"] % 2:
            angle = channel(a, "orientation") * 6.283
            dx, dy = angle.cos() * n * h["samplingDistance"], angle.sin() * n * h["samplingDistance"]
            color = (color + sample(color, x + dx, y + dy) + sample(color, x - dx, y - dy)) / 3
        if op == "effects":
            t = (weights * h["maskGain"]).clamp(0, 1)[..., None]
            color = torch.lerp(cb, color + ca * h["guideContribution"], t)
        else:
            out.update(b)
            height = b["height"]
    elif op in ("grow", "fracture", "deposit", "recursive"):
        cfg = h["simulation"]
        guide = a["density"]
        vel = b["u"], b["v"]
        if cfg["op"] in ("physarum", "deposition"):
            z = getattr(solvers if cfg["op"] == "deposition" else structures, cfg["op"])
            if cfg["op"] == "deposition":
                pattern = z(cfg, resize(guide, 96), tuple(resize(v, 96) for v in vel))
            else:
                pattern = z(cfg, guide, vel, ca.device)
            pattern = resize(pattern, n)
        elif cfg["op"] == "flame":
            pattern = resize(structures.flame(cfg, guide, ca.device, 420), n)
        else:
            if cfg["op"] != "growth":
                at = structures.reader(guide)
            if cfg["op"] == "branches":
                u, v = map(structures.reader, vel)

                def velocity(x, y):
                    return u(x, y), v(x, y)

            rand = rng(cfg["seed"])
            if cfg["op"] == "growth":
                lines = structures.growth_lines(cfg, guide, vel, None)
            elif cfg["op"] == "fracture":
                lines = structures.fracture(cfg, rand, at)
            elif cfg["op"] == "branches":
                lines = structures.branches(cfg, rand, at, velocity)
            else:
                lines = structures.tiles(cfg, rand, at)
            lines = list(lines)
            out["lines"] = lines
            pattern = structures.raster(lines, n, ca.device, reference=420)
        out["density"] = pattern
        height = b["height"] - pattern * m if op == "fracture" else b["height"] * 0.45 + pattern * 0.55
        t = (pattern * (1 + m)).clamp(0, 1)[..., None]
        color = cb * ((ca - 1) * t * 3).exp() if op == "deposit" else torch.lerp(cb, ca, t)
        if op == "fracture" and s["variant"] % 2:
            color *= (0.7 + structures.regions(lines, n, ca.device, 420) * 0.5)[..., None]
    else:
        raise NotImplementedError(op)
    return color, height
