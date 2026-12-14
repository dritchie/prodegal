# Theme-focused prompting pilot

Review: http://localhost:5173/title-prompt-comparison/
Runner: http://localhost:5173/title-prompt-comparison/generate.html

Uses the same 24 source artworks and original sixteen titles as the first Qwen3 0.6B/1.7B comparison. `prepare.py` stores text-only inputs and three templates. The worker compares direct theme-following with a two-step approach: a short explicit theme description, followed by a six-title request supplied with that description plus the original examples. Each model writes its own theme descriptions, without human corrections. These are task outputs, not reasoning traces; thinking is disabled.

Both models use the same pinned weights, runtime, GPU dtype and title sampling parameters as the first study. Theme extraction is greedy with a 128-token limit. Approach order alternates with artwork-number parity. Models run sequentially, 0.6B then 1.7B. Sampling is unseeded, so results are exploratory. Previous-prompt results are referenced from the earlier study and were produced in a different session. There are no retries based on quality or format, no replacement titles, and no production naming changes.

The 1.7B model requires the existing external-data export under `/private/tmp/prodegal-qwen17`, served via the ignored symlink in `dist/title-text-comparison`. See that study’s README and repackaging verification. The static review requires no model files or model loading.

The runner saves incremental results to its own localStorage key, and Download results exports them. Save the completed export as `dist/title-prompt-comparison/results.json`, then run `python3 benchmarks/title-prompt-comparison/validate.py` from art-gallery. Review feedback is stored separately by artwork/model and can be exported. It does not add any titles to the live database.

Quality should be judged by thematic specificity, natural phrasing, coherent ideas and variety. Word frequencies and format counts are diagnostics, not aesthetic scores. Read representative successes and failures before choosing an approach.
