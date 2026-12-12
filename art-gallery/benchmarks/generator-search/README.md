# Offline compact-generator search

The report is `art-gallery/dist/generator-search/`. This experiment searches
candidate generator distributions, not a fixed collection of winning images.
The gallery's active grammar and personal preference state are not modified.
The existing Site hosts the iteration explorer and all executable snapshots.

## Objective and protocol

The frozen normalization reference is the earlier 80-image v6 report (seeds
23101–23180): ArtCLIP mean 45.50251927375793, population SD 7.815582952628742;
log node-count mean 1.9145626611625999, population SD 0.5372777592495507.
Node counts use the graph viewer, including output/material nodes, with shared
expressions deduplicated. The optimization/display objective is

`(score − scoreMean) / scoreSD − lambda * (ln(nodes) − logNodesMean) / logNodesSD`.

The default tradeoff is lambda=0.5; 0.25 and 1.0 are also explored. Reference
statistics never change. A doubling of node count costs about 5.04 raw ArtCLIP
points at lambda=0.5. The protocol and selection record are saved in the report.
The selection rule is highest mean validation objective at lambda=0.5.

All scored images are 512px and use the same original ArtCLIP implementation and
checkpoint as the aesthetic-review experiment. Each batch records checkpoint
SHA256 and repeat/CPU parity checks. No model is trained on validation or final
samples. Validation uses 48 shared seeds (810001–810048); baseline was initially
32 and was extended to 48 before comparison/selection. Those validation scores
are used for development decisions, so the selected winner is audited against
baseline using 128 fresh seeds (910001–910128), with weights frozen beforehand.

## Search space and proposal

`dist/generator-search/source/engine/` freezes the original gallery engine and
v6 abstraction library; `engine-hashes.json` records the files. Library 0 is v6.
Library 1 adds three reusable in-place parameter edits: source scale, simulation
dynamics, and relief lighting. Library 2 additionally retunes mark spacing and
warp amplitudes. All are existing graph-language nodes; the edits add no nodes.
All original abstraction choices retain support through the exploration mixture.

A ridge model predicts normalized ArtCLIP from semantic choices, continuous
palette features, and (from iteration 3) pairwise terms. Features observed in
at least three training samples are eligible; centered columns are scaled by
max(population SD,0.2). Ridge alpha is 12 for main effects, 20 with interactions.
The normalized model is converted back to coefficients on the original features.
In-sample R² is diagnostic only; it is not the evaluation score.

The reusable `source/sampler.mjs` draws complete unrendered plans, compiles and
counts each graph, and selects a random member with probability proportional to
`exp((clip(predictedScoreZ,-2.5,2.5) − lambda*nodeZ)/temperature)`.
This is finite-pool importance resampling, not exact sampling from an analytic
normalized prior. There are 32 candidates (64 in iteration 8). An explicit
20–35% mixture samples directly from the prior. No runtime image scoring is
required by the candidate sampler. User votes are not used in this experiment.
The returned model weights are candidate-prior initialization terms, not changes
to existing personal preference weights.

Symmetry is drawn once from the original prior and shared across each candidate
pool. From iteration 2, membership in the radial-source family is also drawn
once and preserved. This prevents improved scores from being bought simply by
increasing radial frequency. Other families can change probability.

Iterations 5 and 6 use the same fitted predictor to compare complexity penalties.
All training rows are search draws; the original 80 v6 scores initialize training.
The later search reuses all earlier search observations. The final audit is never
added to fitting or candidate selection.

## Reproduce and continue

Use the Python environment and ArtCLIP assets documented in
`../aesthetic-review/README.md`; assets were cached at
`/private/tmp/prodegal-aesthetic`. Run from repository root, sequentially:

```sh
python art-gallery/benchmarks/generator-search/fit.py ITERATION LIBRARY_VERSION USE_INTERACTIONS LAMBDA
python art-gallery/benchmarks/generator-search/run.py CONFIG_JSON OUTPUT_DIRECTORY SEARCH_COUNT VALIDATION_COUNT
python art-gallery/benchmarks/generator-search/summarize.py
```

`run.py` prepares deterministic plans, renders with four independent Node
processes, then scores in a fresh Metal process using `score.py`. It fails rather
than silently falling back to CPU. It records every generated draw. Exact
per-iteration configuration files contain exploration, temperature, pool size,
all learned weights, training count, and library version. The frozen engine,
library, and sampler are directly downloadable from the explorer.

The report publishes all validation images, the first 16 search images, and the
first 32 final-audit images as lossless WebP (decoded pixels verified against the scored PNGs). Preview selection is by index, before scores are
known. All numerical records and all graphs remain downloadable. Full raw search
and audit PNGs are retained locally under `/private/tmp/prodegal-search/raw-images`.
Summarizing moves unneeded web previews out of the published tree, never removes
their statistics. To replay a completed iteration after summarizing, restore its
PNG cache first (or let the renderer regenerate absent images).

The random seed on each row is the sampler seed. The selected graph's internal
seed can differ because a pool contains multiple proposed graphs. Use the sampler
seed, frozen configuration and normalization to reproduce a draw.

## Interpretation

This is a restricted, data-guided search, not proof of a globally optimal grammar
or human aesthetic superiority. ArtCLIP can reward unwanted styles. All versions,
including regressions, remain visible. Source-family counts/entropy and exact PNG
duplicates are coarse diversity diagnostics, not a perceptual-diversity metric.

## Continuation: quality, variety, graph size, library size

`meta_fit.py` fits only `search` rows (plus the initial 80 examples), with
four-fold ridge selection and optional feature selection inside each training
fold. `canonical-v2` removes stored derived features before rebuilding the
requested feature schema. Development seeds are 820001–820064. Repeated use
makes these development comparisons, not an unbiased final evaluation.

`batch.py I:SEARCH:VALIDATION ...` runs preparation, rendering, scoring, diversity
analysis, and a consecutive contact sheet. `continuation.json` records each
round's hypothesis and decision; each iteration stores its own visual review.
The coordinator compares ArtCLIP, node count, library options, and batch variety
rather than letting the scalar score-minus-node objective hide diversity loss.

`diversity.py` computes rendered OKLab color-histogram distances and visual
embedding separation with the aesthetic-score direction removed.
`graph_diversity.mjs` ignores seeds and numeric parameters when comparing graph
structures. Nearest-neighbor comparisons always use the first 48 draws.
Exact definitions are in `diversity-protocol.json`. The 32-image reaction-only diagnostic uses a separate seed set (870001 onward) and is separated from general-purpose comparisons. These diagnostics are not
independent aesthetic judges. Source-family and palette-stratum preservation
constrain the generator distribution, rather than filtering a rendered batch.

Sampler/library versions 3–6 preserve coverage while pruning, test local
mutations, preserve source/palette distributions, and revise existing scale or
material behavior. Configuration flags make revisions explicit. Frozen snapshots
include all active options and learned weights. Rejected alternatives remain
in the report. The live gallery's default generator is unchanged by this study.

`meta_audit.py` verifies frozen candidate configuration hashes and compares
candidates on 192 fresh paired seeds (940001–940192), excluded from fitting.
It reports paired bootstrap intervals for ArtCLIP and graph size and separate
batch-variety diagnostics against both the original prior and previous winner.

Before publishing, run `summarize.py` and `pack_report.py`. Copy the Site into a
separate checkout, then run `stage_report.py CHECKOUT` from this repository.
The staged report publishes the first 8 validation, 2 search and 16 audit images
per iteration, always by sample index. Published WebP pixels remain lossless.
All numeric records are preserved as gzip downloads, and every full graph is
preserved in a per-iteration tar.xz archive. Individual preview graphs remain
available to the graph viewer. The research workspace retains all records;
staging changes only the separate publication checkout to fit the hosting limit.

## Continuation outcome

Twelve coordinator rounds produced 8,480 additional scored draws and considered
1,774,228 graph plans. Including the original experiment, the report contains
10,480 scored draws across 53 iteration records. This excludes the discarded
iteration-41 search batch whose seed schedule overlapped development seeds;
that batch was rerun with disjoint seeds before any subsequent fitting.

The preferred candidate was frozen as iteration 31 before fresh testing.
On 192 fresh seeds: original prior 45.55 ArtCLIP / 7.30 nodes; previous winner
49.48 / 7.03; balanced candidate 51.92 / 5.69. Active library options fall from
165 in the previous winner to 124, retaining all 89 tracked language capabilities.
Against the previous winner, paired bootstrap 95% intervals are +0.93 to +3.99
ArtCLIP points and -2.16 to -0.55 nodes. Full statistics are in
`dist/generator-search/continuation-audit.json` (relative to art-gallery).

Color separation is close to the original prior, but image and graph
nearest-neighbor separation are roughly 14% lower on fresh seeds. This is a
tradeoff, not complete preservation of variety. Repetitive motifs, soft fields,
and generic textures remain. The optional reaction revision (iteration 48)
scores 52.10 at the same node count, with slightly lower image separation; it is
not a proven overall replacement. Both variants are in selected-candidate.zip.

The broad search stopped after multiple distinct changes failed to give a clear
improvement in the combined quality/variety/graph/library balance. Audit scores
were not used for fitting or further generator changes. The live gallery default
is unchanged; this is an offline research report with reproducible candidates.

## Quality and complexity study

Run quality.py with iteration numbers for a summary. Run tradeoff.py with
candidate/baseline pairs such as 64/31 and 67/62. The latter is a separate
192-seed audit starting at 1970001. The generator uses existing nodes and
selects the rendering family before ranking candidate graphs. Iteration 64
scales predictor terms containing color:hue, color:chroma or color:neutral
to 35% and uses a 0.16 sampling penalty. The original per-image display
objective is independent of the batch comparison.

The minimum required gain is twice the positive log2 ratio of mean nodes
plus the positive log2 ratio of discrete options. This judgment weighs graph
complexity twice as heavily as library growth. Each variety ratio must also
reach 0.95. Bootstrap intervals resample matched seeds and recompute the
node cost. Appearance and graph separation use the first 48 draws, so their
ratios can vary substantially. The audit compares 64 against 31 using
iteration records 67 and 62. The old audit and its source hashes describe
the earlier experiment. The new generator is in quality-candidate.zip.

### Expanded paired development

The 512 seeds starting at 4150001 are development data. Keep future confirmation seeds separate. Iteration 81 repeats recipe 64. Iterations 82–84 repeat recipes 76, 79 and 80 respectively. All 512 draws count toward each mean and nearest-neighbor metric. Compare separation only within this cohort because nearest-neighbor distance depends on sample size. Earlier cohorts used the first 48 for separation. The paired bootstrap resamples whole seeds, including unchanged draws, and recomputes node costs.

Run from the repository root with the existing scoring environment and Metal access before summarizing or compressing the raw outputs.

```sh
bench=art-gallery/benchmarks/generator-search
runs=art-gallery/dist/generator-search/iterations
python "$bench/batch.py" 81:0:512
node "$bench/soft-seeds.mjs" "$runs/81/config.json" 512 > /private/tmp/soft512.json
for i in 82 83 84; do
  node "$bench/prepare.mjs" "$runs/$i/config.json" "$runs/$i" 0 512 0 1 /private/tmp/soft512.json
done
python "$bench/expand.py" 82 83 84
```

The optimized replay checks the soft-field seed list against the control and reuses control outputs on unchanged strata. Only eligible draws use new inference. For independent full recomputation use batch.py with 82:0:512 83:0:512 84:0:512 instead. The 192-seed audit (77–78) is a separate comparison with 22 affected pairs.

### Style concentration experiments (84–100)

Run from the repository root. Use the same Python environment, Metal access and checkpoint as the preceding trials. Controls use 512 consecutive seeds starting at 4150001, 5250001 and 6370001. Each seed first samples the prior from 84. A score-independent routing rule in sampler-v9.mjs can then replan that seed with overrides. Programs never need a trained image scorer at runtime. The rules add implementation complexity, while the library keeps its existing 124 discrete options.

- Use the executable configs in the style report replay download. Place each numbered config at iterations/N/config.json under the report. Recompute in a clean experiment tree with the original 84 cache. The render script reuses existing PNGs, so keep separate output folders for different recipes.
- Run style.py 85 86 87 88 89 90, then mix.py, then style.py 93 94 95 96 99 100. Use style_report.py with every number from 84 through 100, then check_style.mjs with 87 92 94 97 98 100. Each script lives in art-gallery/benchmarks/generator-search. The mixture rows are assembled from scored alternatives. A new search can select different parameters, so use the frozen configurations for reproducing a specific comparison.
- Individual substitutions have sparse manifests. The report joins them to the original control by seed. Never use the sparse subset alone as a full evaluation. Reported nodes are counted on final graph descriptors, including any separate branches created by edits. Previews are 224px, scores use 512px.
- Style uses a plan's mark type or its appearance. Operation concentration uses the explicit ops list in style_metrics.py. Count each operation once per graph, normalize by total incidences and use inverse Simpson diversity on each distribution. These are proxies for style. Deform counts coordinate changes, including curl deformations. The separate curl operation also occurs in flow velocity fields.
- The first audit exposed a graph separation failure. Runs 97 and 98 reduce substitution rates after looking at both earlier blocks. Only 99 and 100 independently evaluate this revision. Paired bootstrap intervals describe seed sampling and do not correct development-set selection.

### Field edits (101–113)

The baseline is the iteration 100 generator. Development reuses its recipe on the 512 seeds of iteration 97. A fresh paired audit starts at 7800001 with control 110 and variant 111. Operations run on existing fields after sampling, without using image scores at runtime. Charge each distinct added edit once, including parameter-only options. The selected four cost log2(128/124) points in addition to the existing graph charge.

From the repository root, with the same Metal environment and experiment cache, run refine.py 101 102 103 104 105 106 107 108, then finish_grid.py. The grid uses 176 mixtures with a 97% development floor for each variety measure. It limits shallow curl to at most 75% of eligible smooth fields. Iteration 109 combines existing outputs using a deterministic seed draw. Use batch.py 110:0:512 with the frozen 110 config before running refine.py 111 112 113. Only 111 uses the new control. The two later line experiments are development probes. Run style_report.py and check_style.mjs 109 110 111. The hosted index uses load-report.js and compact.py in the temporary publication checkout.

### Sparse field edits (114–125)

The iteration 111 recipe is reproduced on 512 seeds beginning at 9360001 (114). Development uses the earlier 109 images with current graph counts (115). Rebuild its graph descriptors with graph_diversity.mjs 115 using a manifest of relative program references to study(109). Run detail.py with 116 through 124, then detail_grid.py, then detail.py 125. The grid tests 45 combinations of disjoint substitutions. Each must retain 97% on all five development measures and cannot increase Trace Flow. A combination must have a positive lower paired bootstrap bound relative to the best eligible single substitution to displace it. Development intervals guide selection only. The independent confirmation compares 125 with 114. Complexity cost starts at 128 options and counts each distinct new operation once.

The hosted report stores programs in one compressed dictionary per source iteration. The report and editor select by the original graph ID. Downloading a graph from the report extracts that one JSON program. For reproduction run style_report.py, then check_style.mjs 114 125. Historical seeds prior to removal of redundant composites retain their original recorded choices and counts.

### Parameter sweeps (126–150)

Run tune.py with iteration numbers 126 through 150 in order, then style_report.py and check_style.mjs 137 138. Each test reuses exact unchanged draws in a 512-seed cohort. Compare 137 with 119 on development and 138 with 125 on the second block. Both blocks appeared in earlier research. Intervals are paired bootstrap estimates without multiple-testing correction. Parameter changes reuse the existing library. Soft lighting trials count converted treatments as relief when computing style diversity.

The final five rounds test two settings each against 137 for Gabor carrier frequency, fluid vortices, deposition drops, shape scale and wave modulation. A candidate must retain at least 95% on each variety axis, keep Flow from growing and have a positive lower 95% bound on net gain on both blocks. Trials 149 and 150 check the development winners against 138.

### Structural search (151–220)

Use the same Python environment and repository root as above. Run jumps.py in numeric order for 151–183. Run routing.py for 184–185, then jumps.py for 186–223. Run jump_grid.py with no arguments and again with --follow before style_report.py. Run check_style.mjs 205 206 to compare replayed graphs with the stored outputs. The development block reuses archived 115 selections because pruning changed some historical candidate rankings.

Each structural proposal edits an eligible branch and leaves the remaining seeds unchanged. Test multiple alternatives including deletion, combine disjoint proposals on 512 paired seeds, then replicate promising edits on the second block. The grid recombines cached renders only where their affected seeds do not overlap. Fields are selected by family, never by individual image score. Each active new graph edit adds one library option. Shorter and longer offsets and omitting normalization are parameter changes or simplifications of the same edit. The contour and hatching mask treatments are charged separately.

Compare 205 to 137 and 206 to 138 for the whole change. The five final paired searches were 207–208, 209–210, 211–212, 213–214 and 215–216. Runs 217–221 are second-block checks. Runs 222 and 223 combine the leading follow-up edits. Require a positive lower paired bound after costs on both blocks and at least 95% retention on every variety measure relative to the original block controls. Both blocks have been used repeatedly. These are exploratory intervals, without correction for model selection.

The compressed Site stores each set of choices once in batches/choices.json.gz. The per-iteration download retains scores, node counts and summary statistics. Replay files include the configurations and the results of the routing and combination searches.


### Current search policy

Start new searches from iteration 227 (226 for development). Do not combine a field or mask with a warped copy of itself, including subtraction, other arithmetic and partially transparent blends. A warp used alone is allowed. Apply the same restriction when recombining cached proposals. The historical recipes above document completed experiments. Use the archived replay download to inspect them. New runs reject prohibited recipes before generation and check the actual programs before rendering, including cached images.

Run ablate.py before rebuilding the report. It removes the prohibited edits and tweaks that depend on them from each archived recipe 157–223. It checks each distinct remaining recipe against the original program files, then reuses the corresponding scores. Runs 224 and 225 show the highest net point estimates on the two blocks. The replay ZIP includes all 67 results in ablation.json. The interval included zero, so 156 was retained until the single-pass rule.

### Single-pass marks (226–227)

New searches use the gallery compiler and reject parameter variants of the same operation blended in parallel. Archived comparisons use the frozen compiler to preserve their candidate choices. Run single_pass.py 226 227 to migrate only the changed historical programs. The development set includes one additional fracture field where two Warp outputs had been mixed. Run style_report.py followed by check_style.mjs 226 227. The original graphs remain available in their historical batches.
