# Text-only Qwen title comparison

Open http://localhost:5173/title-text-comparison/ for the review, or `/title-text-comparison/generate.html` to resume an interrupted generation run in the same browser.

`prepare.py` snapshots the original sixteen titles for 24 sources, selected before generation: a seeded ordinary draw for each of 18 source types plus six fixed edge/variety cases. It also creates a contact sheet in `/private/tmp` for inspection. Original images are referenced from the existing title bank; no duplicate bank is created.

Both pinned ONNX exports use Transformers.js 4.3.2, WebGPU q4f16, non-thinking mode, identical prompts and sampling settings. Only text prompts, source numbers and prompt hashes are sent to the model worker. Image pixels, observations and generator parameters are not model inputs. Six titles are requested in a single completion for each source. Outputs are kept without quality retries or editorial replacement. The display removes list markers, outer quotes and standalone emphasis markers only; raw final answers remain available.

The runner saves completed responses incrementally under its own browser localStorage key. Use Download results to export the run, then save the exported JSON as `dist/title-text-comparison/results.json`. The static report does not load model weights. Feedback uses its own localStorage key and an explicit JSON export. It does not change gallery titles, favorites, or accepted-title overlays.

Timings include tokenization-independent model generation and decoding, exclude the initial model load and a separate short warmup. Models run sequentially (0.6B first), with unseeded sampling, and browser/GPU contention is uncontrolled. This is a qualitative pilot, not a statistically controlled performance or aesthetic benchmark. Prefer human assessment of coherence, thematic connection, variety and natural phrasing over numerical proxies.

Changes are served locally only and remain uncommitted.

## Larger-model loading workaround

The original 1.7B monolithic q4f16 ONNX failed session creation twice with `std::bad_alloc`, before any generation. `repackage.py` writes the same graph with external tensor data and validates all 508 initializers plus graph nodes. `repackaging.json` records the source SHA256 and pinned revision. No tensor values or sampling settings changed. The temporary weights live at `/private/tmp/prodegal-qwen17`, linked by `dist/title-text-comparison/local-model`; they are not part of the report or repository. A future rerun needs that temporary model directory restored. Loading time is not comparable across the two models because the successful 1.7B run uses localhost rather than Hugging Face. Failed setup attempts are excluded from timing.
