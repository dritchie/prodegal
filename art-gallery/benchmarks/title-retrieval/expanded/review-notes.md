# Expanded-bank review notes

## Source coverage

All 1,000 PNG hashes differ. The set contains 800 ordinary default-prior draws and 200 deliberate coverage draws, 18 source types, and all five appearances. Appearance totals: 215 texture, 212 atmosphere, 201 gradient, 197 relief, 175 graphic. No generator parameters were changed beyond selecting source/appearance for the coverage stratum; no outputs were discarded.

A nearest-neighbor embedding diagnostic found 23 source images with another source above 0.99 cosine. This is not a perceptual duplicate classification. Primary-agent inspection of pairs 614/667, 171/803, 137/253, 256/819 confirms that smooth gradients, blurred cellular fields, and atmospheric texture can remain similar even across 1,000 draws. Some pairs differ in placement or orientation that the embedding discounts. These examples remain in the bank; source-count growth must not be presented as proportional growth in distinct visual concepts. See visual-neighbors.json.

The authors inspect every image in labeled sheets; the primary agent spot-checks images and complete title groups. This division of review is not independent human quality validation. User approval of the fourth-pass direction guides the corpus; the new 16,000 titles are not individually user-approved.

## Editorial checks

Global exact-title checks normalize case, punctuation, apostrophes, and whitespace. Authors replace collisions with new complete titles, rather than automated suffixes or word substitution. Primary-agent samples also identify weak prose and literal shape vocabulary; selected corrections are requested from authors. In particular, image 376's “Agency Under Multiplying Consequence” and image 731's relational jargon were flagged for natural, forceful rephrasing. Stronger source-specific concepts are retained without treating a score increase as aesthetic evidence.

## Browser checks

The bank view supports title/observation/source-number search, source and sampling filters, pagination, full 16-title lists, larger images, and recipe downloads. Search for a known authored title returned its single source; opening the title list exposed all 16 items; the coverage filter returned 200 images. Feature and WebGPU retrieval both returned three distinct source matches for queries outside the new bank. Query timings during active batch work are illustrative only, not a fresh controlled performance benchmark. Historical benchmark results are unchanged.

Source 825 is an almost uniform lavender-gray field. It is retained as a generator edge case, with a factual observation and absence/undifferentiation title alternatives. The primary agent inspected it directly; only this image has 64-pixel luminance standard deviation below 0.0001. Other sparse/soft images have low detail without being flat. No aesthetic claim is inferred from this measurement.

Exact-search-only timing is separately recorded in search-timing.json: 1,000 vectors × 768 dimensions, 240 measured Chrome-worker searches after 96 warm-up searches, median 4.0 ms and p95 7.6 ms. This supports using exhaustive search at the current scale without an approximate-neighbor dependency. It does not measure title quality or end-to-end naming latency.

## Final validation

The final build contains 1,000 authored image groups and 16,000 normalized-unique titles, exactly 16 per image. `check.mjs` passed image/recipe hashes, seed correspondence, sampling counts, and finite normalized embedding/feature alignment. `git diff --check` passed. The local browser shows the complete 16,000-title count; searching seed 831000 finds the final artwork and expanding its list exposes all 16 titles. Retrieval on port 5173 returns three sources with all 48 title alternatives. No automatic naming behavior was changed in the main gallery.

## Gallery integration validation

December 14, 2026: the gallery now uses embedding retrieval by default, with mandatory automatic naming and a model-loading gate before initial display. Verified two 12-artwork collections with complete titles, the CPU/GPU settings control and switching/loading flow, and retention of all 114 local favorites. Existing names survive reload.

A real Qwen request used source 716 and its 16 titles and proposed “Dissonant Fragments Form the Silence”. The proposal appeared with Accept/Reject controls. Rejection left “The Truth Arrives in Different Pieces” unchanged; after reload, the source still had its original 16 titles and did not contain the rejected suggestion. Acceptance and accepted-only pool persistence are covered by the state/UI-handler and library round-trip tests, without accepting a test title into the user's library.

CPU fp32 must use its own index: searching CPU output against the fp16 GPU index produced incompatible results. A fresh GPU fp16 query exactly matched the existing reference. The new fp32 source index was encoded on GPU and tested with all 48 heldout queries on CPU: 48/48 top-1 agreement with matching fp32 references, minimum query cosine 0.99999999997. See cpu-runtime-validation.json. CPU timings in that report include decoding, worker round trips, background scheduling and concurrent activity; they are not a controlled benchmark. The default GPU index and title corpus are unchanged.
