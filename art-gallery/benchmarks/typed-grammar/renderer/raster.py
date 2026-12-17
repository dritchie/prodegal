"""Sparse splats. Preserve gallery paint order even when multiple marks hit a pixel."""

import math

import torch

import fused


def splats(x, y, radius, n, extent):
    """Return stroke IDs, destination pixels and distances within the footprint."""
    offset = torch.arange(-extent, extent + 1, device=x.device)
    ix = x.floor().long()[:, None, None] + offset[None, None, :]
    iy = y.floor().long()[:, None, None] + offset[None, :, None]
    dist = torch.hypot(ix - x[:, None, None], iy - y[:, None, None])
    valid = (dist < radius[:, None, None]) & (ix >= 0) & (iy >= 0) & (ix < n) & (iy < n)
    stroke, j, i = valid.nonzero(as_tuple=True)
    return stroke, iy[stroke, j, 0] * n + ix[stroke, 0, i], dist[stroke, j, i]


def paint_marks(x, y, z, radius, n, opacity, maximum):
    value = x.new_zeros(n * n)
    coverage = torch.zeros_like(value)
    if opacity <= 0:
        return value.view(n, n), coverage.view(n, n)
    extent = math.ceil(maximum)
    limit = min(16384, max(1, 1000000 // (2 * extent + 1) ** 2))
    for start in range(0, len(x), limit):
        block = slice(start, start + limit)
        ids, pixels, dist = splats(x[block], y[block], radius[block], n, extent)
        ids += start
        alpha = (1 - dist / radius[ids]) * opacity
        if not len(ids):
            continue
        # Sort by pixel without permuting overlapping paint within a pixel.
        order = pixels.argsort(stable=True)
        pixels = pixels[order]
        ids, alpha = ids[order], alpha[order]
        if fused.enabled(z):
            fused.composite(pixels, ids, alpha, z, value, coverage)
            continue
        dest, counts = torch.unique_consecutive(pixels, return_counts=True)
        ends = counts.cumsum(0)
        value[dest] = z[ids[ends - 1]]
        index = ends - counts
        # Keep one active cursor per pixel. Float32 store boundaries affect
        # later comparisons with random acceptance thresholds.
        while len(dest):
            coverage[dest] = (coverage[dest] + alpha[index]).clamp_max(1).float().double()
            index += 1
            active = (index < ends) & (coverage[dest] < 1)
            index, ends, dest = index[active], ends[active], dest[active]
    return value.view(n, n), coverage.view(n, n)


def geometry(lines, n, device, channel, reference):
    weight = torch.zeros(n * n, device=device, dtype=torch.float64)
    out = torch.zeros_like(weight)
    scale = n / reference
    for start in range(0, len(lines), 2048):
        chunk = lines[start : start + 2048]
        rows = [(*a, *b, age, region, width) for a, b, age, region, width in chunk]
        ax, ay, bx, by, age, region, width = torch.tensor(rows, device=device, dtype=weight.dtype).T
        dx, dy = bx - ax, by - ay
        steps = (torch.hypot(dx, dy) * reference * 1.5).ceil().long().clamp_min(1)
        ids = torch.arange(len(chunk), device=device).repeat_interleave(steps + 1)
        k = torch.arange(len(ids), device=device) - (steps + 1).cumsum(0)[ids] + steps[ids] + 1
        x = (ax[ids] + dx[ids] * k / steps[ids]) * n
        y = (ay[ids] + dy[ids] * k / steps[ids]) * n
        radius = ((width * reference).clamp_min(1) + 0.5) * scale
        extent = math.ceil((max(1, max(t[-1] for t in rows) * reference) + 0.5) * scale)
        if channel == "age":
            z = age
        elif channel == "region":
            z = (region * 0.61803398875) % 1
        elif channel == "thickness":
            z = (width * 100).clamp(0, 1)
        elif channel == "orientation":
            z = torch.atan2(dy, dx) / math.tau + 0.5
        else:
            z = torch.ones_like(width)
        limit = max(1, 1000000 // (2 * extent + 1) ** 2)
        for j in range(0, len(ids), limit):
            use = ids[j : j + limit]
            point, pixels, dist = splats(x[j : j + limit], y[j : j + limit], radius[use], n, extent)
            values = ((radius[use[point]] - dist) / scale).clamp(0, 1)
            # An earlier segment wins an exact tie. A later value that exceeds
            # the previous rounded weight also wins if it rounds to that weight.
            peak = weight.clone()
            peak.scatter_reduce_(0, pixels, values.float().double(), "amax")
            winners = (values.float().double() == peak[pixels]) & (values > weight[pixels])
            candidates = torch.arange(len(point), device=device)
            first = torch.full_like(weight, len(point), dtype=torch.long)
            first.scatter_reduce_(0, pixels[winners], candidates[winners], "amin")
            later = winners & (values > peak[pixels])
            first.scatter_reduce_(0, pixels[later], candidates[later], "amax")
            good = first < len(point)
            which = first[good]
            out[good] = (z[use[point[which]]] * values[which]).float().double()
            weight = peak
    return out.view(n, n)


def guided_marks(background, x, y, colors, radius, opacity):
    """Apply source-over RGB and max density without copying the canvas to host."""
    n = len(background)
    result = background.float().double().reshape(-1, 3)
    density = x.new_zeros(n * n)
    extent = math.ceil(radius)
    limit = max(1, 1000000 // (2 * extent + 1) ** 2)
    for start in range(0, len(x), limit):
        block = slice(start, start + limit)
        ids, pixels, dist = splats(x[block], y[block], torch.full_like(x[block], radius), n, extent)
        if not len(ids):
            continue
        weight = (1 - dist / radius) * opacity
        density.scatter_reduce_(0, pixels, weight, "amax")
        order = pixels.argsort(stable=True)
        dest, counts = torch.unique_consecutive(pixels[order], return_counts=True)
        ends = counts.cumsum(0)
        index = ends - counts
        while len(dest):
            hits = order[index]
            w = weight[hits, None]
            result[dest] = (result[dest] * (1 - w) + colors[ids[hits] + start] * w).float().double()
            index += 1
            active = index < ends
            index, ends, dest = index[active], ends[active], dest[active]
    return result.view(n, n, 3), density.view(n, n).float().double()
