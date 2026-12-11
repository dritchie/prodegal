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

## Abstraction library

Grammar v2 has 15 decision sites, 101 categorical coefficients and one interaction.
It includes source construction, scalar-edge rewrites, velocity replacements,
in-place source/warp edits, all coordinate deformations and symmetry modes,
compositional masks, marks, materials, neutral grounds, palettes and finishing.
Exact continuation sums use memoized suffix states; there is no rendered candidate
pool or rejection sampling. Saved v1 traces still compile and step with v1.

`coverage-test.mjs` constructs an executable route through each option and checks
coverage against the language catalogs, including typed vector arithmetic,
materials, routing, the three active hybrid methods, every deformation and every
symmetry. Renamed aliases are covered by their canonical nodes; retired legacy
operations are not part of the current language. Adding a current catalog node
without an abstraction route fails this test.

The library does not yet implement the review's proposed over-under weaving,
instance selection, or active comparison acquisition. Crossing hatching is two
crossing pattern channels, not an over-under weave.
