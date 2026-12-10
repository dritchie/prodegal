# Procedural generation review

Local-only experiment. Do not deploy until the user has reviewed the examples
and authorized publication. Main repository changes remain uncommitted.

The initial simplified generator was rejected for excessive flat color. The
current implementation uses a structural pass followed by typed, interior
appearance rewrites. All current language nodes are reachable; Legacy nodes
are excluded. Whole-artwork assignment is retained; the palette model now uses authored progressions with bounded perceptual variation. About 30% of discoveries retain the first pass without additional appearance processing.

## Frozen browser gallery

From `art-gallery/`:

```sh
node benchmarks/generator-review/prepare.mjs /absolute/output 1001 96
python3 benchmarks/generator-review/serve.py /absolute/output [port]
```

Open `http://127.0.0.1:5175/review/index.html?render=1` once to render and save all
96 images and their structure-only counterparts with the browser backend.
When it reports completion, use the same URL without `?render=1` for review.
The output directory is then portable: open its `index.html`, or serve it with
any static server. It contains the frozen recipes, PNGs, and renderer diagnostics.
No images are discarded based on their aesthetic quality.

Likes/dislikes and notes save in browser local storage, scoped to the exact
source revision and seed set. Export feedback as JSON to share it in the chat.
The gallery does not touch the application's actual preferences or collections.

## CPU batches

```sh
node benchmarks/generator-review/render.mjs /absolute/output 201 24 320
```

Writes individual PNGs, a contact sheet, recipes, timings, and an HTML report.
These are CPU reference renders; browser simulation results can differ.

## Validation

```sh
node --test composed-generator-test.mjs discovery-coverage-test.mjs node-generator-test.mjs
```

The coverage test uses 1,600 seeds and the language's exported catalogs. It checks
actual emitted recipes, typed vector arithmetic, all deformation/symmetry modes,
internal image combinations, and serialization. Existing renderer tests remain
separate from aesthetic review.

The second review uses a separate output directory and port 5177, preserving the original gallery and its feedback. Revision fingerprints cover the generator and palette implementation.

## Feedback-driven revision

The original feedback had 14 positive votes and 62 negative votes, with the rest
neutral or notes only. The revised sampler addresses value/color progression,
interactions between larger and middle-scale forms, and optional appearance
processing. That frozen review is `composed-2930e0e302c6-4001-96` at local
port 5177: 96 consecutive WebGL2 examples, 36 with the first pass retained.
All 192 images were verified; retained first/final pairs are byte-identical.

Visual review included the original feedback, one representative from each of
25 saved Favorite collections, four CPU trials, and the complete revised batch.
Remaining weaknesses include uniform texture, smooth forms and occasional muddy
material blends. This is a review candidate, not a claim of aesthetic completion.

The full suite exposed the same three baseline failures plus a dislike-selection
regression under the new discovery distribution. Increasing rejection weight
resolved that regression; selection, exploration and composed-generation tests
then passed. Palette and full-language coverage tests also pass. Existing
baseline failures: audit preparation, composability cycle wording, Legacy Fold
label. No deployment or commits were made.


## Third review

The next feedback contained 23 likes and 46 dislikes. Better color was acknowledged,
but many designs remained too simple/uniform. Examples 4016, 4077 and 4085 were
studied directly: connected forms, luminous boundaries and detail following larger
shapes mattered more than raw node count. Radial preferences did not increase
symmetry probabilities.

The next candidate expands to 40 palette designs, including multihue and mixed
neutral/chromatic palettes, and adds regional composition plans. Appearance still
remains optional, with line/particle treatments more locally masked and fewer
secondary overlays. Three CPU batches of 24 consecutive seeds informed iteration.
The new held-out gallery is `composed-417feb34dd74-6001-96`, on port 5178.
It preserves the earlier galleries and their feedback.

All 96 final images were visually inspected in four contact sheets. The browser
completed all 192 first/final PNGs at 420×420 with no reported GPU error; all 23
retained first passes are byte-identical to their final candidates. This batch
has 42 multihue, 23 neutral-and-color, 27 tonal and 4 monochrome palettes;
54 graphs have no Symmetry nodes. Stronger outcomes include the dark linework
of 6020, layered metallic detail of 6028, black/red contours of 6070, and sparse
cyan marks against charcoal in 6091. Weaknesses remain: pale empty regions,
soft cellular fields, noisy surfaces and occasional muddy/pastel combinations.
These observations do not filter or pre-rate the gallery.

The full regression run passed 49 of 53 files, with the three known baseline
failures and a newly exposed pruning failure. A proposed bypass could produce
an unrenderable field and abort the entire pruning pass. Pruning now rejects
failed candidate renders at either audit size and retains the last working
graph; errors rendering the original still propagate. Focused pruning checks
include this behavior as well as deterministic real-graph pruning.


## Fourth review

Feedback on `composed-417feb34dd74-6001-96` contained 38 likes, 44 dislikes,
and one notes-only entry. The requested change is deliberately narrow: retain
the existing generator and occasionally insert line-producing operations. The
smooth-field route remains, and conversions can replace or mix with a subtree.
No new silhouette/placement templates are part of this revision. Palette and
symmetry sampling policies remain unchanged.

The new review is `composed-17b4acb4a3cf-8001-96`, on localhost port 5179.
The linework source catalog includes ten routes; generated graph tests verify
all are sampled alongside the current language coverage. Pattern cache keys
include resolution, fixing invalid cross-resolution raster reuse exposed by
these combinations. A regression test checks mixed-size reuse and terrace
calibration. Supporting filament flow graphs are bounded separately, and the
evolution depth limit accommodates the added conversion nodes.


All 96 final images were visually reviewed. All 192 first/final PNGs are valid
420×420 renders; the browser reported no GPU error, and the 31 retained first
passes match their final candidates byte for byte. The batch contains 28 subtree
conversions, 13 mixed conversions and 55 without the extra conversion. All ten
linework routes occur, and 54 graphs contain no Symmetry nodes. Some images still
look too soft, sparse, or low-contrast; these remain visible for user feedback.

Final full suite: 50 of 53 files pass. The only failures are the three previously
reproduced baseline failures (audit preparation, cycle wording, Legacy Fold
label). No deployment or commits were made.


## Controlled linework parameter comparison

`linework-variation.mjs` is an isolated experiment, not enabled in discovery.
It changes existing line spacing/density/width/opacity controls, retaining graph
connections, scalar sources, palette assignments, materials and symmetry.
`prepare-linework-comparison.mjs <source-gallery> <output>` builds twelve paired
examples selected before rendering: six previously liked and six disliked.
The comparison UI records Before / After / About the same and exports notes.

The frozen experiment is `linework-1c1e2094d4f5-paired-12`, on localhost port 5180.
All 24 PNGs were checked at 420×420 with no GPU error; all twelve before renders
are byte-identical to the corresponding previous gallery images. Tests verify
that only the permitted mark parameters change, parents remain untouched, and
all 96 sampled recipes stay valid.

Visual assessment: spacing is clearer in some contour examples, but many
compositions barely change. The already sparse tracing in 8027 becomes weaker.
This is not sufficient evidence to adopt a general coarsening policy, and the
main generator remains unchanged by this experiment. No deployment or commits.


## Composition-led prototype

`composition-study.mjs` is a separate prototype; it does not replace discovery.
It separates a quiet ground, a primary region carrying existing generated detail,
and a secondary crossing, island or traced accent. Actual alpha controls the
regions, so empty space is not a faint overlay of a full-frame texture. It uses
the current artwork palettes. Local materials are optional; the first-pass view
shows the composition before those materials.

Symmetry is applied to the assembled composition using the source's sampled
modes. Two applications have a deformation between them. This prevents region
masks from accidentally destroying whole-image symmetry. The 24 consecutive
examples (9001–9024) include 12 asymmetric, five single-symmetry, and seven
repeated-symmetry cases. No outline is added around a generic enclosing blob.

Frozen review: `composition-f7c0829272d9-9001-24`, localhost port 5181. All 48 PNGs
were checked at 420×420 with no GPU error. Ten retained first/final pairs are
byte-identical. All final images were visually reviewed. Some regions are still
too empty or soft; this is a test of direction, not an aesthetic success claim.
The prototype's validation covers determinism, serialization, shared palettes,
and full-composition symmetry. Full-language production coverage remains with
the existing generator; this composition prototype is not ready to replace it.
No deployment or commits were made.
