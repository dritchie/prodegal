# Preference-guided generation

New collections and the generation lab share `dist/gallery-generator.js`.
Grammar 7 draws one plan per slot, then edits that graph with the construction
rules in `dist/gallery-prior.js` and `dist/gallery/`. There is no graph pool,
aesthetic model, or ranking pass. The authored rules come from iteration 1174.
Its ranked output frequencies are not a target for the prior. Earlier grammar
versions remain available for history and saved traces.

The initial style draw folds the experiment's explicit appearance mixture and
soft-flow routing into a single categorical prior. Mark and relief choices use
conditional probabilities. Source scale and mark spacing are learnable.
After construction, eligible prints and Wash drawings select one material or
layout using their own conditional prior times the exponential preference
factor. Those terms affect the local decision only. The trace also lists the
deterministic edits applied to the graph.

Each trace records its eligible alternatives, prior and personalized
probabilities, random draws, selected abstractions, and graph construction seed.
The sampler targets `q(t) ∝ p0(t) exp(beta * w·features(t))`. For structural decisions it sums
semantic continuations exactly in log space, memoizing equivalent suffix states
by eligibility and interaction dependencies. Consequently, rewarding a
conditional late choice such as mark spacing can also increase the probability
of the earlier graphic choices that make it available. No
rendering occurs in preference fitting or choice planning. All twelve gallery
slots use the learned distribution. Settings →
Generation exposes preference strength beta (0–10, default 1). It persists
in browser local storage and applies to future collections, including Start
fresh. The lab reads the same setting; traces retain the beta used for sampling.

`dist/guided-preferences.js` fits a zero-centered, regularized pairwise logistic
model. Clicking Next collection records successfully rendered artworks in the
current collection as liked > unmarked > disliked. Every cross-tier pair occurs
once; same-tier pairs supply no ordering. Losses are averaged within a collection
and summed across collections, plus L2 regularization (0.15; three times stronger
for the dense-marks × relief interaction). All-unmarked/all-liked/all-disliked
collections contain no pairwise ordering. Revisiting and advancing from a
collection updates its record instead of duplicating it. Changing past votes
refits the completed-collection observations. Favoriting is independent.

The packed IndexedDB session retains completed feature/label observations and
learned weights under `guidedLearning`, even after the 20 visible rounds roll
off. Start fresh clears them. Existing artworks and favorites are preserved;
older recipes have no semantic trace and are excluded from this learner. Editing
a graph invalidates its trace and removes its old comparison evidence. New guided
recipes bypass discovery pruning so their graph remains faithful to their trace.

Prefix previews use a neutral field, monochrome palette, sparse marks, and flat
surface until those choices are made. The compiler is deterministic for the
construction seed. The lab distinguishes actual sampled choices from forced
branches and keeps temporary weight changes out of shared storage.

Grammar v3 replaces named palettes and discrete grounds with continuous color
parameters and 29 smooth color features. Its library
covers every current canonical language node, all ten deformation modes and all
eleven symmetry modes. Abstractions include in-place source/warp edits and typed
scalar/velocity edge replacements. Black, white and gray grounds are supported
within the continuous prior, with contrasting marks. Saved v1/v2 traces use their
frozen compilers. Palette sampling uses adaptive tempered sequential Monte Carlo
(96 particles, 12 Metropolis moves per stage), an explicit approximation to the
continuous preference-tilted prior. Because color utility is independent of
structure, its normalizer cancels out of structural probabilities. Zero color
weights or beta zero draw exactly from the palette prior. See the generation lab
README for diagnostics, prior support and feedback migration.

Validation: `node --test generation-lab/test.mjs generation-lab/coverage-test.mjs` checks conditional priors,
upstream preference propagation, exact probabilities, reproducibility, three-tier
comparisons, per-collection weighting, reversible feedback, serialization,
temporary overrides, graph-edit invalidation, and CPU rendering across all
abstractions and a fixed seed panel. Browser QA covers gallery rendering,
completion-time learning, shared weights, stepping, graph diagrams, trace replay,
weight overrides, and restoration.

## Previous discovery implementation (retained for editor and compatibility)

The following describes the older two-pass generator, still available to existing
editor/evolution code. It is no longer the gallery's new-collection policy.

### Two-pass procedural discovery

The gallery and graph editor still import `dist/genetics.js`. Its node-aware
implementation now delegates fresh discovery to `dist/composed-generator.js`.
This is a **local experiment awaiting visual feedback**, not an approved deployment.
Saved recipes are unchanged; new collections use the selected generator.

## Structure, then appearance throughout the graph

`buildStructure` chooses a spatial skeleton from terrain, currents, organisms,
geometry, networks, interference, strata, and pigment. These families organize
roles rather than whitelist the whole language. Symmetry is optional, sampled
across all eleven supported modes, and may occur twice with a warp between the
operations. The first pass couples multiple fields through displacement, carving,
difference and mixing. A middle scale can follow the larger field through
displacement, rather than becoming stationary noise. Sparse networks supply
distance fields instead of isolated strokes. Four spatial plans mix continuous
fields with inlays, soft confluences and warped ribbons. Regional plans combine
areas with different detail scales and value ranges; contour detail follows
the inset forms. This supplies compositional hierarchy without making symmetry
more likely.

An optional linework conversion uses the existing scalar backbone: 55% leave it
alone, 25% replace one bounded subtree with a line-producing route, and 20% mix
that route with the original subtree. Choices include isocontours, contour bands,
hatching, flow tracing, growth curves, branches, fractures, tile paths, outlined
shapes and cellular boundaries. Subsequent warps, symmetries and materials still
act on those marks. These are sampling modes, not guarantees about the final
image's style. The existing composition plans and palette distribution remain.

`addAppearance` preserves the first-pass candidate unchanged about 30% of the
time. Otherwise it attempts one or two typed scalar edge rewrites, subject to
a complexity budget. The first pass is already a complete image candidate;
additional material processing is not mandatory. It usually chooses an
interior edge when one exists. Insertions include microrelief, deposition guided
by the upstream form, traced velocity fields, engraved pattern channels,
erosion, coordinate deformation, scalar operations, and image-derived channels.
An internally shaded or combined image can feed luminance/height/edge/distance
back into the scalar graph, before later spatial operations. Velocity edges and
contour inputs are treated explicitly rather than rewritten as generic scalars.

The image outputs receive palette, relief, iridescent, glaze, ink, contour,
filament, or stipple treatments. Supporting layers reuse the underlying form;
local image stages precede later compositing. Finishing effects are optional and
subdued. Terracing is occasional, not the default appearance.

Whole-artwork colors retain the `samplePalette` / `assignPalette` architecture,
but now use authored progressions with bounded perceptual variation, described
in `COLOR-HARMONY.md`. Color stop order is preserved. Embedded saved-artwork
references retain their own colors; ordinary layers and hybrid source nodes
share the new palette. Material responses still transform the input colors.
Iridescence as a main treatment is blended over a palette-colored substrate.

## Vocabulary coverage

Every current canonical operation has a nonzero discovery route. This includes
all source generators, scalar operators, typed vector Add/Mix/Transform,
all ten deformation modes, all eleven symmetry modes, pattern nodes, materials,
effects, routing/compositing nodes, and the three active image-combination nodes
(Shade, Emboss, Multiscale Synthesis). The latter occur in bounded internal image
graphs rather than requiring prior user feedback. Legacy operations are excluded;
renamed aliases use their canonical operations.

`discovery-coverage-test.mjs` compares 1,600 seeded discoveries against the public
source/operator/material/effect/pattern/deformation/hybrid catalogs and the
canonical routing operations. It also checks typed variants and serialization.
This catches vocabulary omissions; it does not claim that every sample is good.

The evolution depth budget is eighteen so that a composed motif survives mutation.
Crossover preserves an untouched recipient layer even when a parent has only
one layer. The existing growth-input geometry checks still repair unaffordable
initial contour connections.

## Visual review

`benchmarks/generator-review/` contains a reproducible CPU contact-sheet renderer
and a browser-rendered review gallery. See its README for commands. The review
freezes consecutive seeds and retains all results, with before/after comparison,
recipe inspection, likes/dislikes, notes, and feedback export. Rendering uses
WebGL2 when available and records diagnostics. It does not alter gallery votes,
favorites, or the hosted Site.

Early experiments simplified the graphs too far, producing flat bands and
contour maps. That direction was rejected. The current pass restores the full
material vocabulary and inserts texture upstream of later transformations.
Visual quality remains subjective; the review gallery is the approval point.

## Sampling policy

`dist/node-sampling.js` contains discovery priors, separate from the renderer's
defaults and the editor's validation limits. Editor limits describe what is
legal; these priors describe what is useful to try automatically.

- For 80% of nodes, perturb a subset of controls near a working configuration
  with a centered triangular distribution. Retain some default values.
- For 20%, explore more of the curated envelope and vary more controls.
- Sample scale-like quantities logarithmically, counts as integers, and enums
  and booleans as actual choices. Zero-valued controls can move away from zero.
- Keep related settings valid: ordered fracture ranges, branch removal distance
  relative to step length, growth spacing/vertex budgets, deposition bounds, and
  wave amplitude totals. Reaction rates start from six known Gray–Scott regimes
  with small paired perturbations, rather than independent broad rectangles.
- Keep resolution and sampling-quality budgets stable (`gpuResolution`, flame
  samples per pixel and burn-in). Iteration and geometry budgets do vary, within
  bounded discovery ranges. These are intentional quality/cost exceptions.

All source controls expanded by `generatorSettings` have either a prior or an
explicit quality-only exception checked by `node-generator-test.mjs`. Branches,
Fracture, noise, fluid, operator, material/pattern, effect, deformation, and hybrid
controls have additional priors. These are tunable artistic defaults, not a
claim that every valid program will be attractive.

## Graph vocabulary

The shared sampling helpers and evolution can use:

- Differential growth initialized from a random circle or extracted contours
  (45% contour initialization when a Growth source is created with inputs).
  Contour recipes include filled shapes, concentric loops, open wave curves,
  and gyroid sections at moderate spatial frequencies.
- Independently optional simulation guides and velocity inputs, and separate
  reaction seed/feed inputs. Inputs use shallow, inexpensive fields to avoid
  multiplying simulation cost through recursive drivers.
- Both noise bases; soft shapes and offset/phase-shifted circular bands;
  independent Branches start, fork, attraction and thickness controls.
- Isocontour, Distance Transform, Normalize, Linear Remap, and scalar Add.
  Add and distance outputs are normalized when generated as general fields.
- Fluid, Gradient, Curl, Direction Field, vector components, vector Add/Mix,
  and transformed velocities. Scalar replacements respect velocity input types.
- Hatching, contour bands, stippling and flow traces as reusable scalar pattern
  channels, as well as the existing material treatment routes.
- Structured spatial transforms with broader geometric parameters; independently
  sampled material, postprocessing, deformation and active hybrid controls.

The base layer is unmasked; subsequent layers provide overlays. Optional
finishing effects leave room for the geometry to remain visible. Palette harmony,
bounded graph depth, candidate diversity and feedback selection remain in place.
Dislikes retain a penalty in exploration slots as well as preference slots.

Hybrid structural growth still uses the renderer's existing guide-based route;
the new initial-contour connection is emitted on ordinary Growth nodes. Retired
hybrid methods and legacy operations are not reintroduced into discovery.

## Discovery pruning

New random artworks selected for the gallery run through `dist/discovery-pruning.js`
in the render worker before their preview is shown. The pass walks backward from
the output: finishing stages, layer compositions, then expression inputs. It tries
removing layers/effects and optional generator inputs, and bypassing scalar or
velocity operations with a compatible input. A rejected removal keeps that node
but does not prevent checking its upstream inputs.

Settings exposes the strict RMS limit (percent), minimum SSIM, and relaxed RMS
limit (percent), with a separate restore-defaults button. Values persist in this
browser and are captured when each discovery is sampled, so changes apply to
new collections without changing in-flight or saved artworks.

With the calibrated defaults, each proposal is accepted when RGB RMS is at most 0.01, or when luminance SSIM
is at least 0.975 and RGB RMS is at most 0.02. The same rule is applied at
96 pixels and at the 420-pixel preview size. SSIM uses non-overlapping 8×8
blocks, population statistics, standard K1=0.01/K2=0.03, and area-weighted
partial edge blocks. It runs only for proposals in the relaxed RMS band;
identical/nearly identical and clearly different proposals need only RMS.
The larger check runs only after the small check passes. Comparisons always use the original image, preventing many
small removals from accumulating excessive change. This is an image-difference
heuristic, not a guarantee of perceptual equivalence at every export resolution.

Edits copy only the changed path: an upstream branch disappears when no surviving
path references it, and shared inputs remain available to their other consumers.
The resulting graph is kept without regrowing branches. Scalar and simulation
results are reused during the pass. Pruning happens after candidate selection;
the unselected pool, saved artworks, mutations, and hybrid audits are unchanged.
The gallery stores the pruned graph, so inspection, later rendering, and exports
all use the same recipe.

## Evolution

Parameter mutation changes one to three controls on a selected node (two nodes
for a parameter-focused mutation), predominantly through local bounded steps.
Occasional resampling can cross into a different regime. It does not perturb
every parameter in every node on every generation. Structural mutations can add,
replace or remove initial contours and supported simulation inputs. Patterns,
effects, transforms and hybrid controls also participate in mutation.

The generator uses the existing recipe format, save/load conversion, and renderer.
Rendering defaults remain unchanged. Pattern raster cache keys now include the
output size, preventing a raster from a different-sized nested evaluation from
being reused during terrace calibration or contour extraction.

## Checks

Run the focused coverage, validity, serialization, mutation, and contour checks:

```sh
node --test node-generator-test.mjs
```

The test checks source-control coverage so that adding an exposed generator
setting requires an explicit sampling decision. For visual tuning, compare a
fixed seed panel using both generator modules; the same seed is reproducible
within each generator, but intentionally produces different recipes across them.

Validation on December 9, 2026 included 1,000 seeded discoveries (163 Growth
nodes, 74 with initial contours, and 135 pattern-channel nodes), seeded
generation/mutation/crossover/hybrid validity and save/load checks, CPU visual
comparisons, and 16 successful WebGL2 previews including four contour-growth
examples. A temporary one-line switch reproduced 60 original discovery,
mutation and hybrid recipes exactly.

The broad suite has four unrelated failures reproduced on the untouched
baseline: audit-reference equality (`audit-preparation-test`), cyclic-input
error wording (`composability-test`), GPU initialization diagnostics
(`gpu-renderer-test`), and the Legacy Fold label assertion
(`hybrid-modularity-test`). Those renderer/viewer behaviors were left alone.
The legacy shading hash test now uses frozen old-generator recipes, so it
continues to test compatibility without depending on the discovery grammar.

## Mixing Board

The board examines visible layers, both inputs of hybrid graphs and final
effects. It offers five chips. Shape carries the form and its coverage mask.
Transform carries coordinate changes. Color carries palettes, grounds, tone
curves and color effects. Lines carries drawing settings. Texture includes
lighting, pigment, surface detail, Stipple, finishing effects and two-input
material recipes. The latter require a recipient with two inputs. A contour
that initializes growth stays with Shape. A displacement driver stays with
its Transform. A dot-density cutoff stays with Stipple.

Each chip contributes one choice and one preference weight for the complete
set of transferable operations in that category. Previously saved per-treatment
selections are ignored. With an active board, the first decision offers every enabled chip or linked
group alongside a fresh composition. The board shares 22% of the initial
probability before preferences. At the default weight of 1.5 and beta of 1,
that becomes about 56%. There are no reserved positions. A partial selection
specifies the required structure. The generator draws open choices such as
field, surface, colors and deformation. Complex selections can retain supporting
layers from the source. Compatible selections can fill other roles later.

Linking every chip starts with the complete artwork. A second complete
artwork can supply lighting through its luminance if the graphs have no
shared nodes and fit the render budget. The prior for this step is 12%
before feedback. A gentle coordinate change varies the framing. Saved
traces store the constructed starting graph without nested histories, so
removing a board item does not break replay.

For later substitutions the generator checks that the recipient has the
required layers and hybrid inputs before offering the chip. It applies the
whole set together or discards the substitution. Earlier individual treatment
draws remain replayable from their recorded choices.
Old mask and material selections map to Shape and Texture. Image input remains
available only for replaying earlier artworks.

Use Group parts, select chips, then Link selected. At substitution time a partial group
competes as one alternative at its first role in the grammar. All its ports must be
available. A successful substitution reserves every member, and validation
failure discards the whole edit. Linking Shape and Transform restores the
donor's exact nesting. Otherwise the standalone transform chain wraps the
recipient layout. Factorization follows recognized operations on the main
path, so transformations internal to auxiliary fields can remain in Shape.
In layered work, shared field references update together to keep strokes,
silhouettes and feathering masks aligned. Beta zero bypasses the board.

Adding a design gives each enabled choice a starting weight of 1.5.
Displaying variants alone never reduces that weight. A Like on the source adds 0.8 and a Dislike subtracts
0.8. A linked choice assigns half to the interaction and divides the rest
among its members. These are the centers of the regularization penalties.
Manual overrides still take precedence. Hatching and contour lines can be
drawn on a suitable plain surface using contrasting ink from its ramp.

A linked draw contributes one feature per component plus an interaction
feature for that specific group to the usual pairwise logistic fit. Its
logit uses their sum. A comparison contributes only once. Shared components
cancel in differences. The prior penalty multipliers are 4 per component
and 2 for the interaction. With an isolated pair that always occurs together,
this assigns half the combined weight to the interaction and one quarter
to each part. That split expresses a prior assumption. Independent reuse
provides evidence to distinguish the effects. Historical terms remain in
the fit after unlinking, but only active terms are exposed to generation
and Settings. Votes and bookmarks never add board entries.

### Checking Mixing Board reachability

Run `node fragment-audit.mjs` from `art-gallery`. It enumerates every
nonempty subset of chips on 600 seeded designs. For each subset it tries
other recipient seeds until one produces a changed, valid, replayable
graph. The test forces the sampling decision while keeping compatibility
and graph validation active. It measures reachability, not how frequently
a group will appear or whether its visual effect is strong.

Contour modulation follows the field it modifies. Outlines shared between
a distance field and a mask update together. An embedded artwork keeps its
own layers and hybrid inputs. New traces replay substitutions in draw order.

### Backgrounds and fills

The atmospheric generator marks the flame as the subject and the overlaid
pigment as the background using layer-level `visualRole` hints. These hints
do not affect rendering. For untagged programs the board recognizes a flame
feathered by its own distance field and an independent threshold-masked
background. Texture carries the background field and its coverage mask.
Shape moves the flame through the existing feathering envelope.

An independent fill painted through a shared silhouette is also Texture.
In this case Shape owns the silhouette mask. The board only transfers these
fields to matching two-layer constructions. Color still owns the palettes.
Texture alone keeps the recipient's separable coordinate mappings. Link
Texture and Transform to restore the donor field and mapping together.
Ambiguous compositions retain the existing node-based interpretation.

### Field interactions

New fresh runs can add one field interaction after fragment substitution.
Eligible single-layer relief and iridescent surfaces keep their original
finish with prior probability 0.70. Structure-guided drawing, a relational
mask and coupled simulation each receive 0.10 before preference weighting.
Drawing transports pigment along distance contours. Relational masks use
absolute field difference. Coupled reaction–diffusion takes its initial
conditions and feed from separate fields. The donor operation is absent
from the substrate, including its nested drivers. The two drawing channels
share one stroke operation, and the chemical mask reads the same simulation
as the pigment. Saved runs without this decision retain their old behavior.

Run `npm run test:guided` for coverage and `node scripts/interaction-review.mjs`
with ImageMagick installed to rebuild the matched previews and programs at
http://localhost:5173/interaction-review/.

### Hybridize

A fresh draw with an empty Mixing Board can build two structures before
marks, symmetry and material. The second has its own seed, source and edit.
The inputs must have disjoint operation sets, even inside readers and masks.
Existing branch passes, embedded image rewrites and later field interactions
are kept separate. Hybrid draws skip source-specific motifs that could
replace the combined structure. The initial probabilities on eligible draws
are 70% single, 10% cross-advection, 10% absolute difference and 10% amplitude
modulation. Feedback adjusts this decision. Earlier traces skip it.

Run `node scripts/hybridize-review.mjs` from art-gallery with ImageMagick to
regenerate the local images and JSON at http://localhost:5173/hybridize-review/.
The single-input control bypasses only the junction, preserving all downstream
choices. The header holds both inputs fixed and varies the junction.

### Mixing Board ownership for combined structures

The board reads the executable fields even when the generation trace is
missing. Shape retains boundaries made by differences and broad or organized
patterns, including concentric rings. Transform carries advection together
with its guide. Internal inversions and secondary deformations remain local
to those structures. For noise modulation only, a cached 48 px CPU sample
compares neighboring variation to overall contrast. A ratio above 0.64
assigns the intact amplitude change to Texture. This is a scale heuristic,
so the split can be ambiguous at the boundary or after strong distortion.
Link Shape, Transform and Texture to carry them together.

Run `node scripts/board-review.mjs` with ImageMagick to rebuild the ten
controlled transfers at http://localhost:5173/board-review/.
