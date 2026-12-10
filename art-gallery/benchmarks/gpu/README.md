# Browser GPU validation and timings

From `art-gallery`, run `python3 benchmarks/gpu/serve.py`, open `http://127.0.0.1:5174/benchmarks/gpu/`, and click **Run CPU / GPU comparison**. Keep the tab visible: background browsers may throttle GPU completion. The server listens on loopback only and saves the displayed report to `browser-results.json`. It is a development helper, not a production API.

CPU and accelerated workloads each run in their own fresh worker, sequentially. Actual OffscreenCanvas/WebGL2 and WebGPU execute; there are no mocked shaders. The app and benchmark share the rendering modules. The original run included 62 cases; the resident-field pass added 21 cases; the current suite has 219 total cases including layer, raster, channel, and readback checks: source reaction/fluid, procedural fields, all fourteen SDF shapes with chained analytic warps, three source artworks (initial and repeat renders), six layer treatments, five effects, eight symmetry modes, all thirteen hybrid operators, native 900px cross-advection, and a three-candidate coupled audit. Read the JSON for the exact case list/count. Small cases deliberately retained on CPU also appear to check fallback equivalence.

The workload records initialization/compilation wherever it occurs; later cases share the worker's device, pipelines, and simulation caches. Browser/driver shader caches can survive worker replacement or page reload. Therefore artwork rows are **not cold-browser startup measurements**. First use can be slower: the first SDF case cost 128 ms versus 50 ms on CPU because of shader compilation, while subsequent shape cases took 17–20 ms versus 45–195 ms on CPU. Timings are one run on this Mac's in-app browser, not cross-device guarantees or a 30 fps claim.

Selected measurements from the initial GPU implementation (before resident fields):

| Work | CPU | Accelerated | Speedup |
| --- | ---: | ---: | ---: |
| Reaction–diffusion, 520 steps | 128.1 ms | 18.8 ms | 6.8× |
| Fluid simulation, 32 steps plus projections | 159.2 ms | 29.6 ms | 5.4× |
| Gabor field, 192px | 25.7 ms | 8.0 ms | 3.2× |
| Source 34, 420px | 226.8 ms | 112.2 ms | 2.0× |
| Source 78, 420px | 1210.0 ms | 683.2 ms | 1.8× |
| Source 10, 420px | 2268.6 ms | 1255.8 ms | 1.8× |
| Native 900px hybrid cross-advection | 2678.6 ms | 1762.2 ms | 1.5× |
| Coupled audit, three candidates | 950.0 ms | 229.8 ms | 4.1× |
| Complex native 1600px source export | 11695.5 ms | 5845.7 ms | 2.0× |

Repeated source 10 improved less (1133 → 976 ms), and small CPU-dominated hybrid operators did not improve materially. Cheap operations are not universally faster on GPU. An initial WebGL simulation experiment was rejected: 520 reaction draws cost 147 ms versus 126 ms CPU, and fluid cost 661 ms versus 157 ms CPU. The shipped simulations instead batch compute dispatches in WebGPU; WebGL is used for coarse image passes.

The report must show both `webgl2` and `webgpu`, no backend error, and `passed: true`. Current tolerances are float-field RMS < 0.005, byte-image RMS < 2 levels, fewer than 1% of values differing by >0.01 (float) or >8 levels (byte), and identical winning candidate IDs for the audit fixture. These are engineering checks, not a guarantee of identical artwork for all genomes. Reaction RMS was 7.5e-6; fluid dye RMS 4.4e-7. Source image RMS was 0.016–0.090 levels. Native advection RMS was 1.009 levels, with 0.025% of channels differing by more than 8 levels and an isolated maximum of 208; long advection amplifies tiny field differences. Images are displayed for visual review.

Initial implementation coverage: source/coupled reaction and fluid simulation; expensive field kernels; large analytic SDF evaluation; material shading; symmetry; blur/postprocessing; hybrid cross-advection. Remaining CPU work: geometry generation/rasterization, Physarum/deposition, flames, strokes, most hybrid masks/composition, normalization, and transfers. A future fully GPU-resident graph could avoid many of the current upload/readback boundaries, but requires changing channel storage and consumers throughout the renderer.

References: [WebGPU compute](https://developer.apple.com/videos/play/wwdc2025/236/), [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas), [floating-point WebGL2 targets](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float).

## Complex export check

Open `/benchmarks/gpu/export.html` on the same development server and click **Compare complex export**. The saved three-layer fixture exercises reaction/fluid, growth, analytic shapes, field advection, directional blur, bloom, and alternating symmetry at native 1600px. `export-results.json` records a separate fresh-worker comparison, including initialization. CPU took 11.70 seconds; accelerated took 5.85 seconds. RMS pixel difference was 0.029 levels, with two of 10,240,000 channels differing by more than eight levels (maximum 64). Both backends reported no errors; displayed images were visually reviewed. A PNG downloaded from the actual app was verified as 1600×1600. That initial interactive export exhibited a much longer wall-clock delay, which did not reproduce in this isolated test; its cause remains unconfirmed. This benchmark excludes PNG encoding/download and concurrent title-model activity.

## Resident fields and geometry reuse (second acceleration pass)

Use `python3 benchmarks/gpu/serve.py --baseline /absolute/path/to/previous/art-gallery`, then open `/benchmarks/gpu/resident.html`. The baseline used here was Site commit `13c80f2262880041f283a0a5d9bf0dfbf2af4e9a`. Both versions run in fresh workers sequentially, with four renders per artwork; GPU initialization/compilation is included wherever it occurs. The temporary baseline was instrumented only with the same upload/readback counters. `field-resident-results.json` retains the second-pass samples. The table below uses the median of the final three renders, excluding the first; device, shader, simulation, and geometry caches are warm. Geometry is also reusable across the 900px and 1600px fixture renders. These are same-browser measurements, not cross-device guarantees.

| Work | Previous GPU | Resident fields + geometry reuse | Speedup |
| --- | ---: | ---: | ---: |
| Preview 34 | 105.4 ms | 102.1 ms | 1.0× |
| Preview 78 | 149.1 ms | 150.2 ms | 1.0× |
| Geometry-heavy preview 10 | 995.8 ms | 96.3 ms | 10.3× |
| Native 900px fixture | 1904.5 ms | 639.7 ms | 3.0× |
| Native 1600px fixture | 5516.0 ms | 2121.6 ms | 2.6× |

First renders also improved in this run: preview 10 took 1283 → 584 ms, native 900 took 1971 → 781 ms, and the 1600px fixture took 5671 → 2006 ms. Shader and device caches may already be warm, so these are first-worker-render measurements, not cold-browser startup guarantees. No title-model activity or PNG encoding/download is included.

Across all twenty renders, readbacks fell from 168 to 116 and RGBA readback bytes from 2.93 GB to 1.42 GB (51% less); tracked bulk field/image upload bytes fell from 1.57 GB to 0.92 GB (41% less). The first renderer normalized every intermediate field in JavaScript. The new renderer performs reduction and normalization in textures, chains field operations, and shades directly from the final field. The first two preview fixtures were effectively unchanged in the final run; geometry reuse accounts for much of preview 10's gain. Differential growth's spatial neighbor lookup was separately measured at 137–152 ms versus 705–739 ms for three identical undriven geometries; driver-based fixtures also preserve the exact pre-change hashes.

All five before/after artwork comparisons passed: maximum difference was one byte level, 900px was byte-identical, and 1600px RMS error was 0.00054 levels. The CPU/GPU regression suite separately checks 192/193/420px shared-subtree fields, all seven connected operators, constant-field normalization, and exactly one readback per resident field. Upload counters exclude small auxiliary textures constructed directly for sites, polygon vertices, and flow vectors. GPU operation timings inside a resident transaction overlap its total timing and mostly measure command submission; do not sum nested diagnostic times as independent GPU execution costs.

Remaining opportunities: keep layer symmetry/masks/composition/postprocessing resident end-to-end; accelerate simulation-derived field resampling; optimize or move particle/geometry rasterization and flame accumulation; schedule artwork and the naming model to avoid GPU contention. A fully resident hybrid DAG also needs GPU implementations of its channel consumers, not merely texture caching.

## Resident layer pipeline, rasterization, and naming priority (third pass)

The third-pass `resident.html` benchmark compared against Site commit `ffa6d19e21573c39917430ad59e39bfbc8b47e53` (the deployed resident-field renderer). Mount that commit's `art-gallery` with `--baseline`. `layer-resident-results.json` retains that run with four renders per case; the table uses the median of the last three. Both versions execute sequentially in fresh workers; shader/driver caches and later simulation/geometry caches can be warm. These are browser measurements on this Mac, not cold-start or cross-device guarantees.

| Work | Previous resident fields | Resident layers | Speedup |
| --- | ---: | ---: | ---: |
| preview34 | 116.8 ms | 13.6 ms | 8.6× |
| preview78 | 167.2 ms | 88.7 ms | 1.9× |
| preview10 | 123.1 ms | 37.5 ms | 3.3× |
| stipple420 | 23.4 ms | 13.2 ms | 1.8× |
| stipple900 | 69.5 ms | 42.5 ms | 1.6× |
| filaments420 | 65.8 ms | 29.6 ms | 2.2× |
| filaments900 | 258.9 ms | 70.2 ms | 3.7× |
| native900 | 672.3 ms | 104.5 ms | 6.4× |
| export1600 | 2157.2 ms | 343.0 ms | 6.3× |

The workload's readbacks fell from 132 to 64, and bytes read from 1.55 GB to 0.224 GB (85.5% less). Supported source programs keep shading, scalar masks, symmetry/recoloring, composition, all blend modes, image effects, and final byte conversion on GPU. Ordinary fully supported sources require one final RGBA8 readback. Hybrid consumers additionally read coverage and native height; particle trajectories still sample a CPU field and add a field readback. CPU-only field programs remain explicit boundaries.

All nine before/after comparisons passed. Native 900/1600px output differed by at most one byte level (RMS 0.0015/0.0016). Preview 34 had RMS 0.166 with an isolated maximum 67; 900px filaments had RMS 0.016 and maximum 16. GPU/CPU arithmetic and changed symmetry boundary handling can affect isolated pixels; the CPU reference remains available. First-use shader compilation can exceed the warm render time substantially (one initial pipeline compilation/render took 446 ms); do not extrapolate warm preview timings to every new program.

Instanced particle stamps preserve seeded CPU trajectories and primitive order. RGB replaces the covered pixel's color; alpha accumulates and clamps. `EXT_float_blend` is required; unsupported platforms retain the earlier renderer. Geometry stamps use maximum coverage and first-hit depth ties, with CPU generation retained. Direct GPU geometry rasterization followed by readback was slower for most tested cases (roughly 93–103 ms at 1600px versus 31–97 ms CPU), so production uses it only inside resident native pipelines at 768px and above. Preview/CPU consumers, orientation channels, and fracture-region flood fills stay on CPU. GPU geometry produces textures directly for normalization/shading and never reads them back between these stages.

The 145-case regression suite includes 20 geometry/channel checks, 16 native raster checks, four particle fixtures, 20 composition/blend combinations with masks, alternate materials, odd-sized symmetry, grain and bloom, and two explicit single-readback checks. Both image and auxiliary channel errors are validated. Geometry orientation showed unacceptable tie differences in an experimental path and was retained on CPU; rotational sector boundaries were corrected before this run.

Naming priority is covered by service and cooperative-gate tests: artwork work blocks queued inference, a paused active title retains its queue/model, cancellation wakes a blocked stage, and timeouts do not run while paused. The current submitted inference stage may finish; subsequent stages wait until rendering is idle. These are scheduling behavior checks, not measured real-model contention speedups.

Final app smoke check: all twelve cards rendered, native detail completed while Qwen was loading, title generation subsequently completed, and Download PNG produced a verified 1600×1600 image. No browser renderer warnings/errors were observed. This validates coexistence and completion; it is not an isolated measurement of inference contention.


## Simulation expansion and resident hybrid DAGs (fourth pass)

The fourth-pass `resident.html` comparison used Site commit `81c65c46bc84392f1c2a4f375861338009f4ba4a` as the baseline (`gpu-4e` modules). Mount that app with `--baseline`. `hybrid-resident-results.json` retains those 23 cases, four renders each. The following are medians of the last three renders in fresh, sequential workers on this Mac. Native results are recomputed each time; they do not use the finished-preview cache.

| Work | Previous GPU | Current GPU | Speedup |
| --- | ---: | ---: | ---: |
| Complex source, native 900px | 101.8 ms | 34.9 ms | 2.9× |
| Complex source, native 1600px | 343.3 ms | 111.6 ms | 3.1× |
| Material hybrid, native 900px | 1465.5 ms | 26.9 ms | 54.5× |
| Advection hybrid, native 900px | 1474.7 ms | 25.5 ms | 57.8× |
| Multiscale hybrid, native 900px | 1788.2 ms | 29.5 ms | 60.6× |
| Mask hybrid, native 900px | 2008.1 ms | 325.2 ms | 6.2× |

Hybrid fixtures use two simple wave parents. The mask fixture includes an exact CPU distance transform and vector symmetry, explaining its remaining cost. Relief/effects/iridescence fixtures also include CPU boundaries and take 131–139 ms at 900px. The three ordinary source previews are mostly unchanged (17–87 ms); this pass primarily improves native simulation-field expansion and supported hybrid composition.

First 420px hybrid renders in the measured worker improved from 100–437 ms to 12–195 ms. Exact repeats now copy a cached finished image in under 1 ms, versus 2.6–2.8 ms for the previous cached CPU bundle conversion. Those repeat timings do not represent newly generated artwork. First-use shader compilation is included wherever it occurs, but browser/driver shader caches can already be warm. This is not a cold-browser startup or general 30 fps guarantee, and excludes PNG encoding and competing title inference.

All 23 previous/current comparisons passed; the complex source fixtures were byte-identical. Across the entire workload, counted readbacks decreased from 328 to 139, readback bytes from 2.85 GB to 0.70 GB (75% less), and tracked uploads from 1.24 GB to 0.12 GB (90% less). Cached repeats account for some of this reduction. Scalar uploads now count four bytes per texel; these counters describe API transfers, not hardware memory traffic.

The 192-case CPU/GPU suite adds all seven resident hybrid methods in preview/native modes; eleven mask expressions; simulation expansion at 420/1600px; thirteen auxiliary channels; reversed, stacked, shared-parent DAGs; a single-final-readback assertion; preview-cache ownership; and fallback for a mixed graph containing an unsupported operator. The same error thresholds remain in force. Distance transforms, structural channel rasterization, and vector symmetry remain explicit CPU boundaries. Coupled/guided/structural hybrid graphs still use the previous evaluator; their existing accelerated kernels remain active. No simulation resolution, iteration count, or artwork formula was reduced.


## Vector symmetry, compact readbacks, and exact CPU distance (fifth pass)

The fifth-pass baseline was Site commit `7fc3a5fb3cfd15fd4e0573bd1d8d7c0ebd87e187` (`gpu-5c`). Mount its app with `--baseline` and run `resident.html`. The 23 cases retained in `vector-resident-results.json` use four renders each in sequential workers; the table shows the median of the final three, with shader/driver caches potentially warm. Native outputs are recomputed rather than cached. These measurements exclude PNG encoding and competing naming inference.

| Native 900px work | Previous GPU | Current GPU | Speedup |
| --- | ---: | ---: | ---: |
| Mask hybrid | 329.4 ms | 56.2 ms | 5.9× |
| Relief hybrid | 130.9 ms | 45.4 ms | 2.9× |
| Spatial-effects hybrid | 152.6 ms | 57.5 ms | 2.7× |
| Thin-film hybrid | 138.3 ms | 32.3 ms | 4.3× |
| Stipple source | 42.7 ms | 19.3 ms | 2.2× |
| Filament source | 71.9 ms | 41.2 ms | 1.7× |

Source fixtures and already-resident material/advection/multiscale hybrids are largely unchanged; the 1600px source measured 126.2 → 129.0 ms. All 23 previous/current final images were byte-identical in this run. Readbacks fell from 139 to 119, bytes read from 702 MB to 263 MB (62.5% less), and tracked uploads from 118 MB to 66 MB. The savings come from removing full-field vector symmetry transfers and compacting scalar reads; particle paths benefit because they sample scalar fields on CPU.

The 219-case browser suite adds all eight vector symmetry modes at odd/even sizes, exact scalar packing at sizes 1/17/192/193/420, and six nested advection cases driven by symmetric parent vectors at 420/900px. `vectors.html` separately exercises 192 seam cases across eight modes, counts 3/4/6/8, angles 0/0.3, and sizes 17/193/420. Its report is saved to `vector-results.json`. CPU seam maps correct discontinuous side/sector choices; the vectors themselves stay on GPU. Float thresholds are unchanged, and the seam test fails at RMS ≥ 0.005.

The distance transform retains the original chamfer metric and two sweeps. An isolated Node comparison measured the 900px band fixture at roughly 100–130 ms before and 7–8 ms after; 1600px fixtures improved from roughly 340–420 ms to 21–24 ms. All 30 checked combinations of empty/full/point/bands/noise at sizes 1/2/17/420/900/1600 were bit-identical; five fixed pre-change hashes are retained in the test suite. This optimization reduces CPU work without changing the metric to an approximate GPU distance algorithm.


## Structural generators and fallback hybrids (sixth pass)

The current baseline is Site commit `35d96ddbef1005c7a21762b33d6c66f3b7eb2a68` (`gpu-6d`). Mount that app with `--baseline` and run `resident.html`. The current `resident-results.json` has 39 fixtures, including guided strokes, coupled chemistry, growth/branches/Physarum, fractures, deposition, and recursive flame hybrids at 420/900px. Four renders per fixture run in sequential workers. The table uses the median of the last three native renders; they recompute rather than reuse a finished-preview cache.

| Native 900px hybrid | Previous | Optimized | Speedup |
| --- | ---: | ---: | ---: |
| Guided strokes | 1432.5 ms | 399.6 ms | 3.6× |
| Coupled chemistry | 1729.2 ms | 380.9 ms | 4.5× |
| Differential growth | 1543.4 ms | 375.5 ms | 4.1× |
| Branches | 1327.6 ms | 317.2 ms | 4.2× |
| Physarum | 1617.5 ms | 367.4 ms | 4.4× |
| Fracture | 1572.0 ms | 576.2 ms | 2.7× |
| Deposition | 1710.1 ms | 557.9 ms | 3.1× |
| Recursive flame | 2668.4 ms | 983.1 ms | 2.7× |

The first measured 420px render of each structural hybrid improved from 112–398 ms to 35–264 ms. Parent, device, and shader caches can already be warm, including shared parents across hybrid fixtures; these are not cold-browser startup timings. Exact repeated previews remain around 2.5 ms because the previous graph cache already avoids recomputation. Ordinary source previews also improved: 85.2 → 59.6 ms for preview78 and 36.3 → 28.6 ms for preview10. This pass primarily optimizes CPU work; existing WebGPU/WebGL stages remain enabled.

All 39 before/after images were byte-identical in this run, and all 219 CPU/GPU accuracy comparisons passed without changing tolerances. Readback count stayed at 347 while bytes fell from 1.64 GB to 1.01 GB (38% less), primarily by returning parent coverage as one scalar instead of RGBA. The benchmark excludes PNG encoding and competing naming inference; results are from this Mac, not cross-device guarantees.

`node benchmarks/structures-comparison.mjs /absolute/path/to/art-gallery` measures individual generators/rasterization and emits output hashes. A representative isolated run reduced Physarum from 181 ms to 68 ms, flame generation from 305 ms to 127 ms, and branching from 24 ms to 11 ms. `structure-reference.json` pins pre-optimization geometry/field and raster hashes for seven generators under scalar and velocity drivers; the Node suite verifies them. Growth neighborhoods preserve ascending point order, rasterization preserves first-winner ties, Physarum preserves sequential agent updates, and flame preserves its exact random orbit and sample count.

Remaining large costs include ordered guided strokes, native flame iteration, fracture/structural rasterization, and pigment transport. They have not been relabeled as GPU implementations. Further parallelization must preserve the existing sequential model or explicitly introduce a different rendering mode.


## Shared GPU parent cache

Mount the pre-change `resolution-1` app (outer repository commit `60edbc5`) with `python3 benchmarks/gpu/serve.py --baseline /absolute/path/to/baseline/art-gallery`, open `/benchmarks/gpu/cache.html`, and click **Verify and compare cache**. The baseline must use `resolution-1` module URLs; the current app uses `gpu-cache-1`. The report is saved as `cache-results.json`.

The harness first runs cache correctness, injected partial-render failure, and real WebGL context-loss checks in separate workers. It then compares twelve **distinct** offspring sharing a coupled parent. Two lanes reproduce the app's alternating worker assignment; each worker processes six children sequentially, and lanes/versions run sequentially to avoid timing contention. Exact finished-image cache hits cannot explain the gains. Compare the first two children separately from children 2–11, where parent fields are already resident. Timings measure render calls, not concurrent gallery wall time, audits, naming, or PNG encoding. All images must be byte-identical, both versions must report WebGL2 without errors, and all cache checks must pass. If the context-loss extension is unavailable, the report records that skip explicitly.

The recorded run averages 24.6 → 8.0 ms for warm shared-parent children (3.1×) and 32.3 → 18.7 ms across all twelve (1.7×). Source pipeline evaluations drop from twelve to two per worker. Each cache ends with six entries and 44,452,800 accounted bytes, below its 48 MiB limit. See the main README for cache semantics and limitations. `resident.html` separately compares 71 broader image fixtures against the same baseline; all 71 were byte-identical in the recorded run; the preceding guided optimization report is retained in `guided-resident-results.json`.

The current full CPU/GPU report contains 278 cases, of which 275 meet the existing tolerances. Native branches-region, tiles-age, and tiles-region comparisons exceed tolerance in both the unchanged baseline and current renderer with exactly identical error metrics; see `baseline-raster-results.json`. The broad before/after image comparison and all cache-specific checks pass. The prior resolution-consistency change added canonical reference composition, so guided and structural readback assertions now count those additional operations. No image tolerance was loosened.


## Mixed graph boundaries

Mount the pre-change `gpu-cache-1` app (outer commit `7b2d17c`, Site source `a56a40a8d8f5015cc7fc667832ac4dafd8e3f998`) with `--baseline`. Open `/benchmarks/gpu/mixed.html` and click **Compare mixed graphs** for 28 boundary/cache/failure checks plus 24 distinct-child comparisons at 420px and native 900px. The previous and current renderers run sequentially in separate workers. The file `mixed-results.json` contains all timings and image errors; native timings showed large stalls in both versions and do not support a stable export speedup claim.

For preview timings, open `/benchmarks/gpu/mixed-preview.html` and click **Measure preview trials**. Three fresh-worker trials alternate before/after order and render twelve distinct offspring, three per shared simulation family. Each sequence runs in one worker; the two-worker app can have a different cache-hit frequency. No exact finished-image repeats occur. `mixed-preview-results.json` records every sample; average the per-fixture medians. All twelve previews average 156.0 → 84.3 ms (1.85×); the eight later offspring average 95.0 → 9.3 ms (10.2×). The same three-candidate audit group is separately timed and its selected IDs and contribution metrics must match exactly. Browser shader caches may already be warm. These times exclude concurrent workers, naming inference, and PNG encoding.

The original fully resident/cache path and sub-192px audits remain separate. Mixed graphs import exact legacy simulation bundles, then perform supported downstream image operations on GPU. GPU rounding can change final byte colors by one level; boundary arrays and simulation inputs must remain unchanged. `resident.html` provides the broader 71-fixture comparison. Previous cache-era broad reports are retained as `parent-cache-resident-results.json` and `parent-cache-browser-results.json`.


## CPU simulation overhead

Mount the preceding `mixed-2` app (Site source `68486242989250f8c882ae722ae11b0f201332de`) with `--baseline`, open `/benchmarks/gpu/cpu.html`, and click **Profile simulations**. Three trials execute in fresh workers, sequentially, alternating version order. Each simulation uses six distinct seeds and frozen drivers sampled from a 420px field. Timings exclude fixture creation and SHA-256 computation. Ten extra correctness cases exercise parameter extremes, strong velocities, and periodic grids sized 1/17/96/129. Every geometry/field hash must agree exactly; the page saves `cpu-results.json`.

The report separates first invocation from steady-state costs. To summarize warm timing, take the median of the last three seeds per trial, then the median across trials. Growth improves 63.8 → 31.4 ms on first use and 57.7 → 23.0 ms warm; CPU deposition improves 207.9 → 55.6 ms first and 201.8 → 58.6 ms warm. Physarum improves approximately 4%. Flame and guided integration are unchanged control cases. These are kernel timings, excluding rasterization, graph evaluation, and image transfer; GPU deposition already follows a separate accelerated path.

`node benchmarks/cpu-simulations.mjs /absolute/path/to/app` runs the same timed workload in Node. The initial Node CPU profile identified growth neighborhood construction/allocation and repeated deposition sampling as avoidable costs. Keep profiler timings separate from the browser speedup claims. `resident.html` compares the full preview/native artwork fixtures; preceding broad results are retained in `mixed-resident-results.json` and `mixed-browser-results.json`.

## Flame loop comparison

Serve with `--baseline` pointing to the unchanged `cpu-1` app (Site source `2620d84caade006d65246828831331c95323b9aa`). Open `flame.html` for six distinct 420px seeds per worker plus simulation controls and custom-transform reference cases. Open `flame-preview.html` for three alternating-order trials of standalone/nested flame previews and a 900px native render. Reports are `flame-results.json` and `flame-preview-results.json`. Baseline imports must use `?v=cpu-1`, matching its dependencies: using an older query version creates a second GPU configuration module and invalidates the comparison. The initial incorrect full-render report was discarded and replaced by the corrected run. Kernel hashes matched in every trial; extra custom cases were added before trials 2–3 and both sides match there as well.

## Candidate audit preparation

Run the server with `--baseline` set to the unchanged `flame-1` app from Site source `9c8bb24975621e7c2a58994762f94797a1fe757c`, then open `audit.html` and select Compare audits. Three fresh-worker trials alternate version order and compare six groups. Each group is timed before separately checking each candidate's contribution metrics; those checks can warm the worker caches before the next group, identically on both sides. Reports include full raw times, selected roots, candidate metrics, and GPU diagnostics. Group fixtures cover nested parents beyond the six-entry global cache, same-ID edits, stacks, reversed roles, weak contributions, chemistry, and ties. Baseline imports use `?v=flame-1`; current imports use `?v=audit-1`. No audit threshold or image tolerance was relaxed.


## Progressive generation

Serve with `--baseline` pointing to the completed `preview-quality-1` app (`eec259988b3961100c006a8e00702d62bfa72350`). `progressive-live.html` runs three alternating-order full-app comparisons with real workers, isolated frame storage, deterministic proposal randomness, and naming disabled. It polls visible canvases at approximately 10ms intervals and checks exact final program IDs and audit metrics. `progressive-live-results.json` retains first-preview, audit-completion, and full-collection timings. GPU/browser caches may be warm. This fixture starts with two simple liked programs and generates twelve artworks; it is not a workload distribution estimate.

`progressive.html` exercises the actual app in isolated frames with controllable worker messages for cancellation/error/streaming checks; `progressive-results.json` records the checks. Mock-worker timings are not used for performance claims.

## Exact early rejection

Serve with `--baseline` set to the unchanged integrated app (`a1e40117def421dbc90c94a311f44e487e481835`). `rejection.html` compares six candidate groups in three alternating-order fresh-worker trials; `rejection-results.json` records times, selected metrics, backend diagnostics, and skipped-ablation counts. Unlike the earlier audit-preparation harness, it does not run individual candidate checks between timed groups. `rejection-live.html` compares the real app with deterministic proposal randomness and records `rejection-live-results.json`; both sides already use progressive generation and the preview-quality improvement. Neither benchmark changes the user's library.

## Channel demand and native references (2026-12-09)

Preserve the pre-change `legacy-fold-1` app (Site source
`03b65246a4963844c814555da888dcec698e46ef`) as a baseline. Start
`python3 benchmarks/gpu/serve.py --baseline /absolute/path/to/baseline --port 5182`
and open `/benchmarks/gpu/demand.html`. The current worker imports
`render-demand-1`; the baseline imports `legacy-fold-1`, matching each engine's
singleton module URLs. Keep the browser visible throughout measurement.

The 50 fixtures cover preview/native image operators, nested/reversed/stacked
simulations, symmetry, deformation, material stages, bound channels, and chemistry.
Each runs three times sequentially with completed-image and parent GPU caches
disabled. Six additional cache checks compare cached output with uncached output,
mutate returned pixels, and edit programs without changing IDs. The page requires
byte-identical output and checks actual work counts: native Shade renders two
sources rather than four, and native Guided performs three readbacks rather than
five. Results are saved to `demand-results.json`.

All 50 images and six cache checks passed with WebGL2 and no backend error. The
recorded foreground run used 521 source layer evaluations versus 659, and 262
readbacks versus 319 (including cache checks). Representative median timings of
the last two renders were: native Shade 33.2 → 25.5 ms, nested Shade 48.1 → 15.5 ms,
nested Guided 74.7 → 42.5 ms, and nested recursive flame 297.0 → 149.3 ms. These
are single-machine, sequential measurements with potentially warm shader caches;
they exclude naming, PNG encoding, and competing gallery workers. Background
runs were substantially noisier, so this is not an end-to-end latency guarantee.

CPU checks also matched thirteen pre-change native image hashes, including
simulation operators and pipelines. The gallery suite had five failures reproduced
in the unchanged baseline: audit-preparation's nested candidate fixture,
composability's cyclic-input error wording, GPU initialization's old module URL
singleton, the Legacy Fold label assertion, and the general test's assertion.
No expected values or tolerances were relaxed to hide these failures. The viewer
suite and new demand/cache tests passed.

### Slow contour-growth artwork (December 9, 2026)

`slow-growth.html` compares the supplied program in
`../../fixtures/slow-growth-1364757582.json` against a pre-change checkout served
at `/baseline/` (`serve.py --baseline <checkout>`). Each run uses a fresh worker,
prepares GPU simulations, renders, and compares every RGBA byte. The baseline
for the recorded measurements was Site source commit
`9fdd9dc08320b03ddea91933556fd8b4f6245f91`.
`particle-regression.html` additionally checks stipple and filament color,
masks, layer/image relief pipelines, and explicit height output.

Recorded cold GPU-path timings (two runs, milliseconds, WebGL2 rendering and
WebGPU fluid simulation; see `slow-growth-results.json`):

| Size | Before | After | Approximate reduction |
| --- | --- | --- | --- |
| 420 | 6838, 6817 | 4009, 4018 | 41% |
| 900 native | 11793, 11939 | 4423, 4350 | 63% |

The original 420px path spent about 5.2 seconds growing contours on the CPU and
1.38 seconds rasterizing geometry on the CPU. GPU fluid preparation took about
43ms. Native rendering ran four growth simulations: both growth inputs were
computed once for an unused output-size particle field, then again for the
actual fixed 192px particle sampling field. The optimized path runs two.

Changes preserve neighbor accumulation order while reusing numeric spatial
buckets, eliminating neighbor tuple/string allocations, and rejecting points
outside the repulsion square before evaluating distance. Particle layers now
skip the output-size field only when neither height nor a layer pipeline needs
it. Mask handling and height consumers retain their original behavior.

All repeated before/after image comparisons in the recorded run were byte exact,
as were all ten particle regression cases (including height arrays). An earlier
cold native GPU run produced a different hash; this did not reproduce in the
repeated baseline/baseline/after/after comparison. These are local wall-clock
measurements, not GPU timestamp queries or a promise for every device. Nested
profile times overlap and must not be summed. Profiling wrappers used for the
recorded stage breakdown were confined to temporary source copies; the reusable
harness reports production diagnostics and total timings without instrumentation.

Contour growth still dominates the remaining ~4 seconds. A GPU implementation
would require handling changing contour topology, spatial neighbor lookup,
subdivision, and deterministic force accumulation; it is a separate algorithmic
project. Reducing iterations or contour complexity would be faster but change
the artwork, so neither was done here.

## December 9 gallery audit reuse

`node art-gallery/benchmarks/gpu/gallery-reuse.mjs` prepares a temporary comparison against commit `10965900dbd420efe08ae95198ec4da9b092f5da`. Follow its printed server command and open the comparison page. It uses the 18 frozen programs in `gallery-reuse-fixtures.json`, fresh WebGL2 workers, alternating before/after order, 420px output, and default discovery pruning (96px audit, 420px verification). The worker checks SHA-256 equality of initial/final RGBA bytes and equality of pruned program JSON. Results are saved in the temporary directory. Import version tags in the worker must match the compared builds when adapting this harness to later revisions.

The final local run is recorded in `gallery-reuse-results.json`. All 18 original images, pruned images, and pruning decisions matched exactly; every audit cache returned to zero entries/bytes. Aggregate pruning time fell from 6,960.8 to 5,556.4 ms (20.2%). Initial plus final rendering was essentially unchanged. Across the complete workload, GPU draws fell from 9,295 to 5,959 (35.9%), uploads from 410 to 223 (45.6%), readbacks from 252 to 221 (12.3%), and upload bytes from 145.0 to 82.1 MB (43.4%). These are serial local measurements, including worker initialization/compilation, not a promise about concurrent gallery wall time. An earlier background-throttled timing run was discarded.

Changes: a field-only 48 MiB/128-entry GPU cache scoped to one discovery audit; deposition simulation reuse across audit sizes; fixed-resolution particle sampling reuse; skip zero-strength warp dependencies during preparation/evaluation; reuse the accepted final audit image. Whole layer bundles deliberately remain outside gallery retention because skipping their evaluation can change shared particle RNG advancement. New tests exercise eviction, nested scopes, failure cleanup, unused warp dependencies, and particle sampling. The GPU fallback test now imports the current module version so its mock adapter and renderer use the same singleton.

Remaining opportunities, in priority order:

- Analytic shapes with flow/curl/displacement/noise coordinate warps fall back to CPU; one sampled program spent about 1.08 seconds in repeated shape fallbacks during initial rendering and pruning. Extend GPU analytic evaluation rather than resampling an already rasterized shape, which changes fine details.
- Exact distance transforms cross GPU/CPU boundaries and remain CPU work. One sampled program spent about 213 ms there. A GPU implementation must preserve current distance semantics; approximate jump flooding needs explicit image-quality validation.
- Pattern rasterization and small structural rasters still use CPU paths. Contour bands/hatching are good shader candidates. Growth/contour topology is a larger algorithmic port, and rasterizing existing geometry is a separate opportunity.
- The 96px audit uses CPU composition even when some inputs are GPU resident. Moving the entire small audit onto GPU could remove readbacks, but must preserve its filtering and pruning decisions.

No shader equations, pruning thresholds, generator policy, or graph-editor connection rules changed in this pass.

## GPU shape warps and exact distance transforms

Open `/benchmarks/gpu/warp-distance.html` using the existing benchmark server. It checks 46 distance cases (including empty/full images, sparse sites, boundaries, odd dimensions, and thresholds between Float32 values) and 15 warped shapes at 192/420/900px. Results can be downloaded from the page. `warp-distance-results.json` records the checked run; `passed` requires distance error below 2e-7, shape RMS below 0.0002, fewer than 0.01% of shape texels differing by 0.01, and no backend error.

Noise, displacement, curl, and flow warps now evaluate the analytic shape directly in the GPU fragment shader using the same coordinate-map implementation as image deformation. Scalar drivers remain resident; frozen velocity data is uploaded for flow warps. The signed distance transform uses exact vertical nearest-site scans followed by a hierarchy of column minima to prune horizontal searches. Boundaries do not wrap; homogeneous images retain the legacy sqrt(2) distance, and half-pixel offsets/signs match the CPU definition. There is no approximate jump-flooding step. Float32 shader arithmetic still differs slightly from JS double arithmetic.

Warm kernel measurements in the initial validation run: 420px distance transforms took 4–8 ms versus 31–39 ms CPU; 900px took 14–29 ms versus 159–191 ms. 420px shape warps took 4–8 ms versus 188–694 ms CPU, depending on warp/chain. These include kernel readback; resident consumers avoid that readback. Shape comparisons reuse frozen driver simulations evaluated for the CPU reference. First-use shader compilation cost roughly 100–300 ms in that run; do not interpret warm timings as startup latency or cross-device guarantees.

The 18-artwork comparison against commit `6f26b5755c3009881fdf8980525cac42e26bc121` is in `warp-distance-gallery-results.json`: all pruning decisions match, and initial/final 420px images differ by at most one byte level. The slowest sampled artwork improved from 622.5 to 236.1 ms initial rendering and 986.4 to 584.0 ms pruning. Four native 900px comparisons are in `warp-distance-native-results.json`; all pruning decisions match. The worst image RMS was 0.051 byte levels, with two individual channels differing by more than eight levels (maximum 64). Keeping upstream geometry resident can change isolated threshold classifications compared with the old CPU raster boundary. This is near-equivalence, not bitwise equivalence. Initial render times for those four native cases changed from 2082/420/272/422 ms to 315/126/73/57 ms.

To reproduce the full-artwork comparison, extract that baseline commit's `art-gallery/dist/` into a temporary directory, launch `python3 art-gallery/benchmarks/gpu/serve.py --baseline /absolute/path/to/baseline/dist`, and open `/benchmarks/gpu/warp-distance-gallery.html`. Choose 420 for all 18 fixtures or 900 for the four targeted native cases. The page downloads its result JSON. Baseline and candidate import tags are pinned to the revisions used here.
