import math

import torch

import fused
from kernels import f, fbm, grid, sample


def deform(u, v, warps, field, velocity):
    for w in warps:
        op = w["type"]
        a = min(1, w.get("amount", 0.5))
        if a <= 0:
            continue
        if w.get("reverse"):
            a = -a
        freq = 1 + 7 * w.get("frequency", 0.5)
        p = w.get("phase", 0) * math.tau
        angle = w.get("angle", 0) * math.tau
        c, s = math.cos(angle), math.sin(angle)
        cx, cy = w.get("cx", 0), w.get("cy", 0)
        x, y = c * (u - cx) + s * (v - cy), -s * (u - cx) + c * (v - cy)
        r = torch.hypot(x, y)
        if op == "twist":
            t = a * 8 * (-r * r * w["falloff"]).exp()
            x, y = t.cos() * x - t.sin() * y, t.sin() * x + t.cos() * y
        elif op == "bend":
            x = x + a * 2 * y * y
        elif op == "taper":
            x = x * (a * 2 * y).clamp(-2, 2).exp()
        elif op in ("pinch", "ripple"):
            k = (
                (a * 1.6 * (-r * r * w["falloff"]).exp()).exp()
                if op == "pinch"
                else 1 + a * 0.55 * (r * freq * 6 + p).sin()
            )
            x, y = x * k, y * k
        elif op == "wave":
            x, y = x + a * 0.17 * (y * freq * 6 + p).sin(), y + a * 0.17 * (x * freq * 6 - p).sin()
        elif op == "noise":
            seed = w.get("seed", 0)
            x, y = (
                x + a * 0.5 * (fbm(x * freq + 17, y * freq + 31, seed, w) - 0.5),
                y + a * 0.5 * (fbm(x * freq + 53, y * freq + 7, seed + 83, w) - 0.5),
            )
        elif op in ("displace", "curl"):
            z = field(w["driver"])

            def driver(i, j):
                return sample(z, (i + 0.5) * len(z), (j + 0.5) * len(z))

            if op == "displace":
                x, y = (
                    x + a * 0.45 * (driver(x, y) - 0.5),
                    y + a * 0.45 * (driver(x + w["offsetX"], y + w["offsetY"]) - 0.5),
                )
            elif fused.deformation_enabled(x):
                x, y = fused.integrate(x, y, z, z, w["integrationSteps"], a * w["integrationDistance"], True)
            else:
                for _ in range(w["integrationSteps"]):
                    dx = (driver(x + 0.008, y) - driver(x - 0.008, y)) / 0.016
                    dy = (driver(x, y + 0.008) - driver(x, y - 0.008)) / 0.016
                    k = a * w["integrationDistance"] / torch.hypot(dx, dy).clamp_min(1)
                    x, y = x + k * dy, y - k * dx
        elif op == "flow":
            vx, vy = velocity(w["flow"])
            dt = a * w["integrationDistance"] / w["integrationSteps"]

            def flow(i, j):
                i, j = (i + 0.5) * 96, (j + 0.5) * 96
                return sample(vx, i + 0.5, j) / 96, sample(vy, i, j + 0.5) / 96

            if fused.deformation_enabled(x):
                x, y = fused.integrate(x, y, vx, vy, w["integrationSteps"], dt, False)
            else:
                for _ in range(w["integrationSteps"]):
                    dx, dy = flow(x, y)
                    dx, dy = flow(x - dt * dx * 0.5, y - dt * dy * 0.5)
                    x, y = x - dt * dx, y - dt * dy
        else:
            raise NotImplementedError(op)
        u, v = (c * x - s * y + cx).clamp(-8, 8), (s * x + c * y + cy).clamp(-8, 8)
    return u, v


def wallpaper(x, y, group):
    order = {"p3m1": 3, "p6m": 6, "p4g": 4}[group]
    bx, by = torch.ones_like(x), torch.ones_like(y)

    def phase(z):
        # The gallery snaps seam coordinates, but computes the velocity
        # Jacobian from the underlying lattice map. Preserve its derivative
        # here so the mirror projection removes only the normal component.
        return torch.where((z - z.round()).abs() < 1e-6, z - z.detach(), z % 1)

    for flip in (False, True):
        a, b = (-x, y) if flip and order == 3 else (x, -y if flip else y)
        if flip and order == 4:
            a, b = a + 0.5, b + 0.5
        for k in range(order):
            c, t = math.cos(k * math.tau / order), math.sin(k * math.tau / order)
            u, v = c * a - t * b, t * a + c * b
            px, py = (
                (phase(u), phase(v))
                if order == 4
                else (phase(u - v / math.sqrt(3)), phase(v * 2 / math.sqrt(3)))
            )
            take = (px < bx - 1e-6) | (((px - bx).abs() < 1e-6) & (py < by - 1e-6))
            bx, by = torch.where(take, px, bx), torch.where(take, py, by)
    return bx - 0.5, by - 0.5


def hyperbolic(x, y, s):
    if s.get("view") == "halfPlane":
        h = (y + 0.52) * 3
        z = torch.complex(x * 3, h)
        z = (z - 1j) / (z + 1j)
        valid = h > 0
    elif s.get("view") == "strip":
        w = torch.polar((x * 4).clamp(-30, 30).exp(), math.pi * (y + 0.5))
        z = (w - 1j) / (w + 1j)
        valid = y.abs() < 0.5
    else:
        z = torch.complex(x / 0.49, y / 0.49)
        valid = True
    valid = valid & (z.abs() < 1 - 1e-9)
    a = math.pi / s.get("p", 5)
    cb = math.cos(math.pi / s.get("q", 4))
    if cb <= math.sin(a):
        return x * math.nan, y * math.nan
    d = cb / math.sqrt(cb * cb - math.sin(a) ** 2)
    rr = d * d - 1
    u, v = z.real, z.imag
    vertex = d * math.cos(a) - math.sqrt(max(0, d * d * math.cos(a) ** 2 - 1))
    if fused.transforms_enabled(u) and hasattr(fused.lib, "triangle_map"):
        p, q = fused.triangle_map(u, v, a, d, rr, vertex * math.cos(a), vertex * math.sin(a))
        return torch.where(valid, p, math.nan), torch.where(valid, q, math.nan)
    live = valid
    for _ in range(80):
        theta = torch.atan2(v, u) % (2 * a)
        angle = torch.minimum(theta, 2 * a - theta)
        angle = torch.where(angle < 1e-6, 0.0, torch.where((angle - a).abs() < 1e-6, a, angle))
        r = torch.hypot(u, v)
        u, v = torch.where(live, r * angle.cos(), u), torch.where(live, r * angle.sin(), v)
        dist = (u - d) ** 2 + v * v
        live = live & (dist < rr - 1e-7)
        # Avoid a device-to-host convergence check on every GPU iteration.
        if live.device.type == "cpu" and not live.any():
            break
        k = rr / torch.where(live, dist, 1.0)
        u, v = torch.where(live, d + (u - d) * k, u), torch.where(live, v * k, v)
    return tuple(
        torch.where(valid & ~live, t / (vertex * k) - 0.5, math.nan)
        for t, k in [(u, math.cos(a)), (v, math.sin(a))]
    )


STRUCTURED = {"kelvin", "mobius", "joukowski", "logPolar", "wallpaper", "hyperbolic"}


def sector_angle(y, x):
    # Match V8 quadrant reduction. A one-ulp shift on a sector boundary
    # can choose an entirely different source pixel.
    angle = torch.atan((y / x).abs())
    angle = torch.where(x < 0, math.pi - (angle - 1.2246467991473532e-16), angle)
    return torch.where(x == 0, torch.atan2(y, x), torch.copysign(angle, y))


def mapping(u, v, s):
    mode = s["mode"]
    angle = s.get("angle", 0)
    c, t = math.cos(angle), math.sin(angle)
    cx, cy, z = s.get("cx", 0), s.get("cy", 0), s.get("zoom", 1)
    x, y = (c * (u - cx) + t * (v - cy)) / z, (-t * (u - cx) + c * (v - cy)) / z
    if mode == "kelvin":
        k = s.get("radius", 0.3) ** 2 / (x * x + y * y)
        return cx + c * x * k - t * y * k, cy + t * x * k + c * y * k
    if mode == "wallpaper":
        k = s.get("frequency", 3)
        return wallpaper(x * k, y * k, s.get("group", "p6m"))
    if mode == "hyperbolic":
        return hyperbolic(x, y, s)
    if mode == "logPolar":
        k = (torch.hypot(x, y) / s.get("radius", 0.22)).log() / math.log(s.get("ratio", 2))
        return k, torch.atan2(y, x) / math.tau * s.get("sectors", 1) - s.get("spiral", 0) * k
    if mode == "mobius":
        p = s.get("direction", 0)
        a = s.get("strength", 0.35) * complex(math.cos(p), math.sin(p))
        w = torch.complex(x, y)
        w = (
            w / (1 + a * w)
            if s.get("variant") == "plane"
            else 0.5 * (2 * w - a) / (1 - 2 * a.conjugate() * w)
        )
        return w.real, w.imag
    if mode == "joukowski":
        a = s.get("radius", 0.2) ** 2
        w = torch.complex(x, y)
        if s.get("direction") == "forward":
            w = w + a / w
        else:
            root = (w * w - 4 * a).sqrt()
            w = torch.where((w + root).abs() >= (w - root).abs(), w + root, w - root) / 2
        return w.real, w.imag
    count = s.get("count", 4)
    if mode in ("mirrorX", "mirrorXY"):
        x = x.abs() * 2 - 0.5
    if mode in ("mirrorY", "mirrorXY"):
        y = y.abs() * 2 - 0.5
    if mode in ("rotate", "dihedral"):
        step = math.tau / count
        r = ((sector_angle(y, x) + step / 2) / step).floor() * step
        x, y = r.cos() * x + r.sin() * y, -r.sin() * x + r.cos() * y
        if mode == "dihedral":
            y = y.abs()
    if mode in ("tile", "brick", "glide"):
        row = (y + 0.5) * s.get("rows", count)
        col = (x + 0.5) * count + (0.5 * (row.floor() % 2) if mode == "brick" else 0)
        x, y = col % 1 - 0.5, row % 1 - 0.5
        if mode == "glide":
            y = torch.where(col.floor() % 2 == 1, -y, y)
    return x, y


def resample(a, s, mapper=None):
    n = len(a)
    if s.get("mode") == "sequence":
        for step in s["steps"]:
            a = resample(a, step)
        return a
    i, j = grid(n, a.device)
    u, v = (i + 0.5) / n - 0.5, (j + 0.5) / n - 0.5
    if mapper is None and s["mode"] not in STRUCTURED:
        x, y = mapping(u, v, s)
        if a.ndim == 3 and a.shape[-1] == 3 and s.get("variation") == "alternate":
            return alternate(a, s, u, v, x, y)
        if fused.transforms_enabled(a):
            return fused.mipmap(a, x, y, None, "clamp")
        return f(sample(a, (x + 0.5) * n - 0.5, (y + 0.5) * n - 0.5, "clamp"))
    fun = mapper or (lambda x, y: mapping(x, y, s))
    step = 0.25 / n
    x, y = fun(u, v)
    valid = x.isfinite() & y.isfinite()

    def span(p, q):
        return torch.hypot(p - x, q - y)

    footprint = torch.maximum(span(*fun(u + step, v)), span(*fun(u, v + step))) / step
    levels = int(math.log2(n))
    lod = footprint.log2().nan_to_num(nan=levels).clamp(0, levels)
    mode = s.get("mode")
    boundary = s.get("boundary", "repeat" if mode == "logPolar" or mapper else "mirror")
    if mapper and fused.deformation_enabled(a) and boundary in ("repeat", "mirror", "clamp", "transparent"):
        return fused.mipmap(a, x, y, lod, boundary)
    if mapper is None and fused.transforms_enabled(a) and boundary in ("repeat", "mirror", "clamp", "transparent"):
        return fused.mipmap(a, x, y, lod, boundary, zero_invalid=mode == "hyperbolic")
    out = torch.zeros_like(a)
    for k in range(levels + 1):
        m = len(a)
        # Preserve the sign of zero for downstream atan2 in Gabor fields.
        at = sample(a, (x + 0.5) * m - 0.5, (y + 0.5) * m - 0.5, boundary)
        level = lod[..., None] if a.ndim == 3 else lod
        low_sample = torch.where(level.floor() == k, at, out)
        if k:
            t = level - (k - 1)
            out = torch.where(level.floor() == k - 1, out * (1 - t) + at * t, low_sample)
        else:
            out = low_sample
        if m > 1:
            if m % 2 == 0:
                # JS rounds on every addition to its Float32Array.
                low = 0
                for j in (0, 1):
                    for i in (0, 1):
                        low = f(low + a[j::2, i::2] * 0.25)
                a = low
            else:
                size = m // 2
                q = torch.arange(m, device=a.device, dtype=a.dtype)
                p = q[:size, None] * m / size
                w = (torch.minimum(p + m / size, q + 1) - torch.maximum(p, q)).relu() * size / m
                low = 0
                base = p[:, 0].floor().long()
                for j in range(3):
                    for i in range(3):
                        iy, ix = (base + j).clamp_max(m - 1), (base + i).clamp_max(m - 1)
                        weight = w.gather(1, iy[:, None]) * w.gather(1, ix[:, None]).T
                        low = f(
                            low + a[iy[:, None], ix] * (weight[..., None] if a.ndim == 3 else weight)
                        )
                a = low
    return f(
        torch.where(
            valid[..., None] if out.ndim == 3 else valid,
            out,
            0.0 if mode == "hyperbolic" or boundary == "transparent" else a[0, 0],
        )
    )


def vectors(u, v, s, mapper=None):
    """Pull velocity back by the inverse Jacobian of the spatial map."""
    if s.get("mode") == "sequence":
        for step in s["steps"]:
            u, v = vectors(u, v, step)
        return u, v
    n = len(u)
    x, y = grid(n, u.device)
    x, y = (x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5
    z = resample(torch.stack([u, v], -1), s, mapper)
    if mapper:
        p, q = mapper(x, y)
        h = 1e-5
        px, qx = mapper(x + h, y)
        py, qy = mapper(x, y + h)
        a, b, c, d = (px - p) / h, (py - p) / h, (qx - q) / h, (qy - q) / h
    else:
        # The maps act pointwise, so the derivative of the sum gives the
        # diagonal of each of the four Jacobian blocks without a dense matrix.
        with torch.inference_mode(False), torch.enable_grad():
            x, y = x.clone().requires_grad_(), y.clone().requires_grad_()
            p, q = mapping(x, y, s)
            a, b = torch.autograd.grad(p.sum(), (x, y), retain_graph=True)
            c, d = torch.autograd.grad(q.sum(), (x, y))
            p, q = p.detach(), q.detach()
    boundary = s.get("boundary", "repeat" if mapper or s.get("mode") == "logPolar" else "mirror")
    vx, vy = z.unbind(-1)
    if boundary == "mirror" and (mapper or s["mode"] in STRUCTURED):

        def sign(t):
            k = t + 0.5
            return torch.where((k - k.round()).abs() < 2e-6, 0.0, torch.where(k % 2 < 1, 1.0, -1.0))

        vx, vy = vx * sign(p), vy * sign(q)
    if s.get("mode") == "hyperbolic":
        vx, vy = project_seam(p, q, vx, vy, s)
    if mapper is None and fused.transforms_enabled(u):
        return fused.inverse_velocity(a, b, c, d, vx, vy, p, q, boundary == "transparent")
    det = a * d - b * c
    valid = det.isfinite() & (det.abs() >= 1e-10)
    if boundary == "transparent":
        valid &= (p.abs() <= 0.5) & (q.abs() <= 0.5)
    return tuple(
        f(torch.where(valid, t.clamp(-1e4, 1e4), 0.0))
        for t in ((d / det) * vx - (b / det) * vy, (a / det) * vy - (c / det) * vx)
    )


def project_seam(p, q, vx, vy, s):
    """Project velocity onto a hyperbolic mirror, in triangle coordinates."""
    a = math.pi / s.get("p", 5)
    cb = math.cos(math.pi / s.get("q", 4))
    d = cb / math.sqrt(cb * cb - math.sin(a) ** 2)
    vertex = d * math.cos(a) - math.sqrt(max(0, d * d * math.cos(a) ** 2 - 1))
    w, h = vertex * math.cos(a), vertex * math.sin(a)
    x, y = (p + 0.5) * w, (q + 0.5) * h
    u, v = vx * w, vy * h
    radius = torch.hypot(x - d, y)
    seams = torch.zeros_like(x)
    for distance, nx, ny in [
        (y, 0, 1),
        (-x * math.sin(a) + y * math.cos(a), -math.sin(a), math.cos(a)),
        (radius - math.sqrt(d * d - 1), (x - d) / radius, y / radius),
    ]:
        mask = distance.abs() < 2e-5
        seams += mask
        dot = u * nx + v * ny
        u, v = torch.where(mask, u - dot * nx, u), torch.where(mask, v - dot * ny, v)
    return torch.where(seams > 1, 0.0, u / w), torch.where(seams > 1, 0.0, v / h)


def alternate(a, s, u, v, x, y):
    n = len(a)
    t = s.get("angle", 0)
    p, q = math.cos(t) * u + math.sin(t) * v, -math.sin(t) * u + math.cos(t) * v
    mode = s["mode"]
    cell = torch.zeros_like(p)
    if mode in ("mirrorX", "mirrorXY"):
        cell += p < 0
    if mode in ("mirrorY", "mirrorXY"):
        cell += q < 0
    if mode in ("rotate", "dihedral"):
        step = math.tau / s.get("count", 4)
        k = ((sector_angle(q, p) + step / 2) / step).floor()
        cell = k if mode == "rotate" else 2 * k + (-p * (k * step).sin() + q * (k * step).cos() < 0)
    if mode in ("tile", "brick", "glide"):
        row = ((q + 0.5) * s.get("rows", s.get("count", 4))).floor()
        cell = (
            row + ((p + 0.5) * s.get("count", 4) + (0.5 * (row % 2) if mode == "brick" else 0)).floor()
        )
    colors = s.get("colors")
    other = a
    if colors:
        palette = a.new_tensor([[int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)] for c in colors])
        r, g, b = a.unbind(-1)
        pos = ((0.2126 * r + 0.7152 * g + 0.0722 * b) * 4).clamp(0, 3.999)
        # Converting NaN to an integer index would invalidate the entire CUDA context.
        if len(colors) < 5 or not torch.isfinite(pos).all().item():
            raise ValueError("Invalid alternate palette or nonfinite luminance")
        i = pos.long().clamp_max(3)
        other = f(torch.lerp(palette[i], palette[i + 1], (pos - i)[..., None]))

    def read(z):
        return sample(z, (x + 0.5) * n - 0.5, (y + 0.5) * n - 0.5, "clamp")

    col = ((read(other) - 0.5) * s.get("contrast", 1) + 0.5).clamp(0, 1)
    if s.get("material") == "invert":
        col = 1 - col
    elif s.get("material") == "ink":
        col = (col * 5).floor() / 4
    elif s.get("material") == "glow":
        col = col.sqrt()
    return f(torch.where((cell % 2 == 1)[..., None], col, read(a)))
