# Graph editor

One editor codebase for standalone development and the gallery’s embedded editor. Runtime configuration selects the mode: `/graph-editor/` is standalone; `/graph-editor/?gallery` enables the gallery message bridge and Save & Exit.

```sh
cd graph-viewer
npm run build
npm start
```

Open http://localhost:5174. Select a node to render its output. Click and drag any node to select and reposition it in one gesture; its links follow without rerendering. Auto-layout recalculates positions and wire routes for the current graph, including disconnected nodes, without changing pan or zoom. Node positions are temporary and reset when loading another graph. Drag the divider to resize the graph and preview panels without changing the view; the focused divider also supports arrow keys. Drag the background to pan; scroll or use +/− to zoom; press F to fit. The preview shows scalar fields in grayscale and vector fields as velocity magnitude. Image operations use the gallery renderer. Rendering runs in a cancellable worker. Completed workers stay alive to reuse compiled shaders, GPU resources, and simulation caches.

Use **Settings → Renderer** to choose **Fastest available (GPU)** (the default) or **CPU**. The choice is saved in this browser. Settings also shows the backend and last render time. Automatic mode enables the gallery’s WebGL2 resident graph renderer, mixed CPU/GPU graph fallback, and WebGPU simulation preparation. Unsupported operations or unavailable GPU capabilities fall back to CPU. Switching modes resets the worker and preview cache so CPU mode uses a fresh reference renderer.

Open or drop a JSON artwork (version 2 or 3, optionally wrapped in `genome` or `g`). The 90 included examples exercise fields, spatial operations, simulations, materials, and effects. Parameters are editable, with rendering on edit completion. Standalone mode exports JSON; gallery mode saves through the gallery integration.

`build.mjs` produces one canonical build in `art-gallery/dist/graph-editor/`, including the gallery engine. The ignored local `dist` path is a symlink to that build. Rebuild after engine changes. The renderer shares the gallery engine source. Run `npm ci` before building to install the pinned ELK layout dependency.

For deployment, run `node graph-viewer/build.mjs` and copy the reviewed `art-gallery/` source to the separate temporary Site checkout. Both modes load `/graph-editor/`; `/graph-viewer/` is only a backward-compatible redirect. Do not deploy a second editor bundle. Never initialize a Git repository inside either app folder.

Checks: `npm run build && npm test`.

Connected inspector parameters display their source node; hovering or focusing them highlights the matching connection, and hovering an incoming connection highlights its parameter. Palette parameters show actual colors instead of internal palette indices.

Node categories use full-body colors and distinct silhouettes: rounded teal generators, square blue operations, clipped purple spatial transforms, double-bordered amber simulations, pink materials, and olive post-processing with a header band. White outlines indicate selection.

Category stamps use the selected SVG artwork in `icons/`: pattern tile, arithmetic, move axes, cell growth, simplified brush-and-palette, and adjustment sliders. Output stays gray without a category stamp.

Operation names match the gallery JSON: **Apply Palette** (`applyPalette`) and **Shade** (`shade`). Opening older JSON files translates their former names without changing the source file.

Auto-layout uses [ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html) through elkjs 0.12.2: crossing minimization, fixed center ports, and reserved routing lanes with clearance around nodes. Connectors use smooth cubic Béziers when the path is clear, with curved detours along the lanes when needed. Curve subdivision checks prevent smoothing from cutting through nodes. The self-hosted layout bundle runs in a dedicated worker. Long connections use routing lanes rather than passing behind intervening nodes. Auto-layout recomputes these positions and routes without changing pan, zoom, or selection; Fit includes the routed edges. Manual dragging adjusts the route endpoints; use Auto-layout to restore obstacle-free routing after moving nodes. Layout tests check all examples and a dense skip-edge graph for node overlaps, edge/node intersections, deterministic placement, port attachment, and restoration.

## Explicit operations and migration

Saved recipes use `layerFormat: "explicit-compositing-v4"` and
`fieldFormat: "literal-v1"`. Each source layer contains an `image` operation and,
when needed, a separate `composite` with foreground, background, mask, opacity,
and blend mode. An opaque, unmasked first image omits identity compositing.
Constant 0 supplies a black background only when needed.

Masks use the same general-purpose scalar operations as other fields:
- Shapes with a soft profile: circle, inverted circle, angled band, or three spots.
- Linear Remap with explicit input/output limits; values are not clamped.
- Multiply: literal pointwise multiplication, with no hidden normalization.
- Normalize: sampled extrema map to 0–1; constant fields become 0.5. Reference 0
  uses the full grid; the scalar default samples up to a 192 × 192 reference grid.

Legacy scalar Multiply migrates to Linear Remap (0–1 to 0.2–1.6), Multiply,
and Normalize. Legacy hybrid Multiply migrates to Multiply and Normalize,
without the remap. These conversions occur only once, tracked by `fieldFormat`.
Spatial mapping of a layer mask is a separate Transform before Linear Remap.
The viewer shows these actual explicit operations. CPU and resident GPU paths
support the general-purpose operations; compositing can still use fused kernels.

Old flat recipes and explicit formats v1–v3 remain importable. Session migration
validates first and backs up under `before-radial-consolidation-v1` before rewriting.
Artwork IDs, titles, folders, votes, and lineage are preserved. Original exported
files are not modified. Library exports write the canonical format.

Radial recipes migrate to Shapes → Circle → Bands with explicit center, frequency (cycles per image-width unit), and phase (radians). Seed-derived hybrid centers are resolved on import. New hybrid generation uses Shapes directly. Existing distance-band shape recipes retain their original scale-based rendering.

Pipeline inputs group their Color and Height channels under a single collapsible role. Inspector controls include nested warp settings, mapping sequences, and consumed defaults without modifying recipes. Relief Lighting changes color using existing height; the two-input hybrid is displayed as Emboss because it changes height before lighting. Serialized `relief` keys retain their context-specific interpretation.

Deform displays one coordinate operation per node. Type, Amount, and the operation's other controls are flat inspector rows. Legacy multi-map image stages are split into connected nodes, each with a preview of its prefix; gallery persistence migrates them to single-deformation JSON while preserving sampling boundaries.

Legacy masked chromatic effects display as Chromatic Dispersion → Legacy Guided Composite. The former previews the unmasked effect; the latter owns the compatibility mask gain and additive guide-color contribution. Their explicit saved operation sequence is lowered to the gallery's fused renderer. The compatibility operation is not offered for new artwork generation.

Generator inspectors use `generator-controls.js` as a consumption schema, including conditional controls for shape profiles, connected reaction seeds, structural drivers, and explicit flame transforms. Fractal Noise replaces the Noise alias and displays Seed, Basis, Frequency, Octaves, Lacunarity, and Persistence (the last two are omitted for a single octave). Single-octave and Perlin examples use that same node type.

## Intermediate preview reuse

Scalar/vector previews reuse worker-local CPU field contexts within a 32 MiB,
eight-context LRU budget. Keys include size, renderer, and complete parent content;
field keys include expression content. Edits and document/backend switches replace
the worker. Retained typed-array buffers are counted once, and bound-parent callback
closures are released after each preview. GPU textures never enter this cache.

Bound previews evaluate only the parents/channels they read. Height and normal
inputs use the geometry-only evaluator where supported; material-dependent inputs
retain the complete-render fallback. Reaction chemistry outputs select the exact
simulation key, which matters when several sibling simulations share a context.

Run `npm run build && node preview-performance.mjs` for three sequential,
alternating-order fresh-worker CPU trials of the Warped Cells node sequence at
420px. `preview-performance-results.json` records 837 → 513 ms median (39% less),
with identical pixel hashes and about 2.8 MB retained. These are Node rendering
measurements, excluding browser/UI scheduling. `preview-cache-test.mjs` checks
parity, edits, backend/size changes, unused parents, chemistry, and eviction.

## In-place rewiring

Open `/graph-editor/?example=Ink` and click the Hatching → Apply Palette edge.
Drag between rows to assign a channel. Click a wire and press Delete to remove
that mapping, or press Delete immediately after opening the bundle to remove
all its mappings. Escape or a background click collapses the nodes. Drag
between compact ports to fill free inputs, or pick the two ports in sequence.
If all inputs are occupied, the nodes open for explicit assignment.

The standalone draft retains the starting recipe and wiring overrides, including
unused nodes and incomplete connections. Example links have a separate draft
for the named example. Artwork export contains the executable recipe only.
Errors reachable from Output block export. Some inferred inputs, including
independent channels on legacy binary hybrids, cannot yet be compiled.

## Field types and diagnostics

The inspector shows the selected output's inferred type and its incoming field
types. Scalar fields have one value per point, vector fields have X and Y
components, and color fields have RGB components. An artwork bundle groups
channels inside the renderer. It has no separate connection type.

Add, Mix and field Transform infer scalar or vector specialization from their
connected inputs. No cast is inserted. Apply Palette's Alpha requires a proven
unit scalar field. A general scalar, or a range extending beyond [0, 1], fails
that check. Threshold is a soft mask. Normalize guarantees the unit interval.
Range inference is conservative where no transfer rule is known.

Hover over a warning or error badge, or focus it with Tab. Click or press Enter
to pin the panel. Open Supported signatures or Suggested fixes when available.
Escape dismisses the panel. Suggestions describe explicit edits and never
modify the graph. The available operations and source channel readers determine
which conversions can be suggested.

## Deleting a node

Select a node and press Delete or Backspace on the canvas, or choose **Delete
node** in the inspector. Output is permanent. With an edge selected, Delete
acts on that edge or the selected wire instead.

Deletion removes the node and all its connections in one undoable edit.
Other nodes stay in place. Reconnect missing required inputs before saving
an affected artwork. The standalone draft retains incomplete edits.

## Adding and inserting nodes

Right-click empty canvas or press Shift+A at the cursor. Browse categories or
type to search by name and keyword. Use the arrow keys and Enter to choose,
or Escape to cancel. Drag from an output or input to empty canvas to create
a connected node. A drag shorter than 12 screen pixels does not open the menu.
The compatibility filter starts enabled for connected edits. Turning it off
allows type mismatches while still requiring a port to attach the wire.

Right-click an edge to insert an operation. For a bundle, pick the mapping
in the dropdown, or right-click an individual expanded wire. The other
mappings stay connected. When an edge is too short, the new node occupies a
nearby open row. Existing nodes stay in place. Undo reverses the whole edit.

The operation catalog uses independent copies of the example controls as
defaults. Added nodes have stable IDs and explicit parameter and connection
records in the draft. On export the editor compiles the reachable nodes to
the gallery recipe format. Renderer-specific hybrid operations and legacy
compatibility views are outside the creation catalog.
