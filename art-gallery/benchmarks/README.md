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
