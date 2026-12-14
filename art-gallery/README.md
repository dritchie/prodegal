# ProDeGal — speculative hybrid art

The choice interface is **Like / Don’t like**, with a **Next collection** button. A separate **Favorite** button bookmarks exceptional designs without changing generation feedback. The Favorites tab offers **Remove from favorites** only; the History tab shows current likes/dislikes since Start fresh. Removing a bookmark never changes a vote, and changing a vote never changes a bookmark. Parent selection, combination strategies, mutation, and exploration are automatic. Existing favorites, inspection, downloads, and collection history remain available.

## Run

From this directory, `npm start` serves http://localhost:5173. Run `npm test` for the numerical, graph, rendering, scheduling, and persistence tests. No dependencies or build step are required.

## Automatic exploration

- No likes: a diverse batch of twelve procedural discoveries, steered away from disliked source programs.
- One like: four speculative crosses with new partners, eight mutations of the liked design.
- Multiple likes: eight proposed crosses rotating through thirteen methods across collections, four mutations of liked designs.
- Coarse visual clusters are balanced when choosing parents, so repeatedly liking one mode does not automatically overwhelm a smaller liked mode. Brightness, edge density, saturation, and source-graph similarity favor crosses between different liked pieces. All retained likes remain eligible.
- Methods reverse parent roles, vary masks/parameters, and sometimes stack a second interaction. Previously liked hybrids can become parents of further hybrids.
- Each new hybrid gets three candidate variants. We neutralize each parent’s spatial structure separately (retaining average color/scalar values, removing velocity), then compare the resulting pixels. Ranking rewards the smaller of the two effects plus contribution balance, with a penalty for coarse resemblance to disliked images. Both parents must produce at least 2% RGB RMS change at 96×96, and the smaller effect must be at least 8% of the larger. Failed crosses are replaced by variations of liked designs (these fallback mutations are not contribution-audited). Mutated hybrid programs also undergo this check.

This is a numerical influence check, not a guarantee of recognizable stylistic inheritance. Visual descriptors are deliberately lightweight; there is no learned perceptual embedding or image model. Some hybrids will still be aesthetically weak—that is what the user’s feedback is for.

## Eight composable interactions

| Method | Actual operation |
| --- | --- |
| Spatial masks | Procedural expression graphs reference either parent’s channels and mix, threshold, warp, invert, or modulate them. Percentile balancing prevents sparse masks from accidentally hiding a whole parent. |
| Shade | A’s density and selected geometry channel modulate B’s spatial color/material, retaining detail rather than copying just a palette. |
| Field-guided filaments | A supplies particle density and velocity; B’s height/boundary/distance gradients guide traces, with colors sampled from both parents. |
| Cross-advection | Backtrace B’s color and height through A’s velocity field, preserving a small direct contribution from A. |
| Relief embedding | Engrave or raise A’s feature density/distance in B’s height field and relight the combined surface. |
| Multiscale synthesis | Combine B’s low/mid-frequency color with A’s high-frequency detail, plus coupled height detail. |
| Coupled growth | A’s density initializes Gray–Scott concentrations while B’s geometry changes spatial feed rates. Render the evolved chemistry with both materials. |
| Spatial effects | A’s graph-derived mask and orientation control localized bloom, diffusion, chromatic dispersion, directional blur, and optional oriented smearing of B. |

These are composition operators, not isolated final-image families. They can be stacked and applied recursively to prior hybrids. Whole parents remain intact as reusable nodes in an acyclic graph rather than being discarded through arbitrary subtree replacement.

## Reusable parent representations

Bundles expose rendered RGB, composited alpha coverage, height, visual density, distance to dense features, boundary strength, normal components, velocity, orientation, speed, vorticity, and chemical concentrations. Height aggregates source scalar fields; visual density is derived from luminance and boundaries. These are useful procedural representations, not recovered physical geometry. Fluid velocity and Gray–Scott chemistry are preserved when present; non-fluid sources use a curl field from their height, and sources without chemistry use neutral concentrations. Derived channels are evaluated lazily.

The existing source engine remains available: nine scalar primitives (reaction–diffusion, fluids, fractal/ridged noise, Voronoi, waves, gyroid, distance geometry, Julia fractals), seven scalar operators, six drawing methods, five blend modes, masks, and six post-processing effects. Source mutation continues to change expression structure as well as parameters.

## Computation and persistence

Two workers handle rendering and contribution checks. Parent bundles and source renders are cached in bounded LRUs. DAGs are limited to 48 unique nodes and eight nested hybrid levels. When a proposed ancestry exceeds that budget, automatic exploration uses mutations of liked designs instead of blocking the user or silently flattening their program.

Source simulations remain 96×96. Gallery previews evaluate scalar fields and hybrid composition at their requested display size (420×420 for cards, with a 192px field minimum for small audits); the 96×96 contribution audit uses antialiased reductions of canonical parent colors. Detail views and PNG exports instead evaluate all non-simulation stages at 900×900 and 1600×1600, respectively. Both v2 source artwork and v3 hybrid graphs support this native path.

State is stored under `prodegal-v4`. Existing v3/v2 feedback and collection history migrate, but the new explicit Favorites collection starts empty. Previous storage keys remain untouched as a backup of formerly automatic favorites. The oldest fixed-family favorites remain viewable but cannot breed. A normalized catalog stores shared ancestors once across favorites/history rather than repeatedly embedding them. Twenty recent rounds are retained. Saved JSON includes the complete graph. There is no program-import UI.

## Implementation

- `dist/hybrid-genome.js`: graph schema, mask expression vocabulary, bounded graph inheritance and mutations.
- `dist/hybrid-renderer.js`: parent bundles, derived channels, eight interactions, recursive evaluation, ablation checks, image descriptors.
- `dist/exploration.js`: likes-only automatic scheduling, cross-mode parent sampling, deduplicated storage.
- `dist/genetics.js`: original source-program evolution and vocabulary.
- `dist/simulation.js`: periodic Gray–Scott and staggered-velocity fluid solver, including externally controlled chemical seeding/feed.
- `dist/fields.js`: scalar graph evaluation and simulation reuse.
- `dist/engine.js`: original layered rasterizer/post-processing, plus coverage output.
- `dist/render-worker.js`, `dist/app.js`: worker protocol, progress, UI, migration, feedback, downloads.
- `test.mjs`, `hybrid-test.mjs`, `choices-test.mjs`: numerical behavior, all interactions, contribution sensitivity, nested DAG determinism, scheduling, cycles, storage roundtrip, independent bookmarking/feedback, and session reset.

References: [Design Galleries](https://billf.mit.edu/publication/design-galleries/), [Stable Fluids](https://graphics.stanford.edu/courses/cs448-01-spring/papers/stam.pdf), [Pearson’s Gray–Scott work](https://webspace.science.uu.nl/~frank011/Classes/complexity/Literature/Pearson.pdf).

Favorites support named collections, with one folder per saved design, an Unfiled view, and an automatic representative thumbnail. Collection names and membership are persisted alongside the existing favorites without changing their genomes. Start fresh retains collections; deleting a collection returns its favorites to Unfiled.

Export library downloads a versioned JSON backup containing all favorites, full shared program ancestry, named collections (including empty collections), and memberships. Import library validates and merges this file, preserving existing favorites, their organization, and exploration feedback. Repeated imports are deduplicated by artwork and collection IDs. Import writes browser storage before committing the in-memory change, leaving the current library intact on validation or quota failure. Backups contain recipes rather than rendered PNGs.


## Spatial programs and preference learning

- Fourteen independently implemented SDF primitives: circle, box, rounded box, triangle, pentagon, hexagon, octagon, star, capsule, ring, cross, diamond, crescent, and polygonal heart. Profiles support filled shapes, outlines, and distance bands. Existing shape recipes retain their original renderer.
- Reusable coordinate mapping supports axis/four-way mirrors, cyclic rotation, and dihedral reflection. Grid/brick repetition and glide reflection are no longer generated; legacy saved artwork retains its original rendering. Field expressions, layers, whole source images, and hybrid roots may carry symmetry. Whole-image symmetry happens after post-processing, preserving mirrored particles, lighting, blur, and grain.
- Canonical simulations are reused across copies. Vector channels use the inverse coordinate Jacobian (including reflection signs and scale); scalar/color channels are resampled. This replicates a frozen simulation, not a globally boundary-coupled incompressible solve at copy seams.
- Copy parity can alternate palette, contrast, inversion, quantized ink, and brightened material. Parameters evolve automatically; no additional preference controls are required.
- Regularized logistic regression is refitted from current votes. Features include source treatments, a shared emboss feature for source/hybrid relief, operators, shapes, symmetry, effects, palettes, brightness, saturation, and 12 hue bins. Rendered color distributions are used when available; unrendered candidates use palette estimates. Candidate selection and hybrid auditing use the learned score, with exploratory probability retained. This is feature-based learning, not a guarantee of perceptual style recognition.
- Parent weights are 0.12 + 0.88 * 2^(-newer_likes/12), with diversity adjustment for pair selection. Mutation parents use the same recency weights. All old likes remain eligible. Votes persist reviewedAt; old feedback uses existing insertion order until reviewed again. Start fresh removes training data, but preserves favorites and collections.
- Hybrid mutation may also edit a source ancestor, rekeying affected graphs to avoid stale render-cache entries. Saved parents are never modified.

Related background: https://iquilezles.org/articles/distfunctions2d/ and https://iquilezles.org/articles/distfunctions/. The implementation uses local JS renderers, not downloaded shader code.

Repository workflow: serve completed work locally at http://localhost:5173/ and leave changes uncommitted for SourceTree review. Do not deploy unless explicitly requested. See the repository AGENTS.md for the current workflow.

## Artwork naming

Every new artwork receives an embedding-retrieved title. The image encoder loads before the gallery appears; Settings → Naming selects its CPU or WebGPU runtime. Existing titles and favorites are preserved.

**Generate New Title** runs text-only Qwen3.5 4B on demand using the matched source’s current title pool and the direct thematic one-title prompt. It uses the pinned `onnx-community/Qwen3.5-4B-ONNX-OPT` revision `bb072268d0912bdc5cf4f41c8c6f53a03fd68624`, q4 language embeddings/decoder, Transformers.js 4.3.2 and WebGPU. No vision encoder is loaded for this action. Model weights are cached locally by the browser when available. Artwork and prompts remain on-device; model/runtime downloads use Hugging Face/jsDelivr.

Candidates appear inline with ✓ accept and × reject buttons. Only acceptance changes the title and adds the phrase to the retrieved source’s pool. Pending candidates survive navigation within the current session. Naming brief shows the source artwork and its title pool. Library backups include titles and accepted additions. See the embedding naming section below and `benchmarks/title-batch-benchmark/` and `benchmarks/title-vision-benchmark/` for measurement details.

## Shape coordinate warps

Saved SDF recipes use a chain of single-deformation `deform` nodes with `coordinateSpace: "shape"`. The renderer compiles migrated shape chains into its analytic coordinate-map representation. Each map transforms coordinates before the analytic shape is evaluated, rather than resampling a rasterized shape. The available maps are radial twist, parabolic bend, variable taper, radial pinch, radial ripples, crossed sine waves, fractal-noise displacement, scalar-field displacement, scalar-field curl, and fluid coordinate advection. Order matters. A warped implicit field is generally no longer an exact Euclidean signed distance; fill, outline, and band profiles deliberately use that deformed field.

Displacement/curl drivers can be existing scalar programs, including reaction–diffusion, fluid dye/curl/speed, noise, cells, waves, and combinations. Fluid maps use twelve midpoint backtrace steps through the frozen, pressure-projected fluid snapshot; velocity is converted from simulation-grid units into normalized coordinates. Simulation and driver fields are cached, not re-simulated for each pixel. Driver sampling uses the existing periodic boundary convention. This is frozen-flow deformation, not a time-dependent coupled fluid simulation.

New shapes often receive one or two warps. Mutation can add, remove, replace, and tune warps, including in source nodes of hybrid artworks; crossover inherits the entire shape and its drivers. Symmetry can wrap the result, with per-copy materials still applied afterward. Preferences include each warp type and its driver ingredients. Existing saved programs without warps render identically. The artwork inspector describes the warp chain; saved programs and favorite backups retain it.

## Native detail and export rendering

Clicking artwork renders at 900 × 900; Download PNG renders at 1600 × 1600. Both explicitly request `nativeResolution` through the rendering worker. Source fields, SDF coordinate warps, masks, layers, hybrid parents, derived channels, compositing, symmetry, and post-processing evaluate at that resolution. Hybrid output is copied directly into the PNG pixels, without a 512-pixel intermediate. Fluid and reaction–diffusion remain at 96 × 96 and are sampled into the output fields. Coupled growth also stays at 96 × 96; its driving artwork fields now come from the native render.

Gallery cards, collection previews, and evolutionary audits keep their previous fast path. Native renders use separate transient graph storage, release parents after their final consumer, and clear scalar caches between layers; export bundles never enter the persistent thumbnail caches. Native jobs allow up to ten minutes versus the preview two-minute limit. Deliberate blur/bloom remains part of the artwork. Higher-resolution evaluation may reveal extra detail and slightly change normalized field values and stochastic texture; it is not a promise of identical pixels to an enlarged thumbnail.


## Structural and material expansion

New source programs: differential curve growth, space-colonization branches, stress-biased crack propagation, nonlinear iterated-function flames, connected tile grammars, pigment deposition/drying, oriented sparse Gabor texture, and trail-sensing Physarum agents. They participate in discovery, subtree mutation, automatic hybridization, preference features, and library persistence. Flame genomes retain mutable transform sets; source crossover can inherit transforms from both parents.

`structures.js` retains normalized curve segments with age, region, width, and tangent information. These become scalar fields on demand and rasterize at native detail/export resolution. Fracture regions are connected components between cracks. Tile ports are shared between adjacent cells, guaranteeing compatible boundaries without a potentially unbounded WFC solver. Geometry generation and simulations are deterministic and bounded. Growth caps at 420 points, branching at 650 nodes, cracks at 65 tips, and agent/pigment simulations use 96×96 grids. Flames accumulate samples at the requested field resolution; Gabor kernels evaluate there directly.

New hybrid operators grow structures using parent fields/velocity, expose a parent through cracks, deposit pigment onto another parent, weight recursive structures by parent density, and shade one parent's material with another's thin-film thickness/normals. Age, region, thickness, and tangent are also available as mask channels. These augment the eight previous operators; collection size remains twelve and methods rotate across generations. All operators remain subject to the existing parent-contribution audit.

Materials include a three-wavelength thin-film interference approximation and an absorbing pigment glaze. Composition genes create focal islands, central voids, diagonal masses, or clustered focal regions; they mutate and contribute to preference learning. The physics-inspired models are deliberately bounded approximations, not reproductions of a finite-element fracture solver, full spectral microfacet renderer, or full watercolor paper/fluid model.

No saved favorites or collection memberships are migrated or removed. Existing programs remain valid. The worker module version is bumped so a reload uses the new renderer. `structures-test.mjs` covers determinism, finite/nonconstant fields, driver influence, structural bounds, native raster sizes, material response, composition, and mutation/preference integration; hybrid tests cover all thirteen operators and method coverage across rounds.

Research references: [differential growth](https://github.com/inconvergent/differential-line), [space colonization](https://algorithmicbotany.org/papers/runionsa.th2008.html), [surface cracking](https://jamesobrien.com/papers/Iben-GSC-2006-09/index.html), [fractal flames](https://github.com/scottdraves/flam3), [constraint-based tiling](https://github.com/mxgmn/wavefunctioncollapse), [watercolor](https://grail.cs.washington.edu/wp-content/uploads/2015/08/curtis-1997-cgw.pdf), [Gabor noise](https://doi.org/10.1145/1531326.1531360), [thin films](https://belcour.github.io/blog/slides/2017-brdf-thin-film/slides.html), and [Physarum networks](https://arxiv.org/abs/1503.06579).

## Preview rendering performance

Hybrid previews now evaluate the graph at the requested size, up to 512 pixels (gallery cards use 420). Parent color rasters use that size with a 192-pixel minimum to retain antialiasing for 96-pixel evolutionary audits. Source fields now follow the requested preview raster size, with a 192-pixel minimum; simulations retain their existing iteration counts and 96-pixel grids. Filament steps scale with parent raster size to preserve their reference-space trajectories. Fine detail, derived channels, and audit rankings can differ from the previous fixed-512 preview path.

Candidate scoring reuses the ordinary audit render instead of composing it a fourth time. Each worker retains up to 32 immutable simulation results, keyed by the full simulation parameters and relevant grid/mode, and six parent field contexts. Source color and graph caches refresh recency on reads. Parent fields, flow, and chemistry reuse the source rendering context instead of starting another simulation pass. These caches are worker-local and are released with the worker.

Native detail/export rendering remains at 900/1600 pixels with transient graph bundles. It can reuse resolution-independent simulations, but native scalar fields and export images never enter the preview caches. Engineering callers can request `{referencePreview:true}` from `renderHybrid` to use the 512-pixel graph/source resolution for comparison. This initial preview pass was CPU-only; the later GPU stages are described below.

`render-performance-test.mjs` checks cross-resolution simulation reuse, parameter isolation, bounded eviction, symmetric flow stability, requested preview graph resolution, reference/native cache isolation, and audit metadata. `benchmarks/rendering-comparison.mjs` runs each timing scenario in a fresh process; pass a second app checkout path to compare versions sequentially.

## GPU rendering

Artwork rendering defaults to Automatic in Settings. Workers use **WebGPU compute** for the 96×96 fluid solver and Gray–Scott reaction–diffusion, including coupled hybrid chemistry and its ablations. Simulation iterations stay on GPU buffers, with one submission and one readback per simulation. Initialization keeps the existing seeded CPU random sequence. The fluid solver retains its red/black pressure updates, MAC sampling, viscosity iterations, and timestep counts. Unsupported/failed WebGPU initialization or readback returns to the CPU solver; preparation/readback deadlines prevent an indefinitely pending GPU job.

**WebGL2 floating-point shaders** accelerate expensive image operations without making every synchronous graph operator asynchronous: Voronoi/Julia fields, larger noise/wave/gyroid fields, Gabor texture, large SDF fields with analytic coordinate warps, advection/fold/warp fields, standard layer shading, image symmetry, larger scalar symmetry, blur/effect chains, and hybrid cross-advection. SDF shaders cover all fourteen shape families and twist/bend/taper/pinch/ripple/wave warps. Noise-, scalar-, curl-, and fluid-driven SDF warps retain the CPU path. Cheap arithmetic fields and small operations stay on CPU when transfers would cost more than the arithmetic. WebGL requires OffscreenCanvas and EXT_color_buffer_float. Shaders use explicit periodic/clamped sampling, high precision, and R32F scalar / RGBA32F color targets. A bounded 32 MiB pool reuses inactive preview targets; active temporary targets are released at operation boundaries, with the same budget limiting native-size reuse.

Asynchronous hybrid evaluation preserves DAG reuse and native-parent release while allowing coupled chemistry to await WebGPU. Native 900/1600 rendering uses the same GPU policy, not an enlarged preview. CPU remains responsible for structural generation, Physarum, source-field pigment deposition, flame accumulation, particle trajectories, unsupported hybrid operators, and final pixel transfer. Connected scalar-field operations and their normalization now remain in GPU textures through standard layer shading. Transfers still occur at unsupported CPU fields, particle trajectory sampling, and unsupported hybrid graph boundaries; supported hybrid DAGs now use the resident path described below.

**Settings → Artwork rendering → CPU reference** restores the original CPU path. Switching stops pending jobs, replaces workers (including all backend-specific caches), clears thumbnail promises, and redraws the gallery. Favorite programs/titles/memberships are unchanged. GPU floating-point arithmetic is not bit-identical to CPU arithmetic; isolated sharp edges and chaotic advection can differ more than average image error suggests. The CPU reference is available for exact comparison. GPU failure disables the affected backend for that worker and falls back; the other backend may continue working.

`gpu-renderer-test.mjs` checks absent/denied GPU fallback, asynchronous/synchronous graph agreement under fallback, reversed/stacked coupled operations, native shared parents, cycle rejection, and audit selection/progress. `benchmarks/gpu/` contains a browser-run CPU/GPU comparison, error thresholds, images, timings, and observed backend diagnostics. The Node suite alone does not validate shaders.

## Resident field acceleration

Connected field trees at 192px and above keep procedural leaves, analytic SDFs, mix/multiply/difference, warp/fold/terrace, and advection in GPU textures. A min/max reduction pyramid normalizes each operator on the GPU, including odd-sized and constant fields. Standard layer shading consumes the final texture directly; field-only consumers read back once. Unsupported operations upload their CPU result at the boundary. The CPU reference remains available.

Transient texture lifetime is scoped to one synchronous field/shading or source-layer transaction; completed hybrid preview bundles can now survive in the bounded GPU cache described below. Structurally shared subtrees are evaluated once and released after their final consumer; raw and reduction targets are freed promptly. No GPU handles enter persistent CPU caches. Nested GPU failures propagate to the transaction boundary, release targets, disable the failing backend, and retry through the existing CPU path. Transfer counters in `gpuDiagnostics()` report bulk field/image uploads, readbacks, and actual scalar/RGBA transfer bytes (not hardware memory-bus traffic; auxiliary site/vertex/flow textures are excluded from upload counters).

Differential-growth repulsion now uses spatial buckets instead of an all-pairs scan. Neighbor indices are sorted to preserve the original accumulation order and exact geometry. Immutable geometry shares the bounded 32-entry per-worker simulation cache, keyed by complete node parameters and native-mode semantics, and can be rasterized at multiple resolutions. This benefits repeated previews and native exports without reducing detail or iteration counts.

The direct previous-GPU/new-GPU benchmark is `benchmarks/gpu/resident.html`; see its README for reproduction and warm/cold distinctions. Structural tests pin three pre-optimization geometry hashes with scalar and velocity drivers and check cross-resolution cache reuse and driver isolation.

## Resident layer rendering and artwork priority

Supported source renderings keep shading, per-layer symmetry and palette alternation, masks, composition, blending, postprocessing, and final RGBA8 conversion in GPU textures. All five blend modes, four composition shapes, and grain/bloom/soften/directional/chromatic/vignette effects are supported. Seeded grain values are generated on CPU and uploaded. A source with GPU-supported fields needs one final byte readback; hybrid consumers also request coverage and native height. Intermediate targets are released after each layer, and byte/float targets use separate entries in the bounded texture pool. Unsupported operations and backend failures retain the reference path.

Filament and stipple trajectories/random decisions stay on CPU; ordered instanced GPU stamps rasterize their footprints. They require floating-point blending and fall back when unavailable. Native geometric fields (768px and above) can rasterize directly into the resident graph with a depth target selecting maximum coverage. CPU generation and bounded geometry caching are preserved. Preview rasterization, standalone CPU field consumers, orientation channels, and fracture-region flood fills remain CPU paths because readback cost or tie sensitivity negated the benefit.

Artwork jobs now pause new naming inference stages and queue starts. A submitted model stage may finish, so this is cooperative scheduling rather than immediate GPU preemption. Naming resumes automatically when artwork jobs finish; its loaded model and queue are retained, and its timeout is suspended during the pause. Cancel/navigation behavior still discards stale jobs. Settings can still disable automatic naming entirely.

The browser benchmark records direct comparisons with the previous deployed GPU renderer and validates image and auxiliary-channel agreement. Tests also cover denied GPU initialization falling back to CPU, paused naming queues/timeouts, and cancellation while an inference stage is waiting.


## Resident hybrid graphs and simulation expansion

Seven hybrid operators now retain parent color, height, density, coverage, velocity, chemistry, masks, and derived image channels in GPU textures: spatial masks, geometry × material, cross-advection, relief, multiscale synthesis, spatial effects, and thin-film material. Shared parents are evaluated once and released after their final consumer; reversed roles, stacked operators, and nested DAGs retain the reference ordering. Source colors are quantized at the original byte boundary before hybrid operations. Supported graphs need only the final pixel readback, except a 256-bin mask histogram and explicit CPU channel boundaries. Histograms scatter into 64 independent tiles before GPU reduction to reduce contention.

Frozen reaction/fluid grids upload at 96×96; expansion and normalization happen on GPU at the requested field size. Scalar uploads and normalized fields use R32F (four bytes per texel rather than sixteen). Color and reduction targets retain their required channels, and pooled byte/scalar/color formats stay separate. Preview pixel results have a worker-local LRU cache bounded by 12 entries and 16 MiB, keyed by the complete program, size, and reference mode. Returned arrays are copied; native exports and GPU texture handles never enter this cache.

Exact distance transforms and structural channels still cross to CPU; vector symmetry now stays resident as described below. Graphs containing edge/density-guided filaments, differential growth, or Physarum use the previous graph evaluator, including its existing GPU kernels. Structural hybrids now use the mixed resident path described below. Audits and sub-192px renders retain the reference evaluator. This is deliberately partial GPU graph coverage, with no changes to simulation steps, resolution, or artwork definitions. Browser checks cover each supported operator, mask expressions, auxiliary channels, shared DAGs, scalar expansion, cache ownership, and readback counts.


## Vector symmetry and smaller CPU boundaries

Resident hybrid vector symmetry now transforms velocity samples and their inverse coordinate Jacobians on GPU. Mirrors, rotations, dihedral copies, and legacy tile/brick/glide modes are supported. CPU/GPU sector decisions can disagree exactly at seams, where the vector direction is discontinuous. Narrow seam coordinates and Jacobians are therefore computed with the reference CPU mapping and patched by GPU point draws; velocity fields never leave GPU memory for this correction. These small CPU maps have a 12-entry / 16 MiB LRU cache, independent of preview pixels. Scalar symmetry outputs retain R32F storage.

Scalar reads pack four consecutive field values into RGBA before the portable RGBA/FLOAT readback. This transfers approximately four bytes per scalar instead of sixteen, handles odd sizes with padding, and returns a contiguous Float32 view without a JavaScript unpacking loop. Transfer counters include the actual padded bytes. Scalar values are preserved exactly.

The existing two-pass chamfer distance transform remains on CPU. It now stores each minimum once and normalizes the result in place, avoiding repeated array stores, a second output allocation, and callback-based conversion. Pre-change Float32 hashes pin empty/full fields, an isolated point, bands, and noise. No Euclidean or jump-flood approximation replaces the artwork's original distance metric.


## Structural generation and fallback hybrid loops

CPU structural generators retain their seeded update order and frozen drivers. Differential growth uses numeric buckets and reuses each bucket's sorted neighborhood within a timestep; axis bounds reject impossible repulsion neighbors before calculating their distance. Branching uses the same exact bounds to avoid unnecessary nearest-point distance calculations. CPU rasterization skips pixels whose winning coverage is already saturated at one, preserving first-winner ties.

Physarum retains sequential sensing/deposition by all 700 agents and all 150 timesteps. Its diffusion pass reads integer periodic neighbors directly, and sensing reuses computed coordinates. Pigment deposition samples its immutable velocity driver once per grid cell, retaining double precision. Flame generation keeps the same orbit, transform selection, burn-in, and sample count; static transform trigonometry and repeated pixel-guide samples are reused. These are CPU optimizations, not changes to the underlying models or resolution.

Fallback hybrid composition evaluates masks only for spatial-mask and spatial-effect operators. Dense channel construction and normalization use indexed Float32 writes rather than iterator-based conversions. Parent coverage is extracted to a scalar GPU target before readback, avoiding unused RGB transfer and CPU extraction. This helps the graph paths containing guided strokes, coupled chemistry, growth, fractures, deposition, and recursive structures, while preserving their existing accelerated kernels.

Structural regression fixtures pin pre-change geometry and field hashes for growth, branches, fractures, tiles, Physarum, deposition, and flame output. `benchmarks/structures-comparison.mjs` reproduces the isolated CPU measurements; `benchmarks/gpu/resident.html` also measures all remaining hybrid families at 420/900px. These optimizations assume guide and velocity callbacks are frozen mathematical fields, as supplied by the renderer.


## Mixed structural graphs and resident deposition

Branches, tiles, fracture, deposition, and recursive hybrid nodes can now participate in the resident GPU graph. Parent colors, heights, coverage, velocity averages, and chemistry remain textures through subsequent blends, stacks, and symmetry. CPU structural generators receive only the scalar density and, when needed, two velocity channels. Fracture and flame never read unused velocity fields. Native geometry uses the existing depth-tested GPU rasterizer; fracture regions retain the exact CPU fill rule. Shared DAG parents remain alive until their final consumer.

Hybrid deposition runs its frozen 96×96 grid and all 80 timesteps on WebGL2, sharing the same GPU context as the graph. Seeded drops and substrate retain the CPU random sequence; water, mobile pigment, and accumulated pigment ping-pong between float textures. Expansion, normalization, and compositing stay resident, so a simple deposition graph reads back only its final pixels. The CPU implementation remains the reference and fallback. No timestep, orbit count, resolution, or structure limit is reduced.

Browser coverage includes mixed shared DAGs, reversed structural inputs, stacked operators, selective readback counts, and direct deposition comparisons. GPU floating-point arithmetic is validated against image/field tolerances rather than byte identity. Differential growth and Physarum amplify small driver differences into different trajectories in nested graphs, so those operators retain the complete reference graph. Height/distance-guided strokes can now remain in the resident graph; edge/density guides retain the established parent evaluator with GPU rasterization as described below. GPU parent caching across separate renders remains a future optimization.


The gpu-7c → gpu-8c browser comparison (`benchmarks/gpu/resident-results.json`) passes all 53 fixtures. With the browser shader cache already warm, first renders without a finished-preview cache hit measured: deposition 420px 251→22 ms, nested branches 177→39 ms, nested tiles 135→27 ms, nested fractures 187→49 ms, and nested recursive patterns 270→163 ms. Native 900px medians over four renders measured deposition 546→27 ms and nested deposition 1,364→69 ms. These are fixture measurements, not a gallery-wide average; a fresh browser can incur one-time shader compilation. Unchanged differential-growth and Physarum fixtures match the previous GPU evaluator byte-for-byte. The 242-case browser suite separately checks CPU/GPU tolerances for accelerated paths and exact same-backend fallback output for those sensitive generators. The prior CPU-optimization report is retained as `structure-cpu-results.json`.


## Resident coupled chemistry

Coupled hybrid nodes now use a WebGL2 reaction solver in the same context as their parent textures. The parent density initializes the 96×96 chemistry grid, and the selected guide channel sets its spatial feed rate. All 380 timesteps, both raw chemical channels, normalization, expansion, height construction, and color composition stay resident. This avoids the former full-resolution CPU graph boundary and the WebGL/CPU/WebGPU transfer chain. It preserves the six reaction regimes and the coupled initialization rule, which replaces random spots with parent density.

Graphs with GPU-supported guide channels read back only their final image. Exact distance guides still use the existing CPU chamfer transform and therefore require an additional scalar readback per distinct guide bundle. Stacking, reversed inputs, shared parents, symmetry, and downstream chemA/chemB consumers retain the same graph semantics. Sub-192px audits and graphs containing unsupported operators retain the existing asynchronous WebGPU/CPU evaluator. Transient GPU allocation lifetime stays synchronous and scoped to one render. Completed preview bundles can now be retained by the bounded GPU parent cache described below.

Validation compares all six regimes with uniform and spatial drivers against the CPU solver, checks stacked nested graphs with four guide channels, and verifies readback counts. The before/after suite includes a 1600px coupled export and the previous structural fixtures. The preceding gpu-7c→gpu-8c report is retained as `benchmarks/gpu/structural-resident-results.json`.


The gpu-8c→gpu-9b comparison passes all 62 image fixtures. With a warm browser shader cache, uncached 420px previews measured coupled chemistry 78→31 ms; nested height/edge/density/distance guides improved by 3.2–8.0×. Four-render native medians measured coupled 900px 396→39 ms and coupled 1600px 1,179→88 ms. These are fixture-specific measurements, excluding finished-preview cache hits; fresh shader compilation adds startup cost. All 264 browser comparisons pass, including sustained localized-seed patterns in every regime (maximum raw chemical error 0.0000242, maximum normalized-field RMS 0.0000076 versus CPU). All 15 local test files pass. `benchmarks/gpu/?chemistry` runs the focused solver/graph subset for iteration; the plain benchmark URL runs the complete suite.


## GPU guided filaments

Guided filaments retain all 1,200 seeded trajectories, up to 70 steps each, their update order, double-precision integration, and original stroke widths. The CPU trajectory loop samples packed gradient/velocity channels with shared bilinear coordinates. Unit fixtures compare every emitted coordinate with the original separate-sampling loop, including native scaling and both direction variants.

An instanced GPU draw samples both parent colors at each stroke center and applies ordered source-over blending to an RGBA32F color target. A separate maximum-blend draw writes the original maximum coverage density to R32F. This preserves overlapping-stroke order and density semantics; neither additive accumulation nor reduced sampling substitutes for the original operation. Both blend modes are explicit and other particle/layer modes retain their existing behavior.

Height and distance guides use the resident hybrid graph. Only density and packed gradient/velocity fields cross to the CPU for trajectory integration; parent colors and downstream graph fields remain textures. A simple height-guided graph uses three readbacks (density, packed drivers, final image); an exact distance guide adds its existing CPU chamfer boundary. Edge and density guides can amplify small upstream GPU arithmetic differences into different trajectories. Those keep the established CPU parent evaluator and exact driver values, while using the same packed trajectory loop and GPU rasterizer. Audits below 192px and unavailable GPUs retain the full CPU implementation.

The browser suite checks isolated raster color/density agreement, overlapping and empty strokes, nested shared parents, reversal, four guide channels, and transfer counts. Sensitive nested fixtures compare against the established evaluator with the same backend; the separate previous-deployment suite checks actual image changes. A 1600px guided export is also included. The preceding chemistry report is retained as `benchmarks/gpu/chemistry-resident-results.json`. Use `?guided` on either benchmark page for a focused guided subset.


The gpu-9b→gpu-10b comparison passes all 71 image fixtures; 278 browser checks and all 15 local test files pass. With warm browser shaders and no finished-preview cache hit, the standard guided 420px fixture measured 178→42 ms (4.3×), nested height guides 434→37 ms (11.6×), and nested distance guides 182→41 ms (4.5×). Four-render native medians measured standard guided 900px 403→90 ms and guided 1600px 1,790→204 ms. These are fixture-specific, not gallery-wide averages.

Edge/density guides remain dominated by CPU parent evaluation. The isolated edge-guide preview (`guided-isolated-results.json`) measured 479→479 ms in fresh workers, with maximum pixel difference one. In the mixed sequence it measured 178→411 ms: the previous height-guided sibling populated CPU parent caches, while its newly resident sibling does not. Total sequence work improves, but crossing between resident and legacy evaluators can lose parent-cache reuse. The shared GPU parent cache described below now reuses resident parents across renders, but does not bridge the resident and legacy evaluators; it does not claim gains on every guide/cache combination. `resident.html?case=nested%20guided%20edge%20420` reproduces the isolated comparison. The complete sequence report remains `resident-results.json`.


## Fracture preview/export consistency

Fracture region identity is frozen from the canonical 192px preview partition. Raising the output resolution no longer repeats connected-component labeling: tiny gaps between generated crack segments otherwise merge large regions and change their materials. Labels are extended through crack interiors once, while retained line segments are rasterized as continuous capsules at the requested resolution. Crack width and edge transition stay fixed in artwork coordinates, preserving the preview's appearance while refining boundary detail. The canonical labels are held in a WeakMap tied to the retained geometry.

Relief lighting also samples gradients over the same artwork-space distance in previews and native renders on both CPU and GPU. This prevents terrace boundaries from producing progressively thinner highlights at larger sizes. The saved seed 61264839 is covered by final-image comparisons at 420, 900, and 1600px; `benchmarks/fracture-consistency.html` additionally checks active WebGL2 parity and displays all six renders. Its browser check passes with preview/export RGB RMS differences of 0.0224 / 0.0238 and CPU/GPU RMS below 0.00005 (values normalized to 0–1).


## Fracture density stroke width

Density/age/thickness fracture strokes now retain the canonical 192px preview footprint at every render size. The former one-pixel minimum radius, half-pixel edge ramp, and stamp spacing were measured in output pixels, so native exports made thin cracks proportionally narrower and sharper. CPU and GPU now share `geometryRasterSpec`, scaling all three from artwork coordinates. Other geometry kinds retain their existing rasterization. Fracture region labeling still uses its canonical 192px partition.

Seed 615889054 is the regression fixture for nested terraces over fracture density, relief, difference blending, chromatic dispersion, grain, and directional blur. The preview remains byte-identical; 900px/1600px common-size RGB RMS against it falls to 0.0306/0.0331, with CPU/GPU RMS below 0.00006. `benchmarks/fracture-consistency.html` selects either saved artwork. Width-integral tests also cover thin and thick isolated strokes at 192/420/900/1600px. The historical fracture geometry hash is unchanged; its raster hash is updated for the intentional width correction, with the preceding raster hash retained in the fixture.


## Shared GPU parent bundles

Related hybrid previews now reuse completed parent fields directly on the GPU. Each persistent rendering worker retains at most six bundles and 48 MiB of conservatively accounted textures (shared textures count against each containing bundle). The two-worker app therefore retains at most 96 MiB in this cache, in addition to active render targets and the existing texture pool. Least-recently-used bundles are evicted. Native exports neither read nor populate this cache; existing preview entries may remain resident during export.

Keys include the complete reachable graph content, working resolution, and reference-preview mode. Editing a source or operator invalidates its ancestors even when node IDs stay unchanged; equivalent graphs with renamed IDs can reuse bundles. Cached bundles retain structural metadata and core fields, while lazy derived channels are rebuilt per render. Reference-counted texture pins protect shared channels across replacement and eviction. New entries are published only after successful image readback; GPU disable, context loss, or a failed transaction clears retained bundles. Finished preview pixels still have their separate 12-entry / 16 MiB cache and are copied before returning to callers.

`benchmarks/gpu/cache.html` compares twelve distinct 420px offspring sharing a coupled-chemistry parent, alternating material, iridescence, and deposition. Two fresh workers each process six offspring sequentially. Against the pre-change `resolution-1` renderer, the ten previews after initial cache population averaged **24.6 → 8.0 ms (3.1×)**. Including the first render in each worker, all twelve averaged **32.3 → 18.7 ms (1.7×)**. Initial renders were essentially unchanged in this run (73.5 → 73.4 ms and 67.6 → 71.0 ms). These are same-browser fixture timings, with browser shader caches potentially warm, not a gallery-wide average or a cold-start guarantee. They exclude title inference, audits, and PNG encoding.

All twelve offspring images and all 71 broader before/after fixtures (including native exports) were byte-identical to the previous renderer. The browser harness also passes 38 checks covering cache hits, changed content, renamed IDs, resolution/mode isolation, structural channels, native output, bounded eviction, explicit clearing, disable, partial-render failure, and real WebGL context loss. All sixteen Node test files pass. See `benchmarks/gpu/cache-results.json` for the measured report. This cache benefits GPU-compatible graphs; edge/density-guided, differential-growth, and Physarum graphs retain the separate legacy parent cache.

The 278-case CPU/GPU run completes with 275 cases within tolerance. Three existing native geometry-channel cases (branches region, tiles age, tiles region) exceed the CPU/GPU thresholds; a focused run of the unchanged `resolution-1` baseline reproduces every error metric exactly. The cache does not change those results, and thresholds were not relaxed. `baseline-raster-results.json` records that comparison. Readback-count assertions now include the canonical reference bundles added by the preceding resolution-consistency fix.


## Mixed CPU/GPU graphs

A sensitive simulation no longer forces all downstream image operations onto the legacy evaluator. A graph planner locates CPU boundaries and evaluates those subgraphs through the established asynchronous evaluator. Their completed color, scalar fields, vectors, chemistry, and structural metadata are then imported into the resident renderer. Material shading, thin-film shading, masks, relief, advection, symmetry, and effects downstream of those boundaries can stay on GPU and use the bounded parent cache.

To preserve trajectories and topology, **every simulation in a mixed graph retains its entire input subgraph on the established evaluator**, including simulations that would otherwise be GPU-supported. A simulation in an operator stack protects the complete stacked node. Graphs whose root is such a boundary keep the existing path. This does not move differential growth or Physarum simulation itself onto the GPU. Imported CPU arrays are read-only; native canonical reference fields remain available to the CPU simulation but are not uploaded for downstream GPU image operations that do not consume them.

Mixed and fully resident bundles occupy separate cache namespaces within the same six-entry / 48 MiB worker budget. Native exports remain uncached. The CPU parent cache and GPU parent cache retain their independent bounds. Engineering option `mixedGpu:false` selects the previous graph evaluator for comparison; the app's CPU-reference setting remains unchanged. Identity-size parent color construction now copies its already-rasterized Float32 colors instead of bilinearly sampling every pixel again; audit antialiasing still follows its existing path.


`benchmarks/gpu/mixed-preview.html` measures twelve distinct 420px offspring across four shared parents (edge-guided, density-guided, differential growth, and Physarum), using three fresh-worker trials and alternating which version runs first. Each trial processes jobs sequentially in one worker; the app uses two workers, so actual cache-hit frequency depends on job assignment. Averaging each fixture's median, the full sequence improves **156.0 → 84.3 ms per preview (1.85×)**. The eight later offspring, after their shared simulation is available, improve **95.0 → 9.3 ms (10.2×)**. These are per-render fixture times, not concurrent gallery wall time or a universal preview average. First previews still pay the unchanged simulation cost. Browser shader caches may be warm; naming inference and PNG encoding are excluded.

All 24 preview/native image comparisons in `mixed-results.json` stay within one byte level of the prior renderer, and 28 additional checks pass for unchanged CPU fields, structural metadata, size/mode isolation, content edits, native cache isolation, unsupported roots/stacks, audit-size behavior, bounded caching, and injected failure recovery. All sixteen Node test files pass. The separate three-trial preview report is `mixed-preview-results.json`. Native timings in the full sequence show intermittent multi-second stalls in both versions; they are retained as raw observations, not used to claim an export speedup.

Candidate selection is unchanged: all three trials select the same candidate with exactly identical contribution metrics. The measured three-candidate edge-guided audit group takes a median 286 ms before and 275 ms after, effectively unchanged compared with the large preview gains. Accelerating candidate checks and assigning related jobs to cache-warm workers remain separate follow-ups.

The broader 71-fixture previous/current comparison also passes: 64 images are byte-identical and seven mixed images differ by at most one byte level (maximum image RMS 0.026). This includes native 1600px exports. The existing three native geometry-channel CPU/GPU discrepancies remain documented separately; they are not addressed by this optimization.

The final full CPU/GPU regression completes all 278 cases with both WebGL2 and WebGPU active and no backend errors. The same 275 cases meet tolerance; the three pre-existing native geometry-channel failures have exactly unchanged error metrics compared with `parent-cache-browser-results.json`. Mixed guided/structural path assertions now require resident downstream rendering, and sensitive structural comparisons allow at most one byte of final compositing error while separate boundary checks require exact CPU-array preservation.


## CPU simulation kernels

CPU differential growth now scatters point indices into neighboring cells in ascending order, eliminating per-cell concatenation and sorting while preserving force accumulation order. Reusable Float64 point buffers replace per-step point arrays, and frozen guide values are sampled once per point. The hot update loop is separate from the other geometry builders to improve first-use execution.

CPU deposition compiles its five frozen bilinear sampling stencils once per simulation, then reuses their indices and double-precision fractional coordinates for all 80 steps. Arithmetic order and Float32 stores are unchanged. Pigment and water buffers alternate instead of allocating every step. The 96×96 stencil tables use about 1.4 MiB of temporary memory and are released after the simulation; they are not a new persistent cache. Physarum similarly reuses its diffusion buffer and hoists periodic row/index work, retaining sequential agent deposits and random-number order.

Three fresh-worker browser trials, alternating version order, measured the following medians. Each worker runs six **different seeds** per kernel. Warm figures take the median of seeds 4–6 within each trial, then the median across trials; there are no simulation-result cache hits. Hashing and fixture setup are excluded from timings.

| CPU simulation | First invocation, before → after | Warm invocation, before → after |
| --- | ---: | ---: |
| Differential growth | 63.8 → 31.4 ms (2.0×) | 57.7 → 23.0 ms (2.5×) |
| Deposition | 207.9 → 55.6 ms (3.7×) | 201.8 → 58.6 ms (3.4×) |
| Physarum | 50.7 → 48.4 ms | 47.0 → 45.1 ms |

These are CPU-kernel measurements, not whole-preview multipliers. The deposition improvement benefits audits, CPU mode, and CPU portions of mixed graphs; the existing resident GPU deposition solver is unchanged. Guided trajectory integration measured about 5 ms once warm and was left unchanged. Flame orbit generation also remains unchanged and is a significant remaining CPU cost. No claim is made for speedups on every artwork or browser.

`benchmarks/gpu/cpu.html` runs the browser comparison and saves `cpu-results.json`. All 40 distinct cases (30 multi-seed kernel outputs and ten additional boundary cases), repeated in three trials, match the preceding `mixed-2` renderer exactly by SHA-256 of geometry or raw Float32 output. The ten additional cases are also fixed reference hashes in `benchmarks/cpu-simulation-reference.json`, covering extreme growth parameters, strong frozen velocities, and simulation grids of 1, 17, 96, and 129 pixels. Existing geometry/raster hashes and all sixteen Node test files pass.

All 71 complete-image before/after fixtures, including native exports, are byte-identical with no backend errors. The long sequence had intermittent timing spikes, including cached renders, so its timings are not used for speedup claims. A separate three-trial fresh-worker check (`cpu-preview.html`, `cpu-preview-results.json`) confirmed identical pixels and first-render medians of 394.2 → 315.2 ms for preview10, 227.4 → 185.0 ms for structural growth at 420px, and 481.5 → 443.2 ms for nested growth at 420px. Cached repeats remain approximately unchanged. These selected fixtures show 8–20% lower first-render time; they are not a gallery-wide average.

## Flame orbit loop

Flame now counts integer visits during orbit generation and accumulates each occupied pixel's intensity afterward. Frozen guide lookups and random Float32 intensity writes leave the orbit loop. Accumulation still performs one `Math.fround` per visit: replacing it with count × intensity would change the artwork. RNG order, orbit equations, burn-in, iteration count, and normalization are unchanged. The temporary visit grid uses four bytes per pixel instead of the previous eight-byte guide cache. Prepared transforms have a consistent object layout, and the swirl variation reuses its sine/cosine pair.

Against deployed `cpu-1` source `2620d84caade006d65246828831331c95323b9aa`, three alternating-order fresh-worker browser trials at 420px measured median first simulation **135.2 → 126.0 ms**, and warm simulation **122.6 → 112.7 ms** (about 7–8% lower time). Each worker used six distinct seeds; warm figures use the median of seeds 4–6, then the median across trials. This is a modest kernel improvement, not a universal preview speedup. Transform-layout/trigonometry changes alone did not provide a measurable gain in this browser. Timing variability remains visible in the raw report.

`benchmarks/gpu/flame.html` records the comparison in `flame-results.json`. All six flame outputs and the existing non-flame control cases match exactly in every trial. Ten extra flame cases cover generated/custom transforms, all variations, reordered/extra properties, out-of-bounds orbits, large seeds, and grid sizes 1–420. Fixed hashes from the preceding renderer live in `benchmarks/flame-reference.json` and are checked by `flame-test.mjs`; the same cases are included in the browser worker.

The corrected three-trial full-render comparison (`flame-preview.html`, `flame-preview-results.json`) uses matching module versions for each side's GPU configuration. All nine comparisons are byte-identical with no backend errors. Median first renders: structural recursive 420px **178.6 → 157.4 ms**, nested recursive 420px **211.4 → 201.5 ms**, and structural recursive native 900px **328.1 → 317.9 ms**. Cached preview repeats remain near the timer floor; no cached-render speedup is claimed. These selected fixtures are not a gallery-wide average.

All seventeen Node test files pass, including the new flame reference cases.

## Candidate audit preparation

Each candidate group now retains its evaluated 96px parent bundles and their neutralized counterparts while evaluating the normal, A-neutralized, and B-neutralized roots. Parent keys include dependency content, so edited graphs with reused IDs remain distinct. A group-local 12-entry LRU bounds retained parent roots, and a WeakMap associates neutralizations with those roots; this state is released after the group. The existing worker-wide caches remain unchanged. Parents are resolved lazily as candidates are visited. Every root composition, stack, symmetry operation, and simulation still runs independently for each ablation; audit thresholds, resolution, scoring, candidate order, and first-wins tie behavior are unchanged. This implements shared preparation, not field-demand pruning.

Three alternating-order fresh-worker browser comparisons against deployed `flame-1` (`9c8bb24975621e7c2a58994762f94797a1fe757c`) measured these median group times:

| Candidate group | Before | Prepared | Speedup |
| --- | ---: | ---: | ---: |
| Three guided candidates | 316.2 ms | 318.1 ms | Essentially unchanged |
| Three candidates with nested parents | 1201.2 ms | 191.6 ms | 6.3× |
| Three candidates with same-ID parent edits | 1209.0 ms | 323.1 ms | 3.7× |
| Stacks and weak contributions | 188.5 ms | 187.3 ms | Essentially unchanged |
| Three coupled-chemistry candidates | 121.0 ms | 110.6 ms | 1.1× |

The main gain is avoiding parent reconstruction when nested graphs exceed the existing six-entry worker cache. Simple simulation-dominated groups gain little. These are audit-group fixtures, not an average gallery generation speedup. The benchmark also verifies a two-candidate exact tie (753.7 → 149.4 ms). Every candidate's contribution metrics and every selected root match exactly across all three trials, with no GPU backend errors. Source preparation outside `chooseAuditedAsync`, preview rendering, and title inference are not included in timings.

See `benchmarks/gpu/audit.html` and `audit-results.json`. The Node reference fixture `benchmarks/audit-reference.json` was generated from the preceding renderer; `audit-preparation-test.mjs` checks synchronous and asynchronous CPU evaluation against it, including genome immutability.

All eighteen Node test files pass after the candidate-audit preparation change.

## Preview field quality

Preview scalar fields now use the output raster size (420px for gallery cards), with a 192px minimum for small scoring/audit renders. CPU and GPU source rendering and hybrid parents use the same policy. Source-context caches include the field size. Relief derivatives retain their 192-unit artwork footprint at every sampling size; simulation grids and particle control grids retain their established reference resolutions.

The saved terrace/fold/relief program `fixtures/terrace-2104286127.json` reproduces the old coarse-grid aliasing. `preview-quality-test.mjs` verifies that its 420px preview equals native rendering at the same size and reduces common-display error against 900px by at least 40%. The browser comparison `benchmarks/preview-quality.html` checks CPU/GPU parity and displays old, improved and full-resolution renders. Measured RGB RMS fell from 0.06347 to 0.03158 (about 50%); remaining differences are ordinary resolution-dependent sampling.

Validation runtime note: the existing exact-hash flame fixture for the custom transform with seed 4294967295 passes under the project's Node 18.7 runtime but differs under Node 24.22. The unmodified deployed implementation produces the same Node 24 mismatch; this preview change does not alter that histogram.


## Progressive collection generation

The audit worker now posts each completed group selection while continuing the remaining groups. Accepted selections append to the new gallery immediately and their 420px preview jobs take priority over queued non-priority work on the other worker. Existing cards are retained when generation completes; the full worker result remains the authoritative saved collection. All candidates, ablations, scoring rules, and final ordering are unchanged. Feedback/descriptors used for the generation are captured at its start, so interacting with an early result affects future generations rather than the in-flight selection process. Automatic naming still waits until rendering completes.

A partial collection is not saved to round history. Early favorites and votes are saved normally. Navigation terminates outstanding work and rejects stale selection messages; an audit failure restores the preceding collection. Once all audits finish, the completed collection is saved even if remaining thumbnail work is subsequently interrupted. The UI reports audit progress and the number of ready previews, and early rendered cards can be inspected or favorited.

A deterministic two-like, twelve-artwork real-worker fixture compared the completed `preview-quality-1` app (`eec259988b3961100c006a8e00702d62bfa72350`) against the integrated release in three alternating-order trials. Median time from Next collection to the first new canvas fell **916.5 → 199.4 ms (4.6× sooner)**. Entire-collection completion fell **1177.5 → 954.5 ms (19% less time)**. Audit-batch completion was essentially unchanged (**821.4 → 842.4 ms**): preview work overlaps it. Every final program ID, ordering, and audit metric matched exactly in all trials. These measurements include the real app, both workers, proposals, GPU preparation, audit work, and visible canvas updates; automatic naming is disabled. They are a single fixture's responsiveness results, not a gallery-wide speed guarantee.

`benchmarks/gpu/progressive-live.html` runs this comparison with isolated in-memory storage and seeded proposal randomness. `progressive.html` uses controlled worker messages against the actual app UI to check 17 behaviors, including early previews/favorites, duplicate messages, failed-candidate exclusion, unchanged final ordering, card retention, cancellation/stale messages, error recovery, and the no-likes path. Neither harness writes the user's browser library. `progressive-generation-test.mjs` checks synchronous/asynchronous selection callback ordering and unchanged results.

## Preview field quality

Preview scalar fields now use the output raster size (420px for gallery cards), with a 192px minimum for small scoring/audit renders. CPU and GPU source rendering and hybrid parents use the same policy. Source-context caches include the field size. Relief derivatives retain their 192-unit artwork footprint at every sampling size; simulation grids and particle control grids retain their established reference resolutions.

The saved terrace/fold/relief program `fixtures/terrace-2104286127.json` reproduces the old coarse-grid aliasing. `preview-quality-test.mjs` verifies that its 420px preview equals native rendering at the same size and reduces common-display error against 900px by at least 40%. The browser comparison `benchmarks/preview-quality.html` checks CPU/GPU parity and displays old, improved and full-resolution renders. Measured RGB RMS fell from 0.06347 to 0.03158 (about 50%); remaining differences are ordinary resolution-dependent sampling.

The integrated release includes both preview field quality and progressive generation. All twenty Node test files, seventeen UI lifecycle checks, the three-trial real-worker selection comparison, and CPU/GPU preview-quality checks pass.

## Exact early audit rejection

Candidate selection can stop an audit after the normal render and the A-neutralized render. For the measured contribution `a`, every possible second contribution has `minimum ≤ a` and `balanced ≤ 1`; if `a < .02`, the candidate cannot pass at all. The score bound includes the candidate's exact visual-descriptor penalty and preference adjustment, using the same floating-point operation order as the completed score. If even this optimistic score cannot beat the incumbent, the B-neutralized composition, its stacks/simulations, and remaining RMS calculation are skipped. The incumbent is always fully audited, ties retain the first winner, and non-finite bounds fall back to normal evaluation. There is no approximate low-resolution screening or changed acceptance threshold.

This reduces remaining audit work; it does not reject a candidate before all rendering. The normal and first neutralized 96px renders are still needed. Some groups allow no pruning. The engineering option `{earlyReject:false}` (sixth argument of `chooseAudited` / `chooseAuditedAsync`) retains exhaustive evaluation for verification; `{stats}` records candidate, full-audit, and skipped-second-ablation counts.

Three alternating-order fresh-worker browser trials against integrated source `a1e40117def421dbc90c94a311f44e487e481835` retained exactly identical selected roots and contribution metrics. Six of seventeen candidates skipped their second ablation in each trial (45 rather than 51 root evaluations, before accounting for stacks). Median group times were guided **318.3 → 280.4 ms**, nested parents **176.0 → 167.8 ms**, edited parent graphs **317.4 → 306.2 ms**, and coupled chemistry **113.2 → 106.5 ms**. Groups without pruning were stacks **182.0 → 187.9 ms** and ties **151.8 → 151.6 ms**. This is a workload-specific audit saving, not a universal rendering speedup.

`audit-rejection-test.mjs` verifies the upper bound against completed scores across threshold-adjacent values, zeros, wide contribution ranges, penalties, and preference adjustments. It also compares pruned/exhaustive synchronous and asynchronous selectors with and without personalized scoring, including streamed winner order. Existing audit-reference fixtures continue to check against the preceding implementation.

The real twelve-artwork collection fixture, with progressive generation already enabled on both sides, also preserved every final program ID, ordering, and selected audit metric in three trials. Median audit-batch time fell **837.8 → 743.3 ms (11% less time)**; full collection completion fell **944.0 → 856.6 ms (9% less time)**; first preview was **192.6 → 183.9 ms**. The first-preview difference is small relative to browser timing variability. See `rejection-live-results.json`. All twenty-one Node test files pass, including exhaustive-versus-pruned personalized scoring and bound checks. The sharper preview fields and progressive UI remain enabled.

## Exact audit scheduling and demanded fields

Audit selection now fully checks the first candidate to establish an incumbent and measured contribution hints. Later candidates check the historically weaker parent first (separately for each operator, role reversal and stack). Their exact optimistic score bounds determine the order in which remaining checks finish. Original candidate ordinals break score ties, including an equal-bound candidate that appeared before the incumbent. Groups still stream one final winner in original group order.

Audits request only color from the final composition and symmetry stage. Height calculations used by relief/iridescence and simulation inputs remain intact; unused bundle-field averages, final symmetry transforms, and independent output-height calculations are omitted. Some GPU kernels still produce auxiliary outputs alongside color. Intermediate stack bundles and neutralized parents materialize auxiliary fields lazily on first demand, caching the original Float32 calculation. Parent graph caches still contain full bundles, and preview/export rendering continues to request full outputs. This is exact dependency-based work elimination, with unchanged audit resolution, thresholds, simulation steps and scoring.

The sixth selector argument accepts independent engineering switches `adaptiveSide:false`, `orderCandidates:false`, and `pruneFields:false`. Together they restore the preceding release's scheduling and fields. `earlyReject:false` additionally disables score-bound rejection. These switches are used for incremental timing and exhaustive equivalence tests, not user-facing quality settings.

`benchmarks/gpu/exact.html` compares the unchanged previous release with side selection, side selection plus bound ordering, fields alone, and all three. It uses five alternating-order fresh-worker trials, both the nested/edited/stacked fixture suite and a generated eight-group collection, and verifies exact winners and labeled metrics in every configuration. `exact-live.html` measures the real twelve-card app flow with isolated test storage. Run `benchmarks/gpu/serve.py --baseline <previous-source-checkout> --port 5179` to reproduce. Saved reports are `exact-results.json` and `exact-live-results.json`.

Against release `4a71f8db705bda56132e1166664959e067d6c2d8`, the final five-trial browser medians were:

| Configuration | 17-candidate fixtures | 24-candidate generated collection | Second checks skipped (generated) |
| --- | ---: | ---: | ---: |
| Previous release | 1,220.0 ms | 2,701.6 ms | 4 |
| Adaptive parent side | 1,184.0 ms | 2,682.3 ms | 6 |
| Side + bound ordering | 1,224.1 ms | 2,643.3 ms | 7 |
| Demanded fields alone | 1,114.1 ms | 2,563.7 ms | 4 |
| All three | 1,122.4 ms | 2,420.6 ms | 7 |

Combined savings were about **8%** for the fixtures and **10%** for the generated audit workload. Several trials had large scheduling outliers, retained in the raw report; small differences between scheduling variants should not be treated as precise standalone speedups. Skipped-check counts were deterministic. All configurations preserved exact winner identities and metrics.

The final three-trial real-app comparison retained all selected program IDs, order and metrics. Median audit time was **755.1 → 629.2 ms (17% less)**; complete twelve-card generation was **870.3 → 740.7 ms (15% less)**; first preview was **186.6 → 167.8 ms**. These are workload-specific incremental improvements over the previous early-rejection release, not a universal renderer speedup.

### Browser persistence

The gallery saves its packed session in IndexedDB (`prodegal`, `sessions`, `current`). Each asynchronous transaction commits an entire structured snapshot atomically, and writes are serialized to preserve edit order. Favorites, feedback, collection history, titles, and descriptors are included. Small UI settings still use localStorage.

On first launch, existing `prodegal-v4` (or v3/v2) localStorage data is loaded and saved to IndexedDB; legacy keys remain untouched as a migration fallback. Subsequent launches prefer IndexedDB. A failed read stops startup instead of replacing saved data. Failed writes leave the previous committed session intact and prompt the user to export their library. Library exports contain favorites, collections, and titles, not voting history. Browser data remains device-local.

`storage-test.mjs` checks migration precedence, queued snapshots, transaction aborts, retries, and reopening with a transaction test double. Browser benchmark frames use isolated IndexedDB names to avoid touching a real library.

## Structured spatial transforms

The spatial grammar now includes six deterministic families, available inside any scalar field expression, on a layer, on a complete source artwork, and on a hybrid root:

| `mode` | Controls and behavior |
| --- | --- |
| `kelvin` | Circle inversion; `radius`, `cx`, `cy`. Exchanges inside/outside and supports off-center compositions. |
| `mobius` | `variant: 'disk'` preserves the radius-0.5 disk before view placement; `'plane'` uses a fractional linear map. `strength` and `direction` control its complex parameter. |
| `logPolar` | `ratio` sets the scale repetition, `sectors` the integer angular repetition, `spiral` couples angle and log-radius (`0` gives pure scale repetition), and `radius` sets the reference scale. |
| `wallpaper` | `group: 'p4g'`, `'p3m1'`, or `'p6m'`; `frequency` controls lattice density. These add square/triangular lattice symmetry rather than re-enabling the retired simple tile/brick/glide generators. |
| `hyperbolic` | Reflection triangle `(p,q,2)` with `1/p + 1/q < 1/2`; `view: 'disk'`, `'halfPlane'`, or `'strip'`. The default is `(5,4,2)`. Points outside the view domain are zero/transparent. |
| `joukowski` | `radius` controls `z + radius²/z`. Generated maps use `direction: 'forward'`, a continuous pullback away from the pole. `'inverse'` (the manual default) selects the exterior quadratic branch; arbitrary source images can reveal its slit discontinuity. |

All maps accept artwork-space `cx`, `cy`, `angle` (radians), and `zoom` view controls. Circle inversion rotates its local coordinates back into the original frame. Maps sample output coordinates into the source. Except for the explicit inversion center, these view controls place the map rather than modify the source artwork.

The existing `symmetry` property accepts the new modes as well as the original symmetry modes. A field wrapper uses `{op:'transform', symmetry:spec, a:subprogram}`. For example:

```js
// Mirror first, then bend the entire result away from a centered composition.
const mapping = {
  mode: 'sequence',
  steps: [
    {mode: 'mirrorX'},
    {mode: 'mobius', variant: 'disk', strength: 0.5, direction: 0.8}
  ]
};
const field = {op: 'transform', symmetry: mapping, a: existingField};
// Alternatively: layer.symmetry = mapping; genome.symmetry = mapping;
// or hybrid.graph.nodes[hybrid.graph.root].symmetry = mapping.
```

Sequence order is application order; each step transforms the previous result. Generated sequences are bounded to three stages. Discovery and mutation sample the new families with bounded parameters; preference features distinguish families, wallpaper groups, hyperbolic views, and scale/spiral repetition. Program descriptions and ingredient lists show their names. Saved programs carry the complete specifications, and old programs retain their existing rendering definitions.

Sampling uses area-weighted mip pyramids with derivative-based level selection. `boundary` may be `'mirror'` (default for most maps), `'repeat'` (default for log-polar), or `'transparent'`. Singular samples use the source mean, or zero with transparent boundaries; coordinates are never clamped into long edge streaks. Vector fields use analytic inverse coordinate Jacobians, including mirrored boundary orientation. Vectors project onto mirror tangents at seams (and vanish at mirror intersections), avoiding arbitrary normal-direction flips. Wallpaper stabilizers average equivalent transports, and hyperbolic triangle seams use tangent projections. Nonlinear maps do not preserve Euclidean distances or incompressibility.

WebGL2 shaders are the default for all six families wherever the renderer uses GPU acceleration. Coordinate maps, area-weighted mip reduction, trilinear footprint sampling, analytic vector transport, and transform sequences stay in GPU textures with no intermediate readbacks. Arbitrary field wrappers participate in resident subtree evaluation, including normalization; layer and hybrid mappings share the same kernels. The CPU implementation remains the reference and the fallback when WebGL2 is unavailable or the renderer deliberately uses CPU evaluation for small audits. These are filtered raster transforms, so detail beyond the source resolution is averaged rather than reconstructed analytically.

Validation: `spatial-transforms-test.mjs` checks mathematical identities, every family and view, arbitrary subtree application, ordering, generation/preferences, serialization, poles, and native sizes. Open `benchmarks/gpu/spatial-transforms.html` through a local server rooted at `art-gallery` to run CPU/WebGL parity and no-readback checks and see a visual comparison; the page also offers a 900px export-size suite. The Float32-vs-double RMS limits are `1e-4` for scalar fields, `0.002` for transported vectors, and 2 byte levels for final images; quantized material comparisons allow `0.002` in normalized color. Transform kernels must perform zero readbacks, and resident field images must perform exactly one final readback. The audit and renderer regression tests pin pre-expansion programs in `fixtures/audit-programs.json` and `fixtures/grammar-regressions.json`, so grammar changes cannot change their reference workloads.

## Composable fields, materials, and image stages

The six composability extensions are available in generated discoveries and mutations as well as saved program recipes. Existing v2/v3 fields, treatments, effects, and hybrid mask expressions retain their original rendering definitions.

1. **General deformation:** `{op:'deform', a:scalarExpression, type:'bend', amount:.6}` applies any of the ten shape coordinate maps to an arbitrary scalar subtree. Image stages with the same `op` deform layers, complete sources, or hybrid results. Existing shape-local warps remain analytic; general wrappers use derivative-based mip filtering of the evaluated raster. Boundary modes are `repeat` (default), `mirror`, and `transparent`. Coordinate-map order retains the established shape-warp convention: maps are evaluated in listed order along the output-to-input lookup.
2. **Material chains:** keep the layer's existing `treatment` for mark generation, then add ordered `pipeline` stages such as `glaze`, `iridescent`, and `relief`. For example, stippling followed by glaze and relief retains the stipple coverage. Each material stage has its own `amount` (default 1), optional scalar `field` controlling height/concentration, and optional scalar `mask`. Iridescence accepts `frequency`; relief accepts `light`.
3. **Shared scalar inputs:** a hybrid mask `{op:'field', field:scalarExpression}` evaluates the full source-field vocabulary, including shapes, simulations, structures, transforms, and deformation. Inside it, `{op:'channel', parent:'a'|'b', channel:'height'}` reads a parent. These names follow the established hybrid role reversal. Source expressions can read a complete saved source or hybrid with `{op:'artworkChannel', artwork:savedProgram, channel:'density'}`. The referenced recipe is embedded in JSON. Existing hybrid `cells`, `multiply`, and `warp` expressions keep their legacy meanings; the explicit `field` wrapper selects source-field semantics. `invert`, `ridge`, `threshold`, `constant`, `radial`, and `noise` are also available to source expressions.
4. **Unary image stages:** `layer.pipeline`, `source.pipeline`, and `hybridNode.pipeline` accept an ordered chain of material stages, all six existing image effects, `deform`, and `transform`. Each color effect may have a scalar `mask`; no second artwork is needed. Layer stages run before layer symmetry/compositing; source stages run after existing source effects and symmetry; hybrid stages run after its composition, stacks, and symmetry. Put `transform` stages inside the chain to choose different effect/transform ordering. `withImageStages(program, stages, rng)` returns an independently identified copy without changing the input's random marks or grain. It does not create a dummy second parent. Hybrid stages participate in the original two-parent contribution audit.
5. **General velocity inputs:** every existing `flow` slot now accepts fluid, `{op:'gradient', field:scalarExpression, amount:1}`, `{op:'curl', field:scalarExpression, amount:1}`, explicit `{op:'vector', x:scalarExpression, y:scalarExpression, amount:1}`, `{op:'vectorMix', a:velocity, b:velocity, amount:.5}`, `{op:'vectorTransform', a:velocity, symmetry:spec}`, or `{op:'vectorChannel', artwork:savedProgram}`. Hybrid control expressions can instead bind `vectorChannel` to `parent:'a'|'b'`. Components map scalar 0–1 to signed velocity; gradient/curl magnitudes are capped before `amount` scales them. Velocities use the existing simulation-grid convention, so they work in source advection, filament rendering, structure flows, and coordinate flow warps. This deforms or traces frozen fields; it does not solve a new coupled fluid simulation.
6. **Reaction inputs:** source reaction nodes accept independent `seedField` and `feedField` scalar expressions. Missing seed preserves the normal seeded initialization; missing feed preserves the normal feed regime. Both are sampled on the canonical simulation grid. Bound parent inputs are included in simulation cache scope, so an audit's neutralized parent cannot reuse the unmodified parent's chemistry.

Image-stage masks and material fields can use `{op:'channel', parent:'self', channel:'height'}` (or other available bundle channels) to inspect the preceding stage. On a standalone layer/image, absent chemistry defaults to neutral concentrations and absent velocity is derived from height. Local image density defaults to luminance; a complete hybrid bundle retains its existing density. Material/effect stages preserve coverage and geometry, while deformation/transform stages resample scalar channels and transport vectors with the inverse coordinate Jacobian. Raster structural channels are preserved across general image deformation; analytic segments are not claimed to remain undeformed geometry.

Example recipe additions:

```js
layer.treatment = 'stipple';
layer.pipeline = [
  {op:'glaze', amount:.8},
  {op:'relief', amount:.6, light:.25},
  {op:'bloom', amount:.4, mask:{op:'threshold', amount:.6, a:layer.field}}
];
layer.field = {op:'deform', a:layer.field, type:'bend', amount:.6};
layer.flow = {op:'curl', field:layer.field, amount:.8};

const reactionField = {
  op:'reaction', seed:41, scale:.4, detail:.4, bias:.5,
  seedField:shapeExpression, feedField:noiseExpression
};
const finished = withImageStages(existingHybrid, [
  {op:'deform', type:'twist', amount:.4},
  {op:'chromatic', amount:.3}
]);
```

Each saved Deform node has one `type` and its controls at the top level. Additional deformations are additional nodes. The execution compiler retains its eight-stage budget per attachment and bounded nested inputs/artwork references. Mutation and discovery sample the new operations; preference features and the inspector include their stages, drivers, and simulation inputs. Library storage/export retains the recipes. No manual program editor was added.

Image pipelines, all ten general deformation maps, and shared scalar hybrid masks now use the resident GPU path. CPU audits request only the channels needed by later stages; deformation coordinates and filtering footprints are shared across channels. Final GPU previews also omit unused geometry channels. Vector transport retains a shared double-precision Jacobian on the CPU to avoid unstable float finite differences near folds; its resampling remains on the GPU. Material masks derive common channels directly on the GPU. Unsupported hardware and existing simulation boundaries retain their CPU fallback.

Source bundles reuse already-rendered height, height-only artwork references skip shading when their dependencies permit, and GPU reaction preparation traverses seed/feed inputs and image-stage fields. Bound simulation caches remain scoped to their parent inputs.

`composability-test.mjs` covers all ten maps on arbitrary scalar inputs, ordered stages and masks, stable unary randomness, scoped parent channels and caches, all vector input forms, seed/feed controls, audits, generation, validation, and storage. `benchmarks/gpu/composability.html` compares ten examples against CPU rendering at 193px or `?size=900`, including saved hybrid references. The browser checks passed at both sizes with no GPU errors; maximum image RMS was below 0.04 byte levels (limit: 2). The 25 existing Node test files and the additional `pipeline-optimization-test.mjs` pass. The optimization regression tests check demanded channels, shared coordinate plans, and exact height-reference equivalence. `benchmarks/gpu/optimization.html` compares 26 GPU pipeline cases, including velocity transport and all derived masks. `optimization-performance.html` compares warmed renders with a previous checkout served by `python3 benchmarks/gpu/serve.py --baseline /path/to/previous/art-gallery`; timings are hardware-dependent.

Operation names in JSON use `treatment: "applyPalette"` (formerly `pigment`) and hybrid `method: "shade"` (formerly `material`). Loading a saved session migrates every favorite, ancestor, nested artwork reference, method stack, and lineage record before rendering. IDs, titles, collections, and feedback are preserved. The original session is retained in IndexedDB’s `sessions` store under `before-operation-rename-v1`; the current record is rewritten only after validation and successful backup. Older library imports are normalized too, and exports use the new names.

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

### Single-deformation recipes

Persistence and exports serialize one deformation per node. Scalar chains nest through `a`; image chains are successive entries in `pipeline`. The viewer exposes the same nodes, with Type, Amount, and other controls directly in the inspector.

Old `warps` arrays migrate automatically on load/import, with a backup before storage is replaced. Migration records `_compose: true` on intermediate nodes in an old coordinate chain so the compiler can retain one raster sampling pass; independently authored stages retain their separate sampling boundaries. `coordinateSpace: "shape"` retains analytic shape-local coordinates. Both are execution metadata, hidden from the inspector. Runtime lowering still uses coordinate arrays internally for CPU/GPU kernels; those arrays are no longer the saved node format.

### Legacy guided compositing

Existing chromatic `effects` hybrids serialize an explicit `operations` sequence: `chromaticDispersion`, then `legacyGuidedComposite`. Other stacked operations remain in order. The sequence shares its enclosing hybrid's controls and mask: A/B follow the existing role reversal on the first operation; subsequently A is the previous result and B is the original second input. Dispersion samples B using A's orientation when enabled. The compatibility compositor uses that result as foreground, B as background, and A as the additive color guide.

Its fixed color formula is `B*(1-t) + foreground*t + A*0.18*t`, clamped to 0–1, where `t=clamp(normalize(mask)*1.5)`. The compatibility operation also retains the old non-color bundle merging. The loader validates this pair and compiles it to the established fused CPU/GPU implementation, preserving old pixels and rendering performance. Storage migration backs up the prior record before replacement. The viewer previews the dispersion separately, without the mask or color addition, and exposes the compatibility operator by name.

Legacy Guided Composite is not registered as a generation method. New spatial-effect generation excludes the old chromatic variant; ordinary chromatic post-processing remains available. Other historical masked effects are unchanged. The dispersion inspector has no redundant Effect selector.

### Fractal noise controls

`fbm` (Fractal Noise) and `ridged` accept `basis` (`value` or `perlin`), `frequency`, integer `octaves` (1–12), `lacunarity` (greater than 0, at most 8), and `persistence` (0–1), plus `seed`. One octave produces ordinary noise. CPU and resident GPU paths implement the same controls. Existing recipes retain value noise, five octaves, lacunarity 2.03, and persistence 0.5; field Scale becomes Frequency = 2 + 12 × Scale. The old `noise` alias becomes `fbm`. Hybrid-mask noise retains literal frequency and its unrotated coordinate convention using `coordinateSpace: "legacyMask"`. No existing recipe is switched to Perlin. Load/import backs up stored data before migrating; saved JSON contains the explicit controls.

Generator inspector fields now follow their actual consumers. Ignored Scale/Detail/Bias fields and unused driver connections are omitted. Retained fields use operation-specific labels and derived values (e.g. Voronoi Site count, Julia constants, reaction feed/kill regime). Legacy parameters that control multiple behaviors remain clearly labeled as coupled controls; their rendering semantics are unchanged. Explicit flame transforms are inspectable. This audit covers field generators, structural generators, simulations, and the distinct legacy hybrid-mask generator implementations.

### Independent Fluid controls

Fluid recipes store `seed`, `vortexCount`, `dyeFrequencyX`, `dyeFrequencyY`, and `viscosity`. Dye frequencies are angular frequencies across the image. Each consuming connection selects Dye, Vorticity, Speed, or Velocity with a `fluidChannel` reference to the physical Fluid source. The viewer draws these as direct connections, without selector nodes or an Output setting. Compilation lowers channel references to the renderer’s internal sampling selector.

Old recipes migrate exactly: `vortexCount = 5 + floor(8 * detail)`, `dyeFrequencyX = 12 + 30 * scale`, `dyeFrequencyY = 8 + 20 * bias`, and `viscosity = 0.015 + 0.06 * bias`. Bias below 0.34 selects Dye, below 0.67 selects Vorticity, otherwise Speed. Explicit controls override legacy values. CPU and GPU simulation preparation share the mapping, and new generation/mutation uses independent fields. Stored recipes are backed up before migration.

### Independent reaction rates

Reaction–diffusion stores `feedRate` and `killRate` independently. Old `detail` regime selectors migrate to their exact historical pair; explicit rates take precedence. CPU and GPU simulation use the same rate resolution. The inspector displays Feed rate and Kill rate separately, while Feed variation remains unchanged. Library migration backs up the previous data before saving.

### Growth input defaults

Differential Growth stores `growthBias` (default `0.5`) and `growthVelocity` (default `[0, 0]`). These uniform values are used only when `driver` and `flow`, respectively, are unconnected. Connected fields override the corresponding constant. The inspector always shows both inputs, displaying either the source or constant. Old artwork gains the historical defaults during backed-up library migration.

### Contour operations and curve growth

`isocontour` accepts scalar input `a`, `isoLevel` (default 0.5), and stroke `width` (default 0.002 image-width units). Marching squares extracts every level-set component on a fixed 128×128 grid. Its output is a contour image; generated curve geometry is retained internally for downstream growth.

`distanceTransform` takes image `a` and a binarization `threshold` (default 0.5). It produces an SDF in image-width units: negative within bright stroke thickness, positive in dark pixels, including enclosed dark holes. Two exact Euclidean distance transforms with a half-pixel boundary correction determine the values. Distances do not wrap, normalize, or clamp to 0–1. Uniform images use finite signed saturation at approximately the image diagonal. The preview uses blue for negative distances, white for zero, and orange for positive distances; this is visualization only. Use Linear Remap explicitly when a downstream effect needs a 0–1 range.

Differential Curve Growth accepts `initialContours`, a contour image. Isocontour and structural generators supply their original paths directly; other images are thresholded and thinned to centerlines, then traced into paths split at junctions. Open endpoints stay anchored. Without a connected image the historical random circle is unchanged. Old `initialField`/`isoLevel` recipes migrate to an explicit `initialContours: {op: "isocontour", a: ..., isoLevel: ...}` connection, preserving the extracted geometry. Iso-level belongs only to Isocontour.

Initial curves are resampled using subdivision spacing. Subdivision stops at 420 points per curve and 12,000 total; initial contours over budget produce an explicit error rather than dropping curves. Raster contour recovery uses a fixed 128×128 grid and may miss finer features. Cached geometry supports the existing accelerated rasterization path.

Examples include star/open/multiple-loop growth, terraced distances from growth, branch contour halos, fracture plates, distance-warped tile patterns, and relief lighting from branch distances. Run `node art-gallery/contour-ops-test.mjs` and `node art-gallery/curve-growth-test.mjs` for topology, SDF signs, distance accuracy, migration, renderer, and inspector checks.

### Branches controls

Branches stores its candidate attractor count, starting coordinates, attraction/removal distances, growth step length, upward bias, flow influence, iteration/point budgets, base width, and downstream thickness scaling explicitly. Unconnected inputs use `attractorDensity` (0.5) and `branchVelocity` ([0,0]); connected fields override those constants. Candidate retention remains `0.15 + 0.85 * density`.

`maxChildren` limits outgoing branches per point (0 means unlimited; 1 prevents forks). `minForkSpacing` measures distance along the existing tree between fork points, rather than Euclidean distance. A new second child creates a fork only if all other forks are sufficiently far away; additional children at an existing fork remain subject to the child cap. Attractors choose the nearest eligible point, and fork eligibility is checked again when growing to handle multiple forks in one iteration. Legacy defaults impose no branching constraints and preserve old geometry exactly. Library migration backs up old recipes before saving.

### Fracture controls

Stress fractures stores explicit crack width, initial tip count, iteration count, step length, random turning range, branch probability, branch angle bounds, total tip limit, guide strength/sampling distance, and random starting-position/direction bounds. Angles are in radians and spatial values in image-width units. The 128×128 collision grid stays fixed. Tip IDs use 32-bit storage so higher user-configured tip limits do not alias. A constant unconnected fracture guide has zero gradient; the inspector keeps guide strength/sampling visible but disabled. Migration preserves the old formulas and random-number sequence, with backups before saving.


### Generator/simulation control audit

The generator inspector uses `dist/generator-settings.js` as the shared vocabulary
for explicit artistic controls. Legacy recipes derive identical defaults; import
and session load persist those defaults, with the original session backed up under
`before-generator-controls-v2`. Existing identities and Favorite metadata are retained.
CPU and GPU implementations consume the same settings. Numerical solver grids,
pressure-solver iteration counts, and geometry quadrature remain internal.

- Noise: basis, octave controls; octave-only settings remain visible but disabled for one octave.
- Cells, waves, gyroid, Julia: site count/mode, independent wave components, frequency, Julia constant, escape radius, iteration limit and view scale.
- Shapes: independent coordinate scale, band frequency, fill/outline sharpness and star indentation; irrelevant profile controls are disabled.
- Reaction–diffusion: random spot initialization, connected-pattern mapping, diffusion coefficients, iteration count and feed modulation, alongside separate feed/kill rates.
- Fluid: independent initialization strength/radii/dye controls, time step and duration, alongside viscosity and vortex count.
- Differential Curve Growth: independent spacing, line width, forces, duration, history and random initialization; contour-input mode disables circle-only controls.
- Branches and stress fractures: retain their previously audited controls; collision grid resolution remains internal.
- Physarum: population, sensors, steering, motion, deposition, trail diffusion/retention and guide/flow strengths.
- Pigment deposition: initial drops/concentration, absorption, diffusion, deposition limits, edge deposition, duration and flow strength.
- Tile grammar: grid, width, connection probability and guide influence.
- Fractal flame: explicit transforms or random transform controls, sample budget, burn-in, view scale and guide intensity.
- Gabor: independent cell/carrier frequencies, orientation, envelope falloff and guide/flow strengths.

Unused controls remain gray with `---`; unconnected scalar/vector inputs show their
constant defaults. `generator-audit-test.mjs` covers default preservation, migration
idempotence, renderer sensitivity and validation. Viewer generator tests cover names,
input defaults and disabled states across the catalog.

## Rendering demand and reference reuse

GPU graph evaluation now propagates required auxiliary channels backward through
parents and image pipelines. Cache entries include their channel requirements, so
siblings requesting different channels cannot reuse an incomplete bundle. Color
and height remain conservative core inputs; operation stacks retain core channels
for compatibility. Unused velocity, chemistry, coverage, and derived structural
channels no longer need to be generated, averaged, transformed, or cached.

Native CPU reference bundles are lazy. The GPU planner builds 420px canonical
references only inside simulation input cones (including simulations in stacks).
Reference inputs, solver grids, iteration counts, and rendering formulas are
unchanged. Full-reference/full-channel options remain available as engineering
controls. See `benchmarks/gpu/demand.html` and `graph-demand-test.mjs`.

### Embedded graph editor

“Inside this artwork” shows a graph image and opens the shared editor in gallery mode. Save & Exit persists the edited artwork; Exit without Saving discards its isolated draft. After changing the editor or gallery engine, run `npm run build:graph-editor` from `art-gallery/` (requires the existing `graph-viewer` dependencies). Deploy the resulting `dist/graph-editor/` along with the gallery.

### Random growth input policy

Gallery generation now evaluates proposed differential-growth inputs at the
renderer’s 128px contour extraction resolution. It accepts nonempty inputs with
at most 16 paths, 10 image-widths of total path length, 600 points after resampling
at the growth node’s spacing, and 6,000 potential points across those paths
(using each path’s initial count or `maxCurvePoints`, whichever is larger).
Raster inputs additionally need at most 20% coverage at the renderer’s 0.25
thinning threshold. Explicit Isocontour and geometric paths are assessed directly;
a filled shape behind Isocontour is valid if its extracted boundary is modest.
These are generation budgets, not editor schema restrictions or render limits.

Candidates include shape/noise/wave contours, branches, fractures, tile paths,
short growth outputs, streamlines, contour bands, and hatching. Expensive input
simulations and saved-artwork references are rejected before partial evaluation.
After three replacement attempts, generation uses a simple loop (or the built-in
circle for extreme inherited spacing). A 256-entry metrics cache limits repeated
checks. Depth limiting preserves growth’s contour input instead of substituting
noise; mutation and crossover recheck the final result. Existing saved recipes
and manual editor connections are not migrated or restricted.

`node --test growth-input-policy-test.mjs node-generator-test.mjs` covers the
reported slow artwork, depth limiting, candidate variety, deterministic evolution,
parent immutability, and fallback behavior. The browser check at
`benchmarks/gpu/growth-policy.html` exercises 240 discovery/mutation/crossover
outputs per renderer setting and checks CPU/GPU-enabled generation agreement.

## Preference-guided generation

New gallery collections use the shared semantic sampler and completed-collection
ranking learner described in [GENERATOR.md](GENERATOR.md). Open Generation lab
from the header to inspect abstractions, probabilities, and temporary weight
overrides. Its source is in the sibling `generation-lab/` directory.


## Fast title retrieval experiment

`/title-retrieval/` compares fixed image features and SigLIP 2 image embeddings against the same bank of prewritten song titles, with a random-source control. The bank comes from visual inspection of 96 unfiltered gallery outputs; 48 separate seeded images are held out for retrieval review. The report includes complete titles, factual observations, creative associations, matched outputs, device timings, and browser-local user ratings. This earlier study is historical; production embedding naming is documented below. Reproduction and methodological limits are documented in `benchmarks/title-retrieval/README.md`.

## Default embedding titles (December 14, 2026)

The gallery now loads and warms SigLIP 2 before revealing its initial collection, with a download-progress screen and retry/CPU recovery controls. Each new artwork is matched by exact cosine search against the 1,000-image bank, then receives a title from its source’s pool before its canvas appears. Existing named favorites stay unchanged. Settings → Naming selects WebGPU fp16 (default) or CPU/WASM fp32. Each runtime uses its corresponding index; full-precision CPU queries must not use the half-precision GPU index. Quantized CPU embeddings are deliberately not used.

Generate New Title loads the language component of Qwen3.5 4B on demand (AutoModelForCausalLM, q4 embeddings/decoder, pinned revision above). It uses the measured direct thematic one-title prompt with all current titles for the retrieved source; it does not load or run the vision encoder. Generation uses WebGPU, thinking disabled, temperature 0.8, top-p 0.9, top-k 40, repetition penalty 1.08, a 32-token cap and first-line/EOS stopping. Capped or unusable answers receive at most one repair attempt. It runs only on an explicit Generate New Title click. The candidate appears inline in the progress-message area on the card and artwork detail, with accessible ✓ accept and × reject buttons. A proposal does not change persistent data. Accept changes the artwork’s title and appends only that accepted phrase to the source pool; Reject discards the suggestion. Navigating away preserves a pending suggestion for this session. Additions live in the packed IndexedDB session as `titleAdditions`, survive Start fresh, and merge through library export/import. Naming brief shows the matched source and its complete title pool.

Tests: `node --test embedding-names-test.mjs qwen-titles-test.mjs library-test.mjs exploration-test.mjs storage-test.mjs session-writer-test.mjs`. The earlier 96-image study remains historical.

## Keep the local gallery running

On macOS, double-click `start-local.command` or run `npm run start:background` from `art-gallery`. This registers a loopback-only server with the current login session, independent of Codex and terminal lifetimes. Open http://localhost:5173/. Run the launcher again after logging out or restarting the machine. Logs are in `/tmp/prodegal-local.log` and `/tmp/prodegal-local-error.log`. To stop it, run `launchctl remove com.prodegal.local-gallery`. `npm start` remains available for foreground development.
