# Offline compact-generator search

The current report contains the previous baseline and this cycle's experiments only.
When starting a new cycle, advance BASELINE and FIRST in report_window.py and
set SELECTED to the baseline until a new candidate is chosen. Rebuild using
style_report.py. For publication, run stage_style.py with an empty temporary
output root and then compact.py with the same root. Replace the entire staged
dist/generator-search directory with that output. Never overlay a historical
publication. Shared graph bundles are indexed by original draw ID and contain
only programs referenced by the current report. The historical commands below
document earlier experiments and are not publication steps.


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

### Joint prior search after 227

Use 226 and 227 as the paired starting blocks for single_sweep.py. Runs 245 and 247 adjust the wave profile, then 251 and 258 increase the cell count. Runs 259–263 are one-factor field probability experiments, with a second-block check at 268. They transfer a fraction of one option's base probability to another. A shared random draw keeps unchanged sources on the same seeds. The older fieldWeights table only applies to balanced mode.

For each new library, include a joint probability search alongside structural and parameter edits. From the repository root run the following with the benchmark Python environment and renderer available. Use unused output IDs for new experiments.

    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 264 251 1001
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 266 251 1002
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 267 251 1003 0 4

Arguments are output, control, random seed, optional replication ID and optional restart count. For replication, give the corresponding second-block control and the development output ID as the fourth argument. The seed and prior table are copied from that trial. For a new round, repeat optimization with the updated development control. Keep the inherited prior as a control.

The cross-entropy method samples 256 sets of logits per generation for eight generations, moving toward the best 24. This covers all observed, enabled multi-option categorical decisions and enabled edits. Radial source mass stays fixed. Forced decisions, continuous palette sampling and style routing are separate. Pruning conditions probabilities on the allowed options. The proposal score reweights previous observations and discounts small effective samples. Routing and candidate ranking make this approximation imperfect. Only measured 512-image batches count toward acceptance. Inspect the paired images for hierarchy, negative space, rhythm, edge continuity and tonal separation. Reject repeated motifs or ghosting even if the aggregate score increases. Retain at least 95% of each diversity measure against the starting control and require a positive lower bound after node and library costs on both blocks. Reused seeds limit generalization.

New recipes must pass search_policy.py before scoring. The assembled cohorts are checked again in study(), including inherited and cached graphs. Never merge separately parameterized copies of the same operation or combine a displaced signal with the original. A single displacement is allowed. Run node test_priors.mjs and python -m unittest test_search_policy from this directory.

The joint trials used 20 groups on the library from 251. Replicate 264 with optimize_priors.py --enable 269 258 1001 264. The second-block mean reached 59.075 with 10.248 nodes, but image diversity retained just 92.1% of 227. Retain 258 (251 on development) as the report default. The frozen comparison uses the same two blocks repeatedly, so the paired intervals are descriptive. Run style_report.py to rebuild the report after all trials. The shared library download gives the base grammar. The executable configuration and the option list in the report include the iteration-specific prior overrides.

### Weighted prior objective (after 269)

The runs through 269 used diversity for acceptance only. Their stored configurations preserve those exact draws. Running the optimizer again now uses the joint objective during every cross-entropy update and for the measured finalist. For fixed library size, start with mean ArtiCLIP change less the existing node cost. Add each relative variety change multiplied by 3 for image separation, 3 for graph separation, 2 for color and 1 each for effective style and operation counts. A 1% gain across all five adds 0.10 points. These are initial tradeoffs. Option count is constant within a prior search. For cross-library comparisons the existing library cost still applies.

The screening approximation uses weighted pairs for color, weighted counts for styles and operations, and weighted medians of cached nearest-neighbor distances for images and graphs. Only freshly rendered comparisons recompute the neighborhoods. The effective-sample penalty applies only in screening. Retain the 95% per-axis floor and visual review. Recheck cumulative retention against the original control before promotion.

### Render feedback during prior search

After iteration 269 the optimizer uses matched minibatches inside each cross-entropy run. Steps 2, 4, 6 and 8 each draw 24 new seeds without replacement from the development block. Two proposals share those seeds. The first comparison pairs the highest screening score with a distant elite. Later comparisons pit the current measured winner against the new screening leader. Each paired contest renders 48 images and reuses the 24 corresponding development controls. Intermediate renders are temporary. The search history records seeds, scores, node counts, all five variety ratios, the selected logits and update strength.

Compare measured joint utility on the same seeds. The absolute gap in utility determines the fraction of the proposal mean moved toward the winner, capped at 35%. The final comparison selects the finalist. Small batches are noisy, so the 95% floor applies to cached screening and full validation, while minibatches use the continuous variety terms. Four comparisons cost 192 renders per restart. Multiple restart winners face one additional shared batch. The regular run command evaluates the selected prior on 512 draws after optimization. The second block remains separate.

For a pilot without the full evaluation, call optimize(251, 1001, batch_size=24) from optimize_priors.py in the benchmark environment. The optional sixth command-line argument after the restart count sets the minibatch size. Use a new run ID for a full evaluation. Earlier IDs document older optimizer versions.

### Measured minibatch trials 270–273

Runs 270 and 272 used the same development control (251) and two independent search seeds. Runs 271 and 273 replay those probability tables against 258. The first search reused the complete pilot history. Its two full renders were started from the saved winner. The following commands reproduce the search settings, with new output IDs recommended for reruns.

    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 270 251 1001
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 271 258 1001 270
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 272 251 1002
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 273 258 1002 272

The report shows the joint gain relative to the matching block, including the five weighted variety changes. Keep the original cumulative 95% floor too. The strongest validation estimate was 273 (+0.321), with a small development gain (+0.030). Its visual embedding separation retained 98.0% of 258 and 94.4% of 227. The other replication, 271, met both floors with just +0.059 joint gain. Leave 258 selected. As a sensitivity check, use numpy.random.default_rng(2837) separately per comparison to draw 200 paired subsets of 256 seeds without replacement within each draw. Recompute the full utility including neighborhoods on each subset. The fractions positive were 60%, 55.5%, 57% and 92.5% respectively. Overlapping subsets measure sensitivity within the reused blocks, not independent replication.

The staged Site stores the same WebP bytes together by source run to reduce archive overhead. For hosted batch rows with a slice, read that image file starting at the first slice value for the number of bytes in the second. Local builds retain individual WebPs.

### Variable cell counts (274–296)

Starting from 251 and 258, compare seeded cell density and opposed wave frequencies, coarse and fine terrain, ring spacing and single-pass atmospheric deformations. For cell sources other than flow, 275 and its second-block counterpart 284 use round(52 × (0.72 + 0.56 × u)), where u is a deterministic uniform draw from the cell seed. This replaces the fixed count of 32. No new graph nodes or choices are necessary. On the second block 47 images change, with mean batch score +0.0555 and combined gain +0.0691. The number scoring at least 60 falls by one. Both batches retain more than 95% of the five diversity metrics relative to the controls and original single-pass baseline.

The prior search on 275 uses four matched 24-seed comparisons. The 285 finalist scores higher but loses too much image separation relative to 226. Its replication 286 increases mean graph size by 0.43 nodes compared with 284. The combined validation gain after costs and variety is −0.0011. Leave 284 selected. Five more paired rounds on 275 tested glaze, contour drawing, curved highlights, wave modulation and material-specific cell spacing. None showed a clear additional gain. Keep the historical batches for review.

    python art-gallery/benchmarks/generator-search/single_sweep.py 274 275 276 277 278 279 280 281 282 283 284
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 285 275 1201
    python art-gallery/benchmarks/generator-search/optimize_priors.py --enable 286 284 1201 285
    python art-gallery/benchmarks/generator-search/single_sweep.py 287 288 289 290 291 292 293 294 295 296

In the hosted report, score and statistics downloads now use JSON reconstructed from the same index as the displayed rows. This saves a redundant batch file for each iteration. Preview image bytes remain unchanged.

### Existing-node studies, 297–363

These experiments change only the search sampler. They use the development
and replication seeds of 275 and 284 again. All results are exploratory.
For each partial rewrite, unchanged seeds keep their original image, graph
and score. Rebuild in the following order from the project root using the
same model environment as 284. Use fresh output directories when modifying
an existing experiment, since renderers cache images and descriptors by ID.

    d=art-gallery/benchmarks/generator-search
    python "$d/motif_sweep.py" $(seq 297 324) 331 332 349 350
    python "$d/motif_routes.py"
    python "$d/optimize_priors.py" --enable 335 333 1301
    python "$d/optimize_priors.py" --enable 336 334 1301 335
    python "$d/motif_sweep.py" $(seq 337 348)
    python "$d/optimize_priors.py" --enable 353 351 1302
    python "$d/optimize_priors.py" --enable 354 352 1302 353
    python "$d/motif_sweep.py" $(seq 355 363)
    python "$d/style_report.py"
    node "$d/test_motifs.mjs"
    node "$d/check_style.mjs" $(seq 297 363)

351 and 352 retain the inherited probabilities. A seed hash selects cell
boundaries for half the eligible cellular sources. Tile paths drive a
distance relief. A quarter of eligible waves and gyroids are displaced
by a separate cellular gradient with no original field blended back in.
These three routes are disjoint. The fraction for refraction was chosen
on development seeds from 15%, 25%, 40% and 60%. Their actual frequencies
vary across blocks.

The cell mode changes a parameter. Tile relief and refraction each add
one construction. The net score deducts twice the positive log2 change in
mean nodes and the log2 change in option count. The combined gain also
weights relative changes in image, graph, color, style and operation
diversity by 3, 3, 2, 1 and 1. Require at least 95% retention per axis
against both the immediate reference and 226 or 227. The paired bootstrap
interval covers the net score before adding variety. Review matched images
for contrast, spacing, legibility and coherence before choosing a library.

### Fiber, Julia, trail and chemistry studies, 364–386

364–380 change source parameters with the existing operations. The reference
is 351 for development and 352 for replication. No new options are charged
for changing numbers. 381 tests joint probability optimization on 365.
382–385 route the complete paired results by style or seed hash, retaining
all the inherited routing rules. Those routing choices are exploratory.

    d=art-gallery/benchmarks/generator-search
    python "$d/motif_sweep.py" $(seq 364 380)
    python "$d/optimize_priors.py" --enable 381 365 1401
    python "$d/optimize_priors.py" --enable 386 372 1401 381
    python "$d/motif_routes.py"
    python "$d/fiber_audit.py" "$(mktemp -d)"
    python "$d/style_report.py"
    node "$d/test_motifs.mjs"
    node "$d/check_style.mjs" $(seq 364 386)

The separate fiber study forces Gabor on 96 fresh seeds starting at 9197811,
holding each pair's choices and node counts fixed. Open fiber-study.html in
the temporary output directory. The broad option raises the mean from
56.79 to 59.10 but median nearest-neighbor image distance across all 96
drops from 0.1166 to 0.0886. Selecting the broad setting on 72 seeds using
the same hash as 385 restores it to 0.1141 and gains 1.50 points. This
fraction was chosen after comparing several rates on those same pairs.

Research references
- https://graphics.cs.kuleuven.be/publications/LLD11IGN/LLD11IGN_paper.pdf
- https://www.juliasets.dk/Pictures_of_Julia_and_Mandelbrot_sets.htm
- https://ww.mrob.com/pub/comp/xmorphia/F260/F260-k570.html
- https://ics-websites.science.uu.nl/docs/vakken/b2nb/stuff/Influences%20on%20the%20formation%20and%20evolution%20of%20Physarum%20Polycephalum%20inspired%20emergent%20transport%20networks%20-%20J.%20Jones%20-%202011.pdf

### Fixed priors, iterations 387–454

Prior optimization is paused by default. Only the historical replay commands
above explicitly opt in. The surface sweep inherits all selection probabilities
from 351 and 352. The materials, light and simulation parameters are fixed
per trial. Gyroid deformation adds one construction and a graph node. The
other trials retune existing nodes. An identical output counts as unchanged,
including the velocity setting in 407 that had no connected flow.

    d=art-gallery/benchmarks/generator-search
    python "$d/motif_sweep.py" $(seq 387 414) 417 $(seq 420 445) $(seq 448 454)
    python "$d/motif_routes.py"
    python "$d/style_report.py"
    node "$d/check_style.mjs" $(seq 387 454)
    python "$d/surface_audit.py" /tmp/new-surface-study 447

For the last command use a fresh output directory. The audit generates 512
unfiltered controls from seed 12893001. It replays only the two disjoint
parameter edits on eligible programs, runs the blend guards, measures actual
images, and merges unchanged controls by seed. The trial folder contains
comparison.json and a standalone pairs.html. The second argument identifies
a combination with the same inherited recipe as 352 and just the structure
and lightShape edits. The experiment uses the archived compiler for replay.
It does not generate, reweight or tune priors.

447 is the report default. Its sibling 446 is the development version.
The fresh 512-seed check of 447 raised mean ArtiCLIP from 58.3240 to
58.4485. The paired bootstrap interval for net gain was +0.045 to +0.223.
All 41 altered graphs kept their node counts. Image separation fell 1.83%
and color separation fell 0.38%, leaving +0.062 after variety penalties.
Scores rose for 27 of the changed draws. Inspect the shadows on dark cells
and the occasional abrupt highlights on otherwise smooth surfaces.

### Search from 447 toward a mean of 60 (455–538)

Keep prior tuning disabled. The two 512-seed blocks start at 4150001
(development, control 446) and 9360001 (replication, control 447).
Run motif_sweep.py for individual edits and motif_routes.py for their
combinations in iteration order. Rebuild with style_report.py, then run
node art-gallery/benchmarks/generator-search/check_motifs.mjs from the
repository root to verify every new draw against its parent.

535 and 536 are the same recipe on the two blocks. Apply selective shading,
refract bare rings, retain a quarter of eligible light grounds, broaden
highlights and restrict broad facets on mixed relief to terrain. This keeps
waves continuous. The means rose from 58.67 to 59.75 and 59.22 to 60.06.
The extra terrain edit alone is less certain than the combined improvement.

For the third block run surface_audit.py DIR 503 447 15163001, then
surface_audit.py DIR 534 --prepared and surface_audit.py DIR 536 --prepared.
The same seeds informed selection. Treat this comparison as exploratory.
534 retained only 94.55% of image variety here. Look for broken stripes,
hard edges replacing gradients and lost shadow detail when comparing pairs.

### Selective ridges from 536 (539–566)

The 535 and 536 controls use the same recipe on different seed blocks.
Run motif_sweep.py 539 through 548, motif_routes.py for the restricted
families, then motif_sweep.py 555 through 564. Rebuild with style_report.py.
The selected pair 553 and 554 adds one ridge before shallow lighting on
unmasked mixed pigment in six families. The remaining sources keep their
existing treatment. Full coverage makes very different images look metallic.
The five hatch trials only change parameters on one existing operation.

Reproduce the unused block with surface_audit.py DIR 554 536 17329001
using a new directory. Inspect pairs.html there for all changed seeds.

### Five aesthetic categories (567–580)

Run from the repository root with the generator-search benchmark directory
on PYTHONPATH. The five treatments in motif_sweep.py share the same
eligible wave and gyroid fields. The last four trials replay subsets via
motif_routes.py, retaining the black canvas simplification. Run style_report.py
then check_motifs.mjs. To rank tested pairs after building the report run

    python art-gallery/benchmarks/generator-search/aesthetics.py 567,571 568,572 569,573 570,574 575,576 577,578 579,580

aesthetic-reference.json freezes calibrate(study(553)+study(554)).
Never refit it for individual candidates. Membership uses only the rendered RGB image. See style_encoder.py for
the pinned SigLIP 2 checkpoint and the three phrases for each style.
Use torch, torchvision, transformers, sentencepiece and Pillow in the
benchmark environment. Populate the local checkpoint once with

    HF_HOME=/private/tmp/prodegal-aesthetic/hf python -c 'from style_encoder import MODEL,REVISION; from transformers import AutoModel,AutoProcessor; [c.from_pretrained(MODEL, revision=REVISION) for c in (AutoProcessor,AutoModel)]'

Scoring runs offline. The SQLite cache under PRODEGAL_STYLE_CACHE
(default /private/tmp/prodegal-aesthetic/styles) stores image embeddings
by model revision and file digest. The text cache key also includes prompt
wording. Prompt or model changes require explicitly rebuilding the reference

    python -c 'from aesthetics import *; from style_report import study; REFERENCE.write_text(json.dumps(calibrate(study(553)+study(554)),indent=2)+chr(10))'

Normalize each text vector, average by style and normalize again.
Use the learned model scale, unit image vectors and a five-way softmax.
The common logit bias cancels. These are relative memberships across
the five alternatives, not independent sigmoid outputs or calibrated
probabilities. The score distribution calibration below is separate.

Within-style scores blend five z-scores by membership. Multiply their mean
by the reference raw standard deviation for comparable cost units. Add
three times the change in normalized Shannon entropy (equal weight to
the whole batch and the top fifth by within-style score). Keep the
existing variety weights, graph and library costs. For comparisons with
archived controls, discount pixel-identical black ground cleanups on both
sides. Require positive gain on both seed blocks and 95% retention of each
variety measure against both the paired and long-term controls. Scores
rank candidates for visual inspection. They do not establish visual quality.

### Medium comparison from 578 (581–614)

The paired controls are 577 and 578. The first ten treatments run on both
blocks via motif_sweep.py 581 through 600. Run medium_search.py to screen
900 combinations of whole source families using saved renders and the frozen
SigLIP 2 encoder, then medium_search.py --save to materialize both finalist
pairs. The first pair emphasizes joint gain. The second emphasizes the four
underrepresented styles. Each pair uses fixed source-family rules. No
classifier or scorer is called when sampling a graph. Five more contour
ground treatments use motif_sweep.py 605 through 614.

Screen each block for a raw mean loss of at most 0.2, a sculptural share
drop of at least two percentage points, and at most one point of additional
sculptural share among the top fifth. Require positive joint gain and at
least 95% of every paired and long-term variety measure on both blocks.
The search blocks inform selection. For an independent comparison use
surface_audit.py DIR 604 578 19437001 with a new directory. Inspect all
changed renders in pairs.html. Report share and leaders in classifier order.

### Composition and pigment trials from 604

Use motif_sweep.py with IDs 615 through 654. Each group of ten uses
five treatments on 603 and repeats them on 604 (same generator, separate
512-seed blocks). These include off-center focal shapes, transported
pigment, alternative treatments of terraces, and broken cell planes.

Run parity_search.py to screen 60,000 deterministic draws of family
assignments, including unchanged families. A nearest-neighbor threshold
check rejects combinations where more than half the image distances
are below the required median. Survivors still get the full variety,
style balance, score and complexity checks described above. Run with
--save to reconstruct 655–660. The first pair came from a preliminary
3,500-draw screen with only the stone drift option, the last two pairs
are the second and first ranked combinations in the larger screen.
These selections use both search blocks. For fresh evaluation use
surface_audit.py DIR 660 604 22313001. Inspect the changed pairs
for legibility, repeated silhouettes, and loss of internal detail.

### Brush and atmosphere trials from 604

Run motif_sweep.py for 661–690 and parity_search.py --pigment to
screen 60,000 samples. Periodic sources can keep their original form,
use moving pigment, or take one of five paper treatments. Cells and
terrain separately test transparent layers, flowing washes, dry brush,
fibers and fluid. Irregular sources test five loaded brush treatments.
At least one new treatment must be active. On each search block,
limit any individual non-sculptural share loss to 0.2 percentage points.
Use --pigment --save to rebuild the shortlisted recipes. Pairs 691–694
are from a preliminary 12,000 draws omitting the last two air and ink
treatments and the opaque brush. Use surface_audit.py DIR 692 604
22313001 and surface_audit.py DIR 694 --prepared to compare on the
same held-out seed block as the preceding experiments. This block
is reused for visual review and does not participate in route search.
695–696 use the best combined score from the larger sample. 697–698
use its sixth-ranked route to examine higher Graphic representation.
The preliminary winner remains in the comparison.

### Brush and framing trials from 692

Run motif_sweep.py for 699–718. The two seed blocks use 691 and 692,
respectively. Each of waves, radial and cells can retain its parent or
take one of five mark treatments. Terrain separately tests five changes
to the translucent foreground or its underlying light. The original
abstraction weights remain fixed. Run parity_search.py --brush for all
1,296 combinations, and add --styles to also test limiting either edit to
graphs originally sampled as texture or relief. These gates read the graph
generator's choices, never the classifier's predictions. Require better
Painterly share overall and among the style-adjusted top fifth, lower
Sculptural share overall, no more than one point additional Sculptural
in the top fifth, and the existing quality and variety floors on both
blocks. Use --brush --save to reconstruct the selected trials.
For independent validation run surface_audit.py DIR 720 692 25251001.
719–720 and 725–726 limit edits to radial patterns. 721–724 came
from the preliminary screen with the first three brush treatments.
727–728 lead the full style-gated screen. 729–730 target a stronger
increase in Painterly share. The same 512 independent seeds are used
for each comparison. For a prepared control use surface_audit.py DIR
TRIAL --prepared. These comparisons are exploratory.

### Wash and print trials from 732

Run motif_sweep.py for iterations 733–762. Each set of five repeats
on both 512-seed search blocks (731 and 732). No new trace flow
strokes are introduced. Use parity_search.py --ink --styles for
wet edges plus printed lines, or --paper for pigment effects on
terraces plus printed lines. Add --graphic to the ink search to
require an increased Graphic share and limit Illustrative loss to
0.3 percentage points. Both searches limit raw score loss to 0.06,
limit additional Sculptural share to 0.3 percentage points and require
combined Graphic and Painterly share to increase. The full score and
paired and cumulative variety floors apply to both blocks. The fast
screen caches nearest distances by disjoint group and checks against
the full calculation. Use --ink --save and --paper --save for the
shortlist. For independent validation run surface_audit.py DIR 764
732 27891001 then use DIR TRIAL --prepared for 766, 768 and 770.
All four comparisons share this block. Inspect the changed pairs
for faded contrast, noisy outlines and loss of negative space.

### Composition replacements from 732

Use motif_sweep.py for 771–820 and 825–834. Each group of five
designs repeats on the second search block. The replacements build
their geometry from the seed, palette and sampled family. They discard
the parent field. Existing node types and prior probabilities stay fixed.
Only eligible slots are replaced, so most draws still come from 732.

Run parity_search.py --structure --styles for the mixed library,
add --no-glow to exclude the luminous background, or --light to
test directed linework on terrain and cells. The three screens share
candidates. Require more combined Graphic and Illustrative membership
and less Sculptural membership, positive joint gain and at least 95%
retention of each variety measure locally and cumulatively on each
block. Exclude repeated vortices, spiky silhouettes and muddy washes.
Use --structure --save for the shortlisted routes, including matched
comparisons with different treatments of the focal area.

Use surface_audit.py DIR 822 732 27891001 then DIR TRIAL --prepared
for 824, 836, 838, 840 and 842. This comparison block is reused from
the last 732 study. It was not used for route scoring. Inspect line
crossings and repeated layouts in pairs.html before making a choice.
