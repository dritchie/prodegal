"""Lower canonical gallery expressions into one DAG per render request."""

import json
from functools import partial

import torch

import batch_ops as ops
import paint
import solvers
import spatial
import structures
from graph import Graph, channel, combine, first_flow, stage_channel, stage_velocity
from kernels import f, grid, norm, resize, source
from renderer import BINARY, LEAVES, UNARY


def signature(s):
    return json.dumps(s, sort_keys=True)


class Inputs(Graph):
    """Adapt individual irregular kernels to already-computed DAG inputs."""

    def __init__(self, device, edges, values):
        super().__init__(device)
        self.ready = dict(zip(edges, values, strict=True))

    def field(self, s, n=192):
        if isinstance(s, (float, int)):
            return super().field(s, n)
        return self.ready[id(s), n]

    def flow(self, s):
        return self.ready[id(s), 0]


class Dependencies:
    def __init__(self, plan):
        self.plan = plan
        self.edges = {}

    def field(self, s, n):
        if isinstance(s, dict):
            self.edges[id(s), n] = self.plan.field(s, n)

    def flow(self, s):
        self.edges[id(s), 0] = self.plan.flow(s)

    def sampler(self, s):
        if s["op"] in ("add", "vectorAdd"):
            self.sampler(s["a"])
            self.sampler(s["b"])
        elif s["op"] == "directionField":
            self.field(s["field"], 192)
        else:
            self.flow(s)

    def warps(self, s, n):
        for w in s.get("warps", []):
            if w.get("amount", 0.5) <= 0:
                continue
            if w["type"] in ("displace", "curl"):
                self.field(w["driver"], n)
            elif w["type"] == "flow":
                self.flow(w["flow"])

    def call(self, op, fn, *args):
        edges = tuple(self.edges)
        device = self.plan.device

        def run(*values):
            inputs = Inputs(device, edges, values[len(args) :])
            return fn(inputs, *values[: len(args)])

        return self.plan.add(op, run, *args, *self.edges.values())


class Compiler:
    def __init__(self, dag):
        self.dag = dag
        self.add = dag.add
        self.device = dag.device
        self.fields = {}
        self.velocities = {}
        self.fluids = {}
        self.binding = None
        self.parents = {}
        self.chemistry = None
        self.lines = []

    def pixels(self, g, resolution=192):
        return self.add("rgb", None, self.art(g, resolution, False), kernel=ops.rgb)

    def field(self, s, n):
        if isinstance(s, (int, float)):
            return self.add(
                "literal", lambda: torch.full((n, n), float(s), device=self.device, dtype=torch.float64)
            )
        if s["op"] == "channel":
            parent = s.get("parent")
            bound_parent = parent in self.parents
            bundle = self.parents.get(parent, self.binding)

            def read(b):
                k = s["channel"]
                return channel(b, k) if bound_parent else stage_channel(b, k)

            return self.add("channel", read, bundle)
        key = (signature(s), n)
        if key not in self.fields:
            self.fields[key] = self.scalar(s, n)
        return self.fields[key]

    def fluid(self, s):
        key = signature({k: v for k, v in s.items() if k != "output"})
        if key not in self.fluids:
            self.fluids[key] = self.add("fluid", None, kernel=solvers.fluids, spec=s)
        return self.fluids[key]

    def flow(self, s):
        key = signature(s)
        if key not in self.velocities:
            self.velocities[key] = self.vector(s)
        return self.velocities[key]

    def vector(self, s):
        op = s["op"]
        if op == "fluid":
            return self.add("velocity:fluid", lambda b: (b["u"], b["v"]), self.fluid(s))
        if op == "vectorChannel":
            b = (
                Compiler(self.dag).art(s["artwork"], 96, True)
                if s.get("artwork")
                else self.parents.get(s.get("parent"), self.binding)
            )
            def read_velocity(bundle):
                u, v = stage_velocity(bundle)
                return resize(u, 96), resize(v, 96)

            return self.add("vectorChannel", read_velocity, b)
        if op in ("gradient", "curl", "directionField", "vector"):
            deps = [
                self.field(s[k], 192 if op == "directionField" else 96)
                for k in (("x", "y") if op == "vector" else ("field",))
            ]
            return self.add("velocity:" + op, None, *deps, kernel=ops.vector, spec=s)
        deps = Dependencies(self)
        if op in ("add", "vectorAdd"):
            deps.sampler(s)
        elif op in ("mix", "vectorMix"):
            deps.flow(s["a"])
            deps.flow(s["b"])
        elif op in ("transform", "vectorTransform"):
            deps.flow(s["a"])
        return deps.call("velocity:" + op, lambda g: g.vector(s))

    def scalar(self, s, n):
        op = s["op"]
        if op in LEAVES | UNARY | BINARY:
            if op == "field":
                return self.field(s["field"], n)
            keys = ("a", "b") if op in BINARY else ("a",) if op in UNARY else ()
            return self.add(
                op, None, *(self.field(s[k], n) for k in keys), kernel=ops.scalar, key=(n,), spec=s
            )
        if op in ("fbm", "ridged", "noise", "julia"):
            key = (n, s.get("basis"), s.get("octaves", 5))
            return self.add(op, None, kernel=ops.procedural, key=key, spec=s)
        if op == "artworkChannel":
            b = Compiler(self.dag).art(s["artwork"], n, True)
            return self.add(op, lambda b: f(channel(b, s["channel"])), b)
        if op == "fluid":
            return self.add("fluidChannel", lambda b: norm(resize(b[s["output"]], n)), self.fluid(s))
        if op == "reaction":
            seed, feed = [self.field(s[k], 96) if k in s else None for k in ("seedField", "feedField")]
            result = self.add(op, None, seed, feed, kernel=solvers.reactions, spec=s)
            if self.chemistry is None:
                self.chemistry = result
            return self.add("reactionChannel", lambda b: norm(resize(b[2], n)), result)
        if op == "deposition":
            guide = self.field(s.get("driver", 0.5), 96)
            vel = self.flow(s["flow"]) if "flow" in s else None
            result = self.add(op, None, guide, vel, kernel=solvers.depositions, spec=s)
            return self.add("depositionChannel", lambda b: norm(resize(b, n)), result)

        deps = Dependencies(self)
        if op in (
            "transform",
            "symmetry",
            "deform",
            "distanceTransform",
            "fold",
            "warp",
            "advect",
            "terrace",
        ):
            if op == "advect":
                deps.flow(s["flow"])
            deps.field(s["a"], n)
            if op == "terrace":
                deps.field(s["a"], 420)
            elif op == "warp":
                deps.field(s["b"], n)
            elif op == "deform":
                deps.warps(s, n)
        elif op == "shapes":
            deps.warps(s, n)
        elif op in ("patternChannel", "stipplePattern", "traceFlow", "hatching", "contourBands"):
            p = s.get("source", s)
            if p["op"] in ("hatching", "contourBands") and not p.get("randomBefore"):
                return self.add(
                    "pattern:" + p["op"],
                    None,
                    self.field(p["field"], max(192, n)),
                    kernel=ops.pattern,
                    key=(n, p["op"]),
                    spec=s,
                )
            for z in [*p.get("randomBefore", []), p]:
                deps.field(
                    z["field"], 192 if z["op"] in ("traceFlow", "stipplePattern") else max(192, n)
                )
                if "flow" in z:
                    deps.sampler(z["flow"])
        elif op == "isocontour":
            deps.field(s["a"], 128)
        elif op in ("growth", "branches", "tiles", "fracture", "gabor", "flame", "physarum"):
            deps.field(s.get("driver"), 96)
            if "flow" in s:
                deps.flow(s["flow"])
            nested = None
            if op == "growth":
                spec = s.get("initialContours")
                if spec is None:
                    deps.field(s.get("initialField"), 128)
                elif spec["op"] == "isocontour":
                    deps.field(spec["a"], 128)
                elif spec["op"] not in ("branches", "fracture", "growth", "tiles") or spec.get(
                    "channel"
                ):
                    deps.field(spec, 128)
                else:
                    nested = Compiler(self.dag)
                    deps.edges[id(spec), 128] = nested.field(spec, 128)
            lines = []

            def draw(g):
                if nested is not None:
                    g.initial_lines = [line for _, group in nested.lines for line in group]
                g.lines = lines
                g.pool = self.dag.pool
                return structures.structure(g, s, n)

            result = deps.call(op, draw)
            if op in ("growth", "branches", "tiles", "fracture"):
                self.lines.append((result, lines))
            return result
        return deps.call(op, lambda g: f(g.scalar(s, n)))

    def stage(self, b, s, n, seed, pipeline):
        op = s["op"]
        if op == "grain":
            s = dict(s, seed=s.get("seed", seed))
        h = (
            self.field(s["field"], n)
            if op in ("glaze", "relief", "iridescent") and "field" in s
            else None
        )
        mask = self.field(s.get("mask", 1), n) if pipeline else None
        radii = tuple(max(1, int(n * s.get(k, 0))) for k in ("blurRadius", "secondaryRadius"))
        return self.add(
            ("stage:" if pipeline else "effect:") + op,
            None,
            b,
            h,
            mask,
            kernel=ops.stage,
            key=(n, pipeline, *radii),
            spec=s,
        )

    def pipeline(self, b, stages, n, seed):
        for i, s in enumerate(stages):
            self.binding = b
            deps = Dependencies(self)
            op = s["op"]
            if op in (
                "bloom",
                "soften",
                "grain",
                "vignette",
                "directional",
                "glaze",
                "relief",
                "iridescent",
            ):
                b = self.stage(b, s, n, seed + i * 997, True)
                continue
            if op == "deform":
                deps.warps(s, n)
            elif op != "transform":
                for k in ("field", "guide", "mask"):
                    deps.field(s.get(k), n)
            b = deps.call("stage:" + op, lambda g, b, s=s, i=i: g.pipeline(b, [s], seed + i * 997), b)
        return b

    def art(self, g, n, bundle):
        if g["version"] == 2:
            return self.base(g, n, bundle)
        nodes = g["graph"]["nodes"]
        memo = {}

        def visit(k):
            if k in memo:
                return memo[k]
            s = nodes[k]
            if s["kind"] == "source":
                out = Compiler(self.dag).base(s["genome"], n, True)
            else:
                a, b = visit(s["a"]), visit(s["b"])
                out = self.add(
                    "hybrid:" + s["method"],
                    partial(combine, s),
                    *((b, a) if s.get("reverse") else (a, b)),
                )
                for op, h in zip(s.get("stack", []), s.get("stackSettings", [])):
                    out = self.add(
                        "hybrid:" + op, partial(combine, dict(s, method=op, settings=h)), out, b
                    )
                if s.get("symmetry"):

                    def transform(z):
                        z = {
                            k: spatial.resample(t, s["symmetry"])
                            for k, t in z.items()
                            if k not in ("lines", "u", "v")
                        }
                        return z

                    def apply(z):
                        u, v = spatial.vectors(z["u"], z["v"], s["symmetry"])
                        return dict(transform(z), u=u, v=v, lines=[])

                    out = self.add("hybrid:symmetry", apply, out)
                self.parents = dict(a=a, b=b)
                out = self.pipeline(out, s.get("pipeline", []), n, s["seed"])
            memo[k] = out
            return out

        return visit(g["graph"]["root"])

    def paint_node(self, l, size, seed, stream, previous):
        a = self.field(l["field"], size)
        op = l["treatment"]
        aux = None
        if op in ("filaments", "stipple"):
            shared = "patternSeed" not in l
            random = stream if shared else paint.MarkStream(l["patternSeed"], self.device)
            velocity = self.flow(l["flow"]) if op == "filaments" else None
            aux = self.add(
                op,
                lambda field, v, _: paint.marks(l, field, size, random, v),
                self.field(l["field"], 192),
                velocity,
                previous if shared else None,
            )
            if shared:
                previous = aux
        elif op == "applyPalette":
            aux = self.field(l.get("alpha", 1), size)
        layer = self.add(
            "paint:" + op,
            None,
            a,
            aux,
            kernel=ops.shade,
            key=(size, l.get("firstContour", False) and op == "contours"),
            spec=l,
        )
        layer = self.pipeline(layer, l.get("pipeline", []), size, seed)
        if l.get("symmetry"):
            layer = self.add(
                "layer:symmetry",
                lambda b: {k: spatial.resample(z, l["symmetry"]) for k, z in b.items()},
                layer,
            )
        return layer, previous

    def base(self, g, n, bundle):
        size = max(n, 192)
        seed = g.get("renderSeed", g["seed"])
        stream = paint.MarkStream(seed, self.device)
        previous = None
        # Each image edge references an earlier task. The scheduler owns
        # lifetimes, including images used by multiple composites.
        tasks, weights, premul = [], [], []
        depths = []
        for node in g["images"]:
            kind = node["kind"]
            if kind == "paint":
                task, previous = self.paint_node(node, size, seed, stream, previous)
                total = 1
            elif kind == "stage":
                source = node["input"]
                if not 0 <= source < len(tasks):
                    raise ValueError("Invalid stage input")
                task = self.pipeline(tasks[source], node["pipeline"], size, seed + depths[source] * 997)
                total = weights[source]
            elif kind == "solid":
                def solid(rgb=node["color"]):
                    z = torch.zeros((size, size), device=self.device, dtype=torch.float64)
                    return dict(color=z.new_tensor(rgb).expand(size, size, 3),
                                coverage=torch.ones_like(z), height=z)
                task = self.add("solid", solid)
                total = 0
            elif kind == "composite":
                a, b = node["background"], node["foreground"]
                mode = node["blend"]
                mask = self.field(node["mask"], size)
                if node.get("maskSymmetry"):
                    mask = self.add("mask:symmetry", lambda z, s=node["maskSymmetry"]:
                                    spatial.resample(z, s), mask)
                composition = None
                if node.get("composition"):
                    def compose(c=node["composition"]):
                        shape = {"diagonal": "band", "clusters": "spots"}.get(c["mode"], "circle")
                        x, y = grid(size, self.device)
                        return source(dict(c, op="shapes", shape=shape, profile="soft",
                                           invert=c["mode"] == "void"), x / size, y / size, None)
                    composition = self.add("composition", compose)
                total = (weights[a] if a >= 0 else 0) + weights[b] * node["opacity"]
                task = self.add(
                    "blend:" + mode, None, tasks[a] if a >= 0 else None, tasks[b],
                    mask, composition, kernel=ops.composite,
                    key=(size, mode, a < 0, a >= 0 and premul[a], premul[b],
                         bool(node.get("legacyMask"))), spec=node,
                )
                task = self.pipeline(task, node.get("pipeline", []), size, seed)
                if node.get("symmetry"):
                    task = self.add("composite:symmetry", lambda x, s=node["symmetry"]:
                                    {k: spatial.resample(v, s) for k, v in x.items()}, task)
            else:
                raise ValueError(f"Unknown image operation {kind}")
            tasks.append(task)
            weights.append(total)
            premul.append(premul[source] if kind == "stage" else kind == "composite")
            depths.append((depths[source] if kind == "stage" else 0) + len(node.get("pipeline", [])))

        def finish_image(b):
            color = b["color"] if premul[-1] else f(b["color"] * b["coverage"][..., None])
            return dict(b, color=color, height=f(b["height"] / (total or 1)))
        state = self.add("height", finish_image, tasks[-1])
        for s in g.get("effects", []):
            if s["op"] in ("bloom", "soften", "grain", "vignette", "directional"):
                state = self.stage(state, s, size, seed, False)
                continue
            guide = self.field(s["guide"], size) if "guide" in s else None
            state = self.add(
                "effect:" + s["op"],
                lambda b, v, s=s: dict(b, color=f(paint.effect(s, b["color"], seed, v))),
                state,
                guide,
            )
        if g.get("symmetry"):
            state = self.add(
                "image:symmetry",
                lambda b: dict(
                    b, **{k: spatial.resample(b[k], g["symmetry"]) for k in ("color", "height")}
                ),
                state,
            )
        if bundle:
            deps = Dependencies(self)
            for l in g["images"]:
                if l["kind"] != "paint":
                    continue
                flow = first_flow(l["field"]) or (
                    l.get("flow") if l["treatment"] == "filaments" else None
                )
                if flow:
                    deps.flow(flow)
                    break
            records = tuple(self.lines)

            def finish(context, b, chem, *_):
                context.chemistry = chem[:2] if chem is not None else None
                context.lines = [line for _, lines in records for line in lines]
                return context.bundle(g, n, dict(b))

            state = deps.call("bundle", finish, state, self.chemistry, *(task for task, _ in records))
        return self.pipeline(state, g.get("pipeline", []), n, seed)
