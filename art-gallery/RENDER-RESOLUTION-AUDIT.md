# Preview and full-resolution visual behavior audit

Scope: v1 legacy Canvas rendering, v2 fields/layers, v3 hybrid DAGs, CPU and GPU implementations, worker dispatch, previews (420px), details (900px), PNG exports (1600px), and 96px selection audits.

Higher-resolution sampling of a field is intentional and remains supported. Pixelwise equality across sizes is not the contract. The same saved program must preserve its geometry, material scale, simulation state, stochastic decisions, stroke footprint, and effect parameters. Subpixel antialiasing and newly resolved field detail are allowed.

## Findings and remediation catalogue

| ID | Feature / implementation | Resolution-dependent behavior | Remediation |
|---|---|---|---|
| R01 | Field `warp`, CPU / GPU | Preview uses flattened-array offset (row carry at right edge); native uses a 2D scaled offset. | Use one normalized 2D sampling rule. |
| R02 | Geometry: growth, branches, tiles; composite retained geometry | Minimum radius and edge ramp in destination pixels; stamp count changes with resolution. Fracture was fixed separately. | Share the reference-space footprint for every retained geometry kind. |
| R03 | Source iridescence | One-pixel derivative stencil shrinks with output size, changing the incidence/color of sharp boundaries. | Fixed artwork-space derivative stencil, as already done for source relief. |
| R04 | Source filaments | Subdivision count grows with resolution, accumulating more opacity; preview/native integration uses different formulas. | Fixed artwork-space integration and deposition spacing. |
| R05 | Stipple / source filament stamp floors | Minimum radius stays in destination pixels. | Scale the minimum with the artwork. |
| R06 | Source particles | Rejection and integration sample differently resolved fields, changing accepted particles and later RNG consumption. | Freeze the stochastic control field and trajectory decisions; rerasterize retained paths at native resolution. |
| R07 | Flame source / recursive hybrid | Orbit count grows with output pixel count; histogram and driver lookup change with it. | Freeze stochastic simulation state on a documented reference grid, like reaction/fluid. |
| R08 | Grain, CPU / GPU | RNG advances once per output pixel, producing a different random layout and apparent grain size. | Sample a fixed seeded grain field in artwork coordinates. |
| R09 | Directional / chromatic effects | Destination-pixel minima and rounding alter small effect distances; nearest-neighbor offsets jump. | Reference-space distances with bilinear color sampling. |
| R10 | Hybrid gradients: normals, edges, curl fallback, vorticity, guided, relief, iridescence | Several use one-pixel stencils; native multipliers assume 512px although normal previews use 420px. | Shared 420px artwork-space derivatives in both backends. |
| R11 | Hybrid mask warp | Preview offset is 11 pixels; native assumes 512px reference. | Same normalized offset at every size. |
| R12 | Hybrid source sampling | Preview shifts color by half a pixel; native reads unshifted. | One coordinate convention for display-size source bundles. |
| R13 | Hybrid guided particles | Gradient/flow balance and minimum stamp radius change; density decisions can change random path layouts. | Stable reference controls and normalized stroke footprint. |
| R14 | Hybrid growth, fracture, deposition, coupled chemistry | Rebuild topology / nonlinear simulation from differently sampled parent controls. | Freeze generative controls per program; native rasterization and material sampling remain independent. |
| R15 | Legacy contour / wave families | Raster capped at 800px; 1600px export enlarges the 800px raster. | Evaluate the analytic field at requested size. |
| R16 | Field / hybrid min-max and histogram normalization | Recompute extrema / histograms on output grid; can globally recolor or rebalance masks. | Measure extrema and histograms on fixed reference lattices while retaining native field samples. |
| R17 | Hybrid parent reference | Source particle integration defaults differ (512 inside hybrids vs 420 standalone) and legacy 512 benchmarks leak into native scaling. | Explicit shared artwork reference rather than implicit output-size branches. |
| R18 | Previously corrected fracture regions/density and relief | Region connectivity, crack width, and highlight scale previously changed. | Retain both user-program regression fixtures and verify no regression. |
| R19 | Hybrid preview cache | Cache keys use node seeds only; edited/imported programs sharing IDs can display stale previews while exports recompute the current program. | Key cached bundles by node content and complete parent dependencies. |
| R20 | Display field/mask sampling, amplified by symmetry | Preview interpolation wraps the last field sample to the opposite edge; clamped symmetry can stretch that wrong edge color into large wedges. | Clamp display field and mask lookups; preserve periodic simulation/operator sampling. |

## Features reviewed without a separate semantic-resolution defect

- Analytic fields: fbm, ridged fbm, Voronoi cells, waves, gyroid, Julia iterations; their coordinates/frequencies/iteration counts are normalized or fixed. More samples may resolve additional detail.
- All fourteen SDF shapes and fill/outline/bands profiles; twist, bend, taper, pinch, ripple, wave, noise, displacement, curl, and fluid coordinate warps use artwork-space parameters. Sampling/calibration is covered above.
- Field mix, multiply, difference, fold, terrace and advect: scalar thresholds and flow integration counts are fixed; higher-resolution evaluation is valid. Their inputs/calibration are covered above.
- Reaction–diffusion, fluid, physarum, deposition: source simulation grids/timestep counts are fixed (96px); frozen state is interpolated to output. Structural drivers use a fixed 96px control grid.
- Layer blend modes normal, screen, multiply, difference, softlight; palette interpolation, opacity, pigment/wash, contours, ink, glaze; composition island/void/diagonal/clusters: use normalized values and coordinates.
- Layer/field/output symmetry, alternate materials and legacy tile/brick/glide modes: normalized mappings and inverse Jacobians are independent of output size. Bilinear seam differences are sampling effects.
- Bloom and soften, hybrid material blur and multiscale filtering: radii scale with image size. Integer support rounding is a bounded raster approximation, not a change in the requested effect scale.
- Hybrid advection: normalized transport distances and fixed integration count; derived velocities are addressed in R10.
- Hybrid layer stacks, reversal, source ancestry, masks, chemistry channels and structural channels: checked through the corresponding kernels above.
- Legacy flow, Voronoi, orbit and ribbon families: Canvas scales a fixed 600-unit design; geometry and grain positions are seeded independently of output dimensions.
- UI, preference learning, naming, collections, import/export recipes, and worker queueing do not change visual program parameters between detail and download. They select size/native mode; caches must remain size- and program-specific.

## Validation

All twenty catalogue entries are addressed (R18 retains the earlier fracture fixes). Native output continues to evaluate eligible fields at higher resolution.

- Automated coverage: 106 tests across 16 test files, including both supplied programs at 420, 900 and 1600 pixels; width integrals for all retained geometry kinds; all sources/shapes/warps; reference derivatives, grain and normalization; deterministic hybrid controls; stale-cache isolation; and the symmetry-edge regression.
- Browser coverage: 128 v2/v3 feature fixtures on CPU and WebGL2 at 420 and 900 pixels, plus all six legacy Canvas families. Results are in `benchmarks/resolution-audit-results.json`. This enumerates registered features rather than every possible combination of programs.
- Saved-program browser checks: both supplied fracture programs pass the existing full-image tolerance at 900 and 1600 pixels, on both CPU and GPU; GPU diagnostics report WebGL2 with no errors. Crack geometry and physical width remain stable.
- Symmetry boundary reproduction: common-display RGB RMS fell from 0.05019 to 0.01037 after fixing wrapped display-edge interpolation. The incorrect wedges are gone.
- Higher-resolution samples still reveal additional detail. Remaining pixel differences include antialiasing, discrete blur support, fine field detail, and color interpolation around sharp boundaries. We do not upsample an entire preview to force a pixelwise match.

Reproduction: run `npm test` on a current Node release; serve the repository and open `benchmarks/resolution-audit.html` or `benchmarks/fracture-consistency.html`. The audit page supports `?filter=hybrid/`, `?filter=treatment/`, or a single fixture name for focused comparisons.

## Follow-up: nested terrace calibration (program 778432675)

The reference-lattice normalization in R16 still measured an interpolated copy of the destination raster. For a discontinuous terrace field, its estimated maximum depends on destination resolution. In this saved program, the outer plateau near 0.637874 at 420px became 0.650847 at 900px; contour shading turned the light band dark. This was a value-mapping defect, not missing geometric detail.

Terrace normalization now uses ranges computed once from the actual 420px reference program, including nested terraces. CPU and GPU share those ranges; higher-resolution fields still use native sampling. The bounded cache retains only range pairs and discards calibration images. A synchronous CPU reference calculation avoids making the mapping depend on GPU float arithmetic. Quantization has a small boundary tolerance to prevent Float32 rounding from choosing the adjacent plateau.

`terrace-calibration-test.mjs` verifies exact plateau values in export-first order at 192/420/900/1600, and checks both final-image error and retained light-band area. The supplied program is also available in `benchmarks/fracture-consistency.html` for CPU/GPU visual comparisons. Light coverage remains about 9.4% at all display/export sizes.
