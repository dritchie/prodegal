# Qwen language-only comparison

Review: http://localhost:5173/title-model-comparison/
Runner: http://localhost:5173/title-model-comparison/generate.html

Three fresh runs of the selected direct thematic six-title prompt: Qwen3 1.7B, Qwen3.5 2B, Qwen3.5 4B. Same 24 source artworks and original sixteen titles. `inputs.json` stores exact prompts and SHA256 hashes; validation checks them against the selected prior experiment. `models.json` pins revisions and dtype settings. Qwen3 1.7B uses its validated q4f16 export; both Qwen3.5 models use q4 embedding/decoder weights, matching the live gallery’s language-model precision. No gallery source or live title data is changed.

All inference sessions use WebGPU. AutoModelForCausalLM selects text-only sessions for the multimodal Qwen3.5 checkpoints. The worker rejects any loaded vision session, and the saved loaded-file list allows verification that no vision encoder was requested. Inputs contain no images. Thinking is disabled; unexpected thinking markers stop the run without saving that output.

Each model is loaded once, warmed up with an eight-token neutral request, and run sequentially through the sources. Models run in order 1.7B, 4B, 2B. Title generation settings match the selected previous prompt trial. Sampling is unseeded. No quality retries, filtering or replacement outputs. Incremental results are saved in a distinct localStorage key; export the complete JSON to `dist/title-model-comparison/results.json`. Run `validate.py` to verify all 72 batches and runtime metadata.

Runtime reporting includes total request time (template formatting, tokenization, generation and decoding), model generation time alone, output token count and tokens/sec. Per-artwork data and median/range summaries remain visible. Timing excludes loading, a separate warmup, and browser UI work. Report loading/warmup separately: loading is not comparable because localhost files and browser caches differ. Different architectures/precision, token lengths, uncontrolled thermal/GPU conditions and sequential model order limit causal conclusions.

1.7B reuses `/private/tmp/prodegal-qwen17` through the prior ignored symlink. 2B downloads only language files into `/private/tmp/prodegal-qwen35-2` via `download_2b.py`; its ignored symlink is `dist/title-model-comparison/qwen35-2`. `ready.json` prevents loading partial downloads. The 4B checkpoint matches the gallery’s pinned revision and can use its existing browser cache. The report itself needs no model files or weights. Feedback is stored separately and never adds titles to the gallery.

Human review should assess thematic specificity, natural language, strength of ideas and variety. Numerical repetition/format statistics are diagnostics, not aesthetic proof. Changes remain local and uncommitted.
