# Artwork language v2 reference

From art-gallery/benchmarks/typed-grammar/language, run with Node 22.

```sh
node checks.mjs && node suite.mjs
bash cuda.sh && node report.mjs
```

The second line uses the existing SSH route to Endymion and its frozen CUDA worker. Serve art-gallery/dist and open /graph-language/. Only generated files in cache/ and graph-language/data.json are ignored. Re-run all checks after editing an input. A renderer regression writes its diagnostic report before failing. Other failures may leave the last report in place. Known discrepancies are recorded individually at the end of report.mjs. Any extra changed pixels, larger peak error or mean above the recorded tolerance fails the check.

## Contract

A graph is a topologically ordered array of {form, inputs, params} records. A reference such as 0.field names an earlier index and output. A final art output selects the result. Reuse is allowed. The reference encoder preserves dead code so its representability can be tested. A training system should prune before execution.

```js
import {compile} from './compile.mjs'
import {encode,decode} from './codec.mjs'
const g=[
 {form:'fbm',inputs:{},params:{octaves:12}},
 {form:'applyPalette',inputs:{field:'0.field'},params:{colors:['#000000','#777777','#8e3047','#5bc5bd','#ffffff']}},
 {form:'art',inputs:{color:'1.color'},params:{seed:7}}
]
const tokens=encode(g)
const program=compile(decode(tokens))
```

- spec.mjs derives forms from the editor, individual mapping and warp variants, and the active engine operations. New conditional controls must be considered when updating the editor. activeParameters provides inspector visibility guidance. Inactive values may be stored. The default controls are materialized from editor presets, so freeze the generated spec alongside any future dataset.
- Separate scalar and vector instantiations model generic operators. Named field outputs lower to channel readers. A material or composite produces an image. stage/ applies to that image, art wraps an image in a source program, hybrid/ combines programs, and post/ accepts the whole result. Fold is retained as an engine operation. Repeated mapping steps are sequential operations. compose on a deformation requests a single sampling boundary across adjacent compatible warps.
- Explicit palettes carry the five independent sRGB stops consumed by the engine. Each stop has three bytes. The spelling of hex digits is canonicalized to lower case. Palette design metadata and latent coordinates are outside the rendered graph. Indexed ramps remain available. A colors parameter overrides the index.
- codec.mjs exposes grammar() as a streaming generator. Each yield gives [allowed symbolic tokens, encoder hint]. Provide one allowed token to next(). References are dynamic. Integer domains use bounded offsets. Float64 values use sortable bit patterns with byte-prefix bounds. This deliberately lossless reference has no trained token IDs, empirical masks, or context window. It is an oracle for testing a future compact tokenizer.
- compile.mjs lowers to the shared renderer schema and calls validateProgram. Whole-graph rules such as dependent bounds, shape/profile compatibility, composition depth, stage counts and deformation chains can still reject syntactically complete streams. The inspector defines editable numeric ranges, and the engine remains authoritative for execution. Some editable values are clamped by rendering. Extreme finite bounds are representation tests only.
- sample.mjs exercises the schema with limited recursion and both gallery palette priors. It is a test distribution. Its defaults and probabilities are independent of the allowed tokens. No dataset, optimizer, or production decoder is connected.

## Test boundaries

checks.mjs tests nominal producer/consumer type masks, range refinements, long-distance sharing, conditional controls, whole-graph rejection, palette propagation and pixel sensitivity. Counts for the matrix are type decisions, not separate render calls. suite.mjs exercises every declared output, optional socket subset and parameter slot, plus fixed seeds and regressions. Parameter tests cover enum choices and bounds at the token level. The smaller executable set goes through both renderers. cuda.py compares complete RGB buffers. Results are diagnostic at 192 pixels and do not imply agreement at other resolutions.

Scope is the active editable language and selected engine extensions. This is not an importer for arbitrary archived serialization formats, retired hybrid methods, metadata, or implicit RNG histories. Special aliases are represented through their canonical forms. Same-type inputs can share subgraphs. The suite cannot prove that every combination executes, every parameter changes pixels, or that two engines which agree are both correct.

## Distribution pilot

Run from this directory. Python needs NumPy and Pillow. The CUDA steps require the Endymion environment used above.

```sh
set -e
node distribution-check.mjs
python3 test_acceptance.py
for i in {0..9}; do node pilot.mjs "$i"; done
node pilot.mjs plan
node pilot.mjs 10
python3 select-pilot.py 192 500
python3 select-pilot.py 900 500
bash pilot-cuda.sh 192
bash pilot-cuda.sh 900
node failure-check.mjs
python3 pilot-report.py
```

Serve /grammar-review/ from art-gallery/dist. The statistical pilot is a candidate pool, not an accepted training dataset. The native gallery is a rejection sample. Apply acceptance.accept_render to each successful final native RGB render before emitting a training record. Draw replacements from the same quota. Never reject from a thumbnail, compressed image, graph structure, low contrast, or an aesthetic score. The CUDA script streams the acceptance module and renderer together. It emits only accepted images at 900 px, encoded losslessly. The 192 px benchmark retains all outcomes and has no say in acceptance.

distribution.mjs uses separate distributions over operation families, variants and compatible prior outputs. Each earlier compatible output competes with each feasible constructor family. Root wrappers consume one depth level. Optional inputs use fair coins where depth permits. Recursion is capped at 8 edges and 96 instructions. Supplemental control intervals live in extra. The tail mixture is 50/40/10 with rates 0/5/20 percent per eligible parameter. Outside the central interval a feasible side is chosen uniformly, then a truncated exponential with scale one quarter the interval width (at least one step for integers). Log-marked priors operate in log space. Invalid dependent bounds reject the proposal. A free ramp stop has 5% black, 5% white, 10% arbitrary gray and 80% uniform RGB. Shared colors apply across the whole graph. Material defaults for legacy indices are overridden by explicit stops.

The 500 targeted slots raise the smallest ordinary form counts one at a time. These are occurrence quotas on requested forms. Additional incidental occurrences are possible. The gallery and benchmark use a deterministic shuffled order with every twentieth slot targeted. Pre-filter and post-filter statistics are separate. The original comparison uses fresh draws from grammar.mjs. Engine operation counts include lowering helpers and differ from authored node counts.

## Replaying CUDA channel failures

Both CUDA drivers now stage the local graph.py and compiler.py with the frozen worker's native dependencies in a separate Endymion run directory. The staging script adapts the existing art_kernels module name. It leaves the original worker and checkpoint intact.

With the original pilot jobs, gallery, and result logs still in place, run the following from this directory. The replay compares all prior attempts and checks SHA-256 hashes of the decoded RGB pixels of every published lossless gallery image. The isolated self-channel cases in suite.mjs also run independently of these saved assets.

```sh
node failure-check.mjs --compare
bash stage-worker.sh
bash replay-stages.sh
python3 check-replay.py
```

## Million-graph run

The graph-only run is in ~/prodegal/data/grammar-v2-million on Endymion. Its src directory is a frozen copy of the generator and its JS imports. The remote tmux sessions are grammar-v2-million and verify-grammar-v2. Both exit when done. The status page at /graph-corpus/ reads only aggregate counters mirrored by running python3 corpus-status.py locally from this directory.

For a restart after interruption, from the Endymion run directory with the same Node 22 executable on PATH, run the following in separate shells. The verifier can start once the generator writes graphs/status.json.

```sh
export PATH="$HOME/prodegal/tools/node-v22.16.0-linux-x64/bin:$PATH"
python3 -u src/benchmarks/typed-grammar/language/corpus.py graphs --workers 15
python3 verify-corpus.py graphs
```

The generator checks the frozen configuration and hashes existing completed shards when resuming. A writer lock prevents two generators from claiming the same directory. Do not start another verifier if one is still running. Confirm both graphs/manifest.json and a verified phase in graphs/verification.json before using the dataset.

Each part-NNNN.jsonl.gz holds 1,000 JSON records with zero-based id, seed, target (null for ordinary draws), graph (typed instructions), and g (compiled renderer program). Shards 0000–0949 contain ordinary cases. Shards 0950–0999 target the least frequent instruction forms. Preserve these strata when shuffling and creating splits. No pixels or scores are generated. The separate corpus filter below determines retention. Do not infer acceptance from graph structure.

## Pilot throughput

The throughput test reads the saved 500-graph job-192.gz, never the new corpus. Wait for an idle Endymion and run the commands sequentially from this directory with an isolated worker staged as above. Each script enables a different backend. The numeric first argument chooses the JavaScript CPU process count. The GPU argument uses one sweep of 1, 8, 16, 32 graphs per batch. The PyTorch CPU run uses a process per logical CPU, capped at 16, with intra-op threading disabled.

```sh
bash throughput.sh 16 500 > cache/stage/js-rate.jsonl
bash throughput.sh gpu 1 > cache/stage/gpu-rate.jsonl
bash throughput.sh cpu 500 > cache/stage/cpu-rate.jsonl
python3 throughput-report.py
```

Renderers compare each pixel to its own image's first pixel, channel by channel. These benchmark labels are resolution-specific. Do not use them for admitting or rejecting native training examples.

## Million-graph filter

The final decision for this corpus uses exact RGB equality at 192×192, superseding the native-resolution pilot rule. Keep every nonuniform render. Preserve failures separately for diagnosis. Run bash supervise192.sh alongside filter192.sh and filter192.py in ~/prodegal/data/grammar-v2-million on Endymion. Resume from completed shards with the same command. Keep the original graphs directory intact.

Run python3 filter-status.py locally to mirror the counters and discarded RGB values into the ignored graph-render/data directory. Serve art-gallery/dist and open /graph-render/. The mirror reconnects after SSH interruptions and can be restarted independently.

Run bash refill192.sh concurrently in the same remote directory. It replays committed reports using the frozen src tree. Each discard or failure creates one new ordinary draw or one draw with the original target. The producer writes groups of 1,000 per stratum and flushes smaller tails at the end of each pass. Each refill192/part-*.request records parent IDs and targets. Both jobs resume independently. The filter reads the original million first, then replacement shards in ID order until exactly one million renders survive. Use the target field for splits because replacement shards can be shorter and ordinary shards can follow targeted ones.

## Supplementary keeper gallery

Serve art-gallery/dist on localhost:5173. From benchmarks/typed-grammar/transformer/reward_study run
`~/opt/miniconda3/bin/python3 online/grammar_keepers.py` with Node on PATH and the usual Endymion SSH connection available. Open http://localhost:5173/graph-training/rloo/keeper-e10/?review=grammar in one tab. The local service on port 8789 runs independently of the browser and resumes from disk.

The service fetches checksum-checked accepted shards on demand, renders lossless 900×900 WebPs and fills up to 200 unseen slots. Keep online/grammar_live (shards, manifest, votes, render records) and dist/graph-training/rloo/keeper-e10/grammar-live (images) together. Both directories are local and ignored. Back them up before cleaning generated files. Use the study ID and original graph ID together when joining votes, and check the image SHA-256 against the manifest. Only viewed IDs have labels. This is a separate corpus sample with no classifier training attached.
