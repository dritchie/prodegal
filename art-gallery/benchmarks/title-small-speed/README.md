# Small-model speed pilot

Local report: http://localhost:5173/title-small-speed/
Runner: http://localhost:5173/title-small-speed/generate.html

No fine-tuning; no production changes. Same 24 source pools, generation settings, and six-run schedule as the earlier batching comparison. Qwen3.5 0.8B uses its language-only q4 sessions and the non-thinking chat template. SmolLM2 360M is the base model with q4f16 weights; it uses the same prompt followed by `\n\nTitle:` without a chat template. Models and revisions are pinned in models.json. Treat this as a comparison of deployable configurations, not parameter count alone.

Includes prompt preparation, generation, and first-line decoding/stopping. Excludes loading, one neutral single-sequence warmup, rendering, retrieval, validation retries, and UI. First-use batch-shape compilation remains included. Two groups per scheduling mode, unseeded sampling, uncontrolled hardware contention; not confidence intervals. Completed inference does not imply a usable title. Output token lengths are reported because base-model answer lengths can differ substantially. Model loading is recorded separately in raw results.

The runner never changes gallery state. Original prompts and all captured answers remain inspectable in the report. Validate with `python3 art-gallery/benchmarks/title-small-speed/validate.py`.

## Runtime recovery and length control

The original SmolLM2 q4f16 export produced symbol strings in all scheduling modes. Its timings remain diagnostics only. The q4 export at the same pinned revision produced readable language and was measured separately. Run `python3 art-gallery/benchmarks/title-small-speed/download-smol.py` to restore its optional local weights; these files and their symlink are ignored by Git. Its recorded model-loading time excludes that separate download.

`fixed.html` uses the same inputs with greedy decoding and exactly twelve generated tokens per request (`min_new_tokens = max_new_tokens = 12`, newline stopping disabled). Diagnostic text is omitted; timing and token counts remain. This controls output length, not tokenizer segmentation, prompt-wrapper differences or thermal state. Natural and fixed runs are separate sessions. Failed q4f16 results are excluded from the report’s fixed-length comparison.
