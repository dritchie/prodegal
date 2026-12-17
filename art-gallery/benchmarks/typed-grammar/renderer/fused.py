"""Optional CUDA kernels. All allocations and stream selection belong to torch."""

import ctypes as ct
import os
from pathlib import Path

import torch

_path = Path(__file__).with_name("_fused.so")
lib = (
    ct.CDLL(str(_path))
    if _path.exists() and not os.getenv("PRODEGAL_DISABLE_FUSED")
    else None
)
if lib:
    ptr = ct.c_void_p
    if hasattr(lib, "noise_field"):
        prefix = [ptr, ct.POINTER(ptr), ct.c_int]
        lib.noise_field.argtypes = [
            *prefix,
            ct.c_uint,
            ct.c_int,
            ct.c_int,
            ct.c_double,
            ct.c_double,
        ]
        lib.noise_sources.argtypes = [*prefix, *([ct.c_int] * 4)]
        lib.noise_gabor.argtypes = [*prefix, ct.c_uint, *([ct.c_double] * 6)]
    if hasattr(lib, "advect_field"):
        lib.advect_field.argtypes = [
            ptr,
            ct.POINTER(ptr),
            ct.c_int,
            ct.c_int,
            ct.c_double,
        ]
        lib.field_gradient.argtypes = [ptr, ct.POINTER(ptr), ct.c_int]
        lib.bundle_resize.argtypes = [ptr, ct.POINTER(ptr), ct.c_int, ct.c_int]
    if hasattr(lib, "triangle_map"):
        lib.triangle_map.argtypes = [
            ptr,
            ct.POINTER(ptr),
            ct.c_int,
            *([ct.c_double] * 5),
        ]
    if hasattr(lib, "inverse_velocity"):
        lib.inverse_velocity.argtypes = [ptr, ct.POINTER(ptr), ct.c_int, ct.c_int]
    if hasattr(lib, "mipmap"):
        lib.mipmap.argtypes = [ptr, ct.POINTER(ptr), ct.c_int, ct.c_int, ct.c_int]
        lib.warp_steps.argtypes = [
            ptr,
            ct.POINTER(ptr),
            ct.c_int,
            ct.c_int,
            ct.c_int,
            ct.c_double,
            ct.c_int,
        ]
    lib.paint_sorted.argtypes = [ptr, ct.c_int, *([ptr] * 6)]
    lib.solve.argtypes = [ptr, ct.c_int, ct.c_int, ct.c_int, ct.POINTER(ptr)]
    lib.strokes.argtypes = [
        ptr,
        ct.POINTER(ptr),
        *([ct.c_int] * 5),
        ct.c_double,
        ct.c_double,
    ]


# Order matches the native solve() entry point.
PROJECT, REACTION, DEPOSITION, FLUID = range(4)


def enabled(a):
    return lib is not None and a.is_cuda and not a.requires_grad


def launch(fn, tensors, args, buffers_first=False):
    device = tensors[0].device
    if any(t.device != device or t.dtype != torch.float64 for t in tensors):
        raise ValueError("fused renderer requires double tensors on one CUDA device")
    with torch.cuda.device(device):
        stream = torch.cuda.current_stream().cuda_stream
        buffers = [t.contiguous() for t in tensors]
        addresses = (ptr * len(buffers))(*(t.data_ptr() for t in buffers))
        status = (
            fn(stream, addresses, *args)
            if buffers_first
            else fn(stream, *args, addresses)
        )
        if status:
            raise RuntimeError(f"CUDA renderer launch failed with error {status}")


def solve(op, state, params, steps):
    if (
        not 0 <= op < 4
        or (len(state), len(params)) != ((2, 0), (3, 3), (6, 5), (3, 2))[op]
    ):
        raise ValueError("invalid solver arguments")
    batch = len(state[0])
    shape = (batch, 96, 96)
    if (
        batch == 0
        or any(t.shape != shape for t in state)
        or any(t.numel() != batch for t in params)
    ):
        raise ValueError("unexpected solver layout")
    count = (4, 4, 6, 10)[op]
    scratch = [
        torch.empty(shape, device=state[0].device, dtype=torch.float64)
        for _ in range(count)
    ]
    launch(lib.solve, [*state, *params, *scratch], (op, batch, steps))
    return scratch


def paths(x, y, a, velocity, n, steps, speed, influence):
    u, v = velocity
    if (
        x.ndim != 1
        or not len(x)
        or not len(a)
        or not len(u)
        or a.shape != (len(a), len(a))
        or u.shape != (len(u), len(u))
        or u.shape != v.shape
        or x.shape != y.shape
    ):
        raise ValueError("unexpected filament layout")
    result = a.new_empty((len(x), steps, 6))
    launch(
        lib.strokes,
        [x, y, a, u, v, result],
        (len(x), steps, n, len(a), len(u), speed, influence),
        True,
    )
    return result


def composite(pixels, ids, alpha, z, value, coverage):
    if not (
        pixels.shape == ids.shape == alpha.shape
        and value.shape == coverage.shape
        and value.is_contiguous()
        and coverage.is_contiguous()
    ):
        raise ValueError("invalid compositing buffers")
    tensors = (pixels, ids, alpha, z, value, coverage)
    if any(
        t.device != z.device or t.dtype != (torch.long if i < 2 else torch.float64)
        for i, t in enumerate(tensors)
    ):
        raise ValueError("invalid mark tensors")
    with torch.cuda.device(z.device):
        buffers = [t.contiguous() for t in tensors]
        status = lib.paint_sorted(
            torch.cuda.current_stream().cuda_stream,
            len(ids),
            *(t.data_ptr() for t in buffers),
        )
        if status:
            raise RuntimeError(f"CUDA mark launch failed with error {status}")


def deformation_enabled(a):
    return (
        enabled(a)
        and hasattr(lib, "mipmap")
        and not os.getenv("PRODEGAL_DISABLE_DEFORM")
        and a.dtype == torch.float64
    )


def transforms_enabled(a):
    return (
        enabled(a)
        and a.dtype == torch.float64
        and hasattr(lib, "inverse_velocity")
        and not os.getenv("PRODEGAL_DISABLE_TRANSFORMS")
    )


def inverse_velocity(a, b, c, d, vx, vy, x, y, transparent):
    tensors = [a, b, c, d, vx, vy, x, y]
    if any(t.shape != vx.shape for t in tensors):
        raise ValueError("invalid velocity buffers")
    u, v = vx.new_empty(vx.shape), vy.new_empty(vy.shape)
    launch(lib.inverse_velocity, [*tensors, u, v], (vx.numel(), int(transparent)), True)
    return u, v


def mipmap(a, x, y, lod, boundary, *, zero_invalid=False):
    n = len(a)
    direct = lod is None
    if direct:
        lod = x  # unused buffer slot in the single-level kernel
    if (
        a.ndim not in (2, 3)
        or a.shape[:2] != (n, n)
        or n < 1
        or a.numel() >= 2**31 - 256
        or any(t.shape != (n, n) for t in (x, y, lod))
    ):
        raise ValueError("invalid mipmap shape")
    channels = a.numel() // (n * n)
    mode = ("repeat", "mirror", "clamp", "transparent").index(boundary)
    out = a.new_empty(a.shape)
    levels = []
    m = n
    if direct:
        mode = -1
    elif zero_invalid:
        mode |= 4
    while not direct and m > 1:
        m //= 2
        levels.append(a.new_empty((m, m, channels)))
    launch(lib.mipmap, [a, x, y, lod, out, *levels], (n, channels, mode), True)
    return out


def integrate(x, y, a, b, steps, dt, curl):
    n = len(a)
    if (
        not x.numel()
        or x.shape != y.shape
        or a.shape != (n, n)
        or b.shape != a.shape
        or not n
        or (not curl and n != 96)
    ):
        raise ValueError("invalid warp buffers")
    u, v = x.new_empty(x.shape), y.new_empty(y.shape)
    launch(
        lib.warp_steps, [x, y, a, b, u, v], (x.numel(), n, steps, dt, int(curl)), True
    )
    return u, v


def triangle_map(x, y, a, d, rr, w, h):
    if x.shape != y.shape or not x.numel():
        raise ValueError("invalid triangle coordinates")
    u, v = x.new_empty(x.shape), y.new_empty(y.shape)
    launch(lib.triangle_map, [x, y, u, v], (x.numel(), a, d, rr, w, h), True)
    return u, v


def fields_enabled(a, *, advect=False):
    flag = "PRODEGAL_DISABLE_ADVECT" if advect else "PRODEGAL_DISABLE_BUNDLE"
    return (
        enabled(a)
        and hasattr(lib, "advect_field")
        and not os.getenv(flag)
        and a.dtype == torch.float64
        and a.ndim == 2
        and 0 < len(a) <= 16384
        and a.shape[1] == len(a)
    )


def advect_field(a, u, v, steps, dt):
    if not fields_enabled(a, advect=True) or u.shape != (96, 96) or v.shape != u.shape:
        raise ValueError("expected 96x96 velocity")
    out = a.new_empty(a.shape)
    launch(lib.advect_field, [a, u, v, out], (len(a), steps, dt), True)
    return out


def field_gradient(a):
    if not fields_enabled(a):
        raise ValueError("expected a square CUDA field")
    dx, dy = a.new_empty(a.shape), a.new_empty(a.shape)
    launch(lib.field_gradient, [a, dx, dy], (len(a),), True)
    return dx, dy


def bundle_resize(color, height, coverage, n):
    size = len(height)
    if (
        not fields_enabled(height)
        or color.shape != (size, size, 3)
        or coverage.shape != height.shape
        or not 0 < n <= 16384
    ):
        raise ValueError("invalid bundle buffers")
    out = (
        color.new_empty((n, n, 3)),
        height.new_empty((n, n)),
        coverage.new_empty((n, n)),
    )
    launch(lib.bundle_resize, [color, height, coverage, *out], (size, n), True)
    return out


def noise_enabled(device, *, gabor=False):
    flag = "PRODEGAL_DISABLE_GABOR" if gabor else "PRODEGAL_DISABLE_NOISE"
    return (
        hasattr(lib, "noise_field")
        and torch.device(device).type == "cuda"
        and not os.getenv(flag)
    )


def _octaves(count):
    return max(1, min(12, round(count)))


def noise_field(x, y, seed, s):
    if not 0 < x.numel() < 2**31 - 256 or y.shape != x.shape:
        raise ValueError("invalid noise coordinates")
    result = x.new_empty(x.shape)
    args = (
        x.numel(),
        seed & 0xFFFFFFFF,
        _octaves(s.get("octaves", 5)),
        int(s.get("basis") == "perlin"),
        s.get("lacunarity", 2.03),
        s.get("persistence", 0.5),
    )
    launch(lib.noise_field, [x, y, result], args, True)
    return result


def noise_sources(controls, device, key, ridged):
    n, basis, octaves = key
    if n <= 0 or not 0 < len(controls) * n * n < 2**31 - 256:
        raise ValueError("invalid noise grid")
    params = torch.tensor(controls, device=device, dtype=torch.float64)
    if params.shape != (len(controls), 6):
        raise ValueError("invalid noise parameters")
    result = params.new_empty((len(controls), n, n))
    args = (result.numel(), n, _octaves(octaves), int(basis == "perlin"), int(ridged))
    launch(lib.noise_sources, [params, result], args, True)
    return result


def gabor(s, guide, vel, x, y):
    u, v = vel
    if (
        not 0 < x.numel() < 2**31 - 256
        or y.shape != x.shape
        or any(a.shape != (96, 96) for a in (guide, u, v))
    ):
        raise ValueError("invalid Gabor inputs")
    result = x.new_empty(x.shape)
    args = (
        x.numel(),
        s["seed"] & 0xFFFFFFFF,
        s["cellFrequency"],
        s["orientation"],
        s["flowInfluence"],
        s["guideInfluence"],
        s["envelopeFalloff"],
        s["carrierFrequency"],
    )
    launch(lib.noise_gabor, [x, y, guide, u, v, result], args, True)
    return result
