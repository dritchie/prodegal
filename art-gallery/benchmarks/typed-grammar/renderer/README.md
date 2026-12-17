# Graph renderer for transformer rollouts

The public input is a list of validated gallery programs, after token decoding.
The review resolution is 192 × 192. The result is an RGB uint8 tensor with
shape B × 3 × 192 × 192, in input order, on the requested device.

Use Python 3.12, PyTorch, NumPy and Node. Pillow is needed to build the audit.
Run from this directory or add it to the Python import path. The decoder
expects the gallery source at the repository-relative path in bridge.mjs.

```python
from renderer import Renderer

with Renderer(device="cpu", microbatch=8) as renderer:
    pixels, routes = renderer.render(validated_programs)
    images = pixels.float().div_(255)
```

## Execution boundary

The Node worker imports gallery format migrations, default controls, seeded
parameters and palettes. It returns JSON plans. It does not evaluate fields or
render pixels. Keep the renderer open across calls to reuse the worker.
The reference renderer is accessible only in the test worker started by Oracle.
Both values of the previous strict argument now reject unknown operations.

When decoding and rendering live in separate processes, pass plans to the
Python renderer. A process consuming prepared plans does not need Node.

```python
with Renderer() as decoder:
    plans = decoder.prepare(validated_programs)

pixels = Renderer(device="cpu").render_prepared(plans)
```

Treat plans as internal to the corresponding version of the gallery and Python
code. Regenerate them when defaults, palettes or program formats change.
Validation and sampling limits remain the caller's responsibility. Errors
propagate to the batch. No failed sample is silently replaced by another image.

## Cross-graph execution

Every call compiles one dependency graph spanning all programs, including
nested artworks, hybrid parents, layers, masks, velocity fields and pipelines.
The scheduler groups ready work by kernel, resolution and any parameters
that determine the tensor shape. After the last consumer takes an intermediate,
the executor drops its reference. Output order follows the input list.

`microbatch` caps the number of operations per tensor call. It no longer splits
the input into isolated groups of programs. Size the request itself to bound
the total number of live fields. For example, use this configuration on the
training host in a script with a guarded entry point.

```python
def render_rollouts(plans):
    trace = []
    with Renderer("cuda", microbatch=16, cpu_workers=4, trace=trace) as r:
        pixels = r.render_prepared(plans)
    shared = [(op, ids) for op, ids in trace if len(set(ids)) > 1]
    return pixels, shared
```

Keep the renderer open across rollout batches to reuse its workers. Tracing is
optional. Each entry records the operation and the input program indices of
the participating lanes. It appends across requests. Disable tracing or
clear the list between batches for long runs.

- `compiler.py` lowers programs and keeps graph-local bindings, random streams
  and caches separate. `dag.py` schedules dependencies, including asynchronous
  CPU jobs. Shared hybrid parents and repeated field expressions within an
  artwork are computed once per resolution.
- `batch_ops.py` contains tensor kernels for scalar arithmetic, procedural
  sources, velocity operations, shading, compositing, selected effects and
  final RGB conversion. `solvers.py` stacks independent simulation states.
  It advances the active lanes until the shortest simulation finishes, then
  continues with the remaining lanes in descending duration order.
- Irregular operations such as sparse mark placement, transforms and hybrid
  combinations have individual tasks. Their upstream and downstream nodes
  remain available for cross-graph batching. Grouping is opportunistic, so
  tasks that become ready at different times can run in separate calls.
- `cpu_workers` defaults to zero for in-process execution. A positive value
  enables a reusable spawn pool for the ordered growth, flame and Physarum
  loops. Workers receive only host data. The parent owns the CUDA context and
  runs rasterization and normalization. Use a context manager and
  `if __name__ == "__main__":` when using workers.
- Tensor operations use double precision with explicit float32 stores to match
  JavaScript. Simulation, contour and terrace reference grids are independent
  of output size. Autograd is off except for local spatial Jacobians.
- The [device audit](DEVICE.md) lists CPU work and the corresponding gallery
  paths. Particle placement and blending use the selected tensor device.
  Some structural operations still transfer data to Python or NumPy. Sparse
  tensor operations can synchronize with the host.
- Random streams, threshold crossings, signed zeros and sampling precision can
  affect downstream structure. Check parity again on the training GPU and
  against the frozen source revision before assigning rewards.

## Reproduction

```sh
python check.py
python dag_check.py
python device_check.py
python parity.py
python hybrids.py
python corpus.py --workers 4 > /private/tmp/renderer-results.jsonl
python audit.py /private/tmp/renderer-results.jsonl
```

- dag_check.py verifies cross-program dispatch, unequal simulation durations,
  worker execution, permutations and width-one equivalence against JavaScript.
- check.py exercises mixed topology, order, tensor width limits, repeated
  graphs, empty batches, unknown nodes and the decoder/renderer separation.
- device_check.py checks the shared random stream and blocks explicit host
  reads in selected programs. Use `python device_check.py --device cuda` on
  a CUDA machine.
- parity.py compares individual fields, velocity pairs and RGB images against
  JavaScript. It checks the active operation inventory for missing fixtures.
  The scalar and velocity absolute tolerance is 2e-5. Image fixtures require
  identical RGB bytes. Use
  `python parity.py --device cuda` for an explicit CUDA check.
- hybrids.py checks active and saved recipes. corpus.py compares each saved
  survivor in dist/graph-training, recording per-image errors and counting
  failed renders. It exits with a nonzero status for any differing pixel
  or execution failure. For the six original precision regressions, run
  `python corpus.py --workers 4 100-0100 100-0248 100-0434 100-0653 85-0001 85-0440`.
- audit.py expects a complete corpus result. It writes the report under
  dist/renderer-audit and replays the displayed examples to catch stale
  results. Serve dist locally to view the report. Large growth programs can
  take several minutes on CPU. Parallel workers each own a separate Node
  process and tensor workspace.

## CUDA profiling

Build the reference bundle locally with Node and the gallery checkout. It contains
the plans and independent reference RGB bytes for the original 32 seeded survivors and
the eight programs from the original simple comparison. Transfer this file and the Python renderer modules
to the profiling host. The measurements use prepared plans and exclude decoding.

```sh
python benchmark.py render3090.pt --prepare
# Run the remaining commands from a fresh results directory with the scripts.
python dag_bench.py render3090.pt result.json --workers 4 --microbatch 16
python dag_bench.py render3090.pt width1.json --tensor-only --workers 0 --microbatch 1
python dag_bench.py render3090.pt width16.json --tensor-only --workers 0 --microbatch 16
python benchmark.py render3090.pt --device cuda
python benchmark.py render3090.pt --device cpu
python stages.py render3090.pt
python replay_probe.py render3090.pt
nsys profile --trace=cuda,nvtx --sample=none --cpuctxsw=none \
  --capture-range=cudaProfilerApi --capture-range-end=stop --export=sqlite \
  -o kernels python benchmark.py render3090.pt --trace
python nsight_summary.py kernels.sqlite > summary.json
```

Use `python dag_report.py DIRECTORY` locally with result.json, width1.json
and width16.json to compare against the original dist/renderer-profile
baseline. The width comparison excludes programs containing growth, flame
or Physarum. The other irregular operations still execute normally.
The dispatch trace is collected during warmup. Timed trials synchronize
at the batch boundary and check for identical results across repeats.

The remaining profiling commands support operator analysis. The original
profile_report.py describes the earlier executor and its historical cohorts.
To reproduce that baseline, copy cpu.json, cuda.json, stages.json, probe.json, summary.json and mismatch
.raw strips back to a local directory. Run `python profile_report.py DIRECTORY`
locally to build dist/renderer-profile. The report describes the December 16
Endymion setup and sample. Update the hardware and run notes for other runs.

The profiler logs mismatches and continues to measure the workload. Check the
changed pixel counts before using these numbers. Stage timings are exclusive
wall time, with generator work charged to its producer. CUDA Graph replay here
reuses a fixed solver input. It is an isolated experiment outside the renderer.
