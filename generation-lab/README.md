# Generation lab

A sibling application for inspecting the preference-guided generator. Its source
lives here; `node build.mjs` publishes its browser files into
`../art-gallery/dist/generation-lab/`. Run `npm start` and open
`http://localhost:5173/generation-lab/`; the gallery is at the same origin's `/`.
Use the same hostname, port, and browser profile for both apps. A separately
served port or hostname has a separate browser session, not shared weights.

The lab imports the gallery's actual `guided-generation.js`,
`guided-preferences.js` (through graph editing support), renderer, graph viewer,
and storage implementation. There is no duplicate generator or learning model.
The canonical shared modules live in `art-gallery/dist/`, matching the existing
project's engine-source layout. The build only rewrites relative import paths.

- Inspect each abstraction's intent, authored prior, and executable graph effect.
  “Try” constructs an eligible prefix and forces that option at the current seed.
- Sample one decision, force a branch, go back, or finish the construction.
- Compare authored, current gallery, and temporary lab probabilities. History
  retains the actual probabilities and random draw at each decision.
- See rendered prefix previews, an executable node diagram, added/modified/removed
  nodes, their parameter changes, and full graph/trace JSON.
- Search model terms by name, category, or hidden description, sort any column in either direction,
  and choose rows per page. Hover a row for its description. Defaults are 10 rows and descending weight. A fixed
  red–white–green scale shows negative, zero and positive weights.
- Inspect all model terms, including explicit declined choices and one strongly
  regularized interaction. Change individual weights between -8 and 8. Overrides
  stay in page memory, never write to the gallery, and clear on reload/close.
  “Restore gallery weights” removes overrides using the latest shared model.
  Changes affect future steps; restart the same seed for a complete comparison.
- Load a gallery trace or export the current graph and trace.

IndexedDB database `prodegal`, store `sessions`, key `current` is authoritative.
The packed gallery session includes `guidedLearning`; the lab opens it read-only.
BroadcastChannel `prodegal-learning` announces committed saves, with refresh on
focus and an explicit refresh button as fallback. This is browser-local state;
no cross-device synchronization is implied.

## Development

From the repository root:

```sh
node generation-lab/build.mjs
node graph-viewer/build.mjs
node --test generation-lab/test.mjs generation-lab/coverage-test.mjs
```

Build the graph editor when its engine sources change. Both outputs are included
in the existing gallery Site deployment. Do not initialize a Git repo in either
app; follow the root AGENTS.md publishing workflow.

## Abstraction library and continuous palettes

Grammar v3 replaces named palettes and discrete grounds with one continuous palette
step. Twelve unit-cube coordinates generate coherent OKLCH main colors, a background,
a contrasting mark ramp and an accent. Colors are gamut-mapped by reducing chroma.
The renderer receives ordinary RGB colors, so existing editing/export still works.

29 bounded, smooth color features describe lightness, saturation, contrast, hue
spread, chroma-weighted circular hue neighborhoods, neutrality, and two role
interactions. Backgrounds include neutral black/white/grays. The prior concentrates
on coherent ranges rather than sampling unrelated RGB values. Its support is a
continuous family, not every mathematically possible arrangement of colors.

Structural choices retain exact continuation sums. Color utility is independent of
structure, so its normalization cancels from those conditional probabilities.
Nonzero color preferences use adaptive tempered sequential Monte Carlo: 96 particles,
systematic resampling, and 12 symmetric Metropolis moves per particle per stage.
This approximates exp(beta × color utility) times the prior; it does not claim exact
continuous probabilities. Zero beta or zero color weights draws directly from the
prior. The lab shows swatches, latent coordinates, recorded feature contributions,
stage effective sample sizes, move acceptance, and an estimated density ratio.
These diagnostics are not convergence guarantees. No artwork rendering is used
in palette selection. Restart a seed after changing color weights to compare.

Saved v1/v2 traces keep their frozen compilers and samplers. On loading the gallery,
old named-palette feedback is converted to continuous descriptors and refitted;
structural evidence and votes are retained. The lab can perform the same migration
in memory without writing shared storage. New observations store continuous features.

`coverage-test.mjs` constructs executable routes and checks every current language
node, typed vector arithmetic, all deformations/symmetries, and active hybrid nodes.
`palette-test.mjs` checks gamut, neutral/hue behavior, reproducibility, sampling
against a numerical reference, learning, feedback migration and trace persistence.
The library does not yet implement over-under weaving, individually selected
instances, or active comparison acquisition.
