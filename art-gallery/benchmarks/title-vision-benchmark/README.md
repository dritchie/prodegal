# Matched 4B image-on/image-off benchmark

Review: http://localhost:5173/title-vision-benchmark/
Runner: http://localhost:5173/title-vision-benchmark/generate.html

Same gallery Qwen3.5-4B checkpoint, q4 embedding/decoder and fp16 vision encoder. One shared conditional-generation model instance handles both input types, keeping load state and resident weights constant. Text prompt is the same single-title prompt used by the batching benchmark. Image-on adds the matching source image and uses the gallery's 448×448 resize. Image bytes are preloaded outside timing; timed processing includes decoding/resizing and processor work. The wrapper counts actual encode_image invocations, expected 1 for image-on and 0 for image-off.

24 paired natural-title requests: same .8 temperature/.9 top-p/top-k40/repetition penalty1.08, 32-token cap and first-line/EOS stop. Order alternates across source indices. A fixed 12-token greedy diagnostic on 12 sources reverses pair order, suppresses early EOS with min_new_tokens=12, and omits first-line stopping. This controls output length; it is not a title-quality test. Both paths are separately warmed up before trials.

The natural-title phase completed uninterrupted. The fixed diagnostic hit an unexpected-thinking-marker guard after its first saved response. Unfinished diagnostics were resumed with generated text omitted and only timing/token metadata retained; completed responses were not rerun. The failed attempt is excluded, and additional model loads/warmups are recorded separately. Fixed-budget text is not displayed as a usable title. The prompt still requests non-thinking mode; forcing continuation can produce unrelated special-marker output.

`results.json` preserves natural answers and timing metadata. `summarize.py` verifies all 72 requests, exact prompt hashes, vision call counts, and exactly 12 output tokens for the diagnostic, then writes paired and marginal statistics. Time to first token combines preprocessing, vision encoding and prompt prefill. Do not call it standalone image-encoder time. Natural requests can produce different token lengths; the fixed check complements them.

No model-load/memory-savings comparison is made because the vision weights remain resident in both arms. Gallery rendering, embedding retrieval, UI waits and retries are excluded. This is a matched naming workload rather than a full production flow benchmark. All outputs are uncurated, and production gallery state is unchanged. Work stays local and uncommitted.
