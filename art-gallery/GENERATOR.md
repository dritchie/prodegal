# Node-aware generation

The gallery and graph viewer import `dist/genetics.js`. This is now a small
switch, rather than the implementation. The default is `genetics-nodes.js`.

To restore the previous generator, change its single export to:

```js
export * from './generator-legacy.js';
```

Change it back to `./genetics-nodes.js` to enable the new generator. Reload the
application after switching. This also switches hybrid mask/parameter sampling:
the legacy adapter exports a null policy, which retains the original hybrid
choices and defaults. `genetics-legacy.js` preserves the previous generator's
behavior, including its random-number consumption. Saved artwork recipes are
not rewritten by switching generators; existing gallery rounds remain as saved.
Generate a new collection to see the selected generator's output.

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

Fresh generation and evolution can use:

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

The base layer is unmasked; subsequent layers provide overlays. Zero to two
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
Renderer implementation and defaults are unchanged by this work.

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
