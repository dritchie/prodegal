# Title retrieval study

> **Current title database:** The rebuilt 1,000-image bank lives in `dist/title-bank/`; see [expanded/README.md](expanded/README.md). This document and the 96-image data below preserve the original retrieval experiment. Its earlier title style was superseded by the user-approved abstract direction.

This experiment is separate from production naming. It never changes existing names, prompt settings, favorites or feedback.

## Dataset and corpus

144 unfiltered draws from `dist/guided-generation.js`: `finishRun(createRun(seed))`, then `compileRun`, rendered with the gallery renderer at 256 px. The 96 bank seeds are 721001–721032, 722001–722032 and 723001–723032. The 48 heldout seeds are 729001–729048. Every image and full program is retained under `dist/title-retrieval/`; image hashes and source hashes are recorded. This is a naming study, not a generator search or generator modification.

The assistant visually inspected each bank image and followed the three saved default prompts in `dist/title-settings.js`. For every image it authored one factual observation, three explicit creative associations, and extrapolated to 64 complete 1–5 word title phrases. These are authored content artifacts, not private reasoning. Three bounded authoring shards are in `corpus/`. No runtime VLM, combinatorial grammar, clause recombination or word substitution produces the bank. The build removes case-insensitive duplicate titles across shards, normalizing apostrophes. Final counts are in `dist/title-retrieval/titles.json`.

All titles belonging to a source image share that image's retrieval vector. Thus thousands of titles represent **96 visual anchors**, not thousands of independent semantic descriptions. Titles are loosely connected poetic alternatives; not every alternative is equally well grounded. The bank needs human taste review before production adoption.

## Retrieval

- **Fixed features:** pure JavaScript at 64 px; saturation-weighted 12-bin hue, 8-bin luma, 4-bin saturation, 4×4 spatial luma, 8-bin edge orientation, and ten global measures. Fixed weighted RMS distance. No learned parameters or tuning on the test set.
- **Image embeddings:** SigLIP 2 base patch16/224, ONNX revision `dedd1e35000301332db9d8d769b3c0f9d5af72ad`, Transformers.js 4.3.2. One image encoder only; normalized cosine distance to 96 precomputed exemplar vectors. No text encoder or decoder is loaded. This is image-to-image exemplar retrieval, not image-to-title text similarity.
- **Control:** deterministic random exemplar ranking.

Each returns one title from each of the top three distinct sources, using exactly the same query/source hash. Primary evaluation uses the first proposal, not cherry-picked best-of-three. The build also records sequential selection with exact-title suppression. No wording-diversity heuristic changes source ranking.

## Reproduction

Run from repository root:

```sh
python3 art-gallery/benchmarks/title-retrieval/serve.py
```

Open `http://127.0.0.1:5184/title-retrieval/benchmark.html`. Run fixed features, then GPU, then CPU sequentially (not concurrently). Model/runtime downloads use Hugging Face/jsDelivr; images stay local. Raw results POST to this loopback server only. Each button overwrites its named raw result file; copy retained results first when doing another run. Stop/reload terminates work. The hosted comparison is read-only except browser-local ratings; the timing page is intended for the local benchmark server.

The feature benchmark uses ten passes across all 48 test images. Embeddings encode all fixtures once to build/query the bank, then run three fresh sequential batch-one passes across the 48 tests. Timings include preprocessing, execution, output readback/normalization and search; exclude PNG fetch/decode. Fixed-feature input already has 64×64 pixels, so canvas downsample/readback is excluded. Raw embedding rows retain separate image decode times. Startup is first-observed session load, not a guaranteed uncached network download. GPU fp16 and CPU q8 compare practical deployments, not an isolated hardware variable. Agreement is measured using each configuration's own bank and query vectors.

```sh
node art-gallery/benchmarks/title-retrieval/build.mjs
node art-gallery/benchmarks/title-retrieval/test.mjs
```

The build requires all three completed shards and GPU/feature results. CPU results are included when present. It writes the bank, vectors, matched comparison and shuffled `blind.json` plus a separate `blind-key.json`. Review every test image and first title under the frozen rubric in `protocol.json` before looking at the key. Save ratings keyed by seed and A/B/C; then reveal identities. Assistant review is subjective, not independent human ground truth, and no model score substitutes for looking at the artworks.

The deployed report lives at `/title-retrieval/`. Source remains uncommitted for review. Model weights are downloaded at benchmark runtime and are not uploaded to the Site.

## Retained result

The completed bank has 6,127 unique titles after 17 cross-shard duplicates were removed. All are 1–5 words, but 5,445 (89%) have four or five words and 50% begin with A/An/The. Each of the three methods produced 48 distinct first titles; feature, embedding and random retrieval used 32, 33 and 36 distinct source exemplars respectively. No assertion of uniform variety across all titles is made.

The blinded assistant review found clear visual connections (fit ≥ 2/3) for 14/48 fixed-feature titles, 31/48 embedding titles and 15/48 random-source titles. Embedding versus feature comparisons: 27 wins, 4 losses, 17 ties. The fixed descriptor is a deliberately untuned baseline with fixed raw-coordinate weights, not a claim about all possible handcrafted feature systems. One deterministic title alternative was evaluated per source/query pair; varying that alternative may change quality scores. Ratings were written in `ratings-blind.json` before decoding identities into `review-decoded.json`. A morning/mourning transcription in one explanatory note was corrected after unblinding without changing its scores; the correction is disclosed in the decoded review.

GPU inference used fp16 on the Apple M1 Max integrated GPU in Chrome: warm median about 53 ms, p95 about 71 ms, with 11.3 s first-observed startup and 186 MB reported vision weights. Fixed-feature extraction plus search took about 1.7 ms median. Final CPU measurements and precision agreement appear in `dist/title-retrieval/results.json`; use the retained machine-readable data for exact statistics. A separate `overhead.html` benchmark measures title JSON parsing, selection and canvas readback. These informational overhead measurements ran while the CPU inference benchmark was active; they are not isolated hardware measurements.

`finish-review.py` assembles the decoded quality review and corpus-diversity findings for the report. It does not rerate images. Model scores never substitute for the explicit image/title review.

Publication retains the already-deployed generator-search report unchanged. Only this naming study, its fixtures and necessary replay data are added; the local 15 GB generator experiment archive is not copied into the publication checkout.

The final CPU/WASM q8 median was 3,396.7 ms (p95 4,341.5 ms), with 94.6 MB reported model files and 7.7 s first-observed load. Its first-source agreement with GPU fp16 was only 21/48 (43.75%); average top-three overlap was 53.47%. Across all 144 identical images, the median cross-configuration embedding cosine was 0.578. This indicates substantial configuration divergence, not a validated interchangeable CPU fallback. The retained quality ratings apply to GPU fp16 only. Quantization, exported weights and execution provider are confounded; this study does not establish which causes the divergence. The published index records its fp16 WebGPU configuration explicitly.
