from functools import partial

import torch

import fused
from kernels import f, grid, norm, random_grid, rng, sample

batch_sample = partial(sample, batched=True)


def neighbors(a):
    return a.roll(1, -1) + a.roll(-1, -1) + a.roll(1, -2) + a.roll(-1, -2)


def reaction_start(s, device, seed, feed):
    n = 96
    x, y = grid(n, device)
    u, v = torch.ones_like(x), torch.zeros_like(x)
    if seed is not None:
        v = f(s["seedBase"] + seed.clamp(0, 1) * s["seedStrength"])
        u = f(1 - v * s["seedDepletion"])
    else:
        r = rng(s["seed"])
        # The random stream advances only inside the circle, in scanline order.
        spots = {}
        for _ in range(s["spotCount"]):
            cx, cy = next(r) * n, next(r) * n
            rad = s["spotRadiusMin"] + next(r) * s["spotRadiusRange"]
            for j in range(max(0, int(cy - rad)), min(n, int(cy + rad) + 1)):
                for i in range(max(0, int(cx - rad)), min(n, int(cx + rad) + 1)):
                    if (i - cx) ** 2 + (j - cy) ** 2 < rad**2:
                        spots[j, i] = (
                            s["chemicalAMin"] + next(r) * s["chemicalARange"],
                            s["chemicalBMin"] + next(r) * s["chemicalBRange"],
                        )
        if spots:
            indices = tuple(torch.tensor(list(spots), device=device).T)
            u[indices], v[indices] = torch.tensor(list(spots.values()), device=device).double().T
    rate = s["feedRate"] + s["feedVariation"] * (x / n * 6.283).sin()
    if feed is not None:
        rate += (feed - 0.5) * s["feedInfluence"]

    return u, v, rate


def reaction_steps(s, state, steps):
    if steps > 0 and fused.enabled(state[0]):
        a, b = fused.solve(
            fused.REACTION, state, [s[k] for k in ("diffusionA", "diffusionB", "killRate")], steps
        )[:2]
        return a, b, state[2]
    u, v, rate = state

    def lap(a):
        diagonal = a.roll(1, -1) + a.roll(-1, -1)
        return 0.2 * neighbors(a) + 0.05 * (diagonal.roll(1, -2) + diagonal.roll(-1, -2)) - a

    for _ in range(steps):
        uvv = u * v * v
        u = f((u + s["diffusionA"] * lap(u) - uvv + rate * (1 - u)).clamp(0, 1))
        v = f((v + s["diffusionB"] * lap(v) + uvv - (rate + s["killRate"]) * v).clamp(0, 1))
    return u, v, rate


def fluid_start(s, device):
    n = 96
    x, y = grid(n, device)
    r = rng(s["seed"])
    u, v = torch.zeros_like(x), torch.zeros_like(x)
    for _ in range(s["vortexCount"]):
        dx, dy = x - next(r) * n, y - next(r) * n
        spin = (1 if next(r) > 0.5 else -1) * (s["spinMin"] + next(r) * s["spinRange"])
        rad = n * (s["vortexRadiusMin"] + next(r) * s["vortexRadiusRange"])
        force = (-(dx * dx + dy * dy) / (rad * rad)).exp() * spin
        u, v = f(u - dy / rad * force), f(v + dx / rad * force)
    dye = f(
        0.5
        + s["dyeAmplitudeX"] * (x / n * s["dyeFrequencyX"]).sin()
        + s["dyeAmplitudeY"] * (y / n * s["dyeFrequencyY"]).cos()
    )
    return u, v, dye


def project(u, v, steps):
    if u.ndim == 3 and fused.enabled(u):
        return tuple(fused.solve(fused.PROJECT, (u, v), (), steps)[:2])
    x, y = grid(96, u.device)
    even = (x + y) % 2 == 0

    d = f(u.roll(-1, -1) - u + v.roll(-1, -2) - v)
    p = torch.zeros_like(d)
    for _ in range(steps):
        for mask in (even, ~even):
            p = torch.where(mask, f((neighbors(p) - d) * 0.25), p)
    return f(u - (p - p.roll(1, -1))), f(v - (p - p.roll(1, -2)))


def fluid_steps(s, state, steps):
    if steps > 0 and fused.enabled(state[0]):
        return tuple(fused.solve(fused.FLUID, state, [s["timeStep"], s["viscosity"]], steps)[:3])
    u, v, dye = state
    x, y = grid(96, u.device)
    dt, a = s["timeStep"], s["viscosity"]
    for _ in range(steps):
        du = un = f(batch_sample(u, x - dt * u, y - dt * batch_sample(v, x - 0.5, y + 0.5)))
        dv = vn = f(batch_sample(v, x - dt * batch_sample(u, x + 0.5, y - 0.5), y - dt * v))
        for _ in range(6):
            du, dv = (
                f((un + a * neighbors(du)) / (1 + 4 * a)),
                f((vn + a * neighbors(dv)) / (1 + 4 * a)),
            )
        u, v = project(du, dv, 35)
        dye = f(
            batch_sample(
                dye, x - dt * batch_sample(u, x + 0.5, y), y - dt * batch_sample(v, x, y + 0.5)
            )
        )
    return u, v, dye


def fluid_result(u, v, dye):
    curl = (v.roll(-1, 1) - v.roll(1, 1) - u.roll(-1, 0) + u.roll(1, 0)) * 0.5
    return dict(u=u, v=v, dye=norm(dye), speed=norm(torch.hypot(u, v)), vorticity=norm(curl))


def deposition_start(s, guide, velocity):
    x, y = grid(96, guide.device)
    r = rng(s["seed"])
    pool = 0
    for _ in range(s["dropCount"]):
        dx, dy = x / 96 - next(r), y / 96 - next(r)
        pool += (-(dx**2 + dy**2) / (s["dropSpreadMin"] + next(r) * s["dropSpreadRange"])).exp()
    # Three draws per drop precede the substrate values in the shared stream.
    substrate = f(random_grid(s["seed"] + 3 * s["dropCount"] * 0x6D2B79F5, 96, x.device))
    wet = f(pool.clamp(0, 1) * guide)
    pig = f(wet * (s["pigmentBase"] + substrate))
    absorb = s["baseAbsorption"] + substrate * s["substrateAbsorption"]
    x, y = x - velocity[0] * s["flowInfluence"], y - velocity[1] * s["flowInfluence"]
    return wet, pig, absorb, x, y, torch.zeros_like(wet)


def deposition_steps(s, state, steps):
    if steps > 0 and fused.enabled(state[0]):
        params = [
            s[k]
            for k in (
                "waterDiffusion",
                "pigmentDiffusion",
                "edgeDeposition",
                "minDeposition",
                "maxDeposition",
            )
        ]
        wet, pig, result = fused.solve(fused.DEPOSITION, state, params, steps)[:3]
        return wet, pig, *state[2:5], result
    wet, pig, absorb, x, y, result = state
    for _ in range(steps):
        fields = torch.stack([wet, pig], -1)
        avg = (
            batch_sample(fields, x - 1, y)
            + batch_sample(fields, x + 1, y)
            + batch_sample(fields, x, y - 1)
            + batch_sample(fields, x, y + 1)
        ) / 4
        deposit = (absorb + (wet - avg[..., 0]).abs() * s["edgeDeposition"]).clamp(
            s["minDeposition"], s["maxDeposition"]
        )
        water, mobile = batch_sample(fields, x, y).unbind(-1)
        wet = f(
            (
                (water * (1 - s["waterDiffusion"]) + avg[..., 0] * s["waterDiffusion"]) * (1 - absorb)
            ).relu()
        )
        mobile = mobile * (1 - s["pigmentDiffusion"]) + avg[..., 1] * s["pigmentDiffusion"]
        result = f(result + mobile * deposit)
        pig = f(mobile * (1 - deposit))
    return wet, pig, absorb, x, y, result


def evolve(specs, initial, controls, kernel):
    # Sorted lanes retire in groups at their own iteration counts. Only the
    # still-active prefix takes the next step. No device readback is needed.
    order = sorted(range(len(specs)), key=lambda i: -specs[i]["iterations"])
    state = tuple(torch.stack([initial[i][j] for i in order]) for j in range(len(initial[0])))
    params = {k: state[0].new_tensor([specs[i][k] for i in order])[:, None, None] for k in controls}
    finished = [None] * len(order)
    elapsed = 0
    while order:
        stop = specs[order[-1]]["iterations"]
        count = len(order)
        state = kernel(
            {k: v[:count] for k, v in params.items()}, tuple(v[:count] for v in state), stop - elapsed
        )
        while order and specs[order[-1]]["iterations"] == stop:
            idx = order.pop()
            finished[idx] = tuple(z[len(order)] for z in state)
        elapsed = stop
    return finished


def reactions(specs, args, device, key):
    initial = [reaction_start(s, device, *a) for s, a in zip(specs, args)]
    states = evolve(specs, initial, ("diffusionA", "diffusionB", "killRate"), reaction_steps)
    return [(u, v, norm(v)) for u, v, _ in states]


def fluids(specs, args, device, key):
    initial = [fluid_start(s, device) for s in specs]
    u, v = project(*(torch.stack(z) for z in zip(*[a[:2] for a in initial])), 80)
    states = evolve(
        specs, [(x, y, a[2]) for x, y, a in zip(u, v, initial)], ("timeStep", "viscosity"), fluid_steps
    )
    u, v = project(*(torch.stack(z) for z in zip(*[a[:2] for a in states])), 100)
    return [fluid_result(x, y, a[2]) for x, y, a in zip(u, v, states)]


def depositions(specs, args, device, key):
    initial = [deposition_start(s, a, v or (0, 0)) for s, (a, v) in zip(specs, args)]
    states = evolve(
        specs,
        initial,
        ("waterDiffusion", "pigmentDiffusion", "edgeDeposition", "minDeposition", "maxDeposition"),
        deposition_steps,
    )
    return [norm(row[-1] + row[1]) for row in states]


def reaction(s, device, seed, feed):
    return reactions([s], [(seed, feed)], device, ())[0]


def fluid(s, device):
    return fluids([s], [()], device, ())[0]


def deposition(s, guide, velocity):
    return depositions([s], [(guide, velocity)], guide.device, ())[0]
