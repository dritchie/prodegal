# Independent single-title prompt comparison

Review: http://localhost:5173/title-style-comparison/
Runner: http://localhost:5173/title-style-comparison/generate.html

Qwen3 1.7B, same pinned weights and WebGPU runtime as the preceding studies. The 24 source artworks and sixteen original titles per artwork are unchanged. Two new prompts: the proposed single-title instruction, and the same instruction plus three concrete style contrasts. Six fresh single-turn conversations per artwork and approach, interleaved by artwork/trial parity. No previous generated candidates are supplied; repeated outputs are deliberately retained. Style contrasts are authored examples clearly separated from thematic references. Both new variants use identical sampling settings and a 64-token output limit.

`prepare.py` writes all 288 exact prompts and their hashes before the run. The browser runner persists each completion individually to its own localStorage key and can resume unfinished jobs. Download the results and save them as `dist/title-style-comparison/results.json`; `validate.py` verifies completeness and prompt identity. Original responses remain unedited; the display strips enclosing quotes/emphasis and a leading list marker only. No quality retries or filters.

The review includes the preferred direct thematic batch prompt from the prior study. That baseline differs in instruction, batch size, token cap and session, so the comparison does not isolate batch size as a causal variable. Feedback is independent of other studies and never changes the live title database. Only the new study directories are changed. All work stays local and uncommitted.

Human review should weigh thematic fit, natural phrasing, implications and variety; duplicate counts are useful operational diagnostics, not complete measures of aesthetic quality. The next model comparison is deferred until the user reviews this experiment: compare the selected prompt with Qwen3.5-4B and Qwen3.5-2B, using text-only inputs/language components.
