"""Batched inference for validated gallery programs at the training review resolution."""

import json
import subprocess
from pathlib import Path

import torch

N = 192
LEAVES = {"constant", "waves", "gyroid", "cells"}
UNARY = {"field", "invert", "ridge", "threshold", "normalize", "linearRemap"}
BINARY = {"add", "mix", "multiply", "difference"}


def normalize(x):
    if x.shape[-1] > 192:
        from kernels import norm

        return torch.stack([norm(z) for z in x])
    x = x.float().double()
    lo = x.amin((1, 2), keepdim=True)
    span = x.amax((1, 2), keepdim=True) - lo
    return torch.where(span < 1e-8, 0.5, (x - lo) / span.clamp_min(1e-8))


def execute(op, nodes, args, device, N=192):
    # JS computes in doubles and stores each field in a Float32Array.
    def param(key, default=None):
        return torch.tensor([n.get(key, default) for n in nodes], device=device, dtype=torch.float64)[
            :, None, None
        ]

    if op == "constant":
        return param("value", 0.5).expand(-1, N, N)
    if op in LEAVES or op == "ink":
        x = torch.arange(N, device=device, dtype=torch.float64) / N
        y = x[:, None]
    if op == "cells":
        count = max(len(n["sites"]) for n in nodes)
        sites = torch.tensor(
            [n["sites"] + [[10, 10]] * (count - len(n["sites"])) for n in nodes],
            device=device,
            dtype=torch.float64,
        )
        # The schema permits thousands of sites. Bound the temporary
        # distance volume while retaining both nearest neighbors across tiles.
        width = max(2, 4_000_000 // (len(nodes) * N * N))
        nearest = None
        for tile in sites.split(width, dim=1):
            sx, sy = tile.unbind(-1)
            distances = torch.hypot(x - sx[..., None, None], y - sy[..., None, None])
            if nearest is not None:
                distances = torch.cat([nearest, distances], dim=1)
            nearest = distances.topk(2, dim=1, largest=False).values
        first, second = nearest.unbind(1)
        boundaries = torch.tensor([n["distanceMode"] == "boundaries" for n in nodes], device=device)
        return normalize(torch.where(boundaries[:, None, None], (second - first) * 8, first * 5))
    if op in ("gyroid", "waves"):
        angle, z, scale = param("angle"), param("phase"), param("frequency")
        c, s = angle.cos(), angle.sin()
        u, v = (x - 0.5) * c - (y - 0.5) * s, (x - 0.5) * s + (y - 0.5) * c
        a, b = u * scale, v * scale
        if op == "gyroid":
            return normalize(0.5 + 0.2 * (a.sin() * b.cos() + b.sin() * z.cos() + z.sin() * a.cos()))
        radius = torch.hypot(u - param("radialCenterX"), v - param("radialCenterY"))
        plane = a * param("planeFrequency") + z + b.sin() * param("modulation") * 3
        return normalize(
            0.5
            + param("planeAmplitude") * plane.sin()
            + param("radialAmplitude") * (radius * scale * param("radialFrequency")).cos()
        )

    a = args[0].double()
    if op == "field":
        return a
    if op == "invert":
        return 1 - a
    if op == "ridge":
        return 1 - (2 * a - 1).abs()
    if op == "threshold":
        return ((a - param("amount", 0.5)) * param("sharpness")).sigmoid()
    if op == "normalize":
        return normalize(a)
    if op == "linearRemap":
        lo, start = param("inputMin", 0), param("outputMin", 0)
        span = param("inputMax", 1) - lo
        if any(n.get("inputMax", 1) == n.get("inputMin", 0) for n in nodes):
            raise ValueError("zero linearRemap input range")
        return start + (a - lo) * (param("outputMax", 1) - start) / span
    if op in BINARY:
        b = args[1].double()
        if op == "add":
            return a + b
        if op == "multiply":
            return a * b
        if op == "difference":
            return normalize((a - b).abs())
        m = param("amount")
        return normalize(a * (1 - m) + b * m)

    raise NotImplementedError(op)


def _initialize_process():
    # Only spawned workers may change process-wide PyTorch settings.
    torch.set_num_threads(1)


class Renderer:
    def __init__(
        self, device="cpu", microbatch=16, *, cpu_workers=0, cpu_backend="auto", trace=None, resolution=N
    ):
        if cpu_backend not in ("auto", "thread", "process"):
            raise ValueError("cpu_backend must be 'auto', 'thread' or 'process'")
        if microbatch < 1:
            raise ValueError("positive microbatch required")
        if type(resolution) is not int or resolution < 192:
            raise ValueError("resolution must be an integer >= 192")
        self.resolution = resolution
        self.device, self.microbatch = device, microbatch
        self.trace = trace
        self.pool = None
        if cpu_workers and cpu_backend == "auto":
            from structures import native_workers_enabled

            cpu_backend = "thread" if native_workers_enabled() else "process"
        if cpu_workers and cpu_backend == "thread":
            from concurrent.futures import ThreadPoolExecutor

            self.pool = ThreadPoolExecutor(cpu_workers, thread_name_prefix="renderer")
        elif cpu_workers:
            import multiprocessing
            from concurrent.futures import ProcessPoolExecutor

            self.pool = ProcessPoolExecutor(
                cpu_workers,
                mp_context=multiprocessing.get_context("spawn"),
                initializer=_initialize_process,
            )
        self.worker = None

    def _start(self):
        self.worker = subprocess.Popen(
            ["node", Path(__file__).with_name("bridge.mjs")],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        if self.pool is not None:
            self.pool.shutdown()
            self.pool = None
        if self.worker is None:
            return
        self.worker.stdin.close()
        self.worker.wait()
        self.worker.stdout.close()
        self.worker = None

    def request(self, action, graphs=()):
        if self.worker is None:
            self._start()
        print(
            json.dumps(dict(action=action, graphs=graphs), allow_nan=False),
            file=self.worker.stdin,
            flush=True,
        )
        response = json.loads(self.worker.stdout.readline())
        if isinstance(response, dict) and "error" in response:
            raise ValueError(response["error"])
        return response

    def prepare(self, graphs):
        """Use the gallery's schema migrations and defaults, with no rasterization."""
        return self.request("prepare", graphs)

    def render(self, graphs, strict=True):
        """Render validated gallery programs. Both strict modes fail on unknown nodes."""
        return self.render_prepared(self.prepare(graphs)), ["torch"] * len(graphs)

    @torch.inference_mode()
    def render_prepared(self, graphs):
        """Render canonical plans without starting Node or reading reference pixels."""
        return self._pixels(self._compile(graphs, incremental=False).finish())

    def _compile(self, graphs, offset=0, *, incremental=True):
        from compiler import Compiler
        from dag import DAG, Execution

        # Limit the width of a tensor kernel, not the number of graphs that
        # can expose ready work. No artificial barrier between CPU producers.
        dag = DAG(self)
        roots = []
        for index, g in enumerate(graphs):
            dag.owner = offset + index
            roots.append(Compiler(dag).pixels(g, self.resolution))
        return Execution(dag, roots, incremental)

    def _pixels(self, images):
        if not images:
            return torch.empty((0, 3, self.resolution, self.resolution), dtype=torch.uint8, device=self.device)
        return torch.stack(images).permute(0, 3, 1, 2).contiguous()

    def render_batches(self, batches):
        """Render independent prepared batches in order on one device stream.

        During CPU waits, pull at most one more batch from the caller. Inputs
        must be ready without waiting for feedback from the previous result.
        """
        source = iter(batches)
        offset = 0

        def read():
            nonlocal offset
            # Run caller code outside the renderer's inference context.
            graphs = next(source, None)
            if graphs is None:
                return None
            with torch.inference_mode():
                execution = self._compile(graphs, offset)
            offset += len(graphs)
            return execution

        current = read()
        while current is not None:
            with torch.inference_mode():
                images = current.finish(pause_on_wait=True)
            following = read() if images is None else None
            with torch.inference_mode():
                if images is None:
                    images = current.finish(following)
                result = self._pixels(images)
            current = following
            del images
            yield result
            del result
            if current is None:
                current = read()
