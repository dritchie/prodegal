# Twelve-title WebGPU benchmark

Review: http://localhost:5173/title-batch-benchmark/
Runner: http://localhost:5173/title-batch-benchmark/generate.html

Qwen3.5 2B and 4B, language-only q4 embeddings/decoder, pinned as in the prior model comparison. True multi-sequence generation uses left-padded independent chat prompts, one original pool of sixteen titles per artwork. The selected direct thematic prompt is minimally adapted from six titles to one title. No generated titles are shared between conversations.

Two groups of twelve sources (the same 24 as the prior trials), with batch sizes 1, 3, 12. Group 1 order: 1→3→12; group 2: 12→3→1. Model order: 2B then 4B. A short single-sequence warmup is excluded. There is no separate warmup per batch shape, so first-use compilation may affect measurements. Two measured groups are an exploratory pilot, not a stable latency distribution.

A custom stopping criterion latches completion independently per sequence at the first nonempty line ending, EOS, or 32-token cap. It records the exact completion text and time at that point. The runtime continues computing a padded batch until all sequences finish; completed sequences are not dynamically removed. Their later tokens are not part of the captured answer. This prevents trailing explanations, not unwanted preambles on the first line. Raw text up to the stop and stop reason are retained. Any explanation as the first line or unfinished capped title must be rejected by production validation.

Total times include prompt formatting, tokenization, model generation, decoding and stopping checks. First-title-ready times describe when a streaming implementation could display the first complete result; the runner saves each chunk at its completion. Excluded: model loading/warmup, artwork rendering, image embedding/retrieval, persistence, retries and UI display. Do not treat these as measured end-to-end gallery latency; GPU contention with drawing/retrieval is untested.

Outputs are uncurated. Quality checks include missing/long/capped outputs, duplicates within each 12-title run, and exact copies of original titles. Novel generation alone does not ensure uniqueness. Production would need a normalized used-title registry, validation and retries/fallbacks. No production naming or gallery state changes are made.

## 0.6B follow-up

Added Qwen3 0.6B (q4f16), pinned to the revision in `models.json`, using the same prompts, sources, stopping criteria, generation settings and six-run schedule. It ran later than the original 2B/4B measurements; those results are preserved verbatim. This is a comparison of available model/runtime configurations, not parameter count in isolation: model generations and quantization formats differ.

0.6B batch three was repeated after an unexpected marker, with invalid answers recorded rather than aborting. Batch twelve raised a memory-access error; a fresh-session second-group attempt stalled and was manually stopped without a timing. Remaining smaller runs completed in another fresh session. Failed attempts are preserved. The batch-three times measure completed inference, not twelve usable titles.
