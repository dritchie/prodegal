# Graph renderer for transformer rollouts

The public input is a list of validated gallery programs, after token decoding.
The review resolution is 192 × 192. The result is an RGB uint8 tensor with
shape B × 3 × 192 × 192, in input order, on the requested device.

## Image graphs

A version 2 source can supply a single `image` expression. Both inputs to
`composite` accept another image, including another composite. A scalar mask
of zero selects the background. Omitted mask and opacity default to one.

```json
{"version":2,"seed":1,"fieldFormat":"literal-v1","image":{
  "op":"composite","blend":"normal","mask":{"op":"constant","value":0.25},
  "background":{"op":"solidColor","color":[0,0,1]},
  "foreground":{"op":"applyPalette","palette":4,"field":{"op":"waves","seed":88,"frequency":4}}
}}
```

The JS renderer and bridge use `renderPrograms` to compile image expressions
into dependency order. The last entry is the output. To preserve shared JS
objects across JSON serialization, serialize the compiled program with its
indexed `images` array. Each input index must refer to an earlier image.
The legacy adapter reserves background index -1 for an empty canvas.
Old layered files remain valid. Rebuild cached bridge plans from source
programs before using this compiler. The editor and genetics still use
`decodePrograms` for their legacy layer representation.

Run `python image_check.py --device cuda` or use `--device cpu` for six
image fixtures. Add `--folder PATH` to compare saved draw files matching
`*-*.json` against JS with strict byte equality.

## Setup

For fused CUDA rendering on Linux, run `python build_fused.py` on the target
GPU host, then `python fusion_check.py`. The build uses nvcc from NVCC,
PATH or /usr/local/cuda/bin, targets the active device and disables
multiply-add contraction. Rebuild when changing GPU architecture or kernel
source. Restart existing renderer processes after rebuilding. The extension
uses the current PyTorch CUDA stream and PyTorch-owned buffers.

The renderer uses the shared library automatically when present. CPU runs
and CUDA hosts without the library retain the eager tensor implementation.
Set `PRODEGAL_DISABLE_FUSED=1` before starting Python to compare with eager.
These kernels are intended for inference and RL reward rendering without
autograd. Callable flows retain eager integration. Regular filament layers
use one CUDA thread per trajectory and a stable ordered paint reduction.
The 96×96 solvers fuse per-cell arithmetic while keeping synchronization
between neighboring updates, including both pressure colors.

For native CPU growth, flame and Physarum, run `python build_growth.py` once per host and
`python growth_check.py` and `python particle_check.py` to verify it. See [native growth](GROWTH.md)
for thread and SIMD controls, build requirements and benchmarks.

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
- `cpu_workers=0` keeps simulations synchronous. With a positive worker
  count, `cpu_backend="auto"` uses threads when the native growth, flame
  and Physarum loops are enabled. Otherwise it uses spawned processes.
  Selection happens once at construction. A growth job with an atypically
  small radius can still take the Python path. Use `cpu_backend="process"`
  for Python-heavy batches or `cpu_backend="thread"` to force shared memory.
  Threads share read-only host inputs. The rendering thread owns CUDA
  operations, rasterization and normalization. Only spawned workers change
  their PyTorch thread limit. Keep a guarded entry point when spawning is
  possible. The growth thread limit is independent of the pool size.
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

### Post-growth bottleneck measurements

Run in a scratch directory containing the renderer, native extension and
prepared native3090.pt batch. Use the same environment for all three runs.

```sh
python dag_bench.py native3090.pt control.json
python post_profile.py native3090.pt
python post_profile.py native3090.pt --marks
nsys profile --trace=cuda,nvtx --sample=none --cpuctxsw=none \
  --capture-range=cudaProfilerApi --capture-range-end=stop --export=sqlite \
  -o post_trace python post_profile.py native3090.pt --trace
python post_summary.py post_trace.sqlite > summary_post.json
```

Run `python post_report.py DIRECTORY` locally on the five JSON files.
The report is specific to this Endymion sample. The probe reuses worker
and solver results only within an identical fixed batch. Its lookup keys
omit upstream tensors and are unsuitable for production caching. Each
trial checks the final bytes against the warm render. The probe records
three rounds in forward, reverse and forward order. Compare medians and
ranges within this run because CPU and GPU clocks can vary across runs.

### Fused renderer profile

Run `python fusion_bench.py native3090.pt` for interleaved timings and
`python post_profile.py native3090.pt --workers` for worker replay.
Use a separate output directory from the earlier profile since replay writes
post.json. Repeat the Nsight command above with output name fused_trace.
Run `python post_summary.py fused_trace.sqlite > fused_summary.json`.
For the Endymion report, collect paired.json, post.json, trace.json,
fused_summary.json and the earlier eager summary_post.json together.
Run `python fusion_report.py DIRECTORY` locally to rebuild dist/renderer-fusion.

### Native particle simulations

Rebuild with `python build_growth.py` after updating particles.h, then restart
renderer processes. The extension releases the GIL and uses the existing
worker pool for concurrency across independent orbits and colonies.
Within one simulation, the order of random draws and trail deposits matters.
Python remains available with `PRODEGAL_DISABLE_PARTICLES=1` or when the
native extension is absent. Growth thread settings do not affect particles.

Run `python particle_bench.py native3090.pt` on the CUDA host for the
interleaved comparison. It checks each unnormalized particle grid before
timing. Run `python particle_probe.py native3090.pt` for stage replay on the
same fixed plans. The probe keys are valid only within this repeat test.
For the Endymion report use particles.json, replay.json, the earlier shared
GPU run saved as shared.json, native.json from dag_bench.py, trace.json
and solo_summary.json from the Nsight procedure above. Run
`python particle_report.py DIRECTORY` locally to build dist/renderer-particles.

### Native fracture and CUDA deformation

Run `python build_growth.py` and `python build_fused.py` after updating
fracture.h or deformation.cuh, respectively, then restart the renderer.
Run `python warp_check.py --cuda` to check both paths, or omit --cuda
to check just the CPU extension. The existing PyTorch implementations
remain available with `PRODEGAL_DISABLE_FRACTURE=1` and
`PRODEGAL_DISABLE_DEFORM=1`. These switches leave native particles,
growth and the other CUDA kernels enabled.

Fracture uses ordered C++ tip updates and a scanline-seeded flood fill.
Its region mask still comes from the reference-compatible rasterizer.
The CUDA path packs aligned artwork channels to share the warp map,
fuses curl and flow integration, and samples two neighboring mip levels
per output pixel. Other coordinate expressions still use PyTorch.
The inverse Jacobian calculation for vector channels stays separate.

In a fresh profiling directory run `python warp_bench.py native3090.pt`
for paired.json and `python dag_bench.py native3090.pt final.json` for
all 40 prepared plans. Run `python particle_probe.py native3090.pt` with
and without --transforms for transforms.json and replay.json. Capture a
trace with post_profile.py as above and write the post_summary.py result
to summary.json. Run `python warp_report.py DIRECTORY` locally on those
files, trace.json and solo_summary.json from the previous particle run.

### Branches, tiles and spatial transforms

Rebuild with `python build_growth.py` and `python build_fused.py`, then
restart the renderer. The CPU build includes trees.h. Run
`python tree_check.py --cuda` for ordered geometry and CUDA transform
checks or omit --cuda for just geometry. Disable these paths independently
with PRODEGAL_DISABLE_TREES=1 and PRODEGAL_DISABLE_TRANSFORMS=1.
The CUDA extension handles sampling and the inverse Jacobian application.
PyTorch retains the coordinate derivatives and alternate-color sampling.

Use a fresh measurement directory. Run `python warp_bench.py native3090.pt
--trees` for paired.json and `python particle_probe.py native3090.pt
--remaining` for remaining.json. Collect final.json, trace.json and
summary.json using the same commands as for fracture and deformation.
Copy the previous warp profile's summary.json as prior.json, then run
`python tree_report.py DIRECTORY` locally to build dist/renderer-trees.

### Contours, bundles and advection

Rebuild the CPU and CUDA libraries with `python build_growth.py` and
`python build_fused.py`, then restart renderer processes. The extensions
include contours.h and fields.cuh. Run `python field_check.py --cuda` to
compare ordered paths, pre-quantization bundle channels, gradients and
advected fields. Omit --cuda for just the CPU check.

Set PRODEGAL_DISABLE_CONTOURS, PRODEGAL_DISABLE_BUNDLE or
PRODEGAL_DISABLE_ADVECT to 1 for individual comparisons. The bundle
switch covers the shared field gradient and bundle resampling. The CUDA
path keeps color quantization and normalization in PyTorch.

Run `python warp_bench.py native3090.pt --fields` in a fresh profiling
directory. The "both" entry in paired.json enables all three changes.
Run `python post_profile.py native3090.pt --marks --fields` for marks.json.
Use final.json, trace.json and summary.json from the same procedure as
for the previous profile. Copy the prior renderer-trees summary.json as
prior.json, then run `python field_report.py DIRECTORY` locally.

### Comparing worker pools

On the native CUDA host, run the sweep first and save its output before
running the head-to-head comparison. Each run checks every mixed render
against the saved JavaScript output. Pool creation and first render are
timed together after CUDA warmup. Later timings reuse the same workers.

```sh
python pool_bench.py native3090.pt
mv pool.json sweep.json
python pool_bench.py native3090.pt thread-4 process-4
python dag_bench.py native3090.pt main.json --runs 3
```

Run `python pool_report.py DIRECTORY` locally on those three JSON files.
The Endymion results support threads for lower startup cost. A sustained
throughput advantage was inconclusive. Keep the renderer alive across
batches and measure again alongside training before tuning worker counts.

### CUDA Graph replay experiment

Run in an isolated renderer process on a CUDA host with both native extensions.
These probes temporarily replace functions in the Python process. Do not run
them in a training process or alongside another renderer in the same process.

```sh
python capture_bench.py native3090.pt
python capture_fresh.py native3090.pt
python capture_fresh.py native3090.pt small
python capture_fresh.py native3090.pt gabor
```

Copy capture.json, fresh.json, small.json and gabor.json to a directory
and run `python capture_report.py DIRECTORY` locally. The report targets
the Endymion 32-program workload. The default renderer remains eager.

The probe captures selected operations on one non-default CUDA stream.
Each replay copies current inputs into fixed buffers and clones the outputs
before reusing those buffers. The cache is local to one device and stream.
Capture occurs only during explicit setup passes. A miss follows the eager
path during measurement. The first experiment compares original plans
against saved JavaScript bytes and checks individual replay results on one
held-out batch. The follow-up changes seeds and controls on existing plans.
It compares every changed batch to eager PyTorch and checks individual
replay results again on the last batch. The probes do not evaluate new graph
topologies sampled from a training model.

The small preset admits Gabor calls and noise tensors with at most 192²
elements including the batch dimension. Each preset runs in a new process.
GPU memory readings compare before and after setup with unused allocator
blocks released. The driver reading also includes CUDA Graph resources
outside PyTorch and can reflect other activity on the GPU.

### Fused procedural noise

Rebuild with `python build_fused.py` and restart the renderer. Run
`python noise_check.py` on CUDA to compare raw fields, normalized Gabor
fields and five-lane batches with the eager implementations. The extension
includes noise.cuh. Set PRODEGAL_DISABLE_NOISE=1 for eager value and Perlin
noise, including fBm and ridged sources, or PRODEGAL_DISABLE_GABOR=1 for
eager Gabor. The renderer automatically uses PyTorch on CPU and with older
extensions. The CUDA Graph probes explicitly disable both kernels so they
continue to measure the original experiment. Production rendering does
not capture or replay graphs.

In a fresh profiling directory run `python warp_bench.py native3090.pt --noise`
for paired.json, `python noise_fresh.py native3090.pt` for varied.json and
`python post_profile.py native3090.pt --marks --fields` for marks.json.
Collect final.json, trace.json and summary.json as in the field profile.
Copy the earlier field profile's summary.json to prior.json. Run
`python field_report.py DIRECTORY --noise` locally to build dist/renderer-noise.
The varied comparison draws on the replay experiment's input generator
and compares to eager rendering. No CUDA Graph cache is involved.

### Overlapping independent batches

Use `render_batches` for an iterable of ready, independent batches of
prepared plans. Each yield has the same shape, dtype and device as one
`render_prepared` result. Keep iteration on one thread and CUDA stream.

```python
with Renderer("cuda", cpu_workers=4) as renderer:
    for images in renderer.render_batches(prepared_batches):
        score(images)
```

When the current DAG has no runnable work and is waiting on a CPU simulation,
the renderer can request the next batch. It dispatches that batch one task
group at a time until the current batch is ready to resume. If both are
waiting, either batch's worker completion wakes the scheduler. At most two
DAGs are active. Outputs stay in input order, including empty batches. Trace
owner IDs count from the start of the iterable. A subsequent batch can begin
and raise errors before the previous result is yielded.

Input iteration is synchronous. Use `render_prepared` when producing the
next batch needs feedback from the previous result or could block on it.
No model training, scoring or decoding is scheduled by this API. The benefit
depends on how often simulation waits exhaust the current batch's ready work.
Batches with little waiting generally benefit less. Larger batches may use
more memory while two sets of intermediate tensors are live.

Run `python pipeline_check.py` to verify ordering, worker errors, early exit,
and agreement with JavaScript. For the Endymion comparison run
`python pipeline_bench.py native3090.pt SIZE` for sizes 8, 16 and 32. Run
`python pipeline_report.py DIRECTORY` locally on stream8.json, stream16.json
and stream32.json to build dist/renderer-pipeline. The paired control groups
two independent input batches in one ordinary DAG and splits the result.

### Checking the per-graph render deadline

Run from a checkout with the optimized extensions built, Node 22 on PATH,
and the gallery JS modules in their repository-relative locations.

```sh
python timeout_check.py RUN/review results.jsonl
python -c 'import json,sys; print(json.dumps([json.loads(s) for s in sys.stdin]))' < results.jsonl > timeouts.json
```

Use a fresh output path. Serve timeouts.json alongside
dist/graph-training/timeouts.html. The input directory must contain
checks.json from transformer/evaluate.mjs and each validated program.
The driver retains validation failures in the denominator, runs one graph
at a time, and restarts the worker on errors or timeouts. Each warm request
has a 20-second wall-clock budget including preparation and RGB readback.
This is a Linux latency check, separate from batched throughput benchmarks.

### Batch throughput on the epoch 10 draws

Use the saved output of timeout_check.py as the ordered list of successful
draws and the reference RGB hashes. Use the same gallery and compiled renderer
as that run. From the renderer directory, set REVIEW to the folder containing
the input JSON files and BASELINE to the original results.jsonl.

```sh
python rollout_throughput.py "$REVIEW" "$BASELINE" 8 16 32 1 > times.jsonl
```

The final argument list controls batch size and order. The single-image
control uses render_prepared. Larger sizes use render_batches. Timings cover
preparation, RGB readback and hashing. The peak field measures PyTorch CUDA
allocations in bytes. The changed list contains any hash mismatches.

Run the following separately with the updated deformation decoder. Set
RECOVERED to the revalidated 100-0333.json and REPORT to the local
dist/graph-training directory or a staging directory for its generated data.

```sh
python chain_check.py "$RECOVERED" "$REPORT/recovered-chain.png" > chain.json
python -c 'import json; runs=list(map(json.loads,open("times.jsonl"))); print(json.dumps(dict(runs=[dict(batch=1,count=1535,seconds=130.91)]+sorted(runs,key=lambda r:r["batch"]),chain=json.load(open("chain.json")))))' > "$REPORT/batches.json"
```

The 130.91 seconds above is the original measured wall time for this corpus.
