# Naming model evaluation

These small hand-authored engineering checks are not a general semantic benchmark. Expected choices are subjective. Timings are warm native CPU inference, not browser performance; the exact hardware is recorded in `names-results.json`.

We tested SmolLM2 135M/360M and Qwen2.5 0.5B with Transformers.js 3.8.1, q8 weights, and two CPU threads. Instruction-based ranking and direct generation were unreliable: malformed answers, repeated examples, unrelated choices, or prose instead of titles. Raw outputs are retained in `names-initial-results.json` and `names-results.json`.

Conditional token likelihood performed better. Both Smol models selected the intended candidate on all six development cases with a valid title (`likelihood-results.json`). A cutoff of 6 for 135M also rejected both development cases without a valid title. The cutoff was not tuned on the held-out cases.

On twelve separately written held-out cases, both sizes matched the expected decision in **9/12**. Both preferred familiar but contextually wrong poetry twice and accepted an unrelated administrative title once. The smaller model's median time for three candidates was **179 ms**, versus **248 ms** for 360M. We selected 135M because the larger download did not improve this check. `heldout-135M-results.json` and `heldout-results.json` include scores, mistakes, timings, and eight real grammar batches. Production descriptions were subsequently shortened to dominant themes to bound prompt length; these results capture full-theme descriptions.

Production therefore ranks only typed, ingredient-constrained grammar candidates. It never accepts unconstrained model-generated titles. One rejected batch gets one replacement grammar batch, then a stable fallback. The instruction-ranking/direct-generation implementation is retained only for benchmark comparison.

The real production worker also passed a browser integration check using single-thread WASM and pinned weights: loading the worker/model and scoring the three-candidate development example took about **6.7 seconds**, choosing “The Azure Undertow.” This run includes browser download/startup behavior; it is not a general cold-network timing guarantee.

## Reproduce

Install `@huggingface/transformers@3.8.1` in a separate environment with a supported Node version (Node 22 used here). Set `TRANSFORMERS_MODULE` to its absolute `dist/transformers.node.mjs` path, or install where Node can resolve it. From `art-gallery`:

```
node benchmarks/names.mjs
node benchmarks/likelihood.mjs
node benchmarks/heldout.mjs
MODEL_SIZE=360M node benchmarks/heldout.mjs
```

Scripts write JSON beside themselves; copy the 135M held-out result before running 360M. Downloads are cached in `/tmp/prodegal-model-cache`, outside the repo. `names.mjs` reproduces the example-based prompt comparison; initial zero-shot outputs are retained separately. Production pins `b8a5c0f183b78c55955a5364f610c36668b5e681` of `onnx-community/SmolLM2-135M-Instruct-ONNX`. Benchmark scripts use default model revisions; pin them when comparing future updates.

Sources: [135M model](https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX), [360M model](https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX), [Qwen model](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct), [Transformers.js](https://huggingface.co/docs/transformers.js/v3.8.1/index).

## Rendering profile (2026-12-06)

Run `node benchmarks/rendering.mjs` from `art-gallery`. For a Chrome DevTools CPU profile, run `node --cpu-prof --cpu-prof-dir=/tmp benchmarks/rendering.mjs`. The workload uses deterministic genomes, unique hybrid IDs, shared parent caches between methods, and isolated renderer module instances for an identical-genome cold resolution comparison. `rendering-results.json` records one sampled run on arm64 / Node 18.7.0. These are CPU kernel timings, not browser queueing, worker transfer, canvas, or naming-model measurements; timing variance and JIT warmup apply.

Source previews at 420 pixels took 516–3206 ms. The same cold mask hybrid took 3960 ms at 64 pixels and 3785 ms at 420 pixels: `renderHybrid` evaluates its graph at 512 pixels in either case. Warm completed-bundle output took 9–13 ms; that does not measure recomputation or animation. Sampling attributed 19.1% of self time to bilinear sampling, 14.0% to reaction diffusion, 13.2% to structural callbacks, and 5.1% to garbage collection. Profile percentages describe this workload, not every possible genome.

The artwork renderer is CPU JavaScript in two workers, followed by Canvas2D pixel upload. The separate naming model uses WebGPU. Performance opportunities, in recommended order:

1. Reuse the ordinary root evaluation from `auditHybrid` in `chooseAudited`: currently each candidate is composed three times for ablation plus once again for its descriptor. This removes one of four root evaluations (not 25% of total application time). Distribute independent candidate groups across workers; the current whole audit batch occupies one worker.
2. Retain source field/simulation context with cached parent color. `baseBundle` currently renders the source, then builds a fresh context to reconstruct height, flow, and chemistry; those fields can repeat expensive simulations. Share resolution-independent simulations between audit, preview, and native export with bounded memory. The six-bundle cache is insertion-ordered: reads do not refresh recency despite its LRU comment, and 96/512 bundles compete for capacity.
3. Add an explicit preview-quality resolution policy. Graph compositing and parent rasterization should respond to preview size. Preserve the reference path for saved artwork comparisons: field normalization, stochastic strokes, and simulation detail can change appearance when resolution changes. Merely reducing final canvas dimensions saves almost no work today.
4. Port regular grids to WebGPU compute: reaction diffusion, pressure projection/advection, field evaluation, masks, composition, and postprocessing. Keep intermediate textures/buffers on the GPU. Geometry generation may initially remain on the CPU. Cold simulation convergence and candidate selection need separate latency budgets from steady-state frames.
5. CPU fallback: precompute stencil neighbors/feed values, eliminate per-cell closures and temporary arrays, optimize sampling with boundary-equivalence checks, and use a spatial neighbor index for differential growth's all-pairs repulsion. Measure each change against deterministic pixel/field baselines.

This profiling change does not alter or deploy the application renderer. No GPU speedup or 30 fps cold-generation claim has been measured.

## CPU preview optimizations (2026-12-06)

`rendering-optimization-results.json` records a sequential before/after run, with every scenario in a fresh Node process. Reproduce with `node benchmarks/rendering-comparison.mjs /absolute/path/to/art-gallery` for each checkout. Unlike the earlier mixed-cache workload, both 64- and 420-pixel timings start cold with identical genomes.

| Scenario | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Cold 64px hybrid | 4564 ms | 2073 ms | 55% |
| Cold 420px hybrid | 4594 ms | 2940 ms | 36% |
| Audit/select 12 candidates | 16429 ms | 10653 ms | 35% |
| Cold native 256px fixture | 2429 ms | 2470 ms | approximately unchanged |

These are single-run CPU measurements, not promised browser latency. Preview pixels and selection can change with lower parent raster resolution. The native fixture's SHA-256 matches exactly before/after. The full suite covers native 900/1600 resolution and all hybrid operators. Browser QA verified a twelve-card gallery and a completed 900px hybrid detail image. The changes reuse an audit root render, retain bounded parent contexts and simulations, refresh cache recency, and render preview graphs at their requested size. Source simulations retain their iteration counts. No WebGPU refactor is included.
