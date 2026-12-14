# Expanded title bank

This replaces the creative content direction of the original naming experiment. Historical benchmark results and existing favorite names are retained. The main gallery now uses this bank for automatic embedding-based naming; see Production runtime indexes below.

## Sampling

Exactly 1,000 new procedural images, seeds 830001–831000, rendered at 256 px with the existing CPU reference renderer. The first 800 are unfiltered `finishRun(createRun(seed))` draws from the current default prior. The remaining 200 cycle across the 18 available source types and five appearance modes, with other decisions sampled normally. There is no aesthetic ranking, filtering, mutation search, or generator change. Every draw and replay program is retained. This is a coverage-enriched collection, not a claim of exhaustive or user-personalized coverage.

The manifests record full generation choices, PNG and recipe SHA-256 values, and rendering time. The published manifest records generator/renderer source hashes. Uniqueness of PNG hashes only establishes no byte-identical images; it does not establish perceptual diversity.

## Authorship

The user explicitly authorized three parallel authors and 16 titles per image. Each author visually inspects labeled contact sheets and writes a factual observation and 16 complete alternatives per image. No procedural grammar or word-substitution expansion generates titles. Style follows `../title-style-brief.md` and the user's approval of all fourth-pass revisions. The previous reviewed titles remain available as reference.

Authored rows are written incrementally to `corpus/a.jsonl`, `b.jsonl`, and `c.jsonl`. Image groups retain authorship shard provenance. Global normalized duplicates are reported by the build and must be replaced by authored alternatives before finalization. Textual uniqueness is not proof of conceptual variety or quality. Human review of the new corpus remains valuable; previous approval established direction, not individual approval of every new title.

## Retrieval artifacts

The index includes the same fixed visual features used in the historical comparison and normalized 768-dimensional SigLIP 2 image embeddings. Configuration is pinned in `dist/title-bank/index-worker.js`: WebGPU fp16 and the same model revision as the earlier study. All 16 titles for an image share its image vector; this is image-to-image exemplar retrieval, not text embedding retrieval. No title-specific semantic score is claimed. CPU q8 vectors must not be mixed with this index.

Run `python3 art-gallery/benchmarks/title-retrieval/expanded/serve.py`, open `http://127.0.0.1:5187/title-bank/build-index.html`, and click Build image index. The model runs locally; weights/runtime are downloaded from Hugging Face/jsDelivr. The page saves checkpoints to a loopback-only endpoint. This preparation server is not needed for reviewing the finished bank on port 5173.

## Build and validate

From repository root:

```
node art-gallery/benchmarks/title-retrieval/expanded/build.mjs
node art-gallery/benchmarks/title-retrieval/expanded/check.mjs
```

`--partial` writes a clearly marked in-progress review without requiring the full corpus; final builds require 1,000 groups and no normalized duplicate titles. Final validation checks 16,000 titles and exact image/recipe hashes and vector alignment.

Review at http://localhost:5173/title-bank/. The gallery's existing local server serves the finished files. No Private Site deployment is performed.

The browser index stores embeddings as little-endian float32 in `embeddings.f32` (3,072,000 bytes) and keeps source alignment plus fixed descriptors in `bank-vectors.json` (about 1.1 MB). The full raw encoding result remains in this benchmark directory. This is storage compaction of the same WebGPU embeddings, not a change to the encoder or a CPU quantization fallback.

`/title-bank/match.html` offers an exploratory comparison of the two retrieval methods on the 48 historical test artworks (none are new-bank source seeds). It displays three nearest source images and each source's 16 title alternatives. Individual query timings exclude image decode and initial model/index loading, and are not a replacement for the controlled historical benchmark.

## Exact-search timing

`http://localhost:5173/title-bank/search-speed.html` measures exact cosine scoring plus full ranking of all 1,000 source vectors, using 48 cached heldout query embeddings. The recorded Chrome run used two warm-up passes followed by five measured passes (240 searches): median 4.0 ms, p95 7.6 ms. See search-timing.json. This excludes image encoding, decoding and downloads, and ran during corpus preparation; it is not a complete production-latency measurement. At this bank size, exact search is sufficiently small that an approximate index or vector-database dependency is not warranted by these measurements.

## Production runtime indexes

The gallery defaults to the original WebGPU fp16 index. CPU uses the fp32 model and a separate `cpu-bank-vectors.json` / `embeddings-cpu.f32` pair. Cross-precision query vectors must not be searched against the other index: actual runtime checks found large differences between these encodings. The source images and title pools are identical across indexes.

To rebuild the CPU-compatible index, open `/title-bank/build-cpu-index.html` on the gallery's local server, build and download its result, then run `node art-gallery/benchmarks/title-retrieval/expanded/pack-cpu-index.mjs /path/to/prodegal-cpu-index.json`. Source encoding runs on WebGPU in fp32 for practical offline preparation; `/title-bank/runtime-check.html` verifies CPU fp32 queries against the corresponding fp32 GPU references. The check page does not change gallery data.

## Version control and local artifacts

Keep the authored corpus, review feedback, benchmark code/results, production reference PNGs, `titles.json`, `manifest.json`, and both packed runtime indexes in Git. They preserve the reviewed bank and let the gallery run from a fresh checkout. The `dist` directory contains maintained application code and runtime assets; do not ignore it wholesale.

The 1,000 individual replay recipes are preserved byte-for-byte in `replay-programs.json.gz`. Their expanded copies, per-image manifests (already consolidated in `manifest.json`), CSV export, contact sheets, raw embedding JSON (superseded by the packed runtime index), duplicate-check output, and Python caches stay local and are ignored. Cleanup does not delete them.

After a fresh checkout, restore optional recipe downloads, CSV export, and inputs needed for bank validation/building:

```sh
python3 art-gallery/benchmarks/title-retrieval/expanded/restore-artifacts.py
```

This validates every archived recipe against the recorded hash and restores only missing files; it never overwrites existing local artifacts. The raw embedding cache can be rebuilt through the index builder if needed. Model-download directories are separately ignored in the comparison directories.
