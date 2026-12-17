"""Cross-program dependency graph. Only the executor owns intermediate values."""

from collections import defaultdict
from concurrent.futures import FIRST_COMPLETED, wait
from dataclasses import dataclass, field


@dataclass(eq=False)
class Task:
    owner: int
    op: str
    inputs: tuple
    run: object
    kernel: object
    key: tuple
    spec: object
    users: list = field(default_factory=list)
    pending: int = 0
    uses: int = 0


class DAG:
    def __init__(self, renderer):
        self.device = renderer.device
        self.limit = renderer.microbatch
        self.trace = renderer.trace
        self.pool = renderer.pool
        self.ready = defaultdict(list)
        self.owner = 0
        self.count = 0

    def add(self, op, run, *inputs, kernel=None, key=(), spec=None):
        node = Task(self.owner, op, inputs, run, kernel, key, spec)
        self.count += 1
        for v in inputs:
            if isinstance(v, Task):
                node.pending += 1
                v.users.append(node)
                v.uses += 1
        if not node.pending:
            self.enqueue(node)
        return node

    def enqueue(self, node):
        self.ready[node.op, node.kernel, node.key].append(node)

    def execute(self, roots):
        return Execution(self, roots, incremental=False).finish()

    def steps(self, roots, incremental):
        """Yield after a dispatch, or yield pending jobs when no task can run."""
        values = {}
        futures = {}
        for node in roots:
            node.uses += 1

        def finish(node, result):
            self.count -= 1
            if node.uses:
                values[node] = result
            for child in node.users:
                child.pending -= 1
                if not child.pending:
                    self.enqueue(child)
            node.users.clear()
            node.run = None
            node.spec = None

        def inputs(node):
            args = []
            for v in node.inputs:
                if isinstance(v, Task):
                    args.append(values[v])
                    v.uses -= 1
                    if not v.uses:
                        del values[v]
                else:
                    args.append(v)
            node.inputs = ()
            return tuple(args)

        while self.ready or futures:
            done = [f for f in futures if f.done()]
            if not self.ready and not done:
                yield futures
                continue
            for future in done:
                node, finalize = futures.pop(future)
                finish(node, finalize(future.result()))
            if not self.ready:
                continue
            # Pull CPU producers forward. Postpone image consumers until
            # independent field trees of different depths have caught up.
            group = min(self.ready, key=lambda k: (priority(k[0]), -len(self.ready[k])))
            op, kernel, key = group
            queue = self.ready[group]
            width = self.limit if kernel else 1
            jobs = queue[:width]
            del queue[:width]
            if not queue:
                del self.ready[group]
            args = [inputs(node) for node in jobs]
            if self.trace is not None:
                self.trace.append((op, tuple(j.owner for j in jobs)))
            try:
                if kernel:
                    results = kernel(
                        [node.spec for node in jobs], args, self.device, key
                    )
                    for node, result in zip(jobs, results, strict=True):
                        finish(node, result)
                else:
                    node = jobs[0]
                    result = node.run(*args[0])
                    if isinstance(result, Background):
                        futures[result.future] = (node, result.finalize)
                    else:
                        finish(node, result)
            except NotImplementedError as error:
                raise NotImplementedError(
                    f"graph {jobs[0].owner}, {op}: {error}"
                ) from error
            if incremental:
                yield None
        if self.count:
            raise RuntimeError("unresolved renderer dependencies")
        return [values[r] for r in roots]


@dataclass
class Background:
    future: object
    finalize: object


def priority(op):
    if op in ("growth", "physarum", "flame"):
        return 0
    if op.startswith("paint:"):
        return 3
    if op.startswith("blend:"):
        return 4
    if op == "rgb":
        return 5
    return 1


class Execution:
    """One resumable batch. Only the calling thread dispatches tensor work."""

    def __init__(self, dag, roots, incremental=True):
        self.steps = dag.steps(roots, incremental)
        self.blocked = None
        self.result = None

    def advance(self):
        try:
            self.blocked = next(self.steps)
        except StopIteration as stop:
            self.result = stop.value
            self.blocked = None

    def finish(self, following=None, *, pause_on_wait=False):
        while self.result is None:
            self.advance()
            if not self.blocked:
                continue
            while not any(job.done() for job in self.blocked):
                if pause_on_wait:
                    return None
                if following is None or following.result is not None:
                    wait(self.blocked, return_when=FIRST_COMPLETED)
                elif following.blocked and not any(
                    job.done() for job in following.blocked
                ):
                    wait(
                        self.blocked.keys() | following.blocked.keys(),
                        return_when=FIRST_COMPLETED,
                    )
                else:
                    following.advance()
        return self.result
